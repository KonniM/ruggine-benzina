/* data-grammar-es.js — Spanish grammar cloze items for German speakers ("learn Spanish" mode).
   Pure data. Spanish A1 -> B1 with German help and German explanations.
   Set in the game world: the rusty bike with the DIY electric motor and the broken right brake lever,
   Nonna Carmela's vegan jackfruit stew, Ġużè's workshop in Żebbuġ, the rust pirates, Malta places
   and the specialty café "Nativos Coffee" in Gżira (cortados!).

   ITEM  { id, topic, lvl, cefr, q:{es,de}, opts, correct, a, ex:{de} }
     lvl   1 = A1, 2 = A2, 3 = B1   (cefr holds the same as a string: 'A1' | 'A2' | 'B1')
     q.es  Spanish sentence with exactly one blank "___"
     q.de  German translation (help for the learner)
     opts  3-4 options, exactly one grammatically correct
     correct  the correct option (string, appears in opts exactly once)
     a     index of `correct` in opts (filled in automatically below)
     ex.de short explanation of the Spanish rule, in German

   TIPS  RB.data.grammarEsTips = { topic: { title:{es,de}, de: 'rule summary in German' } } */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : (typeof globalThis !== 'undefined' ? globalThis : global);
  var RB = root.RB = root.RB || {};
  RB.data = RB.data || {};

  var L = [];
  function G(n, topic, lvl, es, de, opts, correct, ex) {
    L.push({ id: 'ges_' + (n < 10 ? '00' : (n < 100 ? '0' : '')) + n, topic: topic, lvl: lvl,
      q: { es: es, de: de }, opts: opts, correct: correct, ex: { de: ex } });
  }

  // ------------------------------------------------------------------ SER / ESTAR
  G(1, 'ser_estar', 1, 'Nonna Carmela ___ de Gozo.', 'Nonna Carmela ist aus Gozo.',
    ['está', 'es', 'hay'], 'es', 'Herkunft (ser de …) drückt man mit „ser“ aus: Soy de Alemania, es de Gozo.');
  G(2, 'ser_estar', 1, 'Después de la tormenta, la bici ___ muy sucia.', 'Nach dem Sturm ist das Fahrrad sehr schmutzig.',
    ['está', 'es', 'hay'], 'está', 'Ein Zustand (gerade, als Folge von etwas) → „estar“: la bici está sucia.');
  G(3, 'ser_estar', 1, 'Ġużè ___ mecánico desde hace treinta años.', 'Ġużè ist seit dreißig Jahren Mechaniker.',
    ['es', 'está', 'tiene'], 'es', 'Beruf und Identität → „ser“ (ohne Artikel): Es mecánico.');
  G(4, 'ser_estar', 1, 'El taller de Ġużè ___ en Żebbuġ.', 'Ġużès Werkstatt ist in Żebbuġ.',
    ['es', 'hay', 'está'], 'está', 'Wo sich etwas Bestimmtes befindet → „estar“: El taller está en Żebbuġ.');
  G(5, 'ser_estar', 1, 'Hoy ___ muy cansado: empujé la bici toda la mañana.', 'Heute bin ich sehr müde: Ich habe das Fahrrad den ganzen Morgen geschoben.',
    ['soy', 'estoy', 'hay'], 'estoy', 'Müde, krank, nervös sein = vorübergehender Zustand → „estar“: estoy cansado.');
  G(6, 'ser_estar', 1, 'Nativos Coffee ___ una cafetería de especialidad en Gżira.', 'Nativos Coffee ist ein Spezialitätencafé in Gżira.',
    ['es', 'está', 'hay'], 'es', 'Was etwas ist (Definition, Identität: ser + Nomen) → „ser“: Es una cafetería.');
  G(7, 'ser_estar', 1, '¿Dónde ___ la palanca del freno derecho? – Se rompió.', 'Wo ist der rechte Bremshebel? – Er ist abgebrochen.',
    ['es', 'está', 'hay'], 'está', 'Frage nach dem Ort einer bestimmten Sache → „¿Dónde está …?“');
  G(8, 'ser_estar', 2, 'El estofado de jackfruit ya ___ listo: ¡a comer!', 'Der Jackfruit-Eintopf ist schon fertig: Essen!',
    ['es', 'hay', 'está'], 'está', '„estar listo“ = fertig/bereit sein; „ser listo“ würde „klug sein“ bedeuten.');
  G(9, 'ser_estar', 1, 'Mi abuela ___ vegana desde hace muchos años.', 'Meine Oma ist seit vielen Jahren Veganerin.',
    ['está', 'es', 'hay'], 'es', 'Eine Eigenschaft oder Lebenseinstellung, die zur Person gehört → „ser“: es vegana.');
  G(10, 'ser_estar', 2, 'En agosto las calles de Valletta ___ llenas de turistas.', 'Im August sind die Straßen von Valletta voller Touristen.',
    ['son', 'están', 'hay'], 'están', '„lleno“ (voll) beschreibt einen Zustand → immer mit „estar“: están llenas.');
  G(11, 'ser_estar', 1, '¿Qué hora ___? – Son las tres.', 'Wie spät ist es? – Es ist drei Uhr.',
    ['es', 'está', 'son'], 'es', 'Uhrzeit mit „ser“: ¿Qué hora es? – Es la una / Son las tres.');

  // ------------------------------------------------------------------ ARTÍCULOS / GÉNERO
  G(12, 'articulos', 1, '___ problema del motor es la batería vieja.', 'Das Problem des Motors ist die alte Batterie.',
    ['La', 'El', 'Lo'], 'El', 'Viele Wörter auf -ma aus dem Griechischen sind maskulin: el problema, el sistema, el tema.');
  G(13, 'articulos', 2, '___ agua del mar está muy fría hoy.', 'Das Meerwasser ist heute sehr kalt.',
    ['La', 'Los', 'El'], 'El', 'Feminine Wörter mit betontem a- am Anfang bekommen im Singular „el“: el agua (aber: las aguas, el agua fría).');
  G(14, 'articulos', 1, 'Ġużè necesita ___ llave inglesa más grande.', 'Ġużè braucht einen größeren Schraubenschlüssel.',
    ['un', 'una', 'unos'], 'una', '„la llave“ ist feminin → unbestimmter Artikel „una“.');
  G(15, 'articulos', 2, '___ manos de Ġużè siempre están negras de aceite.', 'Ġużès Hände sind immer schwarz vom Öl.',
    ['Los', 'El', 'Las'], 'Las', 'Ausnahme: „la mano“ ist feminin, obwohl es auf -o endet → las manos.');
  G(16, 'articulos', 1, 'En la cafetería pido ___ cortado y un vaso de agua.', 'Im Café bestelle ich einen Cortado und ein Glas Wasser.',
    ['un', 'una', 'uno'], 'un', 'Vor einem maskulinen Nomen heißt es „un“ (nicht „uno“): un cortado.');
  G(17, 'articulos', 1, '___ moto de los piratas hace mucho ruido.', 'Das Motorrad der Piraten macht viel Lärm.',
    ['El', 'Lo', 'La'], 'La', '„la moto“ ist die Kurzform von „la motocicleta“ und bleibt feminin.');
  G(18, 'articulos', 1, '¿Tienes ___ mapa de Gozo?', 'Hast du eine Karte von Gozo?',
    ['una', 'un', 'unas'], 'un', '„el mapa“ ist maskulin (wie el día, el problema) → un mapa.');
  G(19, 'articulos', 1, '___ día que llegamos a Malta hacía mucho viento.', 'An dem Tag, als wir in Malta ankamen, war es sehr windig.',
    ['La', 'El', 'Lo'], 'El', '„el día“ ist maskulin, obwohl es auf -a endet.');
  G(20, 'articulos', 2, '___ ciudad de Mdina es muy tranquila por la noche.', 'Die Stadt Mdina ist nachts sehr ruhig.',
    ['El', 'Lo', 'La'], 'La', 'Wörter auf -dad, -tad, -ción, -sión sind feminin: la ciudad, la estación.');

  // ------------------------------------------------------------------ PRESENTE (regular)
  G(21, 'presente', 1, 'Cada semana yo ___ la cadena con aceite.', 'Jede Woche putze ich die Kette mit Öl.',
    ['limpia', 'limpio', 'limpias'], 'limpio', 'yo → Endung -o: limpio, hablo, como, vivo.');
  G(22, 'presente', 1, 'Ġużè ___ bicicletas viejas en su taller.', 'Ġużè repariert alte Fahrräder in seiner Werkstatt.',
    ['repara', 'reparo', 'reparan'], 'repara', 'él/ella bei -ar-Verben → -a: repara.');
  G(23, 'presente', 1, '¿Tú ___ español o italiano?', 'Sprichst du Spanisch oder Italienisch?',
    ['habla', 'hablo', 'hablas'], 'hablas', 'tú → Endung -s: hablas, comes, vives.');
  G(24, 'presente', 1, 'Nosotros ___ un cortado en Nativos Coffee los domingos.', 'Wir trinken sonntags einen Cortado im Nativos Coffee.',
    ['tomamos', 'toman', 'tomo'], 'tomamos', 'nosotros bei -ar-Verben → -amos: tomamos.');
  G(25, 'presente', 1, 'Los piratas ___ en una barraca cerca del puerto.', 'Die Piraten wohnen in einer Baracke nahe dem Hafen.',
    ['vive', 'viven', 'vivimos'], 'viven', 'ellos bei -ir-Verben → -en: viven.');
  G(26, 'presente', 1, 'Mi abuela ___ el estofado durante tres horas.', 'Meine Oma kocht den Eintopf drei Stunden lang.',
    ['cocino', 'cocinan', 'cocina'], 'cocina', 'ella → -a bei -ar-Verben: cocina.');
  G(27, 'presente', 1, '¿Ustedes ___ en el hotel o en el camping?', 'Esst ihr im Hotel oder auf dem Campingplatz?',
    ['comen', 'comemos', 'come'], 'comen', '„ustedes“ (ihr / Sie, Plural) wird wie ellos konjugiert: comen.');
  G(28, 'presente', 1, 'Lo siento, no ___ esta palabra.', 'Tut mir leid, ich verstehe dieses Wort nicht.',
    ['comprende', 'comprendo', 'comprendes'], 'comprendo', 'yo → -o: comprendo. „no“ steht direkt vor dem Verb.');
  G(29, 'presente', 2, 'Con el motor nuevo tú ___ la colina muy rápido.', 'Mit dem neuen Motor fährst du sehr schnell den Hügel hinauf.',
    ['sube', 'subes', 'subo'], 'subes', 'tú bei -ir-Verben → -es: subes.');

  // ------------------------------------------------------------------ PRESENTE (irregular)
  G(30, 'presente_irregular', 1, 'Yo ___ al taller de Ġużè en bici.', 'Ich fahre mit dem Fahrrad zu Ġużès Werkstatt.',
    ['va', 'voy', 'vas'], 'voy', '„ir“ ist unregelmäßig: voy, vas, va, vamos, van.');
  G(31, 'presente_irregular', 1, 'Yo no ___ dónde está la llave inglesa.', 'Ich weiß nicht, wo der Schraubenschlüssel ist.',
    ['sé', 'sabe', 'sabo'], 'sé', '„saber“: yo sé (mit Akzent!), tú sabes, él sabe.');
  G(32, 'presente_irregular', 1, 'Yo ___ un cortado, por favor.', 'Ich möchte einen Cortado, bitte.',
    ['quiero', 'quero', 'quieres'], 'quiero', 'Stammwechsel e → ie: querer → quiero, quieres, quiere (aber: queremos).');
  G(33, 'presente_irregular', 1, '¿Tú ___ arreglar el freno derecho?', 'Kannst du die rechte Bremse reparieren?',
    ['pode', 'puedes', 'puedo'], 'puedes', 'Stammwechsel o → ue: poder → puedo, puedes, puede (aber: podemos).');
  G(34, 'presente_irregular', 1, 'Por la noche yo ___ la bici en el garaje de Nonna.', 'Nachts stelle ich das Fahrrad in Nonnas Garage.',
    ['pono', 'pone', 'pongo'], 'pongo', '„poner“ hat in der yo-Form ein -g-: pongo (wie tengo, salgo, hago, vengo).');
  G(35, 'presente_irregular', 1, 'El motor ___ un ruido muy raro.', 'Der Motor macht ein sehr seltsames Geräusch.',
    ['hago', 'hace', 'hacen'], 'hace', '„hacer“: hago, haces, hace … Der Motor (él) → hace.');
  G(36, 'presente_irregular', 1, 'Yo ___ de Alemania, ¿y tú?', 'Ich komme aus Deutschland, und du?',
    ['vengo', 'veno', 'viene'], 'vengo', '„venir“: vengo, vienes, viene, venimos, vienen.');
  G(37, 'presente_irregular', 1, '¿A qué hora ___ el ferry para Gozo?', 'Um wie viel Uhr fährt die Fähre nach Gozo ab?',
    ['salgo', 'sale', 'sales'], 'sale', '„salir“: salgo, sales, sale. El ferry → sale.');
  G(38, 'presente_irregular', 1, 'Yo ___ dos hermanos y una bici oxidada.', 'Ich habe zwei Geschwister und ein rostiges Fahrrad.',
    ['teno', 'tiene', 'tengo'], 'tengo', '„tener“: tengo, tienes, tiene, tenemos, tienen.');
  G(39, 'presente_irregular', 2, 'Yo te ___ la verdad: el freno derecho no existe.', 'Ich sage dir die Wahrheit: Die rechte Bremse gibt es nicht.',
    ['digo', 'dico', 'dice'], 'digo', '„decir“: digo, dices, dice, decimos, dicen.');
  G(40, 'presente_irregular', 2, 'Los piratas ___ la carretera de Żebbuġ cada noche.', 'Die Piraten sperren jede Nacht die Straße nach Żebbuġ.',
    ['cierran', 'cerran', 'cierra'], 'cierran', 'Stammwechsel e → ie: cerrar → cierro, cierras, cierra, cierran.');

  // ------------------------------------------------------------------ PRETÉRITO INDEFINIDO
  G(41, 'indefinido', 2, 'Ayer ___ la cadena de la bici.', 'Gestern habe ich die Fahrradkette gewechselt.',
    ['cambio', 'cambié', 'cambiaba'], 'cambié', 'Abgeschlossene Handlung zu einem Zeitpunkt (ayer) → indefinido: cambié.');
  G(42, 'indefinido', 2, 'El año pasado Ġużè ___ un motor eléctrico para mi bici.', 'Letztes Jahr hat Ġużè einen Elektromotor für mein Fahrrad gebaut.',
    ['construye', 'construyó', 'construirá'], 'construyó', 'Abgeschlossenes Ereignis (el año pasado) → indefinido; -uir-Verben: construyó.');
  G(43, 'indefinido', 2, 'El sábado pasado ___ a Gozo con el ferry.', 'Letzten Samstag sind wir mit der Fähre nach Gozo gefahren.',
    ['vamos', 'fuimos', 'iremos'], 'fuimos', '„ir“ im indefinido: fui, fuiste, fue, fuimos, fueron (gleich wie „ser“!).');
  G(44, 'indefinido', 2, '¿Qué ___ tú el domingo? – Nada, dormí todo el día.', 'Was hast du am Sonntag gemacht? – Nichts, ich habe den ganzen Tag geschlafen.',
    ['haciste', 'hiciste', 'hizo'], 'hiciste', '„hacer“ im indefinido: hice, hiciste, hizo, hicimos, hicieron.');
  G(45, 'indefinido', 2, 'Nonna ___ el estofado y luego lo comimos todos juntos.', 'Nonna hat den Eintopf gekocht und dann haben wir ihn alle zusammen gegessen.',
    ['preparó', 'prepara', 'prepare'], 'preparó', 'Abfolge abgeschlossener Handlungen (y luego …) → indefinido: preparó.');
  G(46, 'indefinido', 2, 'Ayer los piratas me ___ toda la chatarra.', 'Gestern haben mir die Piraten den ganzen Schrott geraubt.',
    ['roban', 'robaron', 'robarán'], 'robaron', 'ellos im indefinido (-ar): -aron → robaron.');
  G(47, 'indefinido', 2, 'En 2019 ___ por primera vez a Malta.', '2019 bin ich zum ersten Mal nach Malta gereist.',
    ['viajé', 'viajo', 'viajaré'], 'viajé', 'Jahreszahl in der Vergangenheit, einmaliges Ereignis → indefinido: viajé (Betonung auf -é!).');
  G(48, 'indefinido', 2, 'Ayer el ferry ___ con una hora de retraso.', 'Gestern kam die Fähre mit einer Stunde Verspätung an.',
    ['llega', 'llegó', 'llego'], 'llegó', 'él/ella im indefinido (-ar): -ó mit Akzent. „llego“ ohne Akzent = ich komme an.');
  G(49, 'indefinido', 3, 'Anoche Ġużè ___ que no tenía piezas de repuesto.', 'Gestern Abend sagte Ġużè, dass er keine Ersatzteile hatte.',
    ['dijo', 'dirá', 'dice'], 'dijo', 'Eine einmalige Äußerung zu einem bestimmten Zeitpunkt (anoche) → indefinido; „decir“: dije, dijiste, dijo.');

  // ------------------------------------------------------------------ IMPERFECTO (vs. indefinido)
  G(50, 'imperfecto', 2, 'De niño, siempre ___ a la playa con mi abuela.', 'Als Kind ging ich immer mit meiner Oma an den Strand.',
    ['iba', 'voy', 'iré'], 'iba', 'Gewohnheit in der Vergangenheit (de niño, siempre) → imperfecto. „ir“: iba, ibas, iba …');
  G(51, 'imperfecto', 2, 'Mientras ___ por Mdina, empezó la tormenta.', 'Während ich durch Mdina radelte, begann der Sturm.',
    ['pedaleé', 'pedaleaba', 'pedaleo'], 'pedaleaba', 'Laufende Hintergrundhandlung (mientras …) → imperfecto; das neue Ereignis (empezó) → indefinido.');
  G(52, 'imperfecto', 2, 'La bici ___ vieja, pero funcionaba bien.', 'Das Fahrrad war alt, aber es funktionierte gut.',
    ['es', 'será', 'era'], 'era', 'Beschreibung in der Vergangenheit → imperfecto. „ser“: era, eras, era …');
  G(53, 'imperfecto', 2, 'Cuando ___ diez años, no sabía nadar.', 'Als ich zehn Jahre alt war, konnte ich nicht schwimmen.',
    ['tenía', 'tengo', 'tendré'], 'tenía', 'Alter in der Vergangenheit → imperfecto: tenía diez años.');
  G(54, 'imperfecto', 2, 'De joven, Ġużè ___ todos los días en un taller de Valletta.', 'Als junger Mann arbeitete Ġużè jeden Tag in einer Werkstatt in Valletta.',
    ['trabaja', 'trabajaba', 'trabajará'], 'trabajaba', 'Gewohnheit früher (de joven, todos los días) → imperfecto: -aba.');
  G(55, 'imperfecto', 2, '___ las ocho cuando llegaron los piratas.', 'Es war acht Uhr, als die Piraten kamen.',
    ['Son', 'Eran', 'Serán'], 'Eran', 'Uhrzeit als Hintergrund in der Vergangenheit → imperfecto: Eran las ocho.');
  G(56, 'imperfecto', 2, 'Hacía sol y el mar ___ tranquilo.', 'Die Sonne schien und das Meer war ruhig.',
    ['está', 'estaba', 'estará'], 'estaba', 'Wetter und Szenenbeschreibung in der Vergangenheit → imperfecto (hacía, estaba).');
  G(57, 'imperfecto', 2, 'Cuando era pequeño, mi abuela me ___ cuentos de piratas.', 'Als ich klein war, erzählte mir meine Oma Piratengeschichten.',
    ['contaba', 'conté', 'cuenta'], 'contaba', 'Wiederholte Handlung in der Kindheit → imperfecto: contaba. („conté“ wäre ich-Form.)');
  G(58, 'imperfecto', 3, 'Mientras yo ___ un cortado, Ġużè me llamó por teléfono.', 'Während ich einen Cortado trank, rief Ġużè mich an.',
    ['tomé', 'tomaba', 'tomo'], 'tomaba', '„mientras“ + laufende Handlung → imperfecto; die Unterbrechung (me llamó) → indefinido.');

  // ------------------------------------------------------------------ PRETÉRITO PERFECTO (he hecho)
  G(59, 'perfecto', 2, 'Hoy he ___ treinta kilómetros en bici.', 'Heute bin ich dreißig Kilometer Rad gefahren.',
    ['hecho', 'hacido', 'hacho'], 'hecho', 'Unregelmäßiges Partizip: hacer → hecho. Perfekt = haber + Partizip.');
  G(60, 'perfecto', 2, '¿Tú ___ visto la nueva palanca del freno?', 'Hast du den neuen Bremshebel gesehen?',
    ['ha', 'has', 'he'], 'has', '„haber“ im Präsens: he, has, ha, hemos, han. tú → has.');
  G(61, 'perfecto', 2, 'Nonna todavía no ___ terminado el estofado.', 'Nonna hat den Eintopf noch nicht fertig gekocht.',
    ['ha', 'has', 'he'], 'ha', 'Nonna (ella) → ha + Partizip. Das Perfekt bildet man im Spanischen immer mit „haber“.');
  G(62, 'perfecto', 2, 'Los piratas han ___ la batería.', 'Die Piraten haben die Batterie kaputt gemacht.',
    ['rompido', 'roto', 'rompida'], 'roto', 'Unregelmäßiges Partizip: romper → roto. Das Partizip bleibt nach „haber“ unverändert.');
  G(63, 'perfecto', 2, 'Nunca he ___ un cortado tan bueno como en Nativos Coffee.', 'Ich habe noch nie einen so guten Cortado getrunken wie im Nativos Coffee.',
    ['tomando', 'tomada', 'tomado'], 'tomado', 'Partizip der -ar-Verben: -ado (tomado). Nach „haber“ immer auf -o, auch bei femininem Objekt.');
  G(64, 'perfecto', 2, 'Nosotros ___ llegado tarde al ferry.', 'Wir sind zu spät zur Fähre gekommen.',
    ['hemos', 'habemos', 'han'], 'hemos', 'nosotros → hemos. Auch Bewegungsverben (llegar, ir) bilden das Perfekt mit „haber“, nie mit „ser“.');
  G(65, 'perfecto', 2, '¿Alguna vez has ___ en Gozo?', 'Warst du schon einmal auf Gozo?',
    ['sido', 'estado', 'estar'], 'estado', '„Irgendwo gewesen sein“ = estar → he estado en …');
  G(66, 'perfecto', 2, 'Ġużè me ha ___ un motor más fuerte.', 'Ġużè hat mir einen stärkeren Motor eingebaut.',
    ['ponido', 'puesto', 'ponedo'], 'puesto', 'Unregelmäßiges Partizip: poner → puesto (auch: escribir → escrito, ver → visto, volver → vuelto).');
  G(67, 'perfecto', 1, 'Esta semana yo ___ escrito tres mensajes a Nonna.', 'Diese Woche habe ich Nonna drei Nachrichten geschrieben.',
    ['ha', 'he', 'hemos'], 'he', 'yo → he + Partizip: he escrito.');
  G(68, 'perfecto', 3, 'Ya he ___ el presupuesto de Ġużè: ¡es carísimo!', 'Ich habe Ġużès Kostenvoranschlag schon gelesen: Er ist sehr teuer!',
    ['leyido', 'leído', 'lido'], 'leído', 'leer → leído (mit Akzent auf dem í, wie traído, oído).');

  // ------------------------------------------------------------------ GUSTAR & CO.
  G(69, 'gustar', 1, 'A mí me ___ el café cortado.', 'Ich mag Cortado-Kaffee.',
    ['gusto', 'gusta', 'gustan'], 'gusta', '„gustar“ richtet sich nach dem, was gefällt: el café (Singular) → gusta.');
  G(70, 'gustar', 1, 'A Nonna no le ___ los piratas.', 'Nonna mag die Piraten nicht.',
    ['gusta', 'gustas', 'gustan'], 'gustan', 'Das, was (nicht) gefällt, steht im Plural (los piratas) → gustan.');
  G(71, 'gustar', 1, '¿A ti te ___ montar en bici bajo la lluvia?', 'Fährst du gern im Regen Fahrrad?',
    ['gusta', 'gustas', 'gustan'], 'gusta', 'Nach „gustar“ + Infinitiv steht immer die Singularform: me gusta montar.');
  G(72, 'gustar', 2, 'A nosotros nos ___ los cortados de Nativos Coffee.', 'Wir lieben die Cortados von Nativos Coffee.',
    ['encanta', 'encantan', 'encantamos'], 'encantan', '„encantar“ funktioniert wie gustar: los cortados (Plural) → encantan.');
  G(73, 'gustar', 2, 'A Ġużè ___ duele la espalda después de tanto trabajo.', 'Ġużè tut der Rücken weh nach so viel Arbeit.',
    ['lo', 'se', 'le'], 'le', '„doler“ wie gustar: indirektes Pronomen (a él → le) + duele.');
  G(74, 'gustar', 2, 'A mí ___ interesa la historia de los templos de Malta.', 'Mich interessiert die Geschichte der Tempel Maltas.',
    ['mi', 'me', 'yo'], 'me', '„interesar“ wie gustar: a mí me interesa (Pronomen „me“ vor dem Verb).');
  G(75, 'gustar', 1, '¿Te ___ el estofado de jackfruit? – Sí, ¡está riquísimo!', 'Schmeckt dir der Jackfruit-Eintopf? – Ja, er ist superlecker!',
    ['gustas', 'gustan', 'gusta'], 'gusta', 'el estofado (Singular) → te gusta.');
  G(76, 'gustar', 2, 'Me ___ un cortado con leche de avena, por favor.', 'Ich hätte gern einen Cortado mit Hafermilch, bitte.',
    ['gustaría', 'gustara', 'gusto'], 'gustaría', 'Höflicher Wunsch → Konditional: me gustaría (ich hätte gern / ich würde gern).');
  G(77, 'gustar', 2, 'A los piratas les ___ mucho la chatarra.', 'Die Piraten mögen Schrott sehr.',
    ['gustan', 'gusta', 'gustamos'], 'gusta', '„la chatarra“ ist Singular → gusta, auch wenn „los piratas“ Plural ist (sie stehen im „les“).');

  // ------------------------------------------------------------------ PRONOMBRES OBJETO
  G(78, 'pronombres', 2, '¿La bici? ___ reparo mañana.', 'Das Fahrrad? Ich repariere es morgen.',
    ['Lo', 'Le', 'La'], 'La', 'Direktes Objekt (wen/was?), feminin Singular (la bici) → la.');
  G(79, 'pronombres', 2, '¿El motor? Ġużè ___ instaló ayer.', 'Der Motor? Ġużè hat ihn gestern eingebaut.',
    ['la', 'lo', 'le'], 'lo', 'Direktes Objekt, maskulin Singular (el motor) → lo.');
  G(80, 'pronombres', 2, 'Hoy ___ escribo un mensaje a Nonna.', 'Heute schreibe ich Nonna eine Nachricht.',
    ['la', 'lo', 'le'], 'le', 'Indirektes Objekt (wem? a Nonna) → le. Im Spanischen steht es oft zusätzlich zum Nomen.');
  G(81, 'pronombres', 2, '¿El cortado? Ahora mismo te ___ traigo.', 'Der Cortado? Ich bringe ihn dir sofort.',
    ['le', 'la', 'lo'], 'lo', 'el cortado = direktes Objekt, maskulin → lo. Reihenfolge: indirekt (te) vor direkt (lo).');
  G(82, 'pronombres', 3, 'Le doy la llave a Ġużè. → ___ la doy.', 'Ich gebe Ġużè den Schlüssel. → Ich gebe ihn ihm.',
    ['Le', 'Lo', 'Se'], 'Se', 'le/les vor lo/la/los/las wird zu „se“: se la doy (nie „le la“).');
  G(83, 'pronombres', 2, '¿Las herramientas? Ġużè ___ guarda en el garaje.', 'Die Werkzeuge? Ġużè bewahrt sie in der Garage auf.',
    ['les', 'las', 'los'], 'las', 'Direktes Objekt, feminin Plural (las herramientas) → las.');
  G(84, 'pronombres', 2, '¿Los jackfruits? Nonna ___ corta en trozos pequeños.', 'Die Jackfruits? Nonna schneidet sie in kleine Stücke.',
    ['las', 'los', 'les'], 'los', 'Direktes Objekt, maskulin Plural (los jackfruits) → los.');
  G(85, 'pronombres', 1, '¿Me ayudas con la cadena? – Sí, ___ ayudo.', 'Hilfst du mir mit der Kette? – Ja, ich helfe dir.',
    ['ti', 'te', 'tú'], 'te', 'Objektpronomen für „du“: te (vor dem Verb). „ti“ nur nach Präpositionen (para ti).');
  G(86, 'pronombres', 3, '¿El estofado? Nonna ___ lo preparó a sus nietos.', 'Der Eintopf? Nonna hat ihn für ihre Enkel gekocht.',
    ['les', 'le', 'se'], 'se', 'les + lo → se lo (indirektes Pronomen vor lo/la wird immer zu se).');

  // ------------------------------------------------------------------ POR / PARA
  G(87, 'por_para', 1, 'Este regalo es ___ Nonna Carmela.', 'Dieses Geschenk ist für Nonna Carmela.',
    ['por', 'para', 'en'], 'para', 'Empfänger (für wen?) → para.');
  G(88, 'por_para', 2, 'De camino a Rabat pasamos ___ Mdina.', 'Auf dem Weg nach Rabat kommen wir durch Mdina.',
    ['para', 'en', 'por'], 'por', 'Durch einen Ort hindurch / über einen Ort → pasar por.');
  G(89, 'por_para', 1, 'Gracias ___ arreglar mi freno, Ġużè.', 'Danke, dass du meine Bremse repariert hast, Ġużè.',
    ['para', 'por', 'de'], 'por', 'Grund / Dank → gracias por.');
  G(90, 'por_para', 1, 'Necesito dinero ___ comprar un motor nuevo.', 'Ich brauche Geld, um einen neuen Motor zu kaufen.',
    ['por', 'de', 'para'], 'para', 'Zweck (um … zu) → para + Infinitiv.');
  G(91, 'por_para', 2, 'Pagué cinco euros ___ dos cortados.', 'Ich habe fünf Euro für zwei Cortados bezahlt.',
    ['por', 'para', 'en'], 'por', 'Preis / Tausch (pagar … por) → por.');
  G(92, 'por_para', 2, '___ mí, el mejor café de Malta es el de Nativos Coffee.', 'Für mich ist der beste Kaffee Maltas der von Nativos Coffee.',
    ['Por', 'De', 'Para'], 'Para', 'Meinung (meiner Meinung nach) → para mí.');
  G(93, 'por_para', 1, 'Anoche llamé a Nonna ___ teléfono.', 'Gestern Abend habe ich Nonna angerufen.',
    ['por', 'para', 'de'], 'por', 'Kommunikationsmittel → por teléfono, por correo.');
  G(94, 'por_para', 2, 'Tengo que reparar la bici ___ el viernes.', 'Ich muss das Fahrrad bis Freitag reparieren.',
    ['por', 'para', 'en'], 'para', 'Frist (bis spätestens) → para el viernes.');
  G(95, 'por_para', 2, 'Los piratas entraron en el taller ___ la ventana.', 'Die Piraten sind durch das Fenster in die Werkstatt eingestiegen.',
    ['para', 'de', 'por'], 'por', 'Durch etwas hindurch → por la ventana.');

  // ------------------------------------------------------------------ IR A + INFINITIVO
  G(96, 'ir_a', 1, 'Mañana yo ___ a reparar el freno derecho.', 'Morgen werde ich die rechte Bremse reparieren.',
    ['va', 'voy', 'vas'], 'voy', 'Nahe Zukunft: ir a + Infinitiv. yo → voy a reparar.');
  G(97, 'ir_a', 1, 'Esta noche Nonna va ___ cocinar estofado de jackfruit.', 'Heute Abend wird Nonna Jackfruit-Eintopf kochen.',
    ['de', 'en', 'a'], 'a', 'Das „a“ zwischen ir und Infinitiv ist Pflicht: va a cocinar.');
  G(98, 'ir_a', 1, '¿Qué ___ a hacer tú el sábado?', 'Was wirst du am Samstag machen?',
    ['vas', 'va', 'voy'], 'vas', 'tú → vas a + Infinitiv.');
  G(99, 'ir_a', 1, '¡Cuidado, el motor ___ a explotar!', 'Vorsicht, der Motor explodiert gleich!',
    ['van', 'vamos', 'va'], 'va', 'el motor (él) → va a explotar: etwas passiert gleich.');
  G(100, 'ir_a', 1, 'Nosotros vamos a ___ un cortado en Gżira.', 'Wir werden in Gżira einen Cortado trinken.',
    ['tomar', 'tomamos', 'tomado'], 'tomar', 'Nach „ir a“ steht immer der Infinitiv: vamos a tomar.');
  G(101, 'ir_a', 1, 'Los piratas ___ a atacar el taller esta noche.', 'Die Piraten werden heute Nacht die Werkstatt angreifen.',
    ['va', 'van', 'vamos'], 'van', 'ellos → van a + Infinitiv.');
  G(102, 'ir_a', 2, 'Mañana ustedes ___ a ver el templo de Ġgantija.', 'Morgen werdet ihr den Tempel von Ġgantija besichtigen.',
    ['vamos', 'va', 'van'], 'van', 'ustedes wird wie ellos konjugiert → van a ver.');

  // ------------------------------------------------------------------ COMPARATIVOS
  G(103, 'comparativos', 1, 'La moto es ___ rápida que la bici.', 'Das Motorrad ist schneller als das Fahrrad.',
    ['más', 'mucho', 'tan'], 'más', 'Komparativ: más + Adjektiv + que.');
  G(104, 'comparativos', 1, 'Gozo es más pequeña ___ Malta.', 'Gozo ist kleiner als Malta.',
    ['como', 'que', 'de'], 'que', '„als“ beim Vergleich → que: más … que, menos … que.');
  G(105, 'comparativos', 2, 'Este motor es ___ que el viejo.', 'Dieser Motor ist besser als der alte.',
    ['más mejor', 'mejor', 'bueno'], 'mejor', 'bueno → mejor (besser); nie „más mejor“.');
  G(106, 'comparativos', 2, 'Mi bici es tan vieja ___ la de Ġużè.', 'Mein Fahrrad ist so alt wie das von Ġużè.',
    ['que', 'de', 'como'], 'como', 'Gleichheit: tan + Adjektiv + como (so … wie).');
  G(107, 'comparativos', 2, 'Nativos Coffee tiene el ___ café de Gżira.', 'Nativos Coffee hat den besten Kaffee in Gżira.',
    ['mejor', 'más bueno', 'bien'], 'mejor', 'Superlativ: el mejor + Nomen (der beste …). „bien“ ist ein Adverb.');
  G(108, 'comparativos', 2, 'El Gran Corsario es el pirata ___ peligroso de Malta.', 'Der Große Korsar ist der gefährlichste Pirat Maltas.',
    ['muy', 'tan', 'más'], 'más', 'Superlativ: el/la + Nomen + más + Adjektiv + de: el pirata más peligroso de Malta.');
  G(109, 'comparativos', 1, 'Tengo ___ chatarra que tú.', 'Ich habe weniger Schrott als du.',
    ['menos', 'menor', 'poco'], 'menos', 'Weniger (Menge) → menos … que. „menor“ = jünger/kleiner.');
  G(110, 'comparativos', 2, 'Esta cuesta es ___ que la de Mdina.', 'Dieser Anstieg ist schlimmer als der in Mdina.',
    ['más peor', 'mal', 'peor'], 'peor', 'malo → peor (schlechter/schlimmer); nie „más peor“.');

  // ------------------------------------------------------------------ POSESIVOS
  G(111, 'posesivos', 1, 'Esta es ___ bici, la compré en Sliema.', 'Das ist mein Fahrrad, ich habe es in Sliema gekauft.',
    ['mí', 'mi', 'mía'], 'mi', 'Vor dem Nomen: mi (ohne Akzent). „mí“ mit Akzent ist das Pronomen nach Präpositionen (para mí).');
  G(112, 'posesivos', 1, 'Ġużè, ¿dónde está ___ taller nuevo?', 'Ġużè, wo ist deine neue Werkstatt?',
    ['tú', 'tuyo', 'tu'], 'tu', 'Vor dem Nomen: tu (ohne Akzent). „tú“ mit Akzent = du.');
  G(113, 'posesivos', 1, 'Nonna y ___ nietos comen juntos los domingos.', 'Nonna und ihre Enkel essen sonntags zusammen.',
    ['su', 'sus', 'suyos'], 'sus', 'su/sus richtet sich nach dem Besitz, nicht nach dem Besitzer: nietos (Plural) → sus.');
  G(114, 'posesivos', 2, 'La llave inglesa no es mía, es ___.', 'Der Schraubenschlüssel gehört nicht mir, er gehört dir.',
    ['tuya', 'tu', 'tuyo'], 'tuya', 'Ohne Nomen (gehört dir) → betonte Form, angeglichen an la llave: tuya.');
  G(115, 'posesivos', 2, 'Nosotros llevamos ___ mochilas en la bici.', 'Wir tragen unsere Rucksäcke auf dem Fahrrad.',
    ['nuestros', 'nuestras', 'nuestra'], 'nuestras', 'nuestro passt sich in Geschlecht und Zahl an: las mochilas → nuestras.');
  G(116, 'posesivos', 2, '¿Es ___ este casco, señor? – Sí, es mío.', 'Ist das Ihr Helm, mein Herr? – Ja, das ist meiner.',
    ['su', 'sus', 'suyo'], 'suyo', 'Nach „ser“ ohne Nomen → betonte Form: es suyo (Ihrer), es mío (meiner).');
  G(117, 'posesivos', 1, 'Los piratas esconden ___ botín en una cueva.', 'Die Piraten verstecken ihre Beute in einer Höhle.',
    ['sus', 'su', 'suyo'], 'su', 'el botín ist Singular → su, auch wenn mehrere Piraten die Besitzer sind.');

  // ------------------------------------------------------------------ REFLEXIVOS
  G(118, 'reflexivos', 1, 'Yo ___ levanto a las seis para evitar el calor.', 'Ich stehe um sechs auf, um der Hitze zu entgehen.',
    ['se', 'me', 'te'], 'me', 'Reflexivpronomen für yo: me levanto.');
  G(119, 'reflexivos', 1, '¿Cómo ___ llamas? – Me llamo Luca.', 'Wie heißt du? – Ich heiße Luca.',
    ['te', 'se', 'me'], 'te', 'Reflexivpronomen für tú: te llamas.');
  G(120, 'reflexivos', 1, 'Ġużè ___ lava las manos después del trabajo.', 'Ġużè wäscht sich nach der Arbeit die Hände.',
    ['le', 'se', 'me'], 'se', 'él/ella → se. Bei Körperteilen steht der Artikel, nicht das Possessiv: las manos.');
  G(121, 'reflexivos', 2, 'Nosotros ___ divertimos mucho en la fiesta de Mosta.', 'Wir amüsieren uns sehr auf dem Fest in Mosta.',
    ['se', 'nos', 'os'], 'nos', 'nosotros → nos divertimos.');
  G(122, 'reflexivos', 2, 'Los piratas ___ esconden detrás del bastión.', 'Die Piraten verstecken sich hinter der Bastion.',
    ['les', 'los', 'se'], 'se', 'ellos → se (das Reflexivpronomen der 3. Person ist immer se).');
  G(123, 'reflexivos', 2, 'Tienes que ___ antes de la curva.', 'Du musst vor der Kurve anhalten.',
    ['detenerte', 'detenerse', 'te detener'], 'detenerte', 'Nach einem Infinitiv hängt das Pronomen hinten an und passt zur Person: (tú) tienes que detenerte.');
  G(124, 'reflexivos', 2, 'Ayer me ___ en las calles de Valletta.', 'Gestern habe ich mich in den Straßen von Valletta verlaufen.',
    ['perdió', 'perdí', 'perdiste'], 'perdí', 'me + yo-Form: me perdí (indefinido von perderse).');
  G(125, 'reflexivos', 1, '¡No ___ preocupes, Nonna! Llego pronto.', 'Mach dir keine Sorgen, Nonna! Ich komme bald.',
    ['se', 'me', 'te'], 'te', 'Verneinter Imperativ für tú: no te preocupes (Pronomen vor dem Verb).');

  // ------------------------------------------------------------------ IMPERATIVO
  G(126, 'imperativo', 2, 'Marco, ¡___ antes de la curva o te caes!', 'Marco, brems vor der Kurve, sonst fällst du hin!',
    ['frenas', 'frena', 'frene'], 'frena', 'Imperativ tú bei -ar-Verben = 3. Person Präsens: frena. („frene“ = Sie-Form.)');
  G(127, 'imperativo', 3, '¡No ___ tan rápido, que el freno derecho no funciona!', 'Fahr nicht so schnell, die rechte Bremse funktioniert nicht!',
    ['corre', 'corras', 'corres'], 'corras', 'Verneinter Imperativ (tú) = no + Subjuntivo: no corras.');
  G(128, 'imperativo', 2, 'Señor, ___ aquí, por favor.', 'Unterschreiben Sie bitte hier, mein Herr.',
    ['firma', 'firmes', 'firme'], 'firme', 'Imperativ usted = Subjuntivo: firme (-ar → -e).');
  G(129, 'imperativo', 1, '¡___ la bici aquí y ven conmigo!', 'Lass das Fahrrad hier und komm mit mir!',
    ['Deja', 'Deje', 'Dejas'], 'Deja', 'tú-Imperativ (wie „ven“ im selben Satz): deja.');
  G(130, 'imperativo', 2, 'Carlos, ___ el casco, por favor.', 'Carlos, setz bitte den Helm auf.',
    ['pónete', 'ponte', 'pone'], 'ponte', 'poner → pon (unregelmäßig); das Pronomen hängt hinten an: ponte.');
  G(131, 'imperativo', 2, '¡___ la verdad! ¿Dónde está mi chatarra?', 'Sag die Wahrheit! Wo ist mein Schrott?',
    ['Dice', 'Dices', 'Di'], 'Di', 'decir → di (unregelmäßiger tú-Imperativ, wie ven, ten, pon, sal, haz, ve, sé).');
  G(132, 'imperativo', 1, '¡___ aquí, Ġużè! Necesito ayuda.', 'Komm her, Ġużè! Ich brauche Hilfe.',
    ['Ven', 'Viene', 'Vienes'], 'Ven', 'venir → ven (unregelmäßiger tú-Imperativ).');
  G(133, 'imperativo', 3, '¡No me ___ la batería, por favor!', 'Klau mir bitte nicht die Batterie!',
    ['roba', 'robes', 'robas'], 'robes', 'Verneinter tú-Imperativ = no + Subjuntivo (-ar → -es): no me robes.');

  // ------------------------------------------------------------------ HAY / ESTAR
  G(134, 'hay_estar', 1, 'En el taller de Ġużè ___ muchas herramientas.', 'In Ġużès Werkstatt gibt es viele Werkzeuge.',
    ['están', 'hay', 'son'], 'hay', 'Etwas Unbestimmtes existiert irgendwo → hay (es gibt), unveränderlich.');
  G(135, 'hay_estar', 1, 'Las herramientas ___ en la caja roja.', 'Die Werkzeuge sind in der roten Kiste.',
    ['están', 'hay', 'son'], 'están', 'Bestimmte Dinge (mit „las“) befinden sich irgendwo → estar.');
  G(136, 'hay_estar', 1, '¿___ una gasolinera cerca de aquí?', 'Gibt es hier in der Nähe eine Tankstelle?',
    ['Está', 'Es', 'Hay'], 'Hay', 'Unbestimmter Artikel (una) → hay.');
  G(137, 'hay_estar', 1, '¿Dónde ___ el ferry para Gozo?', 'Wo ist die Fähre nach Gozo?',
    ['está', 'hay', 'es'], 'está', 'Bestimmte Sache (el ferry) + wo? → está.');
  G(138, 'hay_estar', 1, 'Cuidado: en la carretera de Żebbuġ ___ piratas.', 'Vorsicht: Auf der Straße nach Żebbuġ gibt es Piraten.',
    ['están', 'hay', 'son'], 'hay', 'Nomen ohne Artikel → hay: hay piratas.');
  G(139, 'hay_estar', 1, 'Nativos Coffee ___ en Gżira, cerca del mar.', 'Nativos Coffee ist in Gżira, in der Nähe des Meeres.',
    ['hay', 'es', 'está'], 'está', 'Ort eines bestimmten Lokals (Name) → está.');
  G(140, 'hay_estar', 1, 'Hoy no ___ jackfruit en el mercado.', 'Heute gibt es keine Jackfruit auf dem Markt.',
    ['hay', 'está', 'es'], 'hay', 'Existenz/Nicht-Existenz ohne Artikel → (no) hay.');

  // ------------------------------------------------------------------ PREPOSICIONES a / en / de
  G(141, 'preposiciones', 1, 'Mañana vamos ___ Mdina.', 'Morgen fahren wir nach Mdina.',
    ['en', 'a', 'de'], 'a', 'Richtung/Ziel → a: ir a Mdina.');
  G(142, 'preposiciones', 1, 'Nonna vive ___ Gozo.', 'Nonna wohnt auf Gozo.',
    ['a', 'de', 'en'], 'en', 'Ort, wo man ist (ohne Bewegung) → en: vivir en Gozo.');
  G(143, 'preposiciones', 1, 'Ġużè es ___ Żebbuġ.', 'Ġużè ist aus Żebbuġ.',
    ['de', 'en', 'a'], 'de', 'Herkunft → de: ser de Żebbuġ.');
  G(144, 'preposiciones', 2, 'En el mercado veo ___ Nonna.', 'Auf dem Markt sehe ich Nonna.',
    ['en', 'de', 'a'], 'a', 'Personen als direktes Objekt bekommen ein „a“ (personales a): veo a Nonna.');
  G(145, 'preposiciones', 1, 'Esta tarde voy ___ Valletta en autobús.', 'Heute Nachmittag fahre ich mit dem Bus nach Valletta.',
    ['de', 'a', 'en'], 'a', 'Ziel einer Bewegung → a (ir a, llegar a); das Verkehrsmittel → en (en autobús).');
  G(146, 'preposiciones', 1, 'La batería está ___ el portaequipajes.', 'Die Batterie ist auf dem Gepäckträger.',
    ['a', 'de', 'en'], 'en', '„en“ heißt in, an oder auf: en el portaequipajes.');
  G(147, 'preposiciones', 1, 'Es una bici ___ montaña con un motor eléctrico.', 'Es ist ein Mountainbike mit Elektromotor.',
    ['de', 'a', 'en'], 'de', 'Art/Material → de: bici de montaña, casco de metal.');
  G(148, 'preposiciones', 1, 'Voy al taller ___ bici.', 'Ich fahre mit dem Fahrrad zur Werkstatt.',
    ['a', 'en', 'de'], 'en', 'Verkehrsmittel → en: en bici, en ferry, en autobús (aber: a pie).');

  // ------------------------------------------------------------------ SUBJUNTIVO (B1)
  G(149, 'subjuntivo', 3, 'Espero que Ġużè ___ el freno hoy.', 'Ich hoffe, dass Ġużè heute die Bremse repariert.',
    ['repara', 'reparar', 'repare'], 'repare', 'Nach „espero que“ (Hoffnung) → Subjuntivo: -ar → -e.');
  G(150, 'subjuntivo', 3, 'Quiero que tú ___ el casco.', 'Ich will, dass du den Helm trägst.',
    ['lleves', 'llevas', 'llevar'], 'lleves', 'Wunsch, dass jemand anderes etwas tut (quiero que …) → Subjuntivo: lleves.');
  G(151, 'subjuntivo', 3, 'Nonna quiere que nosotros ___ el estofado caliente.', 'Nonna will, dass wir den Eintopf warm essen.',
    ['comemos', 'comer', 'comamos'], 'comamos', 'Subjuntivo bei -er-Verben: -a → comamos.');
  G(152, 'subjuntivo', 3, 'Ojalá ___ buen tiempo mañana.', 'Hoffentlich ist morgen schönes Wetter.',
    ['haga', 'hace', 'hacer'], 'haga', 'Nach „ojalá“ steht immer der Subjuntivo: hacer → haga.');
  G(153, 'subjuntivo', 3, 'Es importante que la batería ___ cargada.', 'Es ist wichtig, dass die Batterie geladen ist.',
    ['está', 'esté', 'estar'], 'esté', 'Unpersönliche Bewertung (es importante que …) → Subjuntivo: esté.');
  G(154, 'subjuntivo', 3, 'Espero que ___ cortados en Nativos Coffee esta tarde.', 'Ich hoffe, dass es heute Nachmittag Cortados im Nativos Coffee gibt.',
    ['hay', 'haya', 'habrá'], 'haya', 'hay im Subjuntivo → haya: espero que haya …');
  G(155, 'subjuntivo', 3, 'No creo que los piratas ___ esta noche.', 'Ich glaube nicht, dass die Piraten heute Nacht kommen.',
    ['vienen', 'venir', 'vengan'], 'vengan', 'Verneinte Meinung (no creo que …) → Subjuntivo: vengan.');
  G(156, 'subjuntivo', 3, 'Cuando ___ a Gozo, llámame.', 'Wenn du in Gozo ankommst, ruf mich an.',
    ['llegas', 'llegues', 'llegarás'], 'llegues', '„cuando“ mit Bezug auf die Zukunft → Subjuntivo: cuando llegues.');
  G(157, 'subjuntivo', 3, 'Quiero ___ un motor nuevo este verano.', 'Ich will diesen Sommer einen neuen Motor kaufen.',
    ['compre', 'comprar', 'compro'], 'comprar', 'Gleiches Subjekt (ich will – ich kaufe) → Infinitiv, kein „que“ + Subjuntivo.');

  RB.data.grammarEs = L;

  // Fill in `a` (index of the correct option, like RB.data.grammar) and `cefr`.
  (function () {
    var CEFR = { 1: 'A1', 2: 'A2', 3: 'B1' };
    for (var i = 0; i < L.length; i++) {
      L[i].a = L[i].opts.indexOf(L[i].correct);
      L[i].cefr = CEFR[L[i].lvl] || 'A2';
    }
  })();

  // ==========================================================================================
  // TIPS  one short rule summary per topic (German), title in Spanish + German
  // ==========================================================================================
  RB.data.grammarEsTips = {
    ser_estar: { title: { es: 'Ser y estar', de: 'ser und estar (sein)' },
      de: '„ser“ für das, was etwas IST: Identität, Beruf, Herkunft, Charakter, Uhrzeit (Es mecánico. Soy de Alemania.). „estar“ für Ort und Zustand: wo etwas ist, wie es gerade ist (El taller está en Żebbuġ. Estoy cansado.).' },
    articulos: { title: { es: 'Artículos y género', de: 'Artikel und Geschlecht' },
      de: 'el (m.), la (f.), los, las; un, una, unos, unas. Meist: -o maskulin, -a feminin – aber el día, el mapa, el problema, la mano, la moto. -dad/-ción sind feminin. Betontes a- am Anfang: el agua, el águila (trotzdem feminin).' },
    presente: { title: { es: 'El presente', de: 'Das Präsens' },
      de: '-ar: -o, -as, -a, -amos, -an (hablo, hablas …). -er: -o, -es, -e, -emos, -en. -ir: -o, -es, -e, -imos, -en. „ustedes“ (ihr/Sie) hat die Endung von ellos. Das Subjektpronomen fällt meistens weg.' },
    presente_irregular: { title: { es: 'Verbos irregulares', de: 'Unregelmäßige Verben' },
      de: 'Stammwechsel: e → ie (quiero), o → ue (puedo), e → i (pido) – außer bei nosotros. yo-Form mit -g-: tengo, vengo, pongo, salgo, hago, digo. Ganz unregelmäßig: ir (voy, vas, va …), ser (soy, eres, es …), saber (sé).' },
    indefinido: { title: { es: 'Pretérito indefinido', de: 'Das Indefinido (einfache Vergangenheit)' },
      de: 'Abgeschlossene Ereignisse zu einem bestimmten Zeitpunkt (ayer, el año pasado, en 2019). -ar: -é, -aste, -ó, -amos, -aron; -er/-ir: -í, -iste, -ió, -imos, -ieron. Unregelmäßig: fui (ir/ser), hice, dije, tuve, puse.' },
    imperfecto: { title: { es: 'Imperfecto o indefinido', de: 'Imperfecto oder Indefinido?' },
      de: 'Imperfecto = Hintergrund, Beschreibung, Gewohnheit (siempre, de niño, mientras): -aba / -ía (pedaleaba, tenía). Indefinido = einzelnes, abgeschlossenes Ereignis (de repente, ayer). Bild: Imperfecto ist die Bühne, Indefinido die Handlung.' },
    perfecto: { title: { es: 'Pretérito perfecto', de: 'Das Perfekt (he hecho)' },
      de: 'haber (he, has, ha, hemos, han) + Partizip (-ado / -ido). Immer mit haber, auch bei Bewegungsverben. Unregelmäßig: hecho, roto, puesto, visto, escrito, dicho, vuelto. In Spanien für Vergangenes mit Bezug zu heute (hoy, esta semana, nunca, ya).' },
    gustar: { title: { es: 'Gustar y compañía', de: 'gustar & Co.' },
      de: 'Wörtlich „etwas gefällt mir“: me/te/le/nos/les + gusta (Singular, Infinitiv) / gustan (Plural). Genauso: encantar, interesar, doler. Höflich: me gustaría (ich hätte gern).' },
    pronombres: { title: { es: 'Pronombres de objeto', de: 'Objektpronomen' },
      de: 'Direkt (wen/was?): lo, la, los, las. Indirekt (wem?): le, les. Me, te, nos für beide. Stellung vor dem konjugierten Verb oder an Infinitiv/Imperativ angehängt. le/les + lo/la → se lo / se la.' },
    por_para: { title: { es: 'Por y para', de: 'por und para' },
      de: 'para: Ziel, Zweck (um … zu), Empfänger, Frist, Meinung (para mí). por: Grund (gracias por), Preis/Tausch, Weg durch/über einen Ort, Mittel (por teléfono), Zeitraum (por la mañana).' },
    ir_a: { title: { es: 'Ir a + infinitivo', de: 'Nahe Zukunft: ir a + Infinitiv' },
      de: 'Pläne und Dinge, die gleich passieren: voy / vas / va / vamos / van + a + Infinitiv (Voy a reparar el freno.). Das „a“ ist Pflicht.' },
    comparativos: { title: { es: 'Comparativos', de: 'Vergleiche' },
      de: 'más / menos + Adjektiv + que (als); tan + Adjektiv + como (so … wie). Unregelmäßig: mejor (besser), peor (schlechter), mayor, menor. Superlativ: el/la más … de. Sehr: -ísimo (riquísimo).' },
    posesivos: { title: { es: 'Posesivos', de: 'Possessivbegleiter' },
      de: 'Vor dem Nomen: mi, tu, su, nuestro/a (+ s im Plural). su/sus = sein, ihr, Ihr – richtet sich nach dem Besitz. Ohne Nomen (gehört mir): mío, tuyo, suyo, nuestro (angeglichen).' },
    reflexivos: { title: { es: 'Verbos reflexivos', de: 'Reflexive Verben' },
      de: 'me, te, se, nos, se (ustedes/ellos) vor dem konjugierten Verb: me levanto, se esconden. Am Infinitiv/Imperativ angehängt: tengo que detenerme, ¡levántate!' },
    imperativo: { title: { es: 'El imperativo', de: 'Der Imperativ' },
      de: 'tú: wie 3. Person Präsens (frena, come); unregelmäßig: ven, pon, di, haz, sal, ten, ve, sé. usted: Subjuntivo (frene, coma). Verneint: no + Subjuntivo (no frenes). Pronomen hängen sich an: ponte, dime.' },
    hay_estar: { title: { es: 'Hay o estar', de: 'hay oder estar?' },
      de: 'hay = es gibt (unbestimmt: hay una gasolinera, hay piratas). estar = sich befinden (bestimmt: la gasolinera está en Gżira). hay ändert sich nie.' },
    preposiciones: { title: { es: 'Preposiciones: a, en, de', de: 'Präpositionen a, en, de' },
      de: 'a = Richtung/Ziel (voy a Mdina, llego a Valletta) und vor Personen als Objekt (veo a Nonna). en = Ort (vivo en Gozo) und Verkehrsmittel (en bici). de = Herkunft, Besitz, Art (soy de Żebbuġ, bici de montaña).' },
    subjuntivo: { title: { es: 'El subjuntivo (B1)', de: 'Der Subjuntivo (B1)' },
      de: 'Nach Wunsch, Hoffnung, Bewertung, Zweifel mit einem neuen Subjekt: quiero que, espero que, es importante que, no creo que, ojalá, cuando + Zukunft. Bildung: -ar → -e (repare), -er/-ir → -a (coma, venga). Gleiches Subjekt → Infinitiv (quiero comprar).' }
  };
})();
