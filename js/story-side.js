/* story-side.js — the side stories of RUGGINE & BENZINA (RB.storySide): short cutscenes about the people and things of
   the island, each unlocked by a level, plus the scenes of the bonus bosses Aaron and Francesco.
   - Registers itself with RB.story.register / registerPainter (story.js). Without them nothing happens.
   - Painters are self-contained: painter(ctx, S) with S = {W, t 0..1, time s, dt, p:{n}}, stage W × 720 (W ≥ 960).
     Still parts are painted once into offscreen planes (freed when another story starts); only light, weather and
     figures move. All texts {it, de, es}. */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};
  var HAS_DOM = (typeof document !== 'undefined');
  var PI = Math.PI, TAU = PI * 2, H = 720;
  var sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, floor = Math.floor;
  function L3(it, de, es) { return { it: it, de: de, es: es }; }
  // =================================================================== THE STORIES
  // shot: like story.js {d, paint, p, who, line, card, cam, flash, shake, sfx, cue}. One painter per story ('side_*'), p.n = shot number.
  var GR = {
    1: L3('Storie di Malta', 'Geschichten aus Malta', 'Historias de Malta'),
    2: L3('Storie di sotto', 'Geschichten von unten', 'Historias de abajo'),
    3: L3('Storie del cielo', 'Geschichten vom Himmel', 'Historias del cielo'),
    4: L3('Storie del tempo', 'Geschichten aus der Zeit', 'Historias del tiempo')
  };
  var TALE = L3('UNA STORIA', 'EINE GESCHICHTE', 'UNA HISTORIA');
  var LIST = [];
  function tale(id, world, after, title, shots, kind) { LIST.push({ id: id, world: world, after: after, title: title, shots: shots, kind: kind || 'side' }); }
  function sh(paint, n, d, line, o) {
    var s = { d: d, paint: paint, p: { n: n }, line: line || '' }, k;
    for (k in (o || {})) if (k !== 'p') s[k] = o[k]; else for (var q in o.p) s.p[q] = o.p[q];
    return s;
  }

  // ---- 1 · how Nonna met Ġużè (after Mosta)
  tale('side_radio', 1, 'mosta', L3('La radio di Nonna', 'Nonnas Radio', 'La radio de Nonna'), [
    sh('side_radio', 0, 4.2, L3('Senti, Nonna, ma tu come hai conosciuto Ġużè?', 'Sag mal, Nonna, woher kennst du eigentlich Ġużè?', 'Oye, Nonna, ¿y tú cómo conociste a Ġużè?'), { who: 'rider', card: { k: TALE, t: L3('La radio di Nonna', 'Nonnas Radio', 'La radio de Nonna') }, p: { a: 0, b: 0.5, s: 0 } }),
    sh('side_radio', 1, 4.4, L3('Ah, sono passati quarant\'anni! Pioveva a dirotto, e a un certo punto me lo sono trovato davanti alla porta, bagnato fradicio.', 'Ach, das ist schon vierzig Jahre her. Es hat in Strömen geregnet, und plötzlich stand er klitschnass vor meiner Tür.', 'Uf, de eso hace ya cuarenta años. Llovía a cántaros y, de repente, apareció en mi puerta empapado.'), { who: 'nonna', sfx: 'clank' }),
    sh('side_radio', 0, 4, L3('Mi si era rotta la moto, e per fortuna da lei c\'era ancora la luce accesa.', 'Mein Moped war kaputt, und bei ihr brannte zum Glück noch Licht.', 'Se me había estropeado la moto y, por suerte, en su casa todavía había luz.'), { who: 'guze', p: { a: 0.5, b: 1, s: 4.2 } }),
    sh('side_radio', 2, 4.4, L3('Ovviamente l\'ho fatto entrare. Quando ha visto che la mia radio non funzionava, ha voluto ripararla subito.', 'Da habe ich ihn natürlich reingelassen. Als er gesehen hat, dass mein Radio nicht geht, wollte er es sofort reparieren.', 'Claro, lo dejé entrar. Cuando vio que mi radio no funcionaba, quiso arreglarla enseguida.'), { who: 'nonna', sfx: 'radio' }),
    sh('side_radio', 3, 4, L3('Ma dai, era una cosa da niente! Dopo cinque minuti c\'era già la musica.', 'Das war doch keine große Sache! Nach fünf Minuten lief schon wieder Musik.', '¡Pero si no fue nada! A los cinco minutos ya sonaba la música.'), { who: 'guze' }),
    sh('side_radio', 5, 4, L3('Per ringraziarlo gli ho preparato lo stuffat, e lui ne ha mangiati tre piatti!', 'Zum Dank habe ich ihm Eintopf gekocht, und er hat gleich drei Teller davon gegessen!', 'Para darle las gracias le preparé estofado, ¡y se comió tres platos!'), { who: 'nonna', p: { a: 0, b: 0.5, s: 0 } }),
    sh('side_radio', 5, 4, L3('Eh, era buonissimo! Da allora vengo a cena da te ogni venerdì.', 'Der war ja auch richtig lecker! Seitdem komme ich jeden Freitag zu dir zum Essen.', '¡Es que estaba buenísimo! Desde entonces voy a cenar a tu casa todos los viernes.'), { who: 'guze', p: { a: 0.5, b: 1, s: 5.5 } })
  ]);

  // ---- 3 · why there is jackfruit in the stew (after the Blue Grotto)
  tale('side_seme', 1, 'blue_grotto', L3('L\'albero di Ċikku', 'Ċikkus Baum', 'El árbol de Ċikku'), [
    sh('side_seme', 0, 4.6, L3('Nonna, ma che frutto c\'è nel tuo stuffat? Non ho mai mangiato una cosa così.', 'Was ist das eigentlich für eine Frucht in deinem Eintopf? So etwas habe ich noch nie gegessen.', 'Nonna, ¿qué fruta lleva tu estofado? Nunca había comido nada parecido.'), { who: 'rider', card: { k: TALE, t: L3('L\'albero di Ċikku', 'Ċikkus Baum', 'El árbol de Ċikku') } }),
    sh('side_seme', 1, 4.2, L3('È il jackfruit. Mio marito Ċikku faceva il marinaio, e da un viaggio mi ha portato un seme.', 'Das ist Jackfruit. Mein Mann Ċikku war Seemann und hat mir von einer Reise mal einen Samen mitgebracht.', 'Es jackfruit. Mi marido Ċikku era marinero y me trajo una semilla de un viaje.'), { who: 'nonna' }),
    sh('side_seme', 2, 4.4, L3('I vicini lo prendevano in giro: «Qui un albero così non cresce!» Lui l\'ha piantato lo stesso.', 'Die Nachbarn haben ihn ausgelacht, weil so ein Baum hier angeblich nicht wächst. Er hat ihn aber trotzdem gepflanzt.', 'Los vecinos se reían de él: «¡Aquí un árbol así no crece!». Él la plantó igualmente.'), { who: 'nonna' }),
    sh('side_seme', 3, 4.2, L3('Lo annaffiava tutte le sere, e col tempo è diventato un albero vero e proprio.', 'Er hat ihn jeden Abend gegossen, und irgendwann war es ein richtiger Baum.', 'La regaba todas las noches, y con el tiempo se convirtió en un árbol de verdad.'), { who: 'nonna' }),
    sh('side_seme', 4, 4.4, L3('Purtroppo il primo frutto non l\'ha visto. È morto poco prima.', 'Die erste Frucht hat er leider nicht mehr erlebt. Er ist kurz vorher gestorben.', 'Por desgracia, no llegó a ver el primer fruto. Murió poco antes.'), { who: 'nonna' }),
    sh('side_seme', 3, 3.6, L3('Oh, mi dispiace tanto. Ti manca molto, vero?', 'Oh, das tut mir leid. Er fehlt dir bestimmt sehr, oder?', 'Vaya, lo siento mucho. Lo echas mucho de menos, ¿verdad?'), { who: 'rider', p: { a: 0.96, b: 1, s: 5, alone: 1 } }),
    sh('side_seme', 5, 4.2, L3('Sì, ogni giorno. Per questo a tavola c\'è sempre un piatto anche per lui.', 'Ja, jeden Tag. Deshalb steht auf meinem Tisch auch immer ein Teller für ihn.', 'Sí, todos los días. Por eso en mi mesa siempre hay un plato para él.'), { who: 'nonna' })
  ]);

  // ---- 4 · an evening in Gżira: the fisherman and a corsair make peace (after Comino)
  tale('side_sera', 1, 'comino', L3('Una sera a Gżira', 'Ein Abend in Gżira', 'Una noche en Gżira'), [
    sh('side_sera', 0, 4, L3('Buonasera! È libero questo posto?', 'Guten Abend! Ist der Platz hier noch frei?', '¡Buenas noches! ¿Está libre este sitio?'), { who: 'corsaro', card: { k: TALE, t: L3('Una sera a Gżira', 'Ein Abend in Gżira', 'Una noche en Gżira') } }),
    sh('side_sera', 1, 4.2, L3('Siediti pure, tanto con te volevo parlare. Voi corsari mi avevate promesso il gasolio per la barca.', 'Setz dich ruhig, mit dir wollte ich sowieso reden. Ihr Korsaren habt mir doch Diesel für mein Boot versprochen.', 'Siéntate, que justo quería hablar contigo. Los corsarios me prometisteis gasóleo para mi barco.'), { who: 'pescatore', p: { a: 0, b: 0.5, s: 0 } }),
    sh('side_sera', 1, 4, L3('Lo so. Non ne avevamo quasi più nemmeno noi, e non ho avuto il coraggio di dirtelo.', 'Ich weiß. Wir hatten selbst fast keinen mehr, und ich habe mich nicht getraut, es dir zu sagen.', 'Lo sé. A nosotros tampoco nos quedaba casi nada, y no me atreví a decírtelo.'), { who: 'corsaro', p: { a: 0.5, b: 1, s: 6 } }),
    sh('side_sera', 2, 3, L3('Ci mancava solo questa, adesso si è spento anche il generatore!', 'Na toll, jetzt ist auch noch der Generator ausgegangen!', 'Lo que faltaba, ¡ahora también se ha apagado el generador!'), { who: 'pescatore', sfx: 'clank' }),
    sh('side_sera', 3, 4, L3('Aspetta, ho dei fiammiferi. Mi dispiace davvero, non ci siamo comportati bene con te.', 'Warte, ich habe Streichhölzer. Es tut mir wirklich leid, das war nicht in Ordnung von uns.', 'Espera, tengo cerillas. Lo siento de verdad, no nos portamos bien contigo.'), { who: 'corsaro', p: { a: 0, b: 0.7, s: 0 } }),
    sh('side_sera', 3, 3.8, L3('Dai, non fa niente. Domani mi dai una mano con le reti e siamo pari.', 'Schon gut. Hilf mir morgen mit den Netzen, dann sind wir quitt.', 'Venga, no pasa nada. Mañana me ayudas con las redes y estamos en paz.'), { who: 'pescatore', p: { a: 0.7, b: 1, s: 6, late: 1 } }),
    sh('side_sera', 5, 3.6, L3('Senti? Fuori la gente si è messa a cantare!', 'Hörst du das? Draußen fangen die Leute an zu singen!', '¿Lo oyes? ¡Fuera la gente se ha puesto a cantar!'), { who: 'corsaro', p: { a: 0, b: 0.45, s: 0 } }),
    sh('side_sera', 4, 3, L3('Allora cantiamo anche noi!', 'Dann singen wir doch einfach mit!', '¡Pues cantamos nosotros también!'), { who: 'pescatore' }),
    sh('side_sera', 5, 3.6, L3('Era da tanto che qui non si stava così bene.', 'So schön war es hier schon lange nicht mehr.', 'Hacía mucho que no se estaba tan bien aquí.'), { who: 'corsaro', p: { a: 0.45, b: 1, s: 4 } })
  ]);

  // ---- 2 · how the captain became the Great Corsair (after Victoria: only then does the rider know who he is)
  tale('side_capitano', 1, 'victoria', L3('L\'ultimo viaggio del traghetto', 'Die letzte Fahrt der Fähre', 'El último viaje del ferry'), [
    sh('side_capitano', 0, 4.6, L3('Ġużè, continuo a pensare alla notte in cui è andata via la luce. Eravamo in trecento al porto.', 'Ġużè, ich muss immer an die Nacht denken, in der das Licht ausging. Wir waren dreihundert Leute am Hafen.', 'Ġużè, no dejo de pensar en la noche en que se fue la luz. Éramos trescientos en el puerto.'), { who: 'rider', card: { k: TALE, t: L3('L\'ultimo viaggio del traghetto', 'Die letzte Fahrt der Fähre', 'El último viaje del ferry') } }),
    sh('side_capitano', 1, 4, L3('Eh sì, e l\'ultimo traghetto non aveva quasi più gasolio. È un miracolo che siate arrivati.', 'Ja, und die letzte Fähre hatte kaum noch Diesel. Ein Wunder, dass ihr überhaupt angekommen seid.', 'Sí, y al último ferry casi no le quedaba gasóleo. Es un milagro que llegarais.'), { who: 'guze' }),
    sh('side_capitano', 2, 4.4, L3('Il capitano è partito lo stesso. Ma poi come è diventato il Gran Corsaro?', 'Der Kapitän ist trotzdem gefahren. Wie ist er danach eigentlich zum Großen Korsaren geworden?', 'El capitán salió de todos modos. ¿Y cómo se convirtió después en el Gran Corsario?'), { who: 'rider' }),
    sh('side_capitano', 3, 4.2, L3('La sua nave è rimasta ferma in mezzo al mare. Ha aspettato per settimane che qualcuno lo aiutasse.', 'Sein Schiff ist draußen liegen geblieben. Er hat wochenlang darauf gewartet, dass ihm jemand hilft.', 'Su barco se quedó parado en medio del mar. Esperó semanas a que alguien lo ayudara.'), { who: 'guze' }),
    sh('side_capitano', 4, 4.2, L3('Però non è venuto nessuno, e nessuno l\'ha ringraziato. C\'è rimasto malissimo.', 'Es ist aber niemand gekommen, und bedankt hat sich auch keiner. Das hat ihn sehr verletzt.', 'No acudió nadie, y nadie le dio las gracias. Eso le dolió mucho.'), { who: 'guze' }),
    sh('side_capitano', 5, 4, L3('Per questo è diventato il Gran Corsaro e si è preso il pezzo che serve per il cavo.', 'Deshalb ist er der Große Korsar geworden und hat das Teil für das Kabel mitgenommen.', 'Por eso se convirtió en el Gran Corsario y se llevó la pieza que hace falta para el cable.'), { who: 'guze', shake: 0.3, p: { a: 0, b: 0.7, s: 0 } }),
    sh('side_capitano', 5, 4, L3('Allora gli devo qualcosa. Quando lo trovo, per prima cosa lo ringrazio.', 'Dann bin ich ihm noch etwas schuldig. Wenn ich ihn finde, bedanke ich mich als Erstes bei ihm.', 'Entonces le debo una. Cuando lo encuentre, lo primero que haré será darle las gracias.'), { who: 'rider', p: { a: 0.7, b: 1, s: 5.6 } })
  ]);

  // ---- 5 · the last ticket (after the Floriana railway tunnel)
  tale('side_biglietto', 2, 'ferrovia_floriana', L3('L\'ultimo biglietto', 'Die letzte Fahrkarte', 'El último billete'), [
    sh('side_biglietto', 2, 4, L3('Ġużè, nella galleria ho trovato un vecchio biglietto del treno. Era infilato nel muro.', 'Ġużè, ich habe im Tunnel eine alte Fahrkarte gefunden. Sie steckte in der Wand.', 'Ġużè, he encontrado un billete de tren viejo en el túnel. Estaba metido en la pared.'), { who: 'rider', card: { k: TALE, t: L3('L\'ultimo biglietto', 'Die letzte Fahrkarte', 'El último billete') }, p: { me: 1 } }),
    sh('side_biglietto', 0, 4.2, L3('Fammi indovinare, c\'è scritto 1931? Quell\'anno è passato di qui l\'ultimo treno.', 'Lass mich raten, steht da 1931 drauf? In dem Jahr ist hier nämlich der letzte Zug gefahren.', 'Déjame adivinar, ¿pone 1931? Ese año pasó por aquí el último tren.'), { who: 'guze', p: { a: 0, b: 0.6, s: 0 } }),
    sh('side_biglietto', 0, 3.6, L3('Sì, da Valletta a Mdina. Sai per caso di chi era?', 'Stimmt, von Valletta nach Mdina. Weißt du etwa, wem sie gehört hat?', 'Sí, de La Valeta a Mdina. ¿No sabrás de quién era?'), { who: 'rider', p: { a: 0.6, b: 1, s: 5.6 } }),
    sh('side_biglietto', 1, 4.2, L3('Di mia nonna! Voleva prenderlo a tutti i costi, ma è arrivata in stazione troppo tardi.', 'Meiner Oma! Sie wollte unbedingt mitfahren, kam aber zu spät zum Bahnhof.', '¡De mi abuela! Quería cogerlo a toda costa, pero llegó tarde a la estación.'), { who: 'guze' }),
    sh('side_biglietto', 3, 3.8, L3('Era così arrabbiata che ha infilato il biglietto nel muro.', 'Darüber hat sie sich so geärgert, dass sie die Fahrkarte in die Wand gesteckt hat.', 'Estaba tan enfadada que metió el billete en la pared.'), { who: 'guze', p: { a: 0, b: 0.7, s: 0 } }),
    sh('side_biglietto', 3, 4.4, L3('Accanto a lei c\'era un uomo che aveva perso il treno anche lui. Un anno dopo si sono sposati.', 'Neben ihr stand ein Mann, der den Zug auch verpasst hatte. Ein Jahr später haben die beiden geheiratet.', 'A su lado había un hombre que también había perdido el tren. Un año después se casaron.'), { who: 'guze', p: { a: 0.7, b: 1, s: 5.5, two: 1 } }),
    sh('side_biglietto', 4, 4.4, L3('Quindi era tuo nonno! Allora il biglietto te lo porto, è ovvio.', 'Dann war das also dein Opa! Die Fahrkarte bringe ich dir natürlich mit.', '¡O sea, que era tu abuelo! Entonces te llevo el billete, claro.'), { who: 'rider' })
  ]);

  // ---- 6 · the little elephant (after the Blue Grotto caves)
  tale('side_elefantino', 2, 'grotta_blu', L3('L\'elefante piccolo', 'Der kleine Elefant', 'El elefante pequeño'), [
    sh('side_elefantino', 0, 4.6, L3('Ġużè, mi senti? Qui nella grotta c\'è un elefante enorme!', 'Ġużè, hörst du mich? Hier in der Höhle steht ein riesiger Elefant!', 'Ġużè, ¿me oyes? ¡Aquí en la cueva hay un elefante enorme!'), { who: 'rider', card: { k: TALE, t: L3('L\'elefante piccolo', 'Der kleine Elefant', 'El elefante pequeño') } }),
    sh('side_elefantino', 1, 4.4, L3('Un elefante? Beh, tanto tempo fa ne sono arrivati davvero alcuni dalla Sicilia.', 'Ein Elefant? Na ja, vor langer Zeit sind tatsächlich welche von Sizilien nach Malta gekommen.', '¿Un elefante? Bueno, hace mucho tiempo sí que llegaron algunos desde Sicilia.'), { who: 'guze', p: { a: 0, b: 0.65, s: 0 } }),
    sh('side_elefantino', 1, 3, L3('Ed erano grandi come questo?', 'Waren die denn auch so groß wie der hier?', '¿Eran tan grandes como este?'), { who: 'rider', p: { a: 0.65, b: 1, s: 5.8 } }),
    sh('side_elefantino', 2, 4.4, L3('All\'inizio sì. Ma siccome sull\'isola c\'era poco da mangiare, sono diventati sempre più piccoli.', 'Am Anfang schon. Weil es auf der Insel aber so wenig Futter gab, wurden sie immer kleiner.', 'Al principio sí. Pero como en la isla había poca comida, se hicieron cada vez más pequeños.'), { who: 'guze' }),
    sh('side_elefantino', 3, 3.6, L3('Alla fine erano grandi più o meno come una capra.', 'Am Ende waren sie ungefähr so groß wie eine Ziege.', 'Al final eran más o menos como una cabra.'), { who: 'guze' }),
    sh('side_elefantino', 4, 4.2, L3('È vero, adesso lo vedo bene! Era solo la sua ombra a essere enorme.', 'Stimmt, jetzt sehe ich ihn richtig! Nur sein Schatten war so riesig.', 'Es verdad, ¡ahora lo veo bien! Lo único enorme era su sombra.'), { who: 'rider', p: { a: 0, b: 0.35, s: 0 } }),
    sh('side_elefantino', 4, 4, L3('Allora non devi avere paura. Dagli un po\' del tuo pane!', 'Dann brauchst du ja keine Angst zu haben. Gib ihm doch etwas von deinem Brot!', 'Entonces no tienes por qué tener miedo. ¡Dale un poco de tu pan!'), { who: 'guze', p: { a: 0.35, b: 0.65, s: 5 } }),
    sh('side_elefantino', 4, 4, L3('Gli piace! Credo che voglia farmi vedere l\'uscita.', 'Das schmeckt ihm! Ich glaube, er will mir den Weg nach draußen zeigen.', '¡Le gusta! Creo que quiere enseñarme la salida.'), { who: 'rider', p: { a: 0.65, b: 1, s: 10 } })
  ]);

  // ---- 7 · the lookout and his brother (after Ta' Qali in the rain)
  tale('side_fratello', 3, 'pioggia_ta_qali', L3('I due fratelli', 'Die zwei Brüder', 'Los dos hermanos'), [
    sh('side_fratello', 0, 4.6, L3('Vedi il faro laggiù? Una volta ci lavoravo con mio fratello.', 'Siehst du den Leuchtturm da unten? Dort habe ich früher mit meinem Bruder gearbeitet.', '¿Ves el faro de ahí abajo? Antes trabajaba allí con mi hermano.'), { who: 'gabbiere', card: { k: TALE, t: L3('I due fratelli', 'Die zwei Brüder', 'Los dos hermanos') }, p: { a: 0, b: 0.6, s: 0 } }),
    sh('side_fratello', 0, 3.6, L3('E allora perché adesso sei quassù, su questa nave volante?', 'Warum bist du dann jetzt hier oben auf diesem fliegenden Schiff?', '¿Y por qué estás ahora aquí arriba, en este barco volador?'), { who: 'rider', p: { a: 0.6, b: 1, s: 5.6 } }),
    sh('side_fratello', 1, 4.6, L3('È arrivata in piena notte e mi ha portato via. Mio fratello è rimasto da solo.', 'Es kam mitten in der Nacht und hat mich einfach mitgenommen. Mein Bruder ist allein zurückgeblieben.', 'Llegó en plena noche y se me llevó. Mi hermano se quedó solo.'), { who: 'gabbiere', shake: 0.25 }),
    sh('side_fratello', 2, 4.4, L3('Da allora guardo ogni sera con il cannocchiale, ma di solito vedo solo nuvole.', 'Seitdem schaue ich jeden Abend durch das Fernrohr, aber meistens sehe ich nur Wolken.', 'Desde entonces miro todas las noches por el catalejo, pero casi siempre veo solo nubes.'), { who: 'gabbiere' }),
    sh('side_fratello', 4, 4.2, L3('Guarda, stasera le nuvole si aprono! Laggiù c\'è qualcosa che lampeggia.', 'Schau mal, heute gehen die Wolken auf! Da unten blinkt doch etwas.', '¡Mira, hoy se abren las nubes! Ahí abajo hay algo que parpadea.'), { who: 'rider' }),
    sh('side_fratello', 5, 4.2, L3('Tre volte! È sempre stato il nostro segnale, vuol dire che lui mi vede.', 'Dreimal! Das war immer unser Zeichen, es heißt, dass er mich sieht.', '¡Tres veces! Siempre ha sido nuestra señal, significa que él me ve.'), { who: 'gabbiere' }),
    sh('side_fratello', 6, 4.2, L3('Allora mi sta ancora aspettando. Appena posso andarmene da qui, torno da lui.', 'Dann wartet er also immer noch auf mich. Sobald ich hier wegkann, fahre ich zu ihm.', 'Entonces todavía me está esperando. En cuanto pueda irme de aquí, vuelvo con él.'), { who: 'gabbiere' })
  ]);

  // ---- 8 · the flying pot (after the bridge of the Arca, before the low point)
  tale('side_pentola', 3, 'arca_ponte', L3('La pentola volante', 'Der fliegende Kochtopf', 'La olla voladora'), [
    sh('side_pentola', 5, 4.8, L3('Ġużè, il nostro campione è lassù su quella nave volante e di sicuro non mangia da ore!', 'Ġużè, unser Champion ist da oben auf dem fliegenden Schiff und hat bestimmt seit Stunden nichts gegessen!', 'Ġużè, nuestro campeón está ahí arriba, en ese barco volador, ¡y seguro que lleva horas sin comer!'), { who: 'nonna', card: { k: TALE, t: L3('La pentola volante', 'Der fliegende Kochtopf', 'La olla voladora') } }),
    sh('side_pentola', 1, 4.2, L3('Allora mandiamogli il tuo stuffat. Lego dodici palloncini alla pentola e siamo a posto.', 'Dann schicken wir doch deinen Eintopf nach oben. Ich binde einfach zwölf Ballons an den Topf.', 'Pues le mandamos tu estofado. Ato doce globos a la olla y listo.'), { who: 'guze', sfx: 'clank' }),
    sh('side_pentola', 0, 3.8, L3('Dici che regge? Mettici anche un cucchiaio, mi raccomando!', 'Meinst du, das hält? Leg auf jeden Fall noch einen Löffel dazu!', '¿Tú crees que aguantará? ¡No te olvides de poner una cuchara!'), { who: 'nonna' }),
    sh('side_pentola', 2, 4.4, L3('Hai visto che vola? Tra poco è sopra le nuvole.', 'Siehst du, er fliegt! Gleich ist er über den Wolken.', '¿Ves cómo vuela? Dentro de nada estará por encima de las nubes.'), { who: 'guze' }),
    sh('side_pentola', 3, 3.2, L3('Oh no, il gabbiano ci ha rubato il cucchiaio!', 'Oh nein, die Möwe hat uns den Löffel geklaut!', '¡Ay, no! ¡La gaviota nos ha robado la cuchara!'), { who: 'nonna' }),
    sh('side_pentola', 4, 4.2, L3('Nonna, è appena atterrata una pentola! Lo stuffat è freddo, ma è buonissimo.', 'Nonna, hier ist gerade ein Topf gelandet! Der Eintopf ist zwar kalt, aber er schmeckt wunderbar.', '¡Nonna, acaba de aterrizar una olla! El estofado está frío, pero riquísimo.'), { who: 'rider', p: { a: 0, b: 0.55, s: 0 } }),
    sh('side_pentola', 4, 4, L3('Mi fa piacere! Sul biglietto c\'è scritto anche di metterti la sciarpa.', 'Das freut mich! Auf dem Zettel steht noch, dass du dir bitte den Schal anziehen sollst.', '¡Me alegro! En la nota también dice que te pongas la bufanda.'), { who: 'nonna', p: { a: 0.55, b: 1, s: 6 } })
  ]);

  // ---- 9 · the old soup ladle: a present from the year 1565 (after Birgu 1565)
  tale('side_mestolo', 4, 'birgu_1565', L3('Il vecchio mestolo', 'Die alte Suppenkelle', 'El viejo cucharón'), [
    sh('side_mestolo', 0, 4.4, L3('Ma che profumo di zuppa! Chi è che cucina in mezzo alla guerra?', 'Hier riecht es ja nach Suppe! Wer kocht denn mitten im Krieg?', '¡Qué bien huele a sopa! ¿Quién cocina en plena guerra?'), { who: 'rider', card: { k: TALE, t: L3('Birgu, 1565', 'Birgu, 1565', 'Birgu, 1565') }, p: { a: 0, b: 0.5, s: 0 } }),
    sh('side_mestolo', 1, 3.8, L3('Io! Qui in strada hanno tutti fame, così ogni sera cucino per tutti.', 'Na, ich! Die ganze Straße hat Hunger, also koche ich jeden Abend für alle.', '¡Pues yo! Toda la calle tiene hambre, así que cada noche cocino para todos.'), { who: 'madre', p: { a: 0, b: 0.5, s: 0 } }),
    sh('side_mestolo', 2, 3.6, L3('Anche tu però sei magro magro. Siediti e mangia qualcosa, dai.', 'Du siehst aber auch ganz schön dünn aus. Setz dich hin und iss erst mal etwas.', 'Tú también estás muy flaco. Anda, siéntate y come algo.'), { who: 'madre' }),
    sh('side_mestolo', 3, 3.8, L3('Poi mi daresti una mano? Qualcuno deve girare la zuppa mentre io prendo i piatti.', 'Könntest du mir danach kurz helfen? Jemand muss die Suppe umrühren, während ich die Teller hole.', '¿Me echas una mano después? Alguien tiene que remover la sopa mientras traigo los platos.'), { who: 'madre' }),
    sh('side_mestolo', 1, 3.6, L3('Certo, volentieri. In due si fa molto prima!', 'Klar, das mache ich gern. Zu zweit geht es ja viel schneller.', 'Claro, con mucho gusto. ¡Entre dos se tarda mucho menos!'), { who: 'rider', p: { a: 0.5, b: 1, s: 5 } }),
    sh('side_mestolo', 3, 3.8, L3('Sai che ti dico? Il mestolo prendilo tu. Te lo regalo, tanto ne ho un altro.', 'Weißt du was, nimm die Kelle doch mit. Ich schenke sie dir, ich habe noch eine zweite.', '¿Sabes qué? Quédate con el cucharón. Te lo regalo, que tengo otro.'), { who: 'madre' }),
    sh('side_mestolo', 0, 3.8, L3('Grazie mille! Lo porto a Nonna, le piacerà di sicuro.', 'Vielen Dank! Die bringe ich Nonna mit, sie freut sich bestimmt.', '¡Muchas gracias! Se lo llevo a Nonna, seguro que le encanta.'), { who: 'rider', p: { a: 0.5, b: 1, s: 5 } }),
    sh('side_mestolo', 4, 3, L3('Ma dove l\'hai preso un mestolo così bello?', 'Wo hast du denn so eine schöne alte Kelle her?', '¿De dónde has sacado un cucharón tan bonito?'), { who: 'nonna', sfx: 'radio', p: { a: 0, b: 0.5, s: 0 } }),
    sh('side_mestolo', 4, 3.2, L3('Me l\'ha regalato una donna che cucina per tutti, proprio come te.', 'Die hat mir eine Frau geschenkt, die genauso gern für alle kocht wie du.', 'Me lo regaló una mujer que cocina para todos, igual que tú.'), { who: 'rider', p: { a: 0.5, b: 1, s: 4 } })
  ]);

  // ---- 10 · the Watchmaker as a boy (after the two clocks of Mosta; his name comes only in ora_zero)
  tale('side_orologiaio', 4, 'due_orologi', L3('Il bambino e l\'orologio', 'Der Junge und die Uhr', 'El niño y el reloj'), [
    sh('side_orologiaio', 0, 4.4, L3('Tesoro, ma perché questo Orologiaio ha fermato il tempo?', 'Schatz, warum hat dieser Uhrmacher eigentlich die Zeit angehalten?', 'Cariño, ¿y por qué ha parado el tiempo ese Relojero?'), { who: 'nonna', card: { cls: 'lt', k: TALE, t: L3('Il bambino e l\'orologio', 'Der Junge und die Uhr', 'El niño y el reloj') } }),
    sh('side_orologiaio', 1, 4.2, L3('È una storia di quando era bambino. Puliva ogni giorno l\'orologio della chiesa ed era sempre puntuale.', 'Das hat mit seiner Kindheit zu tun. Er hat jeden Tag die Kirchenuhr geputzt und war immer pünktlich.', 'Es por algo que le pasó de niño. Limpiaba cada día el reloj de la iglesia y siempre era puntual.'), { who: 'rider' }),
    sh('side_orologiaio', 2, 4.4, L3('Solo una volta è arrivato con un\'ora di ritardo, e la nave con sua madre era già partita.', 'Nur einmal kam er eine Stunde zu spät, und da war das Schiff mit seiner Mutter schon weg.', 'Solo una vez llegó una hora tarde, y el barco de su madre ya se había ido.'), { who: 'rider', p: { a: 0, b: 0.75, s: 0 } }),
    sh('side_orologiaio', 2, 3.6, L3('Oh, povero piccolo! Non ha potuto nemmeno salutarla?', 'Ach, der arme Junge! Konnte er sich nicht mal von ihr verabschieden?', '¡Ay, pobrecito! ¿Ni siquiera pudo despedirse de ella?'), { who: 'nonna', p: { a: 0.75, b: 1, s: 5.7 } }),
    sh('side_orologiaio', 3, 4.4, L3('No, e per questo voleva a tutti i costi riavere quell\'ora. Ha perfino costruito orologi che vanno all\'indietro.', 'Nein, deshalb wollte er diese eine Stunde unbedingt zurückhaben. Er hat sogar Uhren gebaut, die rückwärts laufen.', 'No, y por eso quería recuperar esa hora como fuera. Hasta construyó relojes que van hacia atrás.'), { who: 'rider' }),
    sh('side_orologiaio', 6, 4, L3('Quando ha visto che non funzionava, si è arrabbiato così tanto che ha fermato tutto.', 'Als das nicht geklappt hat, wurde er so wütend, dass er einfach alles angehalten hat.', 'Cuando vio que no funcionaba, se enfadó tanto que lo paró todo.'), { who: 'rider' }),
    sh('side_orologiaio', 5, 4.4, L3('Allora non sgridarlo quando lo incontri. Gli manca solo la sua mamma.', 'Dann schimpf nicht mit ihm, wenn du ihn triffst. Er vermisst doch einfach nur seine Mutter.', 'Entonces no le riñas cuando lo veas. Solo echa de menos a su madre.'), { who: 'nonna' })
  ]);

  // ---- cards among friends (once, when the café is opened again)
  tale('serata_nativos', 1, 'gzira', L3('Le carte del venerdì', 'Karten am Freitag', 'Las cartas del viernes'), [
    sh('side_sera', 0, 4.2, L3('Allora, chi perde stasera paga il caffè a tutti. Ci state?', 'Also, wer heute verliert, bezahlt den Kaffee für alle. Einverstanden?', 'A ver, quien pierda hoy paga el café de todos. ¿De acuerdo?'), { who: 'guze', card: { k: TALE, t: L3('Venerdì sera al Nativos', 'Freitagabend im Nativos', 'Viernes por la noche en Nativos') }, p: { a: 0, b: 0.5, s: 0, x: 'b' } }),
    sh('side_serata', 0, 3.8, L3('Per me va benissimo, oggi ho delle carte ottime!', 'Von mir aus gern, ich habe heute nämlich richtig gute Karten!', 'Por mí, encantada, ¡hoy tengo unas cartas buenísimas!'), { who: 'pescivendola' }),
    sh('side_serata', 1, 3.6, L3('Ci credo subito, il tuo gatto fa già le fusa.', 'Das glaube ich dir sofort, deine Katze schnurrt ja schon.', 'Te creo, tu gato ya está ronroneando.'), { who: 'pescatore' }),
    sh('side_serata', 2, 4, L3('Anche le mie sono ottime! Potete già ordinare il caffè.', 'Meine sind auch super! Ihr könnt den Kaffee ruhig schon mal bestellen.', '¡Las mías también son buenísimas! Ya podéis ir pidiendo el café.'), { who: 'corsaro' }),
    sh('side_serata', 3, 3.6, L3('Allora fammi vedere. Ma se non hai niente!', 'Dann zeig doch mal her. Du hast ja überhaupt nichts!', 'Pues enséñamelas. ¡Pero si no tienes nada!'), { who: 'pescivendola', p: { a: 0, b: 0.5, s: 0 } }),
    sh('side_serata', 3, 3.8, L3('E va bene, mi avete beccato! Vado a prendere quattro caffè.', 'Na gut, ihr habt mich erwischt! Dann hole ich uns eben vier Kaffee.', 'Vale, ¡me habéis pillado! Voy a por cuatro cafés.'), { who: 'corsaro', p: { a: 0.5, b: 1, s: 4 } }),
    sh('side_sera', 0, 4.4, L3('Campione, venerdì prossimo però giochi anche tu, così siamo in cinque!', 'Champion, nächsten Freitag spielst du aber mit, dann sind wir zu fünft!', 'Campeón, el viernes que viene juegas tú también, ¡así seremos cinco!'), { who: 'guze', p: { a: 0.5, b: 1, s: 4, x: 'b' } })
  ], 'cafe');

  // ---- bonus boss: Aaron, the driving instructor (level 'scuola_guida'). His catchphrase stays German in every language.
  var AARON = L3('Aaron, il maestro di guida', 'Aaron, der Fahrlehrer', 'Aaron, el profesor de autoescuela');
  tale('boss_aaron_intro', 1, 'scuola_guida', L3('Boss: Aaron, il maestro di guida', 'Boss: Aaron, der Fahrlehrer', 'Jefe: Aaron, el profesor de autoescuela'), [
    sh('side_aaron', 0, 4.4, L3('Domenica mattina. Aaron fa l\'esame di guida a tutta Malta.', 'Sonntagmorgen. Aaron nimmt ganz Malta die Fahrprüfung ab.', 'Domingo por la mañana. Aaron examina de conducir a toda Malta.'), { card: { t: L3('Autoscuola Aaron', 'Fahrschule Aaron', 'Autoescuela Aaron') }, p: { a: 0, b: 0.6 } }),
    sh('side_aaron', 1, 4.8, L3('Nonna: bocciata. Ġużè: bocciato. Anche la capra: bocciata!', 'Nonna: durchgefallen. Ġużè: durchgefallen. Sogar die Ziege: durchgefallen!', 'Nonna: suspendida. Ġużè: suspendido. ¡Hasta la cabra: suspendida!'), { sfx: 'clank' }),
    sh('side_aaron', 0, 3.8, L3('Nessuno ha controllato l\'angolo cieco! Nessuno!', 'Niemand hat den Schulterblick gemacht! Niemand!', '¡Nadie ha mirado el ángulo muerto! ¡Nadie!'), { who: 'boss', p: { a: 0.6, b: 1, s: 5 } }),
    sh('side_aaron', 3, 4.4, L3('Poi borbotta: «Ich will mausen!» Vuole dire: «Voglio rubare il formaggio!»', 'Dann murmelt er: „Ich will mausen!“ Er meint: Er will Käse klauen.', 'Luego murmura: «Ich will mausen!» Quiere decir: «¡Quiero robar queso!»'), {}),
    sh('side_aaron', 13, 2.2, null, {}),
    sh('side_aaron', 4, 4.4, L3('Il prossimo! Cintura, specchietti, casco… e controlla l\'angolo cieco!', 'Der Nächste! Gurt, Spiegel, Helm … und Schulterblick!', '¡El siguiente! Cinturón, espejos, casco… ¡y mira el ángulo muerto!'), { who: 'boss', sfx: 'horn', shake: 0.5, card: { k: L3('MINI-BOSS', 'MINI-BOSS', 'MINI-JEFE'), t: AARON } })
  ], 'boss');
  tale('boss_aaron_defeat', 1, 'scuola_guida', L3('Vittoria: Aaron, il maestro di guida', 'Sieg: Aaron, der Fahrlehrer', 'Victoria: Aaron, el profesor de autoescuela'), [
    sh('side_aaron', 5, 4.2, L3('Il topo gigante si sgonfia come un vecchio pallone.', 'Die Riesenmaus schrumpft wie ein alter Luftballon.', 'El ratón gigante se desinfla como un globo viejo.'), { at: [{ t: 0.9, shake: 0.6, sfx: 'explode' }] }),
    sh('side_aaron', 6, 4.6, L3('Aaron è di nuovo piccolo. Si siede dentro un formaggio e mette in ordine i baffi.', 'Aaron ist wieder klein. Er setzt sich in einen Käse und kämmt seinen Schnurrbart.', 'Aaron vuelve a ser pequeño. Se sienta dentro de un queso y se peina el bigote.'), { p: { a: 0, b: 0.6 } }),
    sh('side_aaron', 7, 4, L3('Va bene, hai controllato l\'angolo cieco. Promosso!', 'Na gut, du hast den Schulterblick gemacht. Bestanden!', 'Vale, has mirado el ángulo muerto. ¡Aprobado!'), { who: 'boss', card: { t: L3('VITTORIA!', 'SIEG!', '¡VICTORIA!'), s: AARON } }),
    sh('side_aaron', 6, 5, L3('E poi, piano piano: «Ich will… noch ein bisschen mausen». Ancora un po\' di formaggio!', 'Und dann, ganz leise: „Ich will … noch ein bisschen mausen.“', 'Y luego, muy bajito: «Ich will… noch ein bisschen mausen». ¡Un poquito más de queso!'), { p: { a: 0.6, b: 1, s: 5 } })
  ], 'boss');
  // once, as a guest in the café
  tale('aaron_cafe', 1, 'scuola_guida', L3('Un cliente difficile', 'Ein schwieriger Gast', 'Un cliente difícil'), [
    sh('side_sera', 0, 4, L3('Dai, andiamo a prendere un caffè al Nativos!', 'Komm, wir trinken im Nativos noch schnell einen Kaffee!', '¡Venga, vamos a tomar un café al Nativos!'), { who: 'guze', p: { x: 'b' } }),
    sh('side_aaron', 9, 4, L3('Guarda, c\'è Aaron, il maestro di guida! Oggi è il suo giorno libero?', 'Schau mal, da ist ja Aaron, der Fahrlehrer! Hat der heute etwa frei?', 'Mira, ¡ahí está Aaron, el profesor de autoescuela! ¿Hoy tiene el día libre?'), { who: 'guze', p: { a: 0, b: 0.6, s: 0 } }),
    sh('side_aaron', 10, 4.2, L3('Questa tazza è parcheggiata male! È a venti centimetri dal piattino.', 'Diese Tasse ist falsch geparkt! Sie steht zwanzig Zentimeter neben der Untertasse.', '¡Esta taza está mal aparcada! Está a veinte centímetros del platillo.'), { who: 'aaron', sfx: 'clank' }),
    sh('side_aaron', 14, 4.2, L3('Con te sono stato bocciato undici volte! Undici!', 'Bei dir bin ich elfmal durch die Prüfung gefallen! Elfmal!', '¡Contigo suspendí once veces! ¡Once!'), { who: 'guze' }),
    sh('side_aaron', 9, 4.4, L3('Non te la prendere, anch\'io sono stato bocciato undici volte.', 'Mach dir nichts draus, ich bin damals auch elfmal durchgefallen.', 'No te preocupes, a mí también me suspendieron once veces.'), { who: 'aaron', p: { a: 0.6, b: 1, s: 5 } }),
    sh('side_aaron', 11, 3, null, {  }),
    sh('side_aaron', 12, 4.6, L3('Ma dov\'è finita la mia torta al formaggio? Aaron, come mai sei così silenzioso?', 'Wo ist denn mein Käsekuchen geblieben? Aaron, warum bist du auf einmal so still?', '¿Dónde está mi tarta de queso? Aaron, ¿por qué estás tan callado de repente?'), { who: 'nonna' })
  ], 'cafe');
  // ---- bonus boss: Francesco, the language teacher (level 'aula_francesco'). He teaches the language the player is learning.
  // byLearn: a text whose content depends on settings.learn at the moment it is read (getters, so never copy it with JSON).
  function learn() { var l = RB.save && RB.save.settings && RB.save.settings.learn; return l === 'de' || l === 'es' ? l : 'it'; }
  function byLearn(it, de, es) { var by = { it: it, de: de, es: es }, o = {}; ['it', 'de', 'es'].forEach(function (k) { Object.defineProperty(o, k, { enumerable: true, get: function () { return by[learn()][k]; } }); }); return o; }
  var FRA = byLearn(L3('Francesco, il prof d\'italiano', 'Francesco, der Italienischlehrer', 'Francesco, el profesor de italiano'), L3('Francesco, il prof di tedesco', 'Francesco, der Deutschlehrer', 'Francesco, el profesor de alemán'), L3('Francesco, il prof di spagnolo', 'Francesco, der Spanischlehrer', 'Francesco, el profesor de español'));
  tale('boss_francesco_intro', 1, 'aula_francesco', L3('Boss: Francesco', 'Boss: Francesco', 'Jefe: Francesco'), [
    sh('side_francesco', 0, 5, L3('Nella vecchia scuola c\'è ancora una luce. Qualcuno scrive con la penna rossa.', 'In der alten Schule brennt noch Licht. Jemand schreibt mit einem roten Stift.', 'En la vieja escuela todavía hay una luz. Alguien escribe con un bolígrafo rojo.'), { card: { t: L3('La scuola di Francesco', 'Francescos Schule', 'La escuela de Francesco') }, p: { a: 0, b: 0.6 } }),
    sh('side_francesco', 1, 5, L3('È una lettera d\'amore di Ġużè per Nonna. Francesco ha corretto tutto.', 'Es ist ein Liebesbrief von Ġużè an Nonna. Francesco hat alles korrigiert.', 'Es una carta de amor de Ġużè para Nonna. Francesco lo ha corregido todo.'), { sfx: 'clank' }),
    sh('side_francesco', 2, 4.4, byLearn(
      L3('«La mio vita»? No! Si dice «la mia vita»!', '„La mio vita“? Nein! Es heißt „la mia vita“, mein Leben!', '¿«La mio vita»? ¡No! Se dice «la mia vita», ¡mi vida!'),
      L3('«Meine Leben»? No! Si dice «mein Leben», la mia vita!', '„Meine Leben“? Nein! Es heißt „mein Leben“!', '¿«Meine Leben»? ¡No! Se dice «mein Leben», ¡mi vida!'),
      L3('«Tú es mi vida»? No! Si dice «tú eres mi vida»!', '„Tú es mi vida“? Nein! Es heißt „tú eres mi vida“!', '¿«Tú es mi vida»? ¡No! ¡Se dice «tú eres mi vida»!')), { who: 'boss' }),
    sh('side_francesco', 0, 3.6, L3('Ma l\'amore non è un compito in classe!', 'Aber die Liebe ist doch keine Klassenarbeit!', '¡Pero el amor no es un examen!'), { who: 'guze', p: { a: 0.6, b: 1, s: 5 } }),
    sh('side_francesco', 4, 4.2, L3('Tutto è un compito in classe! Vieni alla lavagna. Interrogazione!', 'Alles ist eine Klassenarbeit! Komm an die Tafel. Mündliche Prüfung!', '¡Todo es un examen! Sal a la pizarra. ¡Examen oral!'), { who: 'boss', shake: 0.5, sfx: 'horn', card: { k: L3('MINI-BOSS', 'MINI-BOSS', 'MINI-JEFE'), t: 'FRANCESCO', s: FRA } })
  ], 'boss');
  tale('boss_francesco_defeat', 1, 'aula_francesco', L3('Vittoria: Francesco', 'Sieg: Francesco', 'Victoria: Francesco'), [
    sh('side_francesco', 0, 2.8, null, { p: { a: 0.4, b: 0.8, s: 3 } }),
    sh('side_francesco', 5, 4.6, L3('I fogli volano via. Restano un uomo, una sciarpa e un caffè ancora caldo.', 'Die Blätter fliegen weg. Es bleiben ein Mann, ein Schal und ein noch warmer Kaffee.', 'Los papeles se van volando. Quedan un hombre, una bufanda y un café todavía caliente.'), { at: [{ t: 0.9, shake: 0.5, sfx: 'explode' }], p: { a: 0, b: 0.75 } }),
    sh('side_francesco', 6, 4, L3('Ecco il tuo voto: dieci e lode. Non lo scrivo spesso.', 'Hier ist deine Note: eine Eins mit Sternchen. Das schreibe ich nicht oft.', 'Aquí está tu nota: un diez, matrícula de honor. No la pongo a menudo.'), { who: 'boss', sfx: 'clank' }),
    sh('side_francesco', 5, 4.8, L3('Sai, da ragazzo ero un disastro con le lingue. Avevo sempre paura di sbagliare.', 'Weißt du, als Junge war ich in Sprachen eine Katastrophe. Ich hatte immer Angst vor Fehlern.', '¿Sabes? De joven era un desastre con los idiomas. Siempre tenía miedo de equivocarme.'), { who: 'boss', p: { a: 0.75, b: 1, s: 5 } }),
    sh('side_francesco', 8, 5.4, L3('Poi prende la lettera di Ġużè e scrive una sola parola: «Bellissima».', 'Dann nimmt er Ġużès Brief und schreibt nur ein Wort: „Wunderschön.“', 'Luego toma la carta de Ġużè y escribe una sola palabra: «Preciosa».'), { card: { t: L3('VITTORIA!', 'SIEG!', '¡VICTORIA!'), s: FRA } })
  ], 'boss');
  // once, as a guest in the café
  tale('francesco_cafe', 1, 'aula_francesco', L3('Il menù corretto', 'Die korrigierte Speisekarte', 'El menú corregido'), [
    sh('side_sera', 0, 4, L3('Buonasera, che cosa Le porto?', 'Guten Abend, was darf ich Ihnen bringen?', 'Buenas noches, ¿qué le pongo?'), { who: 'cameriere', p: { x: 'b' } }),
    sh('side_francesco', 9, 4.4, L3('Un espresso, per favore. Oggi è il mio giorno libero e non correggo niente.', 'Einen Espresso, bitte. Heute habe ich frei und korrigiere mal gar nichts.', 'Un expreso, por favor. Hoy es mi día libre y no voy a corregir nada.'), { who: 'francesco', p: { a: 0, b: 0.6, s: 0 } }),
    sh('side_francesco', 10, 4.6, byLearn(
      L3('Un momento, qui c\'è scritto «due caffès»! Si dice «due caffè», senza la esse!', 'Moment mal, hier steht „due caffès“! Es heißt doch „due caffè“, ohne s!', 'Un momento, ¡aquí pone «due caffès»! Se dice «due caffè», ¡sin ese!'),
      L3('Un momento, qui c\'è scritto «das Kuchen»! In tedesco si dice «der Kuchen»!', 'Moment mal, hier steht „das Kuchen“! Es heißt doch „der Kuchen“!', 'Un momento, ¡aquí pone «das Kuchen»! En alemán se dice «der Kuchen»!'),
      L3('Un momento, qui c\'è scritto «dos café»! Si dice «dos cafés», con la esse!', 'Moment mal, hier steht „dos café“! Es heißt doch „dos cafés“, mit s!', 'Un momento, ¡aquí pone «dos café»! Se dice «dos cafés», ¡con ese!')), { who: 'francesco', sfx: 'clank' }),
    sh('side_francesco', 11, 4, L3('Grazie, lo cambio subito. Posso correggere anche il Suo conto?', 'Danke, das ändere ich gleich. Darf ich Ihre Rechnung dann auch korrigieren?', 'Gracias, ahora mismo lo cambio. ¿Puedo corregir también su cuenta?'), { who: 'cameriere' }),
    sh('side_francesco', 9, 3.2, L3('Certo, c\'è qualcosa che non va?', 'Natürlich, stimmt denn etwas nicht?', 'Claro, ¿hay algo que no esté bien?'), { who: 'francesco', p: { a: 0.6, b: 1, s: 5 } }),
    sh('side_francesco', 12, 4.6, L3('Beh, gli espressi erano tre, non due.', 'Na ja, Sie hatten drei Espressi und nicht zwei.', 'Bueno, es que han sido tres expresos, no dos.'), { who: 'cameriere' })
  ], 'cafe');
  // MEET:BEGIN the people of the places on the map (js/places.js): each one stops the rider once, half-way along one of the first stages
  tale('meet_officina', 1, 'sliema', L3('L\'officina di Ġużè', 'Ġużès Werkstatt', 'El taller de Ġużè'), [
    sh('meet', 0, 3.6, L3('Ehi, fermati! Sono io, Ġużè!', 'He, halt mal an! Ich bin\'s, Ġużè!', '¡Eh, para! ¡Soy yo, Ġużè!'), { who: 'guze', card: { k: TALE, t: L3('L\'officina di Ġużè', 'Ġużès Werkstatt', 'El taller de Ġużè') } }),
    sh('meet', 1, 3.8, L3('Ġużè, quello della radio! Che bello vederti finalmente di persona!', 'Ġużè vom Funk! Schön, dich endlich mal zu sehen!', '¡Ġużè, el de la radio! ¡Qué bien verte por fin!'), { who: 'rider' }),
    sh('meet', 2, 4.2, L3('Fammi vedere la bici. Oddio, le gomme sono già tutte consumate!', 'Zeig mal dein Fahrrad. Oje, die Reifen sind ja schon ganz abgefahren!', 'Déjame ver tu bici. ¡Madre mía, las ruedas ya están gastadísimas!'), { who: 'guze' }),
    sh('meet', 3, 3.4, L3('Lo so, ma non ho i soldi per comprarne di nuove.', 'Ich weiß, aber ich habe kein Geld für neue.', 'Ya lo sé, pero no tengo dinero para unas nuevas.'), { who: 'rider' }),
    sh('meet', 4, 5.2, L3('Non ti servono soldi! Per strada trovi tanti rottami. Portali da me: io ti riparo la bici e ci monto pezzi nuovi.', 'Geld brauchst du nicht! Unterwegs liegt überall Schrott. Bring ihn mir, dann repariere ich dein Fahrrad und baue dir neue Teile ein.', '¡No te hace falta dinero! Por el camino hay chatarra por todas partes. Tráemela, y yo te arreglo la bici y le pongo piezas nuevas.'), { who: 'guze' }),
    sh('meet', 5, 3, L3('Ottimo! Dov\'è la tua officina?', 'Super! Wo ist denn deine Werkstatt?', '¡Genial! ¿Dónde está tu taller?'), { who: 'rider' }),
    sh('meet', 6, 5, L3('A Żebbuġ, te l\'ho segnata sulla mappa. Fai attenzione, però: lungo la strada i corsari rubano volentieri i rottami!', 'In Żebbuġ, ich habe sie dir auf der Karte eingezeichnet. Pass aber auf, auf dem Weg dorthin klauen die Korsaren gern Schrott!', 'En Żebbuġ, te lo he marcado en el mapa. ¡Pero ten cuidado, por el camino a los corsarios les gusta robar chatarra!'), { who: 'guze' })
  ]);
  tale('meet_biblioteca', 1, 'valletta', L3('La tessera della biblioteca', 'Der Bibliotheksausweis', 'El carné de la biblioteca'), [
    sh('meet', 0, 3.8, L3('Aspetti, per favore! Ha dimenticato una cosa!', 'Warten Sie bitte! Sie haben etwas vergessen!', '¡Espere, por favor! ¡Se le ha olvidado una cosa!'), { who: 'melita', card: { k: TALE, t: L3('La tessera della biblioteca', 'Der Bibliotheksausweis', 'El carné de la biblioteca') } }),
    sh('meet', 1, 3.8, L3('Signora Melita! È venuta di corsa fin qui?', 'Frau Melita! Sind Sie mir etwa bis hierher nachgelaufen?', '¡Señora Melita! ¿Ha venido corriendo hasta aquí?'), { who: 'rider' }),
    sh('meet', 2, 4.6, L3('Sì, e adesso non ho più fiato! Ecco, questa è la Sua tessera della biblioteca.', 'Ja, und jetzt bin ich ganz außer Atem! Hier, das ist Ihr Bibliotheksausweis.', 'Sí, ¡y ahora me he quedado sin aliento! Tenga, este es su carné de la biblioteca.'), { who: 'melita' }),
    sh('meet', 3, 3.2, L3('Grazie! Che cosa posso farci?', 'Danke! Was kann ich denn damit machen?', '¡Gracias! ¿Qué puedo hacer con él?'), { who: 'rider' }),
    sh('meet', 4, 5.4, L3('Può venire da noi quando vuole. In ogni viaggio fa esperienza, e con quella da noi può imparare cose nuove.', 'Sie können jederzeit zu uns kommen. Auf jeder Fahrt sammeln Sie Erfahrung, und damit können Sie bei uns etwas Neues lernen.', 'Puede venir cuando quiera. En cada viaje gana experiencia, y con ella puede aprender cosas nuevas en la biblioteca.'), { who: 'melita' }),
    sh('meet', 5, 3, L3('Per esempio saltare meglio?', 'Zum Beispiel, besser zu springen?', '¿Por ejemplo, a saltar mejor?'), { who: 'rider' }),
    sh('meet', 6, 4.6, L3('Esatto! Nella nostra sala grande c\'è un albero con tutto quello che può imparare.', 'Genau! In unserem großen Saal steht ein Baum mit allem, was Sie lernen können.', '¡Exacto! En nuestra sala grande hay un árbol con todo lo que puede aprender.'), { who: 'melita' })
  ]);
  tale('meet_frutti', 1, 'st_julians', L3('L\'asino del fruttivendolo', 'Der Esel des Obsthändlers', 'El burro del frutero'), [
    sh('meet', 0, 4.4, L3('Fermati, per favore! Il mio asino è in mezzo alla strada e non vuole più camminare.', 'Halt, bitte! Mein Esel steht mitten auf der Straße und will nicht mehr weiter.', '¡Para, por favor! Mi burro está en medio de la carretera y no quiere seguir.'), { who: 'frutt', card: { k: TALE, t: L3('L\'asino del fruttivendolo', 'Der Esel des Obsthändlers', 'El burro del frutero') } }),
    sh('meet', 1, 3.8, L3('Poverino! Forse ha fame. Non ha una carota per lui?', 'Der Arme! Vielleicht hat er Hunger. Haben Sie keine Karotte für ihn?', '¡Pobrecito! A lo mejor tiene hambre. ¿No tiene una zanahoria para él?'), { who: 'rider' }),
    sh('meet', 2, 4.2, L3('Buona idea! Guarda, la mangia subito e cammina di nuovo!', 'Gute Idee! Schau, er frisst sie sofort und läuft wieder!', '¡Buena idea! Mira, se la come enseguida y ya camina otra vez.'), { who: 'frutt' }),
    sh('meet', 3, 5.6, L3('Grazie mille! Ho un negozio di frutta a Sliema. Vieni a trovarmi: se mi dici come si chiamano i frutti, te ne regalo qualcuno.', 'Vielen Dank! Ich habe einen Obstladen in Sliema. Komm mich besuchen! Wenn du mir sagst, wie die Früchte heißen, schenke ich dir welche.', '¡Muchas gracias! Tengo una frutería en Sliema. ¡Ven a verme! Si me dices cómo se llaman las frutas, te regalo algunas.'), { who: 'frutt' }),
    sh('meet', 4, 3.6, L3('Volentieri! Nonna Carmela può metterli nel suo stuffat.', 'Sehr gern! Nonna Carmela kann sie dann in ihren Eintopf tun.', '¡Encantado! Nonna Carmela puede echarlas en su estofado.'), { who: 'rider' }),
    sh('meet', 5, 5, L3('Esatto! Per una porzione le servono tre frutti. Se la mangi durante il viaggio, hai subito più forza!', 'Genau! Für eine Portion braucht sie drei Früchte. Wenn du sie unterwegs isst, hast du gleich wieder mehr Kraft!', '¡Exacto! Para una ración necesita tres frutas. Si te la comes por el camino, ¡enseguida tienes más fuerza!'), { who: 'frutt' })
  ]);
  tale('meet_cafe', 1, 'mdina', L3('Un caffè per strada', 'Ein Kaffee unterwegs', 'Un café por el camino'), [
    sh('meet', 0, 3.8, L3('Buonasera! Vuole un caffè? Ne ho fatto uno di troppo.', 'Guten Abend! Möchten Sie einen Kaffee? Ich habe einen zu viel gemacht.', '¡Buenas tardes! ¿Quiere un café? He hecho uno de más.'), { who: 'cameriere', card: { k: TALE, t: L3('Un caffè per strada', 'Ein Kaffee unterwegs', 'Un café por el camino') } }),
    sh('meet', 1, 4, L3('Sì, grazie, ne ho proprio bisogno! Che cosa ci fa qui a quest\'ora?', 'Ja, danke, den kann ich gut gebrauchen! Was machen Sie denn so spät noch hier?', 'Sí, gracias, ¡me hace mucha falta! ¿Qué hace aquí tan tarde?'), { who: 'rider' }),
    sh('meet', 2, 5, L3('Ogni sera porto il caffè al custode della porta. Di solito, però, lavoro al Nativos, a Gżira.', 'Ich bringe jeden Abend dem Wächter am Tor seinen Kaffee. Normalerweise arbeite ich aber im Nativos in Gżira.', 'Todas las tardes le llevo el café al guardián de la puerta. Normalmente trabajo en el Nativos, en Gżira.'), { who: 'cameriere' }),
    sh('meet', 3, 3.4, L3('Mmh, che buono! Il Nativos è un bar?', 'Mmh, ist der lecker! Ist das Nativos ein Café?', 'Mmm, ¡qué rico! ¿El Nativos es una cafetería?'), { who: 'rider' }),
    sh('meet', 4, 5, L3('Sì, è al numero 6. Da noi può riposarsi, ascoltare musica e fare qualche piccolo gioco.', 'Ja, bei der Hausnummer 6. Bei uns können Sie sich ausruhen, Musik hören und kleine Spiele spielen.', 'Sí, está en el número 6. Allí puede descansar, escuchar música y jugar a pequeños juegos.'), { who: 'cameriere' }),
    sh('meet', 5, 3, L3('Che bello! Allora ci passo presto.', 'Das klingt schön! Dann komme ich bald mal vorbei.', '¡Qué bien! Entonces me paso pronto.'), { who: 'rider' })
  ]);
  // MEET:END
  LIST.forEach(function (s) { if (/^boss_aaron/.test(s.id)) s.boss = 'boss_aaron'; if (/^boss_francesco/.test(s.id)) s.boss = 'boss_francesco'; if (/^(aaron|francesco)_cafe$/.test(s.id)) s.trigger = 'cafe'; if (/^meet_/.test(s.id)) s.trigger = 'road'; if (s.id === 'serata_nativos') s.trigger = 'cafe'; });

  // ---- the score: mood of every shot; hit = accent exactly on the cut INTO the shot ('n:kind[:riser seconds]')
  function score(id, moods, hits) { LIST.forEach(function (s) { if (s.id !== id) return; moods.split(' ').forEach(function (m, i) { if (s.shots[i]) s.shots[i].score = m; }); (hits ? hits.split(' ') : []).forEach(function (h) { h = h.split(':'); var q = s.shots[+h[0]]; if (q) { q.hit = h[1]; if (h[2]) q.rise = +h[2]; } }); }); }
  score('side_radio', 'mystery home home home home home home', '0:windgust');
  score('side_capitano', 'dread grief wonder grief grief march home', '0:title 5:braam:2');
  score('side_seme', 'nonna nonna nonna nonna silence nonna nonna');
  score('side_sera', 'home home grief silence home home home home wonder', '0:windgust 3:smash');
  score('side_biglietto', 'wonder wonder wonder chase comic home home');
  score('side_elefantino', 'silence wonder wonder comic comic home home home', '1:boom');
  score('side_fratello', 'wonder wonder dread grief mystery wonder home', '0:title 2:braam:2');
  score('side_pentola', 'wonder comic comic wonder comic home home', '0:subdrop');
  score('side_mestolo', 'dread home home home home home wonder home home', '0:drumroll');
  score('side_orologiaio', 'time time grief grief time dread grief', '0:title 5:braam:2');
  score('serata_nativos', 'home home comic comic comic home home');
  score('boss_aaron_intro', 'comic comic comic silence silence comic', '4:heartbeat 5:braam:1');
  score('boss_aaron_defeat', 'comic comic triumph comic', '0:boom 2:title:2');
  score('aaron_cafe', 'home comic comic comic comic silence comic');
  score('boss_francesco_intro', 'mystery dread march silence march', '1:drumroll 2:choirshout:2 4:braam');
  score('boss_francesco_defeat', 'silence triumph triumph grief home', '1:boom 2:title:2');
  score('francesco_cafe', 'home home comic silence comic comic', '2:metal');

  // ---- the camera (w4/SHOTS.md): 'size frame angle focus move: why' per shot, split by |. The camera path follows from move;
  // zoom is a snap onto (x, y) after a still beat, given as zoom@time,x,y,scale
  var CAM = { 'static': [0, 0, 1.02, 0, 0, 1.02], hand: [0, 0, 1.03, 0, 0, 1.03], zoom: [0, 0, 1, 0, 0, 1], push: [0, 0, 1, 0, 0, 1.08], pull: [0, 0, 1.08, 0, 0, 1], pan: [-26, 0, 1.06, 26, 0, 1.06], track: [-26, 0, 1.06, 26, 0, 1.06], crab: [34, 0, 1.08, -34, 0, 1.08],
    tiltup: [0, 26, 1.1, 0, -26, 1.1], tiltdown: [0, -26, 1.1, 0, 26, 1.1], crane: [0, 24, 1.09, 0, -6, 1.01], drone: [-24, 10, 1.02, 24, -10, 1.08] };
  function look(id, txt) {
    LIST.forEach(function (s) { if (s.id !== id) return; txt.split('|').forEach(function (q, i) {
      var h = q.split(':'), f = h[0].trim().split(/ +/), m = f[4].split('@'), z = s.shots[i]; if (!z) return;
      z.size = f[0]; z.frame = f[1]; z.angle = f[2]; z.focus = f[3]; z.move = m[0]; z.why = (h[1] || '').trim(); z.cam = CAM[m[0]].slice();
      if (m[1]) { m = m[1].split(','); z.p.snap = { t: +m[0], x: +m[1], y: +m[2], k: +m[3], d: +m[4] || 0.06, ox: +m[5] || 0 }; }
      if (z.angle === 'low' && z.size !== 'ews') z.p.low = 1;
    }); });
  }
  look('side_radio', 'ews single eye deep push: a boy in the rain | fs two eye deep static: at the door | ews single eye deep static: the broken moped | ecu insert eye shallow static: he repairs it | cu single eye shallow static: music again | ews single eye deep pull: one lit window | ews single eye deep static: every friday');
  look('side_seme', 'ews single eye deep pan: a sailor at sea | ecu insert eye shallow static: the seed | ws three eye deep static: he plants it, they laugh | ws single eye deep static: the tree is tall | ecu insert low shallow tiltup: the first fruit | ews single eye deep static: the tree without him | fs single eye deep pull: a plate for him');
  look('side_sera', 'ews single eye deep push: the café at night | ms two eye deep static: the broken promise | ms two eye deep static: why | ws single eye soft static: lights out | cu two eye shallow static: he says sorry | cu two eye shallow static: peace | ews single high deep static: candles in the street | ms dirty eye shallow pan: they join in | ews single high deep crane: the whole street sings');
  look('side_capitano', 'ews single low deep tiltup: people at the harbour | ecu insert eye shallow static: nearly empty | ews single high deep track: the way home | mws single eye deep static: he waits | cu single eye shallow static: he is hurt | ws insert low deep static: his flag | ws insert low deep static: I will thank him');
  look('side_biglietto', 'ecu insert eye shallow static: the ticket you found | ews single eye deep static: the last train | ews single eye deep static: whose was it | ws single eye deep static: too late | fs single eye deep static: into the wall | fs two eye deep static: she meets him | ews single eye deep static: you bring it back');
  look('side_elefantino', 'ews single low deep tiltup: a giant shadow | ws dirty ground deep static: big elephants | ws dirty ground deep static: how big | ws three eye deep static: smaller and smaller | fs two eye deep static: as small as a goat | ws two eye deep static: it is small | ws two eye deep static: bread | ws two eye deep static: the way out');
  look('side_fratello', 'ews two eye deep static: brothers and light | ews two eye deep static: why up here | ews two low deep static: taken away | cu single eye shallow static: he searches | ws single high deep push: the clouds open | ews single high deep static: three flashes | cu single eye shallow static: he is happy');
  look('side_pentola', 'ews single low deep push: a ship over the desert | fs two eye deep static: the plan | mcu single eye shallow static: and a spoon | ews single eye deep drone: up into the sky | ms single eye deep static: the thief | ws single eye deep static: a pot has landed | ws single eye deep static: the note');
  look('side_mestolo', 'ews single low deep static: war in Birgu | ws three eye deep static: she cooks for all | cu single eye shallow static: sit and eat | ecu insert eye shallow static: will you help | ws three eye deep static: he helps | ecu insert eye shallow static: the present | ews single low deep static: on the road again | mws single eye deep static: Nonna likes it | mws single eye deep static: from whom');
  look('side_orologiaio', 'ews single low deep crane: boy and church clock | ecu insert eye deep static: always on time | ews single eye deep static: the ship has left | ews single eye deep static: no goodbye | fs single eye deep push: a clock that runs backwards | cu single low shallow static: he is angry | ews single high deep pull: time stands still');
  look('serata_nativos', 'ews single eye deep push: light in the café | ws three eye deep static: four friends | ecu insert eye shallow static: good cards | cu single eye shallow static: bad cards, big smile | ws three eye deep static: he has nothing | ws three eye deep static: he pays | ews single eye deep static: you are invited');
  look('boss_aaron_intro', 'ews single eye deep static: the whole island queues | ms three eye deep static: stamp, stamp, stamp | ews single eye deep static: he shouts over the queue | mcu single eye shallow static: his wish | ecu single eye shallow zoom@0.5,0.5,0.5,1.35: something red wakes | ws single low deep push: the exam begins');
  look('boss_aaron_defeat', 'ws two eye deep static: the air goes out | ws single eye deep static: dignity in cheese | ecu insert eye shallow static: passed at last | ws single eye deep static: he never learns');
  look('aaron_cafe', 'ews single eye deep push: light in the café | ws three eye deep static: the new guest | ms single eye deep static: a badly parked cup | mcu single eye shallow static: eleven times | ws three eye deep static: me too | ecu insert eye shallow static: the tail | cu two eye shallow static: full cheeks');
  look('boss_francesco_intro', 'ews single low deep static: one lit window | ecu insert high shallow static: love with corrections | cu single low deep push: the voice of rules | ews single low deep static: a small protest | ws single low deep tiltup: the desk is a stage');
  look('boss_francesco_defeat', 'ews single low deep push: the school is quiet again | ws two eye deep static: paper falls, silence | ecu insert high shallow static: the rare mark | ws two eye deep static: he tells the truth | ecu insert high shallow static: one kind word');
  look('francesco_cafe', 'ews single eye deep push: light in the café | ws three eye deep static: a day off | ecu insert eye shallow static: a mistake in the menu | cu single eye shallow static: the bill | ws three eye deep static: what is wrong | mcu two eye shallow static: corrected by a waiter');

  // ---- the film (w4/CINEMA.md): what the eye is on in the first and the last picture. x, y, s = share of the picture (16:9)
  function ends(id, a, b) {
    function q(v) { return { shape: v[0], x: v[1], y: v[2], s: v[3], colour: v[4], sound: v[5] }; }
    LIST.forEach(function (s) { if (s.id !== id) return; var l = s.shots[s.shots.length - 1]; s.shots[0]['in'] = q(a); l.out = q(b); l.d += 0.8; });      // the last picture stands still a little longer
  }
  ends('side_radio', ['door', 0.77, 0.72, 0.14, '#ffd050', 'rain'], ['window', 0.61, 0.70, 0.11, '#ffb850', 'radio']);
  ends('side_capitano', ['crowd', 0.24, 0.80, 0.05, '#c89858', 'sea'], ['sun', 0.70, 0.65, 0.21, '#fff08a', 'sea']);
  ends('side_seme', ['sun', 0.70, 0.56, 0.12, '#fff4d0', 'sea'], ['plate', 0.25, 0.78, 0.04, '#e9dfcb', 'kitchen']);
  ends('side_sera', ['window', 0.68, 0.68, 0.13, '#ffe070', 'wind'], ['window', 0.68, 0.68, 0.13, '#ffe070', 'singing']);
  ends('side_biglietto', ['sun', 0.18, 0.46, 0.40, '#fff0c0', 'train'], ['lamp', 0.61, 0.52, 0.08, '#e8faff', 'train']);
  ends('side_elefantino', ['lamp', 0.21, 0.81, 0.05, '#fff0c0', 'cave'], ['elephant', 0.36, 0.78, 0.13, '#f0c890', 'cave']);
  ends('side_fratello', ['lamp', 0.22, 0.39, 0.05, '#fff6d8', 'sea'], ['face', 0.42, 0.50, 0.50, '#b8805a', 'wind']);
  ends('side_pentola', ['ship', 0.46, 0.26, 0.45, '#0b0910', 'wind'], ['pot', 0.36, 0.75, 0.06, '#8a3a22', 'wind']);
  ends('side_mestolo', ['fire', 0.45, 0.34, 0.04, '#ffb040', 'fire'], ['pot', 0.42, 0.76, 0.12, '#8a3a22', 'radio']);
  ends('side_orologiaio', ['clock', 0.62, 0.46, 0.90, '#ffe6a0', 'tick'], ['sun', 0.70, 0.62, 0.10, '#fff0d0', 'tick']);
  ends('serata_nativos', ['window', 0.68, 0.68, 0.13, '#ffe070', 'wind'], ['lamp', 0.46, 0.26, 0.05, '#ffe7b0', 'cafe']);
  ends('boss_aaron_intro', ['sun', 0.23, 0.42, 0.35, '#fff8e0', 'street'], ['car', 0.56, 0.62, 0.50, '#c9bd1e', 'engine']);
  ends('boss_aaron_defeat', ['mouse', 0.58, 0.50, 0.60, '#7d6f72', 'street'], ['cheese', 0.53, 0.56, 0.55, '#f0b83a', 'wind']);
  ends('aaron_cafe', ['window', 0.68, 0.68, 0.13, '#ffe070', 'wind'], ['face', 0.28, 0.50, 0.55, '#d8a880', 'cafe']);
  ends('boss_francesco_intro', ['window', 0.63, 0.42, 0.10, '#ffe070', 'night'], ['board', 0.69, 0.37, 0.25, '#24443a', 'engine']);
  ends('boss_francesco_defeat', ['window', 0.63, 0.42, 0.10, '#ffe070', 'night'], ['letter', 0.51, 0.50, 0.70, '#fbf4e0', 'room']);
  ends('francesco_cafe', ['window', 0.68, 0.68, 0.13, '#ffe070', 'wind'], ['paper', 0.50, 0.65, 0.30, '#f8f0dc', 'cafe']);

  // ---- link pictures: a round thing stands still where the film may cut (LINKS.md, optional scenes)
  function dock(id, last, k, x, y, h, sound, ready) {
    LIST.forEach(function (s) { if (s.id !== id) return; var L = s.shots, nb = L[last ? L.length - 1 : 0], q = ready || sh('side_dock', last ? 'd1' : 'd0', 2.2, null, { p: { k: k, x: x, y: y, s: h } }), j = { shape: ready ? 'dot' : 'disc', what: k, x: x, y: y, s: h, dir: 'still', sound: sound };
      if (!ready) { q.size = 'cu'; q.frame = 'insert'; q.angle = 'top'; q.focus = 'deep'; q.move = 'static'; q.why = 'link picture'; q.cam = [0, 0, 1, 0, 0, 1]; }
      q.score = nb.score; if (last) { nb.d -= 0.8; delete nb.out; q.out = j; L.push(q); } else { delete nb['in']; q['in'] = j; L.unshift(q); } });
  }
  function more(paint, n, d, size, angle, why) { var q = sh(paint, n, d, null); q.size = size; q.frame = 'single'; q.angle = angle; q.focus = 'deep'; q.move = 'static'; q.why = why; q.cam = CAM['static'].slice(); return q; }
  dock('side_biglietto', 0, 'far light', 0.62, 0.52, 0.04, 'train', more('side_biglietto', 5, 3.2, 'ews', 'eye', 'the rider in the tunnel'));
  dock('side_fratello', 1, 'flash', 0.6, 0.72, 0.03, 'wind', more('side_fratello', 7, 2.2, 'ews', 'high', 'one more, only for him'));

  // ---- the director's pass (w4/CINEMATIC.md): the films end on a wide picture with a tiny rider, and one picture under two lines gets a second framing
  function tell(id, f) { LIST.forEach(function (s) { if (s.id === id) f(s.shots); }); }
  function wideShot(q, k, x, y, s, why) { q.paint = 'side_vista'; q.p = { n: k, k: k }; q.size = 'ews'; q.frame = 'single'; q.angle = 'low'; q.focus = 'deep'; q.move = 'push'; q.why = why; q.cam = [0, 0, 1, 0, 0, 1.05]; q.out = { shape: k === 'wreck' ? 'ship' : 'rider', x: x, y: y, s: s, colour: '#e0a868', sound: 'wind' }; return q; }
  function endWide(id, k, d, x, y, s, why) { tell(id, function (L) { var l = L[L.length - 1], q = sh('side_vista', k, d, null, { p: { k: k } }); l.d -= 0.8; delete l.out; q.score = l.score; L.push(wideShot(q, k, x, y, s, why)); }); }      // a new last picture without words
  function lastWide(id, k, x, y, s, why) { tell(id, function (L) { wideShot(L[L.length - 1], k, x, y, s, why); }); }                            // the last line is spoken over the wide picture
  function near(id, i, x, y, k, size, why) { tell(id, function (L) { var q = L[i]; q.p.z = [x, y, k]; q.size = size; q.why = why; q.move = 'static'; q.cam = CAM['static'].slice(); }); }      // closer, scaled about the point x, y
  function swap(id, i, n, p) { tell(id, function (L) { var q = L[i], o = { n: n }, k; for (k in p) o[k] = p[k]; q.p = o; }); }
  lastWide('side_radio', 'friday', 0.42, 0.83, 0.05, 'every friday the same road');
  endWide('side_seme', 'tree', 3.4, 0.42, 0.83, 0.05, 'one seed, today a giant');
  lastWide('side_capitano', 'wreck', 0.62, 0.55, 0.4, 'his ship, still out there');
  lastWide('side_pentola', 'deck', 0.44, 0.83, 0.05, 'on over the clouds, balloons on the rack');
  lastWide('side_orologiaio', 'clocks', 0.42, 0.83, 0.05, 'a small rider in his stopped time');
  endWide('boss_aaron_intro', 'chase', 3.2, 0.32, 0.83, 0.05, 'after him');
  endWide('boss_francesco_intro', 'desk', 3.2, 0.3, 0.83, 0.05, 'a desk like a mountain');
  near('side_seme', 1, 0.41, 0.61, 2.6, 'ecu', 'the seed'); near('side_radio', 2, 0.13, 0.9, 2.1, 'ws', 'the broken moped');
  near('side_sera', 2, 0.12, 0.62, 1.55, 'mcu', 'he explains');
  near('side_biglietto', 3, 0.1, 0.86, 2.0, 'ws', 'whose was it');
  near('side_biglietto', 6, 0.68, 0.72, 1.35, 'ms', 'she meets him');
  near('side_elefantino', 2, 0.2, 0.8, 1.7, 'ws', 'how big');
  near('side_elefantino', 6, 0.27, 0.9, 2.1, 'fs', 'bread');
  near('side_fratello', 1, 0.24, 0.85, 2.0, 'ws', 'two brothers');
  swap('side_mestolo', 3, 1, { a: 0, b: 0.5, s: 4 }); near('side_mestolo', 3, 0.72, 0.8, 1.9, 'mcu', 'the pot');
  near('side_mestolo', 8, 0.95, 0.6, 1.5, 'cu', 'from whom');
  near('side_orologiaio', 3, 0.5, 0.92, 1.9, 'ws', 'the boy on the quay');
  near('serata_nativos', 5, 0.08, 0.68, 1.7, 'ms', 'he pays');
  near('boss_aaron_intro', 2, 0.72, 0.8, 2.0, 'ws', 'he shouts');
  near('boss_aaron_defeat', 1, 0.56, 0.72, 1.8, 'fs', 'dignity in cheese');
  near('aaron_cafe', 4, 0.72, 0.62, 1.8, 'ms', 'me too');
  near('boss_francesco_intro', 3, 0.68, 0.36, 2.1, 'fs', 'the lit window');
  near('boss_francesco_defeat', 3, 0.62, 0.86, 1.9, 'fs', 'he tells the truth');
  near('francesco_cafe', 4, 0.2, 0.62, 1.7, 'ms', 'what is wrong');

  // =================================================================== DRAWING KIT
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function part(t, a, b) { return ease((t - a) / (b - a)); }                 // eased 0..1 between two moments
  function hash(n) { var x = sin(n * 127.1 + 311.7) * 43758.5453; return x - floor(x); }
  function hex(h) { var n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgba(h, a) { var q = hex(h); return 'rgba(' + q[0] + ',' + q[1] + ',' + q[2] + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }
  function mix(a, b, t) {
    var p = hex(a), q = hex(b), i, s = '#', v;
    for (i = 0; i < 3; i++) { v = Math.round(lerp(p[i], q[i], clamp(t, 0, 1))).toString(16); s += v.length < 2 ? '0' + v : v; }
    return s;
  }
  function vgrad(c, y0, y1, st) { var g = c.createLinearGradient(0, y0, 0, y1), i; for (i = 0; i < st.length; i++) g.addColorStop(st[i][0], st[i][1]); return g; }
  function hgrad(c, x0, x1, st) { var g = c.createLinearGradient(x0, 0, x1, 0), i; for (i = 0; i < st.length; i++) g.addColorStop(st[i][0], st[i][1]); return g; }
  function rect(c, x, y, w, h, f) { c.fillStyle = f; c.fillRect(x, y, w, h); }
  function poly(c, p, f) { var i; c.fillStyle = f; c.beginPath(); c.moveTo(p[0], p[1]); for (i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); }
  function disc(c, x, y, r, f) { c.fillStyle = f; c.beginPath(); c.arc(x, y, max(0.3, r), 0, TAU); c.fill(); }
  function oval(c, x, y, rx, ry, f, rot, a0, a1) { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, max(0.3, rx), max(0.3, ry), rot || 0, a0 || 0, a1 == null ? TAU : a1); c.fill(); }
  function line(c, x0, y0, x1, y1, s, w) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function curve(c, x0, y0, cx, cy, x1, y1, s, w) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke(); }
  function ring(c, x, y, r, s, w, a0, a1) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.arc(x, y, max(0.3, r), a0 || 0, a1 == null ? TAU : a1); c.stroke(); }
  function rrect(c, x, y, w, h, r, f) {
    r = min(r, w / 2, h / 2); c.fillStyle = f; c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); c.fill();
  }

  // ---- offscreen: planes of the running story and soft light sprites
  var planes = {}, recent = [], glows = {}, nextOwn = '';
  function mk(w, h) { if (!HAS_DOM) return null; var cv = document.createElement('canvas'); cv.width = max(1, Math.ceil(w)); cv.height = max(1, Math.ceil(h)); return cv; }
  // frees the planes of all shots but the two latest (two, because an engine may cross-fade); keep = null frees everything
  function freePlanes(keep) {
    var k, own; if (keep) { if (recent[0] === keep || recent[1] === keep) return; recent.unshift(keep); recent.length = min(2, recent.length); } else { recent = []; nextOwn = ''; }
    for (k in planes) { own = k.split('|')[0]; if (recent.indexOf(own) < 0 && own !== nextOwn) { if (planes[k]) { planes[k].width = 1; planes[k].height = 1; } delete planes[k]; } }
  }
  // plane(c, S, key, dx, fn): paints fn once (stage + 160 px margin all round) and draws it shifted by dx
  var PAD = 160;
  function plane(c, S, key, dx, fn, dy) {
    var own = S.p._id + ':' + S.p.n, k = own + '|' + key + '|' + Math.round(S.W), cv = planes[k], q; if (!warming) freePlanes(own);
    if (cv === undefined) {
      q = 1.25; cv = mk((S.W + 2 * PAD) * q, (H + 2 * PAD) * q);
      var cc = cv && cv.getContext && cv.getContext('2d');
      if (cc) { cc.setTransform(q, 0, 0, q, PAD * q, PAD * q); cc.lineCap = 'round'; cc.lineJoin = 'round'; paintPlane(cc, cv, fn, { seed: key.length + S.p.n }); } else cv = null;
      planes[k] = cv;
    }
    if (cv) c.drawImage(cv, (dx || 0) - PAD, (dy || 0) - PAD, S.W + 2 * PAD, H + 2 * PAD);
    else { c.save(); c.translate(dx || 0, dy || 0); fn(c); c.restore(); }
  }
  // sideways camera travel: a plane at depth d (0 = far, 1 = subject, > 1 = in front of the lens)
  function par(S, d, travel) { return (0.5 - ease(S.t)) * (travel == null ? 60 : travel) * d; }
  function glow(c, x, y, r, col, a, add) {
    var g = glows[col], cc, gr;
    if (g === undefined) {
      g = mk(128, 128); cc = g && g.getContext && g.getContext('2d');
      if (cc) { gr = cc.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(0.25, rgba(col, 0.55)); gr.addColorStop(0.6, rgba(col, 0.14)); gr.addColorStop(1, rgba(col, 0)); cc.fillStyle = gr; cc.globalAlpha = 0.78; cc.fillRect(0, 0, 128, 128); } else g = null;
      glows[col] = g;
    }
    if (!g) return;
    var oa = c.globalAlpha, op = c.globalCompositeOperation;
    c.globalAlpha = oa * clamp(a == null ? 1 : a, 0, 1); if (add !== false) c.globalCompositeOperation = 'lighter';
    c.drawImage(g, x - r, y - r, r * 2, r * 2);
    c.globalAlpha = oa; c.globalCompositeOperation = op;
  }
  function mist(c, S, y, h, col, a, sp, seed) {                                // drifting haze: flat brushed streaks with a soft core
    var i, k, W = S.W, x, r, yy, oa = c.globalAlpha;
    for (i = 0; i < 9; i++) {
      r = h * (1.3 + hash(seed + i)); x = ((hash(seed * 3 + i) * (W + 4 * r) + S.time * (sp || 8) * (0.6 + hash(i + seed))) % (W + 4 * r)) - 2 * r; yy = y + (hash(seed + i * 5) - 0.5) * h;
      c.save(); c.translate(x, yy); c.scale(2.2, 0.5); glow(c, 0, 0, r * 0.8, col, a * 0.7, false); c.restore();
      c.globalAlpha = oa * clamp(a * 0.42, 0, 1); for (k = 0; k < 3; k++) leaf(c, x - r * (0.9 + hash(i + k)), yy + (k - 1) * h * 0.16, x + r * (0.9 + hash(i * 2 + k)), yy + (k - 1) * h * 0.13, h * 0.06, 0.02 * (k - 1), col); c.globalAlpha = oa;
    }
  }
  function shaft(c, x0, y0, w0, x1, y1, w1, col, a) {
    var g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
    var op = c.globalCompositeOperation; c.globalCompositeOperation = 'lighter';
    poly(c, [x0 - w0 / 2, y0, x0 + w0 / 2, y0, x1 + w1 / 2, y1, x1 - w1 / 2, y1], g); c.globalCompositeOperation = op;
  }
  function motes(c, S, n, col, a, y0, y1, sp) {
    var i, x, y, W = S.W, T = S.time, q; y0 = y0 || 0; y1 = y1 || H;
    for (i = 0; i < n; i++) {
      x = (hash(i * 1.7) * W + T * (sp == null ? 10 : sp) * (0.4 + hash(i))) % W; y = y0 + hash(i * 3.3) * (y1 - y0) + sin(T * 0.5 + i) * 14;
      q = a * (0.35 + 0.65 * (0.5 + 0.5 * sin(T * (0.7 + hash(i * 9)) + i)));
      c.fillStyle = rgba(col, q); c.fillRect(x, y, 1.5 + hash(i * 7) * 2.4, 1.5 + hash(i * 7) * 2.4);
    }
  }
  function rain(c, S, n, slant, a, len) {
    var i, x, y, v; c.strokeStyle = 'rgba(190,215,240,' + a + ')'; c.lineWidth = 1.4; c.beginPath();
    for (i = 0; i < n; i++) { v = 900 + 500 * hash(i * 2.2); y = (hash(i * 5.1) * 900 + S.time * v) % 900 - 90; x = hash(i * 1.3) * (S.W + 300) - 60 - y * slant; c.moveTo(x, y); c.lineTo(x - (len || 26) * slant, y + (len || 26)); }
    c.stroke();
  }
  function starry(c, S, n, a, y1) {
    var i, q; for (i = 0; i < n; i++) { q = a * (0.4 + 0.6 * (0.5 + 0.5 * sin(S.time * (0.6 + hash(i) * 1.6) + i))); c.fillStyle = 'rgba(255,248,225,' + q.toFixed(3) + ')'; var r = hash(i * 7) > 0.93 ? 2.6 : 1.4; c.fillRect(hash(i * 1.9) * S.W, hash(i * 4.7) * (y1 || 420), r, r); }
  }
  function ridge(c, W, base, amp, seed, f, step) {
    var x, y; c.fillStyle = f; c.beginPath(); c.moveTo(-PAD, H + PAD);
    for (x = -PAD; x <= W + PAD; x += step || 18) { y = base - amp * (0.5 + 0.32 * sin(x * 0.0043 + seed) + 0.2 * sin(x * 0.0121 + seed * 2.3) + 0.1 * sin(x * 0.041 + seed * 5.1)); c.lineTo(x, y); }
    c.lineTo(W + PAD, H + PAD); c.closePath(); c.fill();
  }
  // Maltese houses as one flat mass: flat roofs, closed wooden balconies, a few lit windows
  function village(c, x, base, w, seed, col, o) {
    o = o || {}; var i = 0, px = x, bw, bh, k, lit = o.lit || 0, lc = o.light || '#ffc976', hm = o.h || 90, wy, ww;
    while (px < x + w) {
      bw = 34 + hash(seed + i) * 46; bh = hm * (0.45 + 0.75 * hash(seed + i * 2.7)) * (o.hump ? 0.55 + 0.75 * sin(PI * clamp((px - x) / w, 0, 1)) : 1);
      rect(c, px, base - bh, bw + 1, bh + 6, col);
      if (o.edge) rect(c, px, base - bh, bw, 1.6, o.edge);
      if (hash(seed + i * 9) > 0.6) rect(c, px + bw * 0.6, base - bh - 9, 9, 10, col);
      for (k = 0; k < 6; k++) {
        ww = 5; wy = base - bh + 12 + floor(k / 2) * 21; if (wy > base - 12) break;
        if (hash(seed * 1.3 + i * 7 + k) < lit) { rect(c, px + bw * (0.24 + 0.42 * (k % 2)), wy, ww, 8, lc); }
        else if (o.dark) rect(c, px + bw * (0.24 + 0.42 * (k % 2)), wy, ww, 8, o.dark);
      }
      px += bw; i++;
    }
  }
  function church(c, x, base, s, col, o) {                                     // domed parish church, two bell towers; s = dome radius
    o = o || {}; var e = o.edge;
    rect(c, x - 1.7 * s, base - 1.5 * s, 3.4 * s, 1.5 * s + 4, col);
    c.fillStyle = col; c.beginPath(); c.ellipse(x, base - 1.75 * s, s, 1.05 * s, 0, PI, TAU); c.fill(); rect(c, x - s * 1.04, base - 1.8 * s, 2.08 * s, 0.35 * s, col);
    rect(c, x - 0.16 * s, base - 3.1 * s, 0.32 * s, 0.4 * s, col); oval(c, x, base - 3.08 * s, 0.17 * s, 0.17 * s, col); line(c, x, base - 3.25 * s, x, base - 3.55 * s, col, max(1.2, 0.05 * s));
    [-1.55, 1.05].forEach(function (k, i) {
      var tx = x + k * s; rect(c, tx, base - 2.35 * s, 0.5 * s, 2.35 * s, col); poly(c, [tx - 0.05 * s, base - 2.35 * s, tx + 0.55 * s, base - 2.35 * s, tx + 0.25 * s, base - 2.95 * s], col);
      if (o.clock) clockFace(c, tx + 0.25 * s, base - 1.95 * s, 0.19 * s, i ? o.t2 : o.t1, { bg: i ? o.c2 : o.c1, fg: col });
      if (e) rect(c, tx, base - 2.35 * s, 1.6, 2.35 * s, e);
    });
    if (e) ring(c, x, base - 1.78 * s, s, e, 1.6, PI * 1.02, PI * 1.5);
  }
  function clockFace(c, x, y, r, tm, o) {                                      // tm = hours (float)
    o = o || {}; var i, a; disc(c, x, y, r, o.bg || '#f0e2c0'); if (o.rim) ring(c, x, y, r * 1.02, o.rim, r * 0.1);
    for (i = 0; i < 12; i++) { a = i * TAU / 12; line(c, x + cos(a) * r * 0.78, y + sin(a) * r * 0.78, x + cos(a) * r * 0.92, y + sin(a) * r * 0.92, o.fg || '#2a1c12', max(0.8, r * (i % 3 ? 0.03 : 0.07))); }
    a = tm / 12 * TAU - PI / 2; line(c, x - cos(a) * r * 0.1, y - sin(a) * r * 0.1, x + cos(a) * r * 0.48, y + sin(a) * r * 0.48, o.hand || o.fg || '#2a1c12', max(1.2, r * 0.09));
    a = tm * TAU - PI / 2; line(c, x - cos(a) * r * 0.14, y - sin(a) * r * 0.14, x + cos(a) * r * 0.76, y + sin(a) * r * 0.76, o.hand || o.fg || '#2a1c12', max(1, r * 0.055));
    disc(c, x, y, max(1, r * 0.07), o.hand || o.fg || '#2a1c12');
  }
  function gear(c, x, y, r, n, a, f, hub) {
    var i, b, q = PI / n; c.fillStyle = f; c.beginPath();
    for (i = 0; i < n; i++) { b = a + i * TAU / n; c.lineTo(x + cos(b - q * 0.62) * r * 0.86, y + sin(b - q * 0.62) * r * 0.86); c.lineTo(x + cos(b - q * 0.36) * r, y + sin(b - q * 0.36) * r); c.lineTo(x + cos(b + q * 0.36) * r, y + sin(b + q * 0.36) * r); c.lineTo(x + cos(b + q * 0.62) * r * 0.86, y + sin(b + q * 0.62) * r * 0.86); }
    c.closePath(); c.fill();
    if (hub) { for (i = 0; i < 5; i++) { b = a + i * TAU / 5 + 0.3; disc(c, x + cos(b) * r * 0.52, y + sin(b) * r * 0.52, r * 0.15, hub); } disc(c, x, y, r * 0.12, hub); }
  }
  function seaBand(c, S, y0, top, bot, glint, gx) {
    var W = S.W, i, x, y, w, T = S.time, k; rect(c, -PAD, y0, W + 2 * PAD, H - y0 + PAD, vgrad(c, y0, H, [[0, top], [1, bot]]));
    for (i = 0; i < 46; i++) { k = hash(i * 2.9); y = y0 + 3 + k * k * (H - y0); w = (10 + 70 * k) * (0.6 + hash(i)); x = gx == null ? hash(i * 1.7) * W : gx + (hash(i * 1.7) - 0.5) * (60 + 420 * k); c.fillStyle = rgba(glint, (0.08 + 0.3 * (0.5 + 0.5 * sin(T * (1 + hash(i)) + i * 2)))); c.fillRect(x - w / 2 + sin(T * 0.6 + i) * 6, y, w, 1.2 + 2.2 * k); }
  }

  // ------------------------------------------------------------------ people
  // person: y = feet, h = height. o: {coat, legs, skin, hair, hat, hatCol, dress, apron, sil (one flat colour), rim, rimX, face 1|-1,
  //   walk (phase), aF, aB (front/back arm: 0 hanging, 1.57 forward, 3.1 up), bend, lean, sit, beard, scarf}
  function person(c, x, y, h, o) {
    o = o || {};
    if (o.rim && !o._r) { var q = {}, k; for (k in o) q[k] = o[k]; q._r = 1; q.sil = o.rim; person(c, x + (o.rimX == null ? 1 : o.rimX) * max(0.9, h * 0.012), y - h * 0.004, h, q); }
    var u = h / 7.2, m = (o._r || o.sil) ? o.sil : null, F = o.face || 1; function K(z) { return m || z; }
    c.save(); c.translate(x, y); c.scale(F, 1); if (o.lean) c.rotate(o.lean); c.lineCap = 'round'; c.lineJoin = 'round';
    var hipY = o.sit ? -1.9 * u : -3.3 * u, shY = hipY - 2.35 * u, w = o.walk == null ? 0 : sin(o.walk), LG = K(o.legs || '#2b2f38'), CO = K(o.coat || '#5a4632');
    function leg(d) {
      if (o.sit) { line(c, 0, hipY, 1.25 * u, hipY + 0.1 * u, LG, 0.72 * u); line(c, 1.25 * u, hipY + 0.1 * u, (1.2 + 0.18 * d) * u, -0.2 * u, LG, 0.6 * u); rect(c, (0.95 + 0.18 * d) * u, -0.32 * u, 0.85 * u, 0.32 * u, K('#1a1512')); return; }
      var fx = d * w * 0.95 * u + (o.walk == null ? d * 0.36 * u : 0), ky = hipY * 0.5; line(c, d * 0.1 * u, hipY, fx * 0.6 + 0.12 * u, ky, LG, 0.74 * u); line(c, fx * 0.6 + 0.12 * u, ky, fx, -0.22 * u, LG, 0.6 * u); rect(c, fx - 0.26 * u, -0.34 * u, 0.86 * u, 0.34 * u, K('#1a1512'));
    }
    function arm(a, f) { if (a == null) a = 0.12; var b = o.bend == null ? 0.35 : o.bend, ex = sin(a) * 1.15 * u, ey = shY + 0.35 * u + cos(a) * 1.15 * u, hx = ex + sin(a + b) * 1.05 * u, hy = ey + cos(a + b) * 1.05 * u; line(c, 0, shY + 0.35 * u, ex, ey, f, 0.56 * u); line(c, ex, ey, hx, hy, f, 0.46 * u); disc(c, hx, hy, 0.26 * u, K(o.skin || '#c99468')); if (o.hold) o.hold(c, hx, hy, u, K); }
    var hold = o.hold; o.hold = null; arm(o.aB, K(mixDark(o.coat || '#5a4632'))); o.hold = hold;
    if (o.dress) { poly(c, [-0.8 * u, shY + 0.1 * u, 0.8 * u, shY + 0.1 * u, 1.25 * u, -0.12 * u, -1.25 * u, -0.12 * u], CO); if (!m) { poly(c, [-0.8 * u, shY + 0.1 * u, -0.2 * u, shY + 0.1 * u, -0.34 * u, hipY, -0.1 * u, -0.12 * u, -1.25 * u, -0.12 * u], deep(o.coat || '#5a4632', 0.4)); leaf(c, 0.3 * u, hipY, 0.62 * u, -0.2 * u, 0.09 * u, 0.04, lite(o.coat || '#5a4632', 0.22)); } if (o.apron) poly(c, [-0.1 * u, shY + 0.7 * u, 0.82 * u, shY + 0.7 * u, 1.15 * u, -0.5 * u, -0.2 * u, -0.5 * u], K(o.apron)); }
    else { leg(-1); leg(1); poly(c, [-0.95 * u, shY + 0.15 * u, -0.6 * u, shY - 0.12 * u, 0.6 * u, shY - 0.12 * u, 0.95 * u, shY + 0.15 * u, 0.82 * u, hipY + (o.long ? 1.5 : 0.35) * u, -0.86 * u, hipY + (o.long ? 1.6 : 0.35) * u], CO); if (!m) { poly(c, [-0.95 * u, shY + 0.15 * u, -0.6 * u, shY - 0.12 * u, -0.2 * u, shY - 0.12 * u, -0.3 * u, shY + 0.9 * u, -0.08 * u, hipY + (o.long ? 1.55 : 0.35) * u, -0.86 * u, hipY + (o.long ? 1.6 : 0.35) * u], deep(o.coat || '#5a4632', 0.42)); poly(c, [0.46 * u, shY - 0.1 * u, 0.95 * u, shY + 0.15 * u, 0.86 * u, hipY - 0.3 * u, 0.62 * u, shY + 0.8 * u], lite(o.coat || '#5a4632', 0.28)); } }
    if (o.vest) { rect(c, -0.88 * u, shY + 0.75 * u, 1.74 * u, 0.24 * u, K('#f4f6f0')); rect(c, -0.88 * u, shY + 1.55 * u, 1.74 * u, 0.24 * u, K('#f4f6f0')); }
    if (o.scarf) { rect(c, -0.6 * u, shY - 0.3 * u, 1.2 * u, 0.42 * u, K(o.scarf)); var st = o.wind || 0; curve(c, -0.5 * u, shY - 0.1 * u, -1.3 * u, shY - (0.1 + 0.4 * st) * u, -2.1 * u * (0.4 + st), shY + (0.5 - 0.5 * st) * u + sin((o.time || 0) * 7) * 0.2 * u, K(o.scarf), 0.36 * u); }
    var hy = shY - 0.74 * u, SK = K(o.skin || '#c99468'); rect(c, -0.22 * u, shY - 0.4 * u, 0.44 * u, 0.5 * u, SK);
    rrect(c, -0.58 * u, hy - 0.68 * u, 1.18 * u, 1.3 * u, 0.42 * u, SK); rrect(c, 0.46 * u, hy - 0.1 * u, 0.26 * u, 0.26 * u, 0.1 * u, SK); if (!m) { poly(c, [-0.56 * u, hy - 0.4 * u, -0.1 * u, hy - 0.4 * u, 0.02 * u, hy + 0.1 * u, -0.14 * u, hy + 0.58 * u, -0.4 * u, hy + 0.56 * u, -0.58 * u, hy + 0.3 * u], shade(o.skin || '#c99468', 0.5)); poly(c, [0.3 * u, hy - 0.36 * u, 0.58 * u, hy - 0.3 * u, 0.58 * u, hy + 0.2 * u, 0.36 * u, hy + 0.1 * u], lite(o.skin || '#c99468', 0.35)); }
    var HR = K(o.hair || '#2c2018'); if (o.stache) rrect(c, 0.16 * u, hy + 0.14 * u, 0.62 * u, 0.18 * u, 0.08 * u, K(o.stache)); if (o.beard) rrect(c, -0.05 * u, hy + 0.18 * u, 0.7 * u, 0.55 * u, 0.2 * u, K(o.beard));
    if (o.hat !== 'helmet') { rrect(c, -0.7 * u, hy - 0.82 * u, 1.2 * u, 0.5 * u, 0.24 * u, HR); rrect(c, -0.7 * u, hy - 0.7 * u, 0.42 * u, (o.long2 ? 1.6 : 0.85) * u, 0.18 * u, HR); }
    if (o.hat === 'bun') disc(c, -0.62 * u, hy - 0.72 * u, 0.34 * u, HR);
    if (o.hat === 'curly') for (var ci = 0; ci < 9; ci++) disc(c, (-0.62 + 0.13 * ci) * u, hy + (-0.62 - 0.3 * sin(ci / 8 * PI)) * u, 0.27 * u, HR);
    if (o.hat === 'cap') { rrect(c, -0.7 * u, hy - 0.95 * u, 1.3 * u, 0.5 * u, 0.2 * u, K(o.hatCol || '#c8372d')); rect(c, 0.4 * u, hy - 0.6 * u, 0.65 * u, 0.15 * u, K(o.hatCol || '#c8372d')); }
    if (o.hat === 'captain') { rrect(c, -0.75 * u, hy - 1.05 * u, 1.45 * u, 0.5 * u, 0.12 * u, K('#e9e2d0')); rect(c, -0.65 * u, hy - 0.66 * u, 1.5 * u, 0.2 * u, K('#1b1d28')); }
    if (o.hat === 'kerchief') { rrect(c, -0.74 * u, hy - 0.9 * u, 1.24 * u, 0.62 * u, 0.3 * u, K(o.hatCol || '#a8452f')); poly(c, [-0.6 * u, hy - 0.4 * u, -1.1 * u, hy + 0.2 * u, -0.5 * u, hy + 0.1 * u], K(o.hatCol || '#a8452f')); }
    if (o.hat === 'helmet') { rrect(c, -0.76 * u, hy - 0.95 * u, 1.42 * u, 0.85 * u, 0.4 * u, K('#4a5834')); rrect(c, -0.02 * u, hy - 0.32 * u, 0.74 * u, 0.34 * u, 0.12 * u, m || '#5fe9f5'); }
    if (o.hat === 'straw') { oval(c, 0, hy - 0.6 * u, 1.15 * u, 0.2 * u, K('#caa45a')); rrect(c, -0.55 * u, hy - 1.1 * u, 1.1 * u, 0.52 * u, 0.2 * u, K('#caa45a')); }
    if (o.glasses && !m) line(c, 0.1 * u, hy - 0.05 * u, 0.62 * u, hy - 0.05 * u, '#1c1714', 0.16 * u);
    arm(o.aF, CO); c.restore();
  }
  function mixDark(h) { return String(h).charAt(0) === '#' ? deep(h, 0.45) : h; }

  // =================================================================== PAINT: one hand-painted surface for everything
  // Tone planes with a hue shift (warm light, cool plum/teal shadow), ragged borders, visible strokes. Slow parts go into cached planes.
  var curOwn = '', FX = 1;
  function deep(h, k) { return mix(h, '#2a1230', k == null ? 0.62 : k); }
  function shade(h, k) { return mix(h, '#5a2440', k == null ? 0.4 : k); }
  function lite(h, k) { k = k == null ? 0.34 : k; var q = hex(h), i, s = '#', v; for (i = 0; i < 3; i++) { v = Math.round(min(255, q[i] * (1 + k * 0.75) + 10 * k)).toString(16); s += v.length < 2 ? '0' + v : v; } return mix(s, '#ffdf9c', k * 0.52); }
  function twos(T) { return floor(T * 12) / 12; }
  // tapered brush stroke from a to b, bowed by k, widest w
  function leaf(c, x0, y0, x1, y1, w, k, f) {
    var dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / l, ny = dx / l, mx = (x0 + x1) / 2 + nx * k * l, my = (y0 + y1) / 2 + ny * k * l;
    c.fillStyle = f; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(mx + nx * w, my + ny * w, x1, y1); c.quadraticCurveTo(mx - nx * w, my - ny * w, x0, y0); c.fill();
  }
  // tone plane: polygon with a brushed, uneven border; q = roughness in px
  function tone(c, p, f, q, seed) {
    var n = p.length, i, k, x0, y0, x1, y1, m, dx, dy, l, j; seed = seed || 1; c.fillStyle = f; c.beginPath();
    for (i = 0; i < n; i += 2) {
      x0 = p[i]; y0 = p[i + 1]; x1 = p[(i + 2) % n]; y1 = p[(i + 3) % n]; dx = x1 - x0; dy = y1 - y0; l = Math.sqrt(dx * dx + dy * dy) || 1; m = clamp(floor(l / (q * 5)), 1, 9);
      for (k = 0; k < m; k++) { j = k ? (hash(seed + i * 3.1 + k * 1.7) - 0.5) * 2 * q : 0; c.lineTo(x0 + dx * k / m - dy / l * j, y0 + dy * k / m + dx / l * j); }
    }
    c.closePath(); c.fill();
  }
  function scale(p, s) { var r = [], i; for (i = 0; i < p.length; i++) r.push(p[i] * s); return r; }
  // repaints a finished offscreen canvas with strokes in its own colours: they follow the forms, break up gradients, roughen the contours
  // The strokes are a job in slices: at once for the shot on screen, a few milliseconds a frame for the next one (see tail).
  var jobs = [], warming = '';
  function now() { return root.performance && performance.now ? performance.now() : Date.now(); }
  function runJobs(own, ms) {                                                   // own: finish everything of this shot now; else work for ms
    var t0 = now(), i, j; for (i = 0; i < jobs.length; i++) { j = jobs[i]; if (recent.indexOf(j.own) < 0 && j.own !== nextOwn) { jobs.splice(i, 1); i--; continue; } if (own ? j.own === own : now() - t0 < ms) { while (!j.step(own ? 1e9 : ms - (now() - t0))) if (!own) break; if (j.done) { jobs.splice(i, 1); i--; } } }
  }
  function brushOver(cv, o, after) {
    var job = strokes(cv, o); if (!job) { if (after) after(); return; }
    var J = { own: curOwn, done: false, step: function (ms) { if (!job(ms)) return false; J.done = true; if (after) after(); return true; } };
    if (warming) jobs.push(J); else J.step(1e9);
  }
  function strokes(cv, o) {
    var c = cv && cv.getContext && cv.getContext('2d'); if (!c || !c.getImageData) return null; o = o || {};
    var K = 5, w = floor(cv.width / K), h = floor(cv.height / K), sm = mk(w, h), sc = sm && sm.getContext('2d', { willReadFrequently: true }), D; if (!sc || w < 8 || h < 8) return null;
    sc.drawImage(cv, 0, 0, w, h); try { D = sc.getImageData(0, 0, w, h).data; } catch (e) { return null; } sm.width = 1;
    var sz = o.size || 1, n = floor(cv.width * cv.height / (520 * sz * sz) * (o.n || 1)), i, x, y, p, a, L, gx, gy, m, an, len, wd, r, g, b, v, q, X, Y, tr, w0 = w, sd = (o.seed || 7) * 9301 + 49297, ag;
    function rnd() { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; }
    // does the stroke stay on one surface? (a contour roughened by a pixel or two is welcome, a crossed detail is not)
    function fits(x, y, l, w, ca, sa, p) {
      var u, v, k, X, Y, R = D[p], G = D[p + 1], B = D[p + 2], tol = 30, bad = 0;
      for (u = -1; u <= 1.01; u += 0.25) for (v = -1; v < 2; v += 2) { X = Math.round(x + ca * u * l - sa * v * w); Y = Math.round(y + sa * u * l + ca * v * w); if (X < 0 || Y < 0 || X >= w0 || Y >= h) continue; k = (Y * w0 + X) * 4; if (D[k + 3] < 130) continue; if (abs(D[k] - R) + abs(D[k + 1] - G) + abs(D[k + 2] - B) > tol && ++bad > 1) return false; }
      return true;
    }
    function lum(k) { return D[k] * 0.3 + D[k + 1] * 0.59 + D[k + 2] * 0.11; }
    // first broad strokes that cover everything in 5 coherent tone steps, then finer ones, then a few accents along the forms
    n = min(n, 7000); var P1 = o.fine ? 0.25 : 0.5, big, st, base = o.dir || 0, vy = o.vary == null ? 0.05 : o.vary, op, cur = 0;
    return function (ms) {
    var t1 = now() + ms; c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    for (i = cur; i < n; i++) {
      if (i % 60 === 59 && now() > t1) { cur = i + 1; c.restore(); return false; }
      q = i / n; big = q < P1; x = 2 + floor(rnd() * (w - 4)); y = 2 + floor(rnd() * (h - 4)); p = (y * w + x) * 4; a = D[p + 3]; if (a < 130) continue;
      gx = lum(p + 8) - lum(p - 8); gy = lum(p + 8 * w) - lum(p - 8 * w); ag = min(D[p + 8 + 3], D[p - 8 + 3], D[p + 8 * w + 3], D[p - 8 * w + 3]); m = abs(gx) + abs(gy);
      if (m > 40 && (big || rnd() < 0.9)) continue;
      an = m > 7 ? Math.atan2(gx, -gy) : base + 0.42 * sin(x * 0.013 + y * 0.021 + sd % 1) + (rnd() - 0.5) * 0.22;
      len = (big ? 120 : 52) * sz * (0.6 + 0.8 * rnd()) * (m > 14 ? 0.4 : 1); wd = (big ? 17 : 6) * sz * (0.6 + 0.8 * rnd()) * (m > 14 ? 0.45 : 1);
      for (tr = 0; tr < 4 && !fits(x, y, len / K / 2, wd / K / 2, cos(an), sin(an), p); tr++) { len *= 0.55; wd *= 0.6; } if (tr === 4) continue;
      r = D[p]; g = D[p + 1]; b = D[p + 2]; L = lum(p); st = Math.round((sin(x * 0.023 + 1.7 * sin(y * 0.031)) + sin(y * 0.047 + x * 0.011)) * 1.1 + (rnd() - 0.5) * 1.1); v = st * vy * (big ? 0.62 : 0.5);
      r *= 1 + v; g *= 1 + v * 0.93; b *= 1 + v * 0.7; if (v < 0) { b += 4; r += 2; } else if (v > 0) { r += 4; g += 2; }
      X = x * K + rnd() * K; Y = y * K + rnd() * K; op = (ag < 60 && m > 5 && rnd() < 0.6) ? 'source-over' : 'source-atop'; c.globalCompositeOperation = op; c.globalAlpha = big ? 0.5 + 0.3 * rnd() : 0.4 + 0.3 * rnd(); if (op === 'source-over') { len *= 0.4; wd *= 0.4; }
      c.fillStyle = 'rgb(' + clamp(r, 0, 255).toFixed(0) + ',' + clamp(g, 0, 255).toFixed(0) + ',' + clamp(b, 0, 255).toFixed(0) + ')';
      dab(c, X, Y, len, wd, an, rnd);
    }
    c.restore(); D = null; return true;
    };
  }
  // one flat bristle stroke: blunt start, split and thinning end
  function dab(c, x, y, l, w, a, rnd) {
    var ca = cos(a), sa = sin(a), h = l / 2, b = (rnd() - 0.5) * w; function P(u, v) { c.lineTo(x + ca * u - sa * v, y + sa * u + ca * v); }
    c.beginPath(); P(-h, -w * 0.3); P(-h * 0.8, -w * 0.5); P(0, -w * 0.5 + b * 0.3); P(h * 0.75, -w * 0.4 + b); P(h * (0.9 + 0.2 * rnd()), -w * 0.2 + b); P(h * 0.7, -w * 0.05 + b); P(h * (0.8 + 0.3 * rnd()), w * 0.15 + b); P(h * 0.6, w * 0.42 + b); P(0, w * 0.5 + b * 0.3); P(-h * 0.85, w * 0.45); P(-h * (0.9 + 0.2 * rnd()), w * 0.1); c.closePath(); c.fill();
  }
  // draws a plane, repaints it, and only then sets the lettering, so that words stay clean
  function paintPlane(cc, cv, fn, o) {
    var tx = []; if (cc.getTransform) cc.fillText = function (s, x, y) { tx.push([s, x, y, cc.getTransform(), cc.font, cc.fillStyle, cc.textAlign, cc.globalAlpha, cc.textBaseline]); };
    try { fn(cc); } finally { delete cc.fillText; } brushOver(cv, o, function () { if (!tx.length) return; cc.save();
    tx.forEach(function (q) { cc.setTransform(q[3]); cc.font = q[4]; cc.fillStyle = q[5]; cc.textAlign = q[6]; cc.globalAlpha = q[7]; cc.textBaseline = q[8]; cc.fillText(q[0], q[1], q[2]); }); cc.restore(); });
  }
  // living mass (body, head, crown of a tree): one uneven outline, a cool shadow side and a lit top; steady from frame to frame
  function blob(c, x, y, rx, ry, col, seed, rot, sx) {
    var ca = cos(rot || 0), sa = sin(rot || 0); sx = sx || 1;
    function ply(ox, oy, kx, ky, f, sd) { var i, n = 18, a, r; c.fillStyle = f; c.beginPath(); for (i = 0; i < n; i++) { a = i / n * TAU; r = 0.965 + 0.07 * hash(sd + i * 1.7); var px = ox * rx + cos(a) * rx * kx * r, py = oy * ry + sin(a) * ry * ky * r; c.lineTo(x + px * ca - py * sa, y + px * sa + py * ca); } c.closePath(); c.fill(); }
    ply(0, 0, 1, 1, shade(col, 0.42), seed); ply(0.1 * sx, -0.1, 0.88, 0.86, col, seed); ply(0.24 * sx, -0.34, 0.62, 0.5, lite(col, 0.2), seed + 9);
  }
  // chunk of cloud or rock: angular, with a lit facet on the sun side (sx = -1 left, 1 right)
  function chunk(c, x, y, r, col, lit, seed, sx) {
    var i, n = 17, p = [], q = [], an, rr; for (i = 0; i < n; i++) { an = i / n * TAU + hash(seed) * 2; rr = r * (0.93 + 0.12 * hash(seed + i * 1.9)); p.push(x + cos(an) * rr, y + sin(an) * rr * 0.92); rr *= 0.66 + 0.16 * hash(seed + i); q.push(x + (sx || -1) * r * 0.22 + cos(an) * rr, y - r * 0.24 + sin(an) * rr * 0.72); }
    tone(c, p, col, r * 0.014 + 1, seed); tone(c, q, lit, r * 0.014 + 1, seed + 5);
  }
  // cached figure layer in units of its own box [x0,y0,x1,y1] around the origin; lives as long as the planes of its shot
  function layer(c, key, bx, fn, o) {
    var k = curOwn + '|L|' + key, cv = planes[k], q = 1.25, w = bx[2] - bx[0], h = bx[3] - bx[1], cc;
    if (cv === undefined) { cv = mk(w * q, h * q); cc = cv && cv.getContext && cv.getContext('2d'); if (cc) { cc.setTransform(q, 0, 0, q, -bx[0] * q, -bx[1] * q); cc.lineCap = 'round'; cc.lineJoin = 'round'; fn(cc); brushOver(cv, o); } else cv = null; planes[k] = cv; }
    if (cv) c.drawImage(cv, bx[0], bx[1], w, h); else fn(c);
  }
  // flat drawn puff: ragged blob in two tones (steam, dust)
  function puff(c, x, y, r, seed, a, lt, dk) {
    var i, n = 9, p = [], q = [], an, rr; if (r < 1 || a <= 0) return; for (i = 0; i < n; i++) { an = i / n * TAU + hash(seed) * 3; rr = r * (0.72 + 0.42 * hash(seed + i * 2.3)); p.push(x + cos(an) * rr * 1.15, y + sin(an) * rr * 0.85); q.push(x + 0.2 * r + cos(an) * rr * 0.72, y - 0.2 * r + sin(an) * rr * 0.5); }
    var oa = c.globalAlpha; c.globalAlpha = oa * clamp(a, 0, 1); poly(c, p, dk); poly(c, q, lt); c.globalAlpha = oa;
  }

  // ---- feelings as muscle values (w4/FACES.md), 0..1; lid < 0 = wider open, lop = how uneven, pitch = nod
  var FEEL = {
    listen: { inUp: 0.22, pull: 0.12, lidLower: 0.1 }, happy: { cheekUp: 0.75, pull: 0.85, lidLower: 0.4, upperUp: 0.2, browOut: 0.2, lop: 0.15 }, laugh: { cheekUp: 1, pull: 1, lidLower: 0.8, lid: 0.35, jaw: 0.7, upperUp: 0.6, browOut: 0.3, pitch: -0.4 },
    tender: { inUp: 0.42, lid: 0.2, lidLower: 0.22, cheekUp: 0.3, pull: 0.48, lop: 0.35, pupil: 1.25, wet: 0.45 }, proud: { inUp: 0.1, browOut: 0.55, lid: 0.26, pull: 0.5, chin: 0.3, pitch: -0.45 }, sad: { inUp: 1, lid: 0.36, down: 0.8, chin: 0.6, pitch: 0.3, wet: 0.3 },
    cry: { inUp: 1, lid: 0.4, down: 0.9, chin: 0.8, stretch: 0.2, pitch: 0.35, wet: 0.9 }, worried: { inUp: 0.85, browDown: 0.2, press: 0.75, lid: -0.14, down: 0.3 }, scared: { inUp: 0.95, browOut: 0.6, browDown: 0.2, lid: -0.32, stretch: 0.8, jaw: 0.12, pupil: 0.62, pitch: -0.2 }, shocked: { inUp: 0.7, browOut: 1, lid: -0.35, jaw: 0.6, pupil: 0.72, pitch: -0.3 },
    angry: { browDown: 1, lidLower: 0.5, lid: 0.12, press: 0.8, nose: 0.4, nostril: 0.7, down: 0.4, pitch: 0.2 }, disgust: { browDown: 0.5, nose: 1, upperUp: 0.6, lidLower: 0.5, down: 0.4, lop: 0.8 }, sly: { browOut: 0.6, pull: 0.55, lid: 0.3, lidLower: 0.4, cheekUp: 0.25, lop: 1 },
    determined: { browDown: 0.5, press: 0.4, lidLower: 0.25, nostril: 0.3 }, tired: { lid: 0.48, inUp: 0.3, down: 0.3, pitch: 0.35 }, thinking: { pucker: 0.4, browOut: 0.35, lop: 0.7, lid: 0.12 }, confused: { browOut: 0.7, browDown: 0.25, jaw: 0.14, lop: 1 }, deadpan: { lid: 0.12 }
  };
  // feel(t, [0, 'worried', 0.6], [0.5, 'happy', 0.8]): eyes change first, then the brows, then the mouth, a little too far and back
  var EYES = { lid: 1, lidLower: 1, pupil: 1, wet: 1 }, BROWS = { inUp: 1, browOut: 1, browDown: 1, nose: 1 };
  function feel(t) {
    var r = {}, k, i, a, b, n, A = [].slice.call(arguments, 1); function val(q, k) { var v = FEEL[q[1]][k]; return k === 'pupil' ? 1 + ((v || 1) - 1) * q[2] : (v || 0) * q[2]; }
    for (n in FEEL) for (k in FEEL[n]) if (r[k] == null) {
      a = val(A[0], k); for (i = 1; i < A.length; i++) { b = clamp((t - A[i][0] - (EYES[k] ? 0 : (BROWS[k] ? 0.02 : 0.045))) / 0.1, 0, 1); b = b * b * (3 - 2 * b) + 0.12 * sin(b * PI) * b; a += (val(A[i], k) - a) * b; } r[k] = a;
    }
    r.cue = 0; for (i = 1; i < A.length; i++) if (t >= A[i][0]) r.cue = i; r.cues = A; return r;
  }

  // ---- the head from js/face.js (RB.face): the same cues, played by the shared engine. false = it is not there, then the head below is painted
  var HEADS = {}, NOWT = { t: 0, time: 0 }, HAT = { cap: 'cap', captain: 'captain', kerchief: 'bandana' }, STY = { bun: 'bun', curly: 'curly' };
  function castOf(o, F) {      // one look per person: RB.face.CAST; o.cast = only what the story changes
    var C = F.CAST && F.CAST[o.id], r = {}, k; if (!C) return { id: o.id || 'side' + (o.skin || '') + (o.hat || ''), skin: o.skin, hair: o.beard || o.stache || o.hair || o.browCol, hairStyle: STY[o.hat] || 'short', beard: o.beard ? 'full' : (o.stache ? 'moustache' : null), hat: o.hat === 'kerchief' && !o.beard ? 'headscarf' : HAT[o.hat] || null, hatCol: o.hatCol, accent: o.hat === 'captain' ? '#c8963c' : o.hatCol, glasses: o.glasses ? 'round' : null, age: o.age ? 0.9 : 0.4, fem: o.apron && o.age ? 1 : 0, iris: '#7a5424' };
    for (k in C) r[k] = C[k]; for (k in (o.cast || {})) r[k] = o.cast[k]; if (o.glasses === false) r.glasses = null; return r;
  }
  function headOf(o) {      // finds or makes the head and plays the cues up to now; null = paint the old one
    var F = RB.face; if (!F || !F.make) return null;
    var key = [o.id, o.skin, o.hair, o.hat, o.hatCol, o.beard ? 1 : 0, o.stache ? 1 : 0, o.glasses ? 1 : 0].join('_'), h = HEADS[key]; if (h === 0) return null;
    if (!h) { var d = castOf(o, F); h = HEADS[key] = { key: key, own: '', time: 0, cue: -1, a: F.make(d), long: /long|bob|braid|ponytail/.test(d.hairStyle || ''), full: d.beard === 'full' }; h.iris = h.a.iris; }
    if (warming) return h;      // made ahead of the cut; the first picture comes with it
    var a = h.a, m = o.mood || {}, q = m.cues && m.cues[m.cue], dt = NOWT.time - h.time, cut = h.own !== curOwn || dt < 0 || dt > 0.6; h.time = NOWT.time; h.own = curOwn;
    if (q && (cut || h.cue !== m.cue)) { a.set(q[1], { k: min(1.2, q[2] * 0.92), hard: cut ? 1 : 0 }); h.cue = m.cue; }
    a.look(clamp((o.lookX == null ? 0.8 : o.lookX) * 0.5, -1, 1), clamp((o.lookY || 0) * 0.5, -1, 1), cut); a.talk(o.open > 0.03 ? min(1, 0.25 + o.open) : 0);
    if (h.iris) a.iris = o.iris || h.iris; if (o.flush && a.v) { a.v.redL = a.v.redR = max(a.v.redL || 0, 2.2 * o.flush); }
    while (dt > 0 && !cut) { a.step(min(dt, 0.1)); dt -= 0.1; }
    return h;
  }
  function liveHead(c, s, o, d, h, back) {
    if (warming) return true; var open = !h.full && !o.scarf && !h.long, r = { turn: o.front ? 0 : 0.5, light: 1, rim: o.rim || '#ffd9a0', pitch: d * 0.24, neck: !o.scarf, neckTo: open ? 2.45 : 1.5, noBack: h.long ? 1 : 0, tint: o.flush ? '#d8402c' : null, tintA: 0.2 * (o.flush || 0), key: o.iris || '' };
    c.save(); if (!back && open) { c.beginPath(); [-4, -4, 4, -4, 4, 1.12, 0.66, 1.12, 0.38, 1.5, 0.1, 1.92, -0.3, 1.6, -0.64, 1.14, -4, 1.12].forEach(function (v, i, q) { if (i % 2) c.lineTo(q[i - 1] * s, v * s); }); c.closePath(); c.clip(); }      // the neck goes into the collar
    c.rotate(o.tilt || 0); var ok = back ? h.a.back(c, 0.05 * s, -0.08 * s, 0.84 * s, r) : h.a.draw(c, 0.05 * s, -0.08 * s, 0.84 * s, r); c.restore();
    if (!ok) HEADS[h.key] = 0; return !!ok;
  }

  // ---- close-up: big head and shoulders in painted planes. (x, y) = middle of the face, s = head half height. Drawn facing right with
  // the light from the right and mirrored for face -1.  Eyes, brows and mouth are live, everything else is cached.
  function bust(c, x, y, s, o) {
    o = o || {}; var TK = o.front ? 0 : (o.turn == null ? 0.17 : o.turn), TW = 0, F = o.face || 1, SK = o.skin || '#c08a5e', HR = o.hair || '#33251b', rim = o.rim || '#ffd9a0', d = o.down || 0, fx = 0.16 * s, CO = o.coat || '#4a3a2c';
    var key = [Math.round(s), SK, HR, rim, CO, o.hat, o.hatCol, o.beard, o.stache, o.scarf, o.apron, o.age ? 1 : 0, o.glasses ? 1 : 0, TK].join('_'), bx = scale([-2.05, -2.1, 2.05, 2.95], s), q = 0.02 * s, bo = { size: s / 150 * 0.4, n: 0.8, dir: 1.3, vary: 0.075, fine: 1 };
    var dk = deep(SK, 0.7), sh = shade(SK), dp = deep(SK, 0.55), li = lite(SK, 0.36), hi = lite(SK, 0.66), INK = '#1c0e1a';
    // the head turns by shifting everything inside its outline towards the far side: the far eye gets narrow, the near cheek wide
    function wx(a) { var k = a / 0.86; return TW && k > -1 && k < 1 ? a + TW * (1 - k * k) : a; }
    function ws(a) { var k = a / 0.86; return TW && k > -1 && k < 1 ? 1 - 2 * TW * k / 0.86 : 1; }
    function W1(p) { var r = [], i; for (i = 0; i < p.length; i += 2) r.push(wx(p[i]) * s, p[i + 1] * s); return r; }
    function T(cc, p, f, seed, k) { tone(cc, W1(p), f, q * (k || 1), seed); }
    function Lf(cc, a, b, e, g, w, k, f) { leaf(cc, wx(a) * s, b * s, wx(e) * s, g * s, w * s, k, f); }
    c.save(); c.translate(x, y); c.scale(F, 1); c.lineCap = 'round'; c.lineJoin = 'round';
    var LH = headOf(o); if (LH && LH.long) liveHead(c, s, o, d, LH, 1);
    layer(c, 'body' + key, bx, function (cc) {
      var i; T(cc, [-1.8, 2.95, -1.55, 1.62, -1.2, 1.36, -0.5, 1.08, 0.52, 1.1, 1.2, 1.32, 1.52, 1.6, 1.78, 2.95], shade(CO, 0.34), 3);
      T(cc, [-1.8, 2.95, -1.55, 1.62, -1.2, 1.36, -0.72, 1.2, -0.62, 1.7, -0.86, 2.2, -0.7, 2.95], deep(CO, 0.62), 5); T(cc, [0.3, 1.2, 0.56, 1.12, 1.2, 1.32, 1.5, 1.6, 1.62, 2.2, 1.2, 1.86, 0.74, 1.72], CO, 7); T(cc, [0.62, 1.16, 1.2, 1.32, 1.5, 1.6, 1.58, 1.94, 1.16, 1.62], lite(CO, 0.3), 9);
      T(cc, [0.9, 2.95, 1.0, 2.3, 1.36, 2.1, 1.44, 2.95], CO, 11); for (i = 0; i < 16; i++) Lf(cc, -1.5 + hash(i) * 2.9, 1.7 + hash(i * 3) * 0.7, -1.6 + hash(i) * 3.1, 2.3 + hash(i * 3) * 0.7, 0.03, 0.06, rgba(i % 3 ? deep(CO, 0.7) : lite(CO, 0.4), 0.4));
      if (!o.scarf) { T(cc, [-0.62, 1.1, -0.2, 1.28, 0.1, 1.95, -0.34, 1.72, -0.78, 1.42], deep(CO, 0.45), 13); T(cc, [0.62, 1.1, 0.34, 1.26, 0.1, 1.95, 0.62, 1.66, 0.86, 1.36], lite(CO, 0.12), 15); }
      if (o.apron) { T(cc, [-0.8, 2.95, -0.6, 1.76, 0.62, 1.76, 0.82, 2.95], shade(o.apron, 0.3), 17); T(cc, [0.02, 2.95, 0.1, 1.8, 0.6, 1.78, 0.8, 2.95], o.apron, 19); Lf(cc, -0.58, 1.8, -0.44, 1.08, 0.07, 0.04, shade(o.apron, 0.3)); Lf(cc, 0.6, 1.8, 0.46, 1.08, 0.07, -0.04, lite(o.apron, 0.2)); }
      T(cc, [-0.42, 0.55, 0.42, 0.55, 0.44, 1.2, 0.12, 1.42, -0.42, 1.2], sh, 21); T(cc, [-0.42, 0.55, 0.42, 0.55, 0.4, 0.98, 0.1, 1.12, -0.1, 1.3, -0.42, 1.2], dp, 23); T(cc, [0.24, 1.06, 0.42, 0.98, 0.44, 1.18, 0.2, 1.34], li, 25);
      if (o.scarf) { var SC = o.scarf; T(cc, [-0.84, 1.0, -0.4, 0.92, 0.5, 0.94, 0.86, 1.04, 0.8, 1.44, 0.3, 1.56, -0.5, 1.54, -0.86, 1.36], shade(SC, 0.36), 27); T(cc, [-0.1, 1.06, 0.5, 0.94, 0.86, 1.04, 0.8, 1.34, 0.3, 1.3], SC, 29); T(cc, [0.4, 1.0, 0.8, 1.04, 0.78, 1.2, 0.46, 1.14], lite(SC, 0.3), 31); T(cc, [-0.72, 1.36, -0.24, 1.42, -0.2, 2.5, -0.5, 2.62, -0.78, 2.44], deep(SC, 0.42), 33); T(cc, [-0.42, 1.42, -0.24, 1.42, -0.22, 2.4, -0.4, 2.3], SC, 35); for (i = 0; i < 7; i++) Lf(cc, -0.7 + i * 0.23, 1.02, -0.6 + i * 0.23, 1.5, 0.018, 0.12, rgba(deep(SC, 0.7), 0.6)); }
      Lf(cc, 0.66, 1.14, 1.5, 1.58, 0.03, -0.1, rim); Lf(cc, 1.5, 1.58, 1.76, 2.8, 0.025, -0.04, rgba(rim, 0.8));
    }, bo);
    if (LH && liveHead(c, s, o, d, LH)) { c.restore(); return; }
    TW = TK; d += (o.mood && o.mood.pitch || 0); c.rotate(d * 0.12 + (o.tilt || 0)); c.translate(0, d * 0.1 * s);
    var HEAD = [-0.79, -0.4, -0.72, -0.92, -0.3, -1.08, 0.36, -1.06, 0.7, -0.86, 0.78, -0.44, 0.8, -0.28, 0.72, -0.1, 0.79, 0.12, 0.66, 0.5, 0.46, 0.86, 0.26, 1.02, -0.1, 1.0, -0.46, 0.8, -0.72, 0.38];
    function clipHead(cc) { var p = W1(HEAD), i; cc.beginPath(); for (i = 0; i < p.length; i += 2) cc.lineTo(p[i], p[i + 1]); cc.closePath(); cc.clip(); }
    layer(c, 'head' + key, bx, function (cc) {
      var i; T(cc, [-0.94, -0.14, -0.76, -0.2, -0.68, 0.1, -0.76, 0.3, -0.9, 0.22, -1.0, 0.02], dp, 41); T(cc, [-0.9, -0.08, -0.8, -0.12, -0.78, 0.1, -0.86, 0.14], sh, 43);
      cc.save(); clipHead(cc); rect(cc, -s, -1.2 * s, 2 * s, 2.4 * s, SK);
      T(cc, [-1, -1.2, -0.2, -1.2, -0.32, -0.5, -0.22, -0.3, -0.4, 0.06, -0.24, 0.36, -0.34, 0.62, -0.08, 0.82, -0.02, 1.2, -1, 1.2], sh, 45); T(cc, [-1, -1.2, -0.54, -1.2, -0.6, -0.36, -0.5, 0.0, -0.58, 0.34, -0.42, 0.66, -0.3, 1.2, -1, 1.2], dp, 47, 1.5);
      T(cc, [-0.74, 0.3, -0.56, 0.42, -0.36, 0.78, -0.2, 1.02, -0.5, 0.9, -0.76, 0.5], mix(sh, '#3f7a80', 0.42), 49);
      T(cc, [0.12, -0.84, 0.62, -0.92, 0.76, -0.42, 0.4, -0.36, 0.16, -0.44], li, 51); T(cc, [0.44, -0.72, 0.68, -0.7, 0.75, -0.46, 0.52, -0.46], hi, 53);
      T(cc, [0.4, 0.12, 0.8, 0.06, 0.68, 0.42, 0.5, 0.58, 0.36, 0.34], li, 55); T(cc, [0.56, 0.12, 0.78, 0.08, 0.68, 0.34, 0.56, 0.3], hi, 57); T(cc, [0.12, 0.8, 0.44, 0.74, 0.36, 0.94, 0.14, 0.98], li, 59); T(cc, [-0.34, 0.14, -0.1, 0.12, -0.04, 0.26, -0.2, 0.36], mix(SK, '#c84a38', 0.2), 61);
      T(cc, [-0.42, -0.26, 0.02, -0.28, 0.02, 0.08, -0.16, 0.16, -0.38, 0.08], mix(sh, '#4a2a5a', 0.4), 63); T(cc, [0.3, -0.28, 0.72, -0.28, 0.7, 0.04, 0.5, 0.13, 0.32, 0.06], mix(sh, '#6a4a5a', 0.25), 65);      // eye sockets, cool
      T(cc, [0.1, -0.24, 0.2, -0.24, 0.24, 0.22, 0.16, 0.36, -0.02, 0.3, 0.06, 0.08], sh, 67); T(cc, [0.17, -0.3, 0.29, -0.3, 0.42, 0.2, 0.36, 0.3, 0.22, 0.26], li, 69); T(cc, [0.27, 0.0, 0.33, 0.0, 0.41, 0.2, 0.32, 0.24], hi, 71); T(cc, [0.02, 0.3, 0.2, 0.28, 0.37, 0.3, 0.28, 0.38, 0.1, 0.39], dp, 73); T(cc, [-0.02, 0.4, 0.14, 0.42, 0.06, 0.52, -0.14, 0.52], rgba(dp, 0.5), 75);
      T(cc, [0.02, 0.7, 0.3, 0.69, 0.24, 0.78, 0.06, 0.79], rgba(dp, 0.75), 77);
      for (i = 0; i < 150; i++) {      // strokes that follow the forms: round the cheek, down the nose, along the jaw; warm in the light, plum and teal in the shadow
        var a = hash(i * 1.3) * 1.52 - 0.74, b = hash(i * 2.9) * 1.86 - 0.88, l0 = 0.07 + 0.13 * hash(i * 4.1), an = b < -0.4 ? 0.25 + a * 0.5 : (b > 0.6 ? 0.5 - a * 1.2 : 1.35 - a * 0.9), lg = a > 0.12 + 0.1 * sin(b * 4), cc0 = lg ? [hi, SK, li, mix(SK, '#e0704a', 0.24), sh][i % 5] : [dk, SK, dp, mix(sh, '#3f7a80', 0.35), mix(sh, '#8a3a5a', 0.3)][i % 5];
        Lf(cc, a, b, a + cos(an) * l0, b + sin(an) * l0, 0.008 + 0.014 * hash(i * 6.7), 0.1, rgba(cc0, 0.34 + 0.3 * hash(i * 8.3)));
      }
      for (i = 0; i < 26; i++) Lf(cc, 0.2 + 0.4 * hash(i * 2.3), 0.16 + 0.2 * hash(i * 5.9), 0.215 + 0.4 * hash(i * 2.3), 0.17 + 0.2 * hash(i * 5.9), 0.008, 0, rgba(dp, 0.5)); if (!o.beard && !/bun|none/.test(o.hat || 'none')) for (i = 0; i < 70; i++) { var sa = -0.5 + 1.1 * hash(i * 1.9), sb = 0.66 + 0.3 * hash(i * 3.7); Lf(cc, sa, sb, sa + 0.012, sb + 0.035, 0.007, 0, rgba(dk, 0.45)); }
      Lf(cc, 0.62, -0.62, 0.7, -0.42, 0.012, 0.06, '#7a2f3c'); Lf(cc, 0.6, -0.55, 0.72, -0.53, 0.008, 0, '#7a2f3c'); for (i = 0; i < 9; i++) Lf(cc, -0.88 + 0.02 * i, -0.06 + 0.03 * i, -0.8 + 0.012 * i, -0.08 + 0.035 * i, 0.01, 0.2, rgba(i % 2 ? li : dk, 0.5));
      if (o.age) [[-0.02, 0.3, -0.2, 0.62], [0.42, 0.3, 0.5, 0.6], [-0.1, -0.62, 0.5, -0.64], [-0.06, -0.74, 0.42, -0.77], [-0.46, -0.02, -0.62, 0.1], [-0.46, -0.08, -0.64, -0.06], [0.68, -0.02, 0.76, 0.04], [-0.3, 0.16, -0.04, 0.17], [0.36, 0.14, 0.6, 0.15]].forEach(function (g, j) { Lf(cc, g[0], g[1], g[2], g[3], 0.02, j < 2 ? 0.14 : 0.08, rgba(dk, 0.8)); });
      Lf(cc, 0.6, 0.2, 0.52, 0.36, 0.012, 0, lite(SK, 0.85)); T(cc, [-0.3, 0.44, -0.22, 0.42, -0.2, 0.48, -0.28, 0.5], rgba('#e0b060', 0.5), 79); cc.restore();
      Lf(cc, 0.77, -0.82, 0.8, -0.26, 0.026, -0.1, rim); Lf(cc, 0.76, -0.02, 0.7, 0.48, 0.03, -0.14, rim); Lf(cc, 0.62, 0.6, 0.3, 1.02, 0.022, -0.08, rgba(rim, 0.85));
      if (o.beard) {
        var B = o.beard; T(cc, [-0.8, 0.02, -0.66, 0.3, -0.36, 0.46, -0.12, 0.42, 0.16, 0.4, 0.44, 0.42, 0.62, 0.3, 0.79, 0.08, 0.76, 0.62, 0.62, 1.1, 0.4, 1.3, 0.24, 1.46, 0.06, 1.28, -0.12, 1.4, -0.36, 1.18, -0.64, 0.94, -0.8, 0.5], deep(B, 0.5), 81, 1.6); T(cc, [-0.1, 0.46, 0.16, 0.42, 0.44, 0.44, 0.62, 0.34, 0.77, 0.16, 0.72, 0.62, 0.58, 1.02, 0.3, 1.26, 0.1, 1.0], B, 83, 1.6); T(cc, [0.5, 0.5, 0.74, 0.28, 0.7, 0.64, 0.54, 0.98, 0.42, 0.8], lite(B, 0.26), 85, 1.6);
        for (i = 0; i < 44; i++) { var u = hash(i * 1.9), v = hash(i * 3.7), ax = -0.7 + 1.4 * u, ay = 0.46 + 0.5 * v; Lf(cc, ax, ay, ax * 0.86 + 0.02, ay + 0.24 + 0.14 * hash(i), 0.018, (u - 0.5) * 0.3, u > 0.5 ? (i % 2 ? lite(B, 0.42) : deep(B, 0.3)) : (i % 3 ? deep(B, 0.7) : shade(B, 0.1))); }
        Lf(cc, 0.78, 0.2, 0.64, 1.08, 0.025, -0.1, rgba(rim, 0.8));
      }
    }, bo);
    // ---- live: eyes, brows, mouth follow the muscles
    var m = o.mood || {}, bl = o.blink === true ? 1 : (o.blink || 0), op = o.open || 0, IR = o.iris || '#7a5424', B0 = o.browCol || HR, LP = mix(SK, '#8a2430', 0.5), lop = m.lop || 0, EY = [];
    var lkx = (o.lookX == null ? 1 : o.lookX) * 0.045 + 0.02, lky = (o.lookY || 0) * 0.035 + d * 0.03, br = m.browDown || 0, iu = m.inUp || 0;
    function sideOf(e) { return e > 0 ? 1 + 0.5 * lop : 1 - 0.12 - 0.6 * lop; }      // left and right are never equal
    if (m.cheekUp > 0.12) { T(c, [0.34, 0.2, 0.52, 0.13 - 0.05 * m.cheekUp, 0.74, 0.1, 0.68, 0.32, 0.5, 0.4], rgba(hi, 0.55 * m.cheekUp), 14, 0.4); T(c, [-0.42, 0.24, -0.2, 0.14 - 0.05 * m.cheekUp, -0.04, 0.22, -0.12, 0.38, -0.34, 0.4], rgba(mix(SK, '#d8604a', 0.25), 0.55 * m.cheekUp), 15, 0.4); }
    var TR = null, wetK = m.wet || 0;
    [-1, 1].forEach(function (e) {
      var ex = 0.16 + e * 0.32, ey = -0.08, w = e < 0 ? 0.2 : 0.18, a = sideOf(e), lid = clamp((m.lid || 0) * (0.94 + 0.06 * e) + bl, -0.4, 1), up = 0.12 * (1 - lid), dn = 0.092 * (1 - 0.72 * clamp((m.lidLower || 0) + 0.45 * (m.cheekUp || 0), 0, 1)) * (1 - 0.6 * bl), sg = 0.035 * iu, i;
      EY.push({ x: wx(ex) * s, y: ey * s, w: w * s * 0.86 * ws(ex), h: max(0.012, (up + dn) * 0.5) * s, s: e });
      var U0 = [ex - w, ey + 0.03 + (e < 0 ? sg : 0), ex - w * 0.45, ey - up * 0.86, ex + w * 0.35, ey - up, ex + w, ey - 0.01 + (e > 0 ? sg : 0)], L0 = [ex + w * 0.45, ey + dn * 0.94, ex - w * 0.4, ey + dn];
      if (up + dn < 0.055) { Lf(c, ex - w, ey + 0.03 + (e < 0 ? sg : 0), ex + w, ey + 0.02 + (e > 0 ? sg : 0), 0.03, (m.cheekUp || 0) > 0.4 ? 0.2 : -0.16, INK); Lf(c, ex - w * 0.8, ey - 0.06, ex + w * 0.8, ey - 0.07, 0.014, 0.16, dk); }
      else {
        c.save(); c.beginPath(); W1(U0.concat(L0)).forEach(function (v, k, q) { if (k % 2) c.lineTo(q[k - 1], v); }); c.closePath(); c.fillStyle = mix(e < 0 ? '#c9bcae' : '#efe2c8', '#d8705c', 0.28 * wetK); c.fill(); c.clip();
        var lx = wx(ex + lkx), sx = (0.62 + 0.38 * ws(ex + lkx)) * s, ix = lx * s, iy = (ey + lky) * s, pu = m.pupil || 1; oval(c, ix, iy, 0.092 * sx, 0.092 * s, deep(IR, 0.72)); oval(c, ix, iy + 0.008 * s, 0.076 * sx, 0.076 * s, IR); oval(c, ix - 0.01 * sx, iy + 0.04 * s, 0.05 * sx, 0.03 * s, lite(IR, 0.5));
        for (i = 0; i < 9; i++) { var ia = i / 9 * TAU + 0.3; line(c, ix + cos(ia) * 0.042 * sx, iy + sin(ia) * 0.042 * s, ix + cos(ia) * 0.072 * sx, iy + sin(ia) * 0.072 * s, i % 2 ? deep(IR, 0.45) : lite(IR, 0.4), 0.009 * s); } oval(c, ix, iy, 0.038 * pu * sx, 0.038 * pu * s, '#140a10');
        poly(c, W1([ex - w, ey - up - 0.05, ex + w, ey - up - 0.05, ex + w, ey - up * 0.4, ex - w, ey - up * 0.26]), 'rgba(40,16,48,0.5)'); poly(c, [ix + 0.012 * sx, iy - 0.052 * s, ix + 0.048 * sx, iy - 0.046 * s, ix + 0.042 * sx, iy - 0.014 * s, ix + 0.01 * sx, iy - 0.018 * s], '#fffdf0'); if (wetK) { oval(c, ix - 0.03 * sx, iy + 0.045 * s, 0.02 * sx, 0.012 * s, rgba('#fff6e6', 0.9 * wetK)); Lf(c, ex - w * 0.7, ey + dn * 0.86, ex + w * 0.6, ey + dn * 0.8, 0.014, 0.12, rgba('#fff2e0', 0.75 * wetK)); }
        c.restore();
        if (lid > 0.12) poly(c, W1([U0[0] - 0.02, U0[1] - 0.01, U0[2], U0[3], U0[4], U0[5], U0[6] + 0.03, U0[7] - 0.01, U0[4] + 0.02, ey - 0.15, U0[2], ey - 0.14]), e < 0 ? sh : mix(SK, sh, 0.35));
        poly(c, W1([U0[0] - 0.03, U0[1] + 0.015, U0[2] - w * 0.05, U0[3] - 0.018, U0[4], U0[5] - 0.026, U0[6] + 0.035, U0[7] - 0.01, U0[4], U0[5] + 0.018, U0[2], U0[3] + 0.02]), INK); Lf(c, ex - w * 0.6, ey + dn + 0.012, ex + w * 0.8, ey + dn - 0.016, 0.01 + 0.01 * (m.lidLower || 0), 0.12, dk);
        Lf(c, ex - w * 0.8, ey - 0.13 + 0.04 * max(0, lid), ex + w * 0.85, ey - 0.14 + 0.04 * max(0, lid), 0.009, 0.16, rgba(dk, 0.8));
      }
      if (m.cheekUp > 0.25) for (i = 0; i < 3; i++) Lf(c, ex + e * w * 1.05, ey + 0.03 + i * 0.035, ex + e * (w * 1.05 + 0.09), ey - 0.03 + i * 0.07, 0.009, 0.1 * e, rgba(dk, min(1, 0.85 * m.cheekUp))); if ((m.lidLower || 0) + (m.cheekUp || 0) > 0.5) Lf(c, ex - w * 0.8, ey + 0.13, ex + w * 0.8, ey + 0.12, 0.012, 0.2, rgba(dk, 0.6));
      // brow: the inner end is lifted by worry and pulled down and in by anger, the outer end by surprise
      var iB = iu * a * 0.125 - br * 0.085, oB = (m.browOut || 0) * a * 0.1 - br * 0.005 - iu * 0.045, yi = ey - 0.235 - iB, yo = ey - 0.225 - oB, xi = ex - e * (0.17 + 0.035 * br + 0.015 * iu), xo = ex + e * 0.24, mid = ey - 0.3 - (iB + oB) * 0.5 - 0.02 * (m.browOut || 0);
      poly(c, W1([xi, yi - 0.05, ex + e * 0.06, mid - 0.035, xo, yo + 0.005, ex + e * 0.05, mid + 0.045, xi, yi + 0.05]), deep(B0, e < 0 ? 0.45 : 0.25)); for (i = 0; i < 6; i++) Lf(c, xi + e * i * 0.06, lerp(yi, mid, i / 5) + 0.045, xi + e * (0.06 + i * 0.065), lerp(yi, mid, i / 5) - 0.055, 0.012, 0.1 * e, i % 2 ? deep(B0, 0.5) : (e > 0 ? lite(B0, 0.24) : B0));
      if (br > 0.35) { Lf(c, ex - e * 0.2, -0.42, ex - e * 0.22, -0.2, 0.013, 0.1 * e, rgba(dk, min(1, br))); T(c, [ex - e * 0.2, -0.24, ex + e * 0.04, -0.27, ex - e * 0.02, -0.19, ex - e * 0.18, -0.15], rgba(dp, min(1, 0.5 * br)), 16, 0.3); }
      if (iu > 0.35) Lf(c, ex - e * 0.24, -0.5, ex + e * 0.02, -0.46, 0.012, 0.18 * e, rgba(dk, min(1, 0.8 * iu)));
      if ((m.browOut || 0) * a > 0.45) for (i = 0; i < 2; i++) Lf(c, ex - 0.14, -0.55 - i * 0.09, ex + 0.16, -0.56 - i * 0.09, 0.011, 0.14, rgba(dk, min(1, 0.7 * m.browOut)));
    });
    if (m.nose > 0.2) for (var nw = 0; nw < 4; nw++) Lf(c, 0.08 + nw * 0.05, -0.17 + 0.03 * (nw % 2), 0.12 + nw * 0.05, -0.06 + 0.03 * (nw % 2), 0.012, 0.16, rgba(dk, min(1, m.nose))); if (m.nostril > 0.2) { Lf(c, 0.02, 0.27, 0.0, 0.36, 0.02, -0.3, rgba(dk, min(1, m.nostril))); Lf(c, 0.36, 0.27, 0.4, 0.35, 0.02, 0.3, rgba(dk, min(1, m.nostril))); }
    if (o.cry && RB.tears) { TR = { t: o.cry.t, k: o.cry.k, skin: SK, lx: 1, eyes: EY, jaw: 0.92 * s, beard: o.beard ? 0.36 * s : null, hw: 0.74 * s, cx: 0.16 * s, seed: o.cry.seed == null ? 2 : o.cry.seed }; RB.tears.under(c, TR); }
    var pull = m.pull || 0, down = m.down || 0, jaw = clamp((m.jaw || 0) + op, 0, 1), up2 = m.upperUp || 0, prs = min(1, m.press || 0), hw = 0.225 + 0.055 * pull + 0.06 * (m.stretch || 0) - 0.1 * (m.pucker || 0), tr = o.cry && RB.tears ? RB.tears.move(o.cry.t, o.cry.k).lip * 0.012 : 0, my = 0.565 - 0.03 * (m.chin || 0) + tr, mx = 0.16 + 0.05 * lop * (m.pucker || 0), aL = sideOf(-1), aR = sideOf(1);
    var cL = [mx - hw, my - 0.085 * pull * aL + 0.08 * down], cR = [mx + hw, my - 0.085 * pull * aR + 0.08 * down * (0.8 + 0.2 * aR)];
    if (pull > 0.2 || up2 > 0.3) { Lf(c, -0.02, 0.32, cL[0] - 0.05, cL[1] + 0.04, 0.016, 0.16, rgba(dk, min(0.9, pull * aL + up2 * 0.5))); Lf(c, 0.4, 0.32, cR[0] + 0.05, cR[1] + 0.04, 0.016, -0.16, rgba(dk, min(0.9, pull * aR + up2 * 0.5))); }
    if (down > 0.25) { Lf(c, cL[0], cL[1] + 0.01, cL[0] - 0.05, cL[1] + 0.12, 0.013, 0.1, rgba(dk, min(1, down))); Lf(c, cR[0], cR[1] + 0.01, cR[0] + 0.045, cR[1] + 0.12, 0.013, -0.1, rgba(dk, min(1, down))); }
    if (jaw > 0.03) {
      var tp = my - 0.03 - 0.045 * up2 - 0.02 * jaw, bt = my + 0.03 + 0.2 * jaw + 0.04 * (m.stretch || 0);
      T(c, [cL[0], cL[1], mx - 0.08, tp - 0.045, mx, tp - 0.03, mx + 0.08, tp - 0.045, cR[0], cR[1], mx + hw * 0.6, bt + 0.045, mx, bt + 0.07, mx - hw * 0.6, bt + 0.045], LP, 9, 0.2);
      T(c, [cL[0] + 0.03, cL[1] + 0.004, mx - 0.07, tp, mx + 0.07, tp, cR[0] - 0.03, cR[1] + 0.004, mx + hw * 0.5, bt, mx, bt + 0.02, mx - hw * 0.5, bt], '#2a0c18', 5, 0.3);
      if (jaw > 0.14 || up2 > 0.3 || m.stretch > 0.4) T(c, [mx - hw * 0.72, lerp(cL[1], tp, 0.75) + 0.012, mx - 0.06, tp + 0.004, mx + 0.06, tp + 0.004, mx + hw * 0.72, lerp(cR[1], tp, 0.75) + 0.012, mx + hw * 0.55, tp + 0.05, mx - hw * 0.55, tp + 0.052], '#e8dcc0', 6, 0.2);
      if (jaw > 0.42) T(c, [mx - 0.09, bt - 0.02, mx, bt - 0.055, mx + 0.1, bt - 0.02, mx + 0.05, bt + 0.012, mx - 0.05, bt + 0.012], '#a03a3c', 8, 0.2); if (!o.beard) Lf(c, mx - 0.1, bt + 0.06, mx + 0.12, bt + 0.055, 0.02, 0.12, lite(LP, 0.3));
    } else {
      var th = 1 - 0.65 * prs, yb = my + 0.05 * pull - 0.045 * down - 0.02 * (m.chin || 0); T(c, [cL[0], cL[1], mx - 0.07, yb - 0.045 * th, mx, yb - 0.03 * th, mx + 0.07, yb - 0.045 * th, cR[0], cR[1], mx, yb + 0.012], LP, 9, 0.2); T(c, [mx - hw * 0.62, lerp(cL[1], yb, 0.6) + 0.012, mx, yb + 0.012, mx + hw * 0.66, lerp(cR[1], yb, 0.6) + 0.012, mx + 0.08, yb + 0.075 * th, mx - 0.07, yb + 0.075 * th], lite(LP, 0.22), 10, 0.2);
      c.strokeStyle = '#2a0c18'; c.lineWidth = 0.028 * s; c.beginPath(); var q0 = W1([cL[0] - 0.012, cL[1], mx, 2 * yb - (cL[1] + cR[1]) / 2 + 0.01, cR[0] + 0.012, cR[1]]); c.moveTo(q0[0], q0[1]); c.quadraticCurveTo(q0[2], q0[3], q0[4], q0[5]); c.stroke();
      if (prs > 0.4) { Lf(c, cL[0] - 0.05, cL[1] - 0.03, cL[0] - 0.035, cL[1] + 0.05, 0.014, 0.2, rgba(dk, prs)); Lf(c, cR[0] + 0.05, cR[1] - 0.03, cR[0] + 0.035, cR[1] + 0.05, 0.014, -0.2, rgba(dk, prs)); }
    }
    if (m.chin > 0.3 && !o.beard) for (var ch = 0; ch < 6; ch++) Lf(c, 0.06 + 0.2 * hash(ch * 3), 0.77 + 0.1 * hash(ch * 5), 0.08 + 0.2 * hash(ch * 3), 0.8 + 0.1 * hash(ch * 5), 0.016, 0.3, rgba(dk, min(1, 0.7 * m.chin)));
    if (TR) RB.tears.over(c, TR);
    // ---- over the face: moustache, hair, hat, glasses
    layer(c, 'top' + key, bx, function (cc) {
      var i, a, b, k, M;
      if (o.stache) { M = o.stache; T(cc, [0.16, 0.38, -0.02, 0.4, -0.22, 0.5, -0.38, 0.66, -0.2, 0.62, -0.02, 0.58, 0.16, 0.52], shade(M, 0.42), 91, 1.2); T(cc, [0.16, 0.38, 0.36, 0.39, 0.54, 0.48, 0.68, 0.64, 0.5, 0.6, 0.34, 0.57, 0.16, 0.52], M, 93, 1.2); for (i = 0; i < 20; i++) { b = i / 19 * 2 - 1; Lf(cc, 0.16 + b * 0.16, 0.39 + abs(b) * 0.03, 0.16 + b * 0.46, 0.55 + abs(b) * 0.1, 0.016, b * 0.12, b > 0 ? (i % 2 ? '#fff6e0' : shade(M, 0.3)) : (i % 2 ? shade(M, 0.65) : M)); } }
      if (o.hat === 'cap' || o.hat === 'captain') {
        var cp = o.hat === 'captain', C = cp ? '#ddd0b0' : (o.hatCol || '#b8342a'), BR = cp ? '#1c2036' : shade(C, 0.42);
        if (!o.bald) { T(cc, [-0.86, -0.56, -0.62, -0.52, -0.6, -0.1, -0.7, 0.14, -0.84, -0.04], deep(HR, 0.5), 95, 1.4); for (i = 0; i < 6; i++) Lf(cc, -0.82 + i * 0.04, -0.5, -0.78 + i * 0.035, 0.0 + 0.06 * hash(i), 0.018, 0.1, i % 2 ? shade(HR, 0.2) : HR); }
        T(cc, [-0.95, -0.5, -1.04, -0.9, -0.84, -1.28, -0.3, -1.48, 0.3, -1.44, 0.76, -1.22, 0.96, -0.86, 0.9, -0.5], C, 97, 1.2); T(cc, [-0.95, -0.5, -1.04, -0.9, -0.84, -1.28, -0.3, -1.48, -0.1, -1.46, -0.34, -1.1, -0.4, -0.5], deep(C, 0.45), 99, 1.4); T(cc, [-0.34, -1.1, -0.1, -1.46, 0.1, -1.46, 0.02, -1.0, 0.04, -0.5, -0.4, -0.5], shade(C, 0.36), 101, 1.4); T(cc, [0.4, -1.36, 0.76, -1.2, 0.93, -0.86, 0.88, -0.64, 0.6, -0.8], lite(C, 0.42), 103, 1.4);
        for (i = 0; i < 9; i++) Lf(cc, -0.7 + i * 0.18, -0.72, -0.5 + i * 0.14, -1.3, 0.016, -0.1, rgba(i > 5 ? lite(C, 0.6) : deep(C, 0.6), 0.55));
        T(cc, [-0.96, -0.7, 0.94, -0.72, 0.92, -0.44, -0.94, -0.42], BR, 105); T(cc, [0.3, -0.7, 0.94, -0.72, 0.92, -0.5, 0.36, -0.48], lite(BR, 0.18), 107); T(cc, [-0.5, -0.5, 0.66, -0.52, 1.12, -0.36, 1.18, -0.24, 0.66, -0.32, -0.3, -0.33], deep(BR, 0.5), 109); T(cc, [0.4, -0.5, 0.7, -0.5, 1.12, -0.35, 0.8, -0.38], BR, 111); Lf(cc, 0.2, -0.5, 1.16, -0.33, 0.016, -0.12, rim);
        cc.save(); cc.beginPath(); cc.moveTo(-0.3 * s, -0.33 * s); cc.lineTo(0.66 * s, -0.32 * s); cc.lineTo(0.7 * s, -0.22 * s); cc.lineTo(-0.4 * s, -0.2 * s); cc.closePath(); cc.fillStyle = rgba('#2a1230', 0.34); cc.fill(); cc.restore(); if (cp) { disc(cc, 0.2 * s, -0.62 * s, 0.11 * s, '#8a5a22'); disc(cc, 0.22 * s, -0.64 * s, 0.08 * s, '#e8b84a'); Lf(cc, 0.12, -0.72, 0.28, -0.7, 0.02, 0, '#fff0b8'); }
        Lf(cc, 0.62, -1.32, 0.97, -0.84, 0.026, -0.12, rim);
      } else if (o.hat === 'kerchief') {
        var K0 = o.hatCol || '#8e3f2c'; T(cc, [-0.86, -0.2, -1.3, 0.3, -1.16, 0.44, -0.98, 0.32, -0.9, 0.6, -0.74, 0.1], deep(K0, 0.45), 113, 1.4);
        T(cc, [-0.88, 0.02, -1.0, -0.6, -0.8, -1.1, -0.3, -1.32, 0.3, -1.3, 0.74, -1.06, 0.92, -0.6, 0.86, -0.3, 0.6, -0.56, 0.1, -0.62, -0.5, -0.5, -0.74, -0.2], K0, 115, 1.3); T(cc, [-0.88, 0.02, -1.0, -0.6, -0.8, -1.1, -0.3, -1.32, -0.24, -0.9, -0.5, -0.5, -0.74, -0.2], deep(K0, 0.42), 117, 1.4); T(cc, [0.34, -1.26, 0.74, -1.06, 0.9, -0.6, 0.86, -0.36, 0.56, -0.7], lite(K0, 0.34), 119, 1.4);
        for (i = 0; i < 9; i++) Lf(cc, -0.84, -0.3 - i * 0.05, -0.4 + i * 0.13, -1.18 + i * 0.06, 0.02, -0.16 + i * 0.02, rgba(i % 2 ? deep(K0, 0.6) : lite(K0, 0.3), 0.5)); Lf(cc, 0.6, -1.16, 0.93, -0.56, 0.026, -0.12, rim);
      } else if (o.hat === 'curly') {
        T(cc, [-0.9, 0.12, -1.12, -0.2, -1.18, -0.7, -1.0, -1.14, -0.62, -1.42, -0.14, -1.6, 0.4, -1.58, 0.82, -1.36, 1.06, -1.0, 1.02, -0.62, 0.86, -0.42, 0.7, -0.62, 0.42, -0.56, 0.24, -0.76, -0.06, -0.56, -0.34, -0.7, -0.52, -0.4, -0.66, -0.1], deep(HR, 0.42), 121, 3.4);
        for (i = 0; i < 58; i++) {      // one curl = an open hook in three passes (dark, tone, lit back), irregular, lighter towards the light
          a = PI * (0.95 + 1.09 * hash(i * 1.37 + 4)); k = Math.sqrt(0.2 + 0.8 * hash(i * 2.71)) * (1 - 0.18 * i / 58); b = cos(a) * k * 0.98 - 0.04; M = -0.5 + sin(a) * k * 0.98; if (M > -0.62 && b > -0.5 && b < 0.72) M = -0.66 - 0.2 * hash(i);
          var r = (0.075 + 0.085 * hash(i * 5.3)) * s, a0 = hash(i * 9.1) * TAU, lt = clamp(0.42 + b * 0.5 - (M + 0.9) * 0.4 + (hash(i * 7.7) - 0.5) * 0.3, 0, 1), cl = lt > 0.64 ? mix(HR, '#a8583a', 0.45) : (lt > 0.36 ? mix(HR, '#7a4038', 0.36) : mix(HR, '#34386a', 0.3)), g = cc;
          g.beginPath(); g.arc(b * s, M * s, r, a0, a0 + 4.6); g.lineWidth = r * 0.95; g.strokeStyle = deep(HR, 0.55); g.stroke(); g.lineWidth = r * 0.6; g.strokeStyle = cl; g.stroke();
          if (lt > 0.3) { g.beginPath(); g.arc(b * s, M * s, r * 1.08, -1.5, -0.2); g.lineWidth = r * 0.17; g.strokeStyle = lt > 0.64 ? '#e59a5e' : '#96606a'; g.stroke(); }
        }
        for (i = 0; i < 9; i++) { a = PI * (1.02 + 0.96 * i / 8); Lf(cc, cos(a) * 0.96, -0.5 + sin(a) * 0.98, cos(a + 0.12) * 1.18, -0.5 + sin(a + 0.12) * 1.14, 0.02, i % 2 ? 0.4 : -0.4, i > 5 ? '#a8583a' : HR); }
        Lf(cc, 0.62, -1.5, 1.05, -0.98, 0.024, -0.14, rim); Lf(cc, 1.05, -0.94, 0.98, -0.6, 0.018, -0.1, rim);
      } else if (o.hat !== 'none') {
        if (o.hat === 'bun') { T(cc, [-0.62, -1.24, -0.6, -1.6, -0.34, -1.84, 0.0, -1.76, 0.12, -1.46, 0.0, -1.14], shade(HR, 0.36), 123, 1.6); T(cc, [-0.2, -1.8, 0.0, -1.74, 0.11, -1.46, -0.04, -1.26, -0.2, -1.44], lite(HR, 0.2), 125, 1.6); for (i = 0; i < 9; i++) Lf(cc, -0.56 + i * 0.05, -1.3 - 0.03 * i, -0.3 + i * 0.045, -1.76 + i * 0.03, 0.018, -0.28, i % 2 ? deep(HR, 0.42) : HR); }
        T(cc, [-0.84, 0.14, -0.98, -0.36, -0.86, -0.9, -0.42, -1.24, 0.24, -1.26, 0.72, -1.02, 0.92, -0.52, 0.84, -0.1, 0.72, -0.42, 0.36, -0.72, 0.06, -0.66, -0.4, -0.5, -0.66, -0.2], HR, 127, 1.6); T(cc, [-0.84, 0.14, -0.98, -0.36, -0.86, -0.9, -0.42, -1.24, -0.12, -1.24, -0.38, -0.86, -0.56, -0.4, -0.7, -0.14], deep(HR, 0.42), 129, 1.8); T(cc, [0.3, -1.22, 0.72, -1.0, 0.9, -0.52, 0.78, -0.4, 0.5, -0.86], lite(HR, 0.34), 131, 1.8);
        for (i = 0; i < 26; i++) { a = i / 25; Lf(cc, lerp(-0.74, 0.8, a), lerp(-0.1, -0.24, a) - 0.42 * sin(PI * a), lerp(-0.5, 0.24, a), -1.18 + 0.05 * hash(i), 0.022, lerp(-0.26, 0.26, a), i % 3 === 0 ? deep(HR, 0.55) : (a > 0.5 ? lite(HR, 0.5) : shade(HR, 0.2))); }
        Lf(cc, 0.52, -0.72, 0.8, 0.06, 0.014, 0.18, HR); Lf(cc, -0.7, -0.3, -0.8, 0.42, 0.018, 0.1, shade(HR, 0.3)); Lf(cc, 0.6, -1.12, 0.92, -0.5, 0.024, -0.14, rim);
      }
      if (o.glasses) { [-1, 1].forEach(function (e) { var gx0 = 0.16 + e * 0.32, gx = 0, gy = -0.06 * s; cc.save(); cc.translate(wx(gx0) * s, 0); cc.scale(ws(gx0), 1); disc(cc, gx, gy, 0.25 * s, e > 0 ? 'rgba(255,226,160,0.13)' : 'rgba(120,170,190,0.13)'); ring(cc, gx, gy, 0.255 * s, INK, 0.05 * s); ring(cc, gx, gy, 0.262 * s, e > 0 ? '#d89a4a' : '#6a4a4a', 0.018 * s, -1.9, 0.5); cc.restore(); Lf(cc, 0.16 + e * 0.32 - 0.13, 0.08, 0.16 + e * 0.32 + 0.03, -0.24, 0.022, 0, 'rgba(255,248,224,0.42)'); }); line(cc, wx(0.09) * s, -0.08 * s, wx(0.23) * s, -0.08 * s, INK, 0.05 * s); line(cc, wx(-0.42) * s, -0.08 * s, -0.78 * s, -0.02 * s, INK, 0.04 * s); }
    }, bo);
    c.restore();
  }
  // a hand for inserts, in planes: (x, y) wrist, a = direction, s = size
  // things in close-up stand alone until the painted hand is there (w4/CINEMATIC.md)
  var noHand = false, ALONE = { 'side_biglietto:2': 1, 'side_mestolo:3': 1, 'serata_nativos:1': 1, 'boss_aaron_defeat:7': 1, 'boss_francesco_intro:1': 1, 'boss_francesco_defeat:6': 1, 'boss_francesco_defeat:8': 1, 'francesco_cafe:10': 1, 'side_radio:2': 1, 'side_seme:1': 1 };
  function hand(c, x, y, s, a, skin, sleeve, o) {
    if (noHand) return;
    o = o || {}; var L = o.curl ? 0.62 : 1, up = (cos(a) >= 0 ? 1 : -1) * (o.flip ? -1 : 1), i, li = lite(skin, 0.4), sh = shade(skin, 0.36), dk = deep(skin, 0.6);
    c.save(); c.translate(x, y); c.rotate(a); if (o.flip) c.scale(1, -1);
    layer(c, ['hand', Math.round(s), skin, sleeve, o.curl ? 1 : 0, up].join('_'), scale([-3.7, -1.6, 2.6, 1.3], s), function (cc) {
      function T(p, f, sd) { tone(cc, scale(p, s), f, 0.035 * s, sd); } function Lf(a, b, d, e, w, k, f) { leaf(cc, a * s, b * s, d * s, e * s, w * s, k, f); }
      var ly = up > 0 ? -1 : 1; T([-3.5, -0.78, -0.3, -0.72, -0.22, 0.74, -3.5, 0.82], shade(sleeve, 0.3), 3); T(ly < 0 ? [-3.5, -0.78, -0.3, -0.72, -0.28, -0.1, -1.6, -0.3, -3.5, -0.1] : [-3.5, 0.82, -0.22, 0.74, -0.26, 0.1, -1.6, 0.3, -3.5, 0.1], lite(sleeve, 0.14), 5); for (i = 0; i < 9; i++) Lf(-3.2 + i * 0.34, -0.6, -3.0 + i * 0.32, 0.6, 0.04, 0.12, rgba(deep(sleeve, 0.7), 0.5)); T([-0.56, -0.84, -0.06, -0.8, -0.02, 0.8, -0.5, 0.86], deep(sleeve, 0.4), 7);
      T([-0.1, -0.56, 0.6, -0.66, 1.2, -0.62, 1.32, 0.0, 1.22, 0.56, 0.5, 0.66, -0.1, 0.5], skin, 9); T(ly < 0 ? [-0.1, 0.16, 0.6, 0.22, 1.26, 0.2, 1.22, 0.56, 0.5, 0.66, -0.1, 0.5] : [-0.1, -0.2, 0.6, -0.22, 1.26, -0.2, 1.2, -0.62, 0.6, -0.66, -0.1, -0.56], sh, 11);
      for (i = 3; i >= 0; i--) { var y0 = -0.44 + i * 0.29, e = (1.05 + (1.0 - abs(i - 1.3) * 0.14) * L), y1 = -0.52 + i * 0.31 + (o.curl ? 0.12 : 0), m = 1.1 + (e - 1.1) * 0.5, ym = (y0 + y1) / 2 - 0.05; T([1.0, y0 - 0.15, m, ym - 0.14, e, y1 - 0.1, e + 0.1, y1, e, y1 + 0.11, m, ym + 0.14, 1.0, y0 + 0.15], i % 2 ? skin : mix(skin, sh, 0.35), 13 + i); T(ly < 0 ? [1.05, y0 - 0.12, m, ym - 0.12, e, y1 - 0.09, m, ym - 0.02] : [1.05, y0 + 0.12, m, ym + 0.12, e, y1 + 0.09, m, ym + 0.02], li, 23 + i); Lf(0.98, y0 + 0.15, e, y1 + 0.12, 0.022, 0, dk); }
      T([0.2, -0.42, 0.7, -0.78, 1.18, -1.16, 1.36, -1.06, 1.3, -0.88, 0.94, -0.52, 0.6, -0.2], ly < 0 ? li : skin, 31); Lf(0.62, -0.24, 1.3, -0.88, 0.026, 0.06, dk); for (i = 0; i < 4; i++) Lf(0.86, -0.36 + i * 0.27, 1.02, -0.38 + i * 0.27, 0.05, 0.2, ly < 0 ? li : sh); Lf(1.16, -1.1, 1.34, -1.0, 0.035, 0.1, lite(skin, 0.7));
    }, { size: s / 60 * 0.36, n: 0.5, dir: 0, fine: 1 });
    c.restore();
  }
  function abs(v) { return v < 0 ? -v : v; }

  // ------------------------------------------------------------------ things
  function pot(c, x, y, s, o) {                                                // y = bottom, s = half width
    o = o || {}; var C = o.col || '#8a3a22'; oval(c, x, y, 1.0 * s, 0.12 * s, 'rgba(0,0,0,0.3)');
    c.fillStyle = hgrad(c, x - s, x + s, [[0, deep(C, 0.62)], [0.24, deep(C, 0.62)], [0.25, shade(C, 0.36)], [0.56, shade(C, 0.36)], [0.57, C], [0.78, C], [0.79, lite(C, 0.4)], [0.9, lite(C, 0.4)], [0.91, C], [1, shade(C, 0.3)]]);
    c.beginPath(); c.moveTo(x - s, y - 1.05 * s); c.lineTo(x + s, y - 1.05 * s); c.quadraticCurveTo(x + 1.02 * s, y, x + 0.8 * s, y); c.lineTo(x - 0.8 * s, y); c.quadraticCurveTo(x - 1.02 * s, y, x - s, y - 1.05 * s); c.fill();
    ring(c, x - 1.08 * s, y - 0.78 * s, 0.17 * s, mix(C, '#000000', 0.45), 0.09 * s); ring(c, x + 1.08 * s, y - 0.78 * s, 0.17 * s, mix(C, '#000000', 0.25), 0.09 * s);
    oval(c, x, y - 1.05 * s, 1.06 * s, 0.2 * s, mix(C, '#000000', 0.4)); if (!o.lid) { oval(c, x, y - 1.05 * s, 0.94 * s, 0.15 * s, '#b8752e'); oval(c, x - 0.25 * s, y - 1.06 * s, 0.2 * s, 0.05 * s, '#e0b04a'); oval(c, x + 0.35 * s, y - 1.03 * s, 0.16 * s, 0.04 * s, '#7da03a'); }
    else { c.fillStyle = mix(C, '#ffffff', 0.05); c.beginPath(); c.ellipse(x, y - 1.05 * s, 1.0 * s, 0.4 * s, 0, PI, TAU); c.fill(); rrect(c, x - 0.12 * s, y - 1.58 * s, 0.24 * s, 0.18 * s, 0.06 * s, '#2a1a12'); }
  }
  function steam(c, S, x, y, s, n, a) { var i, q, T = twos(S.time); for (i = 0; i < n; i++) { q = (T * 0.28 + i / n) % 1; puff(c, x + sin(T * 1.1 + i * 2.4) * 0.3 * s * (0.4 + q) + (hash(i) - 0.5) * s * 0.8, y - q * 2.6 * s, s * (0.12 + q * 0.34), i + floor(T * 6 + i) % 4 * 0.13, a * 1.25 * sin(PI * q), '#fff0d2', '#c8a08a'); } }
  function plate(c, x, y, s, full) { oval(c, x, y + 0.12 * s, s, 0.24 * s, 'rgba(0,0,0,0.25)'); oval(c, x, y, s, 0.27 * s, '#e9dfcb'); oval(c, x, y - 0.03 * s, 0.76 * s, 0.18 * s, full ? '#b8752e' : '#d8ccb4'); if (full) { oval(c, x - 0.2 * s, y - 0.06 * s, 0.2 * s, 0.06 * s, '#e0b04a'); oval(c, x + 0.26 * s, y - 0.02 * s, 0.14 * s, 0.05 * s, '#7da03a'); } }
  function radio(c, x, y, s, on, T) {                                          // y = bottom, s = half width
    rrect(c, x - s, y - 1.25 * s, 2 * s, 1.25 * s, 0.16 * s, hgrad(c, x - s, x + s, [[0, '#2e1c10'], [0.7, '#7a4a26'], [1, '#a87042']])); rrect(c, x - 0.88 * s, y - 1.13 * s, 1.02 * s, 1.0 * s, 0.1 * s, '#24170e');
    for (var i = 0; i < 6; i++) line(c, x - 0.78 * s, y - (1.0 - i * 0.155) * s, x + 0.04 * s, y - (1.0 - i * 0.155) * s, '#5c4128', 0.045 * s);
    rrect(c, x + 0.24 * s, y - 1.08 * s, 0.62 * s, 0.42 * s, 0.05 * s, on ? '#ffcf6a' : '#3a2c1c'); if (on) { glow(c, x + 0.55 * s, y - 0.87 * s, 0.8 * s, '#ffb84a', 0.55 + 0.1 * sin(T * 9)); line(c, x + (0.42 + 0.2 * (0.5 + 0.5 * sin(T * 0.8))) * s, y - 1.04 * s, x + (0.42 + 0.2 * (0.5 + 0.5 * sin(T * 0.8))) * s, y - 0.7 * s, '#b8301c', 0.03 * s); }
    disc(c, x + 0.4 * s, y - 0.34 * s, 0.13 * s, '#d8b070'); disc(c, x + 0.72 * s, y - 0.34 * s, 0.13 * s, '#d8b070'); line(c, x + 0.7 * s, y - 1.25 * s, x + 1.2 * s, y - 2.3 * s, '#8a8a86', 0.03 * s);
  }
  function lamp(c, x, y, s) { line(c, x, y - 400, x, y - 0.5 * s, '#120c08', 2); poly(c, [x - 0.8 * s, y, x - 0.25 * s, y - 0.6 * s, x + 0.25 * s, y - 0.6 * s, x + 0.8 * s, y], '#2a1c12'); disc(c, x, y + 0.02 * s, 0.22 * s, '#ffe7b0'); glow(c, x, y + 0.1 * s, 2.6 * s, '#ffc66a', 0.6); }
  function candle(c, x, y, s, T, a) { a = a == null ? 1 : a; rrect(c, x - 0.16 * s, y - 0.9 * s, 0.32 * s, 0.9 * s, 0.05 * s, '#e8d8b4'); if (a > 0) { oval(c, x + sin(T * 11) * 0.02 * s, y - 1.16 * s, 0.09 * s * a, (0.22 + 0.03 * sin(T * 17)) * s * a, '#fff0b8'); glow(c, x, y - 1.1 * s, 3.4 * s, '#ffb04a', a * (0.75 + 0.08 * sin(T * 13))); } }
  function wheelS(c, x, y, r, a, tyre, rim) { ring(c, x, y, r * 0.88, tyre, r * 0.24); ring(c, x, y, r * 0.7, rim, max(0.8, r * 0.05)); for (var i = 0; i < 6; i++) line(c, x, y, x + cos(a + i * PI / 3) * r * 0.72, y + sin(a + i * PI / 3) * r * 0.72, rim, max(0.5, r * 0.035)); disc(c, x, y, r * 0.12, rim); }
  // the hero's green bike with rider (small to medium size). s = wheel radius; o.sil flat colour, o.rim edge light, o.empty no rider
  function bike(c, x, y, s, spin, o) {
    o = o || {}; if (o.rim && !o._r) { bike(c, x + (o.rimX || 1) * max(0.8, s * 0.05), y - s * 0.04, s, spin, { sil: o.rim, _r: 1, empty: o.empty, face: o.face }); }
    var m = o.sil, F = o.face || 1; function K(z) { return m || z; } c.save(); c.translate(x, y); c.scale(F, 1); c.lineCap = 'round';
    wheelS(c, -1.55 * s, -s, s, spin, K('#17130f'), K('#8f979a')); wheelS(c, 1.55 * s, -s, s, spin, K('#17130f'), K('#8f979a'));
    var G = K('#7d8f45'), w = 0.17 * s; line(c, -0.2 * s, -0.98 * s, -1.55 * s, -s, G, w); line(c, -0.62 * s, -2.42 * s, -1.55 * s, -s, G, w * 0.8); line(c, -0.2 * s, -0.98 * s, -0.62 * s, -2.42 * s, G, w); line(c, -0.62 * s, -2.42 * s, 1.1 * s, -2.32 * s, G, w); line(c, -0.2 * s, -0.98 * s, s, -1.92 * s, G, w); line(c, 1.1 * s, -2.32 * s, 1.55 * s, -s, G, w * 0.9);
    rect(c, -2.15 * s, -2.62 * s, 1.05 * s, 0.48 * s, K('#1d1d1f')); rect(c, -1.04 * s, -2.8 * s, 0.75 * s, 0.18 * s, K('#161616')); line(c, 1.1 * s, -2.32 * s, 0.98 * s, -2.95 * s, K('#3a3a3a'), 0.1 * s); line(c, 0.98 * s, -2.95 * s, 0.6 * s, -3.0 * s, K('#0f0f0f'), 0.12 * s);
    if (!o.empty) {
      line(c, -0.55 * s, -2.8 * s, 0.35 * s, -2.05 * s, K('#2c3a4a'), 0.42 * s); line(c, 0.35 * s, -2.05 * s, -0.1 * s, -0.95 * s, K('#2c3a4a'), 0.34 * s); line(c, -0.55 * s, -2.85 * s, 0.15 * s, -3.95 * s, K('#7a5c3c'), 0.68 * s); line(c, 0.15 * s, -3.85 * s, 0.62 * s, -3.02 * s, K('#6a4e32'), 0.24 * s);
      var t = o.time || 0; c.fillStyle = K('#c8372d'); c.beginPath(); c.moveTo(0.1 * s, -4.15 * s); c.quadraticCurveTo(-0.9 * s, -4.4 * s + sin(t * 8) * 0.15 * s, -1.9 * s, -4.15 * s + sin(t * 8 + 1.4) * 0.28 * s); c.lineTo(-1.7 * s, -3.85 * s + sin(t * 8 + 1.4) * 0.2 * s); c.quadraticCurveTo(-0.8 * s, -4.0 * s, 0.2 * s, -3.8 * s); c.fill();
      rrect(c, 0.02 * s, -4.95 * s, 0.76 * s, 0.86 * s, 0.24 * s, K('#d0a478')); rrect(c, -0.06 * s, -5.1 * s, 0.9 * s, 0.56 * s, 0.26 * s, K('#4a5834')); rrect(c, 0.42 * s, -4.72 * s, 0.46 * s, 0.24 * s, 0.08 * s, m || '#5fe9f5');
    }
    c.restore();
  }
  function gull(c, x, y, s, t, col) { var f = sin(t * 7) * 0.5; c.strokeStyle = col || '#f0ece2'; c.lineWidth = max(1.2, s * 0.16); c.lineCap = 'round'; c.beginPath(); c.moveTo(x - s, y - f * s); c.quadraticCurveTo(x - 0.4 * s, y - 0.45 * s, x, y); c.quadraticCurveTo(x + 0.4 * s, y - 0.45 * s, x + s, y - f * s); c.stroke(); }
  function jackfruit(c, x, y, s) { var i, a, r; oval(c, x, y, s * 0.72, s, '#5f7a26', 0.12); oval(c, x + 0.12 * s, y - 0.1 * s, s * 0.52, s * 0.78, '#8fae3c', 0.12); for (i = 0; i < 60; i++) { a = i * 2.4; r = Math.sqrt(i / 60); disc(c, x + cos(a) * r * 0.64 * s, y + sin(a) * r * 0.9 * s, 0.05 * s, i % 2 ? '#48611c' : '#b4cc5c'); } line(c, x - 0.1 * s, y - s, x - 0.16 * s, y - 1.4 * s, '#5a3e22', 0.12 * s); }
  // =================================================================== THE PAINTERS (one per story, S.p.n = shot)
  var P = {};
  function pl(c, S, key, depth, fn, travel) { plane(c, S, key, par(S, depth, travel), fn); }
  function full(c, W, st) { rect(c, -PAD, -PAD, W + 2 * PAD, H + 2 * PAD, vgrad(c, -PAD, H, st)); }
  function dark(c, W, a, col) { rect(c, -PAD, -PAD, W + 2 * PAD, H + 2 * PAD, rgba(col || '#05060c', a)); }
  function pool(c, W, x, y, r, col, a, edge) {                                 // one light, everything else falls off
    var g = c.createRadialGradient(x, y, r * 0.15, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(edge || '#050308', 0.86)); rect(c, -PAD, -PAD, W + 2 * PAD, H + 2 * PAD, g);
  }
  // Nonna's kitchen: tiled wall, shelf, window; b = brightness 0..1, night colour in the window
  function kitchen(c, W, b, o) {
    o = o || {}; var i, j, x, y, z = o.z || 1, tw = 46 * z, wall = mix('#2a1a10', '#d8a860', b), y0 = 300;
    full(c, W, [[0, mix(wall, '#1a0d06', 0.55)], [0.6, wall], [1, mix(wall, '#1a0d06', 0.3)]]);
    for (j = 0; j < 7; j++) for (i = -4; i < W / tw + 4; i++) {
      x = i * tw; y = y0 + j * tw; rect(c, x, y, tw - 2, tw - 2, mix(mix('#2a1a10', '#efe2c4', b), '#1a0d06', 0.05 + hash(i * 3 + j) * 0.12));
      var bl = mix('#1c2030', '#4a78a8', b); if ((i + j) % 2 === 0) { poly(c, [x + tw / 2, y + 5, x + tw - 7, y + tw / 2, x + tw / 2, y + tw - 7, x + 5, y + tw / 2], bl); poly(c, [x + tw / 2, y + 14 * z, x + tw - 16 * z, y + tw / 2, x + tw / 2, y + tw - 16 * z, x + 14 * z, y + tw / 2], mix('#2a1a10', '#efe2c4', b)); } else ring(c, x + tw / 2, y + tw / 2, tw * 0.26, bl, 2.4);
    }
    if (o.win) { x = o.win; rect(c, x - 96, 118, 192, 176, mix('#1a0d06', '#6a4424', b)); rect(c, x - 84, 130, 168, 152, vgrad(c, 130, 282, o.sky || [[0, '#0e1a34'], [1, '#2c4468']])); if (o.view) o.view(c, x); rect(c, x - 4, 130, 8, 152, mix('#1a0d06', '#6a4424', b)); rect(c, x - 84, 200, 168, 7, mix('#1a0d06', '#6a4424', b)); }
    if (o.shelf) { x = o.shelf; rect(c, x, 246, 300, 11, mix('#1a0d06', '#7a5028', b)); for (i = 0; i < 7; i++) { var q = 16 + hash(i * 5) * 10, hh = 26 + hash(i * 3) * 34; rrect(c, x + 14 + i * 41, 246 - hh, q * 1.5, hh, 5, mix('#1a0d06', ['#a8452f', '#4a78a8', '#c89a3a', '#6d7d3b', '#d8c8a0'][i % 5], b * 0.9)); } }
  }
  function table(c, W, y, col) { rect(c, -PAD, y, W + 2 * PAD, H - y + PAD, vgrad(c, y, H, [[0, col], [0.12, mix(col, '#000000', 0.35)], [1, mix(col, '#000000', 0.75)]])); rect(c, -PAD, y, W + 2 * PAD, 3, mix(col, '#ffe0b0', 0.35)); }
  var NONNA = { dress: 1, coat: '#6a4478', apron: '#f3ead8', skin: '#e2b08a', hair: '#e8e4dc', hat: 'bun', glasses: 1 };
  var GUZE = { coat: '#3f6f8f', legs: '#2f556e', hat: 'cap', hatCol: '#3f6f8f', skin: '#c98d63', hair: '#8a857e', stache: '#8a857e' };
  function as(o, q) { var r = {}, k; for (k in o) r[k] = o[k]; for (k in (q || {})) r[k] = q[k]; return r; }
  var GUZF = { id: 'guze', skin: '#c98d63', hat: 'cap', hatCol: '#3f6f8f', stache: '#8a857e', hair: '#8a857e', coat: '#3f6f8f' }, NONNAF = { id: 'nonna', skin: '#e2b08a', hair: '#e8e4dc', hat: 'bun', coat: '#6a4478', apron: '#f3ead8', age: 1, glasses: 1, browCol: '#a8a298' };

  // ------------------------------------------------------------------ 1 · Nonna's radio
  P.side_radio = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n;
    if (n === 0) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#070d1c'], [0.5, '#16283f'], [0.75, '#3a5470'], [1, '#22344a']]); });
      mist(c, S, 210, 90, '#5a7898', 0.32, 14, 3);
      pl(c, S, 'far', 0.3, function (c) { ridge(c, W, 470, 90, 2, '#2a4058'); village(c, W * 0.5, 432, 420, 5, '#24384e', { hump: 1, h: 60 }); church(c, W * 0.72, 420, 34, '#22364c'); });
      mist(c, S, 440, 60, '#4a6886', 0.3, 9, 8);
      pl(c, S, 'mid', 0.75, function (c) {
        rect(c, -PAD, 560, W + 2 * PAD, 320, vgrad(c, 560, 680, [[0, '#1a2838'], [1, '#05080e']])); village(c, W * 0.6, 566, W * 0.62, 21, '#0d1724', { h: 210, dark: '#152438', edge: '#2a4058' });
        var x = W * 0.735; rect(c, x - 3, 470, 48, 96, '#ffb858'); rect(c, x + 19, 470, 5, 96, '#0d1724'); rect(c, x + 78, 420, 26, 34, '#ffc870');
      });
      var lx = W * 0.75 + par(S, 0.75); glow(c, lx, 510, 230, '#ff9a3a', 0.5); shaft(c, lx, 545, 40, lx - 70, 640, 230, '#ffb050', 0.4);
      for (var i = 0; i < 16; i++) { c.fillStyle = 'rgba(255,190,110,' + (0.1 + 0.2 * hash(floor(T * 6) + i)).toFixed(3) + ')'; c.fillRect(lx - 130 + hash(i * 3) * 190, 572 + hash(i) * 50, 16 + hash(i * 7) * 20, 1.6); }
      var bx = lerp(W * 0.2, W * 0.36, t); // boy + moped, about 5 % of the frame
      bike(c, bx + 22, 585, 7, T * 2, { empty: 1, sil: '#060a10', rim: '#7fa6c8' }); person(c, bx - 4, 586, 44, { sil: '#060a10', rim: '#a8c8e0', walk: T * 4.5, lean: 0.22, aF: 1.2, aB: 1.0 });
      rain(c, S, 150, 0.22, 0.26, 30);
      pl(c, S, 'near', 2.2, function (c) { poly(c, [-PAD, -PAD, W * 0.1, -PAD, W * 0.085, 300, W * 0.1, H + PAD, -PAD, H + PAD], '#03060b'); line(c, W * 0.09, 170, W * 0.3, 120, '#03060b', 5); rrect(c, W * 0.27, 118, 26, 34, 6, '#03060b'); });
      rain(c, S, 22, 0.24, 0.2, 90);
    } else if (n === 1) {
      pl(c, S, 'wall', 0.4, function (c) {
        full(c, W, [[0, '#0a1220'], [1, '#111c2c']]); for (var j = 0; j < 12; j++) for (var i = -3; i < W / 92 + 3; i++) rrect(c, i * 92 + (j % 2) * 46, j * 60 - 20, 88, 56, 5, mix('#1a2a3e', '#0c1624', hash(i * 7 + j)));
        var x = W * 0.63; rect(c, x - 118, 86, 236, 560, '#2a1810'); rect(c, x - 100, 104, 200, 540, vgrad(c, 104, 640, [[0, '#ffcf80'], [0.6, '#f09a40'], [1, '#a85a20']]));
        rect(c, x - 60, 150, 74, 50, '#c87a34'); rect(c, x - 100, 400, 200, 4, '#c87a34'); rect(c, -PAD, 640, W + 2 * PAD, 240, '#0a0f18'); poly(c, [x - 100, 640, x + 100, 640, x + 30, H, x - 420, H], 'rgba(255,160,70,0.32)');
      });
      var x = W * 0.63 + par(S, 0.4); glow(c, x, 380, 420, '#ff9a3a', 0.34); shaft(c, x - 40, 420, 180, x - 420, 700, 520, '#ffb050', 0.2);
      person(c, x + 34, 642, 400, { dress: 1, sil: '#2a120a', hat: 'bun', face: -1, aF: 0.9 + 0.1 * sin(T * 1.2), bend: 1.4, aB: 0.2 });
      person(c, x - 250, 668, 380, { sil: '#070b12', rim: '#ffb464', rimX: 1, hat: 'cap', aF: 0.25, aB: 0.1, bend: 0.3, lean: 0.05 });
      for (var k = 0; k < 7; k++) { var q = (T * 1.6 + k * 0.37) % 1; c.fillStyle = 'rgba(255,205,150,' + (0.8 * (1 - q)).toFixed(2) + ')'; c.fillRect(x - 290 + k * 14, 380 + k * 22 + q * q * 230, 2, 7); }
      rain(c, S, 90, 0.1, 0.2, 36);
    } else if (n === 2) {
      pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#160c06'], [1, '#2c180a']]); for (var i = 0; i < 9; i++) glow(c, hash(i) * W, 120 + hash(i * 3) * 300, 60 + 60 * hash(i * 7), '#a8642a', 0.3); });
      pl(c, S, 'chassis', 1, function (c) {                                      // the open radio, from behind: valves, coil, wires
        var x = W * 0.56, i; rrect(c, x - 400, 130, 860, 560, 26, hgrad(c, x - 400, x + 460, [[0, '#2a170c'], [1, '#6a3e1e']])); rrect(c, x - 360, 166, 780, 510, 14, '#120a06');
        rect(c, x - 360, 420, 780, 256, '#5c4a34'); for (i = 0; i < 4; i++) { var vx = x + 40 + i * 92; rrect(c, vx - 26, 240 + (i % 2) * 24, 52, 180 - (i % 2) * 24, 24, 'rgba(255,190,110,0.14)'); rect(c, vx - 20, 394, 40, 30, '#2a2018'); line(c, vx, 394, vx, 300, '#c89058', 4); }
        disc(c, x - 230, 330, 84, '#8a4a20'); for (i = 0; i < 8; i++) ring(c, x - 230, 330, 78 - i * 8, i % 2 ? '#c8742c' : '#6a3414', 5); [['#d8342a', 20], ['#2a6fd8', 46], ['#f2c230', 70]].forEach(function (w) { curve(c, x - 150, 350 + w[1] * 0.5, x - 40, 390 + w[1] * 2.6, x + 70, 430 + w[1] * 0.4, w[0], 8); });
      });
      var gx = W * 0.56 + par(S, 1), on = part(t, 0.45, 0.62); for (var v = 0; v < 4; v++) glow(c, gx + 40 + v * 92, 340, 90 + 40 * on, '#ff8a2a', on * (0.55 + 0.1 * sin(T * 12 + v)));
      var hx = gx - 82 + sin(T * 5) * 3 * (1 - on), hy = 432; line(c, hx - 4, hy, hx - 96, hy + 62, '#c8ccd0', 9); line(c, hx - 90, hy + 58, hx - 160, hy + 104, '#c8372d', 24); hand(c, hx - 250, hy + 150, 74, -0.42, '#b98456', '#3f6f8f', { curl: 1 });
      if (t > 0.42 && t < 0.6) { glow(c, hx, hy, 170, '#ffe6a0', 1 - abs(t - 0.48) * 9); for (var s = 0; s < 12; s++) { var a = hash(s) * TAU, r = (t - 0.42) * 900 * (0.4 + hash(s * 3)); line(c, hx + cos(a) * r, hy + sin(a) * r + r * r * 0.002, hx + cos(a) * (r + 14), hy + sin(a) * (r + 14), '#fff0b0', 2.4); } }
    } else if (n === 3) {
      pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#120a08'], [0.7, '#2a160a'], [1, '#140a06']]); for (var i = 0; i < 12; i++) glow(c, hash(i * 2) * W, 80 + hash(i * 3) * 320, 40 + 60 * hash(i), i % 3 ? '#b8702c' : '#3a5a8a', 0.24); });
      var g = 0.6 + 0.4 * part(t, 0.05, 0.4); glow(c, W * 0.66, 520, 560, '#ff9a3a', 0.4 * g);
      bust(c, W * 0.36, 330, 168, { id: 'guze', cast: { age: 0.2, hair: '#3f2f26' }, face: 1, lx: 1, skin: '#c98d63', hat: 'cap', hatCol: '#3f6f8f', coat: '#3f6f8f', down: 0.9 - 0.7 * part(t, 0.5, 0.65), lookY: 1.6 - 1.4 * part(t, 0.48, 0.6), mood: feel(t, [0, 'happy', 0.95]), hair: '#3f2f26', stache: '#3f2f26', blink: (T % 3.1) < 0.12 });
      radio(c, W * 0.72, 640, 132, true, T); motes(c, S, 30, '#ffd090', 0.5, 120, 560);
    } else if (n === 4) {
      pl(c, S, 'k', 0.4, function (c) { kitchen(c, W, 0.42, { shelf: W * 0.08, win: W * 0.82 }); pool(c, W, W * 0.48, 360, W * 0.62, '#ff9a3a', 0.1, '#120804'); });
      var lx2 = W * 0.48 + par(S, 0.7); lamp(c, lx2, 176, 40); shaft(c, lx2, 176, 50, lx2, 560, 640, '#ffb860', 0.22);
      person(c, W * 0.7, 640, 380, as(NONNA, { hair: '#4a3224', glasses: 0, face: -1, aF: 1.1 + 0.08 * sin(T * 1.4), bend: 0.5, rim: '#ffd9a0', rimX: -1 }));
      person(c, W * 0.34, 646, 380, as(GUZE, { sit: 1, hair: '#3f2f26', stache: '#3f2f26', aF: 1.0 + 0.5 * max(0, sin(T * 5)), bend: 1.5, aB: 0.9, rim: '#ffd9a0', lean: 0.1 }));
      table(c, W, 544, '#8a5a30'); pot(c, W * 0.57, 566, 58); steam(c, S, W * 0.57, 500, 44, 7, 0.24); plate(c, W * 0.42, 560, 48, 1); plate(c, W * 0.3, 572, 46, 0); plate(c, W * 0.3, 565, 46, 0); motes(c, S, 26, '#ffd9a0', 0.4, 100, 520);
    } else {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#060a1c'], [0.55, '#1a2850'], [0.8, '#5a4a6a'], [1, '#c07a50']]); }); starry(c, S, 120, 0.85, 430);
      pl(c, S, 'far', 0.3, function (c) { ridge(c, W, 540, 60, 4, '#3a3450'); church(c, W * 0.22, 520, 26, '#322c48'); village(c, W * 0.1, 526, W * 0.3, 9, '#322c48', { h: 40, lit: 0.12 }); });
      pl(c, S, 'house', 0.9, function (c) {
        ridge(c, W, 600, 26, 9, '#0c0e1c'); var x = W * 0.66; rect(c, x - 150, 400, 300, 220, '#10121f'); rect(c, x - 158, 392, 316, 12, '#1c1f30'); rect(c, x + 60, 346, 40, 50, '#10121f'); line(c, x - 110, 392, x - 110, 268, '#10121f', 4); line(c, x - 140, 290, x - 80, 290, '#10121f', 3); line(c, x - 132, 306, x - 88, 306, '#10121f', 3);
        rect(c, x - 116, 440, 170, 104, '#ffbe62'); rect(c, x - 116, 440, 170, 104, vgrad(c, 440, 544, [[0, 'rgba(255,235,180,0.6)'], [1, 'rgba(200,90,30,0.4)']])); rect(c, x + 84, 470, 46, 150, '#241a1c');
      });
      var hx2 = W * 0.66 + par(S, 0.9); c.save(); c.beginPath(); c.rect(hx2 - 116, 440, 170, 104); c.clip();
      person(c, hx2 - 80, 640, 178, { sil: '#4a1e0e', dress: 1, hat: 'bun', aF: 0.5, aB: 0.2 }); person(c, hx2 + 24, 640, 186, { sil: '#4a1e0e', hat: 'cap', face: -1, aF: 1.2, bend: 0.5, stache: '#4a1e0e' }); radio(c, hx2 - 26, 545, 20, true, T); c.restore();
      rect(c, hx2 - 34, 440, 5, 104, '#10121f'); glow(c, hx2 - 30, 500, 330, '#ff9a3a', 0.42 + 0.03 * sin(T * 3));
      bike(c, hx2 - 250, 606, 11, 0, { empty: 1, sil: '#080a14', rim: '#c08a60' });
      pl(c, S, 'near', 2, function (c) { for (var i = 0; i < 26; i++) { var x = hash(i) * W * 0.36 - 60; curve(c, x, H + 40, x + 6, 640, x + 26 * (hash(i * 3) - 0.3), 590 + hash(i * 5) * 50, '#04050c', 5); } });
    }
  };

  // ------------------------------------------------------------------ 2 · the last trip of the ferry
  function hull(c, x, y, s, col, o) {                                          // the ferry from the side, s = length/10; y = waterline
    o = o || {}; poly(c, [x - 5 * s, y - 1.25 * s, x + 5.3 * s, y - 1.5 * s, x + 4.5 * s, y + 0.2 * s, x - 4.7 * s, y + 0.2 * s], col); rect(c, x - 4.2 * s, y - 2.15 * s, 7.3 * s, 0.95 * s, mix(col, '#ffffff', 0.05)); rect(c, x - 3.4 * s, y - 2.85 * s, 5.4 * s, 0.75 * s, mix(col, '#ffffff', 0.08)); rect(c, x + 0.9 * s, y - 3.5 * s, 1.5 * s, 0.7 * s, mix(col, '#ffffff', 0.1));
    rect(c, x - 2.5 * s, y - 3.9 * s, 0.9 * s, 1.1 * s, o.funnel || col); line(c, x + 1.6 * s, y - 3.5 * s, x + 1.6 * s, y - 4.6 * s, col, max(1, 0.06 * s)); if (o.rim) { line(c, x - 5 * s, y - 1.25 * s, x + 5.3 * s, y - 1.5 * s, o.rim, max(1, 0.035 * s)); line(c, x - 3.4 * s, y - 2.85 * s, x + 2 * s, y - 2.85 * s, o.rim, max(1, 0.03 * s)); }
    var i; for (i = 0; i < 15; i++) { rect(c, x - 3.9 * s + i * 0.46 * s, y - 1.85 * s, 0.24 * s, 0.24 * s, o.win && hash(i * 3 + 1) < o.win ? (o.light || '#ffcf7a') : mix(col, '#000000', 0.35)); if (i < 11) rect(c, x - 3.1 * s + i * 0.46 * s, y - 2.6 * s, 0.24 * s, 0.24 * s, o.win && hash(i * 5 + 2) < o.win ? (o.light || '#ffcf7a') : mix(col, '#000000', 0.35)); } rect(c, x + 1.0 * s, y - 3.3 * s, 1.3 * s, 0.24 * s, o.bridge || mix(col, '#000000', 0.35));
  }
  P.side_capitano = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    if (n === 0) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#060a16'], [0.6, '#142238'], [0.82, '#2c4460'], [1, '#101a28']]); }); starry(c, S, 90, 0.7, 380); mist(c, S, 420, 70, '#3a5878', 0.3, 8, 4);
      pl(c, S, 'ship', 0.6, function (c) { hull(c, W * 0.88, 586, 178, '#0c1420', { rim: '#4a6a8c', funnel: '#3a1a1c' }); for (var i = 0; i < 26; i++) line(c, W * 0.3 + i * 44, 372, W * 0.3 + i * 44 + 4, 586, 'rgba(90,60,50,0.16)', 5); rect(c, W * 0.36, 466, 130, 120, '#04070d'); poly(c, [W * 0.36, 582, W * 0.36 + 130, 582, W * 0.36 + 60, 608, W * 0.36 - 110, 608], '#1a2636'); });
      pl(c, S, 'quay', 1, function (c) { rect(c, -PAD, 586, W + 2 * PAD, 320, vgrad(c, 582, 680, [[0, '#2a3c50'], [1, '#04070c']])); for (var i = 0; i < 7; i++) rrect(c, W * 0.04 + i * 190, 568, 16, 24, 4, '#0a121c'); });
      for (i = 0; i < 40; i++) { x = W * 0.04 + i / 40 * W * 0.34 + hash(i * 7) * 12 + par(S, 1); person(c, x, 591 + hash(i * 3) * 12, 30 + hash(i) * 8, { sil: '#060a12', rim: '#5a7c9c', face: 1, aF: i % 5 === 0 ? 1.6 : 0.2, dress: i % 3 === 0, hat: i % 4 === 0 ? 'cap' : 'bun' }); if (i % 5 === 0) { disc(c, x + 13, 574, 2.4, '#ffe0a0'); glow(c, x + 13, 574, 54, '#ff9a3a', 0.55 + 0.08 * sin(T * 7 + i)); } }
      pl(c, S, 'near', 2.2, function (c) { line(c, -60, 200, W * 0.2, 760, '#02040a', 13); line(c, W * 0.93, -PAD, W * 0.98, H + PAD, '#02040a', 34); });
    } else if (n === 1) {
      pl(c, S, 'g', 0.4, function (c) { full(c, W, [[0, '#0c0a0a'], [1, '#1c120e']]); var x = W * 0.54, y = 380, r = 236; disc(c, x, y, r + 26, '#3a3430'); disc(c, x, y, r + 12, '#6a5c4a'); disc(c, x, y, r, '#141010'); ring(c, x, y, r - 40, '#c8372d', 16, PI * 0.8, PI * 1.02); for (var i = 0; i <= 20; i++) { var a = PI * 0.8 + i / 20 * PI * 1.4, q = i % 5 ? 14 : 30; line(c, x + cos(a) * (r - 18), y + sin(a) * (r - 18), x + cos(a) * (r - 18 - q), y + sin(a) * (r - 18 - q), '#e8dcc0', i % 5 ? 3 : 6); } c.fillStyle = '#e8dcc0'; c.font = '600 34px sans-serif'; c.textAlign = 'center'; c.fillText('0', x - 128, y + 126); c.fillText('1/2', x, y - 134); c.fillText('1', x + 128, y + 126); c.textAlign = 'left'; });
      var gx = W * 0.54 + par(S, 0.4), an = PI * lerp(0.92, 0.805, part(t, 0.1, 0.9)) + sin(T * 21) * 0.008; line(c, gx - cos(an) * 34, 380 - sin(an) * 34, gx + cos(an) * 186, 380 + sin(an) * 186, '#ffb050', 8); disc(c, gx, 380, 20, '#2a2220'); glow(c, gx - 150, 470, 210, '#ff3a20', 0.2 + 0.16 * max(0, sin(T * 5)));
      var sg = c.createLinearGradient(gx - 260, 120, gx + 200, 520); sg.addColorStop(0, 'rgba(255,240,215,0.16)'); sg.addColorStop(0.4, 'rgba(255,240,215,0)'); disc(c, gx, 380, 236, sg);
    } else if (n === 2) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#050a18'], [0.5, '#12243c'], [0.72, '#3a5a78'], [1, '#0a1420']]); disc(c, W * 0.3, 210, 30, '#e8eef0'); }); starry(c, S, 110, 0.7, 360); glow(c, W * 0.3, 210, 240, '#a8c8e0', 0.45);
      pl(c, S, 'gozo', 0.2, function (c) { c.save(); c.beginPath(); c.rect(-PAD, 0, W + 2 * PAD, 432); c.clip(); ridge(c, W, 446, 110, 5.2, '#1c3048'); village(c, W * 0.74, 392, 150, 6, '#1c3048', { h: 30 }); church(c, W * 0.8, 388, 15, '#1c3048'); c.restore(); });
      seaBand(c, S, 430, '#2a4a66', '#04080f', '#c8dcea', W * 0.3); var sx = lerp(W * 0.5, W * 0.62, t), sy = 474 + sin(T * 0.9) * 1.6;
      poly(c, [sx - 60, sy, sx - W * 0.66, sy + 40, sx - W * 0.66, sy + 74, sx - 50, sy + 6], 'rgba(200,220,235,0.13)'); hull(c, sx, sy, 13, '#0a1220', { win: 0.75, rim: '#6a8cac', bridge: '#ffcf7a' }); glow(c, sx, sy - 26, 130, '#ffb050', 0.42); shaft(c, sx + 60, sy - 40, 6, sx + 380, sy - 14, 90, '#ffe0a0', 0.32);
      for (i = 0; i < 6; i++) { var q = (T * 0.12 + i / 6) % 1; glow(c, sx - 28 - q * 190, sy - 56 - q * 60, 14 + q * 50, '#6a7c90', 0.35 * (1 - q), false); }
      pl(c, S, 'wave', 2, function (c) { ridge(c, W, 676, 34, 3, '#02050b', 14); });
    } else if (n === 3) {
      var day = floor(clamp(t, 0, 0.999) * 3), kk = t * 3 % 1, C = [['#1a2a4a', '#f0a060'], ['#5a2c1e', '#ff7a3a'], ['#22183a', '#c86a6a']][day];
      full(c, W, [[0, C[0]], [0.62, C[1]], [1, '#1a0e10']]); var sunx = lerp(W * 0.36, W * 0.62, kk), suny = 330 + 70 * abs(kk - 0.5); disc(c, sunx, suny, 34, '#ffe6b8'); glow(c, sunx, suny, 320, C[1], 0.7); seaBand(c, S, 432, mix(C[1], '#1a1420', 0.45), '#120c14', '#ffd9a0', sunx);
      pl(c, S, 'br' + day, 0.8, function (c) {                                    // wheelhouse from inside: window frames, tally marks
        rect(c, -PAD, -PAD, W + 2 * PAD, 280, '#0a0810'); rect(c, -PAD, 530, W + 2 * PAD, 360, '#0a0810'); var i; for (i = -1; i < 6; i++) rect(c, i * W * 0.235 - 14, 100, 28, 460, '#0a0810'); rect(c, W * 0.72, 100, W * 0.5, 460, '#0e0b14');
        for (i = 0; i < [1, 7, 30][day]; i++) { var g = floor(i / 5), m = i % 5, x = W * 0.75 + (g % 3) * 74, y = 200 + floor(g / 3) * 96; if (m < 4) line(c, x + m * 12, y, x + m * 12 + 2, y + 60, '#b8a08a', 4); else line(c, x - 8, y + 46, x + 48, y + 12, '#b8a08a', 4); }
      });
      person(c, W * 0.3 + par(S, 1), 690, 420, { sil: '#07050b', rim: C[1], rimX: 1, hat: 'captain', beard: '#07050b', long: 1, aF: 0.2 + 0.1 * day, aB: 0.1, lean: 0.03 * day }); ring(c, W * 0.52 + par(S, 1), 640, 110, '#07050b', 13); for (i = 0; i < 8; i++) line(c, W * 0.52 + par(S, 1) + cos(i * PI / 4) * 24, 640 + sin(i * PI / 4) * 24, W * 0.52 + par(S, 1) + cos(i * PI / 4) * 142, 640 + sin(i * PI / 4) * 142, '#07050b', 9);
      if (kk < 0.08 && day > 0) dark(c, W, 1 - kk / 0.08);
    } else if (n === 4) {
      pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#0a0c16'], [0.65, '#22202c'], [1, '#0a0a10']]); for (var i = 0; i < 7; i++) rect(c, W * 0.55 + i * 70, 170, 3, 330, 'rgba(180,150,130,0.10)'); }); glow(c, W * 0.95, 360, 480, '#c84a2a', 0.42);
      bust(c, W * 0.38, 346, 182, { face: 1, lx: 1, rim: '#ff8a5a', id: 'capitano', skin: '#a9704c', hat: 'captain', beard: '#6d1f14', hair: '#6d1f14', coat: '#27405e', age: 1, lookX: 1.6, mood: feel(t, [0, 'sad', 0.95]), down: 0.4 - 0.4 * part(t, 0.5, 0.75), blink: t > 0.2 && t < 0.3 });
      motes(c, S, 30, '#ffb090', 0.35, 100, 620, 5);
    } else {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#1a0a10'], [0.5, '#6a1e18'], [0.78, '#e0602a'], [1, '#2a0e0c']]); disc(c, W * 0.7, 470, 74, '#ffd08a'); }); glow(c, W * 0.7, 470, 520, '#ff7a2a', 0.65); mist(c, S, 300, 90, '#8a2c1c', 0.35, 10, 7); seaBand(c, S, 540, '#a8401e', '#14060a', '#ffc070', W * 0.7);
      pl(c, S, 'bow', 0.9, function (c) { poly(c, [-PAD, 372, W * 0.6, 440, W * 0.5, H + PAD, -PAD, H + PAD], '#0c060a'); line(c, -PAD, 370, W * 0.6, 438, '#d8582a', 3); for (var i = 0; i < 11; i++) line(c, -60 + i * W * 0.058, 352 + i * W * 0.0066 * 1.1, -60 + i * W * 0.058, 392 + i * W * 0.0066, '#0c060a', 4); line(c, -PAD, 340, W * 0.58, 410, '#0c060a', 4); line(c, W * 0.22, 420, W * 0.22, -PAD, '#0c060a', 16); });
      // the flag: grows out of the frame
      var fx = W * 0.22 + par(S, 0.9) + 6, up = part(t, 0.05, 0.45), fw = W * 0.52, fh = 236, fy = lerp(340, 122, up), wv = function (u) { return sin(u * 7 - T * 4.2) * 26 * u; }, k;
      c.beginPath(); c.moveTo(fx, fy); for (k = 0; k <= 24; k++) c.lineTo(fx + fw * k / 24, fy + wv(k / 24) + 10 * k / 24); for (k = 24; k >= 0; k--) c.lineTo(fx + fw * k / 24 - 34 * (k % 2) * (k / 24), fy + fh + wv(k / 24) - 20 * k / 24); c.closePath(); c.fillStyle = hgrad(c, fx, fx + fw, [[0, '#4a0c10'], [0.3, '#a81e1c'], [0.5, '#6a1014'], [0.75, '#c02a20'], [1, '#5a0e12']]); c.fill();
      c.save(); c.translate(fx + fw * 0.45, fy + fh * 0.5 + wv(0.45)); c.rotate(cos(0.45 * 7 - T * 4.2) * 0.08); c.scale(0.86, 0.86); gear(c, 0, 0, 92, 12, 0, '#120608'); disc(c, 0, 0, 62, '#8a1618'); line(c, 0, -62, 0, 44, '#120608', 13); line(c, -24, -34, 24, -34, '#120608', 11); ring(c, 0, 8, 38, '#120608', 12, 0.25, PI - 0.25); ring(c, 0, -52, 11, '#120608', 7); c.restore();
      person(c, W * 0.47 + par(S, 0.9), 428, 46, { sil: '#0a0408', rim: '#ffa060', hat: 'captain', beard: '#0a0408', long: 1, aF: 0.3, aB: 0.2 });
      for (i = 0; i < 26; i++) { x = (hash(i) * W + T * (60 + 90 * hash(i * 3))) % W; c.fillStyle = 'rgba(255,190,120,' + (0.25 + 0.5 * hash(i * 9)).toFixed(2) + ')'; c.fillRect(x, 160 + hash(i * 5) * 420 + sin(T + i) * 16, 2.4, 2.4); }
    }
  };

  // ------------------------------------------------------------------ 3 · the secret of the jackfruit
  function treeJ(c, x, y, h, leaf, bark, fruit, sway) {
    if (h < 6) return; line(c, x, y, x + sway * 0.4, y - h * 0.55, bark, max(2, h * 0.075)); curve(c, x + sway * 0.3, y - h * 0.4, x - h * 0.12, y - h * 0.55, x - h * 0.24, y - h * 0.66, bark, max(1.4, h * 0.035)); curve(c, x + sway * 0.3, y - h * 0.45, x + h * 0.12, y - h * 0.58, x + h * 0.26, y - h * 0.7, bark, max(1.4, h * 0.035));
    var i, a, r; for (i = 0; i < 34; i++) { a = i * 2.4; r = Math.sqrt(i / 34); r *= 0.94; var tx = cos(a) * r, ty = sin(a) * r, lt = clamp(0.5 - ty * 0.5 - tx * 0.3, 0, 1); blob(c, x + sway + tx * h * 0.4, y - h * 0.78 + ty * h * 0.27, h * (0.1 + 0.035 * hash(i)), h * (0.075 + 0.03 * hash(i * 2)), lt > 0.5 ? mix(leaf, '#e8d070', (lt - 0.5) * 0.6) : mix(leaf, '#1c2a34', (0.5 - lt) * 0.9), i, 0, -1); }
    for (i = 0; i < (fruit || 0); i++) jackfruit(c, x + [0.09, -0.12, 0.2][i] * h, y - [0.4, 0.5, 0.56][i] * h, h * 0.05);
  }
  P.side_seme = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    if (n === 0) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#4a6a88'], [0.45, '#e0a878'], [0.66, '#ffe0a8'], [1, '#c88a5a']]); disc(c, W * 0.7, 396, 40, '#fff6dc'); }); glow(c, W * 0.7, 396, 460, '#ffd080', 0.7);
      pl(c, S, 'far', 0.25, function (c) { c.save(); c.beginPath(); c.rect(-PAD, 0, W + 2 * PAD, 446); c.clip(); village(c, -80, 446, W * 0.42, 31, '#a88470', { h: 74, hump: 1 }); church(c, W * 0.16, 420, 34, '#a07c6a'); c.restore(); }); mist(c, S, 430, 44, '#ffe6c0', 0.4, 6, 2);
      seaBand(c, S, 444, '#d8a070', '#5a4438', '#fff2d0', W * 0.7); var sx = lerp(W * 0.8, W * 0.68, t), sy = 484 + sin(T * 0.8) * 2;   // the ship with a tan sail
      poly(c, [sx - 70, sy - 14, sx + 64, sy - 18, sx + 46, sy + 8, sx - 50, sy + 8], '#4a3024'); line(c, sx, sy - 14, sx, sy - 164, '#4a3024', 4); poly(c, [sx - 6, sy - 156, sx - 70, sy - 34, sx - 4, sy - 28], '#a8684a'); poly(c, [sx + 6, sy - 150, sx + 56, sy - 36, sx + 6, sy - 30], '#8e5440'); poly(c, [sx - 60, sy + 8, sx + 46, sy + 8, sx + 20, sy + 92, sx - 30, sy + 92], 'rgba(70,40,30,0.22)');
      pl(c, S, 'quay', 1.1, function (c) { poly(c, [-PAD, 590, W * 0.42, 596, W * 0.45, 624, W * 0.44, H + PAD, -PAD, H + PAD], '#4a3428'); rect(c, -PAD, 588, W * 0.42 + PAD, 5, '#d8a070'); rrect(c, W * 0.37, 566, 14, 26, 4, '#3a261c'); });
      x = W * 0.29 + par(S, 1.1); person(c, x, 592, 48, { sil: '#33201a', rim: '#ffe0a8', dress: 1, hat: 'bun', aF: 2.7 + 0.3 * sin(T * 4), bend: 0.2 }); for (i = 0; i < 5; i++) gull(c, W * 0.42 + i * 60 + T * 9, 230 + hash(i) * 90 + sin(T + i) * 8, 10, T + i, '#fff2dc');
    } else if (n === 1) {
      pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#2e3a40'], [0.6, '#6a4a3a'], [1, '#2a1c20']]); for (var i = 0; i < 14; i++) glow(c, hash(i) * W, 80 + hash(i * 3) * 420, 40 + 70 * hash(i * 5), '#ffd890', 0.24); });
      var hx = W * 0.4, hy = 452; hand(c, hx - 120, hy + 10, 150, -0.08, '#c98e66', '#3a4a5e', { flip: 1 }); oval(c, hx + 8, hy + 8, 62, 16, 'rgba(60,24,8,0.4)');
      var sp = 1 + 0.02 * sin(T * 2); oval(c, hx + 8, hy - 22, 56 * sp, 38 * sp, '#6a3c1c', -0.2); oval(c, hx - 2, hy - 32, 40, 22, '#a8683a', -0.2); oval(c, hx - 14, hy - 40, 16, 7, '#e8b880', -0.2); glow(c, hx + 8, hy - 24, 260, '#ffd070', 0.32 + 0.06 * sin(T * 1.6)); motes(c, S, 36, '#fff0c0', 0.6, 100, 600, 6);
    } else if (n === 2) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#7aa0b8'], [0.55, '#f0d8a8'], [1, '#d8a860']]); }); glow(c, W * 0.2, 220, 420, '#fff0c0', 0.6);
      pl(c, S, 'far', 0.3, function (c) { ridge(c, W, 470, 80, 7, '#c8a880'); church(c, W * 0.83, 440, 24, '#b89470'); village(c, W * 0.7, 446, W * 0.3, 8, '#b89470', { h: 40 }); });
      pl(c, S, 'field', 0.9, function (c) { rect(c, -PAD, 590, W + 2 * PAD, 300, vgrad(c, 590, 720, [[0, '#a8683a'], [1, '#4a2814']])); for (var i = 0; i < 46; i++) rrect(c, W * 0.5 + i * 26, 548 + hash(i) * 8, 25, 44, 6, mix('#c8a070', '#7a5a3a', hash(i * 3))); });
      x = W * 0.33 + par(S, 0.9); var dg = sin(T * 3); person(c, x, 602, 250, { coat: '#3a4a5e', legs: '#5a4a3a', hat: 'straw', beard: '#6a4a34', lean: 0.24 + 0.05 * dg, aF: 0.9 + 0.2 * dg, aB: 0.7 + 0.2 * dg, bend: 0.2, rim: '#fff0c8', rimX: -1, hold: function (c, hx, hy, u, K) { line(c, hx - 1.4 * u, hy - 1.6 * u, hx + 1.1 * u, hy + 2.0 * u, K('#6a4424'), 0.2 * u); } }); oval(c, x + 118, 604, 36, 9, '#3a1e0e');
      [0, 1, 2].forEach(function (k) { person(c, W * (0.66 + k * 0.09) + par(S, 0.8), 556 + 0 * k, 176 - k * 8, { coat: ['#a8452f', '#5a6a3a', '#7a5a8a'][k], legs: '#4a3a30', dress: k === 2, hat: k ? 'cap' : 'bun', hatCol: '#5a4a3a', hair: '#4a3020', face: -1, lean: -0.05 + 0.05 * sin(T * 9 + k), aF: k === 1 ? 1.5 : 0.5, bend: 1.2, rim: '#fff0c8', rimX: -1 }); });
      pl(c, S, 'wall', 1, function (c) { for (var i = 0; i < 30; i++) rrect(c, W * 0.56 + i * 30, 540 + hash(i * 5) * 8, 29, 60, 6, mix('#b89060', '#6a4a2e', hash(i * 7))); });
    } else if (n === 3) {
      // the years pass: spring green, summer gold, autumn, winter; the tree grows with the shot
      var yr = t * 4, si = floor(clamp(yr, 0, 3.999)), f = ease(clamp((yr - si - 0.6) / 0.4, 0, 1)), A = [['#8ab0c0', '#f0e0b0', '#7a9a44'], ['#e0a860', '#ffe0a0', '#b8a040'], ['#a86a4a', '#f0b080', '#a86a34'], ['#4a5a78', '#b8c0c8', '#6a7a68'], ['#7a90a8', '#ffd8a0', '#6a8a40']], a = A[si], b = A[si + 1];
      full(c, W, [[0, mix(a[0], b[0], f)], [0.66, mix(a[1], b[1], f)], [1, mix(a[1], b[1], f)]]); var ar = PI * (1 + (yr % 1)); disc(c, W * 0.5 - cos(ar - PI) * W * 0.46, 480 + sin(ar) * 320, 26, '#fff8e0'); glow(c, W * 0.5 - cos(ar - PI) * W * 0.46, 480 + sin(ar) * 320, 240, '#fff0c0', 0.6);
      pl(c, S, 'far', 0.3, function (c) { ridge(c, W, 520, 60, 3, 'rgba(90,80,90,0.4)'); }); ridge(c, W, 612, 34, 1.5, mix(a[2], b[2], f)); rect(c, -PAD, 604, W + 2 * PAD, 300, vgrad(c, 604, 720, [[0, mix('#5a3a20', a[2], 0.35)], [1, '#1c120a']]));
      var gh = lerp(10, 400, Math.pow(t, 0.8)); oval(c, W * 0.62, 612, gh * 0.42, 9, 'rgba(20,10,4,0.3)'); treeJ(c, W * 0.62, 612, gh, mix('#5a7a34', a[2], 0.3), '#4a3020', 0, sin(T * 0.8) * gh * 0.012);
      if (!S.p.alone) person(c, W * 0.62 - 60 - gh * 0.2, 616, 132, { sil: '#2a1a12', rim: '#fff0c8', hat: 'straw', beard: '#2a1a12', lean: 0.02 + t * 0.12, aF: 1.0 + 0.3 * sin(T * 2.4), bend: 0.6, aB: 0.1 });
      if (si === 3) for (i = 0; i < 60; i++) { c.fillStyle = 'rgba(200,215,230,0.4)'; c.fillRect((hash(i) * W + T * 60) % W, (hash(i * 3) * H + T * 400) % H, 1.5, 16); }
      if (si === 2) for (i = 0; i < 22; i++) oval(c, (hash(i) * W + T * 90) % W, 300 + hash(i * 3) * 300 + sin(T * 2 + i) * 20, 6, 3, '#c87a34', T * 2 + i);
    } else if (n === 4) {
      pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#f0dca0'], [0.6, '#c8a860'], [1, '#5a4a24']]); for (var i = 0; i < 26; i++) glow(c, hash(i) * W, hash(i * 3) * 560, 50 + 80 * hash(i * 5), i % 2 ? '#fff4c8' : '#8aa040', 0.3, i % 2 === 1); });
      pl(c, S, 'chair', 0.6, function (c) { c.globalAlpha = 0.72; var x = W * 0.26, y = 610; rect(c, -PAD, y - 6, W + 2 * PAD, 300, '#6a5428'); line(c, x - 40, y - 250, x - 34, y, '#4a321c', 11); line(c, x - 38, y - 110, x + 74, y - 110, '#4a321c', 13); line(c, x + 70, y - 110, x + 78, y, '#4a321c', 10); line(c, x - 42, y - 230, x - 36, y - 230, '#4a321c', 10); for (var i = 0; i < 3; i++) line(c, x - 40, y - 240 + i * 34, x - 8, y - 238 + i * 34, '#4a321c', 9); oval(c, x + 18, y - 122, 62, 13, '#caa45a'); rrect(c, x - 14, y - 160, 64, 36, 14, '#caa45a'); c.globalAlpha = 1; });
      shaft(c, W * 0.1, -60, 60, W * 0.36, 640, 260, '#fff4c8', 0.42); shaft(c, W * 0.34, -60, 40, W * 0.62, 640, 200, '#fff4c8', 0.28);
      var sw = sin(T * 0.9) * 0.02; c.save(); c.translate(W * 0.66 + par(S, 1.4), -40); c.rotate(sw); curve(c, -60, -20, 0, 120, 10, 230, '#4a3020', 20); jackfruit(c, 14, 410, 178); c.restore();
      pl(c, S, 'leaf', 2, function (c) { for (var i = 0; i < 13; i++) { var x = W * 0.42 + i * W * 0.05, y = -20 + hash(i) * 110; oval(c, x, y, 78, 26, i % 2 ? '#2f4a1c' : '#456428', 0.5 + hash(i * 3)); } }); motes(c, S, 34, '#fffbe0', 0.7, 80, 600, 6);
    } else {
      pl(c, S, 'k', 0.4, function (c) { kitchen(c, W, 0.5, { win: W * 0.3, shelf: W * 0.62, sky: [[0, '#2a3a68'], [1, '#e08a5a']], view: function (c, x) { c.save(); c.beginPath(); c.rect(x - 84, 130, 168, 152); c.clip(); treeJ(c, x + 26, 300, 170, '#1c2a1c', '#1a1210', 2, 0); c.restore(); } }); pool(c, W, W * 0.52, 400, W * 0.66, '#ffb050', 0.06, '#100804'); });
      x = W * 0.52 + par(S, 0.7); lamp(c, x, 168, 38); shaft(c, x, 168, 46, x, 560, 620, '#ffb860', 0.2); person(c, W * 0.7, 620, 330, as(NONNA, { face: -1, aF: 1.15, bend: 0.4, rim: '#ffd9a0', rimX: -1, lean: 0.06 }));
      table(c, W, 540, '#8a5a30'); pot(c, W * 0.58, 562, 54); steam(c, S, W * 0.58, 500, 42, 7, 0.24); plate(c, W * 0.44, 560, 46, 1); plate(c, W * 0.25, 566, 48, 1); steam(c, S, W * 0.25, 552, 26, 5, 0.2); oval(c, W * 0.17, 562, 48, 10, '#caa45a'); rrect(c, W * 0.17 - 25, 534, 50, 28, 12, '#caa45a'); glow(c, W * 0.25, 556, 130, '#ffd080', 0.3 + 0.12 * part(t, 0.4, 0.8)); motes(c, S, 26, '#ffe0a8', 0.45, 90, 520);
    }
  };

  // ------------------------------------------------------------------ 4 · an evening in Gżira
  function cafeFront(c, x, y, s, lit) {                                         // the café: sage-green sign, glass door, number 6; y = pavement
    rect(c, x - 2.3 * s, y - 4.6 * s, 4.6 * s, 4.6 * s, '#1a1822'); rect(c, x - 2.4 * s, y - 4.7 * s, 4.8 * s, 0.16 * s, '#2c2a38');
    rect(c, x - 2.1 * s, y - 2.62 * s, 4.2 * s, 0.56 * s, lit ? '#7f9a80' : '#2a3430'); c.fillStyle = lit ? '#f6f0dc' : '#4a5450'; c.font = '600 ' + (0.38 * s).toFixed(1) + 'px sans-serif'; c.textAlign = 'center'; c.fillText('N A T I V O', x, y - 2.2 * s); c.textAlign = 'left';
    [[-2.0, 1.7], [0.95, 1.05]].forEach(function (q) { rect(c, x + q[0] * s, y - 1.95 * s, q[1] * s, 1.5 * s, lit ? '#ffbe62' : '#0c0c14'); }); rect(c, x - 0.15 * s, y - 1.95 * s, 0.95 * s, 1.95 * s, lit ? '#ffcf80' : '#0c0c14'); rect(c, x + 0.3 * s, y - 1.95 * s, 0.05 * s, 1.95 * s, '#1a1822');
    [-1.6, 0.6].forEach(function (q) { rect(c, x + q * s, y - 4.1 * s, 1.05 * s, 1.0 * s, '#26342e'); for (var i = 0; i < 4; i++) rect(c, x + (q + 0.06 + i * 0.25) * s, y - 4.02 * s, 0.19 * s, 0.5 * s, '#0c0e14'); });
  }
  function cafeRoom(c, W, b) {                                                  // inside: counter, shelves, ivy, piano, arch
    var i, wall = mix('#0c0a10', '#a87a4a', b); full(c, W, [[0, mix(wall, '#000000', 0.5)], [0.7, wall], [1, mix(wall, '#000000', 0.5)]]);
    c.fillStyle = mix('#08070c', '#6a4a30', b); c.beginPath(); c.moveTo(W * 0.06, 560); c.lineTo(W * 0.06, 260); c.arc(W * 0.06 + 95, 260, 95, PI, TAU); c.lineTo(W * 0.06 + 190, 560); c.fill();
    for (i = 0; i < 2; i++) { rect(c, W * 0.58, 226 + i * 92, W * 0.38, 9, mix('#08070c', '#5a3820', b)); for (var k = 0; k < 13; k++) { var h = 26 + hash(k * 3 + i) * 34; rrect(c, W * 0.59 + k * W * 0.028, 226 + i * 92 - h, 15, h, 5, mix('#0a090e', ['#7f9a80', '#c8a060', '#a8452f', '#d8c8a0'][(k + i) % 4], b * 0.85)); } }
    rect(c, W * 0.54, 452, W * 0.6, 140, mix('#08070a', '#7a4c28', b)); rect(c, W * 0.53, 444, W * 0.62, 13, mix('#0c0a0e', '#b8804a', b)); for (i = 0; i < 12; i++) rect(c, W * 0.56 + i * 48, 466, 4, 120, mix('#050408', '#5a3418', b));
    rrect(c, W * 0.76, 372, 130, 74, 10, mix('#0c0b10', '#b8b4ac', b)); rect(c, W * 0.76 + 14, 420, 102, 8, mix('#050408', '#3a3634', b));                       // the coffee machine
    rect(c, W * 0.3, 402, 178, 170, mix('#050407', '#2a1a14', b)); rect(c, W * 0.3 - 8, 470, 194, 16, mix('#0a090c', '#e8e0cc', b)); for (i = 0; i < 15; i++) if (i % 7 !== 2 && i % 7 !== 6) rect(c, W * 0.3 + i * 12.4, 470, 6, 9, '#050407');   // piano
    for (i = 0; i < 15; i++) { var x = hash(i * 3) * W, l = 50 + hash(i) * 130, q; for (q = 0; q < l; q += 13) oval(c, x + sin(q * 0.2 + i) * 6, 84 + q, 9, 5, mix('#07090a', i % 2 ? '#4a7a48' : '#6a9a58', b * 0.8), sin(q + i)); }
    rect(c, -PAD, 590, W + 2 * PAD, 320, vgrad(c, 590, 720, [[0, mix('#060508', '#5a3a24', b)], [1, '#050306']]));
  }
  function cup(c, x, y, s) { oval(c, x, y + 0.1 * s, 1.5 * s, 0.32 * s, '#d8ccb8'); poly(c, [x - 0.8 * s, y - 1.1 * s, x + 0.8 * s, y - 1.1 * s, x + 0.55 * s, y, x - 0.55 * s, y], '#f4ecdc'); oval(c, x, y - 1.1 * s, 0.8 * s, 0.2 * s, '#a8683a'); oval(c, x, y - 1.1 * s, 0.4 * s, 0.1 * s, '#e8c898'); ring(c, x + 0.86 * s, y - 0.66 * s, 0.26 * s, '#e4dac6', 0.13 * s); }
  var CORS = { coat: '#5a4238', legs: '#332a28', hat: 'kerchief', hatCol: '#b4542a', skin: '#b98560', hair: '#2a211d', long2: 1 }, PESC = { coat: '#e9e2cf', legs: '#29506b', hat: 'straw', skin: '#c88f62', beard: '#d8d2c4', hair: '#d8d2c4' };
  P.side_sera = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    if (n === 0 || n === 5) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#060812'], [0.6, '#141c34'], [0.85, '#2e3656'], [1, '#0a0c16']]); }); starry(c, S, 70, 0.6, 300); mist(c, S, 220, 80, '#2c3a5c', 0.34, 22, 5);
      pl(c, S, 'far', 0.3, function (c) { village(c, -PAD, 470, W + 2 * PAD, 41, '#161c30', { h: 190, hump: 0 }); church(c, W * 0.22, 380, 46, '#1a2138'); });
      pl(c, S, 'row', 0.8, function (c) { village(c, -PAD, 520, W + 2 * PAD, 57, '#0c0f1c', { h: 230, dark: '#161c30', edge: '#1e2640' }); cafeFront(c, W * 0.66, 540, 40, true); rect(c, -PAD, 538, W + 2 * PAD, 14, '#1c2034'); });
      seaBand(c, S, 552, '#121a30', '#04050a', '#ffc070', W * 0.66 + par(S, 0.8)); x = W * 0.66 + par(S, 0.8); glow(c, x, 500, 260, '#ff9a3a', 0.5);
      if (n === 5) for (i = 0; i < 44; i++) { var on = part(t, 0.1 + abs(hash(i) - 0.52) * 1.0, 0.18 + abs(hash(i) - 0.52) * 1.0), wx = hash(i) * W, wy = 350 + hash(i * 3) * 160; if (on > 0 && abs(wx - W * 0.66) > 108) { rect(c, wx - 3, wy - 5, 7, 10, rgba('#ffcf80', on)); glow(c, wx, wy, 44, '#ff9a3a', on * (0.6 + 0.14 * sin(T * 6 + i))); glow(c, wx, 610, 40, '#ff9a3a', on * 0.16); } }
      person(c, lerp(W * 0.3, W * 0.36, n ? 0.5 : t), 543, 40, { sil: '#05060c', rim: '#ffb060', walk: n ? null : T * 4, lean: n ? 0 : 0.16, scarf: '#05060c', wind: 0.9, time: T, aF: 0.3 }); 
      pl(c, S, 'boat', 1.6, function (c) { poly(c, [W * 0.06, 600, W * 0.3, 606, W * 0.27, 640, W * 0.1, 640], '#05060b'); line(c, W * 0.17, 604, W * 0.17, 420, '#05060b', 6); });
      if (!n) for (i = 0; i < 14; i++) { var p = (T * 0.5 + hash(i)) % 1; c.fillStyle = 'rgba(200,190,170,0.4)'; c.save(); c.translate(p * W * 1.1, 360 + hash(i * 5) * 200 + sin(p * 14 + i) * 26); c.rotate(T * 5 + i); c.fillRect(-4, -2, 8, 5); c.restore(); }
    } else if (n === 1) {
      pl(c, S, 'room', 0.4, function (c) { cafeRoom(c, W, 0.62); pool(c, W, W * 0.44, 380, W * 0.62, '#ffb050', 0.08, '#0a0604'); }); x = W * 0.44 + par(S, 0.8); lamp(c, x, 190, 46); shaft(c, x, 190, 56, x, 560, 560, '#ffb860', 0.24);
      person(c, x - 172, 660, 380, as(CORS, { sit: 1, aF: 1.1, bend: 0.7 + 0.3 * max(0, sin(T * 1.1)), rim: '#ffd9a0' })); person(c, x + 172, 660, 380, as(PESC, { sit: 1, face: -1, aF: 1.2 + 0.2 * sin(T * 1.7), bend: 1.1, rim: '#ffd9a0', rimX: -1 }));
      table(c, W, 560, '#7a4c28'); cup(c, x - 60, 582, 22); cup(c, x + 62, 582, 22); steam(c, S, x - 60, 552, 18, 4, 0.3); steam(c, S, x + 62, 552, 18, 4, 0.3); motes(c, S, 26, '#ffd9a0', 0.4, 100, 540);
    } else if (n === 2) {
      var off = t > 0.42 ? 0 : (t > 0.24 ? (sin(T * 60) > 0 ? 1 : 0.25) : 1); pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#0c0806'], [0.6, '#20140c'], [1, '#0a0605']]); for (var i = 0; i < 8; i++) oval(c, hash(i) * W, 80 + hash(i * 3) * 80, 60, 18, '#142014', hash(i * 5) * 2); });
      x = W * 0.62; if (off) { glow(c, x, 330, 560, '#ff9a3a', 0.5 * off); glow(c, x, 330, 160, '#ffe0a0', 0.8 * off); }
      line(c, x, -PAD, x, 200, '#050404', 6); for (i = 0; i < 13; i++) { var a = i / 12 * PI; curve(c, x, 190, x - cos(a) * 250, 250, x - cos(a) * 190, 440, off ? '#5a3a1c' : '#1a1410', 9); } for (i = 0; i < 5; i++) { c.strokeStyle = off ? '#7a5228' : '#221a14'; c.lineWidth = 7; c.beginPath(); c.ellipse(x, 250 + i * 46, [130, 180, 208, 212, 190][i], 20, 0, 0, TAU); c.stroke(); }
      disc(c, x, 330, 34, off > 0.5 ? '#fff4d0' : '#3a2e24'); if (!off) glow(c, x, 330, 60, '#ff5a20', max(0, 0.6 - (t - 0.42) * 2)); if (!off) dark(c, W, 0.45);
    } else if (n === 3) {
      full(c, W, [[0, '#040408'], [1, '#07060a']]); var m = t < 0.42 ? 0 : 1 + 0.12 * sin(T * 15), mx = W * 0.5, my = 380; if (m) { glow(c, mx, my, 640, '#ff8a2a', 0.34 * m); glow(c, mx, my, 240, '#ffb050', 0.5 * m); }
      c.save(); c.globalAlpha = m ? 1 : 0.16; bust(c, W * 0.25, 330, 128, { id: 'corsaro', face: 1, lx: 1, skin: '#b98560', hat: 'kerchief', hatCol: '#b4542a', hair: '#2a211d', coat: '#5a4238', rim: '#ffb050', lookX: 1.4, mood: feel(t, [0, S.p.late ? 'happy' : 'sad', 0.8]) }); bust(c, W * 0.76, 336, 128, { face: -1, lx: -1, id: 'pescatore', skin: '#c88f62', hat: 'cap', hatCol: '#d8b262', beard: '#d8d2c4', hair: '#d8d2c4', coat: '#e9e2cf', rim: '#ffb050', lookX: 1.4, tilt: 0.05, mood: feel(t, [0, S.p.late ? 'happy' : 'worried', 0.75]), age: 1 }); c.restore();
      if (m) { var gg = part(t, 0.4, 0.5); hand(c, mx - 60, 560, 46, -1.15, '#b98058', '#5a4238', { curl: 1 }); line(c, mx - 18, 482, mx, my + 14, '#d8b078', 6); oval(c, mx + sin(T * 12) * 1.5, my - 8, 9 * gg, (26 + 3 * sin(T * 21)) * gg, '#fff0b8'); oval(c, mx, my + 4, 6, 10, '#5a8ad8'); } else { for (i = 0; i < 4; i++) if (sin(T * 0.9 + i) > -0.6) { disc(c, W * [0.24, 0.27, 0.72, 0.76][i], 322, 5, 'rgba(220,220,235,0.75)'); } }
    } else {
      pl(c, S, 'room', 0.4, function (c) { cafeRoom(c, W, 0.3); dark(c, W, 0.35, '#0a0408'); });
      var grow = part(t, 0, 0.6), cx = [0.1, 0.2, 0.36, 0.49, 0.62, 0.74, 0.86]; for (i = 0; i < cx.length; i++) { var o = clamp(grow * 1.6 - i * 0.12, 0, 1); glow(c, W * cx[i], 470, 230, '#ff8a2a', 0.34 * o); }
      for (i = 0; i < 15; i++) { x = W * (0.05 + i * 0.066) + par(S, 0.8); var sw = sin(T * 1.7 + i * 0.12) * 0.06; person(c, x, 636 + (i % 3) * 16, 250 + hash(i) * 40, { sil: ['#1c0e0a', '#22120c', '#180c0a'][i % 3], rim: i % 3 ? '#c86a2a' : '#e08a3a', rimX: i % 2 ? 1 : -1, hat: ['cap', 'bun', 'kerchief', 'captain'][i % 4], dress: i % 4 === 1, face: i % 2 ? -1 : 1, lean: sw, aF: i % 5 === 0 ? 2.5 : 0.4, bend: 0.6, beard: i % 4 === 2 ? '#1c0e0a' : null }); }
      for (i = 0; i < cx.length; i++) candle(c, W * cx[i] + par(S, 1.2), 604 + (i % 2) * 16, 26, T + i, clamp(grow * 1.6 - i * 0.12, 0, 1)); motes(c, S, 40, '#ffc070', 0.6, 100, 560, 5);
    }
  };

  // ------------------------------------------------------------------ 5 · the last ticket
  function loco(c, x, y, s, col, o) {                                          // small steam engine, front to the right; y = rail, s = wheel radius
    o = o || {}; var i, m = o.car || 0, T = o.time || 0; for (i = 0; i < m; i++) { var cx = x - (5.6 + i * 6.3) * s; rect(c, cx - 2.9 * s, y - 4.2 * s, 5.8 * s, 3.2 * s, o.carCol || col); rrect(c, cx - 3.1 * s, y - 4.5 * s, 6.2 * s, 0.45 * s, 0.2 * s, col); for (var k = 0; k < 5; k++) rect(c, cx - 2.55 * s + k * 1.08 * s, y - 3.75 * s, 0.75 * s, 1.0 * s, o.win || '#ffd890'); wheelS(c, cx - 1.8 * s, y - 0.6 * s, 0.6 * s, T * 5, col, col); wheelS(c, cx + 1.8 * s, y - 0.6 * s, 0.6 * s, T * 5, col, col); }
    rect(c, x - 2.4 * s, y - 4.4 * s, 1.9 * s, 3.3 * s, col); rrect(c, x - 2.7 * s, y - 4.8 * s, 2.5 * s, 0.5 * s, 0.2 * s, col); rect(c, x - 2.0 * s, y - 3.9 * s, 1.0 * s, 1.0 * s, o.win || '#ffd890'); rrect(c, x - 0.8 * s, y - 3.1 * s, 3.4 * s, 1.7 * s, 0.4 * s, o.body || col); rect(c, x + 1.5 * s, y - 4.5 * s, 0.6 * s, 1.5 * s, col); rect(c, x + 1.35 * s, y - 4.7 * s, 0.9 * s, 0.3 * s, col); disc(c, x + 0.4 * s, y - 3.15 * s, 0.42 * s, o.brass || col);
    rect(c, x - 2.5 * s, y - 1.5 * s, 5.4 * s, 0.4 * s, col); wheelS(c, x - 1.2 * s, y - s, s, T * 3, col, o.brass || col); wheelS(c, x + 1.0 * s, y - s, s, T * 3, col, o.brass || col); poly(c, [x + 2.6 * s, y - 1.3 * s, x + 3.5 * s, y - 0.1 * s, x + 2.4 * s, y - 0.1 * s], col); disc(c, x + 2.75 * s, y - 2.5 * s, 0.26 * s, '#fff2c0');
    for (i = 0; i < 7; i++) { var q = (T * 0.35 + i / 7) % 1; glow(c, x + 1.8 * s - q * 9 * s, y - 5 * s - q * 3.4 * s, (0.8 + q * 2.6) * s, o.smoke || '#f0e4d0', 0.6 * (1 - q), false); }
  }
  P.side_biglietto = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    if (n === 0) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#8a7458'], [0.5, '#e0bc88'], [0.72, '#f8e0b0'], [1, '#a87a4a']]); }); glow(c, W * 0.18, 330, 460, '#fff0c8', 0.7);
      pl(c, S, 'mdina', 0.25, function (c) { ridge(c, W, 500, 40, 2, '#c8a47a'); poly(c, [W * 0.4, 560, W * 0.52, 372, W * 1.2, 350, W * 1.2, 560], '#a8845e'); poly(c, [W * 0.515, 376, W * 0.53, 268, W * 1.2, 250, W * 1.2, 380], '#96744f'); for (var i = 0; i < 8; i++) rect(c, W * 0.56 + i * 92, 262 - i * 2, 46, 120, '#8a6a48'); village(c, W * 0.55, 268, W * 0.6, 13, '#96744f', { h: 60 }); church(c, W * 0.8, 256, 48, '#8a6a48'); });
      mist(c, S, 480, 60, '#fff0d0', 0.4, 5, 6); pl(c, S, 'fields', 0.7, function (c) { ridge(c, W, 566, 30, 8, '#7a5836'); for (var i = 0; i < 60; i++) rrect(c, -100 + i * 26, 556 + hash(i) * 5, 24, 18, 5, mix('#a8845a', '#5a4028', hash(i * 3))); rect(c, -PAD, 572, W + 2 * PAD, 4, '#3a281a'); });
      loco(c, lerp(W * 0.26, W * 0.42, t) + par(S, 0.7), 573, 7, '#2e1f16', { car: 3, time: T, carCol: '#6a3a24', win: '#ffe8b0' }); pl(c, S, 'near', 1.8, function (c) { ridge(c, W, 660, 40, 4, '#2a1a10'); for (var i = 0; i < 4; i++) { var x = W * 0.01 + i * 34; oval(c, x, 610 - hash(i) * 40, 26, 44, '#2a1a10', (hash(i * 3) - 0.5) * 1.2); } });
    } else if (n === 1) {
      pl(c, S, 'sky', 0.1, function (c) { full(c, W, [[0, '#a88a64'], [0.6, '#f0d4a0'], [1, '#b8865a']]); ridge(c, W, 430, 60, 5, '#c8a47a'); }); var lx = W * 0.72 + Math.pow(t, 1.4) * W * 0.4; loco(c, lx + 560, 560, 40, '#2e1f16', { car: 3, time: T * 1.4, carCol: '#7a3e26', win: '#ffe8b0', brass: '#c89a4a' });
      pl(c, S, 'plat', 0.9, function (c) { rect(c, -PAD, 560, W + 2 * PAD, 340, vgrad(c, 560, 680, [[0, '#8a6844'], [1, '#2a1a10']])); rect(c, -PAD, 556, W + 2 * PAD, 8, '#d8b080'); rect(c, -PAD, 150, W * 0.36 + PAD, 26, '#4a2e1c'); for (var i = 0; i < 26; i++) poly(c, [-PAD + i * 26, 176, -PAD + i * 26 + 26, 176, -PAD + i * 26 + 13, 196], '#4a2e1c'); [0.08, 0.3].forEach(function (q) { rect(c, W * q, 176, 14, 384, '#4a2e1c'); line(c, W * q + 7, 250, W * q + 60, 180, '#4a2e1c', 7); }); rrect(c, W * 0.12, 226, W * 0.15, 50, 6, '#f0e0bc'); c.fillStyle = '#4a2e1c'; c.font = '600 26px sans-serif'; c.textAlign = 'center'; c.fillText('VALLETTA', W * 0.195, 260); c.textAlign = 'left'; });
      x = lerp(W * 0.3, W * 0.52, t); person(c, x, 562, 170, { dress: 1, coat: '#c83a2c', skin: '#e0b48a', hair: '#3a2418', long2: 1, lean: 0.2, walk: T * 10, aF: 1.7 + 0.1 * sin(T * 10), bend: 0.1, aB: -0.6, rim: '#fff0c8', rimX: -1, hold: function (c, hx, hy, u) { rrect(c, hx, hy - 0.35 * u, 0.9 * u, 0.5 * u, 2, '#f8ecc8'); } }); line(c, x - 14, 560, x - 14 + sin(T * 10) * 26, 562, '#3a2418', 8); line(c, x + 6, 560, x + 6 - sin(T * 10) * 26, 562, '#3a2418', 8);
      for (i = 0; i < 8; i++) glow(c, W * 0.5 + i * 90 - t * 120, 500 - hash(i) * 120, 90 + 40 * hash(i * 3), '#fff0d8', 0.36, false);
    } else if (n === 2) {
      pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#8a6a48'], [0.6, '#d8b080'], [1, '#6a4a30']]); for (var i = 0; i < 9; i++) glow(c, hash(i) * W, 100 + hash(i * 3) * 420, 80 + 60 * hash(i * 7), '#ffe8b8', 0.3); }); var tr = sin(T * 5) * 0.012;
      c.save(); c.translate(W * 0.52, 360); c.rotate(-0.12 + tr); rrect(c, -200, -92, 420, 190, 14, '#b89a68'); rrect(c, -204, -98, 420, 190, 14, '#f4e4b8'); c.strokeStyle = '#a8502c'; c.lineWidth = 5; c.strokeRect(-184, -80, 380, 154); c.fillStyle = '#5a2a18'; c.textAlign = 'center'; c.font = '700 44px sans-serif'; c.fillText('VALLETTA', 6, -26); c.font = '600 25px sans-serif'; c.fillText('– 1931 –', 6, 14); c.font = '700 38px sans-serif'; c.fillText('MDINA', 6, 56); c.textAlign = 'left'; for (i = 0; i < 7; i++) disc(c, -204, -80 + i * 26, 8, '#a87e54'); c.restore();
      hand(c, W * 0.52 - 330, 470, 92, -0.3 + tr, S.p.me ? '#c98a5e' : '#e0b48a', S.p.me ? '#5a5a38' : '#c83a2c', { curl: 1 });
    } else if (n === 3) {
      pl(c, S, 'wall', 0.7, function (c) { full(c, W, [[0, '#4a3828'], [0.7, '#b8906a'], [1, '#4a3222']]); for (var j = 0; j < 10; j++) for (var i = -2; i < W / 120 + 2; i++) rrect(c, i * 122 + (j % 2) * 61, 40 + j * 62, 118, 58, 5, mix('#d8b080', '#8a6644', hash(i * 5 + j * 3))); var g = hgrad(c, 0, W, [[0, 'rgba(30,14,6,0.75)'], [0.5, 'rgba(30,14,6,0)'], [1, 'rgba(255,220,150,0.25)']]); rect(c, -PAD, -PAD, W + 2 * PAD, H + 2 * PAD, g); c.strokeStyle = '#2a180e'; c.lineWidth = 9; c.beginPath(); c.moveTo(W * 0.64, 150); c.lineTo(W * 0.625, 230); c.lineTo(W * 0.65, 290); c.lineTo(W * 0.632, 350); c.lineTo(W * 0.655, 430); c.stroke(); rect(c, -PAD, 590, W + 2 * PAD, 300, '#3a2618'); });
      x = W * 0.545 + par(S, 0.7); var inn = part(t, 0.15, 0.6); person(c, x, 600, 330, { dress: 1, coat: '#c83a2c', skin: '#e0b48a', hair: '#3a2418', long2: 1, aF: lerp(1.9, 2.3, inn), bend: 0.1, aB: 0.2, rim: '#ffe0a8', lean: 0.03 }); line(c, x - 16, 598, x - 18, 612, '#3a2418', 11); line(c, x + 16, 598, x + 16, 612, '#3a2418', 11); if (S.p.two) person(c, W * 0.8 + par(S, 0.7), 604, 350, { coat: '#4a5a6a', legs: '#2c221e', skin: '#d8a67c', hat: 'cap', hatCol: '#3a3a44', hair: '#2a1c14', face: -1, aF: 0.9, bend: 0.4, rim: '#ffe0a8', rimX: -1 });
      c.save(); c.translate(W * 0.641 + par(S, 0.7) - (1 - inn) * 36, 296); c.rotate(-0.5); rrect(c, -16, -10, 36 - 14 * inn, 20, 2, '#fff2c8'); c.restore(); glow(c, W * 0.641 + par(S, 0.7), 296, 150, '#ffe0a0', 0.4 * part(t, 0.6, 0.9)); poly(c, [-PAD, 590, W * 0.1, 590, -PAD, 120], 'rgba(20,10,4,0.5)');
    } else {
      var far = n === 5, k = far ? 0 : part(t, 0.05, 1), tx = W * 0.62, ty = 372; full(c, W, [[0, '#04060c'], [1, '#080a12']]);
      pl(c, S, 'tun', 0.5, function (c) { for (var i = 0; i < 9; i++) { var r = 900 * Math.pow(0.72, i), x = W * 0.62 - (i < 1 ? 60 : 0), y = 372; c.fillStyle = mix('#05070d', '#24384a', i / 9); c.beginPath(); c.moveTo(x - r, y + r * 0.5); c.lineTo(x - r, y); c.arc(x, y, r, PI, TAU); c.lineTo(x + r, y + r * 0.5); c.closePath(); c.fill(); c.strokeStyle = mix('#0a0e16', '#4a6a80', i / 9); c.lineWidth = max(1.2, r * 0.02); c.beginPath(); c.arc(x, y, r * 0.985, PI, TAU); c.stroke(); } poly(c, [W * 0.62 - 90, 415, W * 0.62 + 90, 415, W + 500, H + PAD, -500, H + PAD], '#0a0d14'); });
      var ox = tx + par(S, 0.5); [[-26, -330], [26, 250]].forEach(function (q) { line(c, ox + q[0], 412, ox + q[1] * 1.5, 760, '#6a8a9c', 3.4); }); for (i = 0; i < 12; i++) { var u = Math.pow(i / 12, 2.2); line(c, ox - 32 - u * 540, 416 + u * 340, ox + 32 + u * 440, 416 + u * 340, 'rgba(70,90,104,0.6)', 2 + u * 12); }
      var ls = far ? 0.12 : lerp(0.35, 1.25, k * k); glow(c, ox, ty, 560 * ls, '#8ad8e8', 0.42 + 0.35 * k); shaft(c, ox, ty, 30, ox - W * 0.3, 700, 520, '#a8e8f0', 0.2 + 0.2 * k); c.globalAlpha = 0.85; disc(c, ox, ty + 8, 46 * ls, '#122634'); ring(c, ox, ty + 8, 45 * ls, '#9ae0ee', 2.5); rect(c, ox - 12 * ls, ty - 66 * ls, 24 * ls, 28 * ls, '#122634'); disc(c, ox, ty + 4, 16 * ls, '#f4ffff'); c.globalAlpha = 1; glow(c, ox, ty + 4, 130 * ls, '#ffffff', 0.9);
      glow(c, W * 0.25 + par(S, 1), 575, 110, '#5aa8b8', 0.35); bike(c, W * 0.24 + par(S, 1), 600, 12, 0, { rim: '#c8f4ff', time: T, face: 1 }); var px = lerp(W * 0.36, W * 0.52, t), py = 470 + sin(T * 1.6) * 24 - t * 40; if (!far) { c.save(); c.translate(px, py); c.rotate(sin(T * 1.2) * 0.6); c.scale(1, 0.55 + 0.45 * abs(sin(T * 1.9))); rrect(c, -15, -8, 30, 16, 2, '#fff2c8'); c.restore(); glow(c, px, py, 60, '#ffe0a0', 0.5); } mist(c, S, 600, 50, '#6a9ab0', 0.24, 12, 3); motes(c, S, 40, '#c8f0f8', 0.5, 200, 600, -30);
    }
  };

  // ------------------------------------------------------------------ 6 · the little elephant
  function elephant(c, x, y, h, col, o) {                                       // y = feet, h = height; walks with o.ph, looks to the right (o.face)
    o = o || {}; var u = h / 10, F = o.face || 1, ph = o.ph || 0, i, d, dk = o.flat ? col : shade(col, 0.5), LX = (o.lx || -1) * F; c.save(); c.translate(x, y); c.scale(F, 1); c.lineCap = 'round';
    function leg(px, a, f) { line(c, px * u, -4.4 * u, (px + a * 0.8) * u, -0.55 * u, f, 1.65 * u); rect(c, (px + a * 0.8 - 0.86) * u, -0.9 * u, 1.75 * u, 0.9 * u, f); }
    leg(-2.3, sin(ph + 2), dk); leg(2.5, sin(ph + 5), dk); curve(c, -4.1 * u, -6.6 * u, -5.0 * u, -5.4 * u, -4.7 * u + sin(ph) * 0.3 * u, -3.8 * u, dk, 0.24 * u);
    if (o.flat) oval(c, 0, -6.1 * u, 4.4 * u, 2.9 * u, col, -0.05); leg(-3.0, sin(ph), col); leg(1.8, sin(ph + 3.2), col); if (o.flat) oval(c, 4.5 * u, -7.3 * u, 2.1 * u, 2.2 * u, col); else { [[-3.0, 0], [1.8, 3.2]].forEach(function (q) { var a = sin(ph + q[1]) * 0.8; line(c, (q[0] - 0.45 * LX) * u, -3.6 * u, (q[0] + a - 0.45 * LX) * u, -0.5 * u, shade(col, 0.42), 0.6 * u); for (i = 0; i < 3; i++) oval(c, (q[0] + a - 0.5 + i * 0.5) * u, -0.22 * u, 0.2 * u, 0.16 * u, lite(col, 0.45)); }); blob(c, 0, -6.1 * u, 4.4 * u, 2.9 * u, col, 3, -0.05, LX); for (i = 0; i < 9; i++) leaf(c, (-3.4 + i * 0.62) * u, (-7.2 + 0.8 * hash(i)) * u, (-3.7 + i * 0.66) * u, (-5.2 + 0.8 * hash(i)) * u, 0.05 * u, 0.12, rgba(shade(col, 0.7), 0.5)); blob(c, 4.5 * u, -7.3 * u, 2.1 * u, 2.2 * u, col, 5, 0, LX); }
    c.strokeStyle = col; var up = o.up || 0; for (i = 0; i < 9; i++) { d = i / 8; var ax = (6.0 + d * 1.3 + up * d * 1.6) * u, ay = (-6.7 + d * 5.3 - up * d * d * 8.2) * u + sin(ph * 0.5 + d * 2) * 0.12 * u; if (i) line(c, lx, ly, ax, ay, col, (1.95 - d * 1.15) * u); var lx = ax, ly = ay; }
    if (!o.flat) { curve(c, 5.6 * u, -5.6 * u, 7.2 * u, -4.4 * u, 8.2 * u, -5.4 * u, '#f0e4c8', 0.42 * u); } else curve(c, 5.6 * u, -5.6 * u, 7.2 * u, -4.4 * u, 8.2 * u, -5.4 * u, col, 0.42 * u);
    if (o.flat) oval(c, 3.5 * u, -6.9 * u, 1.35 * u, 1.95 * u, dk, 0.2 + sin(ph * 0.7) * 0.07); else { blob(c, 3.5 * u, -6.9 * u, 1.35 * u, 1.95 * u, mix(dk, '#c86a5a', 0.16), 7, 0.2 + sin(ph * 0.7) * 0.07, LX); for (i = 1; i < 9; i += 2) { d = i / 8; ax = (6.0 + d * 1.3 + up * d * 1.6) * u; ay = (-6.7 + d * 5.3 - up * d * d * 8.2) * u + sin(ph * 0.5 + d * 2) * 0.12 * u; line(c, ax - (0.62 - d * 0.36) * u, ay, ax + (0.5 - d * 0.3) * u, ay + 0.12 * u, rgba(shade(col, 0.6), 0.6), 0.09 * u); } } if (o.flat) { ring(c, 3.5 * u, -6.9 * u, 1.5 * u, o.edge || 'rgba(0,0,0,0.25)', 0.14 * u, 0.6, 3.6); } if (!o.flat) { disc(c, 5.3 * u, -7.8 * u, 0.24 * u, '#1a120e'); disc(c, 5.38 * u, -7.88 * u, 0.08 * u, '#ffffff'); } c.restore();
  }
  function caveBack(c, W, a, b, mouth) { full(c, W, [[0, mix(a, '#000000', 0.5)], [0.5, a], [1, mix(b, '#000000', 0.4)]]); var i; for (i = 0; i < 40; i++) oval(c, hash(i) * W, 120 + hash(i * 3) * 440, 60 + hash(i * 5) * 130, 12 + hash(i * 7) * 30, rgba(i % 2 ? b : '#000000', 0.13), (hash(i * 9) - 0.5) * 0.5); }
  function teeth(c, W, col, up) { var i; for (i = 0; i < 24; i++) { var x = -60 + i * W / 21 + hash(i) * 30, l = 40 + hash(i * 3) * 130, w = 18 + hash(i * 7) * 26; poly(c, [x - w, -PAD, x + w, -PAD, x + w * 0.7, 92, x, 92 + l * 0.9, x - w * 0.7, 92], col); if (up && hash(i * 5) > 0.5) poly(c, [x - w, H + PAD, x + w, H + PAD, x + 4, 640 - l * 0.7], col); } }
  P.side_elefantino = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    if (n === 0) {
      pl(c, S, 'rock', 0.3, function (c) { caveBack(c, W, '#33231a', '#6a4a30'); }); var hx = W * 0.17 + par(S, 1), sw = 0.03 * sin(T * 0.7); glow(c, W * 0.64, 330, 520, '#e8a050', 0.5); poly(c, [hx + 40, 548, W * 0.4, 84, W * 0.98, 84, W * 0.95, 604], 'rgba(255,196,110,0.12)');
      c.save(); c.globalAlpha = 0.72 * part(t, 0.1, 0.5); plane(c, S, 'shadow', sin(T * 0.8) * 5, function (c) { elephant(c, W * 0.63, 606, 440, '#1c100a', { flat: 1, edge: '#4a3020', ph: 0.6, face: -1 }); }); c.restore();
      pl(c, S, 'floor', 0.9, function (c) { rect(c, -PAD, 592, W + 2 * PAD, 300, vgrad(c, 592, 700, [[0, '#4a3020'], [1, '#080504']])); }); bike(c, hx, 600, 9.5, 0, { empty: 1, sil: '#0a0605', rim: '#ffc070' }); person(c, hx - 38, 602, 46, { sil: '#0a0605', rim: '#ffc070', hat: 'helmet', scarf: '#c8372d' }); glow(c, hx + 22, 580, 46, '#fff0c0', 0.9); pl(c, S, 'near', 2, function (c) { teeth(c, W, '#050302', 0); }); motes(c, S, 40, '#ffd090', 0.5, 100, 580, 4);
    } else if (n === 1) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#8a5a4a'], [0.5, '#f0a860'], [0.75, '#ffe0a0'], [1, '#a86a3a']]); disc(c, W * 0.3, 430, 62, '#fff4d0'); }); glow(c, W * 0.3, 430, 480, '#ffd080', 0.7); pl(c, S, 'hills', 0.3, function (c) { ridge(c, W, 520, 70, 3, '#c8804a'); }); mist(c, S, 500, 60, '#ffe0a8', 0.45, 6, 4);
      elephant(c, W * 0.28 + t * 20, 566, 150, '#a8623c', { flat: 1, ph: T * 0.9 }); elephant(c, W * 0.44 + t * 24, 572, 200, '#8a4c30', { flat: 1, ph: T * 0.8 + 1 }); pl(c, S, 'gnd', 0.8, function (c) { ridge(c, W, 612, 30, 7, '#4a2818'); for (var i = 0; i < 7; i++) { var x = W * (0.04 + i * 0.075), h = 24 + hash(i) * 22; line(c, x, 596, x, 596 - h, '#3a1e12', 3); oval(c, x, 594 - h, 18, 9, '#3a1e12'); } });
      elephant(c, W * 0.82 + t * 30, 700, 700, '#2c1710', { flat: 1, ph: T * 0.7, edge: '#5a3220' }); for (i = 0; i < 6; i++) gull(c, W * 0.2 + i * 44 + T * 12, 210 + hash(i) * 70, 8, T + i, '#5a3424'); motes(c, S, 40, '#ffe8b0', 0.6, 300, 620, 20);
    } else if (n === 2) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#6a8a90'], [0.6, '#e8c890'], [1, '#a87a4a']]); }); glow(c, W * 0.84, 260, 380, '#fff0c0', 0.6); pl(c, S, 'sea', 0.2, function (c) { rect(c, -PAD, 440, W + 2 * PAD, 200, '#7a9a94'); rect(c, -PAD, 440, W + 2 * PAD, 3, '#e8f0d8'); }); pl(c, S, 'gnd', 0.7, function (c) { ridge(c, W, 604, 24, 5, '#8a5e38'); for (var i = 0; i < 26; i++) curve(c, hash(i) * W, 606, hash(i) * W + 6, 590, hash(i) * W + 10, 578 + hash(i * 3) * 10, '#5a6a30', 3); });
      var hs = [380, 270, 190, 130, 88], xs = [0.15, 0.4, 0.59, 0.735, 0.845]; for (i = 0; i < 5; i++) { var ap = part(t, i * 0.15, i * 0.15 + 0.16); if (ap > 0) { c.globalAlpha = ap; oval(c, W * xs[i], 600, hs[i] * 0.42, hs[i] * 0.03, 'rgba(40,20,8,0.35)'); elephant(c, W * xs[i] + (1 - ap) * -30, 600, hs[i], mix('#8a7468', '#b89a84', i / 5), { lx: 1, ph: T * (1 + i * 0.35) + i }); c.globalAlpha = 1; } } motes(c, S, 26, '#fff4d0', 0.5, 200, 600);
    } else if (n === 3) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#7a9a98'], [0.6, '#f0d8a0'], [1, '#b88a50']]); }); glow(c, W * 0.16, 240, 420, '#fff0c0', 0.6); pl(c, S, 'gnd', 0.6, function (c) { ridge(c, W, 590, 30, 2, '#9a6e40'); for (var i = 0; i < 40; i++) { var x = hash(i) * W; curve(c, x, 602, x + 6, 576, x + 14, 560 + hash(i * 3) * 18, i % 2 ? '#6a7a34' : '#8a9444', 4); } });
      x = W * 0.36; elephant(c, x, 596, 330, '#b09888', { ph: T * 1.2, up: part(t, 0.45, 0.6) * (1 - part(t, 0.85, 1)) }); var gx = W * 0.77, bob = sin(T * 2) * 3; // the goat, not impressed
      line(c, gx - 60, 480, gx - 62, 596, '#c8b8a0', 17); line(c, gx + 64, 480, gx + 66, 596, '#c8b8a0', 17); line(c, gx - 84, 480, gx - 88, 596, '#efe4d0', 18); line(c, gx + 86, 480, gx + 88, 596, '#efe4d0', 18); blob(c, gx, 442, 122, 64, '#f0e2c8', 3, 0, -1); line(c, gx - 88, 428, gx - 126, 350 + bob, shade('#f0e2c8', 0.42), 44); line(c, gx - 98, 422, gx - 138, 344 + bob, '#f0e2c8', 32); for (i = 0; i < 12; i++) leaf(c, gx - 90 + i * 15, 470 + 10 * hash(i), gx - 84 + i * 15, 510 + 8 * hash(i * 3), 5, 0.1, i % 2 ? shade('#f0e2c8', 0.3) : '#e2cfb0'); blob(c, gx - 156, 322 + bob, 48, 30, '#f0e2c8', 6, -0.35, -1); oval(c, gx - 116, 316 + bob, 28, 10, '#d8c8b0', 0.5); curve(c, gx - 132, 300 + bob, gx - 118, 246 + bob, gx - 76, 246 + bob, '#7a6a58', 11); curve(c, gx - 146, 298 + bob, gx - 140, 240 + bob, gx - 100, 230 + bob, '#94836e', 11); oval(c, gx - 164, 312 + bob, 7, (T % 2.4) < 0.15 ? 1 : 7, '#1c1410'); poly(c, [gx - 186, 348 + bob, gx - 166, 350 + bob, gx - 180, 390 + bob], '#d8c8b0'); line(c, gx + 112, 420, gx + 140, 392 + 6 * sin(T * 9), '#f4ead8', 15);
      line(c, W * 0.52, 206, W * 0.52, 596, 'rgba(70,40,20,0.35)', 3); for (i = 0; i < 6; i++) line(c, W * 0.52 - 9, 246 + i * 70, W * 0.52 + 9, 246 + i * 70, 'rgba(70,40,20,0.35)', 3);
    } else {
      pl(c, S, 'rock', 0.3, function (c) { caveBack(c, W, '#3a281c', '#7a5636'); elephant(c, W * 0.62, 392, 96, '#8e4628', { flat: 1, edge: '#5a3420' }); elephant(c, W * 0.75, 392, 60, '#8e4628', { flat: 1, edge: '#5a3420' }); person(c, W * 0.54, 392, 84, { sil: '#8e4628', aF: 1.6 }); }); glow(c, W * 0.64, 380, 400, '#ffb060', 0.44);
      pl(c, S, 'floor', 0.9, function (c) { rect(c, -PAD, 590, W + 2 * PAD, 300, vgrad(c, 590, 700, [[0, '#4a3020'], [1, '#080504']])); }); x = W * 0.3 + par(S, 0.9); bike(c, x - 130, 598, 24, 0, { empty: 1, sil: '#120a07', rim: '#ffc070' }); glow(c, x - 74, 548, 80, '#fff0c0', 0.8); person(c, x + 12, 600, 150, { coat: '#6a5238', legs: '#2c3a4a', hat: 'helmet', scarf: '#c8372d', skin: '#c98a5e', rim: '#ffc880', aF: 0.9, bend: 0.2 });
      var gh = part(t, 0.3, 0.6); if (gh > 0) { c.save(); c.globalAlpha = gh * 0.85; glow(c, x + 120, 560, 130, '#ffd080', 0.5); plane(c, S, 'ghost', par(S, 0.9), function (c) { elephant(c, W * 0.3 + 122, 600, 92, '#f0c890', { flat: 1, face: -1, ph: 0.8, up: 0.5, edge: '#b07a48' }); }, sin(T * 2) * 2); c.restore(); } pl(c, S, 'near', 2, function (c) { teeth(c, W, '#060403', 0); }); motes(c, S, 50, '#ffe0a0', 0.6, 100, 600, 6);
    }
  };

  // ------------------------------------------------------------------ 7 · the Gabbiere's brother
  function lighthouse(c, x, y, h, col, o) { o = o || {}; var w = h * 0.13; poly(c, [x - w, y, x + w, y, x + w * 0.6, y - h * 0.8, x - w * 0.6, y - h * 0.8], col); if (o.band) { poly(c, [x - w * 0.86, y - h * 0.28, x + w * 0.86, y - h * 0.28, x + w * 0.76, y - h * 0.48, x - w * 0.76, y - h * 0.48], o.band); } rect(c, x - w * 0.8, y - h * 0.82, w * 1.6, h * 0.03, col); rect(c, x - w * 0.42, y - h * 0.94, w * 0.84, h * 0.12, o.lamp || '#ffe6a8'); poly(c, [x - w * 0.6, y - h * 0.94, x + w * 0.6, y - h * 0.94, x, y - h * 1.04], col); if (o.rim) line(c, x + w, y, x + w * 0.6, y - h * 0.8, o.rim, max(1, h * 0.008)); }
  function beam(c, x, y, a, len, wd, col, al) { var g = c.createRadialGradient(x, y, 2, x, y, len), op = c.globalCompositeOperation; g.addColorStop(0, rgba(col, al)); g.addColorStop(1, rgba(col, 0)); c.globalCompositeOperation = 'lighter'; poly(c, [x, y, x + cos(a - wd) * len, y + sin(a - wd) * len, x + cos(a + wd) * len, y + sin(a + wd) * len], g); c.globalCompositeOperation = op; }
  function cloudRow(c, W, y, r, seed, col, top) { var i, x, q; for (i = 0; i < W / (r * 0.7) + 6; i++) { x = -PAD + i * r * 0.7; q = r * (0.7 + 0.6 * hash(seed + i)); disc(c, x, y + hash(seed * 3 + i) * r * 0.4, q, col); if (top) { c.save(); c.beginPath(); c.arc(x, y + hash(seed * 3 + i) * r * 0.4, q, 0, TAU); c.clip(); disc(c, x + q * 0.12, y + hash(seed * 3 + i) * r * 0.4 + q * 0.2, q * 1.02, mix(col, top, -0) ); c.restore(); } } rect(c, -PAD, y, W + 2 * PAD, H - y + PAD, col); }
  P.side_fratello = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    if (n === 0 || n === 1) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, n ? [[0, '#080a14'], [0.6, '#2a1c28'], [0.8, '#6a3428'], [1, '#0c0a10']] : [[0, '#0c1830'], [0.5, '#2c4a68'], [0.76, '#d89a78'], [1, '#1c2436']]); }); starry(c, S, 90, n ? 0.4 : 0.7, 330);
      if (n) { // the Arca passes over: a hull without end
        pl(c, S, 'arca', 0.25, function (c) { var i; poly(c, [-PAD, -PAD, W + PAD, -PAD, W + PAD, 216, W * 0.72, 296, W * 0.2, 286, -PAD, 190], '#0b0910'); for (i = 0; i < 40; i++) { rect(c, -100 + i * 40, 90 + hash(i) * 90, 26 + hash(i * 3) * 40, 6 + hash(i * 5) * 40, mix('#17131c', '#2c1c1c', hash(i * 7))); } for (i = 0; i < 34; i++) rect(c, hash(i * 11) * W, 110 + hash(i * 13) * 120, 5, 4, '#ff7a3a'); line(c, W * 0.2, 286, W * 0.72, 296, '#c8522c', 3); line(c, W * 0.72, 296, W + PAD, 216, '#c8522c', 3); line(c, W * 0.2, 286, -PAD, 190, '#c8522c', 3); [0.3, 0.5, 0.66].forEach(function (q) { rrect(c, W * q - 40, 280, 80, 34, 8, '#150f16'); }); }, 160);
        [0.3, 0.5].forEach(function (q) { glow(c, W * q + par(S, 0.25, 160), 316, 90, '#ff6a2a', 0.5 + 0.1 * sin(T * 7 + q * 9)); });
      }
      if (!n) { mist(c, S, 250, 80, '#8a98b0', 0.24, 10, 5); mist(c, S, 420, 50, '#f0b898', 0.3, 7, 9); } seaBand(c, S, 476, n ? '#2c2430' : '#3a5a78', '#060810', n ? '#ff9a6a' : '#ffd0a8', W * 0.72);
      pl(c, S, 'cliff', 0.9, function (c) { c.fillStyle = '#0a0d16'; c.beginPath(); c.moveTo(-PAD, H + PAD); c.lineTo(-PAD, 486); c.lineTo(W * 0.1, 494); c.lineTo(W * 0.34, 502); c.lineTo(W * 0.38, 534); c.lineTo(W * 0.4, 590); c.lineTo(W * 0.43, 640); c.lineTo(W * 0.43, H + PAD); c.fill(); line(c, W * 0.1, 494, W * 0.34, 502, n ? '#c8522c' : '#d89a78', 2); lighthouse(c, W * 0.2, 500, 250, '#121826', { band: '#3a1c1e', rim: n ? '#c8522c' : '#d89a78', lamp: '#ffe6a8' }); });
      x = W * 0.2 + par(S, 0.9); var ly = 278; glow(c, x, ly, 120, '#ffe0a0', 0.7); if (n) beam(c, x, ly, -0.1 + sin(T * 0.6) * 0.1, W * 0.8, 0.05, '#ffe6b0', 0.4); else { beam(c, x, ly, sin(T * 0.45) * 0.25, W * 0.8, 0.045, '#ffe6b0', 0.45); beam(c, x, ly, PI + sin(T * 0.45) * 0.2, W * 0.4, 0.05, '#ffe6b0', 0.3); }
      if (!n) { person(c, W * 0.285 + par(S, 0.9), 502, 36, { sil: '#06080e', rim: '#ffd0a0', aF: 1.6, bend: 0.2 }); person(c, W * 0.3 + par(S, 0.9), 502, 34, { sil: '#06080e', rim: '#ffd0a0', aF: 0.2, hat: 'cap' }); for (i = 0; i < 5; i++) gull(c, W * 0.5 + i * 52 + T * 8, 330 + hash(i) * 60, 9, T + i, '#e8dccc'); }
      else { var up = part(t, 0.25, 0.95), bx = W * 0.3 + par(S, 0.9); shaft(c, bx + 10, 310, 26, bx, 510, 130, '#ff9a5a', 0.7); person(c, bx, 502 - up * 160, 36, { sil: '#120608', rim: '#ffb070', aF: 0.9, aB: -0.8, lean: 0.1 * sin(T * 2) }); person(c, W * 0.262 + par(S, 0.9), 502, 36, { sil: '#06080e', rim: '#ffb070', aF: 2.6, bend: 0.1, hat: 'cap', lean: 0.1 }); for (i = 0; i < 30; i++) { c.fillStyle = 'rgba(255,170,110,0.6)'; c.fillRect(bx + (hash(i) - 0.5) * 110, 510 - ((hash(i * 3) * 200 + T * 60) % 200), 2, 3); } }
    } else if (n === 2) {
      pl(c, S, 'sky', 0.2, function (c) { full(c, W, [[0, '#3a5a88'], [0.6, '#e8b890'], [1, '#c87a5a']]); cloudRow(c, W, 610, 70, 3, '#f0c8a8'); }); glow(c, W * 0.92, 300, 460, '#ffe0a8', 0.6);
      bust(c, W * 0.34, 350, 172, { face: 1, lx: 1, id: 'gabbiere', cast: { glasses: null }, skin: '#d3a27c', hat: 'short', hair: '#c9772f', coat: '#3b4b60', scarf: '#d8c8a0', mood: feel(t, [0, 'sad', 0.8]), rim: '#ffe0a8' });
      c.save(); c.translate(W * 0.34 + 62, 338); c.rotate(-0.08 + 0.03 * sin(T * 0.7)); rrect(c, 0, -34, 150, 68, 10, '#6a4424'); rrect(c, 140, -44, 170, 88, 10, '#c89a4a'); rrect(c, 300, -54, 150, 108, 10, '#8a5a2c'); rect(c, 0, -30, 450, 12, 'rgba(255,240,200,0.3)'); rrect(c, 440, -60, 22, 120, 6, '#e8c070'); oval(c, 462, 0, 14, 54, '#a8d8e8'); glow(c, 466, -14, 90, '#ffffff', 0.35 + 0.3 * max(0, sin(T * 1.3))); c.restore(); hand(c, W * 0.34 + 172, 478, 56, -1.35, '#b8805a', '#3a4458', { curl: 1 });
    } else if (n === 6) {      // the light from far below reaches his face, three times
      pl(c, S, 'sky', 0.2, function (c) { full(c, W, [[0, '#070c1e'], [0.5, '#22325a'], [1, '#4a4a74']]); cloudRow(c, W, 620, 70, 5, '#3c4668'); }); starry(c, S, 90, 0.7, 340);
      var fl = 0; [0.06, 0.26, 0.46].forEach(function (q) { fl = max(fl, part(t, q, q + 0.04) * (1 - part(t, q + 0.1, q + 0.17))); }); glow(c, W * 0.66, 660, 620, '#ffe6a8', 0.12 + 0.6 * fl);
      bust(c, W * 0.42, 350, 178, { face: 1, lx: 1, id: 'gabbiere', cast: { glasses: null }, skin: '#d3a27c', hat: 'short', hair: '#c9772f', coat: '#3b4b60', scarf: '#d8c8a0', lookX: 1.5, lookY: 1.2, down: 0.25, mood: feel(t, [0, 'happy', 1]), cry: t > 0.26 ? { t: T * (1 - 0.26 / t), k: 0.7, seed: 2 } : null, rim: '#ffe6a8', blink: t > 0.84 && t < 0.88 });
      glow(c, W * 0.47, 420, 330, '#ffe0a0', 0.05 + 0.5 * fl); motes(c, S, 20, '#ffe6b0', 0.3 + 0.5 * fl, 120, 620, 6);
    } else if (n === 3) {
      full(c, W, [[0, '#020204'], [1, '#020204']]); var vx = W * 0.5 + sin(T * 0.9) * 26, vy = 360 + sin(T * 0.7) * 12, r = 236; c.save(); c.beginPath(); c.arc(vx, vy, r, 0, TAU); c.clip(); rect(c, vx - r, vy - r, 2 * r, 2 * r, vgrad(c, vy - r, vy + r, [[0, '#44628a'], [0.6, '#d8a888'], [1, '#e8c8b0']])); for (i = 0; i < 16; i++) disc(c, vx - 300 + ((i * 53 + T * 26) % 640), vy + 120 + hash(i) * 70, 54 + 30 * hash(i * 3), i % 2 ? '#e8c0a4' : '#f4d8c0'); c.restore(); var vg = c.createRadialGradient(vx, vy, r * 0.7, vx, vy, r); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(2,2,4,0.95)'); disc(c, vx, vy, r + 1, vg); ring(c, vx, vy, r + 2, '#3a2a18', 6); line(c, vx - 30, vy, vx + 30, vy, 'rgba(20,10,6,0.5)', 1.6); line(c, vx, vy - 30, vx, vy + 30, 'rgba(20,10,6,0.5)', 1.6);
    } else {
      var nn = n === 5 || n === 7, op2 = nn ? 1 : part(t, 0.25, 0.85); pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#070c1e'], [0.4, '#1a2a4c'], [0.62, '#5a5a80'], [1, '#141c34']]); }); starry(c, S, 130, 0.85, 340);
      pl(c, S, 'c1', 0.25, function (c) { cloudRow(c, W, 420, 60, 5, '#3c4668'); }); pl(c, S, 'c2', 0.5, function (c) { cloudRow(c, W, 480, 80, 9, '#2c3656'); });
      var hx = W * 0.6 + par(S, 0.5), hy = 520, rx = lerp(20, W * 0.27, op2), ry = lerp(4, 82, op2); c.save(); c.beginPath(); c.ellipse(hx, hy, rx, ry, 0, 0, TAU); c.clip(); rect(c, hx - rx, hy - ry, rx * 2, ry * 2, vgrad(c, hy - ry, hy + ry, [[0, '#0a1a30'], [1, '#04080f']])); for (i = 0; i < 24; i++) rect(c, hx + (hash(i) - 0.5) * W * 0.5, hy - 70 + hash(i * 3) * 150, 16 + hash(i * 5) * 20, 1.4, 'rgba(120,160,200,0.25)'); poly(c, [hx - 70, hy + 40, hx - 20, hy + 8, hx + 50, hy + 14, hx + 90, hy + 44, hx + 20, hy + 62], '#101a24'); lighthouse(c, hx + 8, hy + 22, 34, '#1c2834', { lamp: '#1c2834' });
      var fl = 0; if (nn) { var q = t * 7, ph = q - 1.1; if (ph > 0 && ph < 4.2) fl = max(0, sin((ph % 1.4) / 1.4 * PI)); fl *= fl; } c.restore();
      if (fl > 0) { glow(c, hx + 8, hy - 10, 330 * fl + 40, '#fff0c0', fl); disc(c, hx + 8, hy - 10, 5, '#ffffff'); beam(c, hx + 8, hy - 10, -PI / 2, 440, 0.09, '#fff0c8', 0.75 * fl); }
      for (i = 0; i < 44; i++) { var ea = i / 44 * TAU, er = (15 + 15 * hash(i * 3)) * (0.35 + 0.65 * op2) * (1 + 0.5 * sin(ea) * 0.8); blob(c, hx + cos(ea) * (rx + 6), hy + sin(ea) * (ry + 5) + sin(T * 0.6 + i) * 1.5, er * 1.35, er, mix('#4c5a80', '#323e62', 0.5 + 0.5 * sin(ea) * (0.6 + 0.4 * hash(i))), i, 0, -cos(ea) < 0 ? -1 : 1); }
      pl(c, S, 'mast', 1, function (c) { line(c, W * 0.16, H + PAD, W * 0.2, 400, '#04060c', 20); line(c, W * 0.2, 400, W * 0.215, 250, '#04060c', 8); poly(c, [W * 0.2 - 86, 396, W * 0.2 + 96, 396, W * 0.2 + 70, 452, W * 0.2 - 62, 452], '#070a12'); line(c, W * 0.2 - 90, 396, W * 0.2 + 100, 396, '#6a7aa0', 2.5); line(c, W * 0.2 - 120, 300, W * 0.2 + 150, 292, '#04060c', 6); for (var i = 0; i < 7; i++) line(c, W * 0.215, 256, -80 + i * 24, H + 40, 'rgba(4,6,12,0.7)', 2); });
      x = W * 0.2 + par(S, 1); var ans = nn ? part(t, 0.72, 0.82) : 0; person(c, x + 40, 404, 128, { sil: '#05070d', rim: fl > 0.2 ? '#fff0c8' : '#8a9ac0', aF: ans ? 2.4 : (nn ? 1.0 : 1.5), bend: ans ? 0.2 : 0.9, scarf: '#05070d', wind: 0.6, time: T }); if (ans) { glow(c, x + 92, 300, 210, '#ffc070', ans * (0.7 + 0.2 * sin(T * 8))); disc(c, x + 92, 300, 7, '#fff4d0'); beam(c, x + 92, 300, 0.42, W * 0.5, 0.06, '#ffd890', 0.35 * ans); }
      if (nn) for (i = 0; i < 3; i++) gull(c, x + 180 + i * 46 + T * 6, 250 + i * 18, 9, T + i, '#c8d0e8');
    }
  };

  // ------------------------------------------------------------------ 8 · the flying pot
  var BAL = ['#c8372d', '#f2c230', '#4a78a8', '#7f9a80', '#e88a4a', '#b05a88'];
  function balloons(c, x, y, s, T, k, sil) {                                    // k balloons above the point (x, y)
    var i, bx, by; for (i = 0; i < k; i++) { bx = x + (hash(i * 3.1) - 0.5) * 5.6 * s + sin(T * 0.9 + i) * 0.25 * s; by = y - (4.4 + hash(i * 1.7) * 3.4) * s + sin(T * 1.1 + i * 2) * 0.18 * s; curve(c, x, y, x + (bx - x) * 0.3, y - 2 * s, bx, by + 1.0 * s, sil || 'rgba(60,40,30,0.7)', max(0.8, s * 0.045)); }
    for (i = 0; i < k; i++) { bx = x + (hash(i * 3.1) - 0.5) * 5.6 * s + sin(T * 0.9 + i) * 0.25 * s; by = y - (4.4 + hash(i * 1.7) * 3.4) * s + sin(T * 1.1 + i * 2) * 0.18 * s; oval(c, bx, by, 0.82 * s, s, sil || BAL[i % 6]); if (!sil) { oval(c, bx + 0.26 * s, by - 0.34 * s, 0.24 * s, 0.34 * s, 'rgba(255,255,255,0.42)', 0.4); poly(c, [bx - 0.14 * s, by + 1.12 * s, bx + 0.14 * s, by + 1.12 * s, bx, by + 0.94 * s], BAL[i % 6]); } }
  }
  function towers(c, W, seed, col, lit, base, big) { var i, k, x, r; for (i = 0; i < 6; i++) { x = -60 + i * W / 4.6 + hash(seed + i) * 90; for (k = 8; k >= 0; k--) { r = big * (1.05 - k * 0.085) * (0.8 + 0.4 * hash(seed + i * 9 + k)); var px = x + (hash(seed + k * 3 + i) - 0.5) * big * 1.1, py = base - k * big * 0.42 * (0.5 + hash(seed + i * 2)); chunk(c, px, py, r, mix(col, lit, 0.05 + 0.1 * hash(k + i)), mix(col, lit, 0.24 + k / 24), seed + k * 7 + i, -1); } } }
  P.side_pentola = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    if (n === 0) {
      pl(c, S, 'k', 0.3, function (c) { kitchen(c, W, 0.5, { win: W * 0.8, sky: [[0, '#5a88b8'], [1, '#f0d0a0']] }); pool(c, W, W * 0.5, 330, W * 0.7, '#ffb050', 0.08, '#160a04'); });
      bust(c, W * 0.36, 386, 142, as(NONNAF, { face: 1, lx: 1, lookY: -1.8, lookX: 1.4, down: -0.5, mood: feel(t, [0, 'worried', 0.95]), open: t < 0.68 ? 0.15 + 0.4 * abs(sin(T * 7)) : 0, blink: (T % 2.7) < 0.12 })); pot(c, W * 0.72, 640, 118); steam(c, S, W * 0.72, 510, 84, 8, 0.24); hand(c, W * 0.36 + 226, 600, 50, -1.5 + 0.12 * sin(T * 4), '#e2b08a', '#6a4478');
    } else if (n === 1) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#4a88b8'], [0.6, '#c8dce0'], [1, '#f0d8b0']]); }); glow(c, W * 0.86, 220, 360, '#fff4d0', 0.6); pl(c, S, 'v', 0.3, function (c) { village(c, -PAD, 560, W + 2 * PAD, 71, '#d0a878', { h: 120, dark: '#b08a5c' }); church(c, W * 0.8, 470, 60, '#c09868'); });
      pl(c, S, 'roof', 0.9, function (c) { rect(c, -PAD, 590, W + 2 * PAD, 300, vgrad(c, 590, 680, [[0, '#e0bc88'], [1, '#6a4a2c']])); rect(c, -PAD, 566, W + 2 * PAD, 26, '#c89c68'); rect(c, W * 0.05, 440, 90, 128, '#4a78a8'); rect(c, W * 0.05 + 8, 428, 74, 14, '#3a6088'); }); x = W * 0.5 + par(S, 0.9); var lift = max(0, sin(T * 2.2)) * 7;
      balloons(c, x, 470 - lift, 40, T, 12); line(c, x - 58, 506 - lift, x, 468 - lift, '#4a3020', 3); line(c, x + 58, 506 - lift, x, 468 - lift, '#4a3020', 3); pot(c, x, 566 - lift, 58, { lid: 1 }); rect(c, x - 60, 528 - lift, 120, 12, '#a8b0b4'); rect(c, x - 9, 500 - lift, 16, 66, '#b8c0c4');
      person(c, x - 170, 594, 250, as(NONNA, { aF: 1.35, bend: 0.1 + 0.08 * sin(T * 3), rim: '#fff4d0' })); person(c, x + 176, 594, 264, as(GUZE, { face: -1, aF: 1.3, bend: 0.25 + 0.1 * sin(T * 5), aB: 0.8, rim: '#fff4d0', hold: function (c, hx, hy, u, K) { ring(c, hx + 0.3 * u, hy, 0.42 * u, K('#a8b0b4'), 0.24 * u); } }));
    } else if (n === 2) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#2c3c68'], [0.42, '#c87a68'], [0.68, '#ffc88a'], [1, '#e89a6a']]); }); glow(c, W * 0.3, 470, 520, '#ffe0a0', 0.75); pl(c, S, 't1', 0.15, function (c) { towers(c, W, 3, '#b87870', '#ffd0a0', 640, 110); }); mist(c, S, 520, 80, '#ffd0a8', 0.4, 6, 2); pl(c, S, 't2', 0.4, function (c) { c.save(); c.translate(W * 0.42, 0); towers(c, W * 0.8, 8, '#7a4c60', '#f0a888', 660, 150); c.restore(); });
      x = lerp(W * 0.3, W * 0.37, t); var y = lerp(470, 330, ease(t)) + sin(T * 0.9) * 6; balloons(c, x, y, 9, T, 12); pot(c, x, y + 17, 10, { lid: 1, col: '#a8442a' }); line(c, x - 9, y + 7, x, y, '#4a2a20', 1.2); line(c, x + 9, y + 7, x, y, '#4a2a20', 1.2); glow(c, x, y - 40, 110, '#fff0c8', 0.35);
      pl(c, S, 't3', 1.7, function (c) { for (var i = 0; i < 9; i++) disc(c, -80 + i * W * 0.08, 690 - hash(i) * 40, 90 + hash(i * 3) * 30, '#3a2844'); }); for (i = 0; i < 4; i++) gull(c, W * 0.52 + i * 40 - T * 9, 250 + i * 22, 8, T + i, '#4a2c40');
    } else if (n === 3) {
      pl(c, S, 'sky', 0.1, function (c) { full(c, W, [[0, '#5a6a9a'], [0.6, '#f0b088'], [1, '#ffd8a0']]); cloudRow(c, W, 590, 70, 2, '#ffdcb8'); }); x = W * 0.58 + sin(T * 1.2) * 14; var gy = 340 + sin(T * 2.6) * 16, f = sin(T * 7);
      glow(c, W * 0.9, 300, 420, '#ffe6b0', 0.5); poly(c, [x - 30, gy - 10, x + 150, gy - 40, x + 330, gy - 60 - f * 120, x + 120, gy + 46], '#d8d4d0'); blob(c, x, gy, 190, 66, '#f6ead4', 4, -0.08, 1); for (i = 0; i < 14; i++) leaf(c, x - 120 + i * 18, gy + 20 + 14 * hash(i), x - 84 + i * 18, gy + 34 + 12 * hash(i * 3), 5, 0.1, i % 2 ? '#c8a8a0' : '#e8d4c0'); poly(c, [x + 150, gy - 34, x + 280, gy - 26, x + 262, gy + 16, x + 140, gy + 30], '#e8e2d8'); blob(c, x - 180, gy - 46, 62, 60, '#f6ead4', 8, 0, 1); poly(c, [x - 60, gy - 30, x + 70, gy - 36, x + 170, gy - 90 - f * 170, x - 10, gy - 80 - f * 190], '#b8a8b4'); for (i = 0; i < 6; i++) leaf(c, x - 40 + i * 14, gy - 36, x + 20 + i * 24, gy - 84 - f * 175, 6, 0.06, i % 2 ? '#d8ccd0' : '#94849c'); poly(c, [x + 60, gy - 92 - f * 120, x + 172, gy - 92 - f * 170, x + 100, gy - 60 - f * 120], '#4a4a54');
      poly(c, [x - 230, gy - 58, x - 312, gy - 34, x - 230, gy - 22], '#e8a030'); disc(c, x - 196, gy - 58, 11, '#1c1814'); disc(c, x - 193, gy - 61, 4, '#fff'); line(c, x - 218, gy - 78, x - 180, gy - 82, '#4a4a54', 6); c.save(); c.translate(x - 288, gy - 28); c.rotate(0.35 + 0.05 * sin(T * 6)); line(c, -60, 0, 190, 0, '#b88a54', 13); oval(c, -86, 0, 42, 27, '#c89a60'); oval(c, -86, -3, 30, 17, '#8a6034'); c.restore(); for (i = 0; i < 6; i++) oval(c, x + 100 + i * 70 + T * 20, gy + 60 + i * 26 + sin(T * 2 + i) * 14, 13, 4, '#fbf6ec', T + i);
    } else if (n === 5) {      // the flying ship over the desert: the rider's friends are tiny below it
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#2a1a24'], [0.4, '#8a4a34'], [0.66, '#f0a860'], [1, '#7a4628']]); }); disc(c, W * 0.8, 440, 46, '#fff0c8'); glow(c, W * 0.8, 440, 520, '#ffd08a', 0.7);
      pl(c, S, 'ark', 0.2, function (c) { var i; poly(c, [-PAD, -PAD, W + PAD, -PAD, W * 0.94, 120, W * 0.78, 226, W * 0.24, 262, -PAD, 150], '#120c12'); for (i = 0; i < 44; i++) rect(c, -100 + i * W * 0.026, 30 + hash(i) * 110, 26 + hash(i * 3) * 44, 6 + hash(i * 5) * 44, mix('#1c1418', '#3a2420', hash(i * 7))); for (i = 0; i < 40; i++) rect(c, hash(i * 11) * W * 0.84, 60 + hash(i * 13) * 130, 5, 4, '#ff9a4a'); line(c, W * 0.24, 262, W * 0.78, 226, '#f09050', 3); line(c, W * 0.78, 226, W * 0.94, 120, '#f09050', 3); line(c, W * 0.24, 262, -PAD, 150, '#f09050', 3); [0.32, 0.48, 0.64].forEach(function (q) { rrect(c, W * q - 34, 238 - (q - 0.32) * 60, 70, 30, 8, '#1c1216'); }); }, 160);
      mist(c, S, 380, 90, '#ffc890', 0.34, 9, 4); pl(c, S, 'far', 0.3, function (c) { ridge(c, W, 520, 50, 2, '#b06a40'); village(c, W * 0.12, 520, W * 0.24, 13, '#8a5034', { h: 50 }); church(c, W * 0.24, 500, 34, '#8a5034'); });
      pl(c, S, 'shade', 0.6, function (c) { ridge(c, W, 566, 44, 5, '#6a3a26'); }); pl(c, S, 'gnd', 1, function (c) { ridge(c, W, 626, 30, 3, '#2a1610'); }); x = W * 0.4 + par(S, 0.6); person(c, x, 580, 34, { sil: '#1a0e0c', rim: '#ffc080', dress: 1, hat: 'bun', aF: 2.3, bend: 0.1 }); person(c, x + 24, 580, 37, { sil: '#1a0e0c', rim: '#ffc080', hat: 'cap', aF: 0.4 });
      for (i = 0; i < 46; i++) { c.fillStyle = 'rgba(255,205,140,0.45)'; c.fillRect((hash(i) * W + T * (50 + 70 * hash(i * 3))) % W, 430 + hash(i * 5) * 200 + sin(T + i) * 6, 9, 1.4); }
    } else {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#0c1230'], [0.5, '#3a3a68'], [0.78, '#d88a78'], [1, '#3a2848']]); }); starry(c, S, 120, 0.85, 340); pl(c, S, 'cl', 0.3, function (c) { cloudRow(c, W, 540, 70, 6, '#8a5a78'); }); pl(c, S, 'cl2', 0.55, function (c) { cloudRow(c, W, 600, 60, 11, '#4c3658'); });
      pl(c, S, 'isle', 0.9, function (c) { poly(c, [W * 0.08, 556, W * 0.62, 556, W * 0.54, 610, W * 0.44, 650, W * 0.38, H + 60, W * 0.3, H + 20, W * 0.22, 640], '#1c1426'); rect(c, W * 0.08, 552, W * 0.54, 8, '#4a4a3c'); for (var i = 0; i < 30; i++) curve(c, W * (0.09 + i * 0.0175), 554, W * (0.09 + i * 0.0175) + 3, 546, W * (0.09 + i * 0.0175) + 8, 536 + hash(i) * 8, '#5a5a44', 3); });
      x = W * 0.33 + par(S, 0.9); bike(c, x - 180, 556, 26, 0, { empty: 1, rim: '#ffb090' }); person(c, x - 30, 604, 190, { sit: 1, coat: '#6a5238', legs: '#2c3a4a', hat: 'helmet', skin: '#c98a5e', scarf: '#c8372d', wind: 0.3, time: T, rim: '#ffb090', aF: 1.25, bend: 1.0, hold: function (c, hx, hy, u, K) { rrect(c, hx - 0.1 * u, hy - 0.75 * u, 0.95 * u, 0.75 * u, 2, K('#f8ecc8')); } });
      pot(c, x + 70, 556, 34, { lid: 0 }); steam(c, S, x + 70, 520, 24, 4, 0.12); for (i = 0; i < 7; i++) { var bx = x + 70 + (hash(i) - 0.5) * 90, by = 400 - hash(i * 3) * 80 + sin(T + i) * 5; curve(c, x + 70, 520, x + 70, 460, bx, by + 20, 'rgba(230,200,180,0.5)', 1.3); oval(c, bx, by, 17, 21, mix(BAL[i % 6], '#3a2848', 0.3)); }
      glow(c, x + 60, 510, 170, '#ffc890', 0.34); motes(c, S, 26, '#ffe0c0', 0.5, 200, 600);
    }
  };

  // ------------------------------------------------------------------ 9 · the ladle
  function ladle(c, x, y, s, a, moon) { c.save(); c.translate(x, y); c.rotate(a); line(c, 0, 0, 0, -5.2 * s, '#4a4644', 0.42 * s); line(c, 0.06 * s, 0, 0.06 * s, -5.2 * s, '#a8a098', 0.12 * s); ring(c, 0, -5.5 * s, 0.34 * s, '#6a6460', 0.2 * s); c.fillStyle = '#3a3634'; c.beginPath(); c.ellipse(0.5 * s, 0.3 * s, 1.5 * s, 1.25 * s, 0, 0, PI); c.fill(); oval(c, 0.5 * s, 0.3 * s, 1.5 * s, 0.4 * s, '#6e6862'); oval(c, 0.5 * s, 0.34 * s, 1.28 * s, 0.3 * s, '#c07a30'); if (moon) { disc(c, 0, -2.9 * s, 0.6 * s, '#5a5450'); disc(c, 0, -2.9 * s, 0.4 * s, '#f0d890'); } c.restore(); }
  function flame(c, x, y, s, T) { var i; for (i = 0; i < 6; i++) { var h = s * (1.1 + 0.5 * sin(T * (7 + i) + i * 2)) * (1 - abs(i - 2.5) * 0.16), fx = x + (i - 2.5) * s * 0.3; poly(c, [fx - s * 0.26, y, fx + sin(T * 5 + i) * s * 0.14, y - h, fx + s * 0.26, y], i % 2 ? '#ffb040' : '#e8641c'); } oval(c, x, y - s * 0.2, s * 0.5, s * 0.34, '#ffe8a0'); }
  P.side_mestolo = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    function arm(hx, hy, s, a) { if (noHand) return; c.save(); c.translate(hx, hy); c.rotate(a); tone(c, scale([-16, -1.5, -3.2, -0.78, -3.2, 0.82, -16, 1.6], s), shade('#5a5a38', 0.3), 3, 6); tone(c, scale(cos(a) < 0 ? [-16, 1.6, -3.2, 0.82, -3.2, 0.1, -16, 0.1] : [-16, -1.5, -3.2, -0.78, -3.2, -0.1, -16, -0.1], s), lite('#5a5a38', 0.14), 3, 7); c.restore(); }      // the sleeve goes on out of the picture
    if (n === 0) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#0a0a14'], [0.5, '#2c1620'], [0.8, '#9a3c1e'], [1, '#1a0c0c']]); }); starry(c, S, 50, 0.4, 260); mist(c, S, 230, 100, '#4a2426', 0.5, 10, 3); glow(c, W * 0.7, 480, 560, '#ff6a20', 0.42 + 0.05 * sin(T * 3));
      pl(c, S, 'fort', 0.35, function (c) { poly(c, [W * 0.34, 600, W * 0.39, 268, W * 0.62, 250, W * 0.66, 330, W * 1.2, 300, W * 1.2, 600], '#1a0e12'); poly(c, [W * 0.6, 600, W * 0.66, 210, W * 0.84, 196, W * 0.9, 600], '#140a0e'); for (var i = 0; i < 12; i++) { rect(c, W * 0.39 + i * 26, 248 - i * 1.6, 15, 18, '#1a0e12'); if (i < 9) rect(c, W * 0.665 + i * 26, 190 - i * 1.4, 15, 20, '#140a0e'); } village(c, W * 0.42, 262, 230, 4, '#160c10', { h: 60 }); church(c, W * 0.96, 300, 40, '#160c10'); line(c, W * 0.39, 268, W * 0.34, 600, '#c8501e', 3); line(c, W * 0.66, 210, W * 0.6, 600, '#c8501e', 3); });
      [0.44, 0.55, 0.72, 0.8, 0.95].forEach(function (q, k) { x = W * q + par(S, 0.35); var y = [252, 246, 198, 192, 306][k]; flame(c, x, y, 15, T + k * 3); glow(c, x, y - 10, 120, '#ff8a2a', 0.6 + 0.1 * sin(T * 8 + k)); for (var j = 0; j < 5; j++) { var z = (T * 0.16 + j / 5 + k * 0.13) % 1; glow(c, x + z * 90, y - 40 - z * 170, 24 + z * 70, '#3a2226', 0.45 * (1 - z), false); } });
      pl(c, S, 'gnd', 1, function (c) { ridge(c, W, 612, 34, 3, '#070406'); }); bike(c, lerp(W * 0.14, W * 0.2, t), 592, 8.5, T * 3, { sil: '#050304', rim: '#ff9a50', time: T }); x = W * 0.3; for (i = 0; i < 6; i++) { var z2 = (T * 0.12 + i / 6) % 1; glow(c, W * 0.5 - z2 * W * 0.24, 500 + sin(z2 * 7 + i) * 18 + z2 * 30, 30, '#ffb070', 0.2 * sin(PI * z2)); } motes(c, S, 50, '#ff9a4a', 0.8, 120, 620, 24);
    } else if (n === 1 || n === 2) {
      pl(c, S, 'yard', 0.35, function (c) { full(c, W, [[0, '#140c12'], [0.6, '#5a3020'], [1, '#1c0e0a']]); for (var j = 0; j < 9; j++) for (var i = -2; i < W / 104 + 2; i++) rrect(c, i * 104 + (j % 2) * 52, 60 + j * 60, 101, 57, 5, mix('#7a4a2e', '#3a2016', hash(i * 5 + j * 3))); [0.12, 0.84].forEach(function (q) { c.fillStyle = '#140a0a'; c.beginPath(); c.moveTo(W * q - 80, 600); c.lineTo(W * q - 80, 330); c.arc(W * q, 330, 80, PI, TAU); c.lineTo(W * q + 80, 600); c.fill(); }); rect(c, -PAD, 594, W + 2 * PAD, 300, '#1a0e0a'); pool(c, W, W * 0.55, 470, W * 0.62, '#ff9a3a', 0.12, '#0a0406'); if (n === 2) dark(c, W, 0.25, '#0a0406'); });
      if (n === 1) {
        x = W * 0.56 + par(S, 0.9); glow(c, x, 560, 420, '#ff8a2a', 0.5 + 0.06 * sin(T * 6)); flame(c, x, 604, 44, T); if (n === 1) { rect(c, x - 292, 588, 104, 11, '#5a3a20'); rect(c, x - 280, 598, 10, 30, '#3a2414'); rect(c, x - 210, 598, 10, 30, '#3a2414'); plate(c, x - 240, 584, 40, 0); } line(c, x - 130, 610, x - 90, 380, '#0c0606', 9); line(c, x + 130, 610, x + 90, 380, '#0c0606', 9); pot(c, x, 566, 104, { col: '#3a3232' }); steam(c, S, x, 452, 84, 9, 0.24);
        person(c, x + 150, 606, 330, { dress: 1, coat: '#7b3b2a', apron: '#f3ead8', hat: 'kerchief', hatCol: '#7f9a94', hair: '#3a2a24', skin: '#c99068', face: -1, aF: 1.15 + 0.12 * sin(T * 1.8), bend: 0.35, rim: '#ffb060', rimX: -1, hold: function (c, hx, hy, u, K) { line(c, hx, hy - 1.2 * u, hx + 0.7 * u, hy + 1.6 * u, K('#5a5450'), 0.18 * u); } });
        [[-0.42, 190, 0], [-0.34, 206, 1], [-0.26, 176, 0]].forEach(function (q, k) { person(c, x + q[0] * W * 0.9, 612, q[1], { coat: ['#5a5a6a', '#6a5a3a', '#7a3a2a'][k], legs: '#2c221e', hat: ['kerchief', 'cap', 'bun'][k], hatCol: '#3a3a44', beard: k === 1 ? '#4a3828' : null, sit: q[2], aF: 1.2 + (k === 1 ? 0.3 * max(0, sin(T * 3)) : 0), bend: 1.1, rim: '#ffb060', hold: function (c, hx, hy, u, K) { oval(c, hx + 0.2 * u, hy, 0.55 * u, 0.24 * u, K('#8a5a34')); } }); });
      } else { glow(c, W * 0.05, 620, 520, '#ff8a2a', 0.5 + 0.07 * sin(T * 6)); bust(c, W * 0.62, 338, 176, { id: 'madre', face: -1, lx: -1, skin: '#c99068', hat: 'kerchief', hatCol: '#7f9a94', coat: '#7b3b2a', apron: '#f3ead8', age: 1, lookX: 1.6, lookY: 0.8, tilt: 0.04, mood: feel(t, [0, 'happy', 0.8]), browCol: '#a8a298', rim: '#ffb060', open: t < 0.62 ? 0.3 * abs(sin(T * 6.5)) : 0, blink: (T % 2.9) < 0.12 }); motes(c, S, 36, '#ffb060', 0.7, 100, 620, 14); plate(c, W * 0.2, 588, 84, 1); steam(c, S, W * 0.2, 560, 44, 6, 0.3); }
    } else if (n === 3) {
      pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#160a08'], [0.6, '#4a2412'], [1, '#160a08']]); for (var i = 0; i < 9; i++) glow(c, hash(i) * W, 100 + hash(i * 3) * 420, 60 + 60 * hash(i * 5), '#ff8a3a', 0.24); }); ladle(c, W * 0.52, 560, 74, 0.5 + 0.02 * sin(T), 1); var mx = W * 0.52 + sin(0.5) * 2.9 * 74, my = 560 - cos(0.5) * 2.9 * 74; glow(c, mx, my, 110, '#fff0b0', 0.25); arm(W * 0.52 + 330, 210, 66, 2.6); hand(c, W * 0.52 + 330, 210, 66, 2.6, '#c98a5e', '#5a5a38', { curl: 1 });
    } else {
      pl(c, S, 'k', 0.35, function (c) { kitchen(c, W, 0.56, { shelf: W * 0.05, win: W * 0.44, sky: [[0, '#5a88b8'], [1, '#f0d0a0']] }); pool(c, W, W * 0.6, 340, W * 0.66, '#ffb050', 0.06, '#140904'); }); bust(c, W * 0.66 + 124, 322, 112, as(NONNAF, { face: -1, lx: 1, lookX: 1.7, lookY: t < 0.5 ? 0.2 : 0.7, mood: feel(t, [0, 'happy', 1]), open: t < 0.55 ? 0.1 + 0.28 * abs(sin(T * 7)) : 0, blink: (T % 3.1) < 0.12, rim: '#ffe0b0' })); var sw = 0.02 * sin(T * 1.6) * (1 - part(t, 0.5, 0.7)), lx = W * 0.66 - 66, lyy = 347; c.save(); c.translate(lx - 40, 263); c.rotate(sw); c.translate(40 - lx, -263); ladle(c, lx, 426, 40, -0.24, 1); c.restore();
      glow(c, lx - 28, lyy - 34, 40, '#fff4c0', 0.3); table(c, W, 548, '#8a5a30'); pot(c, W * 0.42, 574, 62); steam(c, S, W * 0.42, 506, 46, 7, 0.24); radio(c, W * 0.2, 566, 44, true, T); plate(c, W * 0.31, 586, 52, 0); hand(c, lx + 38, 402, 44, -2.5, '#e2b08a', '#6a4478', { curl: 1 });
    }
  };

  // ------------------------------------------------------------------ 10 · the boy and the clock
  P.side_orologiaio = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    if (n === 0) {
      pl(c, S, 'wall', 0.1, function (c) { full(c, W, [[0, '#0a0c14'], [0.6, '#1c1a22'], [1, '#07070b']]); }); var cx = W * 0.62 + par(S, 0.3), cy = 330, r = 330; glow(c, cx, cy, 700, '#ffc070', 0.42); disc(c, cx, cy, r, '#f0cc8a'); glow(c, cx, cy, 380, '#fff0c8', 0.5);
      pl(c, S, 'face', 0.3, function (c) { var x = W * 0.62, y = 330, i, a; ring(c, x, y, 336, '#0c0a10', 30); ring(c, x, y, 238, '#2a1c18', 6); for (i = 0; i < 12; i++) { a = i * TAU / 12; line(c, x + cos(a) * 246, y + sin(a) * 246, x + cos(a) * 316, y + sin(a) * 316, '#1c1214', i % 3 ? 13 : 26); } for (i = 0; i < 4; i++) { a = i * PI / 4 + 0.2; line(c, x - cos(a) * 330, y - sin(a) * 330, x + cos(a) * 330, y + sin(a) * 330, 'rgba(20,12,16,0.5)', 5); } });
      gear(c, W * 0.2, 180, 160, 18, T * 0.12, '#0a0a10', '#14131a'); gear(c, W * 0.355, 380, 96, 12, -T * 0.19, '#0e0c12', '#1a171e'); var a1 = -0.9 + T * 0.02; line(c, cx, cy, cx + cos(a1) * 280, cy + sin(a1) * 280, '#120c10', 15); line(c, cx, cy, cx + cos(a1 + 2.2) * 180, cy + sin(a1 + 2.2) * 180, '#120c10', 21); disc(c, cx, cy, 24, '#120c10');
      pl(c, S, 'beam', 1, function (c) { rect(c, -PAD, 594, W + 2 * PAD, 300, '#050508'); line(c, -PAD, 594, W + PAD, 594, '#c8904a', 2); line(c, W * 0.44, H, W * 0.47, 300, '#050508', 7); line(c, W * 0.47, H, W * 0.5, 300, '#050508', 7); for (var i = 0; i < 9; i++) line(c, W * 0.4435 + i * W * 0.0026, 690 - i * 44, W * 0.4735 + i * W * 0.0026, 690 - i * 44, '#050508', 5); }); person(c, W * 0.487 + par(S, 1), 430, 36, { sil: '#050508', rim: '#ffd890', aF: 1.9 + 0.35 * sin(T * 5), bend: 0.2 }); motes(c, S, 46, '#ffe8b0', 0.7, 90, 600, 5);
    } else if (n === 1) {
      full(c, W, [[0, '#120c08'], [1, '#2a180c']]); var st = floor(T * 2.5), sf = T * 2.5 - st, an = (st + min(1, sf * 5)) * TAU / 24; glow(c, W * 0.8, 200, 460, '#ffb050', 0.4); gear(c, W * 0.28, 400, 230, 24, an, '#8a5a24', '#1a0f08'); ring(c, W * 0.28, 400, 176, '#c88a3c', 5); gear(c, W * 0.28 + 336, 300, 126, 12, -an * 2 + 0.13, '#b8823a', '#1a0f08'); ring(c, W * 0.28 + 336, 300, 92, '#e8b860', 4); gear(c, W * 0.82, 520, 190, 20, an * 0.9, '#5a3818', '#120a06'); var g = c.createLinearGradient(0, 100, W, 600); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.6)'); rect(c, -PAD, -PAD, W + 2 * PAD, H + 2 * PAD, g); motes(c, S, 30, '#ffd890', 0.6);
    } else if (n === 2) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#2c3a58'], [0.5, '#a87a70'], [0.72, '#f0c090'], [1, '#3a3040']]); }); glow(c, W * 0.76, 430, 440, '#ffe0a8', 0.6); seaBand(c, S, 452, '#8a6a70', '#1c1a28', '#ffe0b0', W * 0.76); var sx = lerp(W * 0.68, W * 0.8, t), k = lerp(1.1, 0.72, t), sy = 470; poly(c, [sx - 60 * k, sy - 14 * k, sx + 62 * k, sy - 18 * k, sx + 44 * k, sy + 6 * k, sx - 44 * k, sy + 6 * k], '#2c2028'); line(c, sx, sy - 14 * k, sx, sy - 140 * k, '#2c2028', 4 * k); poly(c, [sx - 46 * k, sy - 130 * k, sx + 46 * k, sy - 130 * k, sx + 56 * k, sy - 36 * k, sx - 40 * k, sy - 36 * k], '#e0b090'); poly(c, [sx - 46 * k, sy - 130 * k, sx + 6, sy - 130 * k, sx + 8, sy - 36 * k, sx - 40 * k, sy - 36 * k], 'rgba(60,30,40,0.25)');
      pl(c, S, 'quay', 1, function (c) { poly(c, [-PAD, 560, W * 0.46, 566, W * 0.47, H + PAD, -PAD, H + PAD], '#14111c'); line(c, -PAD, 560, W * 0.46, 566, '#f0c090', 2.5); church(c, W * 0.05, 560, 104, '#1c1826', { clock: 1, t1: 7.2 + t * 0.05, t2: 7.2, c1: '#ffd890', c2: '#ffd890' }); [0.3, 0.4].forEach(function (q) { rrect(c, W * q, 538, 16, 28, 4, '#0e0c14'); }); });
      var stp = part(t, 0.55, 0.7); x = lerp(W * 0.22, W * 0.42, min(1, t / 0.6)) + par(S, 1); person(c, x, 565, 58, { sil: '#0c0a12', rim: '#ffe0b0', walk: stp < 0.6 ? T * 11 : 0.5, lean: 0.2 * (1 - stp), aF: lerp(0.8, 2.6, stp), bend: 0.2, aB: -0.4 }); for (i = 0; i < 4; i++) gull(c, W * 0.56 + i * 44 + T * 8, 280 + i * 16, 9, T + i, '#3a2c3c');
    } else if (n === 3) {
      pl(c, S, 'room', 0.35, function (c) { full(c, W, [[0, '#0c0c18'], [0.6, '#241e2c'], [1, '#0a080e']]); for (var i = 0; i < 14; i++) { rect(c, W * 0.04 + i * 92, 130 + hash(i) * 40, 2, 60 + hash(i * 3) * 120, '#3a3240'); gear(c, W * 0.04 + i * 92, 210 + hash(i * 3) * 130, 14 + hash(i * 5) * 22, 10, hash(i), '#2c2632', '#14121a'); } }); var ax = W * 0.42 + par(S, 0.7), bx = W * 0.78 + par(S, 0.7), cr = 128; glow(c, ax, 300, 280, '#ffd890', 0.4); glow(c, bx, 300, 300, '#ff5a3a', 0.4 * part(t, 0.3, 0.7)); clockFace(c, ax, 300, cr, 7.2 + T * 0.06, { rim: '#8a6430' }); clockFace(c, bx, 300, cr, 7.2 - T * 0.16 * (0.3 + t), { rim: '#5a2420', bg: '#e8c0a0', hand: '#8a1c14' });
      line(c, ax, 428, ax, 560, '#5a4020', 22); line(c, bx, 428, bx, 560, '#3a1a18', 22); person(c, (ax + bx) / 2, 640, 340, { coat: '#33203f', legs: '#1d1526', hair: '#1c1720', skin: '#cfae98', face: 1, aF: 1.75 + 0.08 * sin(T * 6), bend: 0.2, aB: 0.3, long: 1, rim: '#ff8a5a' }); table(c, W, 560, '#4a3018'); candle(c, W * 0.6, 586, 30, T); for (i = 0; i < 9; i++) gear(c, W * 0.12 + i * 40, 582 + hash(i) * 20, 11 + hash(i * 3) * 9, 9, i, '#8a6430', '#2a1a0c');
    } else if (n === 6) {      // his face in the red light; a clock out of focus in front of him
      pl(c, S, 'bg', 0.2, function (c) { full(c, W, [[0, '#0a0508'], [0.6, '#34101a'], [1, '#080306']]); for (var i = 0; i < 9; i++) glow(c, W * hash(i * 1.7), 90 + hash(i * 3) * 460, 50 + 50 * hash(i), '#d8402a', 0.24); }); glow(c, W * 0.2, 330, 420, '#ff5a30', 0.36 + 0.08 * sin(T * 2.4));
      bust(c, W * 0.58, 356, 176, { id: 'orologiaio', cast: { hat: null, glasses: null, clockEye: 0, age: 0.12, beard: null, skin: '#cfae98' }, face: -1, lx: -1, skin: '#cfae98', hat: 'short', hair: '#1c1720', coat: '#33203f', lookX: 1.7, mood: feel(t, [0, 'angry', 0.95]), blink: (T % 2.9) < 0.12, rim: '#ff6a40' }); glow(c, W * 0.5, 380, 300, '#ff3a20', 0.12 + 0.1 * sin(T * 2.4));
      c.globalAlpha = 0.8; clockFace(c, W * 0.12, 400, 190, 6 - T * 0.7, { bg: '#c8502c', fg: '#2a0a06', rim: '#1a0606' }); c.globalAlpha = 1; glow(c, W * 0.12, 400, 330, '#ff5a30', 0.42);
    } else if (n === 4) {
      full(c, W, [[0, '#030306'], [0.7, '#0c0710'], [1, '#030306']]); var rise = part(t, 0.1, 0.9); glow(c, W * 0.64, 300, 560, '#7a1c14', 0.4 * rise); for (i = 0; i < 46; i++) { var o = clamp(rise * 2.2 - hash(i * 7) * 1.2, 0, 1), rr = 9 + hash(i * 3) * 30; if (o <= 0) continue; var gx = W * (0.36 + 0.6 * hash(i * 1.9)), gy = 120 + hash(i * 4.3) * 440; c.globalAlpha = o * 0.85; clockFace(c, gx, gy, rr, hash(i) * 12 - T * (0.2 + hash(i * 5)), { bg: '#c8482c', fg: '#1a0606' }); c.globalAlpha = 1; glow(c, gx, gy, rr * 2.4, '#ff4a2a', o * 0.3); }
      [0.56, 0.72].forEach(function (q) { var ey = 280; c.globalAlpha = rise; clockFace(c, W * q, ey, 62, 6 - T * 0.7, { bg: '#ffb070', fg: '#2a0a06', rim: '#1a0606' }); c.globalAlpha = 1; glow(c, W * q, ey, 190, '#ff6a3a', 0.6 * rise); }); candle(c, W * 0.17 + 34, 600, 17, T, 0.8 + 0.2 * sin(T * 9)); person(c, W * 0.17, 604, 100, { sil: '#0a0608', rim: '#ff9a5a', aF: 1.2, bend: 0.4, lean: -0.05 }); rect(c, -PAD, 604, W + 2 * PAD, 300, '#030304');
    } else {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#141a2c'], [0.55, '#5a5a78'], [0.75, '#d8b090'], [1, '#8a6a58']]); }); glow(c, W * 0.7, 440, 420, '#ffe8c0', 0.6); disc(c, W * 0.7, 430, 30, '#fff4dc');
      pl(c, S, 'd1', 0.25, function (c) { ridge(c, W, 520, 60, 2, '#a08478'); }); pl(c, S, 'clocks', 0.6, function (c) { ridge(c, W, 570, 46, 6, '#6a5458'); for (var i = 0; i < 24; i++) { var x = hash(i * 1.3) * W * 1.05, r = 12 + hash(i * 3) * 34, y = 566 + hash(i * 5) * 26; c.save(); c.beginPath(); c.rect(x - 90, 0, 180, y); c.clip(); c.translate(x, y - r * 0.35); c.rotate((hash(i * 7) - 0.5) * 1.1); clockFace(c, 0, 0, r, hash(i * 9) * 12, { bg: mix('#d8c0a0', '#6a5458', 0.35), fg: '#2c2028', rim: '#4a3a40' }); c.restore(); } });
      pl(c, S, 'gnd', 1, function (c) { ridge(c, W, 620, 40, 1.4, '#241c26'); }); x = W * 0.3 + par(S, 1); person(c, x, 598, 78, { sil: '#120e16', rim: '#ffe0b8', long: 1, lean: 0.14, aF: 0.95, bend: 0.5, hat: 'captain', beard: '#120e16', hold: function (c, hx, hy, u, K) { line(c, hx, hy, hx, hy + 0.9 * u, K('#120e16'), 0.1 * u); disc(c, hx, hy + 1.2 * u, 0.44 * u, K('#f0d8a0')); } }); for (i = 0; i < 60; i++) { c.fillStyle = 'rgba(255,230,190,0.55)'; c.fillRect((hash(i) * W + T * (30 + 50 * hash(i * 3))) % W, 440 + hash(i * 5) * 180 + sin(T + i) * 5, 7, 1.3); }
    }
  };

  // ------------------------------------------------------------------ an evening among friends: cards in the café
  function card(c, x, y, s, a, k) { c.save(); c.translate(x, y); c.rotate(a); rrect(c, -0.7 * s + 3, -s + 4, 1.4 * s, 2 * s, 0.14 * s, 'rgba(0,0,0,0.3)'); rrect(c, -0.7 * s, -s, 1.4 * s, 2 * s, 0.14 * s, '#f8f0dc'); if (k < 0) { rrect(c, -0.58 * s, -0.88 * s, 1.16 * s, 1.76 * s, 0.1 * s, '#7f9a80'); ring(c, 0, 0, 0.3 * s, '#f6f0dc', 0.06 * s); } else if (k === 0) gear(c, 0, 0, 0.44 * s, 10, 0.2, '#b8823a', '#f8f0dc'); else if (k === 1) jackfruit(c, 0, 0.08 * s, 0.42 * s); else if (k === 2) { oval(c, 0, 0, 0.46 * s, 0.2 * s, '#4a78a8'); poly(c, [0.36 * s, 0, 0.62 * s, -0.2 * s, 0.62 * s, 0.2 * s], '#4a78a8'); disc(c, -0.28 * s, -0.04 * s, 0.04 * s, '#ffffff'); } else cup(c, 0, 0.3 * s, 0.38 * s); c.restore(); }
  function cat(c, x, y, s, T, col) { oval(c, x, y - 0.9 * s, 0.75 * s, 0.95 * s, col); disc(c, x - 0.15 * s, y - 2.0 * s, 0.58 * s, col); poly(c, [x - 0.68 * s, y - 2.2 * s, x - 0.6 * s, y - 2.95 * s, x - 0.18 * s, y - 2.5 * s], col); poly(c, [x + 0.38 * s, y - 2.2 * s, x + 0.32 * s, y - 2.95 * s, x - 0.1 * s, y - 2.5 * s], col); curve(c, x + 0.6 * s, y - 0.3 * s, x + 1.6 * s, y - 0.3 * s, x + 1.4 * s, y - 1.3 * s + sin(T * 2) * 0.2 * s, col, 0.24 * s); var b = (T % 3.3) < 0.14 ? 0.1 : 1; oval(c, x - 0.38 * s, y - 2.03 * s, 0.11 * s, 0.15 * s * b, '#d8e04a'); oval(c, x + 0.06 * s, y - 2.03 * s, 0.11 * s, 0.15 * s * b, '#d8e04a'); rect(c, x - 0.4 * s, y - 2.12 * s, 0.04 * s, 0.18 * s * b, '#14100c'); rect(c, x + 0.04 * s, y - 2.12 * s, 0.04 * s, 0.18 * s * b, '#14100c'); poly(c, [x - 0.22 * s, y - 1.84 * s, x - 0.1 * s, y - 1.84 * s, x - 0.16 * s, y - 1.76 * s], '#d88a88'); }
  P.side_serata = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    if (n === 0 || n === 3) {
      pl(c, S, 'room', 0.35, function (c) { cafeRoom(c, W, 0.66); pool(c, W, W * 0.44, 400, W * 0.66, '#ffb050', 0.06, '#0a0604'); }); x = W * 0.44 + par(S, 0.8); lamp(c, x, 180, 48); shaft(c, x, 180, 58, x, 560, 660, '#ffb860', 0.22); var lg = n === 3 ? abs(sin(T * 8)) * 0.07 : 0;
      person(c, x - 92, 590, 270, { coat: '#2f7f8c', apron: '#eef3ee', dress: 1, hair: '#7a2f1c', hat: 'kerchief', hatCol: '#b98a4a', skin: '#cc9468', aF: 1.2, bend: 1.0, rim: '#ffd9a0', lean: -lg }); person(c, x + 88, 590, 280, as(GUZE, { face: -1, aF: 1.2, bend: 1.0, rim: '#ffd9a0', rimX: -1, lean: -lg })); person(c, x - 262, 672, 360, as(CORS, { sit: 1, aF: n === 3 ? 2.4 : 1.25, bend: 0.8, rim: '#ffd9a0', lean: -lg })); person(c, x + 262, 672, 360, as(PESC, { sit: 1, face: -1, aF: 1.25, bend: 0.9, rim: '#ffd9a0', rimX: -1, lean: -lg }));
      rrect(c, x - 230, 566, 460, 26, 12, '#9a6a3c'); rrect(c, x - 230, 588, 460, 14, 8, '#4a2c18'); rect(c, x - 26, 600, 52, 90, '#3a2214'); for (i = 0; i < 4; i++) { c.save(); c.translate(x - 48 + i * 32, 572); c.scale(1, 0.42); card(c, 0, 0, 20, (i - 1.5) * 0.3, i); c.restore(); } [-170, 150].forEach(function (q, k) { cup(c, x + q, 574, 15); steam(c, S, x + q, 556, 13, 4, 0.3); }); cat(c, W * 0.75, 446, 24, T, '#2a2420'); cup(c, W * 0.9, 442, 15); motes(c, S, 26, '#ffd9a0', 0.45, 100, 560); pl(c, S, 'near', 1.8, function (c) { for (var i = 0; i < 9; i++) oval(c, W * 0.97 + (hash(i) - 0.5) * 60, 90 + i * 48, 34, 15, '#0c120c', hash(i * 3) * 2); });
    } else if (n === 1) {
      pl(c, S, 'bg', 0.3, function (c) { cafeRoom(c, W, 0.5); dark(c, W, 0.5, '#140a06'); for (var i = 0; i < 9; i++) glow(c, hash(i) * W, 90 + hash(i * 3) * 280, 50 + 50 * hash(i), '#ffc070', 0.26); }); table(c, W, 560, '#8a5a30'); var tr = 0.012 * sin(T * 6); hand(c, W * 0.4 - 170, 590, 96, -0.42, '#cc9468', '#2f7f8c', { curl: 1 }); for (i = 0; i < 4; i++) card(c, W * 0.4 + (i - 1.5) * 74, 372 + abs(i - 1.5) * 16, 108, (i - 1.5) * 0.17 + tr, i); cat(c, W * 0.8, 566, 96, T, '#2a2420'); glow(c, W * 0.62, 200, 300, '#ffc070', 0.3);
    } else {
      pl(c, S, 'bg', 0.3, function (c) { cafeRoom(c, W, 0.52); dark(c, W, 0.36, '#1a0c06'); }); glow(c, W * 0.86, 240, 420, '#ffb860', 0.4); bust(c, W * 0.42, 344, 168, { id: 'corsaro', face: 1, lx: 1, skin: '#b98560', hat: 'kerchief', hatCol: '#b4542a', hair: '#2a211d', coat: '#5a4238', mood: feel(t, [0, 'happy', 1.15]), lookX: 1.6, lookY: 0, blink: (T % 2.8) < 0.12, rim: '#ffd9a0' }); for (i = 0; i < 3; i++) card(c, W * 0.7 + i * 44, 540 + abs(i - 1) * 10, 72, (i - 1) * 0.2, -1);
    }
  };

  // ------------------------------------------------------------------ bonus boss: Aaron, the driving instructor
  var AAR = { coat: '#dcd632', vest: 1, legs: '#4a4a52', hat: 'cap', hatCol: '#2f4d5e', skin: '#d8a07c', hair: '#a8a49c', stache: '#a8a49c' };
  var AARF = { id: 'aaron', skin: '#d8a07c', hat: 'cap', hatCol: '#2f4d5e', hair: '#a8a49c', stache: '#b4b0a8', coat: '#dcd632', browCol: '#a8a49c', age: 1 };
  function clip(c, hx, hy, u, K) { rrect(c, hx - 0.1 * u, hy - 1.3 * u, 1.15 * u, 1.55 * u, 2, K('#6a4424')); rect(c, hx + 0.04 * u, hy - 1.1 * u, 0.88 * u, 1.25 * u, K('#f8f4e8')); rect(c, hx + 0.26 * u, hy - 1.42 * u, 0.44 * u, 0.24 * u, K('#9a9a9e')); }
  function cone(c, x, y, s) { oval(c, x, y, s * 0.62, s * 0.12, 'rgba(0,0,0,0.25)'); rrect(c, x - s * 0.55, y - s * 0.12, s * 1.1, s * 0.14, 2, '#c8501c'); poly(c, [x - s * 0.4, y - s * 0.1, x + s * 0.4, y - s * 0.1, x + s * 0.08, y - s * 1.3, x - s * 0.08, y - s * 1.3], '#f0702a'); poly(c, [x - s * 0.28, y - s * 0.5, x + s * 0.28, y - s * 0.5, x + s * 0.19, y - s * 0.82, x - s * 0.19, y - s * 0.82], '#fbf4e6'); }
  function schoolCar(c, x, y, s, T, o) {                                        // y = road, s = wheel radius; front to the left (o.face 1) or right (-1)
    o = o || {}; c.save(); c.translate(x, y); c.scale(o.face || 1, 1); var b = o.idle ? sin(T * 22) * s * 0.02 : 0; oval(c, 0, 0, 5 * s, 0.4 * s, 'rgba(0,0,0,0.28)');
    c.fillStyle = vgrad(c, -4.4 * s, -0.6 * s, [[0, '#fff0cc'], [0.36, '#fff0cc'], [0.37, '#eadcb8'], [0.66, '#eadcb8'], [0.67, '#c09a88'], [0.88, '#c09a88'], [0.89, '#8a6478'], [1, '#8a6478']]); c.beginPath(); c.moveTo(-4.5 * s, -0.7 * s + b); c.lineTo(-4.6 * s, -2.1 * s + b); c.quadraticCurveTo(-4.4 * s, -2.7 * s + b, -2.7 * s, -2.8 * s + b); c.lineTo(-1.6 * s, -4.3 * s + b); c.lineTo(2.2 * s, -4.4 * s + b); c.quadraticCurveTo(3.4 * s, -4.2 * s + b, 3.7 * s, -2.8 * s + b); c.lineTo(4.4 * s, -2.5 * s + b); c.lineTo(4.5 * s, -0.7 * s + b); c.closePath(); c.fill();
    poly(c, [-2.2 * s, -2.8 * s + b, -1.35 * s, -4.0 * s + b, 0.2 * s, -4.05 * s + b, 0.2 * s, -2.8 * s + b], '#3a5468'); poly(c, [0.5 * s, -2.8 * s + b, 0.5 * s, -4.06 * s + b, 2.1 * s, -4.08 * s + b, 3.1 * s, -2.8 * s + b], '#3a5468'); rect(c, -4.5 * s, -1.75 * s + b, 9 * s, 0.34 * s, '#c8372d'); line(c, 0.35 * s, -2.8 * s + b, 0.35 * s, -0.9 * s + b, 'rgba(60,40,20,0.35)', 0.06 * s); oval(c, 1.8 * s, -1.2 * s + b, 0.7 * s, 0.26 * s, 'rgba(80,60,40,0.3)', 0.3); disc(c, -4.35 * s, -1.95 * s + b, 0.34 * s, '#fff4c8');
    rrect(c, -0.9 * s, -5.6 * s + b, 2.4 * s, 1.15 * s, 0.2 * s, '#2f4d5e'); rrect(c, -0.72 * s, -5.45 * s + b, 2.04 * s, 0.85 * s, 0.12 * s, '#f8f4e8'); c.save(); c.translate(0.3 * s, -4.78 * s + b); c.scale(o.face || 1, 1); c.fillStyle = '#c8372d'; c.font = '700 ' + (0.8 * s).toFixed(1) + 'px sans-serif'; c.textAlign = 'center'; c.fillText('L', 0, 0); c.textAlign = 'left'; c.restore();
    wheelS(c, -2.8 * s, -0.95 * s, 0.95 * s, -(o.roll || 0), '#17130f', '#b8b8b4'); wheelS(c, 2.7 * s, -0.95 * s, 0.95 * s, -(o.roll || 0), '#17130f', '#b8b8b4'); c.restore();
  }
  function cheese(c, x, y, s) {      // a wedge with rind, holes with depth, strokes along the cut
    function T(q, f, sd, k) { tone(c, scale(q, s), f, 0.012 * s * (k || 1), sd); } var i;
    c.save(); c.translate(x, y); T([-1.02, 0.03, 1.08, 0.03, 1.2, -0.02, 0.2, -0.05], 'rgba(30,10,24,0.45)', 1); T([-1, -0.75, -0.96, 0, 1, 0, 1, -0.55], '#d8942a', 2); T([-1, -0.75, -0.98, -0.3, -0.2, -0.24, 0.98, -0.2, 1, -0.55], '#f0b43a', 3); T([-0.9, -0.7, -0.3, -0.64, -0.36, -0.42, -0.86, -0.46], '#ffcf5c', 4); T([0.34, -0.6, 0.98, -0.53, 0.98, -0.3, 0.5, -0.36], '#ffc850', 5);
    T([-1, -0.75, 0.2, -1.0, 1, -0.55], '#ffdc78', 6); T([-0.5, -0.8, 0.2, -0.98, 0.66, -0.72, 0.1, -0.7], '#fff0ac', 7); T([0.2, -1.0, 1, -0.55, 0.98, -0.5, 0.16, -0.94], '#b86c24', 8); T([-1, -0.12, 1, -0.1, 1, 0, -0.96, 0], '#a8641c', 9);
    [[-0.4, -0.32, 0.15], [0.3, -0.24, 0.1], [0.64, -0.4, 0.075], [-0.74, -0.52, 0.07], [0.02, -0.5, 0.06]].forEach(function (q, k) { var p = [], r = [], j; for (j = 0; j < 9; j++) { var an = j / 9 * TAU, w = 0.9 + 0.2 * hash(k * 9 + j); p.push(q[0] + cos(an) * q[2] * w, q[1] + sin(an) * q[2] * 0.92 * w); r.push(q[0] + 0.02 + cos(an) * q[2] * 0.7 * w, q[1] + 0.03 + sin(an) * q[2] * 0.62 * w); } T(p, '#8a4a18', 20 + k); T(r, '#c07c24', 30 + k); leaf(c, (q[0] - q[2] * 0.7) * s, (q[1] + q[2] * 0.7) * s, (q[0] + q[2] * 0.8) * s, (q[1] + q[2] * 0.6) * s, 0.016 * s, 0.25, '#ffe49a'); });
    for (i = 0; i < 22; i++) leaf(c, (-0.92 + 1.7 * hash(i)) * s, (-0.62 + 0.52 * hash(i * 3)) * s, (-0.76 + 1.7 * hash(i)) * s, (-0.61 + 0.52 * hash(i * 3)) * s, 0.012 * s, 0.1, i % 3 ? 'rgba(255,226,130,0.6)' : 'rgba(150,84,24,0.55)'); leaf(c, -0.98 * s, -0.74 * s, 0.98 * s, -0.55 * s, 0.014 * s, 0.01, '#fff4c0'); c.restore();
  }
  // the goat as a head and shoulders in planes; (x, y) = middle of the face, looks to the right (face -1: left). o: chew 0..1 phase, ate 0..1 of the paper is gone
  function goatHead(c, x, y, s, o) {
    var W0 = '#e9dfd0', sh = '#8f7c92', dp = '#5a4668', li = '#fff8e8', F = o.face || 1, ch = sin(o.chew || 0), bx = scale([-2.0, -2.0, 2.0, 2.95], s), i; function T(cc, p, f, sd, k) { tone(cc, scale(p, s), f, 0.018 * s * (k || 1), sd); } function L(cc, a, b, d, e, w, k, f) { leaf(cc, a * s, b * s, d * s, e * s, w * s, k, f); }
    c.save(); c.translate(x, y); c.scale(F, 1);
    layer(c, 'goatb' + F, bx, function (cc) {
      var i, a; T(cc, [-1.7, 2.95, -1.5, 1.6, -1.0, 0.9, -0.66, 0.0, 0.2, 0.2, 0.36, 1.0, 0.8, 1.7, 0.96, 2.95], W0, 1, 1.6); T(cc, [-1.7, 2.95, -1.5, 1.6, -1.0, 0.9, -0.66, 0.0, -0.36, 0.3, -0.6, 1.2, -0.9, 2.0, -0.8, 2.95], sh, 2, 2); T(cc, [-1.7, 2.95, -1.5, 1.6, -1.16, 1.2, -1.3, 2.0, -1.24, 2.95], dp, 3, 2); T(cc, [-0.3, 0.4, 0.2, 0.3, 0.32, 1.0, -0.1, 1.1], '#b8a6b0', 4, 2);
      for (i = 0; i < 46; i++) { a = hash(i * 1.7); var b = hash(i * 3.1); L(cc, -1.3 + 1.9 * a, 0.7 + 1.9 * b, -1.36 + 1.96 * a, 1.0 + 1.9 * b, 0.03, 0.16, a > 0.5 ? (i % 2 ? li : '#c8b8b4') : (i % 2 ? '#a894a6' : dp)); }
      [[-0.42, -0.66, 0], [-0.08, -0.74, 1]].forEach(function (h) { var j, n = 9; for (j = 0; j < n; j++) { var u = j / n, ax = h[0] - 0.92 * Math.pow(u, 1.3), ay = h[1] - 1.05 * sin(u * 2.1), w = 0.15 * (1 - u * 0.75); L(cc, ax + 0.06, ay + 0.1, ax - 0.1, ay - 0.13, w, 0.12, h[2] ? (j % 2 ? '#8a7058' : '#b8987a') : (j % 2 ? '#4a3644' : '#6a5258')); L(cc, ax + 0.1, ay + 0.02, ax + 0.02, ay - 0.1, w * 0.24, 0, h[2] ? '#ecd2a8' : '#8a7078'); } });
    }, { size: 0.5, n: 0.7, dir: 1.3 });
    c.save(); c.rotate(0.05 + 0.02 * ch);
    // paper in the mouth, then the lower jaw, then the head over both
    if (o.ate < 1) { c.save(); c.translate(1.02 * s, 0.52 * s); c.rotate(0.25 + 0.1 * ch); rect(c, -0.1 * s, -0.12 * s, 0.86 * s * (1 - o.ate) + 0.06 * s, 0.94 * s, 'rgba(40,20,30,0.3)'); T(c, [-0.12, -0.16, 0.8 * (1 - o.ate) + 0.02, -0.12, 0.76 * (1 - o.ate), 0.2, 0.84 * (1 - o.ate), 0.44, 0.78 * (1 - o.ate), 0.78, -0.1, 0.74], '#f4e8cc', 8); if (o.ate < 0.5) { line(c, 0.12 * s, 0.14 * s, 0.48 * s, 0.54 * s, '#c8261c', 0.08 * s); line(c, 0.48 * s, 0.14 * s, 0.12 * s, 0.54 * s, '#c8261c', 0.08 * s); } c.restore(); }
    c.save(); c.translate(0.05 * ch * s, (0.03 + 0.05 * ch) * s); T(c, [0.1, 0.36, 0.98, 0.52, 1.02, 0.66, 0.8, 0.78, 0.36, 0.72, 0.06, 0.56], '#c0aeb0', 9); T(c, [0.3, 0.58, 0.9, 0.66, 0.8, 0.78, 0.36, 0.72], sh, 10); for (i = 0; i < 7; i++) L(c, 0.4 + i * 0.05, 0.7, 0.34 + i * 0.06, 1.24 + 0.1 * hash(i), 0.035, 0.12, i % 2 ? '#d8ccc0' : '#8f7c92'); c.restore();
    layer(c, 'goath' + F, bx, function (cc) {
      var i, a, b; T(cc, [-0.66, 0.1, -0.7, -0.4, -0.36, -0.76, 0.1, -0.74, 0.46, -0.46, 0.86, 0.0, 1.16, 0.22, 1.2, 0.44, 1.0, 0.58, 0.4, 0.5, -0.2, 0.46], W0, 11, 1.4); T(cc, [-0.66, 0.1, -0.7, -0.4, -0.44, -0.68, -0.4, -0.2, -0.26, 0.14, 0.2, 0.34, 1.0, 0.5, 1.0, 0.58, 0.4, 0.5, -0.2, 0.46], sh, 12, 1.6); T(cc, [-0.62, 0.12, -0.36, 0.14, 0.0, 0.36, 0.3, 0.48, -0.2, 0.46], dp, 13, 1.4); T(cc, [0.12, -0.7, 0.46, -0.46, 0.86, 0.0, 1.14, 0.2, 0.8, 0.12, 0.42, -0.2, 0.14, -0.4], li, 14, 1.2); T(cc, [-0.3, -0.7, 0.08, -0.72, 0.1, -0.44, -0.24, -0.4], '#f6ecdc', 15, 1.4); T(cc, [0.9, 0.16, 1.18, 0.26, 1.18, 0.44, 0.98, 0.42], '#c88a88', 16); T(cc, [0.98, 0.24, 1.1, 0.26, 1.08, 0.34, 0.98, 0.32], '#3a1c2c', 17, 0.6); L(cc, 0.42, 0.44, 1.1, 0.5, 0.02, 0.12, '#3a1c2c');
      T(cc, [-0.6, -0.34, -1.0, -0.36, -1.44, -0.1, -1.36, 0.12, -0.98, 0.12, -0.6, -0.04], '#b8a4ac', 18, 1.4); T(cc, [-0.7, -0.24, -1.0, -0.26, -1.32, -0.04, -1.0, 0.02, -0.7, -0.08], '#d89a94', 19, 1.2);
      for (i = 0; i < 90; i++) { a = -0.6 + 1.6 * hash(i * 1.3); b = -0.66 + 1.04 * hash(i * 2.9); if (b < -0.74 + max(0, a - 0.1) * 0.9 || b > 0.46) continue; L(cc, a, b, a + 0.12, b + 0.08 + 0.04 * hash(i), 0.013, 0.12, b < a * 0.5 - 0.2 ? (i % 2 ? '#fffdf4' : '#d8c8bc') : (i % 2 ? '#a894a6' : '#c4b2b8')); } for (i = 0; i < 9; i++) L(cc, -0.3 + i * 0.05, -0.76, -0.2 + i * 0.06, -0.44 + 0.06 * hash(i), 0.03, 0.16, i % 2 ? li : '#c8b8b4'); L(cc, 0.16, -0.72, 0.84, -0.02, 0.022, -0.05, '#fff8dc');
    }, { size: 0.42, n: 0.6, dir: 0.7, fine: 1 });
    T(c, [0.02, -0.3, 0.18, -0.42, 0.36, -0.36, 0.44, -0.24, 0.28, -0.16, 0.08, -0.18], '#4a3050', 20, 0.8); T(c, [0.07, -0.28, 0.19, -0.37, 0.33, -0.33, 0.39, -0.25, 0.27, -0.19, 0.11, -0.2], '#e0a83a', 21, 0.6); rrect(c, 0.13 * s, -0.31 * s, 0.2 * s, 0.055 * s, 0.02 * s, '#1c0c18'); oval(c, 0.31 * s, -0.32 * s, 0.024 * s, 0.018 * s, '#fffbe8'); if (o.lid) T(c, [0.02, -0.3, 0.18, -0.43, 0.38, -0.37, 0.44, -0.26, 0.3, -0.28, 0.12, -0.28], '#a894a6', 22, 0.6); L(c, 0.02, -0.29, 0.44, -0.25, 0.022, 0.32, '#2c1830');
    c.restore(); c.restore();
  }
  function goat(c, x, y, s, T) { var W2 = '#f4ead8'; [-0.7, 0.7].forEach(function (q) { line(c, x + q * s, y - 1.2 * s, x + q * s, y, '#d8cab2', 0.2 * s); }); blob(c, x, y - 1.5 * s, 1.15 * s, 0.6 * s, W2, 3, 0, -1); line(c, x - 0.9 * s, y - 1.7 * s, x - 1.3 * s, y - 2.5 * s, W2, 0.42 * s); blob(c, x - 1.55 * s, y - 2.7 * s, 0.5 * s, 0.3 * s, W2, 6, -0.35, -1); curve(c, x - 1.35 * s, y - 2.9 * s, x - 1.2 * s, y - 3.4 * s, x - 0.8 * s, y - 3.4 * s, '#7a6a58', 0.12 * s); disc(c, x - 1.6 * s, y - 2.78 * s, 0.07 * s, '#1c1410'); rrect(c, x - 0.45 * s, y - 1.95 * s, 0.9 * s, 0.8 * s, 0.08 * s, '#ffffff'); c.fillStyle = '#c8372d'; c.font = '700 ' + (0.7 * s).toFixed(1) + 'px sans-serif'; c.textAlign = 'center'; c.fillText('L', x, y - 1.3 * s); c.textAlign = 'left'; }
  function mouse(c, x, y, h, T, o) {                                            // giant mouse, looks to the left; y = ground
    o = o || {}; var u = h / 10, F = '#6e6a70', D = '#4c484e', i, br = sin(T * 3) * 0.12 * u, eye = o.eye == null ? 1 : o.eye; curve(c, x + 3.4 * u, y - 0.8 * u, x + 8 * u, y + 0.4 * u, x + 8.6 * u, y - 3 * u + sin(T * 2) * u * 0.6, '#c89088', 0.5 * u);
    blob(c, x + 0.6 * u, y - 3.6 * u, 3.9 * u, 3.7 * u + br, F, 3, 0, -1); for (i = 0; i < 26; i++) { var a = PI + i / 25 * PI; line(c, x + 0.6 * u + cos(a) * 3.7 * u, y - 3.6 * u + sin(a) * 3.5 * u, x + 0.6 * u + cos(a - 0.08) * 4.3 * u, y - 3.6 * u + sin(a - 0.08) * 4.1 * u, i % 2 ? F : D, 0.34 * u); } oval(c, x - 0.4 * u, y - 2.8 * u, 2.3 * u, 2.5 * u, '#8a868a');
    poly(c, [x - 0.6 * u, y - 6.6 * u, x + 3.6 * u, y - 5.8 * u, x + 4.3 * u, y - 2.6 * u, x + 1.6 * u, y - 1.6 * u, x + 1.9 * u, y - 4.2 * u], '#dcd632'); poly(c, [x + 1.9 * u, y - 4.2 * u, x + 4.4 * u, y - 4.0 * u, x + 4.4 * u, y - 3.5 * u, x + 1.8 * u, y - 3.7 * u], '#f4f6f0'); oval(c, x - 1.4 * u, y - 0.4 * u, 1.5 * u, 0.5 * u, '#c89088'); oval(c, x + 2.6 * u, y - 0.4 * u, 1.7 * u, 0.55 * u, '#c89088');
    disc(c, x + 0.5 * u, y - 9.0 * u, 1.75 * u, D); disc(c, x + 0.4 * u, y - 8.9 * u, 1.25 * u, '#c89088'); disc(c, x - 2.4 * u, y - 9.3 * u, 1.55 * u, F); disc(c, x - 2.5 * u, y - 9.2 * u, 1.05 * u, '#d8a098'); oval(c, x - 1.6 * u, y - 6.9 * u, 2.4 * u, 1.9 * u, F); poly(c, [x - 2.6 * u, y - 8.3 * u, x - 6 * u, y - 6.1 * u, x - 2.2 * u, y - 5.2 * u], F); disc(c, x - 5.9 * u, y - 6.15 * u + sin(T * 14) * 0.06 * u, 0.42 * u, '#e08a88');
    for (i = 0; i < 4; i++) line(c, x - 5 * u, y - 5.9 * u + i * 0.12 * u, x - 7.4 * u, y - 7.0 * u + i * 0.75 * u + sin(T * 9 + i) * 0.12 * u, '#d8d4cc', max(1, 0.07 * u)); rrect(c, x - 5.2 * u, y - 5.7 * u, 0.42 * u, 0.9 * u, 0.1 * u, '#f8f4e8'); rrect(c, x - 4.7 * u, y - 5.7 * u, 0.42 * u, 0.85 * u, 0.1 * u, '#f8f4e8'); oval(c, x - 4.5 * u, y - 6.0 * u, 1.0 * u, 0.28 * u, '#b4b0a8', -0.35);
    [[-3.2, -7.35, 0.42], [-1.5, -7.3, 0.46]].forEach(function (q) { disc(c, x + q[0] * u, y + q[1] * u, q[2] * u, eye > 0.3 ? '#ff2a18' : '#1c1814'); disc(c, x + (q[0] - 0.1) * u, y + (q[1] - 0.12) * u, 0.13 * u, '#fff0e0'); glow(c, x + q[0] * u, y + q[1] * u, 2.2 * u, '#ff2a18', 0.8 * eye); }); rrect(c, x - 2.5 * u, y - 9.4 * u, 2.3 * u, 0.75 * u, 0.3 * u, '#2f4d5e'); rect(c, x - 3.5 * u, y - 8.8 * u, 1.6 * u, 0.24 * u, '#1f3444');
  }
  function roadside(c, W, dusk) { full(c, W, dusk ? [[0, '#3a4668'], [0.5, '#c87a5a'], [0.74, '#ffc88a'], [1, '#6a4a3a']] : [[0, '#5a98c0'], [0.55, '#cfe0dc'], [0.75, '#f4e0b8'], [1, '#c8a070']]); ridge(c, W, 486, 50, 3, dusk ? '#8a5a50' : '#d0b488'); poly(c, [W * 0.55, 500, W * 0.62, 400, W * 0.95, 392, W * 1.0, 500], dusk ? '#7a4a44' : '#c4a274'); village(c, W * 0.62, 404, W * 0.32, 15, dusk ? '#6a403c' : '#b8946a', { h: 46 }); church(c, W * 0.78, 396, 25, dusk ? '#6a403c' : '#b8946a'); rect(c, -PAD, 520, W + 2 * PAD, 400, vgrad(c, 520, 660, [[0, '#6a6660'], [1, '#2c2a2a']])); rect(c, -PAD, 506, W + 2 * PAD, 16, '#d8c8a8'); rect(c, -PAD, 519, W + 2 * PAD, 4, '#8a7a60'); for (var i = -2; i < 14; i++) poly(c, [i * 130, 566, i * 130 + 70, 566, i * 130 + 64, 574, i * 130 - 8, 574], '#f0e8d0'); }
  // the very figure of the ride (boss-art.js), m = pixels per metre, looks to the left; false → own drawing
  var ACTOR = { type: 'boss_aaron', boss: true, x: 0, y: 0, dir: -1, hpMax: 100, phases: 3, def: {}, seq: 0, atk: null };
  function realAaron(c, x, y, m, T, form, st) {
    var B = RB.bossArt; if (!B || !B.draw || !B.covers || !B.covers('boss_aaron')) return false;
    ACTOR.hp = st === 'stun' ? 24 : 100; ACTOR.phase = form === 'maus' ? 2 : 1; ACTOR.form = form; ACTOR.morph = form === 'maus' ? 1 : 0; ACTOR.st = st || 'idle'; ACTOR.tm = 1; ACTOR.wheel = 0; ACTOR.grounded = true;
    c.save(); c.translate(x, y); c.scale(m, -m); var ok; try { ok = B.draw(c, ACTOR, { t: T + 3, ppm: m, dpr: 1, na: null, wu: 0, px: -11, py: 0, cue: 0 }) !== false; } catch (e) { ok = false; } c.restore(); return ok;
  }
  P.side_aaron = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x;
    if (n === 0) {
      pl(c, S, 'road', 0.4, function (c) { roadside(c, W); }); glow(c, W * 0.2, 190, 360, '#fff8d8', 0.6); mist(c, S, 200, 60, '#ffffff', 0.35, 6, 4); if (!realAaron(c, W * 0.7 + par(S, 0.7), 566, 34, T, 'auto')) { schoolCar(c, W * 0.68 + par(S, 0.7), 566, 17, T, { idle: 1 }); person(c, W * 0.565 + par(S, 0.7), 562, 54, as(AAR, { face: -1, aF: 1.2, hold: clip })); } [['bun', '#6a4684'], ['cap', '#3f6f8f'], ['kerchief', '#6a2a22'], ['captain', '#2c3a52'], ['bun', '#7a5a3a'], ['cap', '#5a6a3a']].forEach(function (q, k) { person(c, W * (0.5 - k * 0.042) + par(S, 0.7), 562, 47 + hash(k) * 7, { coat: q[1], hat: q[0], hatCol: k === 1 ? '#c8372d' : '#8a2c22', dress: k % 3 === 0, hair: k ? '#4a3020' : '#d8d4cc', legs: '#3a342e', aF: 0.2 }); }); goat(c, W * 0.225 + par(S, 0.7), 562, 14, T);
      bike(c, lerp(-60, W * 0.1, part(t, 0, 0.9)), 604, 11, T * 5, { time: T, rim: '#fff4d8' }); for (i = 0; i < 9; i++) cone(c, W * 0.1 + i * W * 0.1 + par(S, 1), 608, 20); pl(c, S, 'near', 2, function (c) { line(c, W * 0.95, H + 80, W * 0.95, 150, '#1c1a1e', 16); rrect(c, W * 0.95 - 30, 130, 60, 156, 12, '#141216'); }); [0, 1, 2].forEach(function (k) { var on = floor(T * 0.8) % 3 === k, tx = W * 0.95 + par(S, 2), ty = 160 + k * 48, col = ['#ff3a2a', '#ffc02a', '#4ae06a'][k]; disc(c, tx, ty, 17, on ? col : mix(col, '#141216', 0.78)); if (on) glow(c, tx, ty, 70, col, 0.7); });
    } else if (n === 1) {
      pl(c, S, 'road', 0.3, function (c) { roadside(c, W); dark(c, W, 0.12, '#fff0d0'); }); var hit = [0.12, 0.36, 0.6], who = t < 0.28 ? 0 : (t < 0.52 ? 1 : 2), at = [W * 0.43, W * 0.645, W * 0.8], dy = [476, 480, 520];
      function sheet(k, rot) { var a = clamp((t - hit[k]) / 0.05, 0, 1); if (a <= 0) return; c.save(); c.translate(at[k], dy[k] + 62); c.rotate(rot); c.scale(1.4 - 0.4 * a, 1.4 - 0.4 * a); rect(c, -40, -48, 88, 112, 'rgba(50,20,40,0.4)'); tone(c, [-46, -54, 42, -50, 44, 60, -42, 58], '#f4e8cc', 2, k); tone(c, [-46, -54, 0, -52, -20, 58, -42, 58], '#d8c4a8', 2, k + 4); for (var j = 0; j < 3; j++) leaf(c, -34, -40 + j * 12, 24 - j * 9, -39 + j * 12, 2.4, 0.03, '#8a7460'); leaf(c, -26, -4, 28, 46, 7, 0.08, '#c8261c'); leaf(c, 28, -6, -24, 46, 7, 0.08, '#a81c18'); c.restore(); }
      bust(c, W * 0.645, 318, 112, as(GUZF, { face: -1, lookX: 1.6, lookY: t > hit[1] ? 1.6 : 0.2, down: 0.5 * part(t, 0.38, 0.5), mood: feel(t, [0, 'worried', 0.8], [0.36, 'sad', 1]), rim: '#fff4d8', blink: t > 0.35 && t < 0.38 })); sheet(1, -0.06);
      bust(c, W * 0.43, 346, 102, as(NONNAF, { face: -1, lookX: 1.8, mood: feel(t, [0, 'happy', 0.8], [0.24, 'angry', 1.1]), open: t > 0.3 && t < 0.5 ? 0.2 + 0.4 * abs(sin(T * 9)) : 0, rim: '#fff4d8' })); sheet(0, 0.05);
      goatHead(c, W * 0.9, 340, 104, { face: -1, chew: T * (t > hit[2] ? 9 : 2.4), ate: t < hit[2] ? 1 : part(t, 0.7, 0.96), lid: t > 0.9 && t < 0.94 });      // the goat simply eats its exam
      bust(c, W * 0.14, 330, 110, as(AARF, { face: 1, lookX: 1.7, lookY: 0.5, mood: feel(t, [0, 'determined', 1]), rim: '#fff4d8' }));
      var ds = abs(t - hit[who]), px = lerp(at[who] - 60, W * 0.27, clamp(ds / 0.1, 0, 1)), py = lerp(dy[who] + 40, 500, clamp(ds / 0.1, 0, 1)); if (who < 2 || t < 0.72) { tone(c, [px + 34, py - 58, px + 58, py - 58, px + 62, py - 6, px + 78, py + 2, px + 78, py + 22, px + 14, py + 22, px + 14, py + 2, px + 30, py - 6], '#7a3a24', 2, 3); tone(c, [px + 50, py - 58, px + 58, py - 58, px + 62, py - 6, px + 78, py + 2, px + 78, py + 14, px + 52, py + 10], '#c8764a', 2, 4); rect(c, px + 12, py + 18, 68, 7, '#a81c18'); var ax = W * 0.14 + 84, ay = 566, hx = px - 22, hy = py + 6, an = Math.atan2(hy - ay, hx - ax), ex = hx - cos(an) * 60, ey = hy - sin(an) * 60; if (hx - ax > 150) { tone(c, [ax, ay - 52, ex, ey - 32, ex, ey + 34, ax, ay + 62], shade('#dcd632', 0.3), 3, 6); tone(c, [ax, ay - 52, ex, ey - 32, ex, ey - 8, ax, ay - 8], '#e6e23a', 3, 7); for (i = 0; i < 6; i++) { var fu = 0.15 + i * 0.14; leaf(c, lerp(ax, ex, fu), lerp(ay, ey, fu) - 34, lerp(ax, ex, fu) + 16, lerp(ay, ey, fu) + 34, 2.6, 0.14, 'rgba(60,40,20,0.5)'); } } hand(c, hx, hy, 46, an, '#d8a07c', '#dcd632', { curl: 1 }); }
    } else if (n === 2 || n === 4) {
      pl(c, S, 'bg', 0.2, function (c) { roadside(c, W, n === 4); c.save(); dark(c, W, n === 4 ? 0.3 : 0.1, n === 4 ? '#1a0c10' : '#fff0d0'); c.restore(); }); if (n === 4 && realAaron(c, W * 0.56 + 26 * (1 - part(t, 0, 0.5)), 612, 104, T, 'auto')) { for (i = 0; i < 4; i++) cone(c, W * 0.1 + i * 66, 616, 40); return; } if (n === 4) { schoolCar(c, W * 0.74, 640, 62, T, { idle: 1 }); glow(c, W * 0.74 - 270, 520, 260, '#fff0b0', 0.7); for (i = 0; i < 6; i++) { var z = (T * 0.8 + i / 6) % 1; glow(c, W * 0.74 + 300 + z * 160, 610 - z * 60, 30 + z * 70, '#d8ccc0', 0.5 * (1 - z), false); } }
      var sc = n === 2 ? 178 : 150, bx = n === 2 ? W * 0.4 : W * 0.29, ang = n === 2 ? sin(T * 9) * 3 * (t < 0.7 ? 1 : 0) : 0; bust(c, bx + ang, 356, sc, as(AARF, { face: 1, lx: 1, lookX: 1.6, mood: feel(t, [0, 'angry', 1.1]), open: t < 0.75 ? 0.2 + 0.7 * abs(sin(T * 8)) : 0, rim: n === 4 ? '#ffb070' : '#fff4d8' })); rect(c, bx - 0.95 * sc, 356 + 1.95 * sc, 1.9 * sc, 0.2 * sc, '#f4f6f0'); line(c, bx - 0.5 * sc, 356 + 1.12 * sc, bx, 356 + 1.7 * sc, '#c8372d', 6); line(c, bx + 0.5 * sc, 356 + 1.12 * sc, bx, 356 + 1.7 * sc, '#c8372d', 6); rrect(c, bx - 20, 356 + 1.62 * sc, 40, 24, 10, '#c8ccd0');
      if (n === 2) { hand(c, W * 0.72, 600, 62, -1.5 + 0.1 * sin(T * 9), '#d8a07c', '#dcd632', {}); } else for (i = 0; i < 4; i++) cone(c, W * 0.5 + i * 60, 612, 34);
    } else if (n === 3) {
      pl(c, S, 'bg', 0.25, function (c) { full(c, W, [[0, '#2c2018'], [0.6, '#6a4a2c'], [1, '#2c1c12']]); for (var i = 0; i < 8; i++) glow(c, hash(i) * W, 100 + hash(i * 3) * 300, 60, '#ffd090', 0.22); }); glow(c, W * 0.7, 480, 330, '#ffd050', 0.45); table(c, W, 548, '#6a4a2c'); var grab = part(t, 0.42, 0.6), pull = part(t, 0.68, 0.86); cheese(c, W * 0.72 - pull * W * 0.26, 590, 92); hand(c, W * 0.72 - 250 - (1 - grab) * 150 - pull * W * 0.26, 560, 62, 0.06, '#d8a07c', '#dcd632', { curl: 1 });
      bust(c, W * 0.27, 318, 138, as(AARF, { face: 1, lx: 1, down: 0.7, lookX: t < 0.4 ? (sin(T * 3) > 0 ? 2 : -3) : 1.6, lookY: t < 0.4 ? 0 : 1.4, mood: feel(t, [0, 'thinking', 0.8], [0.36, 'sly', 1]), rim: '#ffd070' })); var tw = max(0, sin(T * 12)) * 5; line(c, W * 0.27 + 60, 378, W * 0.27 + 150, 366 - tw, '#d8d4cc', 2); line(c, W * 0.27 + 60, 386, W * 0.27 + 150, 390 + tw, '#d8d4cc', 2);
    } else if (n === 5) {
      pl(c, S, 'road', 0.3, function (c) { roadside(c, W, 1); }); glow(c, W * 0.6, 430, 460, '#ff8a4a', 0.4); var k = part(t, 0.12, 0.85), h = lerp(430, 84, k), wob = 1 + 0.07 * sin(T * 24) * (1 - k); x = W * 0.6 + sin(t * 26) * 60 * (1 - k) * part(t, 0.05, 0.2); c.save(); c.translate(x, 600); c.scale(wob, 2 - wob); if (!realAaron(c, 0, 0, h / 6.6, T, 'maus')) mouse(c, 0, 0, h, T, { eye: 1 - k }); c.restore(); for (i = 0; i < 16; i++) { var z3 = (T * 0.9 + hash(i)) % 1; glow(c, x + 60 + z3 * 260 * (1 - k * 0.6), 520 - hash(i * 3) * 160 * (1 - k) + z3 * 40, 20 + z3 * 60, '#e8dccc', 0.5 * (1 - z3) * (1 - k), false); } bike(c, W * 0.2 + par(S, 0.7), 604, 15, 0, { time: T, rim: '#ffb080' }); for (i = 0; i < 6; i++) { c.save(); c.translate(W * 0.36 + hash(i) * W * 0.5, 600 - abs(sin(T * 3 + i)) * 60 * (1 - t)); c.rotate(i + T * 2 * (1 - t)); if (i % 2) { rect(c, -14, -5, 28, 10, '#e8dcc0'); } else cone(c, 0, 0, 22); c.restore(); }
    } else if (n === 6 || n === 8) {
      pl(c, S, 'road', 0.25, function (c) { roadside(c, W, 1); dark(c, W, n === 8 ? 0.42 : 0.2, '#1c0e14'); }); x = W * 0.54 + par(S, 0.7); var zz = n === 8 ? 1.5 : 1; glow(c, x, 440, 420 * zz, '#ffd060', 0.4);
      c.save(); c.translate(x, 600); c.scale(zz, zz); c.fillStyle = vgrad(c, -270, 0, [[0, '#ffd86a'], [1, '#d8942a']]); c.beginPath(); c.arc(0, -130, 160, PI * 0.82, PI * 2.18); c.lineTo(140, 0); c.lineTo(-140, 0); c.closePath(); c.fill(); ring(c, 0, -130, 157, '#fff0b0', 5, PI * 0.95, PI * 1.7); disc(c, 0, -104, 96, '#8a5a1c'); disc(c, 6, -98, 88, '#6a4214'); [[-120, -190, 17], [118, -196, 21], [128, -70, 14], [-126, -60, 20], [-30, -256, 14]].forEach(function (q) { disc(c, q[0], q[1], q[2], '#c08422'); });
      c.save(); c.beginPath(); c.arc(0, -104, 94, 0, TAU); c.rect(-140, -40, 280, 60); c.clip(); if (n === 6) person(c, -8, 12, 190, as(AAR, { sit: 1, aF: 2.0 + 0.16 * sin(T * 6), bend: 1.1, aB: 0.5, rim: '#ffe8a0' })); else bust(c, 0, -112, 52, as(AARF, { face: 1, lx: 1, mood: feel(t, [0, 'tender', 0.9], [0.55, 'sly', 1.1]), open: t < 0.55 ? 0.1 + 0.18 * abs(sin(T * 5)) : 0, lookX: t > 0.6 ? 2.2 : 0, blink: t > 0.86 && t < 0.92, rim: '#ffe8a0' })); c.restore(); if (n === 8 && t > 0.62) { var et = part(t, 0.62, 0.72); disc(c, -44, -170 - 14 * et, 17 * et, '#6e6a70'); disc(c, -44, -170 - 14 * et, 11 * et, '#d8a098'); disc(c, 34, -172 - 14 * et, 17 * et, '#6e6a70'); disc(c, 34, -172 - 14 * et, 11 * et, '#d8a098'); } c.restore();
      if (n === 6) { cone(c, x - 230, 604, 42); cheese(c, x + 250, 604, 40); motes(c, S, 26, '#ffe090', 0.5, 200, 600); }
    } else if (n === 7) {
      pl(c, S, 'bg', 0.25, function (c) { full(c, W, [[0, '#4a3444'], [0.6, '#d89a6a'], [1, '#6a4434']]); for (var i = 0; i < 9; i++) glow(c, hash(i) * W, 90 + hash(i * 3) * 380, 60 + 50 * hash(i * 5), '#ffe0a8', 0.3); }); var gv = part(t, 0.05, 0.4), cx = W * 0.56 - (1 - gv) * 140; glow(c, cx, 360, 420, '#fff0c0', 0.4 * gv); c.save(); c.translate(cx, 366); c.rotate(-0.07 + 0.01 * sin(T * 2)); rrect(c, -216, -128, 440, 268, 20, 'rgba(60,30,20,0.4)'); rrect(c, -222, -136, 440, 268, 20, '#f4dcd0'); rrect(c, -222, -136, 440, 56, 20, '#e08a7a'); c.fillStyle = '#5a1c18'; c.font = '700 27px sans-serif'; c.fillText('AUTOSCUOLA AARON', -200, -98); rrect(c, -198, -62, 120, 150, 8, '#8ab0c0'); rrect(c, -174, -34, 72, 60, 26, '#4a5834'); rrect(c, -166, -14, 60, 44, 16, '#c98a5e'); rrect(c, -158, -16, 54, 18, 6, '#5fe9f5'); rrect(c, -180, 36, 84, 52, 14, '#6a5238'); rect(c, -170, 32, 64, 12, '#c8372d'); for (i = 0; i < 4; i++) rect(c, -52, -48 + i * 32, [210, 160, 190, 120][i], 10, '#c8a090');
      gear(c, 160, 82, 33, 14, 0, '#c8372d'); c.fillStyle = '#fff4e0'; c.font = '700 32px sans-serif'; c.textAlign = 'center'; c.fillText('L', 160, 93); c.textAlign = 'left'; c.restore(); hand(c, cx - 380, 470, 84, -0.2, '#d8a07c', '#dcd632', { curl: 1 });
    } else if (n === 13) {      // the eyes: for a moment something red wakes up in them
      var red = part(t, 0.5, 0.6) * (0.75 + 0.25 * sin(T * 26)); full(c, W, [[0, '#241812'], [1, '#3a2418']]); bust(c, W * 0.46, 400, 360, as(AARF, { face: 1, front: 1, mood: feel(t, [0, 'worried', 0.4], [0.4, 'angry', 1.1]), iris: red > 0.3 ? '#e8281c' : null, lookX: t < 0.4 ? -2 : 0, rim: '#ffd070' }));
      [-1, 1].forEach(function (e) { glow(c, W * 0.46 + (0.16 + e * 0.32) * 360, 400 - 0.06 * 360, 130, '#ff2a1a', 0.75 * red); });
    } else if (n === 14 || n === 15) {
      pl(c, S, 'k', 0.3, function (c) { cafeRoom(c, W, 0.56); dark(c, W, 0.24, '#1a0a06'); });
      if (n === 14) { bust(c, W * 0.4, 372, 140, as(GUZF, { face: 1, lx: 1, lookX: 1.5, mood: feel(t, [0, 'worried', 0.9]), open: t < 0.7 ? 0.2 + 0.6 * abs(sin(T * 8)) : 0.1, rim: '#ffd9a0' })); var fan = part(t, 0.06, 0.3); for (i = 0; i < 11; i++) { c.save(); c.translate(W * 0.7, 640); c.rotate((-0.75 + i * 0.15) * fan + 0.02 * sin(T * 5)); rect(c, -29, -226, 60, 92, 'rgba(40,18,14,0.35)'); rect(c, -32, -230, 60, 92, i % 2 ? '#f4e6c8' : '#e8d4ae'); rect(c, -24, -220, 40, 5, '#b8a080'); rect(c, -24, -208, 30, 5, '#b8a080'); line(c, -20, -192, 14, -158, '#c8372d', 7); line(c, 14, -192, -20, -158, '#c8372d', 7); c.restore(); } hand(c, W * 0.7, 660, 58, -1.5 + 0.03 * sin(T * 5), '#c98d63', '#3f6f8f', { curl: 1 }); }      // eleven failed exams, held like a hand of cards
      else { var low2 = part(t, 0.3, 0.42); bust(c, W * 0.5, 356, 176, as(AARF, { face: 1, front: 1, down: 0.3 * low2 * (1 - part(t, 0.5, 0.56)), mood: feel(t, [0, 'deadpan', 1]), lookX: t < 0.26 ? 2 : (t > 0.84 ? 2.4 : -0.4), open: t > 0.6 && t < 0.72 ? 0.14 : 0, blink: (t > 0.27 && t < 0.3) || (t > 0.76 && t < 0.78), rim: '#ffd9a0' })); }
    } else if (n === 9 || n === 10 || n === 12) {
      if (n !== 12) pl(c, S, 'room', 0.35, function (c) { cafeRoom(c, W, 0.66); pool(c, W, W * 0.52, 360, W * 0.72, '#ffc070', 0.04, '#0c0604'); }); if (n === 9) { x = W * 0.6 + par(S, 0.8); lamp(c, W * 0.42 + par(S, 0.6), 186, 40); person(c, W * 0.88, 606, 270, { coat: '#262a30', apron: '#8a4f2c', legs: '#2c2a30', skin: '#c58b62', hair: '#1f1612', face: -1, aF: 0.6, bend: 1.3, rim: '#ffd9a0', rimX: -1 }); pl(c, S, 'bar', 0.8, function (c) { rect(c, W * 0.7, 486, W * 0.6, 14, '#b8804a'); rect(c, W * 0.715, 500, W * 0.6, 300, '#4a2c18'); cup(c, W * 0.76, 484, 15); }); person(c, x, 612, 290, as(AAR, { aF: 1.35 + 0.06 * sin(T * 2), bend: 0.6, aB: 0.9, rim: '#ffd9a0', lean: 0.1, hold: clip })); person(c, W * 0.2, 640, 270, as(CORS, { sit: 1, aF: 1.1, bend: 1.0, rim: '#ffd9a0' })); rect(c, W * 0.2 + 50, 566, 170, 12, '#8a5a30'); rect(c, W * 0.2 + 126, 576, 16, 80, '#5a3418'); cup(c, W * 0.2 + 110, 564, 15); cone(c, x - 110, 616, 44); cone(c, W * 0.7, 618, 44); }
      else if (n === 10) { person(c, W * 0.27, 700, 470, as(AAR, { aF: 1.45 + 0.05 * sin(T * 12), bend: 0.15, aB: 0.2, rim: '#ffd9a0', lean: 0.1, hold: function (c, hx, hy, u, K) { rrect(c, hx + 0.2 * u, hy - 0.5 * u, 1.3 * u, 0.62 * u, 2, K('#f8f4e8')); rect(c, hx + 0.35 * u, hy - 0.34 * u, 0.9 * u, 0.1 * u, K('#c8372d')); } })); table(c, W, 548, '#7a4c28'); cup(c, W * 0.62, 600, 52); steam(c, S, W * 0.62, 530, 34, 5, 0.3); oval(c, W * 0.83, 604, 72, 15, '#d8ccb8'); oval(c, W * 0.83, 601, 46, 8, '#c8baa4'); line(c, W * 0.62 + 74, 622, W * 0.83 - 70, 622, '#c8372d', 4); line(c, W * 0.62 + 74, 610, W * 0.62 + 74, 634, '#c8372d', 4); line(c, W * 0.83 - 70, 610, W * 0.83 - 70, 634, '#c8372d', 4); cone(c, W * 0.53, 606, 34); }
      else { pl(c, S, 'k', 0.3, function (c) { cafeRoom(c, W, 0.56); dark(c, W, 0.22, '#1a0a06'); }); bust(c, W * 0.28, 344, 146, as(NONNAF, { face: 1, lx: 1, lookX: 2, mood: feel(t, [0, 'thinking', 1]), open: t < 0.58 ? 0.3 * abs(sin(T * 7)) : 0, blink: t > 0.7 && t < 0.74 })); var chew = sin(T * 13) * 0.03; bust(c, W * 0.72, 356, 146, as(AARF, { face: -1, lx: -1, lookX: t > 0.62 ? (sin(T * 2.5) > 0 ? -2 : 2.4) : 1.4, lookY: -0.6, mood: feel(t, [0, 'worried', 0.8]), rim: '#ffd9a0' })); [[W * 0.72 - 22, 432, 1]].forEach(function (q, k) { var u = 46 * (k ? 0.62 - chew : 1 + chew * 2), v = 38 * (1 - chew * 2); function T(p, f, sd) { tone(c, p.map(function (z, i) { return i % 2 ? q[1] + z * v : q[0] + z * u; }), f, 1.4, sd); } T([-0.9, -0.5, -0.3, -0.95, 0.5, -0.85, 0.98, -0.2, 0.85, 0.55, 0.2, 0.98, -0.6, 0.8, -1, 0.15], '#c88f6e', 3 + k); T([-0.7, -0.45, -0.2, -0.8, 0.4, -0.7, 0.3, -0.1, -0.35, 0.15, -0.85, 0.05], '#e2b086', 5 + k); T([0.3, 0.1, 0.9, -0.1, 0.8, 0.5, 0.2, 0.92, -0.5, 0.76, -0.1, 0.5], '#9a5f5c', 7 + k); });      // one cheek full of cheesecake
        for (i = 0; i < 7; i++) disc(c, W * 0.72 - 70 + hash(i) * 100, 450 + hash(i * 3) * 110 * ((T * 0.7 + hash(i)) % 1), 3.4, '#ffd86a'); }
    } else {
      pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#2c1a10'], [0.6, '#7a4c28'], [1, '#2c1a10']]); for (var i = 0; i < 9; i++) glow(c, hash(i) * W, 100 + hash(i * 3) * 280, 60 + 40 * hash(i), '#ffd090', 0.24); }); table(c, W, 520, '#8a5a30'); var tk = part(t, 0.42, 0.62), gone = part(t, 0.66, 0.8), px = W * 0.52; oval(c, px, 566, 190, 40, '#d8ccb8'); oval(c, px, 558, 178, 34, '#f4ecdc'); c.save(); c.translate(gone * W * 0.7, -gone * 40); if (gone < 1) { poly(c, [px - 100, 550, px + 90, 556, px + 90, 474, px - 100, 456], '#f8e4a8'); poly(c, [px - 100, 456, px + 90, 474, px + 40, 440], '#fff4cc'); poly(c, [px - 100, 550, px + 90, 556, px + 90, 536, px - 100, 528], '#a8683a'); oval(c, px - 10, 452, 22, 13, '#c8372d'); }
      var ex = px + 92; c.strokeStyle = '#d8a098'; c.lineWidth = 20; c.beginPath(); c.moveTo(W + 160, 420); c.bezierCurveTo(W * 0.92, 300, lerp(W, ex + 90, tk), 380 + 10 * sin(T * 5), lerp(W * 1.1, ex + 14, tk), 506); if (tk > 0.9) c.quadraticCurveTo(ex - 60, 600, px - 118, 520); c.stroke(); c.restore(); if (gone > 0.5) for (i = 0; i < 9; i++) disc(c, px - 70 + hash(i) * 150, 556 + hash(i * 3) * 12, 4, '#a8683a');
    }
  };

  // ------------------------------------------------------------------ bonus boss: Francesco, the language teacher
  var FRP = { coat: '#7a5534', legs: '#3a3430', hat: 'curly', hair: '#2a211d', skin: '#c99670', glasses: 1, scarf: '#2f6a58' };
  var FRF = { id: 'francesco', skin: '#c99670', hat: 'curly', hair: '#2a211d', coat: '#7a5534', scarf: '#2f6a58', glasses: 1, browCol: '#2a211d', rim: '#ffd9a0' };
  // what is written on paper and boards: always in the language the player learns
  var INK = {
    it: { dear: 'Cara Carmela,', a: 'il tuo stuffat è', b: ['la ', 'mio', ' vita.'], fix: 'mia', love: 'Il tuo Ġużè', nice: 'Bellissima.', mark: '10 e lode', board: ['il · lo · la', 'mio  mia  miei  mie'], menu: ['2 ', 'caffès', ''], mfix: 'caffè', item: 'torta', bill: 'espresso', M: 'Menù' },
    de: { dear: 'Liebe Carmela,', a: 'dein Eintopf ist', b: ['', 'meine', ' Leben.'], fix: 'mein', love: 'Dein Ġużè', nice: 'Wunderschön.', mark: '1 *', board: ['der · die · das', 'mein  meine  meinen'], menu: ['', 'Das', ' Kuchen'], mfix: 'Der', item: 'der Tee', bill: 'Espresso', M: 'Karte' },
    es: { dear: 'Querida Carmela,', a: 'me gusta tu estofado.', b: ['Tú ', 'es', ' mi vida.'], fix: 'eres', love: 'Tu Ġużè', nice: 'Preciosa.', mark: '10  M. H.', board: ['el · la · los · las', 'soy  eres  es  somos'], menu: ['2 ', 'café', ''], mfix: 'cafés', item: 'tarta', bill: 'expreso', M: 'Menú' }
  };
  var HANDF = '"Bradley Hand", "Segoe Script", "Comic Sans MS", cursive';
  // a line with one wrong word: struck out in red, the right one above; k = 0..1 progress of the correction
  function fixed(c, x, y, px, q, fix, k, ink) { c.font = '600 ' + px + 'px ' + HANDF; c.fillStyle = ink || '#2a3a68'; var w0 = c.measureText(q[0]).width, w1 = c.measureText(q[1]).width; c.fillText(q[0] + q[1] + q[2], x, y); if (k > 0) line(c, x + w0 - 5, y - px * 0.24, x + w0 - 5 + (w1 + 10) * min(1, k * 2), y - px * 0.34, '#d8261c', max(3, px * 0.09)); if (k > 0.5) { c.save(); c.globalAlpha *= min(1, (k - 0.5) * 3); c.fillStyle = '#d8261c'; c.font = '700 ' + (px * 1.02).toFixed(0) + 'px ' + HANDF; c.fillText(fix, x + w0 + (q[0] ? 4 : 0), y - px * 0.82); c.restore(); } }
  function paper(c, x, y, s, a, sx) { c.save(); c.translate(x, y); c.rotate(a); c.scale(sx == null ? 1 : sx, 1); rect(c, -0.7 * s, -s, 1.4 * s, 2 * s, '#f4eeda'); for (var i = 0; i < 5; i++) rect(c, -0.5 * s, (-0.7 + i * 0.32) * s, (0.6 + 0.4 * hash(i + a)) * s, max(1, 0.07 * s), i === 2 ? '#d8261c' : '#a8a08c'); c.restore(); }
  function pen(c, x, y, L, a) { c.save(); c.translate(x, y); c.rotate(a); poly(c, [0, 0, 0.16 * L, -0.05 * L, 0.16 * L, 0.05 * L], '#e8d8b8'); rrect(c, 0.15 * L, -0.06 * L, 0.72 * L, 0.12 * L, 0.02 * L, '#d8261c'); rect(c, 0.2 * L, -0.045 * L, 0.62 * L, 0.025 * L, 'rgba(255,255,255,0.4)'); rrect(c, 0.86 * L, -0.06 * L, 0.16 * L, 0.12 * L, 0.03 * L, '#8a1410'); c.restore(); }
  function board(c, x, y, w, h) { var k = INK[learn()]; rrect(c, x - w / 2 - 12, y - h / 2 - 12, w + 24, h + 24, 8, '#6a4424'); rect(c, x - w / 2, y - h / 2, w, h, vgrad(c, y - h / 2, y + h / 2, [[0, '#24443a'], [1, '#18302a']])); c.fillStyle = '#eef2e6'; c.textAlign = 'center'; c.font = '600 ' + (h * 0.2).toFixed(0) + 'px ' + HANDF; c.fillText(k.board[0], x, y - h * 0.1, w * 0.88); c.font = '600 ' + (h * 0.13).toFixed(0) + 'px ' + HANDF; c.fillStyle = 'rgba(238,242,230,0.72)'; c.fillText(k.board[1], x, y + h * 0.2, w * 0.88); c.textAlign = 'left'; }
  function letter(c, W, k, nice) { var q = INK[learn()]; c.save(); c.translate(W * 0.52, 360); c.rotate(-0.05); rect(c, -318, -248, 650, 500, 'rgba(30,14,6,0.35)'); rect(c, -330, -260, 650, 500, vgrad(c, -260, 240, [[0, '#fbf4e0'], [1, '#e8d8b4']])); line(c, -330, -10, 320, -10, 'rgba(120,90,50,0.18)', 2); c.fillStyle = '#2a3a68'; c.font = '600 44px ' + HANDF; c.fillText(q.dear, -280, -136); c.fillText(q.a, -280, -64); fixed(c, -280, 42, 46, q.b, q.fix, k); c.fillStyle = '#2a3a68'; c.font = '600 40px ' + HANDF; c.fillText(q.love, 60, 124); oval(c, -246, 122, 13, 17, '#c8372d', 0.5); oval(c, -230, 122, 13, 17, '#c8372d', -0.5); oval(c, 200, -170, 46, 40, 'rgba(120,80,30,0.16)'); if (nice > 0) { c.save(); c.beginPath(); c.rect(-300, 130, 420 * nice, 110); c.clip(); c.fillStyle = '#1c7a4a'; c.font = '700 56px ' + HANDF; c.fillText(q.nice, -200, 196); c.restore(); } c.restore(); }
  function desk(c, x, y, s, T, roll) { oval(c, x, y, 4.6 * s, 0.35 * s, 'rgba(0,0,0,0.3)'); line(c, x + 1.8 * s, y - 2.4 * s, x + 1.8 * s, y - 7.6 * s, '#4a2c18', 0.22 * s); c.save(); c.translate(x + 1.8 * s, y - 6 * s); c.rotate(0.05 * sin(T * 2)); board(c, 0, 0, 5.4 * s, 2.9 * s); c.restore(); rrect(c, x - 4 * s, y - 2.7 * s, 8 * s, 0.4 * s, 0.1 * s, '#9a6a3c'); rect(c, x - 3.7 * s, y - 2.35 * s, 2.2 * s, 1.6 * s, '#7a4c28'); rect(c, x + 1.6 * s, y - 2.35 * s, 2.1 * s, 1.6 * s, '#7a4c28'); [0, 1].forEach(function (k) { disc(c, x - 2.6 * s, y - (1.9 - k * 0.75) * s, 0.1 * s, '#d8b070'); }); wheelS(c, x - 3 * s, y - 0.42 * s, 0.42 * s, roll, '#17130f', '#b8b8b4'); wheelS(c, x + 3 * s, y - 0.42 * s + 0.05 * s * sin(T * 13), 0.42 * s, roll, '#17130f', '#b8b8b4'); for (var i = 0; i < 4; i++) rrect(c, x - 3.4 * s + i * 0.06 * s, y - (3.0 + i * 0.32) * s, 1.7 * s, 0.3 * s, 0.04 * s, ['#a8452f', '#4a78a8', '#c89a3a', '#6d7d3b'][i]); poly(c, [x + 3.2 * s, y - 2.8 * s, x + 4.8 * s, y - 3.8 * s, x + 4.8 * s, y - 2.3 * s], '#8a8a90'); }
  P.side_francesco = function (c, S) {
    var W = S.W, T = S.time, t = S.t, n = S.p.n, i, x, z;
    if (n === 0) {
      pl(c, S, 'sky', 0, function (c) { full(c, W, [[0, '#101830'], [0.55, '#3a3a60'], [0.8, '#b87a5c'], [1, '#241c2c']]); }); starry(c, S, 70, 0.7, 300); mist(c, S, 260, 70, '#5a5a80', 0.3, 9, 6);
      pl(c, S, 'school', 0.45, function (c) { var x = W * 0.4, i, j; poly(c, [x - 40, 210, x + W * 0.32, 90, x + W * 0.68, 210], '#17182a'); rect(c, x, 204, W, 420, '#1c1d30'); rect(c, x - 20, 200, W, 14, '#2c2d44'); for (j = 0; j < 2; j++) for (i = 0; i < 7; i++) { rect(c, x + 48 + i * 104, 250 + j * 150, 56, 96, '#0e0f1c'); rect(c, x + 74 + i * 104, 250 + j * 150, 4, 96, '#1c1d30'); } disc(c, x + W * 0.3, 158, 27, '#d8c8a0'); clockFace(c, x + W * 0.3, 158, 25, 9.3, {}); line(c, x + W * 0.32, 90, x + W * 0.32, 40, '#17182a', 5); rect(c, -PAD, 598, W + 2 * PAD, 300, vgrad(c, 598, 690, [[0, '#2a2438'], [1, '#08080e']])); });
      x = W * 0.4 + 48 + 2 * 104 + par(S, 0.45); rect(c, x, 250, 56, 96, '#ffc870'); person(c, x + 26, 420, 132, { sil: '#4a2410', hat: 'curly', aF: 1.3 + 0.12 * sin(T * 7), bend: 0.9 }); rect(c, x - 6, 346, 80, 54, '#1c1d30'); rect(c, x + 26, 250, 4, 96, '#1c1d30'); glow(c, x + 28, 300, 230, '#ff9a3a', 0.5); shaft(c, x + 28, 300, 50, x - 230, 640, 300, '#ffb860', 0.18); bike(c, lerp(W * 0.15, W * 0.2, t), 604, 8, T * 3, { sil: '#07070c', rim: '#d8a078', time: T }); for (i = 0; i < 16; i++) { z = (T * 0.11 + hash(i)) % 1; paper(c, x + 30 - z * W * 0.5 + sin(T + i) * 14, 330 + hash(i * 3) * 130 + sin(z * 9 + i) * 50, 7 + hash(i * 7) * 7, T * (0.5 + hash(i)) + i, cos(T * 2 + i)); }
      pl(c, S, 'near', 2, function (c) { for (var i = 0; i < 9; i++) rect(c, -100 + i * 34, 420, 7, 400, '#04040a'); rect(c, -100, 440, 300, 9, '#04040a'); });
    } else if (n === 1 || n === 8) {
      pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#2c1a10'], [0.6, '#7a4c28'], [1, '#2c1a10']]); for (var i = 0; i < 18; i++) line(c, -PAD, 60 + i * 38, W + PAD, 70 + i * 38, 'rgba(30,14,6,0.22)', 3); pool(c, W, W * 0.5, 330, W * 0.7, '#ffc070', 0.24, '#0c0604'); }); var k = n === 1 ? part(t, 0.3, 0.75) : 1, nc = n === 8 ? part(t, 0.3, 0.7) : 0; letter(c, W, k, nc); var hx, hy; if (n === 1) { hx = lerp(W * 0.5, W * 0.5 - 130, 1) + k * 120 + sin(T * 13) * 3 * (k > 0 && k < 1 ? 1 : 0); hy = 398 - k * 50; } else { hx = W * 0.52 - 200 + nc * 330; hy = 566 - 20 * nc + sin(T * 13) * 4 * (nc > 0 && nc < 1 ? 1 : 0); } if (n === 8) c.globalAlpha = 1; hand(c, hx + 168, hy + 34, 66, 3.65, '#c99670', '#7a5534', { curl: 1, flip: 1 }); pen(c, hx, hy, 170, -0.55); if (n === 8) { glow(c, W * 0.42, 540, 260, '#fff0b0', 0.3 * nc); motes(c, S, 24, '#ffe8b0', 0.5, 100, 600); }
    } else if (n === 2 || n === 7) {
      pl(c, S, 'bg', 0.25, function (c) { full(c, W, [[0, '#3a2c20'], [0.7, '#6a4e34'], [1, '#2a1c12']]); board(c, W * 0.74, 300, W * 0.52, 290); if (n === 7) dark(c, W, 0.4, '#180c08'); }); glow(c, W * 0.98, 200, 460, '#ffc070', n === 7 ? 0.5 : 0.34); var off = n === 7 ? part(t, 0.2, 0.42) : 0, bx = W * 0.32, talk = n === 2 ? (t < 0.8 ? 0.3 + 0.6 * abs(sin(T * 8)) : 0) : (t > 0.45 && t < 0.9 ? 0.2 * abs(sin(T * 6)) : 0);
      bust(c, bx, 352, 168, as(FRF, { face: 1, lx: 1, glasses: off < 0.4, lookX: n === 2 ? 1.8 : (t < 0.72 ? 0.8 : 1.8), lookY: n === 7 && t > 0.44 && t < 0.72 ? 1.6 : 0, mood: n === 2 ? feel(t, [0, 'angry', 1]) : feel(t, [0, 'determined', 0.4], [0.24, 'tired', 0.8], [0.44, 'sad', 0.7], [0.74, 'tender', 1.1]), open: talk, down: n === 7 ? 0.5 * part(t, 0.45, 0.7) * (1 - part(t, 0.84, 0.95)) : 0, blink: n === 7 && t > 0.42 && t < 0.47 })); if (n === 2) { if (!(RB.face && RB.face.CAST)) pen(c, bx - 150, 268, 120, -0.42); pen(c, bx + 316, 400 + 8 * sin(T * 8), 150, 2.05 + 0.1 * sin(T * 8)); hand(c, bx + 250, 600, 56, -1.45 + 0.05 * sin(T * 8), '#c99670', '#7a5534', { curl: 1 }); }
      if (off > 0) { var gx = bx + 27 + off * 170, gy = 342 + off * 190; [-1, 1].forEach(function (s) { ring(c, gx + s * 50, gy, 40, '#2a1c14', 8); disc(c, gx + s * 50, gy, 36, 'rgba(255,240,210,0.2)'); }); line(c, gx - 12, gy, gx + 12, gy, '#2a1c14', 7); hand(c, gx + 60, gy + 130, 50, -1.75, '#c99670', '#7a5534', { curl: 1 }); motes(c, S, 26, '#ffe0a8', 0.5, 100, 600, 5); }
    } else if (n === 3) {
      pl(c, S, 'bg', 0.25, function (c) { full(c, W, [[0, '#1c2438'], [0.6, '#4a4058'], [1, '#1a1420']]); for (var i = 0; i < 8; i++) glow(c, hash(i) * W, 90 + hash(i * 3) * 380, 60, '#ffb870', 0.24); }); bust(c, W * 0.58, 344, 170, as(GUZF, { face: -1, lx: -1, flush: 1, lookX: 1.6, mood: feel(t, [0, 'shocked', 0.6], [0.3, 'worried', 1]), open: t < 0.7 ? 0.1 + 0.36 * abs(sin(T * 8)) : 0, lookY: 0.4, blink: t > 0.78 && t < 0.84, rim: '#ffd0a0' })); hand(c, W * 0.3, 610, 56, -1.2, '#c98d63', '#3f6f8f', { curl: 1 }); oval(c, W * 0.3 + 34, 494, 26, 34, '#c8372d', 0.5); oval(c, W * 0.3 + 66, 496, 26, 34, '#c8372d', -0.35); line(c, W * 0.3 + 50, 526, W * 0.3 + 36, 590, '#4a7a48', 6);
    } else if (n === 4) {
      pl(c, S, 'road', 0.25, function (c) { roadside(c, W, 1); dark(c, W, 0.18, '#1a0c14'); }); glow(c, W * 0.62, 330, 480, '#ff8a4a', 0.34); x = lerp(W * 0.8, W * 0.6, part(t, 0, 0.35)); for (i = 0; i < 20; i++) { z = (T * 0.5 + hash(i)) % 1; paper(c, W * (1.05 - z * 1.1), 150 + hash(i * 3) * 380 + sin(z * 8 + i) * 40, 13 + hash(i * 5) * 16, T * 1.6 + i, cos(T * 3 + i)); } desk(c, x, 606, 56, T, -T * 9); person(c, x - 74, 458, 250, as(FRP, { face: -1, aF: 2.0 + 0.1 * sin(T * 5), bend: 0.1, aB: 0.9, wind: 1, time: T, rim: '#ffb080', rimX: -1, hold: function (c, hx, hy, u, K) { line(c, hx, hy, hx + 1.4 * u, hy - 1.5 * u, K('#d8261c'), 0.26 * u); } })); cup(c, x + 60, 452, 15); bike(c, W * 0.14, 606, 15, 0, { time: T, rim: '#ffb080' });
    } else if (n === 5) {
      pl(c, S, 'road', 0.25, function (c) { roadside(c, W, 1); }); glow(c, W * 0.6, 420, 480, '#ffb070', 0.4); x = W * 0.6 + par(S, 0.7); var k2 = part(t, 0.05, 0.6); person(c, x, 604, 128, as(FRP, { face: -1, aF: 1.4, bend: 0.6, wind: 0.5 * (1 - k2), time: T, rim: '#ffd0a0', rimX: -1 })); cup(c, x - 44, 545, 10); steam(c, S, x - 44, 532, 9, 4, 0.5); bike(c, W * 0.22 + par(S, 0.7), 604, 15, 0, { time: T, rim: '#ffb080' });
      for (i = 0; i < 70; i++) { var a2 = hash(i) * TAU + T * 0.8, r2 = (60 + 210 * hash(i * 3)) * (1 + k2 * 1.8), py = 400 + sin(a2) * r2 * 0.75 + k2 * 60 * hash(i * 9); if (py < 612) paper(c, x + cos(a2) * r2 * 1.1, py, 11 + hash(i * 5) * 13, a2 * 2, cos(T * 2.4 + i)); }
    } else if (n === 6) {
      pl(c, S, 'bg', 0.3, function (c) { full(c, W, [[0, '#2c1a10'], [0.6, '#7a4c28'], [1, '#2c1a10']]); pool(c, W, W * 0.5, 350, W * 0.66, '#ffc070', 0.24, '#0c0604'); }); c.save(); c.translate(W * 0.48, 380); c.rotate(-0.08); rect(c, -270, -230, 560, 620, 'rgba(30,14,6,0.35)'); rect(c, -280, -240, 560, 620, '#fbf4e0'); for (i = 0; i < 9; i++) line(c, -240, -180 + i * 48, 240, -180 + i * 48, 'rgba(90,120,170,0.3)', 2); var kk = part(t, 0.2, 0.55), mk = INK[learn()].mark; c.beginPath(); c.rect(-280, -240, 560 * kk, 480); c.save(); c.clip(); c.fillStyle = '#d8261c'; c.textAlign = 'center'; c.font = '700 104px ' + HANDF; if (learn() === 'de') { c.fillText('1', -24, 54); var st = []; for (i = 0; i < 10; i++) { var sr = i % 2 ? 15 : 37, sa = -PI / 2 + i * PI / 5; st.push(58 + cos(sa) * sr, -8 + sin(sa) * sr); } poly(c, st, '#e8a020'); } else c.fillText(mk, 0, 44, 480); c.textAlign = 'left'; c.restore(); if (kk > 0.8) { c.strokeStyle = '#d8261c'; c.lineWidth = 7; c.beginPath(); c.ellipse(0, 6, 228, 96, -0.04, -2.6, -2.6 + TAU * part(t, 0.52, 0.72)); c.stroke(); } c.restore(); x = W * 0.48 + (kk - 0.5) * 420; var py2 = 400 - 10 * sin(T * 11) * (kk > 0 && kk < 1 ? 1 : 0); hand(c, x + 168, py2 + 34, 66, 3.65, '#c99670', '#7a5534', { curl: 1, flip: 1 }); pen(c, x, py2, 170, -0.55);
    } else if (n === 9) {
      pl(c, S, 'room', 0.35, function (c) { cafeRoom(c, W, 0.68); pool(c, W, W * 0.4, 380, W * 0.72, '#ffc070', 0.05, '#0c0604'); }); x = W * 0.4 + par(S, 0.8); lamp(c, x, 184, 44); shaft(c, x, 184, 54, x, 570, 520, '#ffb860', 0.2); person(c, x - 110, 674, 360, as(FRP, { sit: 1, aF: lerp(1.1, 1.35, part(t, 0.5, 0.7)), bend: 0.9, rim: '#ffd9a0', lean: 0.07 * part(t, 0.55, 0.75) })); rrect(c, x - 60, 556, 330, 22, 10, '#9a6a3c'); rect(c, x + 90, 576, 26, 90, '#4a2c18'); cup(c, x + 20, 556, 17); steam(c, S, x + 20, 536, 14, 4, 0.3); c.save(); c.translate(x + 150, 556); poly(c, [-34, 0, 34, 0, 26, -92, -26, -92], '#f4ecdc'); rect(c, -20, -80, 40, 8, '#7f9a80'); for (i = 0; i < 4; i++) rect(c, -19, -62 + i * 13, 38 - i * 3, 4, '#a8a08c'); c.restore(); if (t > 0.6) glow(c, x + 150, 510, 100, '#ff5a3a', 0.5 * part(t, 0.6, 0.7)); person(c, W * 0.86, 606, 270, { coat: '#262a30', apron: '#8a4f2c', legs: '#2c2a30', skin: '#c58b62', hair: '#1f1612', face: -1, aF: 0.6, bend: 1.3 + 0.1 * sin(T * 4), rim: '#ffd9a0', rimX: -1 }); pl(c, S, 'bar', 0.8, function (c) { rect(c, W * 0.7, 486, W * 0.6, 14, '#b8804a'); rect(c, W * 0.715, 500, W * 0.6, 300, '#4a2c18'); });
    } else if (n === 10) {
      pl(c, S, 'bg', 0.3, function (c) { cafeRoom(c, W, 0.5); dark(c, W, 0.45, '#140a06'); }); var q = INK[learn()], kf = part(t, 0.25, 0.65); c.save(); c.translate(W * 0.48, 380); c.rotate(-0.04); rrect(c, -230, -262, 480, 700, 12, 'rgba(20,10,4,0.4)'); rrect(c, -240, -270, 480, 700, 12, '#f8f2e0'); rect(c, -240, -222, 480, 74, '#7f9a80'); c.fillStyle = '#fbf6e6'; c.font = '700 44px sans-serif'; c.textAlign = 'center'; c.fillText(q.M, 0, -170); c.textAlign = 'left'; c.fillStyle = '#5a4a3a'; c.font = '600 32px ' + HANDF; c.fillText('cortado', -190, -92); c.fillText('⚙ 2', 120, -92); fixed(c, -190, 44, 54, q.menu, q.mfix, kf, '#5a4a3a'); c.fillStyle = '#5a4a3a'; c.font = '600 32px ' + HANDF; c.fillText('⚙ 3', 150, 44); c.fillText(q.item, -190, 130); c.fillText('⚙ 4', 120, 130); c.restore(); x = W * 0.48 - 190 + kf * 210; hand(c, x + 168, 454 - kf * 40, 66, 3.65, '#c99670', '#7a5534', { curl: 1, flip: 1 }); pen(c, x, 420 - kf * 40, 170, -0.55);
    } else {
      pl(c, S, 'bg', 0.3, function (c) { cafeRoom(c, W, 0.56); dark(c, W, 0.25, '#1a0a06'); }); var bar = { id: 'toni', skin: '#c58b62', hair: '#1f1612', coat: '#262a30', apron: '#8a4f2c', rim: '#ffd9a0' };
      if (n === 11) { bust(c, W * 0.6, 350, 166, as(bar, { face: -1, lx: -1, mood: feel(t, [0, 'deadpan', 1]), blink: (t > 0.36 && t < 0.42) || (t > 0.5 && t < 0.55), lookX: 1.8, lookY: t > 0.62 && t < 0.78 ? 1.8 : 0 })); glow(c, W * 0.1, 260, 380, '#ffc070', 0.36); }
      else { bust(c, W * 0.27, 344, 140, as(bar, { face: 1, lx: 1, lookX: 1.8, mood: feel(t, [0, 'sly', 1]) })); var red = Math.round(part(t, 0.4, 0.8) * 4) / 4; bust(c, W * 0.73, 350, 140, as(FRF, { face: -1, lx: -1, flush: red, mood: feel(t, [0, 'happy', 0.6], [0.36, 'worried', 1.1]), lookX: 1.4, lookY: 1.6 * red, blink: t > 0.56 && t < 0.6 })); c.save(); c.translate(W * 0.5, 520); c.rotate(0.05); rect(c, -92, -140, 184, 330, '#fbf6e6'); var bl = INK[learn()]; c.fillStyle = '#5a4a3a'; c.font = '700 27px ' + HANDF; c.textAlign = 'center'; c.fillText(bl.bill, 0, -98, 160); c.font = '700 58px ' + HANDF; c.fillText('2', -34, -22); line(c, -58, -18, -12, -54, '#d8261c', 7); c.fillStyle = '#d8261c'; c.font = '700 76px ' + HANDF; c.fillText('3', 36, -14); c.textAlign = 'left'; c.restore(); }
    }
  };

  // ------------------------------------------------------------------ the wide pictures (w4/CINEMATIC.md): a giant thing in the haze, sharp dunes, a tiny rider
  // one dune field: sun side bright, wind side dark, a sharp S-shaped edge between them; q = [peak x, height, width] as shares of W and pixels
  function dunes(c, W, y, list, lit, shd, edge) {
    list.forEach(function (q) {
      var x = W * q[0], h = q[1], w = W * q[2] / 2, k = q[3] || 0.35;
      c.fillStyle = lit; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x - w * 0.42, y - h * 0.24, x, y - h); c.quadraticCurveTo(x + w * 0.4, y - h * 0.42, x + w, y); c.closePath(); c.fill();
      c.fillStyle = shd; c.beginPath(); c.moveTo(x - w, y + 1); c.quadraticCurveTo(x - w * 0.42, y - h * 0.24, x, y - h); c.bezierCurveTo(x + w * k, y - h * 0.62, x - w * 0.16, y - h * 0.34, x + w * k, y + 1); c.closePath(); c.fill();
      c.strokeStyle = edge; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x - w * 0.42, y - h * 0.24, x, y - h); c.quadraticCurveTo(x + w * 0.4, y - h * 0.42, x + w, y); c.stroke();
    });
  }
  // colours: [sky top, sky middle, sky at the horizon, giant, far dune lit, far dune dark, ground lit, ground dark, near edge, sun, dust]
  var VC = {
    friday: ['#0a1230', '#24305c', '#7a6a90', '#3a4270', '#3c4470', '#262c50', '#2a3054', '#1a1e38', '#080a16', '#f4ecd8', '#a8a8d0'],
    tree: ['#5a3a5c', '#d07a4c', '#ffd28a', '#4a2c2c', '#d08a50', '#8a4a34', '#b86a3c', '#6e3426', '#24100e', '#ffeab8', '#ffcf90'],
    wreck: ['#2c2a4c', '#8a4a58', '#f0a070', '#4a3648', '#7a4a50', '#4a2c3c', '#3a2430', '#22141e', '#0e080e', '#ffd8a0', '#e8a888'],
    deck: ['#1c2454', '#6a5088', '#f0a890', '#54406e', '#e0b0b0', '#a07898', '#4a3a48', '#2c2230', '#120c18', '#ffe4c0', '#f0c8c0'],
    clocks: ['#2a2c4a', '#7a6a80', '#f0c89c', '#86707a', '#b08c80', '#74586a', '#8a6660', '#4e3844', '#1a1018', '#fff0d0', '#ecd0b0'],
    chase: ['#6a7c98', '#d0a880', '#ffe0a0', '#8a6a50', '#e0b070', '#a8743e', '#d09850', '#8e5a30', '#2c170e', '#fff4d0', '#f0cc90'],
    desk: ['#2a1420', '#8a2e24', '#f08a48', '#3c1c22', '#a04830', '#5e241e', '#7e3624', '#451a18', '#160808', '#ffc880', '#e89060']
  };
  function softPuff(c, x, y, rx, ry, col, a) { c.save(); c.translate(x, y); c.scale(1, ry / rx); glow(c, 0, 0, rx, col, a, false); c.restore(); }      // soft dust
  P.side_vista = function (c, S) {
    var W = S.W, T = S.time, t = S.t, k = S.p.k, C = VC[k], hz = 500, i, sunX = { friday: 0.24, tree: 0.6, wreck: 0.84, deck: 0.72, clocks: 0.74, chase: 0.8, desk: 0.6 }[k], still = k === 'wreck';
    pl(c, S, 'sky', 0, function (c) {
      full(c, W, [[0, C[0]], [0.42, C[1]], [0.72, C[2]], [1, C[2]]]);
      for (var i = 0; i < 26; i++) { var y = 60 + hash(i * 3) * 330, x = hash(i * 7) * W, w = 120 + 320 * hash(i * 5); leaf(c, x - w, y + 10, x + w, y - 12, 3 + 9 * hash(i * 9), 0.03, rgba(i % 2 ? C[2] : C[0], 0.16)); }
    });
    if (k === 'friday' || k === 'deck') starry(c, S, 120, 0.7, 330);
    var sx = W * sunX, sy = { friday: 170, deck: 455, wreck: 430, tree: 440 }[k] || 432; glow(c, sx, sy, 640, C[9], k === 'friday' ? 0.3 : 0.62); glow(c, sx, sy, 230, C[9], 0.75); if (k === 'friday') disc(c, sx, sy, 26, '#f8f2e0'); else glow(c, sx, sy, 90, '#fffaf0', 1);
    pl(c, S, 'giant', 0.16, function (c) {
      var g = C[3], x, i, a, r, e = rgba(C[9], 0.5);
      if (k === 'friday') {
        x = W * 0.6; r = 178; rect(c, x - r, hz - 150, 2 * r, 300, g); c.fillStyle = g; c.beginPath(); c.ellipse(x, hz - 146, r * 0.94, r * 0.98, 0, PI, TAU); c.fill(); rect(c, x - 20, hz - 190 - r * 0.98, 40, 54, g); oval(c, x, hz - 190 - r * 0.98, 22, 20, g); line(c, x, hz - 205 - r * 0.98, x, hz - 250 - r * 0.98, g, 4); line(c, x - 9, hz - 236 - r * 0.98, x + 9, hz - 236 - r * 0.98, g, 4);
        [-1, 1].forEach(function (q) { rect(c, x + q * 214 - 27, hz - 262, 54, 400, g); poly(c, [x + q * 214 - 30, hz - 260, x + q * 214, hz - 312, x + q * 214 + 30, hz - 260], g); rect(c, x + q * 214 - 8, hz - 236, 16, 30, C[2]); });
        c.strokeStyle = e; c.lineWidth = 2.4; c.beginPath(); c.ellipse(x, hz - 146, r * 0.94, r * 0.98, 0, PI * 1.02, PI * 1.4); c.stroke(); for (i = -4; i < 5; i++) rect(c, x + i * 36 - 5, hz - 120, 10, 26, rgba('#ffcf80', hash(i + 9) > 0.55 ? 0.7 : 0.08)); village(c, x - 560, hz + 20, 1120, 9, mix(g, '#141a38', 0.25), { h: 64 });
      }
      if (k === 'tree') {
        x = W * 0.63; poly(c, [x - 74, hz + 70, x - 36, hz - 50, x - 30, 250, x + 28, 250, x + 40, hz - 50, x + 92, hz + 70], g); [[-1, 200, 330], [1, 214, 300], [-1, 120, 230], [1, 110, 210]].forEach(function (b) { line(c, x, 330, x + b[0] * b[1], b[2] - 60, g, 26); });
        for (i = 0; i < 46; i++) { a = i * 2.4; r = Math.sqrt(i / 46); blob(c, x + cos(a) * r * 330, 212 + sin(a) * r * 150, 74 - 22 * r, 58 - 16 * r, mix(g, i % 3 ? '#5c4630' : '#7a5a34', 0.45 * (0.4 + 0.6 * hash(i))), i, 0, 0); }
        for (i = 0; i < 40; i++) { a = PI + hash(i * 3) * PI; leaf(c, x + cos(a) * 322 - 16, 212 + sin(a) * 158, x + cos(a) * 322 + 22, 206 + sin(a) * 158, 7, 0.2, rgba(C[9], 0.42)); }
        for (i = 0; i < 6; i++) { r = x - 250 + i * 98; line(c, r, 370 - 30 * hash(i), r, 330, g, 4); oval(c, r, 392 - 30 * hash(i), 17, 25, '#3a2a1c'); oval(c, r + 4, 388 - 30 * hash(i), 9, 16, '#8a7a34'); }
      }
      if (k === 'wreck') {
        x = W * 0.6; c.save(); c.translate(x, hz + 26); c.rotate(-0.1); poly(c, [-400, 60, -372, -96, 330, -96, 420, -140, 372, 60], g); rect(c, -300, -176, 520, 84, mix(g, '#1a1018', 0.12)); rect(c, -230, -244, 360, 70, g); rect(c, -150, -296, 190, 54, mix(g, '#1a1018', 0.12)); poly(c, [60, -240, 74, -350, 150, -350, 140, -240], g); poly(c, [72, -318, 146, -318, 144, -296, 70, -296], '#8a3a34'); line(c, -110, -296, -110, -420, g, 6); line(c, 300, -96, 300, -210, g, 5);
        for (i = 0; i < 15; i++) if (i % 5 !== 3) rect(c, -280 + i * 33, -152, 16, 20, rgba(C[2], 0.5)); for (i = 0; i < 9; i++) rect(c, -210 + i * 37, -222, 18, 20, rgba(C[2], 0.42)); poly(c, [-250, 0, -180, -58, -96, -20, -120, 40, -210, 40], '#22141e'); for (i = 0; i < 34; i++) leaf(c, -360 + hash(i) * 700, -80 + hash(i * 3) * 110, -330 + hash(i) * 700, -40 + hash(i * 3) * 120, 5, 0.1, rgba(i % 2 ? '#8a4a3a' : '#2c1c28', 0.35)); line(c, 330, -96, 420, -140, e, 3); c.restore();
      }
      if (k === 'deck') {
        x = W * 0.66; cloudRow(c, W, hz + 60, 90, 5, mix(C[3], C[2], 0.35));
        [[0, 1], [-250, 0.62], [236, 0.72]].forEach(function (m) { line(c, x + m[0], hz + 80, x + m[0], hz - 420 * m[1], g, 18 * m[1]); [0.42, 0.66, 0.86].forEach(function (q, j) { var h = 420 * m[1], w = (190 - 40 * j) * m[1], yy = hz - h * q; line(c, x + m[0] - w, yy, x + m[0] + w, yy, g, 7 * m[1]); c.fillStyle = mix(g, j % 2 ? '#8a5a78' : '#3a2c50', 0.4); c.beginPath(); c.moveTo(x + m[0] - w * 0.92, yy); c.lineTo(x + m[0] + w * 0.92, yy); c.quadraticCurveTo(x + m[0] + w * 1.12, yy + h * 0.1, x + m[0] + w * 0.98, yy + h * 0.2); c.quadraticCurveTo(x + m[0], yy + h * 0.13, x + m[0] - w * 0.98, yy + h * 0.2); c.quadraticCurveTo(x + m[0] - w * 0.78, yy + h * 0.1, x + m[0] - w * 0.92, yy); c.fill(); }); });
      }
      if (k === 'clocks') [[0.63, 250, -0.24, 4.9], [0.93, 170, 0.3, 2.2], [0.33, 120, 0.16, 7.4]].forEach(function (q) { c.save(); c.beginPath(); c.rect(-PAD, -PAD, W + 2 * PAD, hz + 60 + PAD); c.clip(); c.translate(W * q[0], hz + 20 - q[1] * 0.45); c.rotate(q[2]); clockFace(c, 0, 0, q[1], q[3], { bg: mix(C[3], C[2], 0.4), fg: mix(C[3], '#2a1c28', 0.45), rim: mix(C[3], '#2a1c28', 0.25) }); c.restore(); });
      if (k === 'chase') { x = W * 0.3; poly(c, [x - 420, hz + 40, x - 300, hz - 90, x + 210, hz - 104, x + 330, hz + 40], mix(g, C[2], 0.45)); village(c, x - 270, hz - 92, 460, 21, mix(g, C[2], 0.36), { h: 60 }); church(c, x - 40, hz - 132, 50, mix(g, C[2], 0.36)); }
      if (k === 'desk') {
        x = W * 0.64; rect(c, x - 330, hz - 190, 660, 34, g); rect(c, x - 300, hz - 160, 170, 260, g); rect(c, x + 130, hz - 160, 170, 260, g); for (i = 0; i < 3; i++) { rect(c, x - 284, hz - 140 + i * 62, 138, 48, mix(g, '#6a2e28', 0.35)); rect(c, x + 146, hz - 140 + i * 62, 138, 48, mix(g, '#6a2e28', 0.35)); }
        rect(c, x - 40, hz - 480, 330, 200, mix(g, '#10060a', 0.3)); rect(c, x - 28, hz - 468, 306, 176, '#1e3630'); line(c, x + 10, hz - 280, x - 10, hz - 190, g, 12); line(c, x + 240, hz - 280, x + 262, hz - 190, g, 12); for (i = 0; i < 3; i++) line(c, x + 6, hz - 430 + i * 44, x + 190 + 50 * hash(i), hz - 434 + i * 44, 'rgba(230,220,200,0.35)', 6); for (i = 0; i < 6; i++) rect(c, x - 300 + 8 * hash(i), hz - 212 - i * 23, 124 - 12 * hash(i * 3), 23, mix(g, ['#7a4a2c', '#3a4a5c', '#6a2c2c'][i % 3], 0.4));
        person(c, x - 104, hz - 188, 236, { sil: mix(g, '#0c0408', 0.45), rim: '#ffb070', rimX: 1, hat: 'curly', long: 1, face: -1, aF: 2.3, bend: 0.2, hold: function (c, hx, hy, u) { line(c, hx, hy, hx + 1.1 * u, hy - 3.6 * u, '#d8362a', 0.36 * u); } }); line(c, x - 330, hz - 190, x + 330, hz - 190, e, 3);
      }
    }, 90);
    mist(c, S, hz - 40, 120, C[2], still ? 0.26 : 0.4, 9, 4);
    if (still) { seaBand(c, S, hz + 18, mix(C[2], C[1], 0.45), '#3a2438', '#ffd8a8', sx); mist(c, S, hz + 22, 40, C[2], 0.34, 7, 9); }
    else if (k === 'deck') pl(c, S, 'far', 0.34, function (c) { cloudRow(c, W, hz + 70, 74, 12, C[4]); cloudRow(c, W, hz + 112, 60, 17, C[5]); });
    else pl(c, S, 'far', 0.34, function (c) { rect(c, -PAD, hz + 38, W + 2 * PAD, 400, C[4]); dunes(c, W, hz + 42, [[0.12, 60, 0.5], [0.44, 38, 0.44], [0.78, 66, 0.56], [1.04, 44, 0.4]], C[4], C[5], rgba(C[9], 0.5)); });
    if (k === 'friday') { var hx = W * 0.8 + par(S, 0.34); rect(c, hx, hz - 6, 74, 46, '#141a34'); rect(c, hx + 52, hz - 22, 9, 18, '#141a34'); rect(c, hx + 14, hz + 8, 15, 14, '#ffc870'); rect(c, hx + 44, hz + 8, 14, 32, '#ffb858'); glow(c, hx + 34, hz + 16, 130, '#ffb050', 0.6); }
    if (!still) mist(c, S, hz + 52, 60, C[10], 0.3, 14, 7);
    if (k === 'chase') {      // the car far ahead with its long trail of dust
      var tx = lerp(W * 0.58, W * 0.7, t), ty = hz + 66; for (i = 0; i < 34; i++) { var u = i / 34, rr = 8 + 62 * u; softPuff(c, tx - 30 - u * W * 0.42, ty - 8 - rr * 0.5 - 6 * sin(T * 2 + i), rr * 1.9, rr, i % 3 ? '#e6bc80' : '#a87040', 0.85 * (1 - u * 0.7)); }
      c.save(); c.translate(tx, ty + sin(T * 17) * 0.8); poly(c, [-38, -8, -38, -20, -12, -23, -8, -36, 14, -36, 20, -22, 40, -18, 40, -8], '#2c1a12'); poly(c, [-34, -24, -58, -40, -54, -45, -28, -30], '#2c1a12'); disc(c, -24, -6, 9, '#180e0a'); disc(c, 25, -6, 9, '#180e0a'); disc(c, 2, -42, 6, '#2c1a12'); disc(c, -38, -16, 3, '#ff4a2a'); glow(c, -38, -16, 26, '#ff4a2a', 0.7); c.restore();
    }
    pl(c, S, 'mid', 0.7, function (c) {
      var i;
      if (still) { poly(c, [-PAD, 566, W * 0.12, 574, W * 0.31, 584, W * 0.35, 600, W * 0.36, 640, W * 0.4, 700, W * 0.42, H + PAD, -PAD, H + PAD], C[6]); poly(c, [W * 0.31, 584, W * 0.35, 600, W * 0.36, 640, W * 0.4, 700, W * 0.42, H + PAD, W * 0.3, H + PAD, W * 0.33, 660, W * 0.29, 620], C[7]); line(c, W * 0.12, 574, W * 0.31, 584, rgba(C[9], 0.5), 2.4); return; }
      if (k === 'deck') { rect(c, -PAD, 588, W + 2 * PAD, 400, C[6]); rect(c, -PAD, 588, W + 2 * PAD, 5, rgba(C[9], 0.55)); for (i = 0; i < 26; i++) line(c, W * 0.5 + (i - 13) * 90, 594, W * 0.5 + (i - 13) * 210, H + 40, C[7], 3); for (i = -2; i < 18; i++) rect(c, i * 118, 548, 6, 42, C[7]); line(c, -PAD, 552, W + PAD, 552, C[7], 4); return; }
      rect(c, -PAD, 578, W + 2 * PAD, 400, C[6]); dunes(c, W, 582, [[-0.02, 34, 0.7, 0.5], [0.58, 22, 0.7, 0.5], [1.0, 46, 0.6]], C[6], C[7], rgba(C[9], 0.45)); for (i = 0; i < 44; i++) leaf(c, hash(i) * W * 1.1 - 60, 616 + hash(i * 3) * 90, hash(i) * W * 1.1 + 50 + 130 * hash(i * 5), 612 + hash(i * 3) * 90, 2.5 + 3 * hash(i * 7), 0.05, rgba(i % 2 ? C[4] : C[7], 0.4));
    });
    // the rider: 5 % of the height, long shadow away from the sun, a little dust behind
    var rx = still ? W * 0.24 + par(S, 0.7) : lerp(W * ({ chase: 0.1, desk: 0.1 }[k] || 0.16), W * ({ chase: 0.32, desk: 0.3 }[k] || 0.43), t), ry = still ? 581 : 612, s = 7, sd = sx > rx ? -1 : 1;
    if (k !== 'friday') poly(c, [rx - 14, ry, rx + 14, ry, rx + 14 + sd * 130, ry + 15, rx - 12 + sd * 130, ry + 17], rgba(C[8], 0.42));
    if (still) { bike(c, rx - 34, ry, s, 0, { empty: 1, rim: '#ffcf9a' }); person(c, rx + 6, ry, 37, { sil: '#1a0f16', rim: '#ffcf9a', rimX: 1, scarf: '#c8372d', wind: 1, time: T, aF: 0.1, aB: 0.1 }); }
    else {
      for (i = 0; i < 9; i++) { var v = (T * 0.8 + i / 9) % 1; if (k !== 'deck') softPuff(c, rx - 18 - v * 74, ry - 3 - v * 11, 9 + v * 26, 6 + v * 13, C[10], 0.6 * (1 - v)); }
      bike(c, rx, ry, s, T * 9, k === 'friday' ? { sil: '#0a0c1a', rim: '#a8b4e0', time: T } : { rim: rgba(C[9], 0.9), rimX: sx > rx ? 1 : -1, time: T });
      if (k === 'friday') { shaft(c, rx + 14, ry - 14, 3, rx + 150, ry + 4, 44, '#ffe0a0', 0.5); glow(c, rx + 14, ry - 14, 26, '#ffe8b8', 0.8); }
      if (k === 'deck') for (i = 0; i < 5; i++) { var bx = rx - 46 - i * 9 + sin(T * 1.4 + i) * 3, by = ry - 62 - 15 * hash(i * 3) - 8 * (i % 2); curve(c, rx - 12, ry - 18, rx - 24, by + 34, bx, by + 10, 'rgba(250,230,220,0.55)', 1); oval(c, bx, by, 8, 10, BAL[i % 6]); }
    }
    if (k === 'desk') for (i = 0; i < 26; i++) { var qx = (hash(i * 3) * W * 1.2 - T * (60 + 90 * hash(i)) + 9 * W) % (W * 1.2) - 60, qy = 120 + hash(i * 7) * 460 + 16 * sin(T * 1.5 + i), qs = 5 + 13 * hash(i * 5); c.save(); c.translate(qx, qy); c.rotate(T * (0.6 + hash(i)) + i); rect(c, -qs * 0.6, -qs * 0.8 * abs(cos(T + i)), qs * 1.2, qs * 1.6 * abs(cos(T + i)) + 1, '#f0dcc4'); c.restore(); }
    if (still || k === 'deck' || k === 'tree') for (i = 0; i < 5; i++) gull(c, (W * (0.2 + 0.1 * i) + T * 9) % W, 250 + 30 * sin(i * 2.1) + 7 * i, 7, T * 0.7 + i, rgba(C[8], 0.75));
    if (!still && k !== 'friday' && k !== 'deck') for (i = 0; i < 60; i++) { c.fillStyle = rgba(C[10], 0.42); c.fillRect((hash(i) * W + T * (70 + 90 * hash(i * 3))) % W, 520 + hash(i * 5) * 150 + sin(T + i) * 4, 10, 1.4); }
    pl(c, S, 'near', 1.9, function (c) { ridge(c, W, 706, 34, k.length + 2.3, C[8], 14); });
  };

  // ------------------------------------------------------------------ link pictures (w4/story-room/LINKS.md): one round thing, still, from above
  // p: {k: thing, x, y, s: place and height as a share of the 16:9 picture}. Side scenes begin and end on them, so the film can cut anywhere
  P.side_dock = function (c, S) {
    var W = S.W, T = S.time, p = S.p, k = p.k, cx = W * p.x, cy = H * p.y, R = p.s * H / 2, i, a;
    function rnd(c, r, f, sd, w, dx, dy) { var q = [], n = 26, i, an; for (i = 0; i < n; i++) { an = i / n * TAU; q.push(cx + (dx || 0) * R + cos(an) * r * R * (1 + (w || 0.012) * (hash(sd + i) - 0.5) * 2), cy + (dy || 0) * R + sin(an) * r * R * (1 + (w || 0.012) * (hash(sd * 2 + i) - 0.5) * 2)); } tone(c, q, f, 2, sd); }
    function arcs(c, r, f, w, a0, a1) { ring(c, cx, cy, r * R, f, w * R, a0, a1); }
    function wood(c, a, b, d) { full(c, W, [[0, a], [0.6, b], [1, a]]); for (var i = 0; i < 9; i++) { rect(c, -PAD, 40 + i * 84, W + 2 * PAD, 4, d); for (var j = 0; j < 6; j++) leaf(c, hash(i * 7 + j) * W, 60 + i * 84 + 50 * hash(j + i), hash(i * 7 + j) * W + 160, 62 + i * 84 + 50 * hash(j + i), 3, 0.05, d); } pool(c, W, cx, cy, W * 0.6, '#ffc070', 0.16, '#0c0604'); }
    function shadow(c) { rnd(c, 1.06, 'rgba(24,8,22,0.5)', 91, 0.02, 0.1, 0.12); }
    pl(c, S, 'dock', 0, function (c) {
      var i, a;
      if (k === 'speaker') {
        wood(c, '#24120c', '#5a3420', '#1c0e0a'); rnd(c, 1.0, '#2c1810', 1); rnd(c, 0.94, '#c08a48', 2); rnd(c, 0.86, '#3a2218', 3); for (i = 6; i > 0; i--) { arcs(c, 0.8 * i / 6, i % 2 ? '#6a4228' : '#8a5a34', 0.05); arcs(c, 0.8 * i / 6 + 0.03, '#d89a54', 0.018, -1.9, -0.3); } rnd(c, 0.2, '#b87a40', 4); rnd(c, 0.12, '#e8b468', 5, 0.02, -0.04, -0.05);
      } else if (k === 'cup' || k === 'espresso') {
        wood(c, '#3a2012', '#8a5a30', '#2c180e'); shadow(c); rnd(c, 1.0, '#cdbfa8', 1); rnd(c, 0.97, '#efe4cc', 2, 0.012, -0.02, -0.03); rnd(c, 0.66, '#c4b094', 3); rnd(c, 0.58, '#8a7a6a', 4, 0.012, 0.05, 0.06); rnd(c, 0.55, '#f8f0dc', 5); rnd(c, 0.46, '#2c140c', 6); rnd(c, 0.43, k === 'cup' ? '#b8804a' : '#6a3416', 7); rnd(c, 0.3, k === 'cup' ? '#e0b880' : '#a8602c', 8, 0.12, -0.06, -0.05); arcs(c, 0.95, '#fff8e4', 0.02, 3.4, 5.2);
        c.save(); c.translate(cx + 0.62 * R, cy + 0.02 * R); rrect(c, -0.06 * R, -0.09 * R, 0.34 * R, 0.18 * R, 0.08 * R, '#efe4cc'); c.restore(); leaf(c, cx - 0.86 * R, cy + 0.34 * R, cx + 0.1 * R, cy + 0.86 * R, 0.035 * R, 0.1, '#a8a098'); oval(c, cx - 0.84 * R, cy + 0.33 * R, 0.13 * R, 0.08 * R, '#c8c0b4', 0.5);
      } else if (k === 'porthole') {
        full(c, W, [[0, '#0c121c'], [1, '#1a2434']]); for (i = 0; i < 8; i++) rect(c, -PAD, i * 96, W + 2 * PAD, 5, '#0a0e16'); shadow(c); rnd(c, 1.0, '#6a4a28', 1); rnd(c, 0.96, '#b8843c', 2, 0.012, -0.015, -0.02); rnd(c, 0.8, '#3a2618', 3); rnd(c, 0.75, '#16283c', 4); c.save(); c.beginPath(); c.arc(cx, cy, 0.74 * R, 0, TAU); c.clip(); rect(c, cx - R, cy + 0.1 * R, 2 * R, R, '#0c1826'); rect(c, cx - R, cy + 0.08 * R, 2 * R, 0.03 * R, '#4a6a88'); for (i = 0; i < 15; i++) { a = cx + (-0.72 + i * 0.1) * R; rrect(c, a, cy + (0.3 + 0.05 * hash(i)) * R, 0.09 * R, 0.6 * R, 5, '#070b12'); disc(c, a + 0.045 * R, cy + (0.27 + 0.05 * hash(i)) * R, 0.045 * R, i % 4 ? '#0a0f18' : '#6a4a34'); } c.restore();
        for (i = 0; i < 8; i++) { a = i / 8 * TAU + 0.2; disc(c, cx + cos(a) * 0.885 * R, cy + sin(a) * 0.885 * R, 0.045 * R, '#5a3a1c'); disc(c, cx + cos(a) * 0.885 * R - 2, cy + sin(a) * 0.885 * R - 3, 0.028 * R, '#f0c878'); } arcs(c, 0.93, '#ffe0a0', 0.022, 3.5, 5.0);
      } else if (k === 'cap') {
        wood(c, '#16181e', '#3a2c28', '#0c0c12'); shadow(c); tone(c, [cx - 0.72 * R, cy + 0.6 * R, cx + 0.72 * R, cy + 0.6 * R, cx + 0.5 * R, cy + 1.16 * R, cx, cy + 1.3 * R, cx - 0.5 * R, cy + 1.16 * R], '#12141e', 3, 5); leaf(c, cx - 0.4 * R, cy + 1.12 * R, cx + 0.3 * R, cy + 1.2 * R, 0.03 * R, -0.1, '#5a6a88'); rnd(c, 1.0, '#1c2036', 1); rnd(c, 0.93, '#b8a98c', 2); rnd(c, 0.88, '#e4d8bc', 3, 0.02, -0.04, -0.05); rnd(c, 0.52, '#f4ead0', 4, 0.08, -0.16, -0.18); for (i = 0; i < 18; i++) { a = i / 18 * TAU; leaf(c, cx + cos(a) * 0.3 * R, cy + sin(a) * 0.3 * R, cx + cos(a) * 0.86 * R, cy + sin(a) * 0.86 * R, 0.014 * R, 0.06, sin(a) + cos(a) > 0 ? '#8a7a78' : '#fff8e4'); } gear(c, cx, cy + 0.8 * R, 0.13 * R, 10, 0, '#c8963c', '#8a5a22');
      } else if (k === 'rope') {
        full(c, W, [[0, '#a88a64'], [0.6, '#d8b888'], [1, '#8a6a4c']]); for (i = 0; i < 40; i++) leaf(c, hash(i) * W, hash(i * 3) * H, hash(i) * W + 90, hash(i * 3) * H + 14, 5, 0.2, i % 2 ? '#c8a478' : '#8a6c50'); shadow(c); for (i = 9; i > 0; i--) { rnd(c, i / 9, '#5a3a26', 20 + i); arcs(c, i / 9 - 0.05, i % 2 ? '#c89a5c' : '#b8864a', 0.085); arcs(c, i / 9 - 0.06, '#f0cc8c', 0.02, 3.2, 5.2); } for (i = 0; i < 90; i++) { a = i * 2.4; var rr = (0.1 + 0.86 * Math.sqrt(i / 90)) * R; leaf(c, cx + cos(a) * rr - 6, cy + sin(a) * rr - 5, cx + cos(a) * rr + 6, cy + sin(a) * rr + 6, 2.4, 0.3, '#7a5230'); } rnd(c, 0.07, '#3a2418', 40);
      } else if (k === 'plate' || k === 'plate1565') {
        var old = k !== 'plate'; wood(c, old ? '#2a120a' : '#4a2c1a', old ? '#6a3820' : '#a87444', old ? '#1c0c08' : '#5a3820'); shadow(c); rnd(c, 1.0, old ? '#6a4028' : '#c4b494', 1, old ? 0.02 : 0.01); rnd(c, 0.96, old ? '#a86c40' : '#efe4cc', 2, 0.014, -0.02, -0.03); rnd(c, 0.68, old ? '#7a4a2c' : '#c8b898', 3); rnd(c, 0.65, old ? '#b87c4a' : '#f8f0dc', 4, 0.012, 0.015, 0.02); arcs(c, 0.82, old ? '#5a3420' : '#4a6a9a', 0.03); for (i = 0; i < 16; i++) { a = i / 16 * TAU; leaf(c, cx + cos(a) * 0.76 * R, cy + sin(a) * 0.76 * R, cx + cos(a + 0.1) * 0.9 * R, cy + sin(a + 0.1) * 0.9 * R, 0.02 * R, 0.3, old ? '#5a3420' : '#4a6a9a'); } arcs(c, 0.94, old ? '#e8a868' : '#ffffff', 0.02, 3.4, 5.2);
      } else if (k === 'lid') {
        wood(c, '#3a2214', '#8a5c34', '#28160c'); shadow(c); rnd(c, 1.0, '#5a2418', 1); rnd(c, 0.95, '#9a4028', 2, 0.012, -0.02, -0.03); rnd(c, 0.72, '#b85434', 3, 0.02, -0.05, -0.06); rnd(c, 0.4, '#d87848', 4, 0.09, -0.16, -0.18); arcs(c, 0.86, '#6a2a1c', 0.03); arcs(c, 0.93, '#ffb080', 0.02, 3.4, 5.2); rnd(c, 0.2, '#2c1410', 5, 0.012, 0.03, 0.04); rnd(c, 0.17, '#4a3028', 6); rnd(c, 0.09, '#c89a68', 7, 0.05, -0.05, -0.05);
      } else if (k === 'clock') {
        full(c, W, [[0, '#14080a'], [0.6, '#3a1614'], [1, '#0c0508']]); for (i = 0; i < 8; i++) gear(c, W * hash(i * 3), H * hash(i * 5), 50 + 60 * hash(i), 12, hash(i), '#2a1214', '#14080a'); shadow(c); rnd(c, 1.0, '#3a1814', 1); rnd(c, 0.95, '#8a3a24', 2); rnd(c, 0.88, '#e8c0a0', 3); rnd(c, 0.6, '#f4d8bc', 4, 0.08, -0.12, -0.14); for (i = 0; i < 12; i++) { a = i / 12 * TAU; line(c, cx + cos(a) * 0.72 * R, cy + sin(a) * 0.72 * R, cx + cos(a) * 0.84 * R, cy + sin(a) * 0.84 * R, '#4a1410', (i % 3 ? 0.03 : 0.06) * R); }
      } else if (k === 'lamp') {
        full(c, W, [[0, '#6a5a18'], [0.6, '#a89420'], [1, '#4a3c14']]); for (i = 0; i < 26; i++) leaf(c, hash(i) * W, hash(i * 3) * H, hash(i) * W + 70, hash(i * 3) * H + 26, 6, 0.2, i % 3 ? '#7a6a1c' : '#7a4a2a'); rect(c, -PAD, cy + 1.3 * R, W + 2 * PAD, 26, '#3a2a18'); shadow(c); rnd(c, 1.0, '#4a3a30', 1); rnd(c, 0.95, '#a8a098', 2, 0.012, -0.02, -0.03); rnd(c, 0.82, '#c89a48', 3); rnd(c, 0.78, '#ffe49a', 4); rnd(c, 0.46, '#fff8dc', 5, 0.06, -0.08, -0.1); for (i = -3; i < 4; i++) line(c, cx + i * 0.2 * R, cy - Math.sqrt(0.6 - 0.04 * i * i) * R, cx + i * 0.2 * R, cy + Math.sqrt(0.6 - 0.04 * i * i) * R, 'rgba(190,130,50,0.45)', 3); arcs(c, 0.9, '#fff4d8', 0.025, 3.4, 5.1);
      } else if (k === 'cheese') {
        wood(c, '#2c1e24', '#6a4a44', '#1c1218'); shadow(c); rnd(c, 1.0, '#a86a1c', 1, 0.016); rnd(c, 0.95, '#e8b03a', 2, 0.014, -0.02, -0.03); rnd(c, 0.66, '#ffd468', 3, 0.05, -0.12, -0.14); [[0.42, -0.36, 0.15], [-0.4, 0.34, 0.18], [0.2, 0.48, 0.11], [-0.5, -0.3, 0.1], [0.02, 0.02, 0.13], [0.62, 0.2, 0.09]].forEach(function (q, j) { rnd(c, q[2], '#9a5e18', 10 + j, 0.04, q[0], q[1]); rnd(c, q[2] * 0.76, '#c88a28', 20 + j, 0.04, q[0] + 0.02, q[1] + 0.025); }); arcs(c, 0.93, '#fff0b0', 0.022, 3.4, 5.2);
      } else if (k === 'glasses') {
        wood(c, '#16261f', '#2c4a3e', '#101c18'); c.save(); c.translate(cx - 1.1 * R, cy + 0.2 * R); c.rotate(-0.06); rect(c, -2.0 * R, -1.5 * R, 4.6 * R, 3.4 * R, 'rgba(10,8,16,0.4)'); rect(c, -2.1 * R, -1.6 * R, 4.6 * R, 3.4 * R, '#f4ead0'); for (i = 0; i < 6; i++) rect(c, -1.9 * R, (-1.2 + i * 0.5) * R, 4.1 * R, 3, '#c8b898'); line(c, -1.8 * R, -0.75 * R, -0.4 * R, -0.85 * R, '#c8261c', 6); c.restore();
        [0, -2.3].forEach(function (dx) { rnd(c, 0.98, 'rgba(20,12,24,0.35)', 60, 0.01, dx + 0.08, 0.1); rnd(c, 0.9, 'rgba(255,240,200,0.45)', 61, 0.01, dx, 0); ring(c, cx + dx * R, cy, 0.93 * R, '#1c0e1a', 0.14 * R); ring(c, cx + dx * R, cy, 0.97 * R, '#d89a4a', 0.03 * R, 3.4, 5.4); leaf(c, cx + (dx - 0.5) * R, cy + 0.3 * R, cx + (dx + 0.1) * R, cy - 0.6 * R, 0.07 * R, 0.1, 'rgba(255,255,246,0.7)'); }); line(c, cx - 1.4 * R, cy - 0.12 * R, cx - 0.9 * R, cy - 0.12 * R, '#1c0e1a', 0.12 * R); line(c, cx + 0.9 * R, cy - 0.2 * R, cx + 2.2 * R, cy + 0.5 * R, '#1c0e1a', 0.09 * R);
      }
    });
    if (k === 'speaker') { a = 0.5 + 0.5 * sin(T * 9); for (i = 1; i < 6; i++) arcs(c, 0.8 * i / 6 + 0.012 * a, 'rgba(255,190,110,' + (0.1 + 0.12 * a).toFixed(2) + ')', 0.02); glow(c, cx, cy, R * 1.5, '#ff9a3a', 0.12 + 0.05 * a); }
    else if (k === 'cup' || k === 'espresso') { steam(c, S, cx - 0.1 * R, cy - 0.1 * R, 0.24 * R, 5, 0.2); }
    else if (k === 'clock') { a = -PI / 2 - floor(T * 2) * 0.105; line(c, cx, cy, cx + cos(a) * 0.68 * R, cy + sin(a) * 0.68 * R, '#8a1c14', 0.05 * R); line(c, cx, cy, cx + cos(-1.75) * 0.44 * R, cy + sin(-1.75) * 0.44 * R, '#4a1410', 0.08 * R); disc(c, cx, cy, 0.08 * R, '#4a1410'); glow(c, cx, cy, R * 1.5, '#ff5a30', 0.16); }
    else if (k === 'lamp') { glow(c, cx, cy, R * 2.6, '#fff0b0', 0.5 + 0.06 * sin(T * 23)); }
    else if (k === 'porthole') { glow(c, cx, cy, R * 1.2, '#4a7aa8', 0.14); }
    else motes(c, S, 12, '#ffe0b0', 0.35, 100, 620);
  };
  // =================================================================== THE PAINTED STAGE (js/story-levels.js)
  // The side stories are drawn by the engine of the level films: painted places, panoramas and people. One entry per shot, in the order of the
  // shots above; length, line and sound stay there. say: the speaker is in the picture (the mouth moves). Without the engine the old pictures play.
  function w(set, time, size, chars, props, o) {
    var q = put({ type: 'wide', set: set, time: time, size: size, move: 'static', chars: chars || [], props: props || [] }, o);
    if (size === 'ews' && q.vista !== 0) q.props.forEach(function (z) { if (z.y === 0) delete z.y; });      // in the wide panoramas the engine puts things on the ground by itself
    return q;
  }
  function put(a, o) { for (var k in o || {}) a[k] = o[k]; return a; }
  function p(id, x, expr, pose, look, o) { return put({ id: id, x: x, expr: expr || 'neutral', pose: pose || 'idle', look: look || null }, o); }
  function o(id, x, s, q) { return put({ id: id, x: x, s: s || 1, y: 0 }, q); }
  function face(set, time, who, expr, q) { return put({ type: 'close', size: 'cu', set: set, time: time, who: who, expr: expr, move: 'push' }, q); }
  function thing(set, time, prop, q) { return put({ type: 'insert', size: 'ecu', set: set, time: time, prop: prop, move: 'push' }, q); }
  function crowd(l, x0, dx, q) { return l.map(function (id, i) { return p(id, x0 + i * dx + (i % 2) * 0.02, 'neutral', 'idle', null, q && q(id, i)); }); }
  var SCENES = {
    /*MEETP*/
    meet_officina: { cast: {}, shots: [
      w('coast', 'day', 'ews', [p('guze', 0.14, 'happy', 'wave', 'left'), p('rider', -0.42, 'surprised', 'idle', 'right')], [o('bike', -0.56, 1)], { say: 1, move: 'push' }),
      { type: 'two', size: 'ms', set: 'coast', time: 'day', say: 1, expr: 'happy', move: 'static', chars: [p('rider', -0.34, 'happy', 'idle', 'guze'), p('guze', 0.34, 'happy', 'idle', 'rider')] },
      w('coast', 'day', 'ws', [p('guze', 0.2, 'surprised', 'point', 'left'), p('rider', -0.46, 'neutral', 'idle', 'guze')], [o('bike', -0.14, 1.15)], { say: 1 }),
      face('coast', 'day', 'rider', 'worried', { say: 1, size: 'mcu', move: 'static' }),
      w('officina', 'golden', 'ws', [p('guze', 0.3, 'happy', 'fix', 'left')], [o('bike', 0.02, 1.2), o('toolbox', 0.5, 0.8), o('crate', -0.5, 1)], { say: 1, move: 'push' }),
      { type: 'two', size: 'mcu', set: 'coast', time: 'day', say: 1, expr: 'happy', move: 'static', chars: [p('rider', -0.36, 'happy', 'idle', 'guze'), p('guze', 0.36, 'happy', 'idle', 'rider')] },
      w('coast', 'day', 'ews', [p('guze', 0.08, 'neutral', 'point', 'right'), p('rider', -0.3, 'neutral', 'idle', 'right')], [o('bike', -0.46, 1)], { say: 1, move: 'pull' })
    ] },
    meet_biblioteca: { cast: {}, shots: [
      w('city', 'day', 'ews', [p('melita', -0.44, 'worried', 'wave', 'right', { walk: 1 }), p('rider', 0.2, 'neutral', 'idle', 'right')], [o('bike', 0.34, 1)], { say: 1, move: 'push' }),
      { type: 'two', size: 'ms', set: 'city', time: 'day', say: 1, expr: 'surprised', move: 'static', chars: [p('melita', -0.34, 'tired', 'idle', 'rider'), p('rider', 0.34, 'surprised', 'idle', 'melita')] },
      thing('city', 'day', 'side_card', { hand: 'melita' }),
      face('city', 'day', 'rider', 'happy', { say: 1, size: 'mcu', move: 'static' }),
      { type: 'two', size: 'mcu', set: 'city', time: 'day', say: 1, expr: 'happy', move: 'static', chars: [p('melita', -0.36, 'happy', 'idle', 'rider'), p('rider', 0.36, 'listen', 'idle', 'melita')] },
      w('city', 'day', 'ws', [p('melita', -0.28, 'happy', 'idle', 'rider'), p('rider', 0.16, 'happy', 'idle', 'melita')], [o('bike', 0.42, 1.1)], { say: 1 }),
      face('city', 'day', 'melita', 'happy', { say: 1, size: 'mcu' })
    ] },
    meet_frutti: { cast: {}, shots: [
      w('night', 'night', 'ews', [p('frutt', 0.3, 'worried', 'wave', 'left'), p('rider', -0.4, 'neutral', 'idle', 'right')], [o('donkey', 0.06, 1.5), o('bike', -0.54, 1)], { say: 1, move: 'push' }),
      { type: 'two', size: 'ms', set: 'night', time: 'night', say: 1, expr: 'worried', move: 'static', chars: [p('rider', -0.36, 'worried', 'idle', 'frutt'), p('frutt', 0.36, 'neutral', 'idle', 'rider')] },
      w('night', 'night', 'ws', [p('frutt', 0.34, 'happy', 'point', 'left'), p('rider', -0.42, 'happy', 'idle', 'right')], [o('donkey', -0.02, 2.3)], { say: 1 }),
      face('night', 'night', 'frutt', 'happy', { say: 1, size: 'mcu', move: 'static' }),
      { type: 'two', size: 'mcu', set: 'night', time: 'night', say: 1, expr: 'happy', move: 'static', chars: [p('rider', -0.36, 'happy', 'idle', 'frutt'), p('frutt', 0.36, 'happy', 'idle', 'rider')] },
      w('night', 'night', 'ews', [p('frutt', 0.26, 'happy', 'idle', 'left'), p('rider', -0.3, 'happy', 'idle', 'right')], [o('donkey', 0.44, 1.5), o('bike', -0.46, 1), o('crate', 0.1, 0.9)], { say: 1, move: 'pull' })
    ] },
    meet_cafe: { cast: {}, shots: [
      w('city', 'dusk', 'ews', [p('cameriere', 0.16, 'happy', 'hold', 'left'), p('rider', -0.34, 'surprised', 'idle', 'right')], [o('bike', -0.48, 1)], { say: 1, move: 'push' }),
      { type: 'two', size: 'ms', set: 'city', time: 'dusk', say: 1, expr: 'happy', move: 'static', chars: [p('rider', -0.34, 'happy', 'hold', 'cameriere'), p('cameriere', 0.34, 'happy', 'idle', 'rider')] },
      face('city', 'dusk', 'cameriere', 'happy', { say: 1, size: 'mcu', move: 'static' }),
      thing('city', 'dusk', 'side_cup', { hand: 'rider' }),
      w('cafe', 'golden', 'ws', [p('cameriere', 0.18, 'happy', 'idle', 'left')], [o('side_cup', -0.04, 0.6, { y: 0.17 })], { say: 1, move: 'pan' }),
      w('city', 'dusk', 'ews', [p('cameriere', -0.2, 'happy', 'wave', 'right'), p('rider', 0.16, 'happy', 'idle', 'left')], [o('bike', 0.32, 1)], { say: 1, move: 'pull' })
    ] },
    /*MEETP-END*/
    side_radio: { cast: { gy: { base: 'guze', hair: '#2a1c14', hatCol: '#34607f', age: 0.25 }, ny: { base: 'nonna', hair: '#5a3826', age: 0.35, glasses: null, tall: 0.92, build: 0.98 } }, shots: [
      w('night', 'night', 'ews', [p('gy', -0.42, 'tired', 'strap', 'right')], [o('bike', -0.3, 1), o('side_home', 0.44, 2)], { weather: 'rain', move: 'push' }),
      w('night', 'night', 'fs', [p('gy', -0.3, 'tired', 'hold', 'ny'), p('ny', 0.22, 'surprised', 'idle', 'gy')], [o('side_home_n', 0.5, 6)], { weather: 'rain' }),
      w('night', 'night', 'ws', [p('gy', -0.5, 'sad', 'hips', 'left')], [o('bike', -0.68, 1), o('side_home', 0.5, 1.1)], { weather: 'rain' }),
      thing('cucina', 'night', 'radio', { hand: 'gy' }),
      face('cucina', 'golden', 'guze', 'happy', { say: 1 }),
      w('cucina', 'night', 'ws', [p('gy', -0.3, 'happy', 'hold', 'ny'), p('ny', 0.28, 'laugh', 'hold', 'gy')], [o('plate', -0.12, 0.8, { y: 0.17 }), o('plate', -0.02, 0.8, { y: 0.17 }), o('pot', 0.1, 1, { y: 0.17 })], { move: 'pull' }),
      w('city', 'dusk', 'ews', [p('guze', -0.16, 'happy', 'hold', 'right')], [], { move: 'push' })
    ] },
    side_seme: { cast: { ck: { base: 'gabbiere', hair: '#2a1c14', glasses: null, hat: 'cap', hatCol: '#34495c', beard: 'moustache' } }, shots: [
      w('mare', 'golden', 'ws', [p('ck', -0.3, 'happy', 'hips', 'right')], [], { move: 'pan' }),
      thing('mare', 'golden', 'side_seed', { hand: 'ck' }),
      w('city', 'golden', 'ws', [p('ck', -0.5, 'determined', 'reach', 'down'), p('frutt', 0.16, 'laugh', 'point', 'ck'), p('pescivendola', 0.42, 'laugh', 'hips', 'ck'), p('ragazzo', 0.68, 'laugh', 'idle', 'ck')], [o('side_sprout', -0.36, 0.8)]),
      w('coast', 'dusk', 'ws', [p('ck', -0.12, 'proud', 'hips', 'right')], [o('side_tree', 0.32, 1.1)]),
      thing('coast', 'golden', 'side_fruit', { move: 'tiltup' }),
      w('coast', 'dusk', 'ws', [p('nonna', -0.3, 'sad', 'pray', 'right')], [o('side_tree', 0.32, 1.1)]),
      { type: 'medium', size: 'ms', set: 'cucina', time: 'golden', move: 'pull', say: 1, expr: 'care', chars: [p('nonna', -0.1, 'care', 'heart', 'right')], props: [o('side_plate', 0.45, 1.4, { y: 0.1 })] },
      w('desert', 'golden', 'ews', [], [o('side_tree', 0.36, 2.6)], { vista: 'dunes', ride: { from: -0.4, to: -0.16 }, move: 'push' })
    ] },
    side_sera: { cast: {}, shots: [
      w('night', 'night', 'ews', [p('corsaro', 0.06, 'neutral', 'idle', 'right')], [o('side_home', 0.4, 2)], { move: 'push' }),
      { type: 'two', size: 'ms', set: 'cafe', time: 'golden', say: 1, expr: 'disgust', move: 'static', chars: [p('corsaro', -0.36, 'neutral', 'idle', 'pescatore'), p('pescatore', 0.36, 'disgust', 'crossed', 'corsaro')] },
      face('cafe', 'golden', 'corsaro', 'guilt', { say: 1, size: 'mcu', move: 'static' }),
      w('cafe', 'night', 'ws', [p('corsaro', -0.24, 'surprised', 'idle', 'up'), p('pescatore', 0.22, 'alarm', 'up', 'up')], [o('cup', -0.05, 0.6, { y: 0.17 }), o('cup', 0.08, 0.6, { y: 0.17 })], { say: 1 }),
      { type: 'two', size: 'mcu', set: 'cafe', time: 'night', say: 1, expr: 'guilt', move: 'static', chars: [p('corsaro', -0.36, 'guilt', 'hold', 'pescatore'), p('pescatore', 0.36, 'listen', 'idle', 'corsaro')], props: [o('side_flame', 0, 1.5, { y: 0.02, air: 1 })] },
      { type: 'two', size: 'mcu', set: 'cafe', time: 'night', say: 1, expr: 'warm', move: 'static', chars: [p('corsaro', -0.36, 'happy', 'hold', 'pescatore'), p('pescatore', 0.36, 'warm', 'heart', 'corsaro')], props: [o('side_flame', 0, 1.5, { y: 0.02, air: 1 })] },
      w('night', 'night', 'ws', crowd(['bambina', 'melita', 'ragazzo', 'frutt', 'pescivendola'], -0.5, 0.26), [-0.4, -0.14, 0.12, 0.38, 0.64].map(function (x) { return o('side_flame', x, 0.8, { y: 0.14, air: 1 }); })),
      { type: 'medium', size: 'ms', set: 'night', time: 'night', say: 1, expr: 'laugh', move: 'pan', chars: [p('pescatore', -0.3, 'laugh', 'heart', 'right'), p('corsaro', 0.34, 'happy', 'idle', 'pescatore')] },
      w('harbour', 'night', 'ws', crowd(['corsaro', 'pescatore', 'bambina', 'melita', 'ragazzo', 'frutt', 'pescivendola', 'poliziotto'], -0.62, 0.17), [-0.54, -0.37, -0.2, -0.03, 0.14, 0.31, 0.48, 0.65].map(function (x) { return o('side_flame', x, 0.8, { y: 0.14, air: 1 }); }), { move: 'crane', angle: 'high' })
    ] },
    side_capitano: { cast: {}, shots: [
      w('harbour', 'night', 'ews', crowd(['melita', 'gan', 'frutt', 'madre', 'ragazzo', 'bambina', 'pescivendola', 'poliziotto', 'professore'], -0.78, 0.1), [o('side_ferry', 0.34, 2.4, { y: 0.12, air: 1 })], { move: 'tiltup', vista: 0 }),
      thing('mare', 'night', 'side_gauge', {}),
      w('coast', 'dusk', 'ews', [], [o('side_ferry', -0.2, 1.4, { y: 0.02, air: 1, go: { x: 0.06 } })], { vista: 'sea', move: 'track' }),
      w('mare', 'dusk', 'fs', [p('capitano', -0.2, 'sad', 'behind', 'right')], []),
      face('mare', 'dusk', 'capitano', 'sad', { who: 'capitano' }),
      w('desert', 'dusk', 'ws', [p('corsaro_grande', -0.18, 'angry', 'hold', 'right')], [o('cables', 0.1, 1.2)], { vista: 'wreck', angle: 'low' }),
      w('desert', 'golden', 'ews', [], [], { vista: 'wreck', ride: { from: -0.6, to: -0.3 }, move: 'push' })
    ] },
    side_biglietto: { cast: { oma: { base: 'madre', hat: 'none', hairStyle: 'long', hair: '#3a2418', top: '#b8322a', bottom: '#8a2420', age: 0.2, outfit: 'dress' }, opa: { base: 'ragazzo', hair: '#2a1c14', hat: 'cap', top: '#4a5a6a', tall: 1, age: 0.3 } }, shots: [
      w('mine', 'dark', 'ews', [], [], { land: 'galleria_mdina', ride: { x: -0.5, still: 1, light: true } }),
      thing('mine', 'dark', 'side_ticket', { hand: 'rider', land: 'galleria_mdina' }),
      w('desert', 'golden', 'ews', [], [o('side_train', 0.7, 1, { y: 0.02, go: { x: 0.2 } })], { vista: 'city' }),
      w('desert', 'golden', 'ws', [], [o('side_train', 0.62, 1.12, { go: { x: 0.3 } })], { vista: 'city' }),
      w('mine', 'golden', 'ws', [p('oma', -0.3, 'alarm', 'reach', 'right')], [o('side_ticket', -0.12, 0.5, { by: 'oma' })], { land: 'ferrovia_floriana' }),
      w('mine', 'golden', 'fs', [p('oma', -0.14, 'angry', 'reach', 'right')], [o('side_crack', 0.2, 1.2, { y: 0.43, air: 1 })], { place: 0, move: 'push' }),
      { type: 'two', size: 'ms', set: 'city', time: 'golden', move: 'static', chars: [p('oma', -0.34, 'laugh', 'crossed', 'opa'), p('opa', 0.34, 'happy', 'behind', 'oma')] },
      w('mine', 'dark', 'ews', [], [], { land: 'galleria_mdina', ride: { from: -0.5, to: 0.1, light: true } })
    ] },
    side_elefantino: { cast: {}, shots: [
      w('cave', 'day', 'ews', [p('rider', -0.5, 'scared', 'hold', 'right')], [o('lantern', -0.44, 1), o('side_shade', 0.12, 2.6)], { vista: 'cathedral', move: 'tiltup' }),
      w('desert', 'golden', 'ws', [], [o('side_ele', -0.5, 0.625), o('side_ele', 0.3, 1.05)], { vista: 'convoy', angle: 'low' }),
      w('desert', 'golden', 'ws', [], [o('side_ele', 0.14, 1.562)], { vista: 'convoy', angle: 'low' }),
      w('coast', 'golden', 'ws', [], [o('side_ele', 0.6, 0.95), o('side_ele', 0.02, 0.65), o('side_ele', -0.36, 0.425), o('side_ele', -0.62, 0.275), o('side_ele', -0.8, 0.175)], { vista: 'cliffs' }),
      w('coast', 'golden', 'fs', [p('bambina', -0.2, 'happy', 'reach', 'right')], [o('side_ele_l', 0.22, 1.9)], {}),
      w('cave', 'dark', 'ws', [p('rider', -0.4, 'happy', 'hold', 'right')], [o('side_shade', 0.5, 0.9), o('lantern', -0.3, 0.8, { y: 0.16, air: 1 }), o('side_ele', 0.06, 0.287)], { place: 0, say: 1 }),
      w('cave', 'dark', 'fs', [p('rider', -0.32, 'happy', 'reach', 'right')], [o('bread', -0.12, 0.7, { by: 'rider' }), o('side_ele_l', 0.2, 1.9)], { place: 0 }),
      w('cave', 'golden', 'ws', [p('rider', -0.16, 'happy', 'idle', 'right')], [o('side_ele', 0.16, 0.287, { go: { x: 0.28 } })], { say: 1 })
    ] },
    side_fratello: { cast: { bro: { base: 'faro', hair: '#8a4a22' } }, shots: [
      w('coast', 'dusk', 'ews', [p('faro', -0.22, 'happy', 'idle', 'bro'), p('bro', -0.15, 'happy', 'idle', 'faro')], [o('side_light', -0.5, 2.2)], { vista: 'cliffs' }),
      w('arca', 'dusk', 'ws', [p('rider', -0.3, 'confused', 'idle', 'gabbiere'), p('gabbiere', 0.22, 'thinking', 'behind', 'right')], [], { land: 'arca_ponte', say: 1 }),
      w('desert', 'dusk', 'ews', [p('bro', -0.4, 'alarm', 'reach', 'up')], [], { vista: 'ark' }),
      face('cielo', 'dusk', 'gabbiere', 'sad', { say: 1 }),
      w('cielo', 'dusk', 'ws', [p('rider', -0.36, 'surprised', 'point', 'right'), p('gabbiere', -0.05, 'surprised', 'idle', 'right')], [o('side_spark', 0.5, 1.6, { y: 0.24, air: 1 })], { say: 1, land: 'arca_ponte' }),
      w('coast', 'night', 'ews', [p('bro', -0.26, 'happy', 'wave', 'up')], [o('side_flash', -0.5, 2.2)], { vista: 'cliffs' }),
      face('cielo', 'night', 'gabbiere', 'happy', { say: 1 }),
      w('coast', 'night', 'ews', [p('bro', -0.26, 'happy', 'wave', 'up')], [o('side_flash', -0.5, 2.2)], { vista: 'cliffs' })
    ] },
    side_pentola: { cast: {}, shots: [
      w('desert', 'golden', 'ews', [p('nonna', -0.5, 'care', 'idle', 'up'), p('guze', -0.42, 'worried', 'point', 'up')], [], { vista: 'ark', move: 'push' }),
      w('city', 'day', 'fs', [p('guze', -0.34, 'proud', 'up', 'nonna'), p('nonna', 0.36, 'surprised', 'heart', 'guze')], [o('pot', 0, 1), o('side_balloons', 0, 4, { y: 0.24, air: 1 })], { say: 1 }),
      { type: 'medium', size: 'mcu', set: 'city', time: 'day', move: 'static', say: 1, expr: 'doubt', chars: [p('nonna', -0.1, 'doubt', 'spoon', 'right')], props: [] },
      w('isole', 'day', 'ews', [], [o('pot', -0.1, 3.4, { y: 0.24, air: 1, go: { x: 0.05, y: 0.6 } }), o('side_balloons', -0.1, 9, { y: 0.32, air: 1, go: { x: 0.05, y: 0.68 } })], { move: 'drone', angle: 'low' }),
      w('isole', 'day', 'ws', [], [o('gull', -0.1, 2.6, { y: 0.55, air: 1, go: { x: 0.35, y: 0.75 } }), o('side_spoon', -0.24, 1.7, { y: 0.5, rot: 1.2, air: 1, go: { x: 0.21, y: 0.7 } }), o('pot', -0.55, 1.6, { y: 0.2, air: 1 }), o('side_balloons', -0.55, 5, { y: 0.29, air: 1 })], {}),
      w('arca', 'dusk', 'ws', [p('rider', -0.26, 'happy', 'spoon', 'pot')], [o('pot', 0.04, 1.2), o('side_balloons', 0.04, 4, { y: 0.1, air: 1 })], { land: 'arca_ponte', say: 1 }),
      w('isole', 'dusk', 'ews', [], [], { vista: 'islands', ride: { from: -0.4, to: -0.1 }, move: 'push' })
    ] },
    side_mestolo: { cast: {}, shots: [
      w('assedio', 'dusk', 'ews', [], [], { vista: 'siege', ride: { from: -0.7, to: -0.45 }, weather: 'embers' }),
      w('assedio', 'dusk', 'ws', [p('gan', -0.5, 'happy', 'idle', 'madre'), p('bambina', -0.32, 'happy', 'idle', 'madre'), p('madre', 0.24, 'warm', 'spoon', 'left')], [o('fire', 0.02, 1), o('pot', 0.02, 1.8, { y: 0.06 })], { say: 1 }),
      face('assedio', 'dusk', 'madre', 'warm', { say: 1 }),
      { type: 'two', size: 'ms', set: 'assedio', time: 'dusk', say: 1, expr: 'care', move: 'static', chars: [p('rider', -0.36, 'listen', 'idle', 'madre'), p('madre', 0.34, 'care', 'spoon', 'rider')] },
      w('assedio', 'dusk', 'ws', [p('rider', -0.18, 'happy', 'stir', 'madre'), p('madre', 0.24, 'happy', 'hold', 'gan'), p('gan', 0.48, 'happy', 'hold', 'madre'), p('bambina', 0.64, 'happy', 'hold', 'madre')], [o('fire', 0.02, 1), o('pot', 0.02, 1.8, { y: 0.06 })], { say: 1 }),
      thing('assedio', 'dusk', 'side_ladle', { hand: 'madre' }),
      w('assedio', 'golden', 'ews', [], [], { vista: 'siege', ride: { from: -0.2, to: 0.2 } }),
      { type: 'medium', size: 'ms', set: 'cucina', time: 'golden', say: 1, expr: 'surprised', move: 'static', chars: [p('nonna', 0.2, 'surprised', 'hold', 'rider'), p('rider', -0.5, 'happy', 'idle', 'nonna')], props: [o('side_ladle', 0, 1, { by: 'nonna' })] },
      { type: 'two', size: 'mcu', set: 'cucina', time: 'golden', say: 1, expr: 'warm', move: 'static', chars: [p('rider', -0.36, 'warm', 'idle', 'nonna'), p('nonna', 0.36, 'love', 'heart', 'rider')] }
    ] },
    side_orologiaio: { cast: { kid: { base: 'gan', hat: 'none', hair: '#1c1720', hairStyle: 'short', top: '#4a3560', bottom: '#2c2436' } }, shots: [
      w('city', 'dusk', 'ews', [p('kid', -0.36, 'happy', 'idle', 'right')], [], { colossus: 'side_dial', hour: 9, move: 'crane' }),
      thing('orologio', 'golden', 'side_watch', {}),
      w('harbour', 'dusk', 'ews', [p('kid', -0.4, 'alarm', 'reach', 'right')], [o('side_ferry', 0.25, 1.4, { y: 0.13, air: 1, go: { x: 0.55, s: 1.15 } })], { vista: 0 }),
      w('mare', 'dusk', 'ws', [p('kid', -0.2, 'sad', 'idle', 'right')], [o('side_ferry', 0.42, 0.3, { y: 0.17, air: 1, go: { x: 0.52 } })]),
      w('orologio', 'golden', 'fs', [p('orologiaio', -0.2, 'determined', 'fix', 'right')], [o('side_clock', 0.2, 1.2)], { move: 'push' }),
      face('orologio', 'dusk', 'orologiaio', 'angry', { angle: 'low', who: 'orologiaio' }),
      w('desert', 'dusk', 'ews', [], [], { vista: 'clock', ride: { from: -0.4, to: -0.16 }, move: 'push' })
    ] },
    serata_nativos: { cast: {}, shots: [
      w('night', 'night', 'ews', [p('guze', 0.16, 'happy', 'idle', 'right'), p('pescivendola', 0.24, 'happy', 'idle', 'left')], [o('side_home', 0.44, 2)], { move: 'push' }),
      w('cafe', 'golden', 'ws', [p('corsaro', -0.5, 'sly', 'hold', 'right'), p('guze', -0.2, 'happy', 'hold', 'pescivendola'), p('pescivendola', 0.16, 'proud', 'hold', 'guze'), p('pescatore', 0.48, 'doubt', 'hold', 'left')], [o('side_cards', -0.02, 0.9, { y: 0.2, air: 1, front: 1 })], { say: 1 }),
      thing('cafe', 'golden', 'side_cards', {}),
      face('cafe', 'golden', 'corsaro', 'sly', { say: 1 }),
      w('cafe', 'golden', 'ws', [p('corsaro', -0.5, 'guilt', 'shrug', 'pescivendola'), p('guze', -0.2, 'laugh', 'idle', 'corsaro'), p('pescivendola', 0.16, 'laugh', 'point', 'corsaro'), p('pescatore', 0.48, 'laugh', 'heart', 'corsaro')], [], { say: 1 }),
      { type: 'two', size: 'ms', set: 'cafe', time: 'golden', say: 1, expr: 'fun', move: 'static', chars: [p('corsaro', -0.36, 'fun', 'heart', 'guze'), p('guze', 0.36, 'happy', 'crossed', 'corsaro')] },
      w('night', 'night', 'ws', [p('guze', -0.2, 'happy', 'wave', 'rider'), p('rider', 0.2, 'happy', 'idle', 'guze')], [o('side_home', 0.66, 1.1)], { say: 1 })
    ] }
  };
  // things the engine does not have: middle of a box of 100 units, ground at +46
  // painted pieces: art-src/special/*.js. Big things have a small s in the shot and are drawn bigger here (grow), so that the round shadow of the stage hides under them; spGround() is the painted one
  var DIAL = ['special/clk_dial', 'special/clk_h', 'special/clk_m'];
  function spArt(c, id, x, y, k, o) { var A = RB.paint; return !!(A && A.drawArt && A.drawArt(c, 'special/' + id, x, y, put({ scale: k }, o))); }
  function spGrow(c, k) { c.translate(0, 46); c.scale(k, k); c.translate(0, -46); }
  function spGround(c, x, w, o, a) { var A = RB.paint; if (!(o && o.frozen) && A && A.drawArt) A.drawArt(c, 'special/nx_shade', x, 47, { w: w, tint: '#141020', tintA: 0.35, alpha: a || 0.85 }); }
  function clockArt(c, x, y, r, h, o) { var k = r / 46 / 4.4; if (!spArt(c, 'clk_dial', x, y, k, o)) return false; spArt(c, 'clk_h', x, y, k, { rot: h / 12 * TAU }); spArt(c, 'clk_m', x, y, k, { rot: h * TAU }); return true; }
  // the little elephant: far legs, body, trunk, tusk, near legs, ear
  function eleArt(c, t, f, walk, o) {
    var a = walk ? t * 3.1 : 0, w = function (p) { return walk ? sin(a + p) * 0.24 : 0; }, b = walk ? abs(sin(a)) * 1.2 : 0.5 * sin(t * 1.4), k = 0.2; c.save(); if (f < 0) c.scale(-1, 1); spGround(c, 0, 128, o);
    spArt(c, 'ele_leg_b', 15, 1.4 - max(0, w(PI)) * 3, k, { rot: w(PI) }); spArt(c, 'ele_leg_b', -22, 1.4 - max(0, w(0)) * 3, k, { rot: w(0) }); c.translate(0, -b); spArt(c, 'ele_body', 0, 0, k);
    spArt(c, 'ele_trunk', 53, -16, k, { rot: 0.1 * sin(t * 1.3) - 0.04 }); spArt(c, 'ele_tusk', 45, -12, k); c.translate(0, b); spArt(c, 'ele_leg', 24, 1.4 - max(0, w(0.4)) * 3, k, { rot: w(0.4) }); spArt(c, 'ele_leg', -31, 1.4 - max(0, w(PI + 0.4)) * 3, k, { rot: w(PI + 0.4) }); c.translate(35, -31 - b); c.scale(1 - 0.16 * max(0, sin(t * 2.1)), 1); spArt(c, 'ele_ear', 0, 0, k * 1.12); c.restore();
  }
  var ART = { pics: { side_tree: ['sets/cu_tree', 'special/nx_shade'], side_light: ['world/tower', 'special/nx_shade'], side_flash: ['world/tower', 'special/nx_shade'], side_ferry: ['world/ship', 'special/foam'], side_home: ['world/house_f', 'world/house_f_lit', 'special/nx_shade'], side_home_n: ['world/house_f', 'world/house_f_lit'], side_seed: 'special/seed', side_sprout: 'special/sprout', side_fruit: 'special/fruit', side_plate: 'special/plate', side_flame: ['special/flame', 'special/candle'], side_crack: 'special/crack_t', side_shade: ['special/ele_shade', 'special/nx_shade'],
    side_ele_l: ['special/ele_body', 'special/nx_shade'], side_ele: ['special/ele_body', 'special/ele_leg', 'special/ele_leg_b', 'special/ele_ear', 'special/ele_trunk', 'special/ele_tusk', 'special/nx_shade'], side_balloons: ['special/bal_red', 'special/bal_yel', 'special/bal_blu', 'special/bal_grn', 'special/bal_vio'], side_cards: ['special/card_0', 'special/card_1', 'special/card_2', 'special/card_3'], side_gauge: ['special/gauge', 'special/gauge_n'], side_ladle: 'special/ladle', side_spoon: 'special/spoon', side_cup: 'special/cup', side_ticket: 'special/ticket', side_card: 'special/libcard',
    side_train: ['special/tr_car', 'special/tr_loco', 'special/tr_wheel', 'special/tr_arm', 'special/nx_shade', 'sets/d_puff0', 'sets/d_puff1'], side_watch: DIAL.concat(['special/clk_crown']), side_clock: DIAL.concat(['special/clk_feet']), side_dial: DIAL }, colossi: { side_dial: function (c, W, t, tm, sh) { var h = sh && sh.hour != null ? sh.hour : 9; glow(c, W * 0.62, 262, 340, '#ffd890', 0.5); clockArt(c, W * 0.62, 262, 200, h); glow(c, W * 0.62, 262, 190, '#ffedb8', 0.22); } }, props: {
    side_seed: function (c, t) { c.rotate(t * 0); glow(c, 0, 0, 74, '#ffe0a0', 0.4); spArt(c, 'seed', 0, 4, 0.36); },
    side_sprout: function (c, t) { c.rotate(t * 0); spArt(c, 'sprout', 0, 0, 0.625); },
    side_fruit: function (c, t) { c.rotate(0.03 * sin(t * 1.1)); spArt(c, 'fruit', 0, 4, 0.294); },
    side_plate: function (c, t) { c.rotate(t * 0); spArt(c, 'plate', 0, 24, 0.294); },
    side_tree: function (c, t, o) { spGrow(c, 10); spGround(c, 0, 96, o); c.rotate(0.006 * sin(t * 0.9)); art(c, 'sets/cu_tree', 0.47); },
    side_ferry: function (c, t) { spGrow(c, 10); art(c, 'world/ship', 0.36); for (var i = 0; i < 7; i++) glow(c, -14 + i * 5, 22, 5, '#ffd890', 0.7); glow(c, -4, 20, 34, '#ffb860', 0.4 + 0.02 * sin(t * 3)); spArt(c, 'foam', sin(t * 1.2) * 1.4, 41, 0.228, { alpha: 0.7, tint: '#35607e', tintA: 0.3 }); },
    side_ele: function (c, t, o) { spGrow(c, 8); eleArt(c, t, 1, 1, o); }, side_ele_l: function (c, t, o) { eleArt(c, t, -1, 0, o); },
    side_home: function (c, t, o) { spGrow(c, 10); spGround(c, 41, 112, o); art(c, 'world/house_f', 1.02, '#1a2850', 0.42); art(c, 'world/house_f_lit', 1.02); glow(c, -22, -6, 70, '#ffb050', 0.42 + 0.02 * sin(t * 3)); glow(c, 0, 44, 80, '#ff9a3a', 0.2); },
    side_home_n: function (c, t, o) { c.translate(-41, -38 + t * 0); spGround(c, 41, 104, o); art(c, 'world/house_f', 1.02, '#1a2850', 0.42); art(c, 'world/house_f_lit', 1.02); glow(c, 19, -6, 60, '#ffb050', 0.4 + 0.02 * sin(t * 3)); glow(c, 41, 20, 60, '#ff9a3a', 0.2); },      // closer: middle of the house at x, foot at y = 0
    side_flame: function (c, t) { var q = 1 + 0.06 * sin(t * 13) + 0.04 * sin(t * 7.3); glow(c, 0, -14, 150 * q, '#ff9a3a', 0.4); glow(c, 0, -14, 54 * q, '#ffd080', 0.6); spArt(c, 'candle', 0, 0, 0.25); c.save(); c.translate(0, 2); c.transform(1, 0, 0.08 * sin(t * 5.1), q, 0, 0); spArt(c, 'flame', 0, 0, 0.25); c.restore(); },
    side_spark: function (c, t) { var q = t % 4.2, on = [0.5, 1.2, 1.9].some(function (x) { return q > x && q < x + 0.34; }) ? 1 : 0.12; glow(c, 0, 0, 90, '#ffd890', on); glow(c, 0, 0, 24, '#fffbe8', on); },
    side_crack: function (c, t) { c.rotate(t * 0); spArt(c, 'crack_t', 0, 0, 0.5); glow(c, -8, 0, 40, '#ffe0a0', 0.3); },
    side_shade: function (c, t, o) { spGrow(c, 10); spGround(c, 8, 150, o, 1); spGrow(c, 1 + 0.012 * sin(t * 1.3)); spArt(c, 'ele_shade', 0, 0, 0.19); },
    side_light: function (c, t, o) { spGrow(c, 10); spGround(c, 0, 90, o); tower(c, 0.75 + 0.25 * sin(t * 0.8), 1); },
    side_flash: function (c, t, o) { c.rotate(t * 0); var q = t % 4.2, on = [0.5, 1.2, 1.9].some(function (x) { return q > x && q < x + 0.34; }); spGrow(c, 10); spGround(c, 0, 90, o); tower(c, on ? 1 : 0.06, 0); },
    side_balloons: function (c, t) { var s = 11, k = 12, i, P = [], N = ['red', 'yel', 'blu', 'vio', 'grn'], q; for (i = 0; i < k; i++) P.push([(hash(i * 3.1) - 0.5) * 5.6 * s + sin(t * 0.9 + i) * 0.25 * s, 46 - (4.4 + hash(i * 1.7) * 3.4) * s + sin(t * 1.1 + i * 2) * 0.18 * s]); P.forEach(function (z) { curve(c, 0, 46, z[0] * 0.3, 46 - 2 * s, z[0], z[1] + 0.9 * s, '#4a3028', 0.7); curve(c, -0.3, 46, z[0] * 0.3 - 0.3, 46 - 2 * s, z[0] - 0.3, z[1] + 0.9 * s, '#c89a68', 0.25); }); P.forEach(function (z, i) { q = z[0] * 0.012; spArt(c, 'bal_' + N[i % 5], z[0], z[1], 0.19, { rot: q + 0.05 * sin(t + i) }); }); },
    side_cards: function (c, t) { c.rotate(t * 0); for (var i = 0; i < 4; i++) spArt(c, 'card_' + i, (i - 1.5) * 21, abs(i - 1.5) * 5, 0.42, { rot: (i - 1.5) * 0.17 }); },
    side_gauge: function (c, t) { spArt(c, 'gauge', 0, 0, 1 / 3); spArt(c, 'gauge_n', 0, 0, 1 / 3, { rot: PI * lerp(0.95, 0.81, part(t, 0.6, 3)) + sin(t * 21) * 0.008 }); glow(c, -26, 18, 40, '#ff3a20', 0.3 + 0.2 * max(0, sin(t * 5))); },
    side_ladle: function (c, t) { c.rotate(t * 0); spArt(c, 'ladle', 0, 0, 0.294); }, side_spoon: function (c, t) { c.rotate(t * 0); spArt(c, 'spoon', 0, 0, 0.294); }, side_ticket: function (c, t) { c.rotate(t * 0); spArt(c, 'ticket', 0, 0, 0.26); }, side_card: function (c, t) { c.rotate(t * 0); spArt(c, 'libcard', 0, 0, 0.26); },
    side_cup: function (c, t) { spArt(c, 'cup', 0, 0, 1 / 4.6); for (var i = 0; i < 9; i++) { var u = (t * 0.22 + i / 9) % 1; glow(c, -6 + sin(i * 2.4) * 12 + sin(t * 1.3 + i + u * 4) * 5, -26 - u * 48, 9 + 12 * u, '#fff4e0', 0.34 * sin(u * PI)); } },
    side_watch: function (c, t) { c.rotate(0.03 * sin(t * 1.2)); glow(c, 0, 0, 80, '#ffd890', 0.25); spArt(c, 'clk_crown', 0, 8, 0.27); clockArt(c, 0, 8, 38, 9 + t / 3600); },
    side_clock: function (c, t) { spArt(c, 'clk_feet', 0, 0, 1 / 2.4); clockArt(c, 0, 0, 38, 3 + t * 0.004); },
    // the Sunday train, children wave from the windows
    side_train: function (c, t, o) {
      spGrow(c, 5); var i, j, u, x, k = 1 / 2.4, a = o && o.frozen ? 0 : t, b, W = [-380, -272, -202, -94, -24, 84, 146, 184, 222, 262];
      c.rotate(t * 0); spGround(c, -40, 820, o, 0.8); for (i = 0; i < 10; i++) { u = (a * 0.35 + i / 10) % 1; RB.paint && RB.paint.drawArt && RB.paint.drawArt(c, 'sets/d_puff' + (i % 2), 286 - u * 230, -76 - u * 50 - 8 * hash(i), { h: 20 + u * 58, rot: hash(i) * 6 + u, alpha: 0.85 * (1 - u) * min(1, u * 8), tint: '#f6e6d0', tintA: 0.6 }); }
      for (i = 0; i < 3; i++) { x = -326 + i * 178; b = abs(sin(a * 5 + i * 1.7)) * 0.8; spArt(c, 'tr_car', x, -b, k); [-20, 60].forEach(function (q, n) { if (n === i % 2 || i === 1) spArt(c, 'tr_arm', x + q + 14, 1 - b, k, { rot: 0.25 + 0.4 * sin(a * 7 + i * 2 + n) }); }); }
      spArt(c, 'tr_loco', 232, -abs(sin(a * 5)) * 0.8, k); for (j = 0; j < 10; j++) { b = j > 5 ? 17 : 13; spArt(c, 'tr_wheel', W[j], 46 - b, k * b / 16, { rot: a * 5 }); }
      c.strokeStyle = '#17101a'; c.lineWidth = 4.4; c.lineCap = 'round'; c.beginPath(); x = cos(a * 5) * 8; b = sin(a * 5) * 8; c.moveTo(146 + x, 29 + b); c.lineTo(262 + x, 29 + b); c.stroke(); c.strokeStyle = '#a69c84'; c.lineWidth = 1.6; c.stroke();
      glow(c, 326, -16, 46, '#ffe6a4', 0.5);
    }
  } };
  function art(c, id, k, tint, ta) { var A = RB.paint; if (A && A.drawArt) A.drawArt(c, id, 0, 46, tint ? { scale: k, tint: tint, tintA: ta } : { scale: k }); }
  function tower(c, k, beam) { if (beam) { c.save(); c.translate(0, -44); c.rotate(-0.12); shaft(c, 0, 0, 2, 190, 0, 60, '#ffe6b0', 0.5 * k); c.restore(); } art(c, 'world/tower', 0.44, '#1c2a52', 0.4); glow(c, 0, -42, 44, '#ffd890', 0.8 * k); glow(c, 0, -42, 12, '#fffbe8', k); }
  // one silent session of the engine per story; it shows exactly the shot and the second this player is at
  var stage = null, stageT = 0;
  function stageFree() { var s = stage; stage = null; if (stageT) { root.clearTimeout(stageT); stageT = 0; } if (s) { try { s.ses.stop(); } catch (e) { /* already gone */ } s.cv.width = s.cv.height = 1; } }
  function stageFor(id, w0, h0) {
    var L = RB.storyLevels, D = SCENES[id], T, ep; if (!D || !HAS_DOM || !L || !L.film || !L.addArt) return null;
    if (stage && stage.id === id) { if (stage.cv.width !== w0 || stage.cv.height !== h0) { stage.cv.width = w0; stage.cv.height = h0; } return stage; }
    stageFree(); if (!ART.done) { ART.done = 1; L.addArt(ART); }
    LIST.forEach(function (s) { if (s.id === id) T = s; }); if (!T) return null;
    ep = { id: id, set: D.shots[0].set, time: D.shots[0].time, cast: D.cast, shots: D.shots.map(function (q, i) { var z = T.shots[i] || {}, r = put({ d: z.d || 4 }, q); if (q.say) { r.who = z.who; r.line = z.line; } else r.oneway = 1; delete r.say; return r; }) };
    var cv = mk(w0, h0), ses = cv && L.film(ep, { canvas: cv, silent: true, panel: true, keepSets: true }); if (!ses || !ses.at) return null;
    ses.preload(); return (stage = { id: id, cv: cv, ses: ses, n: D.shots.length });
  }
  function onStage(c, S) {
    var i = S.p && S.p.i, D = S.p && SCENES[S.p._id]; if (i == null || !D || !D.shots[i] || onStage.off) return false;
    var m = c.getTransform ? abs(c.getTransform().a) : 1, q = clamp(Math.round((m || 1) * 20) / 20, 0.5, 1.3), s = null;
    try {
      s = stageFor(S.p._id, Math.round(S.W * q), Math.round(H * q)); if (!s) return false;
      s.ses.at(i, S.time, S.t > 0.02 ? S.time / S.t : 0); if (!s.ses.ready() && S.time < (i ? 0.2 : 1)) { rect(c, 0, 0, S.W, H, vgrad(c, 0, H, [[0, '#2a1c20'], [1, '#120c10']])); return true; }      // the first pictures are still on their way
      c.save(); c.globalAlpha = 1; c.drawImage(s.cv, 0, 0, S.W, H); c.restore();
      if (stageT) root.clearTimeout(stageT); stageT = root.setTimeout(stageFree, 4000);
    } catch (e) { onStage.off = true; if (root.console && console.warn) console.warn('story-side stage', e && e.stack || e); return false; }
    return true;
  }
  LIST.forEach(function (s) { if (SCENES[s.id]) s.shots.forEach(function (q, i) { q.p.i = i; if (SCENES[s.id].shots[i]) q.cam = [0, 0, 1, 0, 0, 1]; }); });      // the engine moves the camera itself
  // =================================================================== REGISTRATION
  // Every painter call is wrapped, so a drawing error never stops a scene.
  function ownOf(p) { return p._id + (p.x || '') + ':' + p.n; }      // the name of a picture in the store of painted layers
  function wrap(fn) {
    return function (c, S) {
      if (onStage(c, S)) return;
      if (!S.p) S.p = {}; if (S.p.n == null) S.p.n = 0; c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.globalAlpha = 1; 
      var own = curOwn = ownOf(S.p), nx = NEXT[own]; if (own === nextOwn) nextOwn = ''; freePlanes(own); if (jobs.length) runJobs(own);
      if (S.p.b != null) { var S0 = S; S = Object.create(S0); S.t = S.p.a + (S.p.b - S.p.a) * S0.t; S.time = (S0.time || 0) + (S.p.s || 0); }      // one picture under several lines goes on where it was
      NOWT.t = S.t; NOWT.time = S.time; var z = S.p.snap, k; if (S.p.low) { c.translate(S.W / 2, 640); c.transform(1.07, 0, 0, 1.13, 0, 0); c.translate(-S.W / 2, -640); }      // seen from below: taller, the ground sinks
      if (S.p.z) { c.translate(S.W * S.p.z[0], H * S.p.z[1]); c.scale(S.p.z[2], S.p.z[2]); c.translate(-S.W * S.p.z[0], -H * S.p.z[1]); }      // second, closer framing of a picture
      noHand = !!ALONE[S.p._id + ':' + S.p.n];
      if (z && !(RB.cine && RB.cine.reduced && RB.cine.reduced())) { var zx = S.W * z.x + z.ox; k = clamp((S.t - z.t) / z.d, 0, 1); k = 1 + (z.k - 1) * k * (2 - k); c.translate(zx, H * z.y); c.scale(k, k); c.translate(-zx, -H * z.y); }
      try { fn(c, S); } catch (e) { if (!wrap.said) { wrap.said = true; if (root.console && console.warn) console.warn('story-side', S.p._id, S.p.n, e && e.stack || e); } }
      c.restore();
      if (S.t > 0.2 && nx && nx.own !== nextOwn && recent.indexOf(nx.own) < 0) warm(nx, S.W); else if (jobs.length) runJobs('', 4);
    };
  }
  // paints the still parts of the following shot ahead of its cut
  var NEXT = {}, dummy = null;
  function warm(nx, W) {
    nextOwn = nx.own; if (!dummy) { dummy = mk(2, 2); dummy = dummy && dummy.getContext && dummy.getContext('2d'); } if (!dummy) return;
    var keep = curOwn; curOwn = warming = nx.own; dummy.save(); dummy.lineCap = 'round'; dummy.lineJoin = 'round';
    try { P[nx.paint](dummy, { W: W, t: 0.02, time: 0, dt: 0, p: nx.p }); } catch (e) { /* the shot itself reports it */ }
    dummy.restore(); warming = ''; curOwn = keep;
  }
  LIST.forEach(function (s) { s.shots.forEach(function (q, i) { q.p._id = s.id; if (i) NEXT[ownOf(s.shots[i - 1].p)] = { own: ownOf(q.p), paint: q.paint, p: q.p }; }); });
  P.meet = function (c, S) { rect(c, 0, 0, S.W, H, vgrad(c, 0, H, [[0, '#8a4a2c'], [0.72, '#d98a45'], [0.73, '#2a1712'], [1, '#1c100e']])); };      // only without the painted stage
  var painters = {}, name; for (name in P) painters[name] = wrap(P[name]);
  var done = false;
  function register() {
    var St = RB.story; if (done || !St || !St.register || !St.registerPainter) return done; done = true;
    for (var k in painters) St.registerPainter(k, painters[k]);
    LIST.forEach(function (s) {
      if (s.world === 4 && !(RB.levels && RB.levels.world4 && RB.levels.world4.length)) return;      // world 4 is not there yet
      var o = { after: s.after, group: GR[s.world], world: s.world }; if (s.boss) o.boss = s.boss; if (s.trigger) o.trigger = s.trigger;
      St.register(s.id, s.kind, s.title, s.shots, o);
    });
    return done;
  }
  // A beaten Aaron or Francesco becomes a friend (the endings ask for it). The event only comes from a real ride, never from a replay or the film.
  if (RB.bus && RB.bus.on) RB.bus.on('bossDefeated', function (e) {
    var k = { boss_aaron: 'aaron', boss_francesco: 'francesco' }[e && e.boss && e.boss.type], L = RB.storyLevels;
    if (k && L && L.setFlag) try { L.setFlag(k, 'friend'); } catch (x) { if (root.console && console.warn) console.warn('story-side flag', x); }
  });
  // the pictures of a scene, fetched long before it plays (loading.js); → true while some are still on their way
  function ahead(id) { var q; try { q = stageFor(id, 320, 180); if (!q) return false; if (stageT) root.clearTimeout(stageT); stageT = root.setTimeout(stageFree, 1500); q.ses.at(0, 0.02, 4); return !q.ses.ready(); } catch (e) { return false; } }
  RB.storySide = { list: LIST, ahead: ahead, painters: painters, groups: GR, register: register, scenes: SCENES, free: function () { stageFree(); freePlanes(null); jobs.length = 0; HEADS = {}; } };
  register();
  // the last visit of an evening starts in front of the café (prop st_cafe: js/story.js)
  try { if (RB.story.paintScene) RB.story.paintScene('aaron_cafe', {}, { 0: { type: 'wide', set: 'city', time: 'night', size: 'ws', vista: 0, move: 'push', chars: [{ id: 'guze', x: -0.62, expr: 'happy', pose: 'point', look: 'right' }, { id: 'rider', x: -0.4, expr: 'happy', pose: 'idle', look: 'right' }], props: [{ id: 'st_cafe', x: 0, s: 7, y: 0 }], say: 1 } }); } catch (e) { if (window.console) console.error('[story-side]', e); }
})();
