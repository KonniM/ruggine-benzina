/* story-w3.js — episodes of levels 46-60 (bastioni_volanti … cuore_arca), World 3 "Torno a casa", chapters VII-IX.
   Data only: RB.storyEpisodes[levelId], format see w4/story-room/STAGE.md, plot and rules see w4/STORY-SIMPLE.md.
   Every episode = a short film; its last three entries (words, rule, check) are the lesson, shown after it.
   t(it, de, es) = one text. l([it, de], [de, it], [es, de]) = a text of its own for every LEARNED language (main line, help line).
   No bonus level belongs to World 3 (all of them unlock in World 1). */
(function () { 'use strict';
  var root = typeof window !== 'undefined' ? window : global, RB = root.RB = root.RB || {};
  var E = RB.storyEpisodes = RB.storyEpisodes || {};
  function t(it, de, es) { return { it: it, de: de, es: es }; }
  function l(i, d, e) { return { L: { it: { it: i[0], de: i[1], es: e[0] }, de: { it: d[1], de: d[0], es: e[0] }, es: { it: i[0], de: e[1], es: e[0] } } }; }
  // the lesson after the film. rule, q, why = texts; ex = 3 texts; ok = right answer; w1, w2 = [wrong it, wrong de, wrong es, explanation it, de, es as [main, help]]
  function wrong(ok, w) { function p(n) { return ok.L ? ok.L[n] : ok; } var i = p('it'), d = p('de'), e = p('es'); return { L: { it: { it: w[0], de: i.de, es: i.es }, de: { it: d.it, de: w[1], es: d.es }, es: { it: e.it, de: e.de, es: w[2] } } }; }
  function lesson(rule, ex, q, ok, w1, w2, why) {
    function no(w) { return { t: wrong(ok, w), re: { line: l(w[3], w[4], w[5]) } }; }
    return [{ type: 'words' }, { type: 'rule', rule: rule, ex: ex }, { type: 'check', line: q, options: [{ ok: true, t: ok, re: { line: t('Giusto!', 'Richtig!', '¡Correcto!') } }, no(w1), no(w2)], why: why }];
  }
  function voice(it, de, es, col) { return { base: 'radio', name: t(it, de, es), col: col }; }
  // voices without a body: a talking radio or loudspeaker stands in the picture
  var GUZE_R = voice('ĠUŻÈ (RADIO)', 'ĠUŻÈ (RADIO)', 'ĠUŻÈ (RADIO)', '#7df9ff');
  var NONNA_R = voice('NONNA (RADIO)', 'NONNA (RADIO)', 'NONNA (RADIO)', '#ffd27a');
  var MILA_R = voice('MILA (RADIO)', 'MILA (RADIO)', 'MILA (RADIO)', '#f2c230');
  var PESC_R = voice('IL PESCATORE (RADIO)', 'DER FISCHER (RADIO)', 'EL PESCADOR (RADIO)', '#6fd0ff');
  var ARCA_R = voice('ALTOPARLANTE', 'LAUTSPRECHER', 'ALTAVOZ', '#ffd45a');
  var ADMIRAL_R = voice('L\'AMMIRAGLIO (ALTOPARLANTE)', 'DER ADMIRAL (LAUTSPRECHER)', 'EL ALMIRANTE (ALTAVOZ)', '#ffd45a');
  // the guards of the Arca, and Nonna in 58-60: apron grey with ash, no ladle
  var GUARDIA = { base: 'corsaro', name: t('UNA GUARDIA', 'EINE WACHE', 'UN GUARDIA'), outfit: 'uniform', top: '#3a4660' };
  var NONNA_CENERE = { base: 'nonna', top: '#77736e', accent: '#a19c95' };
  var HARD = { diff: ['hard', 'extreme', 'ultra'] };

  // =================================================================== 46 BASTIONI VOLANTI · cielo · passato_prossimo · a flying ship pulls Malta up into the sky
  E.bastioni_volanti = {
    title: t('Malta è volata via', 'Malta ist weggeflogen', 'Malta ha salido volando'),
    set: 'isole', time: 'dawn', tone: 'warm', score: 'wonder',
    cast: { gr: GUZE_R, ar: ADMIRAL_R },
    words: ['sollevare', 'galleggiare', 'lassù', 'quaggiù'],
    pics: { 'sollevare': '🏋️', 'galleggiare': '🎈', 'lassù': '☝️', 'quaggiù': '👇' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'islands', angle: 'aerial', move: 'crane', d: 3.6, cue: 'wind', ride: { from: -0.7, to: -0.25 }, why: 'islands in the sky, he is tiny' },
      { type: 'wide', size: 'ws', vista: 'place', move: 'static', voice: true, chars: [{ id: 'rider', x: -0.45, behind: true, look: 'right' }], who: 'rider',
        line: t('Ġużè, sono atterrato a Valletta! Ma tutta la città è sospesa in aria.', 'Ġużè, ich bin in Valletta gelandet! Aber die ganze Stadt schwebt in der Luft.', 'Ġużè, ¡he aterrizado en La Valeta! Pero toda la ciudad flota en el aire.'), why: 'from behind, the city over the clouds' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'knee', move: 'track', dir: 'right', fx: 'dust', voice: true, ride: { from: -0.9, to: 0.3 }, who: 'gr',
        line: t('Quando il lago *è esploso*, *sei volato* in cielo anche tu. Stai bene?', 'Als der See *explodiert ist*, *bist* du auch *hochgeflogen*. Geht es dir gut?', 'Cuando el lago *ha explotado*, tú también *has salido* volando. ¿Estás bien?'), why: 'he rides along the edge' },
      { type: 'wide', size: 'ews', place: 0, angle: 'low', move: 'tiltup', colossus: 'arca', hit: 'braam', voice: true, chars: [{ id: 'rider', x: -0.6, look: 'up' }], who: 'rider',
        line: t('Sì, tutto bene. La nave è proprio sopra di me e tira su Valletta con le catene!', 'Ja, alles gut. Das Schiff ist direkt über mir und zieht Valletta an Ketten hoch!', 'Sí, todo bien. ¡El barco está justo encima de mí y sube La Valeta con cadenas!'), why: 'the Ark covers half the sky' },
      { type: 'medium', size: 'ms', angle: 'low', move: 'static', chars: [{ id: 'ar', x: 0.4 }, { id: 'rider', x: -0.42, expr: 'worried', k: 0.5, look: 'ar' }], who: 'ar',
        line: t('Attenzione, qui parla l\'Ammiraglio! *Ho preso* Malta e non la restituisco più.', 'Achtung, hier spricht der Admiral! Ich *habe* mir Malta *geholt* und gebe es nicht mehr zurück.', '¡Atención, les habla el Almirante! *Me he quedado* con Malta y no pienso devolverla.'), why: 'the loudspeaker on the wall' },
      { type: 'wide', size: 'ews', place: 0, set: 'city', time: 'day', angle: 'low', move: 'static', colossus: 'arca', voice: true, chars: [{ id: 'nonna', x: -0.5, pose: 'phone', look: 'up' }], props: [{ id: '🌳', x: -0.75, s: 3 }], who: 'nonna',
        line: t('Tesoro, ma che cosa succede lassù? Quaggiù all\'improvviso manca mezza Malta!', 'Schatz, was ist denn da oben los? Hier unten fehlt auf einmal halb Malta!', 'Cariño, ¿qué pasa allá arriba? ¡Aquí abajo de repente falta media Malta!'), why: 'Nonna, small in her garden, under the shadow' },
      { type: 'close', size: 'cu', move: 'static', score: 'home', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'right' }], expr: 'determined', k: 0.5,
        line: t('Non preoccuparti, Nonna, riporto giù Malta!', 'Keine Sorge, Nonna, ich hole Malta wieder runter!', '¡No te preocupes, Nonna, voy a bajar Malta!'), why: 'he decides' },
      { type: 'wide', size: 'ews', vista: 'place', move: 'pan', dir: 'right', score: 'wonder', voice: true, ride: { from: -0.8, to: -0.2 }, who: 'gr',
        line: t('Allora vai prima a Mdina. Là c\'è un guardiano che *è rimasto* sveglio tutta la notte.', 'Dann fahr am besten zuerst nach Mdina. Der Torwächter dort *ist* die ganze Nacht wach *geblieben*.', 'Entonces ve primero a Mdina. Allí hay un guardián que *ha estado* despierto toda la noche.'), why: 'the chain of islands up to Mdina' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'whip', dir: 'right', fx: 'dust', voice: true, ride: { from: -1, to: 0.7 }, who: 'rider',
        line: t('Buona idea, forse *ha visto* qualcosa. Vado subito da lui!', 'Gute Idee, vielleicht *hat* er etwas *gesehen*. Ich fahre gleich zu ihm!', 'Buena idea, seguro que *ha visto* algo. ¡Voy a verlo ahora mismo!'), why: 'he jumps to the next island' }
    ].concat(lesson(
      l(['Quando racconti che cosa hai fatto, usi *avere*; con verbi come *andare* e *venire* usi *essere*.', 'Wenn du erzählst, was du gemacht hast, nimmst du *avere*, bei Verben wie *andare* und *venire* aber *essere*.'],
        ['Wenn du erzählst, was du gemacht hast, nimmst du *haben*, bei Verben wie *gehen* und *kommen* aber *sein*.', 'Quando racconti che cosa hai fatto, usi *haben*; con verbi come *gehen* e *kommen* usi *sein*.'],
        ['Cuando cuentas lo que has hecho, usas siempre *haber* y el verbo en *-ado* o *-ido*.', 'Wenn du erzählst, was du gemacht hast, nimmst du immer *haber* und das Verb auf *-ado* oder *-ido*.']),
      [t('*Ho mangiato* una pizza.', 'Ich *habe* eine Pizza *gegessen*.', '*He comido* una pizza.'), t('Mila *è andata* al mare.', 'Mila *ist* ans Meer *gefahren*.', 'Mila *ha ido* a la playa.'), t('Oggi *abbiamo lavorato* molto.', 'Heute *haben* wir viel *gearbeitet*.', 'Hoy *hemos trabajado* mucho.')],
      t('Come *sei andato* al lavoro stamattina?', 'Wie *bist* du heute Morgen zur Arbeit *gekommen*?', '¿Cómo *has ido* al trabajo esta mañana?'),
      t('Sono andato a piedi.', 'Ich bin zu Fuß gegangen.', 'He ido a pie.'),
      ['Ho andato a piedi.', 'Ich habe zu Fuß gegangen.', 'Soy ido a pie.', ['Con «andare» usi «essere»: sono andato.', 'Bei „andare“ nimmst du „essere“: sono andato.'], ['Bei „gehen“ nimmst du „sein“: ich bin gegangen.', 'Con «gehen» usi «sein»: ich bin gegangen.'], ['En español usas siempre «haber», también con «ir»: he ido.', 'Im Spanischen nimmst du immer „haber“, auch bei „ir“: he ido.']],
      ['Sono andare a piedi.', 'Ich bin zu Fuß gehen.', 'He ir a pie.', ['Dopo «sono» serve il participio: «andare» diventa «andato».', 'Nach „sono“ brauchst du das Partizip: Aus „andare“ wird „andato“.'], ['Nach „bin“ brauchst du das Partizip: Aus „gehen“ wird „gegangen“.', 'Dopo «bin» serve il participio: «gehen» diventa «gegangen».'], ['Después de «he» va el participio: «ir» se convierte en «ido».', 'Nach „he“ brauchst du das Partizip: Aus „ir“ wird „ido“.']],
      l(['*Andare* vuole *essere*: *sono andato*.', '*Andare* braucht *essere*: *sono andato*.'], ['*Gehen* braucht *sein*: *ich bin gegangen*.', '*Gehen* vuole *sein*: *ich bin gegangen*.'], ['*Haber* y participio: *he ido*.', '*Haber* und Partizip: *he ido*.'])))
  };

  // =================================================================== 47 MDINA SOSPESA · cielo · imperfetto (de: Präteritum) · the gatekeeper tells what he saw in the night
  E.mdina_sospesa = {
    title: t('Il guardiano di Mdina', 'Der Torwächter von Mdina', 'El guardián de Mdina'),
    set: 'isole', time: 'overcast', tone: 'eerie', weather: 'fog', score: 'mystery',
    cast: { custode: { base: 'cavaliere_vecchio', name: t('IL GUARDIANO', 'DER TORWÄCHTER', 'EL GUARDIÁN'), hat: 'cap', outfit: 'coat', top: '#4a4f63', bottom: '#2f3344', accent: '#c9a35a', hairStyle: 'short', beard: 'moustache' } },
    words: ['sospeso', 'il gancio', 'il vuoto', 'alto'],
    pics: { 'sospeso': '🎈', 'il gancio': '🪝', 'il vuoto': '🕳️', 'alto': '🗼' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'place', time: 'overcast', move: 'crane', d: 3.4, cue: 'wind', ride: { from: -0.5, to: 0.1 }, why: 'Mdina hangs on chains in the fog' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'static', voice: true, chars: [{ id: 'custode', x: 0.5, look: 'left' }, { id: 'rider', x: -0.5, look: 'custode' }], who: 'rider',
        line: t('Salve! È Lei il guardiano che è rimasto sveglio tutta la notte?', 'Hallo! Sind Sie der Torwächter, der die ganze Nacht wach war?', '¡Hola! ¿Es usted el guardián que ha estado despierto toda la noche?'), why: 'two small people at a huge gate' },
      { type: 'medium', size: 'ms', move: 'static', chars: [{ id: 'custode', x: 0.2, look: 'left' }], who: 'custode', expr: 'worried', k: 0.5,
        line: t('Sì, sono io. Tutti gli altri *dormivano* quando la città ha cominciato a tremare.', 'Ja, der bin ich. Alle anderen *schliefen*, als die Stadt plötzlich zu wackeln *anfing*.', 'Sí, soy yo. Todos los demás *dormían* cuando la ciudad empezó a temblar.'), why: 'an old man with a lantern' },
      { set: 'city', type: 'wide', size: 'ews', place: 0, time: 'night', angle: 'low', move: 'tiltup', colossus: 'arca', hit: 'braam', voice: true, who: 'custode',
        line: t('Dal cielo *scendevano* ganci enormi, attaccati a lunghe catene.', 'Vom Himmel *kamen* riesige Haken herunter, die an langen Ketten *hingen*.', 'Del cielo *bajaban* unos ganchos enormes que *colgaban* de largas cadenas.'), why: 'the night: the Ark over the sleeping town' },
      { type: 'insert', size: 'ecu', frame: 'insert', time: 'night', move: 'static', prop: '🪝', shake: 0.4, d: 1.3, sfx: 'clank', why: 'the hook bites' },
      { type: 'wide', size: 'ews', vista: 'islands', time: 'dawn', angle: 'high', move: 'pull', voice: true, chars: [{ id: 'custode', x: 0.1, look: 'down' }], who: 'custode',
        line: t('Poco dopo Mdina *era* sospesa in aria, e davanti alla porta *c\'era* solo il vuoto!', 'Kurz danach *schwebte* Mdina in der Luft, und vor dem Tor *war* nur noch der Abgrund!', 'Poco después Mdina *estaba* suspendida en el aire, ¡y delante de la puerta solo *quedaba* el vacío!'), why: 'one step before the void' },
      { type: 'over', size: 'mcu', over: 'custode', who: 'rider', move: 'static', expr: 'shocked', k: 0.4,
        line: t('Che paura! Sa anche da dove *venivano* i ganci?', 'Wie unheimlich! Wissen Sie auch, woher die Haken *kamen*?', '¡Qué miedo! ¿Sabe también de dónde *venían* los ganchos?'), why: 'he wants to know more' },
      { type: 'wide', size: 'ews', vista: 'place', time: 'overcast', move: 'pan', dir: 'right', voice: true, who: 'custode',
        line: t('Sì, dalle gru del porto. Chiedi al ragazzo delle pietre volanti, lui conosce la strada!', 'Ja, von den Kränen am Hafen. Frag den Jungen bei den fliegenden Steinen, der kennt den Weg!', 'Sí, de las grúas del puerto. Pregúntale al chico de las piedras voladoras, ¡él conoce el camino!'), props: [{ id: 'stone', on: 1, x: -0.1, y: 0.1 }, { id: 'stone', on: 1, x: 0.3, y: 0.2, s: 0.8 }, { id: 'stone', on: 1, x: 0.7, y: 0.3, s: 0.6 }], why: 'a row of floating stones to the horizon' },
      { type: 'wide', size: 'ws', vista: 'place', move: 'static', voice: true, chars: [{ id: 'custode', x: -0.7, pose: 'wave', look: 'right' }], who: 'rider',
        line: t('Grazie mille, allora vado subito da lui!', 'Vielen Dank, dann fahre ich gleich zu ihm!', '¡Muchas gracias, entonces voy a buscarlo ahora mismo!'), why: 'the open gate, the sky behind it' },
      { type: 'wide', size: 'ews', time: 'overcast', vista: 'place', angle: 'low', move: 'pull', d: 3, ride: { from: -0.1, to: 0.45 }, why: 'on to the flying stones' }
    ].concat(lesson(
      l(['Per raccontare com\'era qualcosa prima, usi l\'*imperfetto*: *ero* piccolo, *avevo* un cane, *abitavo* a Roma.', 'Wenn du erzählst, wie etwas früher war, nimmst du das *Imperfetto*: *ero* piccolo, *avevo* un cane, *abitavo* a Roma.'],
        ['Wenn du von früher erzählst, steht das Verb im *Präteritum*: ich *war* klein, ich *hatte* einen Hund, ich *wohnte* in Rom.', 'Quando racconti del passato, il verbo va al *Präteritum*: ich *war* klein, ich *hatte* einen Hund, ich *wohnte* in Rom.'],
        ['Para contar cómo era algo antes, usas el *imperfecto*: *era* pequeño, *tenía* un perro, *vivía* en Roma.', 'Wenn du erzählst, wie etwas früher war, nimmst du das *Imperfecto*: *era* pequeño, *tenía* un perro, *vivía* en Roma.']),
      [t('Prima *abitavo* in un palazzo molto alto.', 'Früher *wohnte* ich in einem sehr hohen Haus.', 'Antes *vivía* en un edificio muy alto.'), t('Ieri *ero* stanco e *avevo* fame.', 'Gestern *war* ich müde und *hatte* Hunger.', 'Ayer *estaba* cansado y *tenía* hambre.'), l(['Mentre *dormivi*, *pioveva*.', 'Während du geschlafen hast, hat es geregnet.'], ['Als ich nach Hause *kam*, *regnete* es.', 'Quando sono tornato a casa, pioveva.'], ['Mientras *dormías*, *llovía*.', 'Während du geschlafen hast, hat es geregnet.'])],
      t('Dove *abitavi* da bambino?', 'Wo *hast* du als Kind *gewohnt*?', '¿Dónde *vivías* de niño?'),
      t('Abitavo al mare.', 'Ich wohnte am Meer.', 'Vivía junto al mar.'),
      ['Abitava al mare.', 'Ich wohntest am Meer.', 'Vivías junto al mar.', ['«Abitava» vale per lui o lei. Se parli di te, dici «abitavo».', '„Abitava“ passt zu „er“ oder „sie“. Von dir selbst sagst du „abitavo“.'], ['„Wohntest“ passt zu „du“. Von dir selbst sagst du „ich wohnte“.', '«Wohntest» va con «du». Se parli di te, dici «ich wohnte».'], ['«Vivías» va con «tú». Si hablas de ti, dices «vivía».', '„Vivías“ passt zu „du“. Von dir selbst sagst du „vivía“.']],
      ['Abito al mare.', 'Ich wohne am Meer.', 'Vivo junto al mar.', ['«Abito» è adesso. La domanda però è su quando eri bambino.', '„Abito“ ist heute. Die Frage ist aber, wie es in deiner Kindheit war.'], ['„Ich wohne“ ist heute. Die Frage ist aber, wie es in deiner Kindheit war.', '«Ich wohne» è adesso. La domanda però è su quando eri bambino.'], ['«Vivo» es ahora. La pregunta es sobre cuando eras niño.', '„Vivo“ ist heute. Die Frage ist aber, wie es in deiner Kindheit war.']],
      l(['Una situazione di prima: *abitavo*.', 'So war es früher: *abitavo*.'], ['So war es früher: ich *wohnte*.', 'Una situazione di prima: ich *wohnte*.'], ['Una situación de antes: *vivía*.', 'So war es früher: *vivía*.'])))
  };

  // =================================================================== 48 FINESTRA AZZURRA · cielo · comparativi · a race over the flying stones
  E.finestra_azzurra = {
    title: t('Gara sulle pietre volanti', 'Wettrennen auf fliegenden Steinen', 'Carrera por las piedras voladoras'),
    set: 'isole', time: 'day', tone: 'funny', score: 'comic',
    cast: {},
    words: ['leggero', 'pesante', 'alto', 'lassù'],
    pics: { 'leggero': '🪶', 'pesante': '🪨', 'alto': '🗼', 'lassù': '☝️' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'push', d: 3.2, cue: 'wind', props: [{ id: 'stone', on: 1, x: -0.1, y: 0.02 }, { id: 'stone', on: 1, x: 0.3, y: 0.12, s: 0.8 }, { id: 'stone', on: 1, x: 0.7, y: 0.2, s: 0.6 }], ride: { from: -0.8, to: -0.4 }, why: 'the great arch of stone, broken, in the air' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'high', move: 'static', voice: true, props: [{ id: 'stone', on: 1, x: 0.45, y: 0.4, s: 1.2 }], chars: [{ id: 'rider', x: -0.5, look: 'up' }, { id: 'ragazzo', x: 0.45, look: 'rider' }], who: 'rider',
        line: t('Ehi, tu lassù! Il guardiano dice che conosci la strada per le gru.', 'Hey, du da oben! Der Torwächter sagt, du kennst den Weg zu den Kränen.', '¡Oye, tú, el de ahí arriba! El guardián dice que conoces el camino a las grúas.'), why: 'a boy sits on a stone over the void' },
      { type: 'medium', size: 'ms', angle: 'low', move: 'static', chars: [{ id: 'ragazzo', x: 0.2, pose: 'hips', look: 'left' }], who: 'ragazzo', expr: 'happy', k: 0.6,
        line: t('Certo che la conosco! Te la faccio vedere se sei *più veloce* di me.', 'Klar kenne ich den! Ich zeige ihn dir, wenn du *schneller* bist *als* ich.', '¡Claro que lo conozco! Te lo enseño si eres *más rápido que* yo.'), why: 'he wants a race' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'right' }], expr: 'happy', k: 0.5,
        line: t('Vai a piedi? Guarda che la mia bici è molto *più veloce di* te!', 'Du gehst zu Fuß? Mein Rad ist doch viel *schneller als* du!', '¿Vas a pie? ¡Mi bici es mucho *más rápida que* tú!'), why: 'he laughs' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'ground', move: 'track', dir: 'right', fx: 'dust', score: 'chase', voice: true, ride: { from: -1, to: 0.2 }, chars: [{ id: 'ragazzo', x: 0.6, look: 'right' }], who: 'ragazzo',
        line: t('Sì, però è anche *più pesante*. Attento, le pietre si muovono!', 'Ja, dafür ist es auch *schwerer*. Pass auf, die Steine wackeln!', 'Sí, pero también es *más pesada*. ¡Cuidado, las piedras se mueven!'), why: 'start, dust, the boy jumps ahead' },
      { type: 'wide', size: 'fs', vista: 'place', angle: 'ground', move: 'track', shake: 0.4, d: 1.3, sfx: 'clank', ride: 1, why: 'low beside him, right at the edge' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'aerial', move: 'whip', dir: 'right', d: 1.6, ride: { from: -0.4, to: 0.4 }, why: 'the jump over the void' },
      { type: 'medium', size: 'mws', move: 'static', score: 'comic', chars: [{ id: 'ragazzo', x: 0.4, look: 'rider', pose: 'up' }, { id: 'rider', x: -0.4, expr: 'tired', k: 0.5, look: 'ragazzo' }], who: 'ragazzo', expr: 'laugh', k: 0.5,
        line: t('Ho vinto! Tranquillo, la strada te la faccio vedere lo stesso.', 'Gewonnen! Keine Angst, ich zeige dir den Weg trotzdem.', '¡He ganado! Tranquilo, te enseño el camino de todas formas.'), why: 'the boy is already there' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'pan', dir: 'right', hit: 'subdrop', voice: true, props: [{ id: '🪝', on: 1, x: 0.4, y: 0.4, s: 11 }], chars: [{ id: 'ragazzo', x: -0.6, pose: 'point', look: 'right' }], who: 'ragazzo',
        line: t('Vedi quel gancio? È *più grande di* una chiesa ed è attaccato alla gru *più alta*.', 'Siehst du den Haken da? Er ist *größer als* eine Kirche und hängt am *höchsten* Kran.', '¿Ves ese gancho? Es *más grande que* una iglesia y cuelga de la grúa *más alta*.'), why: 'the hook, as big as a church' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.16, look: 'up' }], expr: 'determined', k: 0.6,
        line: t('Allora devo salire fin lassù. Grazie dell\'aiuto!', 'Dann muss ich da hoch. Danke für deine Hilfe!', 'Entonces tengo que subir hasta allí. ¡Gracias por tu ayuda!'), why: 'he looks up at the hook' },
      { type: 'wide', size: 'ews', vista: 'place', time: 'golden', angle: 'low', move: 'pull', d: 3, ride: { from: -0.1, to: 0.45 }, why: 'on to the cranes' }
    ].concat(lesson(
      l(['Per confrontare due cose dici *più* o *meno* e poi *di*: Anna è *più* alta *di* Luca.', 'Wenn du zwei Dinge vergleichst, sagst du *più* oder *meno* und dann *di*: Anna è *più* alta *di* Luca.'],
        ['Wenn du zwei Dinge vergleichst, bekommt das Adjektiv *-er*, danach kommt *als*: Anna ist *größer als* Luca.', 'Per confrontare due cose l\'aggettivo prende *-er* e poi viene *als*: Anna ist *größer als* Luca.'],
        ['Para comparar dos cosas dices *más* o *menos* y luego *que*: Ana es *más* alta *que* Luis.', 'Wenn du zwei Dinge vergleichst, sagst du *más* oder *menos* und dann *que*: Ana es *más* alta *que* Luis.']),
      [t('La mia borsa è *più leggera della* tua.', 'Meine Tasche ist *leichter als* deine.', 'Mi bolso es *más ligero que* el tuyo.'), t('Oggi fa *più caldo di* ieri.', 'Heute ist es *wärmer als* gestern.', 'Hoy hace *más calor que* ayer.'), t('Luca è alto *come* suo padre.', 'Luca ist *so* groß *wie* sein Vater.', 'Luis es *tan* alto *como* su padre.')],
      t('Che cosa è *più veloce*, il treno o l\'autobus?', 'Was ist *schneller*, der Zug oder der Bus?', '¿Qué es *más rápido*, el tren o el autobús?'),
      t('Il treno è più veloce dell\'autobus.', 'Der Zug ist schneller als der Bus.', 'El tren es más rápido que el autobús.'),
      ['Il treno è più veloce che l\'autobus.', 'Der Zug ist schneller wie der Bus.', 'El tren es más rápido de el autobús.', ['Prima di un nome qui serve «di»: più veloce dell\'autobus.', 'Vor einem Nomen brauchst du hier „di“: più veloce dell\'autobus.'], ['Nach „schneller“ kommt „als“. „Wie“ sagst du nur, wenn beide gleich sind.', 'Dopo «schneller» viene «als». «Wie» si usa solo se i due sono uguali.'], ['Después de «más rápido» va «que»: más rápido que el autobús.', 'Nach „más rápido“ kommt „que“: más rápido que el autobús.']],
      ['Il treno è molto veloce dell\'autobus.', 'Der Zug ist mehr schnell als der Bus.', 'El tren es muy rápido que el autobús.', ['«Molto» non confronta. Per confrontare dici «più veloce».', '„Molto“ vergleicht nicht. Zum Vergleichen sagst du „più veloce“.'], ['„Mehr schnell“ sagt man nicht. Es heißt „schneller“.', '«Mehr schnell» non si dice. Si dice «schneller».'], ['«Muy» no compara. Para comparar dices «más rápido».', '„Muy“ vergleicht nicht. Zum Vergleichen sagst du „más rápido“.']],
      l(['*Più* + aggettivo + *di*: *più veloce dell\'*autobus.', '*Più* + Adjektiv + *di*: *più veloce dell\'*autobus.'], ['Adjektiv mit *-er* und *als*: *schneller als* der Bus.', 'Aggettivo con *-er* e *als*: *schneller als* der Bus.'], ['*Más* + adjetivo + *que*: *más rápido que* el autobús.', '*Más* + Adjektiv + *que*: *más rápido que* el autobús.'])))
  };

  // =================================================================== 49 GRU DEL PORTO · cielo · preposizioni · the crane that holds Malta, and a photo that shows who cut the cable
  E.gru_del_porto = {
    title: t('La gru più alta', 'Der höchste Kran', 'La grúa más alta'),
    set: 'isole', time: 'overcast', tone: 'tense', weather: 'rain', score: 'dread',
    cast: { gr: GUZE_R },
    words: ['il gancio', 'sospeso', 'precipitare', 'lassù'],
    pics: { 'il gancio': '🪝', 'sospeso': '🎈', 'precipitare': '📉', 'lassù': '☝️' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'tiltup', d: 3.4, cue: 'drone', ride: { from: -0.8, to: -0.4 }, why: 'rain, chains up into the clouds' },
      { type: 'wide', size: 'ws', vista: 'place', move: 'static', voice: true, props: [{ id: '🪝', on: 1, x: 0.35, y: 0.5, s: 4 }], chars: [{ id: 'rider', x: -0.5, behind: true, look: 'right' }], who: 'rider',
        line: t('Ġużè, sono arrivato *alla* gru. Mezza Malta è sospesa *a* un solo gancio!', 'Ġużè, ich bin jetzt *beim* Kran. Halb Malta hängt *an* einem einzigen Haken!', 'Ġużè, ya estoy *en* la grúa. ¡Media Malta está suspendida *de* un solo gancho!'), why: 'he stands before the hook' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'aerial', move: 'static', voice: true, ride: { from: -0.5, to: -0.1 }, who: 'gr',
        line: t('Davvero? Non puoi semplicemente staccare il gancio?', 'Wirklich? Kannst du den Haken nicht einfach lösen?', '¿De verdad? ¿No puedes soltar el gancho sin más?'), why: 'the crane arm like a road over the sea' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'down' }], expr: 'scared', k: 0.4,
        line: t('No, altrimenti l\'isola precipita *in* mare! Aspetta, *nella* cabina c\'è una foto.', 'Nein, sonst stürzt die Insel *ins* Meer! Warte, *in der* Kabine liegt ein Foto.', '¡No, que la isla se cae *al* mar! Espera, *en* la cabina hay una foto.'), why: 'he looks down, far below the sea' },
      { type: 'insert', size: 'cu', frame: 'insert', move: 'static', prop: 'photo', who: 'gr',
        line: t('Che cosa si vede *nella* foto?', 'Was sieht man denn *auf dem* Foto?', '¿Qué se ve *en* la foto?'), why: 'the photo in his wet glove' },
      { type: 'wide', size: 'ews', place: 0, set: 'harbour', time: 'night', angle: 'low', move: 'push', colossus: 'arca', hit: 'braam', score: 'silence', voice: true, who: 'rider',
        line: t('Il gancio è *nell\'*acqua e taglia il cavo della corrente. È stato l\'Ammiraglio!', 'Der Haken ist *im* Wasser und schneidet das Stromkabel von Malta durch. Das war der Admiral!', 'El gancho está *en* el agua y corta el cable de la luz. ¡Ha sido el Almirante!'), why: 'that night: the Ark over the dark sea' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'knee', move: 'track', dir: 'right', fx: 'dust', score: 'dread', voice: true, ride: { from: -0.9, to: 0.2 }, who: 'gr',
        line: t('Ecco perché *in* tutta Malta mancava la corrente! Adesso come lo fermiamo?', 'Deshalb war also *auf* ganz Malta der Strom weg! Wie halten wir ihn jetzt auf?', '¡Por eso no había luz *en* toda Malta! ¿Cómo lo paramos ahora?'), why: 'he rides back along the crane arm' },
      { type: 'wide', size: 'ews', vista: 'place', time: 'dusk', move: 'pan', dir: 'right', voice: true, ride: { from: -0.6, to: -0.1 }, who: 'rider',
        line: t('Salgo *al* posto di vedetta, lassù. *Da* lì si vede di sicuro la strada *per* la sua nave.', 'Ich fahre *zum* Ausguck da oben. *Von* dort sieht man bestimmt den Weg *zu* seinem Schiff.', 'Voy *al* puesto del vigía, allí arriba. Seguro que *desde* allí se ve el camino *a* su barco.'), why: 'the lookout against the evening sun' },
      { type: 'wide', size: 'ews', vista: 'place', time: 'dusk', angle: 'low', move: 'push', d: 3, sun: 1, sunX: 0.62, ride: { x: 0.24, still: 1 }, out: { kind: 'look', shape: 'sun', own: true, sees: { who: 'gabbiere' }, x: 0.62, y: 0.6, s: 0.12 }, why: 'he stands before the evening sun and looks up to the lookout' }
    ].concat(lesson(
      l(['Con le città usi *a*, con i Paesi *in* e con le persone *da*: *a* Roma, *in* Italia, *da* Luca.', 'Bei Städten nimmst du *a*, bei Ländern *in* und bei Personen *da*: *a* Roma, *in* Italia, *da* Luca.'],
        ['Auf die Frage „Wo?“ steht nach *in*, *an* und *auf* der Dativ: *in der* Tasche, *auf dem* Tisch.', 'Alla domanda «Wo?», dopo *in*, *an* e *auf* c\'è il dativo: *in der* Tasche, *auf dem* Tisch.'],
        ['Con *en* dices dónde está algo, con *a* adónde vas y con *de* de dónde vienes.', 'Mit *en* sagst du, wo etwas ist, mit *a*, wohin du gehst, und mit *de*, woher du kommst.']),
      [l(['Domani vado *a* Valletta.', 'Morgen fahre ich nach Valletta.'], ['Das Bild hängt *an der* Wand.', 'Il quadro è appeso alla parete.'], ['Mañana voy *a* La Valeta.', 'Morgen fahre ich nach Valletta.']), t('Le chiavi sono *sul* tavolo.', 'Die Schlüssel liegen *auf dem* Tisch.', 'Las llaves están *en* la mesa.'), t('Stasera mangiamo *da* Nonna.', 'Heute Abend essen wir *bei* Nonna.', 'Esta noche cenamos *en* casa de Nonna.')],
      t('Dov\'è la mia borsa?', 'Wo ist meine Tasche?', '¿Dónde está mi bolso?'),
      t('È sulla sedia.', 'Sie ist auf dem Stuhl.', 'Está en la silla.'),
      ['È su la sedia.', 'Sie ist auf den Stuhl.', 'Está a la silla.', ['«Su» e «la» diventano una parola sola: «sulla».', '„Su“ und „la“ werden zu einem Wort: „sulla“.'], ['„Auf den Stuhl“ antwortet auf „Wohin?“. Auf „Wo?“ sagst du „auf dem Stuhl“.', '«Auf den Stuhl» risponde a «Wohin?». A «Wo?» rispondi «auf dem Stuhl».'], ['Con «a» dices adónde vas. Para decir dónde está algo, usas «en».', 'Mit „a“ sagst du, wohin du gehst. Wo etwas ist, sagst du mit „en“.']],
      ['È dalla sedia.', 'Sie ist auf der Stuhl.', 'Está de la silla.', ['«Da» si usa con le persone: da Nonna. Qui serve «su»: sulla sedia.', '„Da“ nimmst du bei Personen: da Nonna. Hier brauchst du „su“: sulla sedia.'], ['„Stuhl“ ist maskulin, und im Dativ wird aus „der“ „dem“.', '«Stuhl» è maschile, e al dativo «der» diventa «dem».'], ['Con «de» dices de dónde vienes. Para decir dónde está algo, usas «en».', 'Mit „de“ sagst du, woher du kommst. Wo etwas ist, sagst du mit „en“.']],
      l(['*Su* + *la* = *sulla* sedia.', '*Su* + *la* = *sulla* sedia.'], ['Wo? *Auf* + Dativ: *auf dem* Stuhl.', 'Wo? *Auf* + dativo: *auf dem* Stuhl.'], ['¿Dónde? *En* la silla.', 'Wo? *En* la silla.'])))
  };

  // =================================================================== 50 NIDO DEL GABBIERE · cielo · imperativo · BOSS LEVEL (lookout) · he has been awake for three days and must report everything
  E.nido_gabbiere = {
    title: t('Il gabbiere non dorme mai', 'Der Ausguck schläft nie', 'El vigía nunca duerme'),
    set: 'isole', time: 'dusk', tone: 'funny', score: 'comic',
    cast: { gr: GUZE_R },
    words: ['lassù', 'alto', 'tieniti forte!', 'la cintura di sicurezza'],
    pics: { 'lassù': '☝️', 'alto': '🗼', 'tieniti forte!': '✊', 'la cintura di sicurezza': '💺' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'crane', d: 3.6, cue: 'wind', chars: [{ id: 'gabbiere', x: 0.35, look: 'left' }], 'in': { kind: 'look', who: 'gabbiere', x: 0.67, y: 0.7, s: 0.07 }, why: 'one man on the highest point of the sky' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'static', voice: true, ride: { x: -0.4, still: 1 }, who: 'gabbiere',
        line: t('Alt! *Fermati* subito e *dimmi* come ti chiami!', 'Halt! *Bleib* sofort stehen und *sag* mir, wie du heißt!', '¡Alto! ¡*Párate* ahora mismo y *dime* cómo te llamas!'), why: 'a voice from above, he brakes' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'high', move: 'static', voice: true, chars: [{ id: 'rider', x: -0.4, look: 'up' }], who: 'rider',
        line: t('*Stia* tranquillo lassù, voglio solo andare alla nave dell\'Ammiraglio!', 'Ganz ruhig da oben, ich will nur zum Schiff vom Admiral!', '¡*Esté* tranquilo ahí arriba, solo quiero ir al barco del Almirante!'), why: 'seen from the lookout, he is tiny' },
      { type: 'medium', size: 'ms', angle: 'low', move: 'static', chars: [{ id: 'gabbiere', x: 0.2, pose: 'crossed', look: 'left' }], who: 'gabbiere', expr: 'determined', k: 0.5,
        line: t('Non si può. Devo riferire all\'Ammiraglio tutto quello che vedo da quassù.', 'Das geht nicht. Ich muss dem Admiral alles melden, was ich von hier oben sehe.', 'No se puede. Tengo que informar al Almirante de todo lo que veo desde aquí.'), why: 'the lookout with his spyglass eye' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'right' }], expr: 'happy', k: 0.4,
        line: t('Allora *chiuda* gli occhi un momento, così non mi vede!', 'Dann *machen* Sie kurz die Augen zu, dann sehen Sie mich nicht!', '¡Entonces *cierre* los ojos un momento y así no me ve!'), why: 'he has an idea' },
      { type: 'close', size: 'cu', move: 'static', who: 'gabbiere', chars: [{ id: 'gabbiere', x: 0.2, look: 'left' }], expr: 'tired', k: 0.7,
        line: t('Impossibile, mi addormento subito. Sono sveglio da tre giorni!', 'Unmöglich, dann schlafe ich sofort ein. Ich bin seit drei Tagen wach!', 'Imposible, me duermo enseguida. ¡Llevo tres días despierto!'), why: 'his eyes nearly fall shut' },
      { type: 'wide', size: 'ws', vista: 'place', move: 'push', voice: true, score: 'home', chars: [{ id: 'rider', x: -0.45, pose: 'reach', look: 'gabbiere' }, { id: 'gabbiere', x: 0.45, look: 'rider' }], who: 'rider',
        line: t('Poverino! *Venga* con me: da Nonna ci sono una zuppa calda e un letto.', 'Sie Armer! *Kommen* Sie doch mit, bei Nonna gibt es warme Suppe und ein Bett.', '¡Pobre! *Venga* conmigo: en casa de Nonna hay sopa caliente y una cama.'), why: 'two men high above the world' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'whip', score: 'chase', hit: 'braam', voice: true, props: [{ id: '🐦', on: 1, x: -0.5, y: 0.7 }, { id: '🐦', on: 1, x: 0, y: 0.85 }, { id: '🐦', on: 1, x: 0.5, y: 0.75 }], who: 'gabbiere',
        line: t('*Smettila*, è troppo bello! Gabbiani, *fermatelo* prima che io dica di sì!', '*Hör* auf, das klingt zu schön! Möwen, *haltet* ihn auf, bevor ich Ja sage!', '¡*Para* ya, suena demasiado bien! ¡Gaviotas, *paradlo* antes de que diga que sí!'), why: 'the sky full of gulls' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'pull', d: 3, sun: 1, sunX: 0.62, ride: { from: -0.1, to: 0.45 }, weather: 'dust', why: 'full speed under the gulls, on to the ship' }
    ].concat(lesson(
      l(['Per dire a un amico che cosa fare, usi l\'*imperativo*: *guarda!*, *prendi!* Per vietare: *non* guard*are!*', 'Wenn du einem Freund sagst, was er tun soll, nimmst du den *Imperativ*: *guarda!*, *prendi!* Beim Verbot: *non guardare!*'],
        ['Wenn du einem Freund sagst, was er tun soll, fallen „du“ und *-st* weg: du kommst, *komm!*', 'Per dire a un amico che cosa fare, togli «du» e *-st*: du kommst, *komm!*'],
        ['Para decirle a un amigo qué tiene que hacer, usas el *imperativo*: *¡mira!*, *¡come!* Para prohibir: *¡no mires!*', 'Wenn du einem Freund sagst, was er tun soll, nimmst du den *Imperativ*: *¡mira!*, *¡come!* Beim Verbot: *¡no mires!*']),
      [t('*Allaccia* la cintura di sicurezza!', '*Leg* den Sicherheitsgurt *an*!', '¡*Ponte* el cinturón de seguridad!'), t('*Tieniti* forte, l\'autobus parte!', '*Halt* dich fest, der Bus fährt los!', '¡*Agárrate* fuerte, que sale el autobús!'), t('*Non salire* così in alto!', '*Kletter* nicht so hoch!', '¡*No subas* tan alto!')],
      t('Il tuo amico ha sete. Che cosa gli dici?', 'Dein Freund hat Durst. Was sagst du zu ihm?', 'Tu amigo tiene sed. ¿Qué le dices?'),
      t('Bevi un po\' d\'acqua!', 'Trink einen Schluck Wasser!', '¡Bebe un poco de agua!'),
      ['Bere un po\' d\'acqua!', 'Trinken einen Schluck Wasser!', '¡Beber un poco de agua!', ['«Bere» è l\'infinito. A un amico dici «bevi».', '„Bere“ ist der Infinitiv. Zu einem Freund sagst du „bevi“.'], ['„Trinken“ ist der Infinitiv. Zu einem Freund sagst du „trink“.', '«Trinken» è l\'infinito. A un amico dici «trink».'], ['«Beber» es el infinitivo. A un amigo le dices «bebe».', '„Beber“ ist der Infinitiv. Zu einem Freund sagst du „bebe“.']],
      ['Beva un po\' d\'acqua!', 'Trinkst einen Schluck Wasser!', '¡Beba un poco de agua!', ['«Beva» si usa con il Lei. A un amico dici «bevi».', '„Beva“ sagst du, wenn du jemanden siezt. Zu einem Freund sagst du „bevi“.'], ['Beim Imperativ fällt „-st“ weg: Aus „du trinkst“ wird „trink“.', 'All\'imperativo cade «-st»: «du trinkst» diventa «trink».'], ['«Beba» se usa con «usted». A un amigo le dices «bebe».', '„Beba“ sagst du, wenn du jemanden siezt. Zu einem Freund sagst du „bebe“.']],
      l(['A un amico: *bevi!*', 'Zu einem Freund: *bevi!*'], ['Zu einem Freund: *trink!*', 'A un amico: *trink!*'], ['A un amigo: *¡bebe!*', 'Zu einem Freund: *¡bebe!*'])))
  };

  // =================================================================== 51 FRONTE TEMPORALE · cielo · futuro (de: werden, es: voy a) · the storm witch helps this time
  E.fronte_temporale = {
    title: t('La strega ti aiuta', 'Die Sturmhexe hilft dir', 'La bruja te ayuda'),
    set: 'tempesta', time: 'storm', tone: 'tense', weather: 'rain', score: 'dread',
    cast: { gr: GUZE_R },
    words: ['il temporale', 'la grandine', "l'arcobaleno", 'lassù'],
    pics: { 'il temporale': '⛈️', 'la grandine': '🧊', "l'arcobaleno": '🌈', 'lassù': '☝️' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'storm', angle: 'low', move: 'push', d: 3.6, cue: 'drone', weather: 'lightning', ride: { from: -0.8, to: -0.4 }, why: 'a wall of cloud, he rides straight at it' },
      { type: 'wide', size: 'ws', vista: 'storm', angle: 'low', move: 'static', voice: true, chars: [{ id: 'strega', x: 0.4, look: 'left' }], ride: { x: -0.5, still: 1 }, who: 'rider',
        line: t('Ciao, Strega della tempesta! Mi *lascerai* passare? Devo andare alla nave dell\'Ammiraglio.', 'Hallo, Sturmhexe! *Wirst* du mich *vorbeilassen*? Ich muss zum Schiff vom Admiral.', '¡Hola, bruja de la tormenta! ¿Me *dejarás* pasar? Tengo que ir al barco del Almirante.'), why: 'she waits in front of the storm' },
      { type: 'medium', size: 'ms', angle: 'low', move: 'static', chars: [{ id: 'strega', x: 0.2, look: 'left' }], who: 'strega', expr: 'happy', k: 0.4,
        line: t('Certo, ti *aiuterò* anche! Pure la mia casa è appesa alle sue catene.', 'Klar, ich *werde* dir sogar *helfen*! Mein Haus hängt nämlich auch an seinen Ketten.', '¡Claro, y además te *ayudaré*! Mi casa también cuelga de sus cadenas.'), why: 'the old enemy smiles' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'right' }], expr: 'shocked', k: 0.4,
        line: t('Grazie! E come mi *aiuterai*?', 'Danke! Wie *wirst* du mir denn *helfen*?', '¡Gracias! ¿Y cómo me *ayudarás*?'), why: 'he cannot believe it' },
      { type: 'wide', size: 'ews', vista: 'storm', angle: 'low', move: 'tiltup', hit: 'braam', voice: true, chars: [{ id: 'strega', x: -0.2, pose: 'up', look: 'up' }], who: 'strega',
        line: t('*Farò* un temporale così scuro che da lassù nessuno ti *vedrà*.', 'Ich *werde* ein so dunkles Gewitter *machen*, dass dich von dort oben niemand *sehen wird*.', '*Voy a hacer* una tormenta tan oscura que desde allí arriba nadie te *va a ver*.'), why: 'she lifts her arms, the clouds turn' },
      { type: 'wide', size: 'fs', vista: 'storm', angle: 'ground', move: 'track', d: 1.3, weather: 'rain', score: 'chase', ride: 1, why: 'low beside him, speed' },
      { type: 'wide', size: 'ws', vista: 'storm', angle: 'low', move: 'track', voice: true, ride: 1, who: 'gr',
        line: t('Campione, dietro il temporale c\'è il vecchio aeroporto. Lì *troverai* la postina!', 'Champion, hinter dem Gewitter liegt der alte Flugplatz. Dort *wirst* du die Postbotin *treffen*!', 'Campeón, detrás de la tormenta está el viejo aeropuerto. ¡Allí *vas a encontrar* a la cartera!'), why: 'he rides inside the storm' },
      { type: 'wide', size: 'ews', vista: 'storm', angle: 'high', move: 'pan', voice: true, ride: { from: -0.4, to: 0.1 }, who: 'rider',
        line: t('La postina? Ha una lettera per me?', 'Die Postbotin? Hat sie etwa einen Brief für mich?', '¿La cartera? ¿Tiene una carta para mí?'), why: 'tiny between the lightning' },
      { type: 'wide', size: 'ws', vista: 'storm', angle: 'low', move: 'static', voice: true, ride: 1, who: 'gr',
        line: t('Sì, da tua sorella Mila! Sbrigati però, tra poco *arriverà* la grandine.', 'Ja, von deiner Schwester Mila! Beeil dich aber, gleich *wird* es *hageln*.', '¡Sí, de tu hermana Mila! Date prisa, que dentro de poco *va a caer* granizo.'), why: 'he rides faster' },
      { type: 'wide', size: 'ews', time: 'overcast', angle: 'low', move: 'pull', d: 3, ride: { from: -0.1, to: 0.45 }, why: 'a bright gap in the clouds: the airfield' }
    ].concat(lesson(
      l(['Per parlare del futuro cambi la fine del verbo: *parlerò*, *prenderò*, *partirò*. Attento ad *andrò*, *verrò*, *avrò*.', 'Wenn du über die Zukunft sprichst, änderst du das Ende vom Verb: *parlerò*, *prenderò*, *partirò*. Unregelmäßig sind *andrò*, *verrò*, *avrò*.'],
        ['Wenn du über die Zukunft sprichst, nimmst du *werden*, und das andere Verb steht am Ende: Ich *werde* dich *anrufen*.', 'Per parlare del futuro usi *werden*, e l\'altro verbo va alla fine: Ich *werde* dich *anrufen*.'],
        ['Para hablar de tus planes dices *voy a*, *vas a*, *va a* y el verbo en infinitivo: *Voy a llamar*.', 'Wenn du über deine Pläne sprichst, sagst du *voy a*, *vas a*, *va a* und den Infinitiv: *Voy a llamar*.']),
      [t('Stasera *cucinerò* la pasta.', 'Heute Abend *werde* ich Nudeln *kochen*.', 'Esta noche *voy a cocinar* pasta.'), t('Domani *ci sarà* il sole.', 'Morgen *wird* die Sonne *scheinen*.', 'Mañana *va a hacer* sol.'), t('Dopo la pioggia *vedremo* l\'arcobaleno.', 'Nach dem Regen *werden* wir den Regenbogen *sehen*.', 'Después de la lluvia *vamos a ver* el arcoíris.')],
      t('Che cosa *farai* domani?', 'Was *wirst* du morgen *machen*?', '¿Qué *vas a hacer* mañana?'),
      t('Andrò al mare.', 'Ich werde ans Meer fahren.', 'Voy a ir a la playa.'),
      ['Anderò al mare.', 'Ich werde fahren ans Meer.', 'Voy ir a la playa.', ['«Andare» perde una vocale nel futuro: «andrò».', 'Bei „andare“ fällt im Futur ein Vokal weg: „andrò“.'], ['Fast richtig! Das Verb „fahren“ steht aber ganz am Ende.', 'Quasi giusto! Il verbo «fahren», però, va proprio alla fine.'], ['Falta «a»: se dice «voy a ir».', 'Da fehlt „a“: Es heißt „voy a ir“.']],
      ['Andrà al mare.', 'Ich wird ans Meer fahren.', 'Va a ir a la playa.', ['«Andrà» vale per lui o lei. Se parli di te, dici «andrò».', '„Andrà“ passt zu „er“ oder „sie“. Von dir selbst sagst du „andrò“.'], ['„Wird“ passt zu „er“ oder „sie“. Von dir selbst sagst du „ich werde“.', '«Wird» va con «er» o «sie». Se parli di te, dici «ich werde».'], ['«Va a» es para él o ella. Si hablas de ti, dices «voy a».', '„Va a“ passt zu „er“ oder „sie“. Von dir selbst sagst du „voy a“.']],
      l(['Io, domani: *andrò*.', 'Ich, morgen: *andrò*.'], ['*Werden* und das Verb am Ende: Ich *werde* ans Meer *fahren*.', '*Werden* e il verbo alla fine: Ich *werde* ans Meer *fahren*.'], ['*Voy a* más infinitivo: *voy a ir*.', '*Voy a* und Infinitiv: *voy a ir*.'])))
  };

  // =================================================================== 52 PIOGGIA SU TA' QALI · cielo · riflessivi · the postwoman brings Mila's letter: "I am coming by ship"
  E.pioggia_ta_qali = {
    title: t('Una lettera da Mila', 'Ein Brief von Mila', 'Una carta de Mila'),
    set: 'tempesta', time: 'overcast', tone: 'sad', weather: 'rain', score: 'grief',
    cast: { gr: GUZE_R, mr: { base: 'radio', name: t('MILA (LETTERA)', 'MILA (BRIEF)', 'MILA (CARTA)'), col: '#f2c230' } },
    words: ['la mongolfiera', 'sospeso', "l'aquilone", 'il volo'],
    pics: { 'la mongolfiera': '🎈', 'sospeso': '🏝️', "l'aquilone": '🪁', 'il volo': '🛫' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'pan', d: 3.6, cue: 'wind', ride: { from: -0.8, to: -0.3 }, why: 'an empty runway in the rain' },
      { type: 'wide', size: 'ws', vista: 'place', move: 'static', voice: true, props: [{ id: '🎈', x: 0.7, y: 0.3, s: 3 }], chars: [{ id: 'gorga', x: 0.35, pose: 'wave', look: 'left' }, { id: 'rider', x: -0.4, look: 'gorga' }], who: 'gorga',
        line: t('Eccoti, finalmente! *Mi presento*: sono Ġorġa, la postina.', 'Da bist du ja endlich! *Ich stelle mich* kurz *vor*: Ich bin Ġorġa, die Postbotin.', '¡Por fin llegas! *Me presento*: soy Ġorġa, la cartera.'), why: 'a woman, a balloon, nothing else' },
      { type: 'medium', size: 'mws', move: 'static', chars: [{ id: 'rider', x: -0.4, expr: 'happy', k: 0.4, look: 'gorga' }, { id: 'gorga', x: 0.4, look: 'rider' }], who: 'rider',
        line: t('Piacere! Con questo tempo è venuta davvero in mongolfiera?', '*Freut mich*! Sind Sie bei diesem Wetter wirklich mit dem Ballon gekommen?', '¡Encantado! ¿De verdad ha venido en globo con este tiempo?'), why: 'he looks at the wet balloon' },
      { type: 'medium', size: 'mcu', move: 'static', chars: [{ id: 'gorga', x: 0.2, look: 'left' }], who: 'gorga', expr: 'happy', k: 0.5,
        line: t('Certo, non *mi spavento* mica per un po\' di pioggia! Ecco la lettera di tua sorella.', 'Klar, *ich fürchte mich* doch nicht vor ein bisschen Regen! Hier, ein Brief von deiner Schwester.', 'Claro, ¡yo no *me asusto* por un poco de lluvia! Aquí está la carta de tu hermana.'), why: 'she takes the letter from her bag' },
      { type: 'insert', size: 'cu', frame: 'insert', move: 'push', prop: 'letter', score: 'home', who: 'mr',
        line: t('«Non sono più arrabbiata, *mi preoccupo* solo per te. Prendo la nave e vengo a Malta!»', '„Ich bin nicht mehr böse, *ich mache mir* nur Sorgen. Ich komme mit dem Schiff nach Malta!“', '«Ya no estoy enfadada, solo *me preocupo* por ti. ¡Cojo un barco y voy a Malta!».'), why: 'her handwriting, rain on the paper' },
      { type: 'wide', size: 'ews', vista: 'place', time: 'dawn', angle: 'low', move: 'push', d: 3.2, sun: 1, sunX: 0.62, chars: [{ id: 'rider', x: -0.2, behind: true }], why: 'the great moment: light breaks through, he holds the letter' },
      { type: 'wide', size: 'ws', vista: 'place', move: 'static', voice: true, chars: [{ id: 'rider', x: -0.4, look: 'gorga' }, { id: 'gorga', x: 0.4, look: 'rider' }], who: 'rider',
        line: t('Mila viene qui! *Mi sento* così felice!', 'Mila kommt hierher! *Ich freue mich* so sehr!', '¡Mila viene aquí! ¡*Me alegro* tanto!'), why: 'he turns to her' },
      { type: 'wide', size: 'ews', vista: 'islands', set: 'isole', time: 'overcast', angle: 'low', move: 'tiltup', voice: true, who: 'gorga',
        line: t('Che bello! Ma dove *si ferma* la sua nave, se il porto è sospeso in cielo?', 'Wie schön! Wo soll ihr Schiff denn anlegen, wenn der Hafen am Himmel hängt?', '¡Qué bien! ¿Y dónde *se queda* su barco, si el puerto está suspendido en el cielo?'), why: 'the harbour hangs in the clouds' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'static', voice: true, ride: 1, who: 'rider',
        line: t('È vero! Devo *sbrigarmi* e riportare giù Malta prima che arrivi.', 'Stimmt! Dann muss *ich mich beeilen* und Malta runterholen, bevor sie ankommt.', '¡Es verdad! Tengo que *darme* prisa y bajar Malta antes de que llegue.'), why: 'he rides off' },
      { type: 'wide', size: 'ews', angle: 'low', move: 'pull', voice: true, sun: 1, sunX: 0.62, out: { kind: 'match', shape: 'sun', own: true, x: 0.62, y: 0.6, s: 0.12 }, ride: { from: -0.1, to: 0.45 }, who: 'gr',
        line: t('Prima però *riposati* un attimo da me, nell\'occhio del ciclone! Qui non piove.', '*Ruh dich* vorher kurz bei mir *aus*! Im Auge des Sturms regnet es nicht.', '¡Antes *relájate* un poco conmigo, en el ojo del ciclón! Aquí no llueve.'), why: 'on to the bright hole in the storm' }
    ].concat(lesson(
      l(['Con alcuni verbi serve un pronome che cambia con la persona: *mi* lavo, *ti* lavi, *si* lava.', 'Manche Verben brauchen ein Pronomen, das zur Person passt: *mi* lavo, *ti* lavi, *si* lava.'],
        ['Manche Verben brauchen ein Pronomen, das zur Person passt: ich freue *mich*, du freust *dich*, er freut *sich*.', 'Con alcuni verbi serve un pronome che cambia con la persona: ich freue *mich*, du freust *dich*, er freut *sich*.'],
        ['Algunos verbos necesitan un pronombre que cambia con la persona: *me* lavo, *te* lavas, *se* lava.', 'Manche Verben brauchen ein Pronomen, das zur Person passt: *me* lavo, *te* lavas, *se* lava.']),
      [t('*Mi lavo* le mani prima di mangiare.', 'Ich *wasche mir* vor dem Essen die Hände.', '*Me lavo* las manos antes de comer.'), t('I bambini *si divertono* con l\'aquilone.', 'Die Kinder *amüsieren sich* mit dem Drachen.', 'Los niños *se divierten* con la cometa.'), t('Dopo il volo *ci riposiamo*.', 'Nach dem Flug *ruhen* wir *uns aus*.', 'Después del vuelo *nos relajamos*.')],
      t('Come *ti senti* oggi?', 'Wie *fühlst* du *dich* heute?', '¿Cómo *te sientes* hoy?'),
      t('Mi sento bene.', 'Ich fühle mich gut.', 'Me siento bien.'),
      ['Si sento bene.', 'Ich fühle sich gut.', 'Se siento bien.', ['«Si» va con lui o lei. Se parli di te, dici «mi».', '„Si“ passt zu „er“ oder „sie“. Von dir selbst sagst du „mi“.'], ['„Sich“ passt zu „er“ oder „sie“. Von dir selbst sagst du „mich“.', '«Sich» va con «er» o «sie». Se parli di te, dici «mich».'], ['«Se» va con él o ella. Si hablas de ti, dices «me».', '„Se“ passt zu „er“ oder „sie“. Von dir selbst sagst du „me“.']],
      ['Mi sente bene.', 'Ich fühlst mich gut.', 'Me siente bien.', ['Il pronome è giusto, ma con «io» il verbo è «sento».', 'Das Pronomen stimmt, aber bei „ich“ heißt das Verb „sento“.'], ['Das Pronomen stimmt, aber bei „ich“ heißt das Verb „fühle“.', 'Il pronome è giusto, ma con «ich» il verbo è «fühle».'], ['El pronombre está bien, pero con «yo» el verbo es «siento».', 'Das Pronomen stimmt, aber bei „ich“ heißt das Verb „siento“.']],
      l(['Io: *mi sento*.', 'Ich: *mi sento*.'], ['Ich: *ich fühle mich*.', 'Io: *ich fühle mich*.'], ['Yo: *me siento*.', 'Ich: *me siento*.'])))
  };

  // =================================================================== 53 OCCHIO DEL CICLONE · cielo · condizionale (de: möchte, es: me gustaría) · tea in the eye of the storm
  E.occhio_ciclone = {
    title: t('Tè in mezzo alla tempesta', 'Tee mitten im Sturm', 'Té en medio de la tormenta'),
    set: 'cielo', time: 'golden', tone: 'warm', score: 'silence',
    cast: { gr: GUZE_R },
    words: ['la mongolfiera', 'la vertigine', "l'antenna", 'il volo'],
    pics: { 'la mongolfiera': '🎈', 'la vertigine': '😵‍💫', "l'antenna": '📡', 'il volo': '🛫' },
    shots: [
      { type: 'wide', size: 'ews', angle: 'eye', move: 'crane', d: 4, reveal: 1, cue: 'silence', sun: 1, sunX: 0.62, 'in': { kind: 'match', shape: 'sun', own: true, x: 0.62, y: 0.6, s: 0.12 }, chars: [{ id: 'guze', x: 0.2, look: 'left' }], why: 'walls of cloud all around, in the middle sun and a man with a teapot' },
      { type: 'wide', size: 'ws', angle: 'low', move: 'static', props: [{ id: '🫖', x: 0.1, y: 0.1 }], chars: [{ id: 'guze', x: 0.4, pose: 'wave', look: 'left' }, { id: 'rider', x: -0.45, look: 'guze' }], who: 'guze',
        line: t('Eccoti, Campione! Siediti, qui in mezzo alla tempesta è tutto tranquillo.', 'Da bist du ja, Champion! Setz dich, hier mitten im Sturm ist es ganz ruhig.', '¡Aquí estás, campeón! Siéntate, aquí en medio de la tormenta está todo tranquilo.'), why: 'tea table in the light' },
      { type: 'medium', size: 'mws', move: 'static', props: [{ id: '🫖', x: 0, y: 0.1 }], chars: [{ id: 'rider', x: -0.4, expr: 'happy', k: 0.5, look: 'guze' }, { id: 'guze', x: 0.4, look: 'rider' }], who: 'rider',
        line: t('Che bello! Sei venuto anche tu con la mongolfiera della postina?', 'Ist das schön! Bist du auch mit dem Ballon von der Postbotin gekommen?', '¡Qué bonito! ¿Tú también has venido en el globo de la cartera?'), why: 'he sits down' },
      { type: 'medium', size: 'mcu', move: 'static', chars: [{ id: 'guze', x: 0.2, pose: 'mug', look: 'left' }], who: 'guze', expr: 'happy', k: 0.4,
        line: t('Sì, e ho ancora le vertigini! *Vorresti* un tè?', 'Ja, und mir ist immer noch schwindlig! *Möchtest* du einen Tee?', 'Sí, ¡y todavía tengo vértigo! ¿*Te gustaría* tomar un té?'), why: 'he holds the cup with both hands' },
      { type: 'wide', size: 'ews', angle: 'high', move: 'pull', voice: true, chars: [{ id: 'rider', x: -0.12, look: 'right' }, { id: 'guze', x: 0.12, look: 'left' }], who: 'rider',
        line: t('Volentieri! *Resterei* qui tutto il giorno.', 'Sehr gern! Am liebsten *würde* ich den ganzen Tag hier *bleiben*.', '¡Con mucho gusto! *Me quedaría* aquí todo el día.'), why: 'two dots in the eye of the storm' },
      { type: 'wide', size: 'ws', angle: 'low', move: 'static', voice: true, sun: 1, sunX: 0.62, chars: [{ id: 'rider', x: -0.2, behind: true }, { id: 'guze', x: 0.2, behind: true }], who: 'guze',
        line: t('Anch\'io. Che cosa *ti piacerebbe* fare quando tutto sarà finito?', 'Ich auch. Was *möchtest* du denn machen, wenn das alles vorbei ist?', 'Yo también. ¿Qué *te gustaría* hacer cuando todo termine?'), why: 'both look at the light, from behind' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'right' }], expr: 'happy', k: 0.4,
        line: t('*Vorrei* stare con mia sorella in riva al mare. E tu?', 'Ich *möchte* mit meiner Schwester am Meer sitzen. Was *möchtest* du machen?', '*Me gustaría* sentarme con mi hermana junto al mar. ¿Y a ti?'), why: 'he thinks of her' },
      { type: 'close', size: 'cu', move: 'push', who: 'guze', chars: [{ id: 'guze', x: 0.2, look: 'down' }], expr: 'worried', k: 0.4,
        line: t('*Vorrei* dare finalmente la mia lettera d\'amore a Nonna, ma non ho ancora il coraggio.', 'Ich *möchte* Nonna endlich meinen Liebesbrief geben, aber ich traue mich immer noch nicht.', '*Me gustaría* darle por fin mi carta de amor a Nonna, pero todavía no me atrevo.'), why: 'he looks into his cup' },
      { type: 'wide', size: 'ws', angle: 'low', move: 'static', voice: true, chars: [{ id: 'guze', x: -0.45, pose: 'wave', look: 'right' }], ride: { from: 0, to: 0.3 }, who: 'guze',
        line: t('Non dirle niente, eh! A Ħal Far c\'è un\'antenna: da lì *potresti* chiamare Mila.', 'Verrat ihr bloß nichts! Übrigens steht in Ħal Far eine Antenne, damit *könntest* du Mila anrufen.', '¡No le digas nada, eh! En Ħal Far hay una antena: desde allí *podrías* llamar a Mila.'), why: 'goodbye' },
      { type: 'wide', size: 'ews', time: 'dusk', angle: 'low', move: 'pull', d: 2.6, ride: { from: -0.1, to: 0.45 }, why: 'out of the light, back into the storm' }
    ].concat(lesson(
      l(['Per chiedere qualcosa con gentilezza usi il *condizionale*: *vorrei* un tè, *potresti* aiutarmi?', 'Wenn du höflich um etwas bittest, nimmst du das *Condizionale*: *vorrei* un tè, *potresti* aiutarmi?'],
        ['Wenn du höflich sagst, was du willst, nimmst du *ich möchte*. Das zweite Verb steht am Ende: Ich *möchte* Tee *trinken*.', 'Per dire con gentilezza che cosa vuoi, usi *ich möchte*. Il secondo verbo va alla fine: Ich *möchte* Tee *trinken*.'],
        ['Para decir con amabilidad lo que quieres, usas *me gustaría* y el infinitivo: *Me gustaría beber* un té.', 'Wenn du höflich sagst, was du willst, nimmst du *me gustaría* und den Infinitiv: *Me gustaría beber* un té.']),
      [t('*Vorrei* prenotare un volo per Malta.', 'Ich *möchte* einen Flug nach Malta *buchen*.', '*Me gustaría reservar* un vuelo a Malta.'), t('*Potresti* aprire la finestra?', '*Könntest* du das Fenster *aufmachen*?', '¿*Podrías* abrir la ventana?'), t('*Mi piacerebbe* imparare a cucinare.', 'Ich *möchte* gern *kochen lernen*.', '*Me gustaría aprender* a cocinar.')],
      t('Che cosa *vorresti* bere?', 'Was *möchtest* du trinken?', '¿Qué *te gustaría* beber?'),
      t('Vorrei un tè.', 'Ich möchte einen Tee trinken.', 'Me gustaría beber un té.'),
      ['Volerei un tè.', 'Ich möchte trinken einen Tee.', 'Yo gustaría beber un té.', ['Quasi! Il condizionale di «volere» è irregolare: «vorrei».', 'Fast! Das Condizionale von „volere“ ist unregelmäßig: „vorrei“.'], ['Fast richtig! Nach „ich möchte“ steht das zweite Verb aber ganz am Ende.', 'Quasi giusto! Dopo «ich möchte», però, il secondo verbo va alla fine.'], ['Con «gustar» no dices «yo», sino «me»: me gustaría.', 'Bei „gustar“ sagst du nicht „yo“, sondern „me“: me gustaría.']],
      ['Vorrai un tè.', 'Ich möchtest einen Tee trinken.', 'Me gustaría bebo un té.', ['«Vorrai» è il futuro di «tu». Se parli di te, dici «vorrei».', '„Vorrai“ ist das Futur für „du“. Von dir selbst sagst du „vorrei“.'], ['„Möchtest“ passt zu „du“. Von dir selbst sagst du „ich möchte“.', '«Möchtest» va con «du». Se parli di te, dici «ich möchte».'], ['Después de «me gustaría» va el infinitivo: «beber».', 'Nach „me gustaría“ kommt der Infinitiv: „beber“.']],
      l(['Con gentilezza: *vorrei*.', 'Höflich: *vorrei*.'], ['*Ich möchte* und das Verb am Ende: *trinken*.', '*Ich möchte* e il verbo alla fine: *trinken*.'], ['*Me gustaría* más infinitivo: *beber*.', '*Me gustaría* und Infinitiv: *beber*.'])))
  };

  // =================================================================== 54 ĦAL FAR, IN CIELO · cielo · pronomi · with the old aerial he hears Mila's real voice for a few seconds
  E.hal_far_cielo = {
    title: t('La voce di Mila', 'Milas Stimme', 'La voz de Mila'),
    set: 'tempesta', time: 'night', tone: 'warm', weather: 'fog', score: 'mystery',
    cast: { gr: GUZE_R, mr: MILA_R },
    words: ["l'antenna", 'alto', 'il biplano', "l'aquilone"],
    pics: { "l'antenna": '📡', 'alto': '🗼', 'il biplano': '🛩️', "l'aquilone": '🪁' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'pan', d: 3.6, cue: 'drone', ride: { from: -0.7, to: -0.1 }, why: 'an island in the moonlight, he is alone' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'static', voice: true, props: [{ id: 'radio', x: 0.2, y: 0.05 }], chars: [{ id: 'rider', x: -0.2, look: 'right' }], who: 'rider',
        line: t('Ġużè, sono in alto, all\'antenna, ma qui ci sono due cavi! Quale devo prendere?', 'Ġużè, ich bin oben bei der Antenne, aber hier hängen zwei Kabel! Welches soll ich nehmen?', '¡Ġużè, estoy arriba, en la antena, pero aquí hay dos cables! ¿Cuál tengo que coger?'), why: 'an old radio station in the fog' },
      { type: 'insert', size: 'cu', frame: 'insert', move: 'static', prop: 'cables', who: 'gr',
        line: t('Prendi quello rosso e collega*lo* alla radio. Quello nero non toccar*lo*!', 'Nimm das rote und steck *es* ins Funkgerät. Das schwarze fass bitte nicht an!', 'Coge el rojo y conécta*lo* a la radio. ¡El negro no *lo* toques!'), why: 'two cables' },
      { type: 'medium', size: 'ms', move: 'static', props: [{ id: 'radio', x: 0.35, y: 0.2 }], chars: [{ id: 'rider', x: -0.24, pose: 'reach', look: 'radio' }], who: 'rider', expr: 'worried', k: 0.4,
        line: t('Fatto, *l\'*ho collegato! Mila, *mi* senti?', 'So, ich habe *es* angeschlossen! Mila, kannst du *mich* hören?', '¡Ya *lo* he conectado! Mila, ¿*me* oyes?'), why: 'he turns the knob' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'push', d: 2.4, score: 'silence', sun: 1, sunX: 0.62, chars: [{ id: 'rider', x: -0.1, behind: true }], why: 'nothing but noise, he waits' },
      { type: 'close', size: 'cu', move: 'push', score: 'home', voice: true, chars: [{ id: 'rider', x: -0.2, expr: 'happy', k: 0.5, look: 'right' }], who: 'mr',
        line: t('Sì, *ti* sento! Che bello! Sai quanto *mi* sei mancato?', 'Ja, ich höre *dich*! Ach, wie schön! Weißt du, wie sehr ich *dich* vermisst habe?', '¡Sí, *te* oigo! ¡Qué alegría! ¿Sabes cuánto *te* he echado de menos?'), why: 'the great moment: his face, her voice' },
      { type: 'wide', size: 'ws', vista: 'place', move: 'static', voice: true, chars: [{ id: 'rider', x: -0.2, look: 'radio' }], props: [{ id: 'radio', x: 0.2, y: 0.05 }], who: 'rider',
        line: t('Anche tu *mi* sei mancata tanto! Quando arrivi?', 'Ich *dich* auch! Wann kommst du denn an?', '¡Yo a ti también! ¿Cuándo llegas?'), why: 'alone with the radio' },
      { type: 'wide', size: 'ews', vista: 'sea', set: 'mare', time: 'night', angle: 'low', move: 'pan', voice: true, props: [{ id: 'boat', x: 0.2, y: 0.02 }], who: 'mr',
        line: t('Tra due giorni! Sono già sulla nave, vengo da te!', 'In zwei Tagen! Ich bin schon auf dem Schiff und komme zu dir!', '¡En dos días! Ya estoy en el barco, ¡voy a ver*te*!'), why: 'her ship, tiny on the dark sea; the line breaks' },
      { type: 'wide', size: 'ws', vista: 'place', move: 'static', voice: true, hit: 'silence', chars: [{ id: 'rider', x: -0.2, look: 'right' }], who: 'rider',
        line: t('Mila? Pronto? È caduta la linea, e non le ho nemmeno chiesto scusa!', 'Mila? Hallo? Jetzt ist die Verbindung weg, und ich konnte mich nicht mal entschuldigen!', '¿Mila? ¿Hola? ¡Se ha cortado, y ni siquiera le he pedido perdón!'), why: 'noise again' },
      { type: 'wide', size: 'ews', vista: 'place', time: 'dawn', angle: 'low', move: 'pull', voice: true, ride: { from: -0.1, to: 0.45 }, who: 'gr',
        line: t('Allora vai alla nave dell\'Ammiraglio! Attento però ai tre biplani che *la* difendono.', 'Dann fahr zum Schiff vom Admiral! Pass aber auf die drei Doppeldecker auf, die *es* bewachen.', '¡Entonces ve al barco del Almirante! Cuidado, eso sí, con los tres biplanos que *lo* vigilan.'), why: 'first light, three planes on the horizon' }
    ].concat(lesson(
      l(['Per non ripetere un nome usi un pronome: Vedo Luca, *lo* vedo. Vedo Anna, *la* vedo.', 'Damit du ein Nomen nicht wiederholst, nimmst du ein Pronomen: Vedo Luca, *lo* vedo. Vedo Anna, *la* vedo.'],
        ['Damit du ein Nomen nicht wiederholst, nimmst du ein Pronomen: Ich sehe den Mann, ich sehe *ihn*.', 'Per non ripetere un nome usi un pronome: Ich sehe den Mann, ich sehe *ihn*.'],
        ['Para no repetir un nombre usas un pronombre: Veo a Luis, *lo* veo. Veo a Ana, *la* veo.', 'Damit du ein Nomen nicht wiederholst, nimmst du ein Pronomen: Veo a Luis, *lo* veo. Veo a Ana, *la* veo.']),
      [t('L\'aquilone? *L\'*ho messo in macchina.', 'Der Drachen? Ich habe *ihn* ins Auto gelegt.', '¿La cometa? *La* he puesto en el coche.'), t('Chiamo Luca e *gli* chiedo l\'indirizzo.', 'Ich rufe Luca an und frage *ihn* nach der Adresse.', 'Llamo a Luis y *le* pregunto la dirección.'), t('*Ci* vediamo domani?', 'Sehen wir *uns* morgen?', '¿*Nos* vemos mañana?')],
      t('Hai chiamato tua sorella?', 'Hast du deine Schwester angerufen?', '¿Has llamado a tu hermana?'),
      t('Sì, l\'ho chiamata ieri.', 'Ja, ich habe sie gestern angerufen.', 'Sí, la llamé ayer.'),
      ['Sì, ho la chiamata ieri.', 'Ja, ich habe ihr gestern angerufen.', 'Sí, llamé la ayer.', ['Il pronome va prima di «ho»: l\'ho chiamata.', 'Das Pronomen steht vor „ho“: l\'ho chiamata.'], ['Wen rufst du an? „Sie“. Bei „anrufen“ brauchst du den Akkusativ.', 'Chi chiami? «Sie». Con «anrufen» serve l\'accusativo.'], ['El pronombre va antes del verbo: la llamé.', 'Das Pronomen steht vor dem Verb: la llamé.']],
      ['Sì, gli ho chiamato ieri.', 'Ja, ich habe ihn gestern angerufen.', 'Sí, lo llamé ayer.', ['«Gli» vuol dire «a lui». Per tua sorella dici «la» o «l\'».', '„Gli“ heißt „ihm“. Bei deiner Schwester sagst du „la“ oder „l\'“.'], ['„Ihn“ passt zu deinem Bruder. Bei deiner Schwester sagst du „sie“.', '«Ihn» va bene per tuo fratello. Per tua sorella dici «sie».'], ['«Lo» va bien para tu hermano. Para tu hermana dices «la».', '„Lo“ passt zu deinem Bruder. Bei deiner Schwester sagst du „la“.']],
      l(['Mia sorella: *l\'*ho chiamat*a*.', 'Meine Schwester: *l\'*ho chiamat*a*.'], ['Meine Schwester: ich habe *sie* angerufen.', 'Mia sorella: ich habe *sie* angerufen.'], ['Mi hermana: *la* llamé.', 'Meine Schwester: *la* llamé.'])))
  };

  // =================================================================== 55 CIELO 1940 · cielo · congiuntivo (de: Dativ, es: subjuntivo) · BOSS LEVEL (three biplanes) · the rust on their wings makes them guard the Ark
  E.cielo_1940 = {
    title: t('Tre vecchi biplani', 'Drei alte Doppeldecker', 'Tres viejos biplanos'),
    set: 'cielo', time: 'golden', tone: 'sad', score: 'grief',
    cast: { gr: GUZE_R, nr: NONNA_R },
    words: ['il biplano', 'il pilota', 'alto', 'il volo'],
    pics: { 'il biplano': '🛩️', 'il pilota': '🧑‍✈️', 'alto': '🗼', 'il volo': '🛫' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'static', d: 3.8, cue: 'drone', sun: 1, sunX: 0.6, ride: { from: -0.8, to: -0.4 }, props: [{ id: '🛩️', on: 1, x: 0, y: 0.75, s: 0.5 }, { id: '🛩️', on: 1, x: 0.2, y: 0.82, s: 0.5 }, { id: '🛩️', on: 1, x: 0.4, y: 0.75, s: 0.5 }], why: 'three black planes in front of the sun' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'track', voice: true, props: [{ id: 'bike', x: -0.45, y: 0.2, rider: true, go: { x: -0.2, y: 0.24 } }, { id: '🛩️', on: 1, x: 0.15, y: 0.75, s: 0.7, go: { x: -0.05 } }, { id: '🛩️', on: 1, x: 0.4, y: 0.85, s: 0.7, go: { x: 0.2 } }, { id: '🛩️', on: 1, x: 0.65, y: 0.7, s: 0.7, go: { x: 0.45 } }], who: 'gr',
        line: t('Vedi quei tre biplani, là in alto? I loro piloti hanno difeso Malta nel 1940.', 'Siehst du die drei Doppeldecker da oben? *Mit denen* haben mutige Piloten 1940 Malta verteidigt.', '¿Ves esos tres biplanos allí en lo alto? Sus pilotos defendieron Malta en 1940.'), why: 'he rides under them' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'up' }], expr: 'confused', k: 0.4,
        line: t('Perché allora adesso difendono la nave che ha rubato Malta?', 'Warum helfen sie dann jetzt *dem Schiff*, das Malta gestohlen hat?', '¿Por qué defienden ahora el barco que ha robado Malta?'), why: 'he does not understand' },
      { type: 'wide', size: 'ews', place: 0, angle: 'low', move: 'push', colossus: 'arca', hit: 'braam', voice: true, who: 'gr',
        line: t('Non credo che lo *vogliano*. Nei motori c\'è la ruggine della nave, ed è lei che li guida.', 'Das wollen sie gar nicht. In den Motoren sitzt der Rost *von diesem Schiff* und steuert sie.', 'No creo que *quieran* hacerlo. En los motores tienen óxido de ese barco, y el óxido los controla.'), why: 'the Ark, and three small planes before it' },
      { type: 'wide', size: 'ews', vista: 'city', set: 'city', time: 'dawn', angle: 'low', move: 'pan', score: 'home', focus: 'soft', voice: true, who: 'nr',
        line: t('Mia madre li salutava ogni mattina e gridava: «Spero che *torniate* tutti a casa!»', 'Meine Mutter hat *ihnen* jeden Morgen zugewinkt und gerufen: „Kommt alle gut nach Hause!“', 'Mi madre los saludaba cada mañana y gritaba: «¡Espero que *volváis* todos a casa!».'), why: 'the old town in the morning light of 1940' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'high', move: 'static', d: 2.4, score: 'silence', ride: { x: 0, still: 1 }, why: 'he has stopped, all alone in the sky' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'up' }], expr: 'determined', k: 0.6,
        line: t('Allora voglio che *tornino* a casa anche loro. Li libero dalla ruggine!', 'Dann helfe ich *ihnen* jetzt nach Hause und befreie sie *von dem Rost*!', 'Entonces quiero que ellos también *vuelvan* a casa. ¡Voy a quitarles el óxido!'), why: 'he decides' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'whip', score: 'chase', shake: 0.4, voice: true, props: [{ id: 'bike', x: -0.3, y: 0.2, rider: true, go: { x: 0, y: 0.24 } }, { id: '🛩️', on: 1, x: 0.6, y: 0.8, s: 1.4 }], who: 'gr',
        line: t('Sta\' attento, però! Temo che ti *sparino* addosso.', 'Sei aber vorsichtig *mit ihnen*! Ich fürchte, dass sie auf dich schießen.', '¡Ten mucho cuidado! Temo que te *disparen*.'), why: 'a plane dives at him' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'pull', d: 3, sun: 1, sunX: 0.62, ride: { from: -0.1, to: 0.45 }, props: [{ id: '🛩️', on: 1, x: 0.8, y: 0.75, s: 0.6, go: { x: 0.1 } }], why: 'he rides towards them' }
    ].concat(lesson(
      l(['Dopo *penso che*, *spero che* e *voglio che* usi il *congiuntivo*: Spero che tu *stia* bene.', 'Nach *penso che*, *spero che* und *voglio che* nimmst du den *Congiuntivo*: Spero che tu *stia* bene.'],
        ['Nach *mit*, *bei*, *von*, *zu* und Verben wie *helfen* steht der Dativ: Ich helfe *dem* Kind.', 'Dopo *mit*, *bei*, *von*, *zu* e verbi come *helfen* c\'è il dativo: Ich helfe *dem* Kind.'],
        ['Después de *quiero que*, *espero que* y *ojalá* usas el *subjuntivo*: Espero que *estés* bien.', 'Nach *quiero que*, *espero que* und *ojalá* nimmst du den *Subjuntivo*: Espero que *estés* bien.']),
      [l(['Spero che il volo *sia* puntuale.', 'Ich hoffe, dass der Flug pünktlich ist.'], ['Ich spiele *mit dem* Hund.', 'Gioco con il cane.'], ['Espero que el vuelo *sea* puntual.', 'Ich hoffe, dass der Flug pünktlich ist.']),
        l(['Penso che Anna *abbia* ragione.', 'Ich glaube, dass Anna recht hat.'], ['Heute esse ich *bei meiner* Oma.', 'Oggi mangio da mia nonna.'], ['Quiero que *vengas* conmigo.', 'Ich möchte, dass du mit mir kommst.']),
        l(['Voglio che tu *venga* con me.', 'Ich möchte, dass du mit mir kommst.'], ['Hilfst du *mir* bitte?', 'Mi aiuti, per favore?'], ['Ojalá *tengamos* suerte.', 'Hoffentlich haben wir Glück.'])],
      l(['Che tempo farà domani?', 'Wie wird morgen das Wetter?'], ['Wie fährst du zur Arbeit?', 'Come vai al lavoro?'], ['¿Qué tiempo va a hacer mañana?', 'Wie wird morgen das Wetter?']),
      { L: { it: t('Spero che ci sia il sole.', 'Ich hoffe, dass die Sonne scheint.', 'Espero que haga sol.'), de: t('Vado con l\'autobus.', 'Ich fahre mit dem Bus.', 'Voy en autobús.'), es: t('Spero che ci sia il sole.', 'Ich hoffe, dass die Sonne scheint.', 'Espero que haga sol.') } },
      ['Spero che c\'è il sole.', 'Ich fahre mit der Bus.', 'Espero que hace sol.', ['Dopo «spero che» serve il congiuntivo: «c\'è» diventa «ci sia».', 'Nach „spero che“ brauchst du den Congiuntivo: Aus „c\'è“ wird „ci sia“.'], ['Nach „mit“ steht der Dativ: Aus „der Bus“ wird „dem Bus“.', 'Dopo «mit» c\'è il dativo: «der Bus» diventa «dem Bus».'], ['Después de «espero que» va el subjuntivo: «hace» se convierte en «haga».', 'Nach „espero que“ brauchst du den Subjuntivo: Aus „hace“ wird „haga“.']],
      ['Spero che ci siano il sole.', 'Ich fahre mit den Bus.', 'Espero que hacer sol.', ['«Siano» è plurale, ma il sole è uno solo: «ci sia».', '„Siano“ ist Plural, aber es gibt nur eine Sonne: „ci sia“.'], ['„Den Bus“ ist Akkusativ. Nach „mit“ brauchst du den Dativ: „dem Bus“.', '«Den Bus» è accusativo. Dopo «mit» serve il dativo: «dem Bus».'], ['«Hacer» es el infinitivo. Después de «espero que» dices «haga».', '„Hacer“ ist der Infinitiv. Nach „espero que“ sagst du „haga“.']],
      l(['*Spero che* + congiuntivo: *ci sia*.', '*Spero che* + Congiuntivo: *ci sia*.'], ['*Mit* + Dativ: mit *dem* Bus.', '*Mit* + dativo: mit *dem* Bus.'], ['*Espero que* + subjuntivo: *haga*.', '*Espero que* + Subjuntivo: *haga*.'])))
  };

  // =================================================================== 56 ARCA, IL PONTE · cielo · presente (de: Wortstellung) · on board: the Admiral is very polite and collects islands
  E.arca_ponte = {
    title: t('A bordo dell\'Arca', 'An Bord der Arche', 'A bordo del Arca'),
    set: 'arca', time: 'day', tone: 'funny', score: 'march',
    cast: { gr: GUZE_R, ar: ADMIRAL_R, guardia: GUARDIA },
    words: ["l'ammiraglio", "l'elica", 'il volo', 'il pilota'],
    pics: { "l'ammiraglio": '🎖️', "l'elica": '🌀', 'il volo': '🛫', 'il pilota': '🧑‍✈️' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'ark', time: 'golden', angle: 'low', move: 'push', d: 3.6, cue: 'drone', ride: { from: -0.6, to: -0.2 }, why: 'a deck as wide as a desert' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'static', voice: true, chars: [{ id: 'rider', x: -0.4, look: 'up' }], who: 'ar',
        line: t('Benvenuto sull\'Arca! Stia attento alle eliche e si pulisca le scarpe, per favore.', 'Herzlich willkommen auf der Arche! Bitte passen Sie auf die Propeller auf und putzen Sie Ihre Schuhe ab.', '¡Bienvenido al Arca! Tenga cuidado con las hélices y límpiese los zapatos, por favor.'), why: 'a loudspeaker as big as a house' },
      { type: 'medium', size: 'cowboy', angle: 'low', move: 'static', chars: [{ id: 'guardia', x: 0.4, pose: 'crossed', look: 'rider' }, { id: 'rider', x: -0.4, look: 'guardia' }], who: 'guardia', expr: 'angry', k: 0.4,
        line: t('Alt! Che cosa *fa* Lei sulla nostra nave?', 'Halt! Was *machen* Sie hier auf unserem Schiff?', '¡Alto! ¿Qué *hace* usted en nuestro barco?'), why: 'a guard in the way' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'right' }], expr: 'determined', k: 0.5,
        line: t('Buongiorno! *Cerco* l\'Ammiraglio, perché *voglio* riportare a casa Malta.', 'Guten Tag! Ich *suche* den Admiral, weil ich Malta wieder nach Hause bringen *will*.', '¡Buenos días! *Busco* al Almirante, porque *quiero* llevar Malta de vuelta a casa.'), why: 'polite, but firm' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'tiltup', hit: 'braam', voice: true, chars: [{ id: 'ammiraglio', x: 0.35, pose: 'hips', look: 'left' }, { id: 'rider', x: -0.5, look: 'ammiraglio' }], who: 'ammiraglio',
        line: t('A casa? Io *colleziono* isole, e Malta *è* la più bella di tutte!', 'Nach Hause? Ich *sammle* doch Inseln, und Malta *ist* die schönste von allen!', '¿A casa? ¡Yo *colecciono* islas, y Malta *es* la más bonita de todas!'), why: 'the Admiral, high above him' },
      { type: 'wide', size: 'ews', vista: 'islands', set: 'isole', angle: 'high', move: 'pan', d: 3.4, why: 'the great moment: his collection, island after island on chains' },
      { type: 'medium', size: 'ms', move: 'static', chars: [{ id: 'rider', x: -0.24, pose: 'point', look: 'right' }], who: 'rider', expr: 'angry', k: 0.4,
        line: t('Su quell\'isola però *vive* della gente! *Deve* restituirla subito.', 'Auf dieser Insel *wohnen* aber Leute! Sie *müssen* sie sofort zurückgeben.', '¡En esa isla *vive* gente! *Tiene* que devolverla ahora mismo.'), why: 'he points at Malta' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'eye', move: 'static', voice: true, chars: [{ id: 'ammiraglio', x: 0.4, look: 'left' }], who: 'ammiraglio',
        line: t('No, mi dispiace. Però se *vuole* può restare a pranzo: *mangio* sempre da solo.', 'Nein, tut mir leid. Sie *dürfen* aber gern zum Mittagessen bleiben, ich *esse* nämlich immer allein.', 'No, lo siento. Si *quiere*, puede quedarse a comer, porque siempre *como* solo.'), why: 'one man on an empty deck' },
      { type: 'wide', size: 'ews', vista: 'place', time: 'dusk', angle: 'low', move: 'pull', voice: true, ride: { from: -0.1, to: 0.45 }, who: 'gr',
        line: t('Non restare lì, Campione! *Cerca* la sala macchine, così *fermiamo* la nave.', 'Bleib nicht da, Champion! *Such* lieber den Maschinenraum, dann *können* wir das Schiff stoppen.', '¡No te quedes ahí, campeón! Busca la sala de máquinas y así *paramos* el barco.'), why: 'he rides on towards the gun towers' }
    ].concat(lesson(
      l(['Con il *presente* dici che cosa fai adesso o di solito. La fine cambia: *leggo*, *leggi*, *legge*.', 'Mit dem *Präsens* sagst du, was du jetzt oder immer machst. Das Ende ändert sich: *leggo*, *leggi*, *legge*.'],
        ['Im deutschen Satz steht das Verb an zweiter Stelle, das Subjekt manchmal erst danach: Heute *esse ich* Suppe.', 'Nella frase tedesca il verbo sta al secondo posto, e a volte il soggetto viene dopo: Heute *esse ich* Suppe.'],
        ['Con el *presente* dices qué haces ahora o siempre. El final cambia: *leo*, *lees*, *lee*.', 'Mit dem *Präsens* sagst du, was du jetzt oder immer machst. Das Ende ändert sich: *leo*, *lees*, *lee*.']),
      [t('Oggi il volo *parte* alle otto.', 'Heute *geht* der Flug um acht.', 'Hoy el vuelo *sale* a las ocho.'), t('La mattina il pilota *beve* un caffè.', 'Am Morgen *trinkt* der Pilot einen Kaffee.', 'Por la mañana el piloto *toma* un café.'), t('Dopo il lavoro *andiamo* al mare.', 'Nach der Arbeit *fahren* wir ans Meer.', 'Después del trabajo *vamos* a la playa.')],
      t('Che cosa *fai* la sera?', 'Was *machst* du am Abend?', '¿Qué *haces* por la noche?'),
      t('La sera leggo un libro.', 'Am Abend lese ich ein Buch.', 'Por la noche leo un libro.'),
      ['La sera legge un libro.', 'Am Abend ich lese ein Buch.', 'Por la noche lee un libro.', ['«Legge» vale per lui o lei. Se parli di te, dici «leggo».', '„Legge“ passt zu „er“ oder „sie“. Von dir selbst sagst du „leggo“.'], ['Das Verb steht an zweiter Stelle, also kommt „lese“ vor „ich“.', 'Il verbo sta al secondo posto, quindi «lese» viene prima di «ich».'], ['«Lee» es para él o ella. Si hablas de ti, dices «leo».', '„Lee“ passt zu „er“ oder „sie“. Von dir selbst sagst du „leo“.']],
      ['La sera leggere un libro.', 'Am Abend ich ein Buch lese.', 'Por la noche leer un libro.', ['«Leggere» è l\'infinito. Se parli di te, dici «leggo».', '„Leggere“ ist der Infinitiv. Von dir selbst sagst du „leggo“.'], ['Am Ende steht das Verb nur im Nebensatz. Hier kommt es an zweiter Stelle.', 'Il verbo va alla fine solo nella frase secondaria. Qui sta al secondo posto.'], ['«Leer» es el infinitivo. Si hablas de ti, dices «leo».', '„Leer“ ist der Infinitiv. Von dir selbst sagst du „leo“.']],
      l(['Io, la sera: *leggo*.', 'Ich, am Abend: *leggo*.'], ['Zuerst die Zeit, dann das Verb: Am Abend *lese* ich.', 'Prima il tempo, poi il verbo: Am Abend *lese* ich.'], ['Yo, por la noche: *leo*.', 'Ich, am Abend: *leo*.'])))
  };

  // =================================================================== 57 ARCA, LE TORRETTE · cielo · articoli · KEY EPISODE: he refuses the Admiral's offer, but goes on alone and switches the radio off
  E.arca_torrette = {
    title: t('Un\'offerta dell\'Ammiraglio', 'Ein Angebot vom Admiral', 'Una oferta del Almirante'),
    set: 'arca', time: 'dawn', tone: 'tense', weather: 'dust', score: 'mystery',
    cast: { gr: GUZE_R, ar: ADMIRAL_R },
    words: ['la bussola', 'il dirigibile', 'il cannocchiale', 'il volo'],
    pics: { 'la bussola': 'compass', 'il dirigibile': '🛸', 'il cannocchiale': '🔭', 'il volo': '🛫' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'pan', d: 3.2, mono: 'orange', sun: 1, sunX: 0.5, cue: 'wind', ride: { from: -0.7, to: -0.1 }, why: 'gun towers up to the horizon' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'track', voice: true, ride: 1, who: 'gr',
        line: t('Segui *la* bussola! *La* sala macchine è dietro *le* torri con i cannoni.', 'Fahr nach *dem* Kompass! *Der* Maschinenraum ist hinter *den* Türmen mit den Kanonen.', '¡Sigue *la* brújula! *La* sala de máquinas está detrás de *las* torres con cañones.'), why: 'he rides past the towers' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'right' }], expr: 'determined', k: 0.5,
        line: t('Bene, allora là spengo *i* motori, così questa nave finalmente scende.', 'Gut, dann schalte ich dort *die* Motoren aus, damit das Schiff landet.', 'Bien, entonces apago allí *los* motores para que este barco baje de una vez.'), why: 'his face behind the goggles' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'high', move: 'static', score: 'dread', hit: 'subdrop', voice: true, ride: { x: -0.2, still: 1 }, who: 'ar',
        line: t('Buongiorno, qui parla l\'Ammiraglio! Ho *un\'*offerta per Lei.', 'Guten Tag, hier spricht der Admiral! Ich habe *ein* Angebot für Sie.', '¡Buenos días, le habla el Almirante! Tengo *una* oferta para usted.'), why: 'a voice from everywhere, he stops, tiny' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'push', voice: true, props: [{ id: 'airship', x: 0.4, y: 0.3, s: 3 }], chars: [{ id: 'rider', x: -0.6, behind: true, look: 'right' }], who: 'ar',
        line: t('*Il* dirigibile là davanti La porta subito a casa, se Malta resta a me.', '*Das* Luftschiff da vorne bringt Sie sofort nach Hause, wenn Malta bei mir bleibt.', '*El* dirigible de ahí delante lo lleva a casa ahora mismo, si Malta se queda conmigo.'), why: 'the airship waits in the low sun' },
      { type: 'medium', size: 'cowboy', angle: 'low', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'up', pose: 'fist' }], expr: 'angry', k: 0.5,
        line: t('No, assolutamente no! Non abbandono *i* miei amici.', 'Nein, auf keinen Fall! Ich lasse meine Freunde doch nicht im Stich.', '¡No, de ninguna manera! No voy a abandonar a mis amigos.'), why: 'he stays where he is' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'pan', dir: 'left', hit: 'metal', shake: 0.3, colossus: 'cannon', voice: true, who: 'ar',
        line: t('Peccato! Allora adesso conoscerà *i* miei cannoni.', 'Schade! Dann werden Sie jetzt meine Kanonen kennenlernen.', '¡Lástima! Entonces ahora va a conocer mis cañones.'), why: 'a gun turns, bigger than a house' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'track', score: 'chase', voice: true, ride: 1, who: 'gr',
        line: t('Campione, aspettaci, per favore! Da solo è troppo pericoloso.', 'Champion, warte bitte auf uns! Allein ist das doch viel zu gefährlich.', '¡Campeón, espéranos, por favor! Ir solo es demasiado peligroso.'), why: 'full speed between the towers' },
      { type: 'medium', size: 'mcu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.24, look: 'radio', pose: 'reach' }], props: [{ id: 'radio', x: 0.3, y: 0.24 }], expr: 'determined', k: 0.5,
        line: t('No, ce la faccio da solo. Adesso spengo *la* radio, così mi concentro meglio.', 'Nein, ich schaffe das allein. Ich schalte *das* Funkgerät jetzt aus, damit ich mich konzentrieren kann.', 'No, puedo hacerlo solo. Ahora apago *la* radio, así me concentro mejor.'), why: 'his hand on the radio' },
      { type: 'insert', size: 'ecu', frame: 'insert', move: 'static', prop: 'radio', d: 1.2, hit: 'silence', sfx: 'click', why: 'click, the radio is off' },
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'static', score: 'silence', hit: 'heartbeat', colossus: 'cannon', out: { kind: 'match', shape: 'muzzle', own: true, x: 0.5, y: 0.45, s: 0.6 }, voice: true, oneway: true, who: 'gr',
        line: t('No, aspetta! Con *il* cannocchiale vedo *un* cannone puntato sul giardino di Nonna!', 'Nein, warte! Ich sehe durch *das* Fernrohr, dass *eine* Kanone auf Nonnas Garten zielt!', '¡No, espera! ¡Con *el* catalejo veo que *un* cañón apunta al jardín de Nonna!'), why: 'the great moment: the gun aims down at Malta, he does not hear it' }
    ].concat(lesson(
      l(['Maschile: *il*, ma *lo* prima di z o s + consonante. Femminile: *la*. Prima di vocale: *l\'*.', 'Maskulin: *il*, aber *lo* vor z und s + Konsonant. Feminin: *la*. Vor einem Vokal: *l\'*.'],
        ['Jedes Nomen hat einen Artikel: *der*, *die* oder *das*. Nach „ich suche“ wird aus *der* aber *den*.', 'Ogni nome ha un articolo: *der*, *die* o *das*. Dopo «ich suche», però, *der* diventa *den*.'],
        ['Con una palabra masculina pones *el*, con una femenina *la*; en plural, *los* y *las*.', 'Bei einem maskulinen Wort nimmst du *el*, bei einem femininen *la*, im Plural *los* und *las*.']),
      [t('*Il* volo dura due ore.', '*Der* Flug dauert zwei Stunden.', '*El* vuelo dura dos horas.'), t('*L\'*autobus è in ritardo.', '*Der* Bus hat Verspätung.', '*El* autobús llega tarde.'), t('*Le* chiavi sono sul tavolo.', '*Die* Schlüssel liegen auf dem Tisch.', '*Las* llaves están en la mesa.')],
      t('Che cosa cerchi?', 'Was suchst du?', '¿Qué buscas?'),
      t('Cerco lo zaino.', 'Ich suche den Rucksack.', 'Busco la mochila.'),
      ['Cerco il zaino.', 'Ich suche der Rucksack.', 'Busco el mochila.', ['«Zaino» comincia con la z, quindi si dice «lo zaino».', '„Zaino“ beginnt mit z, deshalb sagt man „lo zaino“.'], ['Nach „ich suche“ steht der Akkusativ: Aus „der“ wird „den“.', 'Dopo «ich suche» c\'è l\'accusativo: «der» diventa «den».'], ['«Mochila» es una palabra femenina, por eso se dice «la mochila».', '„Mochila“ ist feminin, deshalb sagt man „la mochila“.']],
      ['Cerco la zaino.', 'Ich suche das Rucksack.', 'Busco los mochila.', ['«Zaino» è una parola maschile, quindi non va bene «la».', '„Zaino“ ist maskulin, deshalb passt „la“ nicht.'], ['„Rucksack“ ist maskulin, deshalb passt „das“ nicht.', '«Rucksack» è una parola maschile, quindi non va bene «das».'], ['«Los» es para el plural, pero aquí buscas solo una mochila.', '„Los“ ist für den Plural, aber hier suchst du nur einen Rucksack.']],
      l(['Maschile e con la z: *lo* zaino.', 'Maskulin und mit z: *lo* zaino.'], ['Es heißt *der* Rucksack, aber nach „ich suche“ sagst du *den* Rucksack.', 'Si dice *der* Rucksack, ma dopo «ich suche» dici *den* Rucksack.'], ['Femenino y singular: *la* mochila.', 'Feminin und Singular: *la* mochila.']))),
    // while he rides we hear them, he does not
    ride: [
      { at: 0.15, who: 'guze', oneway: true, line: t('Campione, accendi la radio! Il cannone è puntato sul giardino di Nonna!', 'Champion, mach das Funkgerät an! Die Kanone zielt auf Nonnas Garten!', '¡Campeón, enciende la radio! ¡El cañón apunta al jardín de Nonna!') },
      { at: 0.45, who: 'nonna', oneway: true, line: t('Ġużè, perché non risponde? Gli è successo qualcosa?', 'Ġużè, warum antwortet er denn nicht? Ist ihm etwas passiert?', 'Ġużè, ¿por qué no contesta? ¿Le ha pasado algo?') },
      { at: 0.8, who: 'guze', oneway: true, line: t('No, ha solo spento la radio. Tu entra subito in casa, Nonna!', 'Nein, er hat nur das Funkgerät ausgeschaltet. Geh schnell ins Haus, Nonna!', 'No, solo ha apagado la radio. ¡Entra en casa, Nonna!') }
    ]
  };

  // =================================================================== 58 ARCA, I MOTORI · cielo · imperfetto · KEY EPISODE: Nonna's tree is destroyed because the radio was off; he says sorry
  E.arca_motori = {
    title: t('L\'albero di Nonna', 'Nonnas Baum', 'El árbol de Nonna'),
    set: 'arca', time: 'overcast', tone: 'sad', weather: 'ash', score: 'dread',
    cast: { gr: GUZE_R, pr: PESC_R, nr: NONNA_R, nonna: NONNA_CENERE },
    words: ["l'hangar", "l'aquilone", 'il pilota', 'il temporale'],
    pics: { "l'hangar": '🏚️', "l'aquilone": '🪁', 'il pilota': '🧑‍✈️', 'il temporale': '⛈️' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'place', angle: 'low', move: 'static', d: 3.4, colossus: 'cannon', 'in': { kind: 'match', shape: 'muzzle', own: true, x: 0.5, y: 0.45, s: 0.6 }, hit: 'boom', shake: 0.5, why: 'the shot; smoke over the deck' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'low', move: 'static', voice: true, ride: { x: -0.2, still: 1 }, who: 'rider',
        line: t('Che cos\'*era* quel botto? Forse è meglio se riaccendo la radio.', 'Was *war* denn das für ein Knall? Ich schalte lieber mal das Funkgerät wieder ein.', '¿Qué ha sido eso? *Parecía* una explosión. Mejor enciendo otra vez la radio.'), why: 'he brakes and looks back' },
      { props: [{ id: '🔥', x: 0.12, y: 0.2, s: 2 }, { id: '🔥', x: 0.5, y: 0.2, s: 1.5 }, { id: '🪵', x: 0.3, y: 0.09, s: 8 }, { id: '🌿', x: 0.78, s: 3 }, { id: '🌿', x: -0.7, s: 2.6 }], place: 0, type: 'wide', size: 'ws', set: 'coast', time: 'golden', angle: 'eye', move: 'push', score: 'silence', voice: true, who: 'pr',
        line: t('Finalmente ti sento! Il cannone ha colpito il giardino di Nonna mentre la tua radio *era* spenta!', 'Endlich hörst du uns! Die Kanone hat Nonnas Garten getroffen, während dein Funkgerät aus *war*!', '¡Por fin nos oyes! ¡El cañón ha alcanzado el jardín de Nonna mientras tu radio *estaba* apagada!'), why: 'far below: a column of smoke over the town' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'right' }], expr: 'scared', k: 0.6,
        line: t('Oh no! Nonna, stai bene?', 'Oh nein! Nonna, geht es dir gut?', '¡Oh, no! Nonna, ¿estás bien?'), why: 'the hard cut to his face' },
      { place: 0, type: 'wide', size: 'ws', set: 'coast', time: 'golden', angle: 'eye', move: 'push', score: 'grief', voice: true, props: [{ id: '🪵', x: 0.36, y: 0.09, s: 9 }, { id: '🌿', x: 0.85, s: 3 }], chars: [{ id: 'nonna', x: -0.35, look: 'right' }], who: 'nonna',
        line: t('Sì, tesoro, *ero* in casa. Il mio vecchio albero, però, non c\'è più.', 'Ja, mein Schatz, ich *war* im Haus. Mein alter Baum ist aber kaputt.', 'Sí, cariño, *estaba* en casa. Mi viejo árbol, en cambio, ya no está.'), why: 'the great moment: Nonna, small beside the stump' },
      { set: 'coast', time: 'golden', type: 'medium', size: 'mcu', move: 'static', chars: [{ id: 'nonna', x: 0.2, look: 'down' }], who: 'nonna', expr: 'sad', k: 0.6,
        line: t('L\'ha piantato mio marito quando *eravamo* giovani. *Stavamo* lì sotto ogni sera.', 'Mein Mann hat ihn gepflanzt, als wir jung *waren*. Wir *saßen* jeden Abend darunter.', 'Lo plantó mi marido cuando *éramos* jóvenes. *Pasábamos* allí todas las tardes.'), why: 'she strokes the wood' },
      { type: 'wide', size: 'ws', vista: 'place', angle: 'high', move: 'static', voice: true, chars: [{ id: 'rider', x: 0, behind: true }], who: 'rider',
        line: t('Mi dispiace tanto, Nonna. Voi *volevate* aiutarmi, ma io *volevo* fare tutto da solo.', 'Es tut mir so leid, Nonna. Ihr *wolltet* mir helfen, aber ich *wollte* alles allein machen.', 'Lo siento mucho, Nonna. Vosotros *queríais* ayudarme, pero yo *quería* hacerlo todo solo.'), why: 'from behind and above, very small' },
      { type: 'wide', size: 'ews', vista: 'place', time: 'dusk', angle: 'low', move: 'pan', score: 'home', voice: true, ride: { x: -0.2, still: 1 }, who: 'nr',
        line: t('Non sono arrabbiata, tesoro, ma la prossima volta chiedici aiuto, va bene?', 'Ich bin dir nicht böse, Schatz, aber nächstes Mal bittest du uns um Hilfe, ja?', 'No estoy enfadada, cariño, pero la próxima vez pídenos ayuda, ¿vale?'), why: 'her voice over the great empty deck' },
      { type: 'wide', size: 'ews', vista: 'place', time: 'dusk', angle: 'low', move: 'pull', voice: true, ride: { from: -0.1, to: 0.45 }, who: 'rider',
        line: t('Promesso! Io spengo i motori, e poi ci vediamo tutti nell\'hangar della nave.', 'Versprochen! Ich schalte jetzt die Motoren aus, und dann treffen wir uns alle im Hangar vom Schiff.', '¡Prometido! Ahora apago los motores y luego nos vemos todos en el hangar del barco.'), why: 'on to the engine room' }
    ].concat(lesson(
      l(['L\'*imperfetto* descrive com\'era una situazione: *ero* stanco, *avevi* fame, *pioveva*.', 'Das *Imperfetto* beschreibt, wie eine Situation war: *ero* stanco, *avevi* fame, *pioveva*.'],
        ['Bei *sein* und *haben* nimmst du für früher meistens *war* und *hatte*: Ich *war* müde und *hatte* Hunger.', 'Con *sein* e *haben*, per il passato, usi di solito *war* e *hatte*: Ich *war* müde und *hatte* Hunger.'],
        ['El *imperfecto* describe cómo era una situación: *estaba* cansado, *tenías* hambre, *llovía*.', 'Das *Imperfecto* beschreibt, wie eine Situation war: *estaba* cansado, *tenías* hambre, *llovía*.']),
      [t('Da piccolo *avevo* un aquilone rosso.', 'Als Kind *hatte* ich einen roten Drachen.', 'De pequeño *tenía* una cometa roja.'), t('Mio nonno *era* pilota.', 'Mein Opa *war* Pilot.', 'Mi abuelo *era* piloto.'), t('Durante il temporale *avevamo* paura.', 'Während des Gewitters *hatten* wir Angst.', 'Durante la tormenta *teníamos* miedo.')],
      t('Perché ieri *eri* così stanco?', 'Warum *warst* du gestern so müde?', '¿Por qué *estabas* ayer tan cansado?'),
      t('Avevo molto lavoro.', 'Ich hatte viel Arbeit.', 'Tenía mucho trabajo.'),
      ['Aveva molto lavoro.', 'Ich hattest viel Arbeit.', 'Tenías mucho trabajo.', ['«Aveva» vale per lui o lei. Se parli di te, dici «avevo».', '„Aveva“ passt zu „er“ oder „sie“. Von dir selbst sagst du „avevo“.'], ['„Hattest“ passt zu „du“. Von dir selbst sagst du „ich hatte“.', '«Hattest» va con «du». Se parli di te, dici «ich hatte».'], ['«Tenías» va con «tú». Si hablas de ti, dices «tenía».', '„Tenías“ passt zu „du“. Von dir selbst sagst du „tenía“.']],
      ['Ho molto lavoro.', 'Ich habe viel Arbeit.', 'Tengo mucho trabajo.', ['«Ho» è adesso. La domanda però è su ieri: «avevo».', '„Ho“ ist jetzt. Die Frage ist aber nach gestern: „avevo“.'], ['„Ich habe“ ist jetzt. Die Frage ist aber nach gestern: „ich hatte“.', '«Ich habe» è adesso. La domanda però è su ieri: «ich hatte».'], ['«Tengo» es ahora. La pregunta es sobre ayer: «tenía».', '„Tengo“ ist jetzt. Die Frage ist aber nach gestern: „tenía“.']],
      l(['Io, ieri: *avevo*.', 'Ich, gestern: *avevo*.'], ['Ich, gestern: ich *hatte*.', 'Io, ieri: ich *hatte*.'], ['Yo, ayer: *tenía*.', 'Ich, gestern: *tenía*.'])))
  };

  // =================================================================== 59 ARCA, L'HANGAR · cielo · passato_prossimo · all friends come and open the gate together
  E.arca_hangar = {
    title: t('Tutti insieme', 'Alle zusammen', 'Todos juntos'),
    set: 'arca', time: 'dusk', tone: 'warm', score: 'silence',
    cast: { gr: GUZE_R, nonna: NONNA_CENERE },
    words: ['la mongolfiera', 'sospeso', 'il volo', 'il paracadute'],
    pics: { 'la mongolfiera': '🎈', 'sospeso': '🏝️', 'il volo': '🛫', 'il paracadute': '🪂' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'hangar', angle: 'low', move: 'crane', d: 4, mono: 'grey', cue: 'silence', ride: { from: -0.7, to: -0.35 }, why: 'a hangar as high as a cathedral, he is alone' },
      { type: 'wide', size: 'ws', vista: 'hangar', angle: 'low', move: 'static', voice: true, chars: [{ id: 'rider', x: -0.3, look: 'right' }], who: 'rider',
        line: t('*Ho spento* i motori, ma la nave vola ancora. Speriamo che gli altri arrivino presto!', 'Ich *habe* die Motoren *ausgeschaltet*, aber das Schiff fliegt immer noch. Hoffentlich kommen die anderen bald!', '*He apagado* los motores, pero el barco sigue volando. ¡Ojalá lleguen pronto los demás!'), why: 'he waits' },
      { type: 'wide', size: 'ws', vista: 'hangar', angle: 'low', move: 'push', score: 'home', hit: 'braam', voice: true, sun: 1, sunX: 0.62, chars: [{ id: 'nonna', x: 0.3, look: 'left' }, { id: 'guze', x: 0.42, look: 'left' }, { id: 'pescatore', x: 0.54, look: 'left' }], who: 'guze',
        line: t('Eccoci! *Siamo venuti* tutti con la mongolfiera della postina.', 'Da sind wir schon! Wir *sind* alle mit dem Ballon von der Postbotin *gekommen*.', '¡Aquí estamos! *Hemos venido* todos en el globo de la cartera.'), why: 'the great moment: three figures in the bright gate' },
      { type: 'medium', size: 'mws', move: 'static', props: [{ id: 'pot', by: 'nonna', x: 0.2, y: 0.2 }], chars: [{ id: 'nonna', x: 0.35, look: 'rider' }, { id: 'rider', x: -0.4, look: 'nonna' }], who: 'nonna', expr: 'happy', k: 0.5,
        line: t('Ti *ho portato* la zuppa, perché di sicuro non *hai* ancora *mangiato*.', 'Ich *habe* dir Suppe *mitgebracht*, du *hast* bestimmt noch nichts *gegessen*.', 'Te *he traído* sopa, porque seguro que todavía no *has comido*.'), why: 'she brings the pot' },
      { type: 'close', size: 'cu', move: 'static', who: 'rider', chars: [{ id: 'rider', x: -0.2, look: 'right' }], expr: 'happy', k: 0.5,
        line: t('Meno male che *siete venuti*! Da solo *ho fatto* solo errori.', 'Danke, dass ihr *gekommen seid*! Allein *habe* ich nur Fehler *gemacht*.', '¡Gracias por venir! Yo solo no *he cometido* más que errores.'), why: 'he is glad' },
      { type: 'wide', size: 'ws', vista: 'hangar', angle: 'low', move: 'tiltup', voice: true, chars: [{ id: 'guze', x: 0.1, pose: 'point', look: 'right' }, { id: 'rider', x: -0.4, look: 'right' }], who: 'guze',
        line: t('È acqua passata! Dietro quella porta c\'è il cuore che tiene Malta sospesa in aria.', 'Schon vergessen! Hinter dem Tor da ist das Herz, das Malta in der Luft hält.', '¡Eso ya está olvidado! Detrás de esa puerta está el corazón que mantiene Malta suspendida en el aire.'), why: 'a gate as high as a church' },
      { type: 'wide', size: 'ws', vista: 'hangar', angle: 'low', move: 'static', voice: true, shake: 0.3, chars: [{ id: 'rider', x: -0.3, behind: true }, { id: 'guze', x: -0.1, behind: true }, { id: 'nonna', x: 0.1, behind: true }, { id: 'pescatore', x: 0.3, behind: true }], who: 'rider',
        line: t('Che porta enorme! Forza, spingiamo tutti insieme!', 'Das Tor ist ja riesig! Kommt, wir drücken alle zusammen!', '¡Qué puerta más enorme! ¡Venga, a empujar todos juntos!'), why: 'four backs against the gate' },
      { type: 'insert', size: 'ecu', frame: 'insert', angle: 'ground', move: 'static', prop: 'gear', shake: 0.5, d: 1.2, sfx: 'clank', why: 'the old gear turns' },
      { type: 'wide', out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'heart_beats' }, size: 'ws', vista: 'hangar', time: 'golden', angle: 'low', move: 'push', score: 'triumph', voice: true, sun: 1, sunX: 0.5, chars: [{ id: 'rider', x: -0.12, behind: true }, { id: 'nonna', x: 0.05, behind: true }, { id: 'guze', x: 0.18, behind: true }], who: 'nonna',
        line: t('*Si è aperta*! Vedi, tesoro? Insieme ce l\'*abbiamo fatta* subito.', 'Es *ist aufgegangen*! Siehst du, Schatz? Zusammen *haben* wir es sofort *geschafft*.', '¡*Se ha abierto*! ¿Ves, cariño? Juntos lo *hemos conseguido* enseguida.'), why: 'the gate opens, red light: the way to the Heart' }
    ].concat(lesson(
      l(['Con *essere* il participio cambia: Luca è *andato*, Anna è *andata*, i ragazzi sono *andati*.', 'Mit *essere* ändert sich das Partizip: Luca è *andato*, Anna è *andata*, i ragazzi sono *andati*.'],
        ['Das Partizip steht am Ende und beginnt oft mit *ge-*: Ich habe Suppe *gegessen*, sie ist nach Hause *gegangen*.', 'Il participio va alla fine e spesso comincia con *ge-*: Ich habe Suppe *gegessen*, sie ist nach Hause *gegangen*.'],
        ['Algunos participios son irregulares: *hacer – hecho*, *ver – visto*, *volver – vuelto*.', 'Manche Partizipien sind unregelmäßig: *hacer – hecho*, *ver – visto*, *volver – vuelto*.']),
      [t('*Ho visto* un film molto bello.', 'Ich *habe* einen sehr schönen Film *gesehen*.', '*He visto* una película muy bonita.'), t('Il volo *è arrivato* in ritardo.', 'Der Flug *ist* zu spät *angekommen*.', 'El vuelo *ha llegado* tarde.'), t('*Hai* mai *usato* un paracadute?', '*Hast* du schon mal einen Fallschirm *benutzt*?', '¿*Has usado* alguna vez un paracaídas?')],
      t('Dov\'è Anna?', 'Wo ist Anna?', '¿Dónde está Ana?'),
      t('È tornata a casa.', 'Sie ist nach Hause gegangen.', 'Ha vuelto a casa.'),
      ['È tornato a casa.', 'Sie ist gegangen nach Hause.', 'Ha volvido a casa.', ['Anna è una donna, quindi dici «tornata» con la a.', 'Anna ist eine Frau, deshalb sagst du „tornata“ mit a.'], ['Fast richtig! „Gegangen“ steht aber ganz am Ende.', 'Quasi giusto! «Gegangen», però, va proprio alla fine.'], ['«Volver» es irregular: el participio es «vuelto».', '„Volver“ ist unregelmäßig: Das Partizip heißt „vuelto“.']],
      ['Ha tornata a casa.', 'Sie hat nach Hause gegangen.', 'Es vuelto a casa.', ['Con «tornare» usi «essere»: è tornata.', 'Bei „tornare“ nimmst du „essere“: è tornata.'], ['Bei „gehen“ nimmst du „sein“: Sie ist gegangen.', 'Con «gehen» usi «sein»: Sie ist gegangen.'], ['En español usas siempre «haber»: ha vuelto.', 'Im Spanischen nimmst du immer „haber“: ha vuelto.']],
      l(['Anna + *essere*: *è tornata*.', 'Anna + *essere*: *è tornata*.'], ['*Sein* + Partizip am Ende: Sie *ist* nach Hause *gegangen*.', '*Sein* + participio alla fine: Sie *ist* nach Hause *gegangen*.'], ['*Haber* + participio irregular: *ha vuelto*.', '*Haber* + unregelmäßiges Partizip: *ha vuelto*.'])))
  };

  // =================================================================== 60 CUORE DELL'ARCA · cielo · congiuntivo (de: Dativ, es: subjuntivo) · BOSS LEVEL (Admiral) · the Heart holds Malta in the air
  E.cuore_arca = {
    title: t('Il cuore dell\'Arca', 'Das Herz der Arche', 'El corazón del Arca'),
    set: 'arca', time: 'night', tone: 'triumph', weather: 'embers', score: 'march',
    cast: { gr: GUZE_R, nonna: NONNA_CENERE },
    words: ['tieniti forte!', 'la gravità', 'il volo', 'la vertigine'],
    pics: { 'tieniti forte!': '✊', 'la gravità': '🍎', 'il volo': '🛫', 'la vertigine': '😵‍💫' },
    shots: [
      { type: 'wide', size: 'ews', vista: 'heart', angle: 'low', move: 'crane', d: 4, mono: 'red', reveal: 1, cue: 'drone', hit: 'heartbeat', 'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'heart_beats' }, ride: { from: -0.75, to: -0.45 }, why: 'the great moment: the heart of the Ark, a round fire as high as a tower' },
      { time: 'day', type: 'wide', size: 'ws', vista: 'heart', angle: 'low', move: 'static', voice: true, chars: [{ id: 'rider', x: -0.4, behind: true, look: 'right' }], who: 'rider',
        line: t('Allora è questo il cuore che tiene Malta in aria!', 'Das ist also das Herz, das Malta in der Luft hält!', '¡Así que este es el corazón que mantiene Malta en el aire!'), why: 'red light on his coat' },
      { type: 'wide', size: 'fs', angle: 'low', move: 'tiltup', hit: 'braam', chars: [{ id: 'ammiraglio', x: 0.15, pose: 'crossed', look: 'left' }], who: 'ammiraglio', expr: 'angry', k: 0.5,
        line: t('Giù le mani! Non voglio che Lei lo *fermi*, altrimenti perdo la mia isola più bella.', 'Finger weg! Wenn Sie es anhalten, nehmen Sie *mir* meine schönste Insel weg.', '¡Quite las manos! No quiero que lo *pare*, porque perdería mi isla más bonita.'), why: 'the Admiral stands in front of the heart' },
      { type: 'medium', size: 'cowboy', angle: 'eye', move: 'static', chars: [{ id: 'rider', x: -0.24, pose: 'hips', look: 'right' }], who: 'rider', expr: 'determined', k: 0.5,
        line: t('L\'isola però non è Sua! Voglio che *torni* alla gente che ci abita.', 'Die Insel gehört *Ihnen* doch gar nicht! Sie gehört *den Leuten*, die dort wohnen.', '¡La isla no es suya! Quiero que *vuelva* con la gente que vive allí.'), why: 'eye to eye' },
      { time: 'day', type: 'wide', size: 'ews', vista: 'heart', angle: 'high', move: 'pull', score: 'silence', voice: true, chars: [{ id: 'ammiraglio', x: 0.2, look: 'down' }], who: 'ammiraglio',
        line: t('E io? Senza Malta resto di nuovo tutto solo su questa nave enorme!', 'Was wird dann aus *mir*? Ohne Malta bin ich auf diesem riesigen Schiff wieder ganz allein!', '¿Y yo? ¡Sin Malta me quedo otra vez completamente solo en este barco enorme!'), why: 'he is tiny in his own hall' },
      { type: 'medium', size: 'ms', move: 'static', score: 'home', chars: [{ id: 'nonna', x: -0.2, pose: 'reach', look: 'right' }], who: 'nonna', expr: 'happy', k: 0.4,
        line: t('Allora voglio che *venga* a mangiare da noi: a tavola c\'è sempre un posto libero.', 'Dann kommen Sie doch *zu uns* zum Essen! An *meinem* Tisch ist immer ein Stuhl frei.', 'Entonces quiero que *venga* a comer con nosotros: en mi mesa siempre hay una silla libre.'), why: 'Nonna invites him' },
      { type: 'close', size: 'cu', move: 'static', who: 'ammiraglio', chars: [{ id: 'ammiraglio', x: 0.2, look: 'left' }], expr: 'sad', k: 0.4,
        line: t('Lei è molto gentile, signora, ma temo che prima *dobbiamo* combattere.', 'Das ist sehr freundlich von *Ihnen*, gnädige Frau. Vorher muss ich aber leider kämpfen.', 'Es usted muy amable, señora, pero me temo que antes tenemos que luchar.'), why: 'he is touched, he puts on his glove' },
      { time: 'day', type: 'wide', size: 'ws', vista: 'heart', angle: 'ground', move: 'static', d: 2.2, hit: 'subdrop', chars: [{ id: 'rider', x: -0.6, look: 'ammiraglio' }, { id: 'ammiraglio', x: 0.6, look: 'rider' }], why: 'stand-off, both small under the heart' },
      { time: 'day', type: 'wide', size: 'ews', vista: 'heart', angle: 'low', move: 'pull', score: 'chase', voice: true, ride: { from: -0.4, to: 0.2 }, who: 'guze',
        line: t('Tieniti forte, Campione! Se il cuore rallenta, Malta scende piano piano.', 'Halt dich fest, Champion! Wenn das Herz langsamer wird, sinkt Malta ganz sanft nach unten.', '¡Agárrate fuerte, campeón! Si el corazón va más lento, Malta baja poco a poco.'), why: 'he rides at the heart' }
    ].concat(lesson(
      l(['Se vuoi o temi qualcosa per un\'altra persona, dici *che* + *congiuntivo*: Voglio che tu *venga*.', 'Wenn du etwas von anderen willst oder für sie fürchtest, sagst du *che* + *Congiuntivo*: Voglio che tu *venga*.'],
        ['Manche Verben brauchen den Dativ, zum Beispiel *gehören*, *helfen* und *gefallen*: Das Auto gehört *mir*.', 'Alcuni verbi vogliono il dativo, per esempio *gehören*, *helfen* e *gefallen*: Das Auto gehört *mir*.'],
        ['Cuando quieres que otra persona haga algo, dices *que* + *subjuntivo*: Quiero que *vengas*.', 'Wenn du willst, dass jemand anders etwas macht, sagst du *que* + *Subjuntivo*: Quiero que *vengas*.']),
      [l(['Ho paura che il volo *sia* in ritardo.', 'Ich fürchte, dass der Flug Verspätung hat.'], ['Die Jacke gefällt *mir* sehr.', 'La giacca mi piace molto.'], ['Tengo miedo de que el vuelo *llegue* tarde.', 'Ich fürchte, dass der Flug Verspätung hat.']),
        l(['Non credo che Luca *soffra* di vertigini.', 'Ich glaube nicht, dass Luca Höhenangst hat.'], ['Kannst du *der* Frau bitte helfen?', 'Puoi aiutare la signora, per favore?'], ['No creo que Luis *tenga* vértigo.', 'Ich glaube nicht, dass Luis Höhenangst hat.']),
        l(['Voglio che voi *siate* felici.', 'Ich möchte, dass ihr glücklich seid.'], ['Ich schenke *dem* Kind einen Ball.', 'Regalo una palla al bambino.'], ['Quiero que *seáis* felices.', 'Ich möchte, dass ihr glücklich seid.'])],
      l(['Che cosa vuole tua madre?', 'Was möchte deine Mutter?'], ['Wem gehört dieses Fahrrad?', 'Di chi è questa bici?'], ['¿Qué quiere tu madre?', 'Was möchte deine Mutter?']),
      { L: { it: t('Vuole che io compri il pane.', 'Sie möchte, dass ich Brot kaufe.', 'Quiere que compre pan.'), de: t('È di mio fratello.', 'Es gehört meinem Bruder.', 'Es de mi hermano.'), es: t('Vuole che io compri il pane.', 'Sie möchte, dass ich Brot kaufe.', 'Quiere que compre pan.') } },
      ['Vuole che io compro il pane.', 'Es gehört mein Bruder.', 'Quiere que compro pan.', ['Dopo «vuole che» serve il congiuntivo: «compro» diventa «compri».', 'Nach „vuole che“ brauchst du den Congiuntivo: Aus „compro“ wird „compri“.'], ['„Gehören“ braucht den Dativ: Aus „mein Bruder“ wird „meinem Bruder“.', '«Gehören» vuole il dativo: «mein Bruder» diventa «meinem Bruder».'], ['Después de «quiere que» va el subjuntivo: «compro» se convierte en «compre».', 'Nach „quiere que“ brauchst du den Subjuntivo: Aus „compro“ wird „compre“.']],
      ['Vuole che io comprare il pane.', 'Es gehört meinen Bruder.', 'Quiere que comprar pan.', ['«Comprare» è l\'infinito. Dopo «vuole che io» dici «compri».', '„Comprare“ ist der Infinitiv. Nach „vuole che io“ sagst du „compri“.'], ['„Meinen Bruder“ ist Akkusativ. „Gehören“ braucht den Dativ: „meinem Bruder“.', '«Meinen Bruder» è accusativo. «Gehören» vuole il dativo: «meinem Bruder».'], ['«Comprar» es el infinitivo. Después de «quiere que» dices «compre».', '„Comprar“ ist der Infinitiv. Nach „quiere que“ sagst du „compre“.']],
      l(['*Vuole che* + congiuntivo: *compri*.', '*Vuole che* + Congiuntivo: *compri*.'], ['*Gehören* + Dativ: *meinem* Bruder.', '*Gehören* + dativo: *meinem* Bruder.'], ['*Quiere que* + subjuntivo: *compre*.', '*Quiere que* + Subjuntivo: *compre*.'])))
  };
})();
