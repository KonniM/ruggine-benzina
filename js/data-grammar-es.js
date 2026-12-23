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
    ['está', 'es', 'hay'], 'es', 'Woher jemand kommt, sagst du mit „ser“ und „de“. Zum Beispiel: Soy de Alemania (Ich bin aus Deutschland).');
  G(2, 'ser_estar', 1, 'Después de la tormenta, la bici ___ muy sucia.', 'Nach dem Sturm ist das Fahrrad sehr schmutzig.',
    ['está', 'es', 'hay'], 'está', 'Wie etwas gerade ist, sagst du mit „estar“. Zum Beispiel: La sopa está fría (Die Suppe ist kalt).');
  G(3, 'ser_estar', 1, 'Ġużè ___ mecánico desde hace treinta años.', 'Ġużè ist seit dreißig Jahren Mechaniker.',
    ['es', 'está', 'tiene'], 'es', 'Den Beruf sagst du mit „ser“ und ohne Artikel. Zum Beispiel: Soy profesora (Ich bin Lehrerin).');
  G(4, 'ser_estar', 1, 'El taller de Ġużè ___ en Żebbuġ.', 'Ġużès Werkstatt ist in Żebbuġ.',
    ['es', 'hay', 'está'], 'está', 'Wo etwas ist, sagst du mit „estar“. Zum Beispiel: El baño está aquí (Das Bad ist hier).');
  G(5, 'ser_estar', 1, 'Hoy ___ muy cansado: empujé la bici toda la mañana.', 'Heute bin ich sehr müde: Ich habe das Fahrrad den ganzen Morgen geschoben.',
    ['soy', 'estoy', 'hay'], 'estoy', 'Wie es dir gerade geht, sagst du mit „estar“. Zum Beispiel: Estoy contento (Ich bin froh).');
  G(6, 'ser_estar', 1, 'Nativos Coffee ___ una cafetería de especialidad en Gżira.', 'Nativos Coffee ist ein Spezialitätencafé in Gżira.',
    ['es', 'está', 'hay'], 'es', 'Was etwas ist, sagst du mit „ser“. Zum Beispiel: Es un restaurante muy bueno (Das ist ein sehr gutes Restaurant).');
  G(7, 'ser_estar', 1, '¿Dónde ___ la palanca del freno derecho? – Se rompió.', 'Wo ist der rechte Bremshebel? – Er ist abgebrochen.',
    ['es', 'está', 'hay'], 'está', 'Wenn du wissen willst, wo etwas ist, fragst du mit „está“. Zum Beispiel: ¿Dónde está la estación? (Wo ist der Bahnhof?)');
  G(8, 'ser_estar', 2, 'El estofado ya ___ listo: ¡a comer!', 'Der Eintopf ist schon fertig: Essen!',
    ['es', 'hay', 'está'], 'está', '„Fertig sein“ heißt „estar listo“. Mit „ser“ heißt dasselbe Wort „klug sein“: Ana es lista (Ana ist klug).');
  G(9, 'ser_estar', 1, 'Mi abuela ___ vegana desde hace muchos años.', 'Meine Oma ist seit vielen Jahren Veganerin.',
    ['está', 'es', 'hay'], 'es', 'Was zu einem Menschen gehört, sagst du mit „ser“. Zum Beispiel: Mi hermano es alto (Mein Bruder ist groß).');
  G(10, 'ser_estar', 2, 'En agosto las calles de Valletta ___ llenas de turistas.', 'Im August sind die Straßen von Valletta voller Touristen.',
    ['son', 'están', 'hay'], 'están', '„Voll“ und „leer“ stehen immer mit „estar“. Zum Beispiel: El vaso está vacío (Das Glas ist leer).');
  G(11, 'ser_estar', 1, '¿Qué hora ___? – Son las tres.', 'Wie spät ist es? – Es ist drei Uhr.',
    ['es', 'está', 'son'], 'es', 'Nach der Uhrzeit fragst du mit „ser“: ¿Qué hora es? Die Antwort ist bei ein Uhr Es la una und sonst Son las dos, Son las tres.');

  // ------------------------------------------------------------------ ARTÍCULOS / GÉNERO
  G(12, 'articulos', 1, '___ problema del motor es la batería vieja.', 'Das Problem des Motors ist die alte Batterie.',
    ['La', 'El', 'Lo'], 'El', '„Problema“ endet auf -a, ist aber männlich. Genauso ist es bei el tema (das Thema) und el idioma (die Sprache).');
  G(13, 'articulos', 2, '___ agua del mar está muy fría hoy.', 'Das Meerwasser ist heute sehr kalt.',
    ['La', 'Los', 'El'], 'El', '„Agua“ ist weiblich, hat aber in der Einzahl „el“, weil es mit einem betonten a anfängt. Das Adjektiv bleibt weiblich: el agua fría (das kalte Wasser).');
  G(14, 'articulos', 1, 'Ġużè necesita ___ llave inglesa más grande.', 'Ġużè braucht einen größeren Schraubenschlüssel.',
    ['un', 'una', 'unos'], 'una', '„Llave“ ist weiblich, deshalb steht „una“ davor. Zum Beispiel: Necesito una bolsa (Ich brauche eine Tüte).');
  G(15, 'articulos', 2, '___ manos de Ġużè siempre están negras de aceite.', 'Ġużès Hände sind immer schwarz vom Öl.',
    ['Los', 'El', 'Las'], 'Las', '„Mano“ endet auf -o, ist aber weiblich: la mano, las manos. Zum Beispiel: Tengo las manos frías (Ich habe kalte Hände).');
  G(16, 'articulos', 1, 'En la cafetería pido ___ cortado y un vaso de agua.', 'Im Café bestelle ich einen Cortado und ein Glas Wasser.',
    ['un', 'una', 'uno'], 'un', 'Vor einem männlichen Wort heißt „ein“ immer „un“, nie „uno“. Zum Beispiel: Quiero un té (Ich möchte einen Tee).');
  G(17, 'articulos', 1, '___ moto de los corsarios hace mucho ruido.', 'Das Motorrad der Korsaren macht viel Lärm.',
    ['El', 'Lo', 'La'], 'La', '„Moto“ ist die kurze Form von „motocicleta“ und bleibt deshalb weiblich. Genauso ist es bei la foto (das Foto).');
  G(18, 'articulos', 1, '¿Tienes ___ mapa de Gozo?', 'Hast du eine Karte von Gozo?',
    ['una', 'un', 'unas'], 'un', '„Mapa“ endet auf -a, ist aber männlich, deshalb steht „un“ davor. Genauso sagst du un día (ein Tag).');
  G(19, 'articulos', 1, '___ día que llegamos a Malta hacía mucho viento.', 'An dem Tag, als wir in Malta ankamen, war es sehr windig.',
    ['La', 'El', 'Lo'], 'El', '„Día“ endet auf -a, ist aber männlich. Deshalb sagst du auch Buenos días (Guten Morgen).');
  G(20, 'articulos', 2, '___ ciudad de Mdina es muy tranquila por la noche.', 'Die Stadt Mdina ist nachts sehr ruhig.',
    ['El', 'Lo', 'La'], 'La', 'Wörter auf -dad und -ción sind weiblich. Zum Beispiel: la universidad (die Universität) und la estación (der Bahnhof).');

  // ------------------------------------------------------------------ PRESENTE (regular)
  G(21, 'presente', 1, 'Cada semana yo ___ la cadena con aceite.', 'Jede Woche putze ich die Kette mit Öl.',
    ['limpia', 'limpio', 'limpias'], 'limpio', 'Wenn du von dir sprichst, endet das Verb auf -o. Zum Beispiel: Trabajo en casa (Ich arbeite zu Hause).');
  G(22, 'presente', 1, 'Ġużè ___ bicicletas viejas en su taller.', 'Ġużè repariert alte Fahrräder in seiner Werkstatt.',
    ['repara', 'reparo', 'reparan'], 'repara', 'Verben auf -ar enden bei „er“ und „sie“ auf -a. Zum Beispiel: Ana trabaja mucho (Ana arbeitet viel).');
  G(23, 'presente', 1, '¿Tú ___ español o italiano?', 'Sprichst du Spanisch oder Italienisch?',
    ['habla', 'hablo', 'hablas'], 'hablas', 'Sprichst du mit einem Freund, endet das Verb auf -s. Zum Beispiel: ¿Trabajas mañana? (Arbeitest du morgen?)');
  G(24, 'presente', 1, 'Nosotros ___ un cortado en Nativos Coffee los domingos.', 'Wir trinken sonntags einen Cortado im Nativos Coffee.',
    ['tomamos', 'toman', 'tomo'], 'tomamos', 'Verben auf -ar enden bei „wir“ auf -amos. Zum Beispiel: Compramos pan (Wir kaufen Brot).');
  G(25, 'presente', 1, 'Los corsarios ___ en una casa vieja cerca del puerto.', 'Die Korsaren wohnen in einem alten Haus in der Nähe vom Hafen.',
    ['vive', 'viven', 'vivimos'], 'viven', 'Verben auf -ir enden bei „sie“ in der Mehrzahl auf -en. Zum Beispiel: Mis padres viven en Berlín (Meine Eltern wohnen in Berlin).');
  G(26, 'presente', 1, 'Mi abuela ___ el estofado durante tres horas.', 'Meine Oma kocht den Eintopf drei Stunden lang.',
    ['cocino', 'cocinan', 'cocina'], 'cocina', 'Verben auf -ar enden bei „er“ und „sie“ auf -a. Zum Beispiel: Mi padre canta bien (Mein Vater singt gut).');
  G(27, 'presente', 1, '¿Ustedes ___ en el hotel o en el camping?', 'Essen Sie im Hotel oder auf dem Campingplatz?',
    ['comen', 'comemos', 'come'], 'comen', '„Ustedes“ sagst du zu mehreren Personen, und das Verb endet dann wie bei „sie“ in der Mehrzahl. Zum Beispiel: ¿Ustedes hablan español? (Sprechen Sie Spanisch?)');
  G(28, 'presente', 1, 'Lo siento, no ___ esta palabra.', 'Tut mir leid, ich verstehe dieses Wort nicht.',
    ['comprende', 'comprendo', 'comprendes'], 'comprendo', 'Wenn du von dir sprichst, endet das Verb auf -o, und „no“ steht direkt davor. Zum Beispiel: No fumo (Ich rauche nicht).');
  G(29, 'presente', 2, 'Con el motor nuevo tú ___ la colina muy rápido.', 'Mit dem neuen Motor fährst du sehr schnell den Hügel hinauf.',
    ['sube', 'subes', 'subo'], 'subes', 'Verben auf -ir enden bei „du“ auf -es. Zum Beispiel: ¿Dónde vives? (Wo wohnst du?)');

  // ------------------------------------------------------------------ PRESENTE (irregular)
  G(30, 'presente_irregular', 1, 'Yo ___ al taller de Ġużè en bici.', 'Ich fahre mit dem Fahrrad zu Ġużès Werkstatt.',
    ['va', 'voy', 'vas'], 'voy', '„Ir“ (gehen, fahren) ist unregelmäßig: voy, vas, va. Zum Beispiel: Voy a casa (Ich gehe nach Hause).');
  G(31, 'presente_irregular', 1, 'Yo no ___ dónde está la llave inglesa.', 'Ich weiß nicht, wo der Schraubenschlüssel ist.',
    ['sé', 'sabe', 'sabo'], 'sé', '„Saber“ (wissen) heißt bei „ich“ ganz kurz „sé“, mit Akzent. Zum Beispiel: No lo sé (Ich weiß es nicht).');
  G(32, 'presente_irregular', 1, 'Yo ___ un cortado, por favor.', 'Ich möchte einen Cortado, bitte.',
    ['quiero', 'quero', 'quieres'], 'quiero', 'Bei „querer“ wird aus dem e ein ie: quiero, quieres, quiere. Zum Beispiel: Quiero dormir (Ich will schlafen).');
  G(33, 'presente_irregular', 1, '¿Tú ___ arreglar el freno derecho?', 'Kannst du die rechte Bremse reparieren?',
    ['pode', 'puedes', 'puedo'], 'puedes', 'Bei „poder“ wird aus dem o ein ue: puedo, puedes, puede. Zum Beispiel: ¿Puedes ayudarme? (Kannst du mir helfen?)');
  G(34, 'presente_irregular', 1, 'Por la noche yo ___ la bici en el garaje de Nonna.', 'Nachts stelle ich das Fahrrad in Nonnas Garage.',
    ['pono', 'pone', 'pongo'], 'pongo', '„Poner“ (stellen, legen) hat bei „ich“ ein g: pongo. Genauso ist es bei salir: Salgo a las ocho (Ich gehe um acht los).');
  G(35, 'presente_irregular', 1, 'El motor ___ un ruido muy raro.', 'Der Motor macht ein sehr seltsames Geräusch.',
    ['hago', 'hace', 'hacen'], 'hace', '„Der Motor“ ist „er“, und „hacer“ heißt dann „hace“. Zum Beispiel: Hoy hace calor (Heute ist es heiß).');
  G(36, 'presente_irregular', 1, 'Yo ___ de Alemania, ¿y tú?', 'Ich komme aus Deutschland, und du?',
    ['vengo', 'veno', 'viene'], 'vengo', '„Venir“ (kommen) hat bei „ich“ ein g: vengo. Zum Beispiel: Vengo del trabajo (Ich komme von der Arbeit).');
  G(37, 'presente_irregular', 1, '¿A qué hora ___ el ferry para Gozo?', 'Um wie viel Uhr fährt die Fähre nach Gozo ab?',
    ['salgo', 'sale', 'sales'], 'sale', '„Salir“ (abfahren) heißt bei „er, sie, es“ sale. Zum Beispiel: El tren sale a las diez (Der Zug fährt um zehn ab).');
  G(38, 'presente_irregular', 1, 'Yo ___ dos hermanos y una bici oxidada.', 'Ich habe zwei Geschwister und ein rostiges Fahrrad.',
    ['teno', 'tiene', 'tengo'], 'tengo', '„Tener“ (haben) hat bei „ich“ ein g: tengo. Zum Beispiel: Tengo hambre (Ich habe Hunger).');
  G(39, 'presente_irregular', 2, 'Yo te ___ la verdad: el freno derecho está roto.', 'Ich sage dir die Wahrheit: Die rechte Bremse ist kaputt.',
    ['digo', 'dico', 'dice'], 'digo', '„Decir“ (sagen) heißt bei „ich“ digo. Zum Beispiel: Digo que sí (Ich sage ja).');
  G(40, 'presente_irregular', 2, 'Los corsarios ___ la carretera de Żebbuġ cada noche.', 'Die Korsaren sperren jede Nacht die Straße nach Żebbuġ.',
    ['cierran', 'cerran', 'cierra'], 'cierran', 'Bei „cerrar“ wird aus dem e ein ie: cierro, cierra, cierran. Zum Beispiel: Las tiendas cierran a las ocho (Die Geschäfte schließen um acht).');

  // ------------------------------------------------------------------ PRETÉRITO INDEFINIDO
  G(41, 'indefinido', 2, 'Ayer ___ la cadena de la bici.', 'Gestern habe ich die Fahrradkette gewechselt.',
    ['cambio', 'cambié', 'cambiaré'], 'cambié', '„Ayer“ (gestern) zeigt, dass es vorbei ist. Verben auf -ar enden dann bei „ich“ auf -é: Ayer trabajé mucho (Gestern habe ich viel gearbeitet).');
  G(42, 'indefinido', 2, 'El año pasado Ġużè ___ un motor eléctrico para mi bici.', 'Letztes Jahr hat Ġużè einen Elektromotor für mein Fahrrad gebaut.',
    ['construye', 'construyó', 'construirá'], 'construyó', '„El año pasado“ (letztes Jahr) zeigt, dass es vorbei ist. „Construir“ heißt dann bei „er“ construyó. Genauso geht leer: Ana leyó el libro (Ana hat das Buch gelesen).');
  G(43, 'indefinido', 2, 'El sábado pasado ___ a Gozo con el ferry.', 'Letzten Samstag sind wir mit der Fähre nach Gozo gefahren.',
    ['vamos', 'fuimos', 'iremos'], 'fuimos', '„Ir“ heißt in der Vergangenheit fui, fuiste, fue, fuimos, fueron. Zum Beispiel: Ayer fui al cine (Gestern bin ich ins Kino gegangen).');
  G(44, 'indefinido', 2, '¿Qué ___ tú el domingo? – Nada, dormí todo el día.', 'Was hast du am Sonntag gemacht? – Nichts, ich habe den ganzen Tag geschlafen.',
    ['haciste', 'hiciste', 'hizo'], 'hiciste', '„Hacer“ heißt in der Vergangenheit hice, hiciste, hizo. Zum Beispiel: Ayer hice la cena (Gestern habe ich das Abendessen gemacht).');
  G(45, 'indefinido', 2, 'Nonna ___ el estofado y luego lo comimos todos juntos.', 'Nonna hat den Eintopf gekocht und dann haben wir ihn alle zusammen gegessen.',
    ['preparó', 'prepara', 'prepare'], 'preparó', 'Hier wird erzählt, was nacheinander passiert ist. Verben auf -ar enden dann bei „er“ und „sie“ auf -ó: Ana cocinó y yo lavé los platos (Ana hat gekocht, und ich habe abgewaschen).');
  G(46, 'indefinido', 2, 'Ayer los corsarios me ___ la batería.', 'Gestern haben mir die Korsaren die Batterie gestohlen.',
    ['roban', 'robaron', 'robarán'], 'robaron', '„Ayer“ zeigt, dass es vorbei ist. Verben auf -ar enden dann bei „sie“ in der Mehrzahl auf -aron: Mis amigos llegaron tarde (Meine Freunde sind spät gekommen).');
  G(47, 'indefinido', 2, 'En 2019 ___ por primera vez a Malta.', '2019 bin ich zum ersten Mal nach Malta gereist.',
    ['viajé', 'viajo', 'viajaré'], 'viajé', 'Die Jahreszahl zeigt, dass es vorbei ist. Verben auf -ar enden dann bei „ich“ auf -é: En 2020 compré una casa (2020 habe ich ein Haus gekauft).');
  G(48, 'indefinido', 2, 'Ayer el ferry ___ con una hora de retraso.', 'Gestern kam die Fähre mit einer Stunde Verspätung an.',
    ['llega', 'llegó', 'llego'], 'llegó', 'Bei „er“ und „sie“ endet die Vergangenheit auf -ó mit Akzent. Ohne Akzent heißt „llego“ „ich komme an“. Zum Beispiel: El tren llegó tarde (Der Zug ist spät angekommen).');
  G(49, 'indefinido', 3, 'Anoche Ġużè ___ que no tenía piezas de repuesto.', 'Gestern Abend sagte Ġużè, dass er keine Ersatzteile hatte.',
    ['dijo', 'dirá', 'dice'], 'dijo', '„Decir“ heißt in der Vergangenheit dije, dijiste, dijo. Zum Beispiel: Ana me dijo la verdad (Ana hat mir die Wahrheit gesagt).');

  // ------------------------------------------------------------------ IMPERFECTO (vs. indefinido)
  G(50, 'imperfecto', 2, 'De niño, siempre ___ a la playa con mi abuela.', 'Als Kind ging ich immer mit meiner Oma an den Strand.',
    ['iba', 'voy', 'iré'], 'iba', 'Was früher immer so war, steht im Imperfecto. Zum Beispiel: De niño iba al parque todos los días (Als Kind ging ich jeden Tag in den Park).');
  G(51, 'imperfecto', 2, 'Mientras ___ por Mdina, empezó la tormenta.', 'Während ich durch Mdina radelte, begann der Sturm.',
    ['pedaleé', 'pedaleaba', 'pedaleo'], 'pedaleaba', 'Nach „mientras“ (während) steht das, was gerade lief, im Imperfecto. Was dazukam, steht im Indefinido: Mientras comía, llamó Ana (Während ich aß, rief Ana an).');
  G(52, 'imperfecto', 2, 'La bici ___ vieja, pero funcionaba bien.', 'Das Fahrrad war alt, aber es funktionierte gut.',
    ['es', 'será', 'era'], 'era', 'Wie etwas früher war, beschreibst du im Imperfecto. Zum Beispiel: La casa era pequeña (Das Haus war klein).');
  G(53, 'imperfecto', 2, 'Cuando ___ diez años, no sabía nadar.', 'Als ich zehn Jahre alt war, konnte ich nicht schwimmen.',
    ['tenía', 'tengo', 'tendré'], 'tenía', 'Wie alt jemand früher war, sagst du mit „tenía“. Zum Beispiel: Tenía cinco años (Ich war fünf Jahre alt).');
  G(54, 'imperfecto', 2, 'De joven, Ġużè ___ todos los días en un taller de Valletta.', 'Als junger Mann arbeitete Ġużè jeden Tag in einer Werkstatt in Valletta.',
    ['trabaja', 'trabajaba', 'trabajará'], 'trabajaba', '„Todos los días“ (jeden Tag) zeigt, dass es eine Gewohnheit war. Verben auf -ar enden dann auf -aba: Mi abuelo trabajaba mucho (Mein Opa arbeitete viel).');
  G(55, 'imperfecto', 2, '___ las ocho cuando llegaron los corsarios.', 'Es war acht Uhr, als die Korsaren kamen.',
    ['Son', 'Eran', 'Serán'], 'Eran', 'Die Uhrzeit in der Vergangenheit steht im Imperfecto: eran las ocho. Bei ein Uhr sagst du: Era la una.');
  G(56, 'imperfecto', 2, 'Hacía sol y el mar ___ tranquilo.', 'Die Sonne schien und das Meer war ruhig.',
    ['está', 'estaba', 'estará'], 'estaba', 'Wenn du beschreibst, wie es war, nimmst du das Imperfecto. Zum Beispiel: El cielo estaba azul (Der Himmel war blau).');
  G(57, 'imperfecto', 2, 'Cuando era pequeño, mi abuela me ___ cuentos de piratas.', 'Als ich klein war, erzählte mir meine Oma Piratengeschichten.',
    ['contaba', 'conté', 'cuenta'], 'contaba', 'Die Oma hat das immer wieder gemacht, deshalb steht das Imperfecto. Zum Beispiel: Mi padre me leía libros (Mein Vater las mir Bücher vor).');
  G(58, 'imperfecto', 3, 'Mientras yo ___ un cortado, Ġużè me llamó por teléfono.', 'Während ich einen Cortado trank, rief Ġużè mich an.',
    ['tomé', 'tomaba', 'tomo'], 'tomaba', 'Das Kaffeetrinken lief gerade, deshalb steht es im Imperfecto. Der Anruf kam plötzlich, deshalb steht dort das Indefinido: Mientras dormía, sonó el teléfono (Während ich schlief, klingelte das Telefon).');

  // ------------------------------------------------------------------ PRETÉRITO PERFECTO (he hecho)
  G(59, 'perfecto', 2, 'Hoy he ___ treinta kilómetros en bici.', 'Heute bin ich dreißig Kilometer Rad gefahren.',
    ['hecho', 'hacido', 'hacho'], 'hecho', 'Das Partizip von „hacer“ ist unregelmäßig: hecho. Zum Beispiel: Hoy he hecho la compra (Heute habe ich eingekauft).');
  G(60, 'perfecto', 2, '¿Tú ___ visto la nueva palanca del freno?', 'Hast du den neuen Bremshebel gesehen?',
    ['ha', 'has', 'he'], 'has', 'Sprichst du mit einem Freund, sagst du „has“. Zum Beispiel: ¿Has comido ya? (Hast du schon gegessen?)');
  G(61, 'perfecto', 2, 'Nonna todavía no ___ terminado el estofado.', 'Nonna hat den Eintopf noch nicht fertig gekocht.',
    ['ha', 'has', 'he'], 'ha', '„Nonna“ ist „sie“, deshalb steht „ha“. Zum Beispiel: Ana ha llegado (Ana ist angekommen).');
  G(62, 'perfecto', 2, 'Los corsarios han ___ la batería.', 'Die Korsaren haben die Batterie kaputt gemacht.',
    ['rompido', 'roto', 'rompida'], 'roto', 'Das Partizip von „romper“ ist unregelmäßig: roto. Zum Beispiel: He roto un vaso (Ich habe ein Glas kaputt gemacht).');
  G(63, 'perfecto', 2, 'Nunca he ___ un cortado tan bueno como en Nativos Coffee.', 'Ich habe noch nie einen so guten Cortado getrunken wie im Nativos Coffee.',
    ['tomando', 'tomada', 'tomado'], 'tomado', 'Verben auf -ar haben das Partizip auf -ado. Es ändert sich nach „he“ nie: He comprado una mesa (Ich habe einen Tisch gekauft).');
  G(64, 'perfecto', 2, 'Nosotros ___ llegado tarde al ferry.', 'Wir sind zu spät zur Fähre gekommen.',
    ['hemos', 'habemos', 'han'], 'hemos', 'Im Spanischen steht das Perfekt immer mit „haber“, auch bei „kommen“ und „gehen“. Zum Beispiel: Hemos ido al cine (Wir sind ins Kino gegangen).');
  G(65, 'perfecto', 2, '¿Alguna vez has ___ en Gozo?', 'Warst du schon einmal auf Gozo?',
    ['sido', 'estado', 'estar'], 'estado', 'Ob jemand schon einmal irgendwo war, fragst du mit „estar“: ¿Has estado en Madrid? (Warst du schon mal in Madrid?)');
  G(66, 'perfecto', 2, 'Ġużè me ha ___ un motor más fuerte.', 'Ġużè hat mir einen stärkeren Motor eingebaut.',
    ['ponido', 'puesto', 'ponedo'], 'puesto', 'Das Partizip von „poner“ ist unregelmäßig: puesto. Zum Beispiel: He puesto la mesa (Ich habe den Tisch gedeckt).');
  G(67, 'perfecto', 1, 'Esta semana yo ___ escrito tres mensajes a Nonna.', 'Diese Woche habe ich Nonna drei Nachrichten geschrieben.',
    ['ha', 'he', 'hemos'], 'he', 'Wenn du von dir sprichst, sagst du „he“. Zum Beispiel: He dormido bien (Ich habe gut geschlafen).');
  G(68, 'perfecto', 3, 'Ya he ___ el presupuesto de Ġużè: ¡es carísimo!', 'Ich habe Ġużès Kostenvoranschlag schon gelesen: Er ist sehr teuer!',
    ['leyido', 'leído', 'lido'], 'leído', 'Das Partizip von „leer“ hat einen Akzent: leído. Zum Beispiel: He leído el libro (Ich habe das Buch gelesen).');

  // ------------------------------------------------------------------ GUSTAR & CO.
  G(69, 'gustar', 1, 'A mí me ___ el café cortado.', 'Ich mag Cortado-Kaffee.',
    ['gusto', 'gusta', 'gustan'], 'gusta', '„Me gusta el café“ heißt wörtlich „mir gefällt der Kaffee“. Gefällt dir eine Sache, sagst du gusta, bei mehreren gustan: Me gustan los perros (Ich mag Hunde).');
  G(70, 'gustar', 1, 'A Nonna no le ___ los corsarios.', 'Nonna mag die Korsaren nicht.',
    ['gusta', 'gustas', 'gustan'], 'gustan', 'Es geht um mehrere Korsaren, deshalb steht „gustan“. Zum Beispiel: No me gustan las cebollas (Ich mag keine Zwiebeln).');
  G(71, 'gustar', 1, '¿A ti te ___ montar en bici bajo la lluvia?', 'Fährst du gern im Regen Fahrrad?',
    ['gusta', 'gustas', 'gustan'], 'gusta', 'Gefällt dir eine Tätigkeit, steht immer „gusta“ und dann der Infinitiv. Zum Beispiel: Me gusta nadar (Ich schwimme gern).');
  G(72, 'gustar', 2, 'A nosotros nos ___ los cortados de Nativos Coffee.', 'Wir lieben die Cortados von Nativos Coffee.',
    ['encanta', 'encantan', 'encantamos'], 'encantan', '„Encantar“ ist stärker als „gustar“ und funktioniert genauso. Bei mehreren Dingen sagst du: Me encantan los gatos (Ich liebe Katzen).');
  G(73, 'gustar', 2, 'A Ġużè ___ duele la espalda después de tanto trabajo.', 'Ġużè tut der Rücken weh nach so viel Arbeit.',
    ['lo', 'se', 'le'], 'le', '„Weh tun“ heißt „doler“ und funktioniert wie „gustar“. Wem tut es weh? Ihm: le. Zum Beispiel: Me duele la cabeza (Mir tut der Kopf weh).');
  G(74, 'gustar', 2, 'A mí ___ interesa la historia de los templos de Malta.', 'Mich interessiert die Geschichte der Tempel Maltas.',
    ['mi', 'me', 'yo'], 'me', '„Interesar“ funktioniert wie „gustar“, und bei „mich“ steht „me“ vor dem Verb. Zum Beispiel: Me interesa la música (Mich interessiert Musik).');
  G(75, 'gustar', 1, '¿Te ___ el estofado de jackfruit? – Sí, ¡está riquísimo!', 'Schmeckt dir der Eintopf mit Jackfrucht? – Ja, er ist sehr lecker!',
    ['gustas', 'gustan', 'gusta'], 'gusta', '„El estofado“ ist eine Sache, deshalb steht „gusta“. So fragst du auch: ¿Te gusta la sopa? (Schmeckt dir die Suppe?)');
  G(76, 'gustar', 2, 'Me ___ un cortado con leche de avena, por favor.', 'Ich hätte gern einen Cortado mit Hafermilch, bitte.',
    ['gustaría', 'gustara', 'gusto'], 'gustaría', 'Wenn du höflich sagst, was du gern hättest, nimmst du „me gustaría“. Zum Beispiel: Me gustaría pagar (Ich würde gern zahlen).');
  G(77, 'gustar', 2, 'A los corsarios les ___ mucho el ruido.', 'Die Korsaren mögen Lärm sehr.',
    ['gustan', 'gusta', 'gustamos'], 'gusta', '„El ruido“ ist eine Sache, deshalb steht „gusta“. Dass es mehrere Korsaren sind, siehst du nur an „les“: A mis padres les gusta el mar (Meine Eltern mögen das Meer).');

  // ------------------------------------------------------------------ PRONOMBRES OBJETO
  G(78, 'pronombres', 2, '¿La bici? ___ reparo mañana.', 'Das Fahrrad? Ich repariere es morgen.',
    ['Lo', 'Le', 'La'], 'La', '„La bici“ ist weiblich, deshalb ersetzt du sie durch „la“. Zum Beispiel bei la llave: La tengo (Ich habe ihn, den Schlüssel).');
  G(79, 'pronombres', 2, '¿El motor? Ġużè ___ instaló ayer.', 'Der Motor? Ġużè hat ihn gestern eingebaut.',
    ['la', 'lo', 'le'], 'lo', '„El motor“ ist männlich, deshalb ersetzt du ihn durch „lo“. Zum Beispiel bei el libro: Lo leo (Ich lese es).');
  G(80, 'pronombres', 2, 'Hoy ___ escribo un mensaje a Nonna.', 'Heute schreibe ich Nonna eine Nachricht.',
    ['la', 'lo', 'le'], 'le', 'Wem schreibst du? Nonna. Dafür steht „le“, auch wenn du „a Nonna“ noch dazusagst. Zum Beispiel: Le doy el libro a Ana (Ich gebe Ana das Buch).');
  G(81, 'pronombres', 2, '¿El cortado? Ahora mismo te ___ traigo.', 'Der Cortado? Ich bringe ihn dir sofort.',
    ['le', 'la', 'lo'], 'lo', '„El cortado“ ist männlich, deshalb steht „lo“. Zuerst kommt „te“, dann „lo“: Te lo doy (Ich gebe es dir).');
  G(82, 'pronombres', 3, '¿La llave? ___ la doy a Ġużè.', 'Den Schlüssel? Den gebe ich Ġużè.',
    ['Le', 'Lo', 'Se'], 'Se', 'Steht „le“ vor „la“ oder „lo“, wird es zu „se“. Zum Beispiel: Se lo digo a Ana (Ich sage es Ana).');
  G(83, 'pronombres', 2, '¿Las herramientas? Ġużè ___ guarda en el garaje.', 'Die Werkzeuge? Ġużè bewahrt sie in der Garage auf.',
    ['les', 'las', 'los'], 'las', '„Las herramientas“ sind weiblich und Mehrzahl, deshalb steht „las“. Zum Beispiel bei las gafas: Las busco (Ich suche sie).');
  G(84, 'pronombres', 2, '¿Los jackfruits? Nonna ___ corta en trozos pequeños.', 'Die Jackfruits? Nonna schneidet sie in kleine Stücke.',
    ['las', 'los', 'les'], 'los', '„Los jackfruits“ sind männlich und Mehrzahl, deshalb steht „los“. Zum Beispiel bei los libros: Los compro (Ich kaufe sie).');
  G(85, 'pronombres', 1, '¿Me ayudas con la cadena? – Sí, ___ ayudo.', 'Hilfst du mir mit der Kette? – Ja, ich helfe dir.',
    ['ti', 'te', 'tú'], 'te', '„Dir“ und „dich“ heißen „te“ und stehen vor dem Verb. Zum Beispiel: Te llamo mañana (Ich rufe dich morgen an).');
  G(86, 'pronombres', 3, '¿El estofado? Nonna ___ lo preparó a sus amigos.', 'Den Eintopf? Den hat Nonna für ihre Freunde gekocht.',
    ['les', 'le', 'se'], 'se', 'Steht „les“ vor „lo“, wird es zu „se“. Zum Beispiel: Se lo doy a mis padres (Ich gebe es meinen Eltern).');

  // ------------------------------------------------------------------ POR / PARA
  G(87, 'por_para', 1, 'Este regalo es ___ Nonna Carmela.', 'Dieses Geschenk ist für Nonna Carmela.',
    ['por', 'para', 'en'], 'para', 'Für wen etwas ist, sagst du mit „para“. Zum Beispiel: El café es para mí (Der Kaffee ist für mich).');
  G(88, 'por_para', 2, 'De camino a Rabat pasamos ___ Mdina.', 'Auf dem Weg nach Rabat kommen wir durch Mdina.',
    ['para', 'en', 'por'], 'por', 'Fährst du durch einen Ort, sagst du „por“. Zum Beispiel: Paseamos por el parque (Wir gehen durch den Park spazieren).');
  G(89, 'por_para', 1, 'Gracias ___ arreglar mi freno, Ġużè.', 'Danke, dass du meine Bremse repariert hast, Ġużè.',
    ['para', 'por', 'de'], 'por', 'Nach „gracias“ steht immer „por“. Zum Beispiel: Gracias por tu ayuda (Danke für deine Hilfe).');
  G(90, 'por_para', 1, 'Necesito dinero ___ comprar un motor nuevo.', 'Ich brauche Geld, um einen neuen Motor zu kaufen.',
    ['por', 'de', 'para'], 'para', '„Um … zu“ heißt „para“ mit dem Infinitiv. Zum Beispiel: Ahorro para viajar (Ich spare, um zu reisen).');
  G(91, 'por_para', 2, 'Pagué cinco euros ___ dos cortados.', 'Ich habe fünf Euro für zwei Cortados bezahlt.',
    ['por', 'para', 'en'], 'por', 'Wie viel du für etwas bezahlst, sagst du mit „por“. Zum Beispiel: Pagué diez euros por el libro (Ich habe zehn Euro für das Buch bezahlt).');
  G(92, 'por_para', 2, '___ mí, el mejor café de Malta es el de Nativos Coffee.', 'Für mich ist der beste Kaffee Maltas der von Nativos Coffee.',
    ['Por', 'De', 'Para'], 'Para', 'Deine Meinung sagst du mit „para mí“. Zum Beispiel: Para mí es muy caro (Für mich ist das sehr teuer).');
  G(93, 'por_para', 1, 'Anoche llamé a Nonna ___ teléfono.', 'Gestern Abend habe ich Nonna angerufen.',
    ['por', 'para', 'de'], 'por', '„Am Telefon“ heißt „por teléfono“. Zum Beispiel: Hablamos por teléfono (Wir telefonieren).');
  G(94, 'por_para', 2, 'Tengo que reparar la bici ___ el viernes.', 'Ich muss das Fahrrad bis Freitag reparieren.',
    ['por', 'para', 'en'], 'para', 'Bis wann etwas fertig sein muss, sagst du mit „para“. Zum Beispiel: Es para mañana (Das ist für morgen).');
  G(95, 'por_para', 2, 'Los corsarios entraron en el taller ___ la ventana.', 'Die Korsaren sind durch das Fenster in die Werkstatt eingestiegen.',
    ['para', 'de', 'por'], 'por', '„Durch“ heißt „por“. Zum Beispiel: Entra por la puerta (Komm durch die Tür rein).');

  // ------------------------------------------------------------------ IR A + INFINITIVO
  G(96, 'ir_a', 1, 'Mañana yo ___ a reparar el freno derecho.', 'Morgen werde ich die rechte Bremse reparieren.',
    ['va', 'voy', 'vas'], 'voy', 'Was du vorhast, sagst du mit „voy a“ und dem Infinitiv. Zum Beispiel: Voy a cocinar (Ich werde kochen).');
  G(97, 'ir_a', 1, 'Esta noche Nonna va ___ cocinar un estofado.', 'Heute Abend wird Nonna einen Eintopf kochen.',
    ['de', 'en', 'a'], 'a', 'Zwischen „va“ und dem Infinitiv steht immer „a“. Zum Beispiel: Va a llover (Es wird regnen).');
  G(98, 'ir_a', 1, '¿Qué ___ a hacer tú el sábado?', 'Was wirst du am Samstag machen?',
    ['vas', 'va', 'voy'], 'vas', 'Sprichst du mit einem Freund, sagst du „vas a“. Zum Beispiel: ¿Vas a venir? (Wirst du kommen?)');
  G(99, 'ir_a', 1, '¡Cuidado, la batería ___ a explotar!', 'Vorsicht, die Batterie explodiert gleich!',
    ['van', 'vamos', 'va'], 'va', 'Mit „va a“ sagst du auch, dass etwas gleich passiert. Zum Beispiel: El vaso se va a caer (Das Glas fällt gleich runter).');
  G(100, 'ir_a', 1, 'Nosotros vamos a ___ un cortado en Gżira.', 'Wir werden in Gżira einen Cortado trinken.',
    ['tomar', 'tomamos', 'tomado'], 'tomar', 'Nach „vamos a“ steht immer der Infinitiv. Zum Beispiel: Vamos a comer (Wir werden essen).');
  G(101, 'ir_a', 1, 'Los corsarios ___ a atacar el taller esta noche.', 'Die Korsaren werden heute Nacht die Werkstatt angreifen.',
    ['va', 'van', 'vamos'], 'van', 'Es sind mehrere Korsaren, deshalb steht „van a“. Zum Beispiel: Mis amigos van a venir (Meine Freunde werden kommen).');
  G(102, 'ir_a', 2, 'Mañana ustedes ___ a ver el templo de Ġgantija.', 'Morgen werden Sie den Tempel von Ġgantija sehen.',
    ['vamos', 'va', 'van'], 'van', 'Bei „ustedes“ steht das Verb wie bei „sie“ in der Mehrzahl. Zum Beispiel: ¿Ustedes van a comer aquí? (Werden Sie hier essen?)');

  // ------------------------------------------------------------------ COMPARATIVOS
  G(103, 'comparativos', 1, 'La moto es ___ rápida que la bici.', 'Das Motorrad ist schneller als das Fahrrad.',
    ['más', 'mucho', 'tan'], 'más', '„Schneller als“ heißt „más rápido que“. Zum Beispiel: Ana es más alta que yo (Ana ist größer als ich).');
  G(104, 'comparativos', 1, 'Gozo es más pequeña ___ Malta.', 'Gozo ist kleiner als Malta.',
    ['como', 'que', 'de'], 'que', '„Als“ heißt im Vergleich „que“. Zum Beispiel: El té es más barato que el café (Der Tee ist billiger als der Kaffee).');
  G(105, 'comparativos', 2, 'Este motor es ___ que el viejo.', 'Dieser Motor ist besser als der alte.',
    ['más mejor', 'mejor', 'bueno'], 'mejor', '„Besser“ heißt „mejor“, ohne „más“. Zum Beispiel: Este libro es mejor que el otro (Dieses Buch ist besser als das andere).');
  G(106, 'comparativos', 2, 'Mi bici es tan vieja ___ la de Ġużè.', 'Mein Fahrrad ist so alt wie das von Ġużè.',
    ['que', 'de', 'como'], 'como', '„So … wie“ heißt „tan … como“. Zum Beispiel: Soy tan alto como tú (Ich bin so groß wie du).');
  G(107, 'comparativos', 2, 'Nativos Coffee tiene el ___ café de Gżira.', 'Nativos Coffee hat den besten Kaffee in Gżira.',
    ['mejor', 'más bueno', 'bien'], 'mejor', '„Der beste“ heißt „el mejor“. Zum Beispiel: Eres mi mejor amigo (Du bist mein bester Freund).');
  G(108, 'comparativos', 2, 'El Gran Corsario es el corsario ___ peligroso de Malta.', 'Der Große Korsar ist der gefährlichste Korsar auf Malta.',
    ['muy', 'tan', 'más'], 'más', '„Der gefährlichste“ heißt „el más peligroso“. Steht das Nomen davor, kommt „más“ danach: la ciudad más bonita de España (die schönste Stadt Spaniens).');
  G(109, 'comparativos', 1, 'Tengo ___ dinero que tú.', 'Ich habe weniger Geld als du.',
    ['menos', 'menor', 'poco'], 'menos', '„Weniger als“ heißt „menos que“. Zum Beispiel: Hoy hay menos gente que ayer (Heute sind weniger Leute da als gestern).');
  G(110, 'comparativos', 2, 'Esta cuesta es ___ que la de Mdina.', 'Dieser Anstieg ist schlimmer als der in Mdina.',
    ['más peor', 'mal', 'peor'], 'peor', '„Schlimmer“ und „schlechter“ heißen „peor“, ohne „más“. Zum Beispiel: Hoy el tiempo es peor (Heute ist das Wetter schlechter).');

  // ------------------------------------------------------------------ POSESIVOS
  G(111, 'posesivos', 1, 'Esta es ___ bici, la compré en Sliema.', 'Das ist mein Fahrrad, ich habe es in Sliema gekauft.',
    ['mí', 'mi', 'mía'], 'mi', '„Mein“ heißt „mi“ ohne Akzent. Mit Akzent heißt es „mich“ oder „mir“: Es para mí (Das ist für mich).');
  G(112, 'posesivos', 1, 'Ġużè, ¿dónde está ___ taller nuevo?', 'Ġużè, wo ist deine neue Werkstatt?',
    ['tú', 'tuyo', 'tu'], 'tu', '„Dein“ heißt „tu“ ohne Akzent. Mit Akzent heißt „tú“ „du“: Tú eres mi amigo (Du bist mein Freund).');
  G(113, 'posesivos', 1, 'Nonna y ___ amigos comen juntos los domingos.', 'Nonna und ihre Freunde essen sonntags zusammen.',
    ['su', 'sus', 'suyos'], 'sus', '„Amigos“ ist Mehrzahl, deshalb steht „sus“. Zum Beispiel: Ana y sus hermanos (Ana und ihre Geschwister).');
  G(114, 'posesivos', 2, 'La llave inglesa no es mía, es ___.', 'Der Schraubenschlüssel gehört nicht mir, er gehört dir.',
    ['tuya', 'tu', 'tuyo'], 'tuya', 'Steht das Wort „dein“ allein, heißt es „tuyo“ oder „tuya“. „La llave“ ist weiblich, deshalb „tuya“. Zum Beispiel bei el libro: Es tuyo (Es gehört dir).');
  G(115, 'posesivos', 2, 'Nosotros llevamos ___ mochilas en la bici.', 'Wir tragen unsere Rucksäcke auf dem Fahrrad.',
    ['nuestros', 'nuestras', 'nuestra'], 'nuestras', '„Unser“ richtet sich nach dem Wort danach. „Las mochilas“ ist weiblich und Mehrzahl, deshalb „nuestras“. Zum Beispiel: nuestros amigos (unsere Freunde).');
  G(116, 'posesivos', 2, '¿Es ___ este casco, señor? – Sí, es mío.', 'Ist das Ihr Helm, mein Herr? – Ja, das ist meiner.',
    ['su', 'sus', 'suyo'], 'suyo', 'Steht „Ihr“ allein hinter „es“, heißt es „suyo“. „El casco“ ist männlich, deshalb endet es auf -o. Zum Beispiel bei la bolsa: ¿Es suya? (Ist das Ihre?)');
  G(117, 'posesivos', 1, 'Los corsarios esconden ___ mapa en una cueva.', 'Die Korsaren verstecken ihre Karte in einer Höhle.',
    ['sus', 'su', 'suyo'], 'su', '„El mapa“ ist nur eine Karte, deshalb steht „su“. Bei mehreren Dingen sagst du: Los niños buscan sus zapatos (Die Kinder suchen ihre Schuhe).');

  // ------------------------------------------------------------------ REFLEXIVOS
  G(118, 'reflexivos', 1, 'Yo ___ levanto a las seis para evitar el calor.', 'Ich stehe um sechs auf, um der Hitze zu entgehen.',
    ['se', 'me', 'te'], 'me', '„Aufstehen“ heißt „levantarse“. Wenn du von dir sprichst, steht „me“ davor: Me ducho (Ich dusche).');
  G(119, 'reflexivos', 1, '¿Cómo ___ llamas? – Me llamo Luca.', 'Wie heißt du? – Ich heiße Luca.',
    ['te', 'se', 'me'], 'te', '„Heißen“ heißt „llamarse“, und bei „du“ steht „te“ davor. Die Antwort ist: Me llamo Ana (Ich heiße Ana).');
  G(120, 'reflexivos', 1, 'Ġużè ___ lava las manos después del trabajo.', 'Ġużè wäscht sich nach der Arbeit die Hände.',
    ['le', 'se', 'me'], 'se', 'Bei „er“ und „sie“ steht „se“. Bei Händen oder Zähnen nimmst du den normalen Artikel: Ana se lava los dientes (Ana putzt sich die Zähne).');
  G(121, 'reflexivos', 2, 'Nosotros ___ divertimos mucho en la fiesta de Mosta.', 'Wir amüsieren uns sehr auf dem Fest in Mosta.',
    ['se', 'nos', 'os'], 'nos', 'Bei „wir“ steht „nos“. Zum Beispiel: Nos vemos mañana (Wir sehen uns morgen).');
  G(122, 'reflexivos', 2, 'Los corsarios ___ esconden detrás del muro.', 'Die Korsaren verstecken sich hinter der Mauer.',
    ['les', 'los', 'se'], 'se', 'Bei „sie“ in der Mehrzahl steht auch „se“. Zum Beispiel: Mis padres se levantan temprano (Meine Eltern stehen früh auf).');
  G(123, 'reflexivos', 2, 'Tienes que ___ antes de la curva.', 'Du musst vor der Kurve anhalten.',
    ['detenerte', 'detenerse', 'te detener'], 'detenerte', 'Nach „tienes que“ steht der Infinitiv, und „te“ hängt hinten dran. Zum Beispiel: Tienes que levantarte (Du musst aufstehen).');
  G(124, 'reflexivos', 2, 'Ayer me ___ en las calles de Valletta.', 'Gestern habe ich mich in den Straßen von Valletta verlaufen.',
    ['perdió', 'perdí', 'perdiste'], 'perdí', '„Me“ zeigt, dass du von dir sprichst, deshalb endet das Verb auf -í. Zum Beispiel: Ayer me dormí tarde (Gestern bin ich spät eingeschlafen).');
  G(125, 'reflexivos', 1, '¡No ___ preocupes, Nonna! Llego pronto.', 'Mach dir keine Sorgen, Nonna! Ich komme bald.',
    ['se', 'me', 'te'], 'te', '„Mach dir keine Sorgen“ heißt „no te preocupes“, und „te“ steht vor dem Verb. Zum Beispiel: No te enfades (Sei nicht böse).');

  // ------------------------------------------------------------------ IMPERATIVO
  G(126, 'imperativo', 2, 'Marco, ¡___ antes de la curva!', 'Marco, brems vor der Kurve!',
    ['frenas', 'frena', 'frene'], 'frena', 'Wenn du einen Freund aufforderst, enden Verben auf -ar mit -a. Zum Beispiel: ¡Espera! (Warte!)');
  G(127, 'imperativo', 3, '¡No ___ tan rápido, que el freno derecho no funciona!', 'Fahr nicht so schnell, die rechte Bremse funktioniert nicht!',
    ['corre', 'corras', 'corres'], 'corras', 'Verbietest du einem Freund etwas, enden Verben auf -er mit -as. Zum Beispiel: No comas eso (Iss das nicht).');
  G(128, 'imperativo', 2, 'Señor, ___ aquí, por favor.', 'Unterschreiben Sie bitte hier, mein Herr.',
    ['firma', 'firmes', 'firme'], 'firme', 'Wenn du jemanden siezt, enden Verben auf -ar mit -e. Zum Beispiel: Pase, por favor (Kommen Sie bitte herein).');
  G(129, 'imperativo', 1, '¡___ la bici aquí y ven conmigo!', 'Lass das Fahrrad hier und komm mit mir!',
    ['Deja', 'Deje', 'Dejas'], 'Deja', 'Wenn du einen Freund aufforderst, enden Verben auf -ar mit -a. Zum Beispiel: ¡Mira! (Schau!)');
  G(130, 'imperativo', 2, 'Carlos, ___ el casco, por favor.', 'Carlos, setz bitte den Helm auf.',
    ['pónete', 'ponte', 'pone'], 'ponte', '„Poner“ wird zu „pon“, und „te“ hängt hinten dran: ponte. Zum Beispiel: Ponte la chaqueta (Zieh die Jacke an).');
  G(131, 'imperativo', 2, '¡___ la verdad! ¿Dónde está mi batería?', 'Sag die Wahrheit! Wo ist meine Batterie?',
    ['Dice', 'Dices', 'Di'], 'Di', '„Decir“ ist hier ganz kurz: di. Mit „mir“ zusammen heißt es: Dime (Sag mir).');
  G(132, 'imperativo', 1, '¡___ aquí, Ġużè! Necesito ayuda.', 'Komm her, Ġużè! Ich brauche Hilfe.',
    ['Ven', 'Viene', 'Vienes'], 'Ven', '„Venir“ ist hier ganz kurz: ven. Zum Beispiel: Ven conmigo (Komm mit mir).');
  G(133, 'imperativo', 3, '¡No me ___ la batería, por favor!', 'Klau mir bitte nicht die Batterie!',
    ['roba', 'robes', 'robas'], 'robes', 'Verbietest du einem Freund etwas, enden Verben auf -ar mit -es. Zum Beispiel: No hables tan alto (Sprich nicht so laut).');

  // ------------------------------------------------------------------ HAY / ESTAR
  G(134, 'hay_estar', 1, 'En el taller de Ġużè ___ muchas herramientas.', 'In Ġużès Werkstatt gibt es viele Werkzeuge.',
    ['están', 'hay', 'son'], 'hay', '„Es gibt“ heißt „hay“ und ändert sich nie. Zum Beispiel: Hay dos camas (Es gibt zwei Betten).');
  G(135, 'hay_estar', 1, 'Las herramientas ___ en la caja roja.', 'Die Werkzeuge sind in der roten Kiste.',
    ['están', 'hay', 'son'], 'están', 'Du sprichst von bestimmten Werkzeugen und sagst, wo sie sind, deshalb steht „están“. Zum Beispiel: Las llaves están en la mesa (Die Schlüssel liegen auf dem Tisch).');
  G(136, 'hay_estar', 1, '¿___ una gasolinera cerca de aquí?', 'Gibt es hier in der Nähe eine Tankstelle?',
    ['Está', 'Es', 'Hay'], 'Hay', 'Du weißt noch nicht, ob es eine gibt, deshalb fragst du mit „hay“. Zum Beispiel: ¿Hay un banco por aquí? (Gibt es hier eine Bank?)');
  G(137, 'hay_estar', 1, '¿Dónde ___ el ferry para Gozo?', 'Wo ist die Fähre nach Gozo?',
    ['está', 'hay', 'es'], 'está', 'Du meinst eine bestimmte Fähre und fragst, wo sie ist, deshalb steht „está“. Zum Beispiel: ¿Dónde está mi bolso? (Wo ist meine Tasche?)');
  G(138, 'hay_estar', 1, 'Cuidado: en la carretera de Żebbuġ ___ corsarios.', 'Vorsicht: Auf der Straße nach Żebbuġ sind Korsaren.',
    ['están', 'hay', 'son'], 'hay', 'Steht kein Artikel vor dem Wort, sagst du „hay“. Zum Beispiel: Hay niños en el parque (Im Park sind Kinder).');
  G(139, 'hay_estar', 1, 'Nativos Coffee ___ en Gżira, cerca del mar.', 'Nativos Coffee ist in Gżira, in der Nähe des Meeres.',
    ['hay', 'es', 'está'], 'está', 'Wo ein bestimmtes Café ist, sagst du mit „está“. Zum Beispiel: Mi casa está en el centro (Mein Haus ist im Zentrum).');
  G(140, 'hay_estar', 1, 'Hoy no ___ jackfruit en el mercado.', 'Heute gibt es keine Jackfruit auf dem Markt.',
    ['hay', 'está', 'es'], 'hay', 'Dass es etwas nicht gibt, sagst du mit „no hay“. Zum Beispiel: No hay leche (Es ist keine Milch da).');

  // ------------------------------------------------------------------ PREPOSICIONES a / en / de
  G(141, 'preposiciones', 1, 'Mañana vamos ___ Mdina.', 'Morgen fahren wir nach Mdina.',
    ['en', 'a', 'de'], 'a', 'Wohin du fährst, sagst du mit „a“. Zum Beispiel: Voy a Madrid (Ich fahre nach Madrid).');
  G(142, 'preposiciones', 1, 'Nonna vive ___ Sliema.', 'Nonna wohnt in Sliema.',
    ['a', 'de', 'en'], 'en', 'Wo jemand ist oder wohnt, sagst du mit „en“. Zum Beispiel: Vivo en Berlín (Ich wohne in Berlin).');
  G(143, 'preposiciones', 1, 'Ġużè es ___ Żebbuġ.', 'Ġużè ist aus Żebbuġ.',
    ['de', 'en', 'a'], 'de', 'Woher jemand kommt, sagst du mit „de“. Zum Beispiel: Soy de Hamburgo (Ich bin aus Hamburg).');
  G(144, 'preposiciones', 2, 'En el mercado veo ___ Nonna.', 'Auf dem Markt sehe ich Nonna.',
    ['en', 'de', 'a'], 'a', 'Siehst oder suchst du eine Person, steht „a“ davor. Zum Beispiel: Busco a mi hermano (Ich suche meinen Bruder).');
  G(145, 'preposiciones', 1, 'Esta tarde voy ___ Valletta en autobús.', 'Heute Nachmittag fahre ich mit dem Bus nach Valletta.',
    ['de', 'a', 'en'], 'a', 'Wohin du fährst, sagst du mit „a“, und womit, sagst du mit „en“. Zum Beispiel: Voy a casa en tren (Ich fahre mit dem Zug nach Hause).');
  G(146, 'preposiciones', 1, 'La batería está ___ el portaequipajes.', 'Die Batterie ist auf dem Gepäckträger.',
    ['a', 'de', 'en'], 'en', '„En“ kann „in“ und „auf“ heißen. Zum Beispiel: El libro está en la mesa (Das Buch liegt auf dem Tisch).');
  G(147, 'preposiciones', 1, 'Es una bici ___ montaña con un motor eléctrico.', 'Es ist ein Mountainbike mit Elektromotor.',
    ['de', 'a', 'en'], 'de', 'Was für eine Sorte es ist, sagst du mit „de“. Zum Beispiel: un zumo de naranja (ein Orangensaft).');
  G(148, 'preposiciones', 1, 'Voy al taller ___ bici.', 'Ich fahre mit dem Fahrrad zur Werkstatt.',
    ['a', 'en', 'de'], 'en', 'Womit du fährst, sagst du mit „en“. Zum Beispiel: Voy en metro (Ich fahre mit der U-Bahn). Nur „zu Fuß“ heißt a pie.');

  // ------------------------------------------------------------------ SUBJUNTIVO (B1)
  G(149, 'subjuntivo', 3, 'Espero que Ġużè ___ el freno hoy.', 'Ich hoffe, dass Ġużè heute die Bremse repariert.',
    ['repara', 'reparar', 'repare'], 'repare', 'Nach „espero que“ (ich hoffe, dass) steht der Subjuntivo. Verben auf -ar enden dann auf -e: Espero que Ana llame (Ich hoffe, dass Ana anruft).');
  G(150, 'subjuntivo', 3, 'Quiero que tú ___ el casco.', 'Ich will, dass du den Helm trägst.',
    ['lleves', 'llevas', 'llevar'], 'lleves', 'Willst du, dass jemand anders etwas tut, steht nach „quiero que“ der Subjuntivo. Verben auf -ar enden bei „du“ dann auf -es: Quiero que hables con él (Ich will, dass du mit ihm sprichst).');
  G(151, 'subjuntivo', 3, 'Nonna quiere que nosotros ___ el estofado caliente.', 'Nonna will, dass wir den Eintopf warm essen.',
    ['comemos', 'comer', 'comamos'], 'comamos', 'Nach „quiere que“ steht der Subjuntivo. Verben auf -er enden bei „wir“ dann auf -amos: Quiere que leamos (Er will, dass wir lesen).');
  G(152, 'subjuntivo', 3, 'Ojalá ___ buen tiempo mañana.', 'Hoffentlich ist morgen schönes Wetter.',
    ['haga', 'hace', 'hacer'], 'haga', 'Nach „ojalá“ (hoffentlich) steht immer der Subjuntivo. Zum Beispiel: Ojalá venga Ana (Hoffentlich kommt Ana).');
  G(153, 'subjuntivo', 3, 'Es importante que la batería ___ cargada.', 'Es ist wichtig, dass die Batterie geladen ist.',
    ['está', 'esté', 'estar'], 'esté', 'Nach „es importante que“ steht der Subjuntivo. Zum Beispiel: Es importante que comas (Es ist wichtig, dass du isst).');
  G(154, 'subjuntivo', 3, 'Espero que ___ sitio en la cafetería.', 'Ich hoffe, dass im Café noch Platz ist.',
    ['hay', 'haya', 'habrá'], 'haya', 'Nach „espero que“ steht der Subjuntivo, und aus „hay“ wird dann „haya“. Zum Beispiel: Espero que haya pan (Ich hoffe, dass Brot da ist).');
  G(155, 'subjuntivo', 3, 'No creo que los corsarios ___ esta noche.', 'Ich glaube nicht, dass die Korsaren heute Nacht kommen.',
    ['vienen', 'venir', 'vengan'], 'vengan', 'Nach „no creo que“ (ich glaube nicht, dass) steht der Subjuntivo. Zum Beispiel: No creo que sea caro (Ich glaube nicht, dass es teuer ist).');
  G(156, 'subjuntivo', 3, 'Cuando ___ a Gozo, llámame.', 'Wenn du auf Gozo ankommst, ruf mich an.',
    ['llegas', 'llegues', 'llegarás'], 'llegues', 'Passiert etwas erst später, steht nach „cuando“ der Subjuntivo. Zum Beispiel: Cuando tengas tiempo, ven (Wenn du Zeit hast, komm vorbei).');
  G(157, 'subjuntivo', 3, 'Quiero ___ un motor nuevo este verano.', 'Ich will diesen Sommer einen neuen Motor kaufen.',
    ['compre', 'comprar', 'compro'], 'comprar', 'Willst du selbst etwas tun, steht nach „quiero“ einfach der Infinitiv. Zum Beispiel: Quiero dormir (Ich will schlafen). „Que“ brauchst du nur, wenn es um jemand anderen geht.');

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
      de: '„Sein“ heißt im Spanischen ser oder estar. Mit ser sagst du, wer oder was jemand ist und woher er kommt: Soy de Berlín (Ich bin aus Berlin). Mit estar sagst du, wo etwas ist und wie es gerade ist: Estoy cansado (Ich bin müde).',
      tip: 'Die Uhrzeit sagst du mit ser: Son las tres (Es ist drei Uhr). Nach einem Ort fragst du mit estar: ¿Dónde está el baño? (Wo ist die Toilette?)' },
    articulos: { title: { es: 'Artículos y género', de: 'Artikel und Geschlecht' },
      de: 'Den Artikel brauchst du fast immer, wenn du eine Sache nennst. Wörter auf -o sind meistens männlich: el libro (das Buch). Wörter auf -a sind meistens weiblich: la casa (das Haus). „Ein“ heißt un oder una: Quiero un café (Ich möchte einen Kaffee).',
      tip: 'Einige Wörter sind anders, als man denkt: el día (der Tag), el mapa (die Karte), el problema, la mano (die Hand), la moto. Lern sie am besten gleich mit Artikel.' },
    presente: { title: { es: 'El presente', de: 'Das Präsens' },
      de: 'Das Präsens brauchst du, wenn du sagst, was du gerade oder normalerweise machst. Du lässt -ar, -er oder -ir weg und hängst die Endung an: Aus hablar wird hablo (ich spreche). Das Wort „ich“ lässt du meistens weg: Trabajo en casa (Ich arbeite zu Hause).',
      tip: 'Sprichst du mehrere Leute an, sagst du „ustedes“ und nimmst die Form auf -n: ¿Ustedes hablan español? (Sprechen Sie Spanisch?)' },
    presente_irregular: { title: { es: 'Verbos irregulares', de: 'Unregelmäßige Verben' },
      de: 'Diese Verben brauchst du jeden Tag, aber sie haben besondere Formen. Bei „ich“ steht oft ein g: tengo (ich habe), vengo (ich komme), hago (ich mache). Bei anderen ändert sich der Vokal: quiero (ich will), puedo (ich kann). Zum Beispiel: Tengo hambre (Ich habe Hunger).',
      tip: '„Ich gehe“ heißt voy und „ich weiß“ heißt sé: Voy a casa (Ich gehe nach Hause). No lo sé (Ich weiß es nicht).' },
    indefinido: { title: { es: 'Pretérito indefinido', de: 'Das Indefinido (einfache Vergangenheit)' },
      de: 'Das Indefinido brauchst du, wenn etwas an einem bestimmten Tag passiert ist, zum Beispiel gestern. Bei Verben auf -ar endet es bei „ich“ auf -é und bei „er“ auf -ó: Ayer compré pan (Gestern habe ich Brot gekauft). Bei den anderen Verben heißt es comí (ich aß) und comió (er aß).',
      tip: 'Einige wichtige Verben sind besonders: fui (ich ging), hice (ich machte), dije (ich sagte). Zum Beispiel: Ayer fui al cine (Gestern bin ich ins Kino gegangen).' },
    imperfecto: { title: { es: 'Imperfecto o indefinido', de: 'Imperfecto oder Indefinido?' },
      de: 'Das Imperfecto brauchst du, wenn du erzählst, wie es früher war oder was du immer gemacht hast. Verben auf -ar bekommen -aba, die anderen -ía: De niño jugaba en el parque (Als Kind spielte ich im Park). Besonders sind nur era (ich war), iba (ich ging) und veía (ich sah).',
      tip: 'Nach „mientras“ (während) steht, was gerade lief. Was dann passierte, steht im Indefinido: Mientras comía, llamó Ana (Während ich aß, rief Ana an).' },
    perfecto: { title: { es: 'Pretérito perfecto', de: 'Das Perfekt (he hecho)' },
      de: 'Diese Form brauchst du, wenn du erzählst, was du heute, diese Woche oder schon einmal gemacht hast. Du nimmst he, has, ha, hemos, han und das Partizip: He comido (Ich habe gegessen). Auch bei „gehen“ und „kommen“ bleibt es bei he: He ido al cine (Ich bin ins Kino gegangen).',
      tip: 'Diese Partizipien sind besonders: hecho (gemacht), visto (gesehen), puesto (gestellt), roto (kaputt gemacht), escrito (geschrieben).' },
    gustar: { title: { es: 'Gustar y compañía', de: 'gustar & Co.' },
      de: 'Mit „me gusta“ sagst du, was du magst. Wörtlich heißt es „mir gefällt“: Me gusta el mar (Ich mag das Meer). Bei mehreren Dingen sagst du gustan: Me gustan los perros (Ich mag Hunde). Bei anderen Personen wechselst du das kleine Wort davor: te gusta (dir), le gusta (ihm, ihr).',
      tip: 'Wenn du höflich um etwas bittest, sagst du me gustaría: Me gustaría pagar (Ich würde gern zahlen). Genauso geht doler (wehtun): Me duele la cabeza (Mir tut der Kopf weh).' },
    pronombres: { title: { es: 'Pronombres de objeto', de: 'Objektpronomen' },
      de: 'Pronomen brauchst du, damit du ein Wort nicht wiederholen musst. „Ihn“ heißt lo und „sie“ heißt la: ¿El pan? Lo compro yo (Das Brot? Das kaufe ich). „Ihm“ und „ihr“ heißen beide le: Le escribo (Ich schreibe ihm). Das Pronomen steht vor dem Verb.',
      tip: 'Kommen le und lo zusammen, wird aus le ein se: Se lo doy (Ich gebe es ihm).' },
    por_para: { title: { es: 'Por y para', de: 'por und para' },
      de: 'Auf Deutsch heißen beide oft „für“, im Spanischen sind sie nicht gleich. „Para“ steht bei einer Person und bei einem Plan: para ti (für dich), para viajar (um zu reisen). „Por“ steht beim Grund, beim Preis und beim Weg: Gracias por tu ayuda (Danke für deine Hilfe).',
      tip: 'Du telefonierst „por teléfono“ und gehst „por el parque“ (durch den Park). Einen Termin sagst du mit para: para mañana (bis morgen).' },
    ir_a: { title: { es: 'Ir a + infinitivo', de: 'Nahe Zukunft: ir a + Infinitiv' },
      de: 'Diese Form brauchst du, wenn du von deinen Plänen sprichst. Du nimmst voy, vas, va, vamos, van, dann „a“ und das Verb im Infinitiv: Voy a cocinar (Ich werde kochen).',
      tip: 'So sagst du auch, dass etwas gleich passiert: Va a llover (Es wird gleich regnen). Das „a“ darfst du nie weglassen.' },
    comparativos: { title: { es: 'Comparativos', de: 'Vergleiche' },
      de: 'Diese Wörter brauchst du, wenn du zwei Dinge vergleichst. „Größer als“ heißt más grande que: Madrid es más grande que Sevilla (Madrid ist größer als Sevilla). Sind zwei Dinge gleich, sagst du tan … como: Soy tan alto como tú (Ich bin so groß wie du).',
      tip: '„Besser“ heißt mejor und „schlechter“ heißt peor, beide ohne más. Für die schönste Stadt sagst du: la ciudad más bonita.' },
    posesivos: { title: { es: 'Posesivos', de: 'Possessivbegleiter' },
      de: 'Mit diesen Wörtern sagst du, wem etwas gehört. Vor dem Nomen stehen mi (mein), tu (dein) und su (sein, ihr, Ihr): Mi casa es pequeña (Mein Haus ist klein). Bei mehreren Dingen hängst du ein s an: mis llaves (meine Schlüssel).',
      tip: 'Steht das Wort allein, heißt es mío, tuyo, suyo: El libro es mío (Das Buch gehört mir). Bei einem weiblichen Wort endet es auf -a: La bolsa es mía (Die Tasche gehört mir).' },
    reflexivos: { title: { es: 'Verbos reflexivos', de: 'Reflexive Verben' },
      de: 'Wenn du etwas mit dir selbst machst, zum Beispiel aufstehen oder dich waschen, brauchst du im Spanischen me, te, se. Das kleine Wort steht vor dem Verb: Me levanto a las siete (Ich stehe um sieben auf). So sagst du auch deinen Namen: Me llamo Ana (Ich heiße Ana).',
      tip: 'Nach „tengo que“ (ich muss) hängt es hinten am Verb: Tengo que levantarme (Ich muss aufstehen).' },
    imperativo: { title: { es: 'El imperativo', de: 'Der Imperativ' },
      de: 'Den Imperativ brauchst du, wenn du jemanden zu etwas aufforderst. Zu einem Freund sagst du mira (schau) oder come (iss). Wenn du jemanden siezt, wechselt der letzte Buchstabe: mire, coma. Soll ein Freund etwas nicht tun, sagst du zum Beispiel: No corras (Renn nicht).',
      tip: 'Einige Formen sind ganz kurz: ven (komm), pon (stell), di (sag), haz (mach). „Mir“ und „dir“ hängen hinten dran: Dime la verdad (Sag mir die Wahrheit).' },
    hay_estar: { title: { es: 'Hay o estar', de: 'hay oder estar?' },
      de: 'Mit „hay“ sagst du, dass es etwas gibt: Hay un banco (Es gibt eine Bank). Mit „está“ sagst du, wo eine bestimmte Sache ist: El banco está aquí (Die Bank ist hier). „Hay“ ändert sich nie, auch nicht bei mehreren Dingen.',
      tip: 'Du siehst es am Artikel: Bei un, una und muchos sagst du hay. Bei el und la sagst du está.' },
    preposiciones: { title: { es: 'Preposiciones: a, en, de', de: 'Präpositionen a, en, de' },
      de: 'Mit diesen Wörtern sagst du, wohin du fährst, wo du bist und woher du kommst. Du fährst a Madrid (nach Madrid), wohnst en Madrid (in Madrid) und bist de Madrid (aus Madrid). Zum Beispiel: Vivo en Berlín (Ich wohne in Berlin).',
      tip: 'Siehst oder suchst du eine Person, steht „a“ davor: Busco a Ana (Ich suche Ana). Womit du fährst, sagst du mit „en“: Voy en tren (Ich fahre mit dem Zug).' },
    subjuntivo: { title: { es: 'El subjuntivo (B1)', de: 'Der Subjuntivo (B1)' },
      de: 'Den Subjuntivo brauchst du, wenn du sagst, was du von jemand anderem willst oder erhoffst: Espero que vengas (Ich hoffe, dass du kommst). Verben auf -ar bekommen ein e, die anderen ein a: que hable, que coma. Er steht zum Beispiel nach espero que, quiero que und ojalá (hoffentlich).',
      tip: 'Geht es nur um dich selbst, nimmst du den Infinitiv: Quiero dormir (Ich will schlafen).' }
  };

  // ==========================================================================================
  // RULES  one per lesson (RB.italian.lessonPack), see data-grammar.js. Every text is [Spanish, German].
  // `topic` is the topic a level asks for; the exercises may come from a neighbouring topic.
  // ==========================================================================================
  function ids(from, to) { var o = []; for (var n = from; n <= to; n++) o.push('ges_' + (n < 10 ? '00' : (n < 100 ? '0' : '')) + n); return o; }
  function R(topic, id, items, title, when, how, ex) { RB.data.rules.push({ lang: 'es', topic: topic, id: 'es_' + id, items: items, title: title, when: when, how: how, ex: ex }); }
  RB.data.rules = RB.data.rules || [];

  R('articulos', 'el_la', ids(12, 20), ['El, la, un, una', 'Der, die, das und ein: el, la, un, una'],
    ['Usas el artículo casi siempre que nombras una cosa.', 'Den Artikel brauchst du fast immer, wenn du eine Sache nennst.'],
    ['Las palabras en -o son casi siempre masculinas: *el* libro. Las palabras en -a son casi siempre femeninas: *la* casa. Son especiales *el* día, *el* mapa, *el* problema, *la* mano, *la* moto y *el* agua. Las palabras en -dad llevan *la*.', 'Wörter auf -o sind meistens männlich: *el* libro. Wörter auf -a sind meistens weiblich: *la* casa. Besonders sind *el* día (Tag), *el* mapa (Karte), *el* problema, *la* mano (Hand), *la* moto und *el* agua (Wasser). Wörter auf -dad haben *la*. „Ein“ heißt *un* oder *una*.'],
    [['*El* libro es nuevo.', 'Das Buch ist neu.'], ['*La* mano está fría.', 'Die Hand ist kalt.'], ['Quiero *un* café.', 'Ich möchte einen Kaffee.']]);
  R('articulos', 'mi_tu_su', ids(111, 117), ['Mi, tu, su y mío, tuyo, suyo', 'Mein, dein, sein: mi, tu, su'],
    ['Con estas palabras dices de quién es una cosa.', 'Mit diesen Wörtern sagst du, wem etwas gehört.'],
    ['Antes de la palabra dices *mi, tu, su, nuestro*. Si hay más cosas, dices *mis, tus, sus, nuestros*. Si la palabra está sola, dices *mío, tuyo, suyo*, y con una palabra femenina *mía, tuya, suya*.', 'Vor dem Wort sagst du *mi* (mein), *tu* (dein), *su* (sein, ihr, Ihr) und *nuestro* (unser). Bei mehreren Dingen sagst du *mis, tus, sus, nuestros*. Steht das Wort allein, heißt es *mío, tuyo, suyo* und bei einem weiblichen Wort *mía, tuya, suya*.'],
    [['*Mi* casa es pequeña.', 'Mein Haus ist klein.'], ['Ana busca *sus* llaves.', 'Ana sucht ihre Schlüssel.'], ['El libro es *mío*.', 'Das Buch gehört mir.']]);

  R('presente', 'hablo', ids(21, 29), ['El presente: hablo, como, vivo', 'Das Präsens: ich spreche, ich esse, ich wohne'],
    ['Usas el presente para decir qué haces ahora o normalmente.', 'Das Präsens brauchst du, wenn du sagst, was du gerade oder normalerweise machst.'],
    ['Hablar: habl*o*, habl*as*, habl*a*, habl*amos*, habl*an*. Comer: com*o*, com*es*, com*e*, com*emos*, com*en*. Vivir es como comer, pero dices viv*imos*. Con *ustedes* usas la forma en -n.', 'Hablar: habl*o*, habl*as*, habl*a*, habl*amos*, habl*an*. Comer: com*o*, com*es*, com*e*, com*emos*, com*en*. Vivir geht wie comer, nur bei „wir“ heißt es viv*imos*. Bei *ustedes* (mehrere Personen, die du siezt) nimmst du die Form auf -n.'],
    [['Trabaj*o* en casa.', 'Ich arbeite zu Hause.'], ['¿Dónde viv*es*?', 'Wo wohnst du?'], ['Com*emos* a las dos.', 'Wir essen um zwei.']]);
  R('presente', 'voy_tengo', ids(30, 40), ['Voy, tengo, quiero, puedo', 'Ich gehe, ich habe, ich will, ich kann'],
    ['Estos verbos sirven todos los días, pero tienen formas especiales.', 'Diese Verben brauchst du jeden Tag, aber sie haben besondere Formen.'],
    ['Ir es *voy, vas, va, vamos, van*. Con yo hay una g en ten*g*o, ven*g*o, sal*g*o, pon*g*o, ha*g*o y di*g*o. En qu*ie*ro y c*ie*rro la e cambia, en p*ue*do cambia la o. Saber es *sé*.', 'Ir (gehen) heißt *voy, vas, va, vamos, van*. Bei „ich“ steht ein g in ten*g*o (ich habe), ven*g*o (ich komme), sal*g*o (ich gehe raus), pon*g*o (ich stelle), ha*g*o (ich mache) und di*g*o (ich sage). Bei qu*ie*ro (ich will) wird e zu ie, bei p*ue*do (ich kann) o zu ue. „Ich weiß“ heißt *sé*.'],
    [['*Voy* al mercado.', 'Ich gehe zum Markt.'], ['*Tengo* hambre.', 'Ich habe Hunger.'], ['¿*Puedes* ayudarme?', 'Kannst du mir helfen?']]);
  R('presente', 'ser_estar', ids(1, 11), ['Ser y estar', '„Sein“ heißt ser oder estar'],
    ['Los dos verbos son «sein» en alemán. Tienes que elegir el correcto.', 'Beide Verben heißen auf Deutsch „sein“. Du musst das richtige nehmen.'],
    ['Con *ser* dices quién eres, qué eres, de dónde eres y qué hora es: *Soy* de Madrid. Con *estar* dices dónde está algo y cómo está ahora: *Estoy* cansado.', 'Mit *ser* sagst du, wer oder was jemand ist, woher er kommt und wie spät es ist: *Soy* de Madrid. Mit *estar* sagst du, wo etwas ist und wie es gerade ist: *Estoy* cansado (Ich bin müde).'],
    [['Ana *es* profesora.', 'Ana ist Lehrerin.'], ['El baño *está* aquí.', 'Das Bad ist hier.'], ['*Estoy* contento.', 'Ich bin froh.']]);
  R('presente', 'hay_esta', ids(134, 140), ['Hay o está', 'Es gibt oder ist: hay, está'],
    ['Con hay dices que existe algo. Con está dices dónde está.', 'Mit hay sagst du, dass es etwas gibt. Mit está sagst du, wo es ist.'],
    ['Usas *hay* con un, una, muchos o sin artículo: *Hay* un banco. Usas *está* y *están* con el, la, los o un nombre: El banco *está* aquí. Hay no cambia nunca.', '*Hay* steht vor un, una, muchos oder vor einem Wort ohne Artikel: *Hay* un banco (Es gibt eine Bank). *Está* und *están* stehen bei el, la, los oder einem Namen: El banco *está* aquí (Die Bank ist hier). Hay ändert sich nie.'],
    [['¿*Hay* un hotel cerca?', 'Gibt es ein Hotel in der Nähe?'], ['El hotel *está* en el centro.', 'Das Hotel ist im Zentrum.'], ['No *hay* leche.', 'Es ist keine Milch da.']]);

  R('perfecto', 'he_hablado', ids(59, 68), ['He comido, has visto', 'Ich habe gegessen, du hast gesehen'],
    ['Usas esta forma para contar qué has hecho hoy, esta semana o alguna vez.', 'Diese Form brauchst du, wenn du erzählst, was du heute, diese Woche oder schon einmal gemacht hast.'],
    ['Dices *he, has, ha, hemos, han* y el participio: habl*ado*, com*ido*, viv*ido*. Nunca usas ser. Son especiales *hecho*, *visto*, *puesto*, *roto* y *escrito*.', 'Du nimmst *he, has, ha, hemos, han* und das Partizip: habl*ado*, com*ido*, viv*ido*. Auch bei „gehen“ und „kommen“ steht immer haber. Besonders sind *hecho* (gemacht), *visto* (gesehen), *puesto* (gestellt), *roto* (kaputt gemacht) und *escrito* (geschrieben).'],
    [['Hoy *he trabajado* mucho.', 'Heute habe ich viel gearbeitet.'], ['¿*Has comido* ya?', 'Hast du schon gegessen?'], ['*Hemos ido* al cine.', 'Wir sind ins Kino gegangen.']]);
  R('perfecto', 'ayer_hable', ids(41, 49), ['Ayer hablé, comí, fui', 'Gestern sprach, aß, ging ich'],
    ['Usas esta forma con ayer, el año pasado o una fecha.', 'Diese Form brauchst du mit ayer (gestern), el año pasado (letztes Jahr) oder einem Datum.'],
    ['Hablar: habl*é*, habl*aste*, habl*ó*, habl*amos*, habl*aron*. Comer: com*í*, com*iste*, com*ió*, com*imos*, com*ieron*. Son especiales *fui* (ir), *hice* (hacer) y *dije* (decir): él *fue*, él *hizo*, él *dijo*.', 'Hablar: habl*é*, habl*aste*, habl*ó*, habl*amos*, habl*aron*. Comer: com*í*, com*iste*, com*ió*, com*imos*, com*ieron*. Besonders sind *fui* (ich ging), *hice* (ich machte) und *dije* (ich sagte), bei „er“ *fue*, *hizo* und *dijo*.'],
    [['Ayer compr*é* pan.', 'Gestern habe ich Brot gekauft.'], ['El tren lleg*ó* tarde.', 'Der Zug kam spät an.'], ['*Fuimos* al mar.', 'Wir sind ans Meer gefahren.']]);

  R('imperfecto', 'imperfecto', ids(50, 58), ['Antes vivía, siempre iba', 'Früher wohnte ich, immer ging ich'],
    ['Usas esta forma para contar cómo era algo antes o qué hacías siempre.', 'Diese Form brauchst du, wenn du erzählst, wie etwas früher war oder was du immer gemacht hast.'],
    ['Los verbos en -ar llevan *-aba*: habl*aba*. Los otros llevan *-ía*: ten*ía*. Son especiales *era* (ser) e *iba* (ir). Después de *mientras* cuentas qué pasaba en ese momento: Mientras com*ía*, llamó Ana.', 'Verben auf -ar bekommen *-aba*: habl*aba*. Die anderen bekommen *-ía*: ten*ía*. Besonders sind *era* (war) und *iba* (ging). Nach *mientras* (während) steht, was gerade lief: Mientras com*ía*, llamó Ana (Während ich aß, rief Ana an).'],
    [['De niño *iba* mucho al parque.', 'Als Kind ging ich oft in den Park.'], ['La casa *era* pequeña.', 'Das Haus war klein.'], ['Ten*ía* diez años.', 'Ich war zehn Jahre alt.']]);

  R('preposiciones', 'a_en_de', ids(141, 148), ['A, en, de', 'Nach, in, aus: a, en, de'],
    ['Con estas palabras dices adónde vas, dónde estás y de dónde eres.', 'Mit diesen Wörtern sagst du, wohin du fährst, wo du bist und woher du kommst.'],
    ['Vas *a* un lugar y estás *en* un lugar: Voy *a* Madrid, vivo *en* Madrid. Eres *de* un lugar. También viajas *en* tren. Antes de una persona dices *a*: Busco *a* Ana.', 'Du fährst *a* Madrid (nach Madrid), wohnst *en* Madrid (in Madrid) und bist *de* Madrid (aus Madrid). Mit dem Zug fährst du *en* tren. Siehst oder suchst du eine Person, steht *a* davor: Busco *a* Ana (Ich suche Ana).'],
    [['Voy *a* la playa.', 'Ich gehe zum Strand.'], ['Vivo *en* Berlín.', 'Ich wohne in Berlin.'], ['Voy *en* bici.', 'Ich fahre mit dem Rad.']]);
  R('preposiciones', 'por_para', ids(87, 95), ['Por y para', 'Für, um zu, durch: por und para'],
    ['En alemán las dos palabras son muchas veces «für». En español no son iguales.', 'Auf Deutsch heißen beide oft „für“. Im Spanischen sind sie nicht gleich.'],
    ['*Para* es para una persona, para un plan o para una fecha: *para* ti, *para* viajar, *para* mañana. *Por* es el motivo, el precio o el camino: gracias *por*, cinco euros *por*, *por* la ventana. También dices *por* teléfono.', '*Para* steht bei einer Person, einem Zweck oder einem Termin: *para* ti (für dich), *para* viajar (um zu reisen), *para* mañana (bis morgen). *Por* steht beim Grund, beim Preis und beim Weg: gracias *por* (danke für), *por* cinco euros (für fünf Euro), *por* la ventana (durch das Fenster). Du telefonierst *por* teléfono.'],
    [['El regalo es *para* ti.', 'Das Geschenk ist für dich.'], ['Gracias *por* tu ayuda.', 'Danke für deine Hilfe.'], ['Ahorro *para* viajar.', 'Ich spare, um zu reisen.']]);

  R('reflexivos', 'me_levanto', ids(118, 125), ['Me levanto, te llamas', 'Ich stehe auf, du heißt: me, te, se'],
    ['Usas estos verbos cuando haces algo contigo, por ejemplo levantarte o lavarte.', 'Diese Verben brauchst du, wenn du etwas mit dir selbst machst, zum Beispiel aufstehen oder dich waschen.'],
    ['Antes del verbo pones *me, te, se, nos, se*: *me* levanto, *te* levantas, *se* levanta, *nos* levantamos, *se* levantan. Después de tienes que va al final: levantar*te*.', 'Vor das Verb setzt du *me, te, se, nos, se*: *me* levanto, *te* levantas, *se* levanta, *nos* levantamos, *se* levantan. Nach „du musst“ hängt es hinten dran: Tienes que levantar*te*.'],
    [['*Me* levanto a las siete.', 'Ich stehe um sieben auf.'], ['¿Cómo *te* llamas?', 'Wie heißt du?'], ['*Nos* vemos mañana.', 'Wir sehen uns morgen.']]);
  R('pronombres', 'lo_la_le', ids(78, 86), ['Lo, la, le, se lo', 'Ihn, sie, es, ihm: lo, la, le'],
    ['Con estas palabras no repites una cosa o una persona.', 'Mit diesen Wörtern musst du eine Sache oder Person nicht wiederholen.'],
    ['*Lo* es masculino, *la* es femenino, y en plural dices *los* y *las*. A una persona le das algo con *le*: *Le* escribo a Ana. Si le está antes de lo o la, dices *se*: *Se lo* doy.', '*Lo* ist männlich, *la* weiblich, und in der Mehrzahl sagst du *los* und *las*. Gibst oder schreibst du jemandem etwas, nimmst du *le* (ihm, ihr): *Le* escribo a Ana. Vor lo und la wird aus le ein *se*: *Se lo* doy (Ich gebe es ihm).'],
    [['¿El pan? *Lo* compro yo.', 'Das Brot? Das kaufe ich.'], ['*Le* doy el libro a Ana.', 'Ich gebe Ana das Buch.'], ['*Te* llamo mañana.', 'Ich rufe dich morgen an.']]);
  R('ir_a', 'voy_a', ids(96, 102), ['Voy a comer', 'Ich werde essen: voy a'],
    ['Usas esta forma para hablar de tus planes.', 'Diese Form brauchst du, wenn du von deinen Plänen sprichst.'],
    ['Dices *voy, vas, va, vamos, van*, después *a* y el verbo normal: *Voy a* cocinar. También la usas si algo pasa enseguida: *Va a* llover.', 'Du nimmst *voy, vas, va, vamos, van*, danach *a* und das Verb im Infinitiv: *Voy a* cocinar (Ich werde kochen). So sagst du auch, dass etwas gleich passiert: *Va a* llover (Es wird gleich regnen).'],
    [['*Voy a* dormir.', 'Ich gehe jetzt schlafen.'], ['¿Qué *vas a* hacer?', 'Was wirst du machen?'], ['*Vamos a* comprar pan.', 'Wir werden Brot kaufen.']]);
  R('gustar', 'me_gusta', ids(69, 77), ['Me gusta, me gustan, me gustaría', 'Ich mag, ich hätte gern: me gusta, me gustaría'],
    ['Con me gusta dices qué te gusta. Con me gustaría pides algo con amabilidad.', 'Mit me gusta sagst du, was du magst. Mit me gustaría bittest du höflich um etwas.'],
    ['Con una cosa o un verbo dices *gusta*: Me *gusta* el mar. Con varias cosas dices *gustan*: Me *gustan* los perros. Antes va la persona: *me, te, le, nos, les*. Igual son encantar, interesar y doler.', 'Bei einer Sache oder Tätigkeit sagst du *gusta*: Me *gusta* el mar (Ich mag das Meer). Bei mehreren Dingen sagst du *gustan*: Me *gustan* los perros (Ich mag Hunde). Davor steht, wem es gefällt: *me, te, le, nos, les*. Genauso gehen encantar (lieben), interesar (interessieren) und doler (wehtun).'],
    [['Me *gusta* nadar.', 'Ich schwimme gern.'], ['¿Te *gustan* los gatos?', 'Magst du Katzen?'], ['Me *gustaría* un café, por favor.', 'Ich hätte gern einen Kaffee, bitte.']]);
  R('imperativo', 'mira_ven', ids(126, 133), ['¡Mira! ¡Ven! ¡No corras!', 'Schau! Komm! Renn nicht!'],
    ['Usas el imperativo para decir a alguien que haga algo.', 'Den Imperativ brauchst du, wenn du jemanden zu etwas aufforderst.'],
    ['A un amigo le dices mir*a* o com*e*. Son especiales *ven*, *pon* y *di*. Con usted dices mir*e*. Con no cambia la letra: no mir*es*, no com*as*. Me y te van al final: pon*te*.', 'Zu einem Freund sagst du mir*a* (schau) oder com*e* (iss). Besonders sind *ven* (komm), *pon* (stell) und *di* (sag). Wenn du siezt, sagst du mir*e*. Nach no wechselt der Buchstabe: no mir*es*, no com*as*. Me und te hängen hinten dran: pon*te* (zieh dir an).'],
    [['¡Esper*a* un momento!', 'Warte einen Moment!'], ['*Ven* aquí, por favor.', 'Komm bitte her.'], ['¡No corr*as*!', 'Renn nicht!']]);
  R('comparativos', 'mas_que', ids(103, 110), ['Más grande que, tan alto como', 'Größer als, so groß wie'],
    ['Con estas palabras comparas dos cosas.', 'Mit diesen Wörtern vergleichst du zwei Dinge.'],
    ['Dices *más … que* o *menos … que*: *más* alto *que* yo. Si es igual, dices *tan … como*. Bueno es *mejor* y malo es *peor*, sin más. Para lo máximo pones el artículo: *la* ciudad *más* bonita.', 'Du sagst *más … que* (mehr als) oder *menos … que* (weniger als): *más* alto *que* yo (größer als ich). Ist es gleich, sagst du *tan … como*. Aus bueno wird *mejor* (besser) und aus malo *peor* (schlechter), ohne más. Für „am schönsten“ brauchst du den Artikel: *la* ciudad *más* bonita (die schönste Stadt).'],
    [['Ana es *más* alta *que* yo.', 'Ana ist größer als ich.'], ['Soy *tan* alto *como* tú.', 'Ich bin so groß wie du.'], ['Este café es *mejor*.', 'Dieser Kaffee ist besser.']]);
  R('subjuntivo', 'espero_que', ids(149, 157), ['Espero que vengas', 'Ich hoffe, dass du kommst'],
    ['Usas el subjuntivo cuando dices qué quieres o esperas de otra persona.', 'Den Subjuntivo brauchst du, wenn du sagst, was du von jemand anderem willst oder erhoffst.'],
    ['Los verbos en -ar llevan *e*: que habl*e*. Los otros llevan *a*: que com*a*. Lo usas después de *espero que*, *quiero que*, *no creo que*, *es importante que* y *ojalá*. Si hablas solo de ti, dices el verbo normal: Quiero *dormir*.', 'Verben auf -ar bekommen ein *e*: que habl*e*. Die anderen bekommen ein *a*: que com*a*. Er steht nach *espero que* (ich hoffe, dass), *quiero que* (ich will, dass), *no creo que* (ich glaube nicht, dass), *es importante que* und *ojalá* (hoffentlich), und nach *cuando*, wenn es erst später passiert. Geht es nur um dich, nimmst du den Infinitiv: Quiero *dormir*.'],
    [['Espero que *vengas*.', 'Ich hoffe, dass du kommst.'], ['Quiero que com*as* algo.', 'Ich will, dass du etwas isst.'], ['Ojalá *haga* sol.', 'Hoffentlich scheint die Sonne.']]);
})();
