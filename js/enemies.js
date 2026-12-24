/* enemies.js — RB.enemies: the Corsari della Ruggine (7 enemy types), 6 multi-phase bosses,
 * the player's weapons, projectiles, danger zones, explosions and all their drawing.
 *
 * Design rules (the bike cannot jump on demand, so every attack is dodged with SPEED):
 *   - every attack is announced by a red danger zone painted on the ground at a world-fixed spot,
 *     aimed at where the bike WILL be if it keeps its speed. Brake, boost or be in the air when the
 *     countdown ends and it misses (a close miss emits 'nearMiss' -> trick "Sfiorato!").
 *   - bosses run in front of the bike through the arena [x0, x1]; after a few attacks they are
 *     stunned ("stordito", cyan weak point glows): ram them, stomp them, or shoot them any time.
 *     At every phase change they challenge the rider to a word duel ('quiz' {boss:true}).
 *   - enemies are simplified bodies: (x, y) is the ground contact point (body centre for flyers),
 *     they follow the ground, hop gaps on planned arcs and can never fall through the world.
 * Coordinates: metres, y up. mgr.draw(ctx, view) expects ctx already in world metres, y up.
 */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};

  var abs = Math.abs, min = Math.min, max = Math.max, sin = Math.sin, cos = Math.cos, sqrt = Math.sqrt,
    atan2 = Math.atan2, floor = Math.floor, ceil = Math.ceil, PI = Math.PI, TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sgn(v) { return v < 0 ? -1 : 1; }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function emit(evt, data) { var b = RB.bus; if (b && b.emit) b.emit(evt, data); }
  function mulberry(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var EG = 16;            // gravity of enemy hop arcs
  var PG = 18;            // gravity of lobbed projectiles
  var MAX_ACTIVE = 8;     // regular enemies alive at once
  var IFRAME = 0.45;      // s of mercy after the bike was hit
  var BOSS_DMG = 0.75;    // boss attacks hit for 75 % of their listed damage ...
  var BOSS_IFRAME = 1.0;  // ... and give a full second of mercy
  var BOSS_ARMOR = 0.3;   // share of weapon damage a boss takes outside its stun window
  var BOSS_STUN_MUL = 1.6; // ... and inside it (the cyan weak point)

  // ------------------------------------------------------------------ definitions
  var TYPES = {
    predone: {
      name: { it: 'Il predone', de: 'Der Plünderer', es: 'El saqueador' },
      desc: { it: 'Ti sperona da dietro con le ruote chiodate. Frena o accelera quando vedi il segnale rosso!', de: 'Rammt dich von hinten mit Stachelrädern. Bremse oder gib Gas, wenn du die rote Markierung siehst!', es: 'Te embiste por detrás con ruedas de clavos. ¡Frena o acelera cuando veas la señal roja!' },
      hp: 30, scrap: 3, hw: 0.95, y0: 0, y1: 1.5, maxV: 30, acc: 16, life: 30, from: 'behind', gap: 4
    },
    buggy: {
      name: { it: 'Il buggy chiodato', de: 'Der Stachel-Buggy', es: 'El buggy de púas' },
      desc: { it: 'Corre davanti a te e lancia bottiglie incendiarie.', de: 'Fährt vor dir her und wirft Brandflaschen.', es: 'Corre delante de ti y lanza botellas incendiarias.' },
      hp: 48, scrap: 5, hw: 1.35, y0: 0, y1: 1.5, maxV: 34, acc: 18, life: 22, from: 'ahead', gap: 3
    },
    arpione: {
      name: { it: "Il camion dell'arpione", de: 'Der Harpunen-Laster', es: 'El camión del arpón' },
      desc: { it: "L'arpione ti tira indietro. Frena forte o salta per tagliare la corda!", de: 'Die Harpune zieht dich zurück. Bremse hart oder spring, um das Seil zu kappen!', es: 'El arpón tira de ti hacia atrás. ¡Frena fuerte o salta para cortar la cuerda!' },
      hp: 65, scrap: 6, hw: 1.7, y0: 0, y1: 2.0, maxV: 30, acc: 14, life: 30, from: 'behind', gap: 6
    },
    kamikaze: {
      name: { it: 'Il carretto kamikaze', de: 'Der Kamikaze-Karren', es: 'El carro kamikaze' },
      desc: { it: 'Un barile in fiamme su ruote. Stai lontano: esplode!', de: 'Ein brennendes Fass auf Rädern. Bleib weg: Es explodiert!', es: 'Un barril en llamas sobre ruedas. Aléjate: ¡explota!' },
      hp: 14, scrap: 2, hw: 0.6, y0: 0, y1: 1.15, maxV: 6, acc: 8, from: 'spot', gap: 6
    },
    cecchino: {
      name: { it: 'Il cecchino', de: 'Der Scharfschütze', es: 'El francotirador' },
      desc: { it: 'Prima il laser rosso, poi il colpo. Cambia velocità quando il laser diventa bianco!', de: 'Erst der rote Laser, dann der Schuss. Ändere dein Tempo, wenn der Laser weiß wird!', es: 'Primero el láser rojo, luego el disparo. ¡Cambia de velocidad cuando el láser se ponga blanco!' },
      hp: 24, scrap: 4, hw: 0.55, y0: 0, y1: 1.4, from: 'spot', gap: 14, tower: 3.4
    },
    gabbiano: {
      name: { it: 'Il gabbiano meccanico', de: 'Die mechanische Möwe', es: 'La gaviota mecánica' },
      desc: { it: 'Un drone che scende in picchiata.', de: 'Eine Drohne, die im Sturzflug angreift.', es: 'Un dron que baja en picado.' },
      hp: 12, scrap: 2, hw: 0.7, y0: -0.4, y1: 0.45, from: 'air', gap: 4, fly: true
    },
    cavaliere: {
      name: { it: 'Il cavaliere predone', de: 'Der Plünderer-Ritter', es: 'El caballero saqueador' },
      desc: { it: 'Corazzato, con lancia e scudo. Lo scudo ferma i colpi davanti: colpiscilo quando perde l\'equilibrio!', de: 'Gepanzert, mit Lanze und Schild. Der Schild hält Treffer von vorn ab: Triff ihn, wenn er das Gleichgewicht verliert!', es: 'Blindado, con lanza y escudo. El escudo para los golpes de frente: ¡golpéalo cuando pierda el equilibrio!' },
      hp: 75, scrap: 8, hw: 1.0, y0: 0, y1: 2.1, maxV: 32, acc: 18, life: 40, from: 'spot', gap: 8
    },
    // ---- the second wave of the Corsari: five more crews with their own tricks
    vespa: {
      name: { it: 'Il pirata in Vespa', de: 'Der Vespa-Pirat', es: 'El pirata en Vespa' },
      desc: { it: 'Veloce e leggero, ti sorpassa con la sciabola e torna indietro. Due colpi e cade.', de: 'Schnell und leicht: Überholt dich mit dem Säbel und kommt zurück. Zwei Treffer und er fällt.', es: 'Rápido y ligero, te adelanta con el sable y vuelve atrás. Dos golpes y cae.' },
      hp: 16, scrap: 3, hw: 0.75, y0: 0, y1: 1.6, maxV: 42, acc: 26, life: 26, from: 'behind', gap: 3
    },
    motocarro: {
      name: { it: 'Il motocarro della vedetta', de: 'Das Ausguck-Dreirad', es: 'El motocarro del vigía' },
      desc: { it: "Un'Ape con la coffa: la vedetta ti lancia due bottiglie alla volta.", de: 'Ein Ape-Dreirad mit Ausguck: Der Späher wirft dir zwei Flaschen auf einmal zu.', es: 'Un motocarro con cofa: el vigía te lanza dos botellas a la vez.' },
      hp: 42, scrap: 5, hw: 1.15, y0: 0, y1: 2.7, maxV: 25, acc: 12, life: 24, from: 'ahead', gap: 4
    },
    catapulta: {
      name: { it: 'La catapulta dei pastizzi', de: 'Das Pastizzi-Katapult', es: 'La catapulta de pastizzi' },
      desc: { it: 'Ferma sul bordo della strada: lancia barili e pastizzi giganti in alto. Guarda dove cadono!', de: 'Steht am Straßenrand und schleudert Fässer und Riesen-Pastizzi hoch. Achte darauf, wo sie landen!', es: 'Quieta al borde de la carretera: lanza barriles y pastizzi gigantes hacia arriba. ¡Mira dónde caen!' },
      hp: 55, scrap: 6, hw: 1.5, y0: 0, y1: 2.3, from: 'spot', gap: 16, fixed: true
    },
    scudiero: {
      name: { it: 'Lo scudiero corazzato', de: 'Der gepanzerte Schildträger', es: 'El escudero blindado' },
      desc: { it: 'Un muro di scudi su ruote. Davanti non lo scalfisci: schiva la spinta, poi colpiscilo quando abbassa lo scudo (arpione e tesla passano sempre).', de: 'Eine Schildwand auf Rädern. Von vorn kratzt du sie kaum: Weich dem Stoß aus und triff ihn, wenn er den Schild senkt (Harpune und Tesla kommen immer durch).', es: 'Un muro de escudos sobre ruedas. De frente ni lo arañas: esquiva el empujón y golpéalo cuando baje el escudo (arpón y tesla siempre lo atraviesan).' },
      hp: 70, scrap: 8, hw: 1.25, y0: 0, y1: 2.3, maxV: 30, acc: 16, life: 28, from: 'ahead', gap: 6, shield: 0.2
    },
    zattera: {
      name: { it: 'La zattera a ruote', de: 'Das Floß auf Rädern', es: 'La balsa con ruedas' },
      desc: { it: 'Una zattera di barili con vela e cannone: spara palle sopra la tua testa.', de: 'Ein Fässerfloß mit Segel und Kanone: Es schießt Kugeln über deinen Kopf hinweg.', es: 'Una balsa de barriles con vela y cañón: dispara balas por encima de tu cabeza.' },
      hp: 50, scrap: 6, hw: 1.6, y0: 0, y1: 2.9, maxV: 28, acc: 12, life: 26, from: 'behind', gap: 7
    },
    // ---- v11 easter egg: not a Corsaro at all. A living wooden log with a baseball bat that drums
    // "tung tung tung" on the road and runs after you at sahur time (night levels only, see SAHUR below).
    tungtung: {
      name: { it: 'Tung Tung Tung Sahur', de: 'Tung Tung Tung Sahur', es: 'Tung Tung Tung Sahur' },
      desc: { it: 'Un tronco vivo con la mazza. Di notte ti insegue suonando la strada come un tamburo: seminalo o abbattilo!', de: 'Ein lebendiger Holzklotz mit Baseballschläger. Nachts trommelt er auf der Straße und rennt dir hinterher: Häng ihn ab oder hau ihn um!', es: 'Un tronco vivo con un bate. De noche te persigue tocando la calle como un tambor: ¡déjalo atrás o derríbalo!' },
      hp: 40, scrap: 0, bonus: 67, hw: 0.42, y0: 0, y1: 2.35, maxV: 13.5, acc: 14, from: 'behind', gap: 4, easter: true
    },
    // ---- v12 world 2 "Malta di Sotto": the creatures of the rust under the island
    talpa: {
      name: { it: 'La talpa trivella', de: 'Der Bohr-Maulwurf', es: 'El topo taladro' },
      desc: { it: 'Scava sotto la strada e sbuca dove vedi il segno rosso. Quando è fuori, stordita, colpiscila!', de: 'Gräbt unter der Straße und bricht dort hervor, wo du die rote Markierung siehst. Wenn er draußen und benommen ist, triff ihn!', es: 'Cava bajo la calle y asoma donde ves la marca roja. Cuando está fuera, aturdido, ¡golpéalo!' },
      hp: 52, scrap: 5, hw: 0.9, y0: 0, y1: 1.3, maxV: 32, acc: 20, from: 'spot', gap: 16
    },
    pipistrello: {
      name: { it: 'Il pipistrello di ruggine', de: 'Die Rost-Fledermaus', es: 'El murciélago de óxido' },
      desc: { it: 'Volano in gruppi di tre e scendono in picchiata uno dopo l\'altro. Guarda i segni e cambia velocità!', de: 'Sie fliegen in Dreiergruppen und stoßen nacheinander herab. Achte auf die Markierungen und ändere dein Tempo!', es: 'Vuelan en grupos de tres y se lanzan en picado uno tras otro. ¡Mira las marcas y cambia de velocidad!' },
      hp: 18, scrap: 2, hw: 0.6, y0: -0.35, y1: 0.4, from: 'air', gap: 3, fly: true
    },
    ragno: {
      name: { it: 'Il ragno di ferro', de: 'Die Eisenspinne', es: 'La araña de hierro' },
      desc: { it: 'Appeso al filo sotto la volta: scende sul punto segnato in rosso. A terra è lento: colpiscilo prima che risalga!', de: 'Hängt am Faden unter dem Gewölbe und lässt sich auf die rot markierte Stelle fallen. Am Boden ist sie langsam: Triff sie, bevor sie wieder hochklettert!', es: 'Cuelga de su hilo bajo la bóveda y cae en el punto marcado en rojo. En el suelo es lenta: ¡golpéala antes de que vuelva a subir!' },
      hp: 50, scrap: 5, hw: 0.95, y0: 0, y1: 1.0, from: 'spot', gap: 16, fly: true
    },
    minatore: {
      name: { it: 'Il minatore col carrello', de: 'Der Bergmann im Lorenwagen', es: 'El minero de la vagoneta' },
      desc: { it: 'Corre davanti a te sul carrello e lancia candelotti di dinamite. Quando la miccia brilla, preparati!', de: 'Fährt im Lorenwagen vor dir her und wirft Dynamitstangen. Wenn die Lunte funkelt, mach dich bereit!', es: 'Va delante de ti en su vagoneta y lanza cartuchos de dinamita. Cuando brilla la mecha, ¡prepárate!' },
      hp: 58, scrap: 5, hw: 1.05, y0: 0, y1: 2.1, maxV: 30, acc: 14, life: 24, from: 'ahead', gap: 4
    },
    spora: {
      name: { it: 'La spora di ruggine', de: 'Die Rostspore', es: 'La espora de óxido' },
      desc: { it: 'Galleggia sulla strada. Se ti avvicini si gonfia e scoppia in una nuvola di ruggine: sparale da lontano!', de: 'Schwebt über der Straße. Kommst du ihr nahe, bläht sie sich auf und platzt zu einer Rostwolke: Schieß sie von Weitem ab!', es: 'Flota sobre la calle. Si te acercas se hincha y estalla en una nube de óxido: ¡dispárale desde lejos!' },
      hp: 14, scrap: 1, hw: 0.5, y0: -0.5, y1: 0.5, from: 'spot', gap: 8, fly: true
    },
    // ---- v14 world 3 "Malta nel Cielo": the sky fleet of the Arca della Ruggine
    zeppelin: {
      name: { it: 'Lo zeppelin dei Corsari', de: 'Der Korsaren-Zeppelin', es: 'El zepelín de los corsarios' },
      desc: { it: 'Un piccolo dirigibile arrugginito vola davanti a te e sgancia bombe sui segni rossi. Quando si apre la stiva, cambia velocità!', de: 'Ein kleines rostiges Luftschiff fliegt vor dir her und wirft Bomben auf die roten Markierungen. Wenn sich die Bombenklappe öffnet, ändere dein Tempo!', es: 'Un pequeño dirigible oxidado vuela delante de ti y suelta bombas sobre las marcas rojas. Cuando se abre la bodega, ¡cambia de velocidad!' },
      hp: 75, scrap: 7, hw: 1.9, y0: -0.95, y1: 1.05, from: 'air', gap: 9, fly: true, sky: true
    },
    aquilone: {
      name: { it: 'Il predone sull\'aquilone', de: 'Der Drachen-Plünderer', es: 'El saqueador en cometa' },
      desc: { it: 'Appeso a un aquilone di stracci, piomba giù sul segno rosso e risale. Frena o accelera quando scende!', de: 'Er hängt an einem Drachen aus Lumpen, stürzt sich auf die rote Markierung und steigt wieder auf. Brems oder gib Gas, wenn er herabstößt!', es: 'Colgado de una cometa de trapos, se lanza sobre la marca roja y vuelve a subir. ¡Frena o acelera cuando baja!' },
      hp: 30, scrap: 3, hw: 0.9, y0: -1.05, y1: 1.3, from: 'air', gap: 4, fly: true, sky: true
    },
    nembo: {
      name: { it: 'Il nembo di ruggine', de: 'Die Rost-Gewitterwolke', es: 'La nube de tormenta oxidada' },
      desc: { it: 'Una nuvoletta arrabbiata che lancia fulmini sui punti segnati. Quando si scurisce e crepita, cambia velocità! Abbattuta, i suoi fulmini svaniscono.', de: 'Eine wütende kleine Wolke, die Blitze auf die markierten Stellen schleudert. Wenn sie dunkel wird und knistert, ändere dein Tempo! Abgeschossen, verschwinden ihre Blitze.', es: 'Una nubecita furiosa que lanza rayos sobre los puntos marcados. Cuando se oscurece y chisporrotea, ¡cambia de velocidad! Si la derribas, sus rayos desaparecen.' },
      hp: 44, scrap: 4, hw: 1.45, y0: -0.8, y1: 0.95, from: 'air', gap: 6, fly: true, sky: true
    },
    arpionista: {
      name: { it: 'L\'arpionista sulla scialuppa volante', de: 'Der Harpunier im Himmelsboot', es: 'El arponero del esquife volador' },
      desc: { it: 'Vola dietro di te su una scialuppa con l\'elica. Se ti aggancia con l\'arpione, frena forte per spezzare la corda!', de: 'Er fliegt in einem Boot mit Propeller hinter dir her. Wenn er dich mit der Harpune erwischt, brems kräftig, um das Seil zu zerreißen!', es: 'Vuela detrás de ti en un esquife con hélice. Si te engancha con el arpón, ¡frena fuerte para romper la cuerda!' },
      hp: 62, scrap: 6, hw: 1.6, y0: -0.5, y1: 1.0, from: 'behind', gap: 7, fly: true, sky: true
    },
    torretta: {
      name: { it: 'La torretta di bordo', de: 'Der Deckgeschützturm', es: 'La torreta de cubierta' },
      desc: { it: 'Una torretta fissa sul ponte dell\'Arca: punta il cannone e spara granate sui segni rossi. Quando la canna si scalda, cambia velocità!', de: 'Ein fester Geschützturm auf dem Deck der Arche: Er richtet die Kanone aus und schießt Granaten auf die roten Markierungen. Wenn das Rohr glüht, ändere dein Tempo!', es: 'Una torreta fija en la cubierta del Arca: apunta el cañón y dispara granadas sobre las marcas rojas. Cuando el cañón se calienta, ¡cambia de velocidad!' },
      hp: 70, scrap: 6, hw: 1.15, y0: 0, y1: 1.9, from: 'spot', gap: 16, fixed: true
    },
    paracadutista: {
      name: { it: 'Il paracadutista della ruggine', de: 'Der Rost-Fallschirmjäger', es: 'El paracaidista del óxido' },
      desc: { it: 'Scende col paracadute rattoppato e atterra sul segno rosso davanti a te. Poi ti carica col suo monopattino a motore!', de: 'Er schwebt am geflickten Fallschirm herab und landet auf der roten Markierung vor dir. Dann greift er dich mit seinem Motorroller an!', es: 'Baja con su paracaídas remendado y aterriza en la marca roja delante de ti. ¡Luego te embiste con su patinete a motor!' },
      hp: 40, scrap: 4, hw: 0.75, y0: 0, y1: 2.0, maxV: 30, acc: 15, life: 22, from: 'ahead', gap: 5
    },
    // ---- world 4 "Malta nel Tempo": the clockwork toys of the Watchmaker
    automa: {
      name: { it: 'Il soldatino a molla', de: 'Der Aufzieh-Soldat', es: 'El soldadito de cuerda' },
      desc: { it: 'Un cavaliere giocattolo su un cavallo a molla: carica con la lancia sul segno rosso. Dopo tre cariche la molla è scarica e lui si ferma: colpiscilo!', de: 'Ein Spielzeugritter auf einem Federpferd: Er greift mit der Lanze die rote Markierung an. Nach drei Angriffen ist die Feder abgelaufen und er bleibt stehen: Triff ihn!', es: 'Un caballero de juguete sobre un caballo de muelle: carga con la lanza contra la marca roja. Tras tres cargas se le acaba la cuerda y se para: ¡golpéalo!' },
      hp: 74, scrap: 7, hw: 1.0, y0: 0, y1: 2.2, maxV: 32, acc: 18, life: 34, from: 'ahead', gap: 6
    },
    bombarda: {
      name: { it: 'La bombarda a orologeria', de: 'Die Uhrwerk-Bombarde', es: 'La bombarda de relojería' },
      desc: { it: 'Un cannone fisso con gli ingranaggi. Fa tic tac, poi spara in alto sui segni rossi: quando il ticchettio accelera, cambia velocità!', de: 'Eine feste Kanone mit Zahnrädern. Sie macht tick tack und schießt dann hoch auf die roten Markierungen: Wenn das Ticken schneller wird, ändere dein Tempo!', es: 'Un cañón fijo con engranajes. Hace tictac y luego dispara alto sobre las marcas rojas: cuando el tictac se acelera, ¡cambia de velocidad!' },
      hp: 82, scrap: 7, hw: 1.3, y0: 0, y1: 1.9, from: 'spot', gap: 16, fixed: true
    },
    drone: {
      name: { it: 'Il drone di sorveglianza', de: 'Die Überwachungsdrohne', es: 'El dron de vigilancia' },
      desc: { it: 'Prima ti cerca con il cono di luce, poi il laser brucia la striscia rossa. Esci dalla striscia: frena o accelera!', de: 'Erst sucht sie dich mit dem Lichtkegel, dann verbrennt der Laser den roten Streifen. Verlass den Streifen: Brems oder gib Gas!', es: 'Primero te busca con el cono de luz, luego el láser quema la franja roja. Sal de la franja: ¡frena o acelera!' },
      hp: 58, scrap: 6, hw: 0.85, y0: -0.45, y1: 0.5, from: 'air', gap: 5, fly: true, sky: true
    },
    robocameriere: {
      name: { it: 'Il robot cameriere', de: 'Der Roboter-Kellner', es: 'El robot camarero' },
      desc: { it: 'Corre davanti a te su una ruota sola e ti serve piatti di stufato in polvere. Se un piatto ti colpisce, la moto si appiccica e rallenta.', de: 'Er fährt auf einem einzigen Rad vor dir her und serviert dir Teller mit Pulver-Eintopf. Wenn dich ein Teller trifft, klebt das Rad und wird langsamer.', es: 'Va delante de ti sobre una sola rueda y te sirve platos de estofado en polvo. Si un plato te da, la moto se queda pegajosa y va más lenta.' },
      hp: 62, scrap: 6, hw: 0.7, y0: 0, y1: 2.2, maxV: 31, acc: 18, life: 26, from: 'ahead', gap: 4
    },
    cucu: {
      name: { it: 'Il cucù impazzito', de: 'Der verrückte Kuckuck', es: 'El cuco loco' },
      desc: { it: 'Esce da un orologio volante e si tuffa tre volte di fila, ogni volta su un segno nuovo. Colpisci l\'orologio, non l\'uccello!', de: 'Er kommt aus einer fliegenden Uhr und stößt dreimal hintereinander herab, jedes Mal auf eine neue Markierung. Triff die Uhr, nicht den Vogel!', es: 'Sale de un reloj volador y se lanza tres veces seguidas, cada vez sobre una marca nueva. ¡Golpea el reloj, no el pájaro!' },
      hp: 56, scrap: 6, hw: 0.9, y0: -0.9, y1: 1.1, from: 'air', gap: 5, fly: true, sky: true
    },
    paradosso: {
      name: { it: 'Il tuo doppio', de: 'Dein Doppelgänger', es: 'Tu doble' },
      desc: { it: 'Sei tu, ma da un altro momento. Copia la tua velocità e poi si lancia sul segno rosso: sorprendilo con una frenata!', de: 'Das bist du, aber aus einem anderen Moment. Er ahmt dein Tempo nach und stürzt sich dann auf die rote Markierung: Überrasch ihn mit einer Bremsung!', es: 'Eres tú, pero de otro momento. Copia tu velocidad y luego se lanza sobre la marca roja: ¡sorpréndelo con un frenazo!' },
      hp: 66, scrap: 8, hw: 0.9, y0: 0, y1: 1.7, maxV: 44, acc: 30, life: 30, from: 'behind', gap: 5
    }
  };
  // Tung Tung Tung Sahur belongs to the Ultra mode only (difficulty profile .tungtung). Here: his own road metre in
  // the night levels (night finale: at "sahur time", real clock 2:00–4:59 or RB.enemies.sahurHour); elsewhere 22 % in
  var SAHUR = { st_julians: { x: 175 }, mosta: { x: 390 }, grand_harbour: { x: 470, sahurTime: true } };
  function sahurTime() {
    var h = RB.enemies && typeof RB.enemies.sahurHour === 'number' ? RB.enemies.sahurHour : null;
    if (h === null) { try { h = new Date().getHours(); } catch (e) { h = 12; } }
    return h >= 2 && h <= 4;
  }
  // plural names (for level cards / UI lists)
  var PLURAL = {
    predone: { it: 'predoni', de: 'Plünderer', es: 'saqueadores' }, buggy: { it: 'buggy con le molotov', de: 'Molotow-Buggys', es: 'buggies con cócteles molotov' },
    arpione: { it: "camion con l'arpione", de: 'Harpunen-Laster', es: 'camiones con arpón' }, kamikaze: { it: 'carretti kamikaze', de: 'Kamikaze-Karren', es: 'carros kamikaze' },
    cecchino: { it: 'cecchini', de: 'Scharfschützen', es: 'francotiradores' }, gabbiano: { it: 'gabbiani meccanici', de: 'mechanische Möwen', es: 'gaviotas mecánicas' },
    cavaliere: { it: 'cavalieri corazzati', de: 'gepanzerte Ritter', es: 'caballeros blindados' }, vespa: { it: 'pirati in Vespa', de: 'Vespa-Piraten', es: 'piratas en Vespa' },
    motocarro: { it: 'motocarri con la vedetta', de: 'Ausguck-Dreiräder', es: 'motocarros con vigía' }, catapulta: { it: 'catapulte', de: 'Katapulte', es: 'catapultas' },
    scudiero: { it: 'scudieri corazzati', de: 'gepanzerte Schildträger', es: 'escuderos blindados' }, zattera: { it: 'zattere a ruote', de: 'Räderflöße', es: 'balsas con ruedas' },
    tungtung: { it: 'tronchi del sahur', de: 'Sahur-Holzklötze', es: 'troncos del sahur' },
    talpa: { it: 'talpe trivella', de: 'Bohr-Maulwürfe', es: 'topos taladro' }, pipistrello: { it: 'pipistrelli di ruggine', de: 'Rost-Fledermäuse', es: 'murciélagos de óxido' },
    ragno: { it: 'ragni di ferro', de: 'Eisenspinnen', es: 'arañas de hierro' }, minatore: { it: 'minatori col carrello', de: 'Bergleute im Lorenwagen', es: 'mineros en vagoneta' },
    spora: { it: 'spore di ruggine', de: 'Rostsporen', es: 'esporas de óxido' },
    // v14 world 3
    zeppelin: { it: 'zeppelin dei Corsari', de: 'Korsaren-Zeppeline', es: 'zepelines de los corsarios' }, aquilone: { it: "predoni sull'aquilone", de: 'Drachen-Plünderer', es: 'saqueadores en cometa' },
    nembo: { it: 'nembi di ruggine', de: 'Rost-Gewitterwolken', es: 'nubes de tormenta oxidadas' }, arpionista: { it: 'arpionisti sulle scialuppe volanti', de: 'Harpuniere in Himmelsbooten', es: 'arponeros en esquifes voladores' },
    torretta: { it: 'torrette di bordo', de: 'Deckgeschütztürme', es: 'torretas de cubierta' }, paracadutista: { it: 'paracadutisti della ruggine', de: 'Rost-Fallschirmjäger', es: 'paracaidistas del óxido' },
    // world 4
    automa: { it: 'soldatini a molla', de: 'Aufzieh-Soldaten', es: 'soldaditos de cuerda' }, bombarda: { it: 'bombarde a orologeria', de: 'Uhrwerk-Bombarden', es: 'bombardas de relojería' },
    drone: { it: 'droni di sorveglianza', de: 'Überwachungsdrohnen', es: 'drones de vigilancia' }, robocameriere: { it: 'robot camerieri', de: 'Roboter-Kellner', es: 'robots camareros' },
    cucu: { it: 'cucù impazziti', de: 'verrückte Kuckucke', es: 'cucos locos' }, paradosso: { it: 'doppi del tempo', de: 'Zeit-Doppelgänger', es: 'dobles del tiempo' }
  };

  // The crews of the Corsari della Ruggine: purely cosmetic, chosen per enemy from a hash of its seed.
  // paint = vehicle, coat/acc = clothes, flag/sym = Jolly Roger. All colours are #rrggbb (shading cache).
  var GANGS = [
    { name: { it: 'Corsari Rossi', de: 'Rote Korsaren', es: 'Corsarios Rojos' }, paint: '#9a2a22', paint2: '#5e1a16', coat: '#7a1814', acc: '#d8342a', stripe: null, flag: '#b3201a', sym: '#f2e6cc', sail: '#c8372d', glow: '#ff7a1a' },
    { name: { it: 'Ciurma del Sale', de: 'Salz-Crew', es: 'Tripulación de la Sal' }, paint: '#d8d4c8', paint2: '#2a5fa8', coat: '#e8e4da', acc: '#2a5fa8', stripe: '#2a5fa8', flag: '#1f4f8f', sym: '#ffffff', sail: '#eeeae0', glow: '#39e6ff' },
    { name: { it: 'Banda della Ruggine', de: 'Rost-Bande', es: 'Banda del Óxido' }, paint: '#8a4b2a', paint2: '#2b2622', coat: '#2e2622', acc: '#b5562a', stripe: null, flag: '#15130f', sym: '#c9683a', sail: '#6b4a32', glow: '#ff7a1a' },
    { name: { it: 'Pirati del Gozo', de: 'Gozo-Piraten', es: 'Piratas de Gozo' }, paint: '#3f6a38', paint2: '#c9a227', coat: '#2f5a32', acc: '#d9a820', stripe: null, flag: '#24461f', sym: '#f0c93a', sail: '#9cb07a', glow: '#ffd34d' }
  ];
  var SKINS = ['#c98a5a', '#a86a42', '#e0a878', '#7a4a2e'];
  var BEARDS = ['#2b2018', '#6b3a1a', '#9a9284', '#b5562a'];
  var PARROTS = ['#2fa84a', '#d8342a', '#2a7fd8'];
  function hash2(a, b) {
    var h = Math.imul((a | 0) ^ 0x9E3779B9, 0x85EBCA6B) ^ (b | 0);
    h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  // a deterministic look for one pirate (own RNG: never touches the gameplay random sequence)
  function makeLook(seed, levelGang) {
    var r = mulberry(seed || 1);
    var gi = r() < 0.6 ? levelGang : floor(r() * GANGS.length) % GANGS.length;
    return {
      gang: GANGS[gi], gi: gi,
      hat: floor(r() * 5),                 // 0 bandana, 1 tricorn, 2 horned helmet, 3 captain's cap, 4 skull mask + crest
      patch: r() < 0.42, beard: r() < 0.55, beardCol: BEARDS[floor(r() * BEARDS.length)], skin: SKINS[floor(r() * SKINS.length)],
      parrot: r() < 0.22, parrotCol: PARROTS[floor(r() * PARROTS.length)], goggles: r() < 0.3,
      flag: floor(r() * 4),                // Jolly Roger: 0 crossbones, 1 crossed sabres, 2 crossed wrenches, 3 skull & pastizz
      spoiler: floor(r() * 3), stacks: 1 + floor(r() * 3), phase: r() * 6.283
    };
  }

  var BOSSES = {
    boss_pescatore: {
      name: { it: 'Il Pescatore Pazzo', de: 'Der verrückte Fischer', es: 'El Pescador Loco' },
      title: { it: 'Capitano del luzzu a ruote', de: 'Kapitän des Luzzu auf Rädern', es: 'Capitán del luzzu con ruedas' },
      big: false, reward: 60, hp: 520, phases: 2, hw: 3.3, y0: 0, y1: 3.2, offset: 10, show: [[1.3, 3.2], [-2.7, 1.6]], maxV: 44, acc: 26,
      sig: 'sig_ancora', attacks: [['net', 'castnet', 'barrelroll'], ['net', 'barrels', 'fishmines', 'netfeint', 'barrelroll']], stunAfter: [3, 4], stunDur: 2.9, gap: [1.25, 0.85],
      taunt: {
        start: { it: 'Fermati, pesciolino! Entra nella mia rete!', de: 'Bleib stehen, Fischlein! Komm in mein Netz!', es: '¡Quieto, pececito! ¡Entra en mi red!' },
        phase: [{ it: 'Questo pesce si chiama Pino. Prendilo!', de: 'Dieser Fisch heißt Pino. Fang ihn!', es: 'Este pez se llama Pino. ¡Cógelo!' }],
        stun: { it: 'Accidenti, il motore! Aspetta un momento!', de: 'Verflixt, der Motor! Warte einen Moment!', es: '¡Maldita sea, el motor! ¡Espera un momento!' },
        defeat: { it: 'La mia barca… la mia bella barca!', de: 'Mein Boot … mein schönes Boot!', es: 'Mi barca… ¡mi preciosa barca!' }
      }
    },
    boss_rottame: {
      name: { it: 'Il Re dei Rottami', de: 'Der Schrottkönig', es: 'El Rey de la Chatarra' },
      title: { it: 'Signore di Ta\' Qali', de: 'Herr von Ta\' Qali', es: 'Señor de Ta\' Qali' },
      big: true, reward: 150, hp: 1300, phases: 3, hw: 4.6, y0: 0, y1: 4.2, offset: 10.5, show: [[1.2, 4.4], [-3.6, 2.0]], maxV: 44, acc: 24,
      sig: 'sig_palla', attacks: [['slam', 'tireroll'], ['slam', 'rain', 'slamfeint', 'scrapsweep'], ['magnet', 'rain', 'slam', 'slamfeint', 'rollrain']], stunAfter: [2, 3, 4], stunDur: 3.0, gap: [1.3, 1.0, 0.7],
      taunt: {
        start: { it: 'Inchinati davanti al Re dei Rottami!', de: 'Verneige dich vor dem Schrottkönig!', es: '¡Inclínate ante el Rey de la Chatarra!' },
        phase: [{ it: 'Guarda come piove il ferro!', de: 'Sieh nur, wie es Eisen regnet!', es: '¡Mira cómo llueve hierro!' }, { it: 'Quanto pesi? Vieni sulla bilancia!', de: 'Wie viel wiegst du? Komm auf die Waage!', es: '¿Cuánto pesas? ¡Ven a la báscula!' }],
        stun: { it: 'No! La palla si è incastrata!', de: 'Nein! Die Kugel steckt fest!', es: '¡No! ¡La bola se ha atascado!' },
        defeat: { it: 'Il mio regno… arrugginisce…', de: 'Mein Reich … verrostet …', es: 'Mi reino… se oxida…' }
      }
    },
    boss_cavaliere: {
      name: { it: 'Il Cavaliere Nero', de: 'Der Schwarze Ritter', es: 'El Caballero Negro' },
      title: { it: 'Ultimo dei cavalieri corsari', de: 'Letzter der Korsaren-Ritter', es: 'Último de los caballeros corsarios' },
      big: false, reward: 100, hp: 1150, phases: 2, hw: 1.5, y0: 0, y1: 2.8, offset: 8, show: [[0.4, 3.0], [1.1, 1.0]], behind: true, maxV: 48, acc: 30, shield: 0.35,
      sig: 'sig_lancia', attacks: [['joust', 'macehunt'], ['joust', 'mace', 'feintjoust', 'swordwave']], stunAfter: [2, 3], stunDur: 2.6, gap: [1.2, 0.75],
      taunt: {
        start: { it: 'In guardia! Prego, dopo di Lei… anzi, dopo la mia lancia!', de: 'En garde! Bitte, nach Ihnen … oder nein, nach meiner Lanze!', es: '¡En guardia! Por favor, después de usted… ¡o no, después de mi lanza!' },
        phase: [{ it: 'Mi permette? Adesso La colpisco. Con rispetto!', de: 'Gestatten Sie? Jetzt treffe ich Sie. Mit Respekt!', es: '¿Me permite? Ahora le doy un golpe. ¡Con respeto!' }],
        stun: { it: 'Mi scusi… ho perso l\'equilibrio!', de: 'Verzeihung … ich habe das Gleichgewicht verloren!', es: 'Disculpe… ¡he perdido el equilibrio!' },
        defeat: { it: 'Ha vinto Lei. Complimenti… e buona giornata.', de: 'Sie haben gewonnen. Glückwunsch … und einen schönen Tag.', es: 'Ha ganado usted. Enhorabuena… y buenos días.' }
      }
    },
    boss_tempesta: {
      name: { it: 'La Strega della Tempesta', de: 'Die Sturmhexe', es: 'La Bruja de la Tormenta' },
      title: { it: 'Regina del vento di sabbia', de: 'Königin des Sandwinds', es: 'Reina del viento de arena' },
      big: true, reward: 250, hp: 1500, phases: 3, hw: 3.4, y0: -1.2, y1: 1.6, offset: 8, show: [[1.1, 1.6], [-0.5, -0.5]], alt: 4.9, fly: true,
      sig: 'sig_fulmine', attacks: [['bombs', 'twister', 'dive'], ['gust', 'bombs', 'sandmines', 'dive'], ['lightning', 'boltsweep', 'gustbombs', 'twister', 'dive']], stunAfter: [3, 3, 4], stunDur: 2.8, gap: [1.2, 0.9, 0.65],
      taunt: {
        start: { it: 'Previsioni di oggi: tempesta! E nessuno mi ascolta mai!', de: 'Die Vorhersage für heute: Sturm! Und nie hört mir jemand zu!', es: 'El tiempo para hoy: ¡tormenta! ¡Y nadie me escucha nunca!' },
        phase: [{ it: 'Vento, soffia più forte!', de: 'Wind, blas stärker!', es: '¡Viento, sopla más fuerte!' }, { it: 'Fulmini, colpitelo!', de: 'Blitze, trefft ihn!', es: '¡Rayos, a por él!' }],
        stun: { it: 'La mia vela! Non toccarla!', de: 'Mein Segel! Fass es nicht an!', es: '¡Mi vela! ¡No la toques!' },
        defeat: { it: 'Il vento… mi abbandona…', de: 'Der Wind … verlässt mich …', es: 'El viento… me abandona…' }
      }
    },
    boss_gigante: {
      name: { it: 'Il Gigante di Ġgantija', de: 'Der Riese von Ġgantija', es: 'El Gigante de Ġgantija' },
      title: { it: 'Guardiano dei templi', de: 'Wächter der Tempel', es: 'Guardián de los templos' },
      big: false, reward: 140, hp: 1300, phases: 2, hw: 1.9, y0: 0, y1: 6.0, offset: 11.5, show: [[0.4, 5.6], [0, 3.0]], maxV: 44, acc: 24,
      sig: 'sig_pugno', attacks: [['roll', 'stomp', 'boulder'], ['roll', 'rockfall', 'doublestomp', 'columnfeint', 'boulder']], stunAfter: [3, 4], stunDur: 3.0, gap: [1.3, 0.85],
      taunt: {
        start: { it: 'Piccolo uomo, non svegliare le pietre!', de: 'Kleiner Mensch, weck die Steine nicht auf!', es: '¡Hombrecillo, no despiertes a las piedras!' },
        phase: [{ it: 'Rotola piano, pietra mia. Non farti male!', de: 'Roll langsam, mein Stein. Tu dir nicht weh!', es: 'Rueda despacio, piedra mía. ¡No te hagas daño!' }],
        stun: { it: 'Sono stanco… aspetta un momento.', de: 'Ich bin müde … warte einen Moment.', es: 'Estoy cansado… espera un momento.' },
        defeat: { it: 'Torno a dormire… per altri mille anni.', de: 'Ich schlafe wieder … weitere tausend Jahre.', es: 'Me vuelvo a dormir… otros mil años.' }
      }
    },
    boss_corsaro: {
      name: { it: 'Il Gran Corsaro', de: 'Der Große Korsar', es: 'El Gran Corsario' },
      title: { it: 'Re dei Corsari della Ruggine', de: 'König der Rost-Korsaren', es: 'Rey de los Corsarios del Óxido' },
      big: true, reward: 400, hp: 3400, phases: 3, sigGap: 10, hw: 7.5, y0: 0, y1: 5.2, offset: 14.2, show: [[4.7, 6.5], [0.7, 2.3]], long: true, maxV: 46, acc: 24,
      sig: 'sig_bordata', attacks: [['cannon', 'molotov', 'mortar'], ['escort', 'cannon', 'harpoon', 'chainshot', 'powderkegs'], ['mines', 'flames', 'cannonfire', 'harpoon', 'wallshot', 'powderkegs']],
      stunAfter: [3, 4, 4], stunDur: 3.2, gap: [1.3, 0.95, 0.65],
      taunt: {
        start: { it: 'Avviso ai passeggeri: stasera non si parte. Adesso aspettate voi!', de: 'Achtung, Passagiere: Heute Abend fährt nichts. Jetzt wartet ihr mal!', es: 'Aviso a los pasajeros: esta noche no sale nadie. ¡Ahora esperáis vosotros!' },
        phase: [{ it: 'All\'arrembaggio! E mettete tutti il giubbotto di salvataggio!', de: 'Zum Entern! Und alle ziehen die Schwimmweste an!', es: '¡Al abordaje! ¡Y poneos todos el chaleco salvavidas!' }, { it: 'Nessuno mi ha mai detto grazie. Nessuno!', de: 'Keiner hat je danke zu mir gesagt. Keiner!', es: 'Nadie me ha dado nunca las gracias. ¡Nadie!' }],
        stun: { it: 'Guasto al motore! Restate seduti, per favore!', de: 'Motorschaden! Bleibt bitte sitzen!', es: '¡Avería en el motor! ¡Quedaos sentados, por favor!' },
        defeat: { it: 'Impossibile… battuto da una bicicletta…', de: 'Unmöglich … besiegt von einem Fahrrad …', es: 'Imposible… vencido por una bicicleta…' }
      }
    },
    // ---- v12 world 2 "Malta di Sotto"
    boss_treno: {
      name: { it: 'Il Treno Fantasma', de: 'Der Geisterzug', es: 'El Tren Fantasma' },
      title: { it: 'Locomotiva della ferrovia perduta', de: 'Lokomotive der verlorenen Eisenbahn', es: 'Locomotora del ferrocarril perdido' },
      big: true, reward: 300, hp: 2300, phases: 3, hw: 6.0, y0: 0, y1: 4.6, offset: 12.4, show: [[6.1, 2.5], [0, 2.1]], long: true, lift: true, maxV: 44, acc: 24,
      sig: 'sig_fischio', attacks: [['steam', 'coal', 'steamhunt'], ['coal', 'wagon', 'handcar', 'coalmines'], ['wagon', 'steamwall', 'coalmines', 'handcar', 'steamcoal']], stunAfter: [3, 4, 4], stunDur: 3.2, gap: [1.3, 1.0, 0.7],
      taunt: {
        start: { it: 'Tuuu-tuuu! Biglietto, prego! Non ce l\'hai? Allora sei il mio carbone!', de: 'Tuuu-tuuu! Fahrkarte, bitte! Du hast keine? Dann bist du meine Kohle!', es: '¡Chuuu-chuuu! ¡Billete, por favor! ¿No tienes? ¡Pues serás mi carbón!' },
        phase: [{ it: 'Vagoni, staccatevi! Travolgetelo!', de: 'Waggons, abkoppeln! Überrollt ihn!', es: '¡Vagones, soltaos! ¡Arrolladlo!' }, { it: 'Tutto il vapore! Nessuna fermata!', de: 'Volldampf! Kein Halt!', es: '¡A todo vapor! ¡Sin paradas!' }],
        stun: { it: 'La caldaia… scotta troppo! Pausa tecnica!', de: 'Der Kessel … ist zu heiß! Technische Pause!', es: 'La caldera… ¡quema demasiado! ¡Pausa técnica!' },
        defeat: { it: 'Capolinea… tutti giù… dal treno…', de: 'Endstation … alle aussteigen …', es: 'Fin de trayecto… bajad todos… del tren…' }
      }
    },
    boss_elefante: {
      name: { it: 'L\'Elefante di Ferro di Għar Dalam', de: 'Der Eiserne Elefant von Għar Dalam', es: 'El Elefante de Hierro de Għar Dalam' },
      title: { it: 'Guardiano delle ossa antiche', de: 'Wächter der uralten Knochen', es: 'Guardián de los huesos antiguos' },
      big: false, reward: 260, hp: 1500, phases: 2, hw: 2.6, y0: 0, y1: 4.4, offset: 11, show: [[-2.7, 3.2], [0.3, 2.6]], maxV: 44, acc: 26,
      sig: 'sig_zanna', attacks: [['quake', 'tusk', 'trunkthrow'], ['bones', 'tusk', 'quakeback', 'ribroll', 'bonewall']], stunAfter: [3, 4], stunDur: 3.0, gap: [1.3, 0.85],
      taunt: {
        start: { it: 'Centomila anni di sonno… e tu suoni il campanello?!', de: 'Hunderttausend Jahre Schlaf … und du klingelst?!', es: 'Cien mil años durmiendo… ¡¿y tú tocas el timbre?!' },
        phase: [{ it: 'La grotta trema! Piovono ossa!', de: 'Die Höhle bebt! Es regnet Knochen!', es: '¡La cueva tiembla! ¡Llueven huesos!' }],
        stun: { it: 'Uff… le mie ginocchia di ferro…', de: 'Uff … meine eisernen Knie …', es: 'Uf… mis rodillas de hierro…' },
        defeat: { it: 'Torno al museo… finalmente in pace…', de: 'Ich gehe zurück ins Museum … endlich in Frieden …', es: 'Vuelvo al museo… por fin en paz…' }
      }
    },
    boss_regina: {
      name: { it: 'La Regina della Ruggine', de: 'Die Rostkönigin', es: 'La Reina del Óxido' },
      title: { it: 'Signora di tutta la ruggine', de: 'Herrin über allen Rost', es: 'Señora de todo el óxido' },
      big: true, reward: 500, hp: 3450, phases: 3, sigGap: 13, hw: 2.6, y0: -1.6, y1: 1.9, offset: 9, show: [[0.7, 2.0], [0.2, 0.6]], alt: 4.9, fly: true,
      sig: 'sig_urlo', attacks: [['echo', 'spores', 'needle'], ['bats', 'echosweep', 'spores', 'dive'], ['rustmines', 'echosweep', 'bats', 'needle', 'echospores']], stunAfter: [3, 4, 5], stunDur: 3.0, gap: [1.2, 0.9, 0.65],
      taunt: {
        start: { it: 'Taci! Dove nessuno parla, niente fa male.', de: 'Schweig! Wo niemand spricht, tut nichts weh.', es: '¡Calla! Donde nadie habla, nada duele.' },
        phase: [{ it: 'Figli miei, volate! Portatemelo!', de: 'Meine Kinder, fliegt! Bringt ihn mir!', es: '¡Volad, hijos míos! ¡Traédmelo!' }, { it: 'Ascolta l\'eco: canta il tuo nome!', de: 'Hör das Echo: Es singt deinen Namen!', es: 'Escucha el eco: ¡canta tu nombre!' }],
        stun: { it: 'No… la luce! Spegnete quel faro!', de: 'Nein … das Licht! Macht diesen Scheinwerfer aus!', es: 'No… ¡la luz! ¡Apagad ese faro!' },
        defeat: { it: 'La ruggine… torna polvere… e la polvere… dorme…', de: 'Der Rost … wird wieder Staub … und der Staub … schläft …', es: 'El óxido… vuelve a ser polvo… y el polvo… duerme…' }
      }
    },
    // ---- v14 world 3 "Malta nel Cielo"
    boss_gabbiere: {
      name: { it: 'Il Gabbiere dell\'Arca', de: 'Der Ausguck der Arche', es: 'El Vigía del Arca' },
      title: { it: 'Vedetta delle Isole Volanti', de: 'Späher der schwebenden Inseln', es: 'Vigía de las Islas Voladoras' },
      big: false, reward: 320, hp: 2100, phases: 2, hw: 2.4, y0: 0, y1: 7.2, offset: 11, show: [[0.4, 7.6], [0, 2.7]], maxV: 44, acc: 26,
      sig: 'sig_specchio', attacks: [['glare', 'anchors', 'spotlight'], ['gulls', 'anchorfeint', 'glare', 'chainnet', 'barrelsdown']], stunAfter: [3, 4], stunDur: 3.0, gap: [1.25, 0.85],
      taunt: {
        start: { it: 'Dalla mia coffa vedo tutto il cielo. E vedo anche te!', de: 'Von meinem Ausguck sehe ich den ganzen Himmel. Und ich sehe auch dich!', es: '¡Desde mi cofa veo todo el cielo. Y también te veo a ti!' },
        phase: [{ it: 'Gabbiani, all\'attacco! Fiiiu!', de: 'Möwen, zum Angriff! Fiiiu!', es: '¡Gaviotas, al ataque! ¡Fiiiu!' }],
        stun: { it: 'Ahi… ho perso il cannocchiale!', de: 'Au … ich habe mein Fernrohr verloren!', es: '¡Ay… he perdido el catalejo!' },
        defeat: { it: 'Terra… terra in vista… e io ci cado sopra…', de: 'Land … Land in Sicht … und ich falle drauf …', es: 'Tierra… tierra a la vista… y me caigo encima…' }
      }
    },
    boss_gladiatori: {
      name: { it: 'Fede, Speranza e Carità', de: 'Glaube, Hoffnung und Liebe', es: 'Fe, Esperanza y Caridad' },
      title: { it: 'I tre biplani fantasma del 1940', de: 'Die drei Geister-Doppeldecker von 1940', es: 'Los tres biplanos fantasma de 1940' },
      big: true, reward: 450, hp: 3600, phases: 3, hw: 3.0, y0: -1.2, y1: 1.5, offset: 9.5, show: [[1.1, 1.7], [2.3, -0.2]], alt: 4.9, fly: true,
      sig: 'sig_picchiata', attacks: [['strafe', 'bombs3', 'loop'], ['bombs3', 'crossfire', 'loop', 'timebombs'], ['crossfire', 'loop', 'gunhunt', 'timebombs', 'strafebombs']], stunAfter: [3, 4, 5], stunDur: 3.0, gap: [1.2, 0.9, 0.7],
      taunt: {
        start: { it: 'Un tempo difendevamo quest\'isola. Ora la ruggine ci comanda… perdonaci!', de: 'Einst haben wir diese Insel verteidigt. Jetzt befiehlt uns der Rost … verzeih uns!', es: 'Antes defendíamos esta isla. Ahora el óxido nos manda… ¡perdónanos!' },
        phase: [{ it: 'Carità cade… ma noi voliamo ancora!', de: 'Liebe stürzt … aber wir fliegen noch!', es: 'Caridad cae… ¡pero nosotros seguimos volando!' }, { it: 'Resta solo Fede. Fede non si arrende mai!', de: 'Nur Glaube bleibt. Der Glaube gibt niemals auf!', es: 'Solo queda Fe. ¡La Fe nunca se rinde!' }],
        stun: { it: 'Il motore tossisce… come nel 1940…', de: 'Der Motor hustet … wie 1940 …', es: 'El motor tose… como en 1940…' },
        defeat: { it: 'La ruggine cade… siamo liberi! Grazie, amico. Addio!', de: 'Der Rost fällt ab … wir sind frei! Danke, Freund. Lebe wohl!', es: 'El óxido cae… ¡somos libres! Gracias, amigo. ¡Adiós!' }
      }
    },
    boss_ammiraglio: {
      name: { it: 'L\'Ammiraglio dell\'Arca', de: 'Der Admiral der Arche', es: 'El Almirante del Arca' },
      title: { it: 'Padrone del Cielo di Ruggine', de: 'Herr des Rosthimmels', es: 'Señor del Cielo de Óxido' },
      big: true, reward: 700, hp: 4900, phases: 4, hw: 3.3, y0: 0, y1: 8.4, offset: 12, show: [[-0.2, 7.3], [2.7, 5.1]], maxV: 44, acc: 26,
      sig: 'sig_catena', attacks: [['broadside', 'harpoon', 'capstan'], ['paras', 'broadside', 'depthmines', 'zepp', 'carronade'], ['storm', 'pulse', 'corebolt', 'carronade'], ['tilt', 'stormpulse', 'broadside', 'depthmines', 'corebolt']],
      stunAfter: [3, 4, 4, 5], stunDur: 3.0, gap: [1.3, 1.0, 0.85, 0.65],
      taunt: {
        start: { it: 'Benvenuto a bordo della mia Arca. Malta ora è mia… pezzo per pezzo!', de: 'Willkommen an Bord meiner Arche. Malta gehört jetzt mir … Stück für Stück!', es: 'Bienvenido a bordo de mi Arca. Malta ahora es mía… ¡pedazo a pedazo!' },
        phase: [{ it: 'Equipaggio! All\'arrembaggio!', de: 'Mannschaft! Entern!', es: '¡Tripulación! ¡Al abordaje!' }, { it: 'Cuore dell\'Arca, svegliati! Fulmini!', de: 'Herz der Arche, erwache! Blitze!', es: '¡Corazón del Arca, despierta! ¡Rayos!' }, { it: 'Se affondo io, affonda tutto il cielo!', de: 'Wenn ich untergehe, geht der ganze Himmel unter!', es: '¡Si me hundo yo, se hunde todo el cielo!' }],
        stun: { it: 'Timoniere! Chi ha mollato il timone?!', de: 'Steuermann! Wer hat das Ruder losgelassen?!', es: '¡Timonel! ¿Quién ha soltado el timón?' },
        defeat: { it: 'Il Cuore… si spegne… Malta torna giù… dolcemente…', de: 'Das Herz … erlischt … Malta sinkt zurück … ganz sanft …', es: 'El Corazón… se apaga… Malta vuelve a bajar… suavemente…' }
      }
    },
    // ---- world 4 "Malta nel Tempo"
    boss_basilisco: {
      name: { it: 'Il Basilisco d\'Assedio', de: 'Der Belagerungs-Basilisk', es: 'El Basilisco de Asedio' },
      title: { it: 'Il drago di ruggine a molla', de: 'Der Rostdrache zum Aufziehen', es: 'El dragón de óxido de cuerda' },
      big: false, reward: 520, hp: 7800, phases: 3, pace: [30, 33, 35], hw: 4.4, y0: 0, y1: 4.8, offset: 11, show: [[-4.0, 3.3], [3.0, 3.9]], wide: 24.6, maxV: 44, acc: 26, sig: 'sig_fiammata',
      attacks: [['bcannon', 'bflame', 'bball'], ['bcannon', 'bram', 'bmines', 'bfeint', 'bballs'], ['bwall', 'bram', 'bflameback', 'bmines', 'bbroad', 'bballs', 'bfeint']], stunAfter: [3, 4, 4], stunDur: 3.0, gap: [1.2, 0.95, 0.8],
      taunt: {
        start: { it: 'Tic, tac, ROAR! L\'Orologiaio mi ha caricato: ora carico io te!', de: 'Tick, tack, ROAR! Der Uhrmacher hat mich aufgezogen: Jetzt ziehe ich dich ab!', es: '¡Tic, tac, ROAR! El Relojero me ha dado cuerda: ¡ahora voy a por ti!' },
        phase: [{ it: 'Più giri di chiave! Più fuoco!', de: 'Mehr Schlüsseldrehungen! Mehr Feuer!', es: '¡Más vueltas de llave! ¡Más fuego!' }, { it: 'La molla è al massimo! Tutti i cannoni, fuoco!', de: 'Die Feder ist ganz aufgezogen! Alle Kanonen, Feuer!', es: '¡El muelle está al máximo! ¡Todos los cañones, fuego!' }],
        stun: { it: 'La molla… è scarica… qualcuno giri la chiave!', de: 'Die Feder … ist abgelaufen … dreht mal jemand den Schlüssel!', es: 'El muelle… sin cuerda… ¡que alguien gire la llave!' },
        defeat: { it: 'Tic… tac… e io che volevo solo essere un carillon…', de: 'Tick … tack … dabei wollte ich nur eine Spieluhr sein …', es: 'Tic… tac… y yo solo quería ser una caja de música…' }
      }
    },
    boss_nonna3000: {
      name: { it: 'Nonna 3000', de: 'Nonna 3000', es: 'Nonna 3000' },
      title: { it: 'La cuoca del futuro', de: 'Die Köchin der Zukunft', es: 'La cocinera del futuro' },
      big: true, reward: 700, hp: 7400, phases: 3, pace: [23, 25, 28], hw: 2.8, y0: 0, y1: 7.2, offset: 11.5, show: [[-0.6, 6.0], [0, 2.5]], maxV: 44, acc: 26, sig: 'sig_mattarello',
      attacks: [['dumplings', 'pinwave', 'potroll'], ['waiters', 'ovenbeam', 'pressurepots', 'dumplingfeint', 'pinwave', 'ladlehunt'], ['ovenbeam', 'soupwall', 'pindouble', 'potroll', 'pressurepots', 'menufisso', 'ladlehunt']], stunAfter: [3, 4, 5], stunDur: 3.0, gap: [1.2, 0.9, 0.7],
      taunt: {
        start: { it: 'Sei troppo magro! Apri la bocca: stufato in polvere, 3000 calorie!', de: 'Du bist zu dünn! Mund auf: Pulver-Eintopf, 3000 Kalorien!', es: '¡Estás demasiado delgado! Abre la boca: ¡estofado en polvo, 3000 calorías!' },
        phase: [{ it: 'Non hai finito il piatto?! Camerieri, un altro!', de: 'Du hast nicht aufgegessen?! Kellner, noch einen!', es: '¡¿No te has acabado el plato?! ¡Camareros, otro!' }, { it: 'Forno a duemila gradi! Oggi cucino TE!', de: 'Ofen auf zweitausend Grad! Heute koche ich DICH!', es: '¡Horno a dos mil grados! ¡Hoy te cocino a TI!' }],
        stun: { it: 'Errore 404: ricetta non trovata…', de: 'Fehler 404: Rezept nicht gefunden …', es: 'Error 404: receta no encontrada…' },
        defeat: { it: 'Aspetta… questo stufato è VERO? Che buono… mi ricordo di te, Carmela…', de: 'Warte … ist dieser Eintopf ECHT? Wie lecker … ich erinnere mich an dich, Carmela …', es: 'Espera… ¿este estofado es DE VERDAD? Qué rico… me acuerdo de ti, Carmela…' }
      }
    },
    boss_orologiaio: {
      name: { it: 'L\'Orologiaio del Diavolo', de: 'Der Uhrmacher des Teufels', es: 'El Relojero del Diablo' },
      title: { it: 'Padrone di tutte le ore', de: 'Herr aller Stunden', es: 'Señor de todas las horas' },
      big: true, reward: 1000, hp: 10200, phases: 4, pace: [26, 30, 32, 35], hw: 3.2, y0: 0, y1: 9.8, offset: 12.5, show: [[0, 6.5], [-0.1, 2.8]], maxV: 44, acc: 26, sig: 'sig_lancetta',
      attacks: [['handsweep', 'chimes', 'gearroll'], ['echoboss', 'chimefeint', 'handsweep', 'echoboss2', 'cuckoos'], ['timepulse', 'chimes', 'glyphhunt', 'handback', 'gearmines'], ['midnight', 'timepulse', 'echoboss', 'hourwall', 'gearchimes', 'glyphhunt']],
      stunAfter: [3, 4, 4, 5], stunDur: 3.0, gap: [1.25, 1.0, 0.85, 0.65],
      taunt: {
        start: { it: 'Sei in ritardo di quattrocento anni. Ma io ho tutto il tempo del mondo!', de: 'Du kommst vierhundert Jahre zu spät. Aber ich habe alle Zeit der Welt!', es: 'Llegas con cuatrocientos años de retraso. ¡Pero yo tengo todo el tiempo del mundo!' },
        phase: [{ it: 'Ti ricordi di loro? Il passato torna sempre!', de: 'Erinnerst du dich an sie? Die Vergangenheit kommt immer zurück!', es: '¿Te acuerdas de ellos? ¡El pasado siempre vuelve!' }, { it: 'Più lento… più veloce… il tempo balla con me!', de: 'Langsamer … schneller … die Zeit tanzt mit mir!', es: 'Más lento… más rápido… ¡el tiempo baila conmigo!' }, { it: 'Mezzanotte! Dodici colpi, tutti per te!', de: 'Mitternacht! Zwölf Schläge, alle für dich!', es: '¡Medianoche! ¡Doce campanadas, todas para ti!' }],
        stun: { it: 'No! Chi ha fermato il pendolo?!', de: 'Nein! Wer hat das Pendel angehalten?!', es: '¡No! ¿Quién ha parado el péndulo?' },
        defeat: { it: 'L\'orologio falso… segna l\'ora giusta… com\'è possibile…', de: 'Die falsche Uhr … zeigt die richtige Zeit … wie ist das möglich …', es: 'El reloj falso… da la hora correcta… cómo es posible…' }
      }
    },
    // ---- bonus boss: a cartoon driving instructor who turns into a giant cheese-pinching mouse at half life
    boss_aaron: {
      name: { it: 'Aaron, l\'istruttore di guida', de: 'Aaron, der Fahrlehrer', es: 'Aaron, el instructor de autoescuela' },
      title: { it: 'Boccia tutti dal 1987', de: 'Lässt seit 1987 alle durchfallen', es: 'Suspende a todos desde 1987' },
      big: false, reward: 200, hp: 620, phases: 3, cuts: [0.5, 0.25], pace: [13, 10, 10], hw: 2.2, y0: 0, y1: 2.7, offset: 9, show: [[-0.8, 2.5], [2.0, 1.3]], maxV: 44, acc: 26, telMin: 0.66, sig: 'sig_riesenbiss', sigFrom: 2,
      morph: { from: 2, t: 2.5, first: 'auto', form: 'maus', hw: 3.0, y1: 6.4, offset: 11, show: [[-2.9, 4.8], [1.5, 4.8]] },
      attacks: [['stopsign', 'cones', 'fullbrake', 'parkbay', 'crosscar'], ['tailwhip', 'bite', 'cheeseroll', 'squeak', 'dig'], ['tailback', 'cheeserain', 'bitefeint', 'squeakroll', 'dig', 'bite']], stunAfter: [3, 4, 4], stunDur: 2.9, gap: [1.25, 0.95, 0.8],
      taunt: {
        start: { it: 'Specchietto! Freccia! Angolo cieco! Bocciato!', de: 'Spiegel! Blinker! Schulterblick! Durchgefallen!', es: '¡Espejo! ¡Intermitente! ¡Ángulo muerto! ¡Suspendido!' },
        phase: [{ it: 'Basta lezioni! Sento odore di FORMAGGIO!', de: 'Schluss mit dem Unterricht! Ich rieche KÄSE!', es: '¡Se acabaron las clases! ¡Huelo a QUESO!' }, { it: 'Tutto il formaggio di Malta è MIO!', de: 'Der ganze Käse von Malta gehört MIR!', es: '¡Todo el queso de Malta es MÍO!' }],
        stun: { it: 'Chi ha toccato il mio secondo freno?!', de: 'Wer war an meiner zweiten Bremse?!', es: '¡¿Quién ha tocado mi segundo freno?!' },
        cheese: { it: 'Formaggio? Dove? Un momento di pausa!', de: 'Käse? Wo? Kurze Pause!', es: '¿Queso? ¿Dónde? ¡Una pausa!' },
        defeat: { it: 'Va bene… promosso. Hai per caso un po\' di formaggio?', de: 'Na gut … bestanden. Hast du vielleicht ein bisschen Käse?', es: 'Está bien… aprobado. ¿Tienes un poquito de queso?' }
      }
    },
    // ---- bonus boss: the language teacher. He teaches whatever language the player is learning (read when it is needed)
    boss_francesco: {
      get name() { return FRA.name[learnLang()]; },
      title: { it: 'Corregge perfino i cartelli', de: 'Korrigiert sogar die Schilder', es: 'Corrige hasta los carteles' },
      big: true, reward: 260, hp: 1700, phases: 3, hw: 2.6, y0: 0, y1: 4.6, offset: 10.5, show: [[0.1, 4.1], [1.9, 0.5]], maxV: 44, acc: 25, telMin: 0.62, sig: 'sig_penna', sigFrom: 3, duelEvery: 5,
      morph: { from: 3, t: 2.2, first: 'desk', form: 'paper', hw: 3.2, y1: 8.2, offset: 11.5, show: [[0, 7.1], [0, 3.6]] },
      attacks: [['redpens', 'dictionary', 'dictation', 'articlegate'], ['redpens', 'chalkcloud', 'register', 'dictation', 'articlegate', 'dictionary'], ['redpens', 'chalkcloud', 'register', 'exam', 'articlegate', 'dictionary']],
      stunAfter: [3, 4, 4], stunDur: 2.8, gap: [1.2, 1.0, 0.85],
      taunt: {
        start: { it: 'Interrogazione! Chi non sa gli articoli, spinge la moto!', de: 'Mündliche Prüfung! Wer die Artikel nicht kann, schiebt das Motorrad!', es: '¡Examen oral! ¡Quien no sabe los artículos, empuja la moto!' },
        phase: [{ it: 'Un errore! Dove? Lo trovo io, lo trovo sempre!', de: 'Ein Fehler! Wo? Ich finde ihn, ich finde ihn immer!', es: '¡Un error! ¿Dónde? ¡Lo encuentro yo, lo encuentro siempre!' },
          { it: 'E adesso… l\'ESAME FINALE!', de: 'Und jetzt … die ABSCHLUSSPRÜFUNG!', es: 'Y ahora… ¡el EXAMEN FINAL!' }],
        stun: { it: 'La mia penna rossa! Dov\'è la mia penna rossa?', de: 'Mein Rotstift! Wo ist mein Rotstift?', es: '¡Mi bolígrafo rojo! ¿Dónde está mi bolígrafo rojo?' },
        good: { it: 'Giusto?! Hai studiato! Ecco, mi è caduta la penna.', de: 'Richtig?! Du hast gelernt! Jetzt ist mir der Stift runtergefallen.', es: '¡¿Correcto?! ¡Has estudiado! Mira, se me ha caído el bolígrafo.' },
        defeat: { it: 'Dieci e lode. E non dire a nessuno che sto piangendo.', de: 'Eine Eins mit Sternchen. Und sag niemandem, dass ich weine.', es: 'Un diez, matrícula de honor. Y no le digas a nadie que estoy llorando.' }
      }
    }
  };

  var TAUNTS = {
    spawn: [
      { it: 'Fermati!', de: 'Halt an!', es: '¡Alto ahí!' },
      { it: 'Dammi i tuoi rottami!', de: 'Gib mir deinen Schrott!', es: '¡Dame tu chatarra!' },
      { it: 'Scendi dalla bici!', de: 'Steig vom Rad ab!', es: '¡Baja de la bici!' },
      { it: 'Non scappare!', de: 'Lauf nicht weg!', es: '¡No te escapes!' },
      { it: 'Prendetelo!', de: 'Schnappt ihn!', es: '¡Cogedlo!' },
      { it: 'Lascia la bici e vattene!', de: 'Lass das Rad da und verschwinde!', es: '¡Deja la bici y lárgate!' },
      { it: 'Guarda dietro di te!', de: 'Schau hinter dich!', es: '¡Mira detrás de ti!' },
      { it: 'Frena, se hai coraggio!', de: 'Brems, wenn du dich traust!', es: '¡Frena, si te atreves!' },
      { it: 'Vuota le tasche!', de: 'Leer deine Taschen!', es: '¡Vacía los bolsillos!' }
    ],
    hit: [
      { it: 'Preso!', de: 'Erwischt!', es: '¡Te di!' },
      { it: 'Ti è piaciuto?', de: 'Hat dir das gefallen?', es: '¿Te ha gustado?' },
      { it: 'Beccati questo!', de: 'Nimm das!', es: '¡Toma esa!' },
      { it: 'Cadi, dai!', de: 'Fall schon hin!', es: '¡Cáete ya!' }
    ],
    tether: [
      { it: 'Vieni qui!', de: 'Komm her!', es: '¡Ven aquí!' },
      { it: 'Tira! Tira forte!', de: 'Zieh! Zieh kräftig!', es: '¡Tirad! ¡Tirad fuerte!' }
    ],
    knight: [
      { it: 'In guardia!', de: 'En garde! Pass auf!', es: '¡En guardia!' },
      { it: 'Inginocchiati!', de: 'Knie nieder!', es: '¡Arrodíllate!' }
    ],
    dead: [
      { it: 'Ah ah! I tuoi rottami sono miei!', de: 'Ha ha! Dein Schrott gehört mir!', es: '¡Ja, ja! ¡Tu chatarra es mía!' },
      { it: 'Dormi bene, ciclista!', de: 'Schlaf gut, Radfahrer!', es: '¡Que duermas bien, ciclista!' }
    ],
    flee: [
      { it: 'Scappiamo! Via, via!', de: 'Hauen wir ab! Weg, weg!', es: '¡Huyamos! ¡Fuera, fuera!' }
    ],
    vespa: [
      { it: 'Zzzz! Sono più veloce di te!', de: 'Ssss! Ich bin schneller als du!', es: '¡Bzzz! ¡Soy más rápido que tú!' },
      { it: 'Attento alla mia sciabola!', de: 'Pass auf meinen Säbel auf!', es: '¡Ojo con mi sable!' },
      { it: 'Ti taglio le gomme!', de: 'Ich schlitze dir die Reifen auf!', es: '¡Te rajo las ruedas!' }
    ],
    motocarro: [
      { it: 'Vedetta! Eccolo là!', de: 'Ausguck! Da ist er!', es: '¡Vigía! ¡Ahí está!' },
      { it: 'Bottiglie pronte! Lancia!', de: 'Flaschen bereit! Wirf!', es: '¡Botellas listas! ¡Lanza!' },
      { it: 'Terra in vista… e un ciclista!', de: 'Land in Sicht … und ein Radfahrer!', es: '¡Tierra a la vista… y un ciclista!' }
    ],
    catapulta: [
      { it: 'Carica la catapulta!', de: 'Lade das Katapult!', es: '¡Carga la catapulta!' },
      { it: 'Un pastizz caldo per te!', de: 'Ein heißer Pastizz für dich!', es: '¡Un pastizz caliente para ti!' },
      { it: 'Fuoco! Più in alto!', de: 'Feuer! Höher!', es: '¡Fuego! ¡Más alto!' }
    ],
    scudiero: [
      { it: 'Muro di scudi! Non passerai!', de: 'Schildwall! Du kommst nicht durch!', es: '¡Muro de escudos! ¡No pasarás!' },
      { it: 'Spingete! Spingete!', de: 'Schiebt! Schiebt!', es: '¡Empujad! ¡Empujad!' },
      { it: 'Il mio scudo è più duro di te!', de: 'Mein Schild ist härter als du!', es: '¡Mi escudo es más duro que tú!' }
    ],
    zattera: [
      { it: 'Cannone pronto! Accendi la miccia!', de: 'Kanone bereit! Zünde die Lunte!', es: '¡Cañón listo! ¡Enciende la mecha!' },
      { it: 'Issa la vela, ciurma!', de: 'Hisst das Segel, Crew!', es: '¡Izad la vela, tripulación!' },
      { it: 'Una palla di cannone in regalo!', de: 'Eine Kanonenkugel als Geschenk!', es: '¡Una bala de cañón de regalo!' }
    ],
    // Tung Tung Tung Sahur: shouted as text only (no TTS: e.nospeak)
    tungtung: [
      { it: 'Tung tung tung… SAHUR!', de: 'Tung tung tung … SAHUR!', es: 'Tung tung tung… ¡SAHUR!' },
      { it: 'Sveglia! È l\'ora del sahur!', de: 'Aufwachen! Es ist Sahur-Zeit!', es: '¡Despierta! ¡Es la hora del sahur!' },
      { it: 'Tung! Tung! Tung! Non scappare!', de: 'Tung! Tung! Tung! Lauf nicht weg!', es: '¡Tung! ¡Tung! ¡Tung! ¡No huyas!' }
    ],
    tunghit: [
      { it: 'TUNG! Svegliato?', de: 'TUNG! Wach geworden?', es: '¡TUNG! ¿Ya estás despierto?' },
      { it: 'Tung tung tung… SAHUR!', de: 'Tung tung tung … SAHUR!', es: 'Tung tung tung… ¡SAHUR!' }
    ],
    tungbye: [
      { it: 'Tung… tung… troppo veloce. Sahur finito.', de: 'Tung … tung … zu schnell. Sahur vorbei.', es: 'Tung… tung… demasiado rápido. Se acabó el sahur.' },
      { it: 'Va bene, torno a dormire. Tung.', de: 'Na gut, ich geh wieder schlafen. Tung.', es: 'Vale, vuelvo a dormir. Tung.' }
    ],
    tungdead: { it: 'Tung… tung… tuuung…', de: 'Tung … tung … tuuung …', es: 'Tung… tung… tuuung…' },
    // ---- world 2: the creatures of the rust
    talpa: [
      { it: 'Scava, scava, scava!', de: 'Grab, grab, grab!', es: '¡Cava, cava, cava!' },
      { it: 'Sotto di te! Sorpresa!', de: 'Unter dir! Überraschung!', es: '¡Debajo de ti! ¡Sorpresa!' }
    ],
    pipistrello: [
      { it: 'Squiik! Squiik!', de: 'Fiiep! Fiiep!', es: '¡Iiic! ¡Iiic!' },
      { it: 'Tre ali di ruggine per te!', de: 'Drei Rostflügel für dich!', es: '¡Tres alas de óxido para ti!' }
    ],
    ragno: [
      { it: 'Ti ho visto dal soffitto…', de: 'Ich habe dich von der Decke aus gesehen …', es: 'Te he visto desde el techo…' },
      { it: 'Otto zampe, otto occhi, zero pietà!', de: 'Acht Beine, acht Augen, null Gnade!', es: '¡Ocho patas, ocho ojos, cero piedad!' }
    ],
    minatore: [
      { it: 'Fuoco alle micce!', de: 'Feuer an die Lunten!', es: '¡Fuego a las mechas!' },
      { it: 'Attento, ragazzo: scoppia!', de: 'Pass auf, Junge: Das knallt!', es: '¡Cuidado, chico: que explota!' },
      { it: 'In miniera si lavora, non si corre!', de: 'Im Bergwerk wird gearbeitet, nicht gerast!', es: '¡En la mina se trabaja, no se corre!' }
    ],
    spora: [
      { it: 'Pfff… pfff…', de: 'Pfff … pfff …', es: 'Pfff… pfff…' }
    ],
    // ---- world 3: the sky fleet of the Arca
    zeppelin: [
      { it: 'Bombe in arrivo! Guarda in alto!', de: 'Bomben im Anflug! Schau nach oben!', es: '¡Bombas en camino! ¡Mira arriba!' },
      { it: 'Dal cielo, con affetto!', de: 'Vom Himmel, mit Liebe!', es: '¡Desde el cielo, con cariño!' }
    ],
    aquilone: [
      { it: 'Il vento è mio amico!', de: 'Der Wind ist mein Freund!', es: '¡El viento es mi amigo!' },
      { it: 'Giù in picchiata! Yuhuu!', de: 'Im Sturzflug runter! Juhuu!', es: '¡En picado! ¡Yujuu!' }
    ],
    nembo: [
      { it: 'Brontolo, brontolo… ZAC!', de: 'Grummel, grummel … ZACK!', es: 'Gruño, gruño… ¡ZAS!' },
      { it: 'Un fulmine tutto per te!', de: 'Ein Blitz nur für dich!', es: '¡Un rayo solo para ti!' }
    ],
    arpionista: [
      { it: 'Ti aggancio e ti porto a bordo!', de: 'Ich hake dich an und hole dich an Bord!', es: '¡Te engancho y te subo a bordo!' },
      { it: 'Remate, ragazzi! Remate nel cielo!', de: 'Rudert, Jungs! Rudert durch den Himmel!', es: '¡Remad, chicos! ¡Remad por el cielo!' }
    ],
    torretta: [
      { it: 'Pezzo carico! Fuoco!', de: 'Geschütz geladen! Feuer!', es: '¡Pieza cargada! ¡Fuego!' },
      { it: 'Nessuno passa sul mio ponte!', de: 'Niemand kommt über mein Deck!', es: '¡Nadie pasa por mi cubierta!' }
    ],
    paracadutista: [
      { it: 'Geronimooo!', de: 'Geronimooo!', es: '¡Gerónimooo!' },
      { it: 'Atterro proprio davanti a te!', de: 'Ich lande genau vor dir!', es: '¡Aterrizo justo delante de ti!' }
    ],
    gang: [
      { it: 'Per i Corsari Rossi!', de: 'Für die Roten Korsaren!', es: '¡Por los Corsarios Rojos!' },
      { it: 'La Ciurma del Sale non perdona!', de: 'Die Salz-Crew verzeiht nicht!', es: '¡La Tripulación de la Sal no perdona!' },
      { it: 'La Banda della Ruggine ti saluta!', de: 'Die Rost-Bande grüßt dich!', es: '¡Recuerdos de la Banda del Óxido!' },
      { it: 'I Pirati del Gozo sono arrivati!', de: 'Die Gozo-Piraten sind da!', es: '¡Han llegado los Piratas de Gozo!' }
    ]
  };

  var WEAPON_DEF = {
    ram: { dmg: 14, rate: 2, range: 1.2, energy: 0 },
    flamer: { dmg: 5, rate: 9, range: 4, energy: 0.25 },
    pastizzi: { dmg: 30, rate: 1.1, range: 14, energy: 1.2 },
    scrap: { dmg: 24, rate: 1.5, range: 8, energy: 0.8 },
    harpoon: { dmg: 22, rate: 0.9, range: 12, energy: 0.8 },
    tesla: { dmg: 16, rate: 1.7, range: 9, energy: 1.4 },
    // v13 "Follia" weapons
    saw: { dmg: 24, rate: 4.5, range: 3, energy: 0.2 },          // twin circular saws: cut everything close in front
    gatling: { dmg: 14, rate: 10, range: 15, energy: 0.12 },     // pastizzi gatling: a hail of straight shots
    fuochi: { dmg: 70, rate: 2, range: 18, energy: 1 },          // festa fireworks: homing rockets with a big bang
    fulmine: { dmg: 60, rate: 2.2, range: 13, energy: 1.2 },     // lightning cannon v2: chains up to five times
    // v14 world 3 weapons
    skyharpoon: { dmg: 70, rate: 2.4, range: 16, energy: 1.0 },   // sky harpoon: picks flyers first, reels them in and stuns them
    thunder: { dmg: 72, rate: 2.4, range: 15, energy: 1.3 },      // thunder cannon: golden chain lightning (chain 6), short stun
    missile: { dmg: 120, rate: 2.4, range: 22, energy: 1.4 },     // rust missiles: homing rockets with smoke trails and a splash
    // world 4 weapons
    ballista: { dmg: 235, rate: 1.4, range: 26, energy: 1.7 },    // siege ballista: one huge bolt that goes through everything in line
    laser: { dmg: 36, rate: 10, range: 28, energy: 0.26 },        // prism laser: a steady beam onto the first target
    clockblade: { dmg: 105, rate: 2, range: 22, energy: 1.4 }     // the Watchmaker's hands: fly out and back, hit twice, slow the target
  };
  // ---- attack variants (world 4 update). The first attacks of every boss are hand-written in bossAttackRun(); the
  // variants are data for runDef(). T = warning before the first impact (× telMul), n = [per phase] or a number,
  // sp = spacing, gap = delay between two impacts. Kinds of attack:
  //   volley  n marks around the predicted spot, one after the other (ord: 'lr' left→right, 'rl', 'io' inside→out)
  //   wall    n marks at once with ONE safe hole: ride into the hole
  //   mines   shots land early and tick on the road, then go off (fuse)
  //   feint   a mark that vanishes at the last moment, and the real one with a full warning of its own
  //   homing  a mark that follows the bike and locks (lock s before the impact): change speed when it stops
  //   roller  something rolls at the bike: brake and let it die out, dodge through it, jump it or shoot it to pieces
  //   wave    shock rings running back from the boss (back: and home again)
  //   combo   a, then b after dt seconds
  var ATK = {
    // Pescatore
    castnet: { k: 'homing', T: 1.9, lock: 0.9, w: 2.7, h: 1.9, dmg: 6, kind: 'net', tangle: 1.4, lob: { kind: 'net', dur: 0.8, ox: -1.2, oy: 3.6, r: 0.7 } },
    barrelroll: { k: 'roller', T: 0.8, n: [1, 2], gap: 1.95, rel: 7.5, r: 0.5, skin: 'barrel', dmg: 10 },
    fishmines: { k: 'mines', T: 0.95, fuse: 0.9, n: 3, sp: 3.3, gap: 0.22, w: 2.4, h: 2.2, dmg: 11, kind: 'blast', skin: 'barrel', lob: { kind: 'barrel', ox: -2.2, oy: 2.6, r: 0.4 } },
    netfeint: { k: 'feint', Ta: 1.2, T: 1.0, w: 2.8, h: 1.9, dmg: 6, kind: 'net', tangle: 1.5, lob: { kind: 'net', dur: 0.8, ox: -1.2, oy: 3.6, r: 0.7 } },
    // Re dei Rottami
    tireroll: { k: 'roller', T: 0.85, n: [2, 2, 2], gap: 1.95, rel: 8, r: 0.6, skin: 'tire', dmg: 12 },
    slamfeint: { k: 'feint', Ta: 1.25, T: 1.1, w: 3.2, h: 2.5, dmg: 20, kind: 'slam', iy: 3, ball: true },
    scrapsweep: { k: 'volley', ord: 'lr', T: 1.2, n: 6, sp: 2.5, gap: 0.12, w: 1.8, h: 2.4, dmg: 10, kind: 'scrapfall', lob: { kind: 'scrapchunk', dur: 0.75, sky: true, drift: 3, g: 6, r: 0.4 } },
    rollrain: { k: 'combo', a: 'tireroll', one: true, b: 'rain', dt: 2.6 },
    // Cavaliere Nero
    macehunt: { k: 'homing', T: 1.7, lock: 0.85, n: [1, 2], gap: 1.95, w: 2.3, h: 2.2, dmg: 12, kind: 'blast', lob: { kind: 'mace', dur: 0.7, ox: 0, oy: 2.6, r: 0.4 } },
    swordwave: { k: 'volley', ord: 'io', T: 1.15, n: 5, sp: 2.6, gap: 0.24, w: 2.0, h: 1.0, dmg: 10, kind: 'shock', iy: 3 },
    // Strega della Tempesta
    twister: { k: 'homing', T: 2.0, lock: 0.85, w: 2.8, h: 6, dmg: 13, kind: 'twister', ix: -2, iy: 3 },
    sandmines: { k: 'mines', T: 0.95, fuse: 0.9, n: 4, sp: 3.1, gap: 0.18, w: 2.3, h: 2.4, dmg: 12, kind: 'blast', skin: 'bomb', lob: { kind: 'bomb', ox: 0, oy: -1, r: 0.36 } },
    boltsweep: { k: 'volley', ord: 'rl', T: 1.05, n: 5, sp: 2.9, gap: 0.24, w: 2.0, h: 12, dmg: 12, kind: 'lightning' },
    gustbombs: { k: 'combo', a: 'gust', b: 'bombs', dt: 0.6 },
    // Gigante
    boulder: { k: 'roller', T: 1.0, n: [1, 1], gap: 1.95, rel: 7.5, r: 0.8, skin: 'boulder', dmg: 15, fl: 'stompT' },
    doublestomp: { k: 'wave', T: 0.95, n: 5, gap: 0.24, step: 3.4, back: true, w: 2.4, h: 0.9, dmg: 11, kind: 'shock', iy: 3.5, fl: 'stompT' },
    columnfeint: { k: 'feint', Ta: 1.2, T: 1.1, w: 3.0, h: 3.0, dmg: 17, kind: 'rock', iy: 2, lob: { kind: 'rock', dur: 0.8, sky: true, drift: 0.8, g: 8, r: 0.8 } },
    // Gran Corsaro
    mortar: { k: 'homing', T: 1.85, lock: 0.9, w: 2.7, h: 2.5, dmg: 15, kind: 'blast', lob: { kind: 'cannonball', dur: 0.85, ox: -3.5, oy: 5.4, r: 0.45 } },
    chainshot: { k: 'volley', ord: 'lr', T: 1.4, n: 5, sp: 2.9, gap: 0.11, w: 2.2, h: 2.3, dmg: 13, kind: 'blast', lob: { kind: 'cannonball', dur: 0.85, ox: -3.5, oy: 5.4, r: 0.3 } },
    powderkegs: { k: 'roller', T: 0.85, n: [1, 2, 2], gap: 1.95, rel: 8, r: 0.5, skin: 'keg', dmg: 13 },
    wallshot: { k: 'wall', T: 1.55, n: 5, sp: 3.0, w: 2.5, h: 2.5, dmg: 14, kind: 'blast', lob: { kind: 'cannonball', dur: 0.95, ox: -3.5, oy: 5.4, r: 0.32 } },
    cannonfire: { k: 'combo', a: 'cannon', b: 'molotov', dt: 2.1 },
    // Treno Fantasma
    steamhunt: { k: 'homing', T: 1.8, lock: 0.9, w: 2.7, h: 2.8, dmg: 11, kind: 'steam', iy: 1.5, fl: 'steamT' },
    handcar: { k: 'roller', T: 0.9, n: [1, 1, 2], gap: 1.95, rel: 8.5, r: 0.6, skin: 'cart', dmg: 13, fl: 'whistle' },
    coalmines: { k: 'mines', T: 0.95, fuse: 0.9, n: [3, 3, 4], sp: 3.0, gap: 0.2, w: 2.2, h: 2.2, dmg: 11, kind: 'blast', skin: 'coal', fl: 'shovelT', lob: { kind: 'coal', ox: -4.6, oy: 3.6, r: 0.32 } },
    steamwall: { k: 'wall', T: 1.5, n: 5, sp: 2.9, w: 2.4, h: 2.8, dmg: 11, kind: 'steam', iy: 1.5, fl: 'steamT' },
    steamcoal: { k: 'combo', a: 'steam', b: 'coal', dt: 2.7 },
    // Elefante di Ferro
    trunkthrow: { k: 'homing', T: 1.8, lock: 0.9, w: 2.6, h: 2.6, dmg: 13, kind: 'rock', fl: 'trumpetT', lob: { kind: 'rock', dur: 0.8, ox: -3.2, oy: 3.6, r: 0.6 } },
    quakeback: { k: 'wave', T: 0.95, n: 5, gap: 0.24, step: 3.3, back: true, w: 2.4, h: 0.9, dmg: 11, kind: 'shock', iy: 3.5, fl: 'stompT' },
    ribroll: { k: 'roller', T: 0.85, n: [1, 2], gap: 1.95, rel: 7.5, r: 0.6, skin: 'skull', dmg: 12, fl: 'trumpetT' },
    bonewall: { k: 'wall', T: 1.45, n: 5, sp: 2.9, w: 2.3, h: 2.6, dmg: 12, kind: 'bone', fl: 'trumpetT', lob: { kind: 'bone', dur: 0.8, sky: true, drift: 1, g: 8, r: 0.5 } },
    // Regina della Ruggine
    needle: { k: 'homing', T: 1.75, lock: 0.85, n: 1, gap: 1.95, w: 2.2, h: 2.6, dmg: 10, kind: 'scrapfall', lob: { kind: 'needle', dur: 0.5, ox: 0, oy: -0.6, g: 2, r: 0.4 } },
    echosweep: { k: 'volley', ord: 'lr', T: 1.05, n: 6, sp: 2.7, gap: 0.12, w: 2.2, h: 1.0, dmg: 8, kind: 'echo', iy: 3, fl: 'singT' },
    rustmines: { k: 'mines', T: 0.95, fuse: 0.9, n: 3, sp: 3.4, gap: 0.15, w: 2.4, h: 2.6, dmg: 8, kind: 'spore', skin: 'spore', lob: { kind: 'sporeball', ox: 0, oy: -0.4, r: 0.36 } },
    echospores: { k: 'combo', a: 'echo', b: 'spores', dt: 2.7 },
    // Gabbiere dell'Arca
    spotlight: { k: 'homing', T: 1.9, lock: 0.85, w: 2.8, h: 2.6, dmg: 12, kind: 'glare' },
    anchorfeint: { k: 'feint', Ta: 1.2, T: 1.05, w: 2.4, h: 2.6, dmg: 14, kind: 'slam', iy: 2, lob: { kind: 'anchor', dur: 0.8, ox: -3.1, oy: 4.2, r: 0.5 } },
    barrelsdown: { k: 'roller', T: 0.85, n: [1, 2], gap: 1.95, rel: 8, r: 0.5, skin: 'barrel', dmg: 12, fl: 'whistleT' },
    // Fede, Speranza e Carità
    crossfire: { k: 'volley', ord: 'rl', T: 1.2, n: 4, sp: 3.4, gap: 0.24, w: 3.2, h: 2.4, dmg: 10, kind: 'strafe', fl: 'strafeT' },
    timebombs: { k: 'mines', T: 0.95, fuse: 0.95, n: 4, sp: 3.0, gap: 0.2, w: 2.3, h: 2.5, dmg: 12, kind: 'blast', skin: 'ghost', lob: { kind: 'gbomb', ox: 0, oy: -0.4, r: 0.28 } },
    gunhunt: { k: 'homing', T: 1.7, lock: 0.85, n: [1, 1, 2], gap: 1.95, w: 3.0, h: 2.4, dmg: 11, kind: 'strafe', fl: 'strafeT' },
    strafebombs: { k: 'combo', a: 'strafe', b: 'bombs3', dt: 2.1 },
    // Ammiraglio dell'Arca
    capstan: { k: 'roller', T: 0.9, n: [1, 2, 2, 2], gap: 1.95, rel: 8.5, r: 0.7, skin: 'coil', dmg: 13 },
    depthmines: { k: 'mines', T: 0.95, fuse: 0.95, n: [3, 3, 4, 4], sp: 3.1, gap: 0.2, w: 2.4, h: 2.5, dmg: 13, kind: 'blast', skin: 'mine', lob: { kind: 'zbomb', ox: -2.4, oy: 5.2, r: 0.32 } },
    carronade: { k: 'volley', ord: 'lr', T: 1.25, n: 6, sp: 2.7, gap: 0.12, w: 2.1, h: 2.4, dmg: 12, kind: 'blast', fl: 'fireT', lob: { kind: 'shell', dur: 0.85, ox: -2.4, oy: 5.2, r: 0.3 } },
    corebolt: { k: 'homing', T: 1.7, lock: 0.85, n: [1, 1, 2, 2], gap: 1.95, w: 2.2, h: 12, dmg: 13, kind: 'skybolt', fl: 'coreT' },
    stormpulse: { k: 'combo', a: 'pulse', b: 'storm', dt: 2.1 },
    // Basilisco d'Assedio
    bcannon: { k: 'volley', ord: 'io', T: 1.35, n: [2, 3], sp: 3.5, gap: 0.3, w: 2.5, h: 2.5, dmg: 12, kind: 'blast', fl: 'fireT', lob: { kind: 'cannonball', dur: 0.95, ox: -5.0, oy: 2.7, r: 0.42 } },
    bflame: { k: 'wave', T: 1.05, n: [4, 5], gap: 0.22, step: 3.0, w: 2.7, h: 1.6, dmg: 10, kind: 'fire', fire: 0.3, fl: 'flameT' },
    bball: { k: 'roller', T: 0.95, n: 1, gap: 1.95, rel: 8, r: 0.75, skin: 'ball', dmg: 12, fl: 'fireT' },
    bballs: { k: 'roller', T: 0.9, n: 2, gap: 1.95, rel: 8.5, r: 0.75, skin: 'ball', dmg: 12, fl: 'fireT' },
    bmines: { k: 'mines', T: 0.95, fuse: 0.9, n: 4, sp: 3.1, gap: 0.2, w: 2.4, h: 2.4, dmg: 11, kind: 'blast', skin: 'bomb', fl: 'throwT', lob: { kind: 'bomb', ox: -5.0, oy: 2.7, r: 0.36 } },
    bfeint: { k: 'feint', Ta: 1.2, T: 1.05, w: 2.9, h: 2.5, dmg: 16, kind: 'blast', fl: 'fireT', lob: { kind: 'cannonball', dur: 0.85, ox: -5.0, oy: 2.7, r: 0.5 } },
    // Nonna 3000
    dumplings: { k: 'volley', ord: 'io', T: 1.25, n: [3, 4, 5], sp: 3.1, gap: 0.24, w: 2.3, h: 2.4, dmg: 12, kind: 'stew', fl: 'throwT', lob: { kind: 'dumpling', dur: 0.9, ox: -2.3, oy: 5.0, r: 0.4 } },
    dumplingfeint: { k: 'feint', Ta: 1.2, T: 1.05, w: 2.8, h: 2.4, dmg: 15, kind: 'stew', tangle: 0.7, fl: 'throwT', lob: { kind: 'pot', dur: 0.85, ox: -2.3, oy: 5.0, r: 0.55 } },
    pinwave: { k: 'wave', T: 1.0, n: [4, 5, 5], gap: 0.25, step: 3.3, w: 2.4, h: 0.9, dmg: 12, kind: 'shock', iy: 3.5, fl: 'pinT' },
    pindouble: { k: 'wave', T: 0.95, n: 5, gap: 0.23, step: 3.3, back: true, w: 2.4, h: 0.9, dmg: 12, kind: 'shock', iy: 3.5, fl: 'pinT' },
    ovenbeam: { k: 'homing', T: 1.9, lock: 0.85, w: 3.0, h: 2.6, dmg: 14, kind: 'beam', bx: -1.3, by: 2.7, bc: '#ff9a3a', fl: 'beamT' },
    potroll: { k: 'roller', T: 0.85, n: [1, 2, 2], gap: 1.95, rel: 8, r: 0.65, skin: 'pot', dmg: 13, fl: 'throwT' },
    pressurepots: { k: 'mines', T: 0.95, fuse: 1.0, n: [3, 3, 4], sp: 3.2, gap: 0.22, w: 2.6, h: 2.6, dmg: 13, kind: 'steam', skin: 'pot', fl: 'throwT', lob: { kind: 'pot', ox: -2.3, oy: 5.0, r: 0.45 } },
    soupwall: { k: 'wall', T: 1.5, n: 5, sp: 3.0, w: 2.5, h: 2.2, dmg: 13, kind: 'stew', tangle: 0.5, fl: 'throwT', lob: { kind: 'pot', dur: 0.95, ox: -2.3, oy: 5.0, r: 0.4 } },
    waiters: { k: 'summon', type: 'robocameriere', n: 2, dx: -2, dur: 1.1, fl: 'callT' },
    menufisso: { k: 'combo', a: 'dumplings', b: 'pinwave', dt: 2.1 },
    // Orologiaio del Diavolo
    handsweep: { k: 'volley', ord: 'lr', T: 1.2, n: [5, 6, 6, 7], sp: 2.8, gap: 0.13, w: 2.2, h: 2.6, dmg: 13, kind: 'blade', fl: 'sweepT' },
    handback: { k: 'combo', a: 'handsweep', b: 'handsweepr', dt: 2.1 },
    handsweepr: { k: 'volley', ord: 'rl', T: 1.0, n: 5, sp: 2.8, gap: 0.21, w: 2.2, h: 2.6, dmg: 13, kind: 'blade', fl: 'sweepT' },
    chimes: { k: 'volley', ord: 'io', T: 1.3, n: [2, 3, 3, 4], sp: 3.6, gap: 0.42, w: 2.9, h: 2.8, dmg: 16, kind: 'slam', iy: 2.5, fl: 'chimeT', lob: { kind: 'chime', dur: 0.7, sky: true, drift: 0, g: 14, r: 0.9 } },
    chimefeint: { k: 'feint', Ta: 1.2, T: 1.05, w: 3.0, h: 2.8, dmg: 17, kind: 'slam', iy: 2.5, fl: 'chimeT', lob: { kind: 'chime', dur: 0.7, sky: true, drift: 0, g: 14, r: 0.9 } },
    gearroll: { k: 'roller', T: 0.9, n: [1, 2, 2, 2], gap: 1.95, rel: 8.5, r: 0.8, skin: 'gear', dmg: 14 },
    glyphhunt: { k: 'homing', T: 1.7, lock: 0.85, n: [1, 1, 2, 2], gap: 1.95, w: 2.6, h: 3, dmg: 14, kind: 'beam', bx: 0, by: 6.6, bc: '#c48cff', fl: 'pulseT' },
    gearmines: { k: 'mines', T: 0.95, fuse: 1.0, n: 4, sp: 3.1, gap: 0.2, w: 2.4, h: 2.5, dmg: 13, kind: 'blast', skin: 'clock', lob: { kind: 'clock', ox: 0, oy: 6.6, r: 0.38 } },
    hourwall: { k: 'wall', T: 1.5, n: 6, sp: 2.9, w: 2.4, h: 2.8, dmg: 15, kind: 'slam', iy: 2, fl: 'chimeT', lob: { kind: 'chime', dur: 0.7, sky: true, drift: 0, g: 14, r: 0.7 } },
    gearchimes: { k: 'combo', a: 'gearroll', one: true, b: 'chimes', dt: 2.1 },
    cuckoos: { k: 'summon', type: 'cucu', n: 1, dx: 0, up: 6.5, dur: 1.0, fl: 'callT' },
    // Aaron: 1 the driving lesson, 2 the giant mouse
    stopsign: { k: 'volley', ord: 'io', T: 1.3, n: [2, 3], sp: 3.4, gap: 0.22, w: 2.0, h: 2.2, dmg: 9, kind: 'scrapfall', fl: 'throwT', lob: { kind: 'stopsign', dur: 0.75, ox: -1.3, oy: 2.4, g: 5, r: 0.4 } },
    cones: { k: 'wall', T: 1.6, n: 5, sp: 3.0, w: 2.3, h: 1.6, dmg: 9, kind: 'cone', fl: 'throwT', lob: { kind: 'cone', dur: 0.9, ox: 1.2, oy: 2.2, r: 0.35 } },
    parkbay: { k: 'homing', T: 1.95, lock: 0.95, w: 3.4, h: 2.2, dmg: 11, kind: 'parkbay', iy: 2, fl: 'whistleT' },
    crosscar: { k: 'roller', T: 1.0, n: 1, gap: 1.95, rel: 7.5, r: 0.7, skin: 'car', dmg: 11, fl: 'whistleT' },
    tailwhip: { k: 'wave', T: 1.05, n: 5, gap: 0.22, step: 3.2, w: 2.6, h: 0.9, dmg: 11, kind: 'shock', iy: 3 },
    cheeseroll: { k: 'roller', T: 0.9, n: 2, gap: 1.95, rel: 7.5, r: 0.7, skin: 'cheese', dmg: 11, fl: 'throwT' },
    squeak: { k: 'volley', ord: 'io', T: 1.15, n: 5, sp: 2.8, gap: 0.24, w: 2.2, h: 1.0, dmg: 9, kind: 'echo', iy: 2.5, fl: 'squeakT' },
    bwall: { k: 'wall', T: 1.55, n: 5, sp: 3.0, w: 2.5, h: 2.5, dmg: 12, kind: 'blast', fl: 'fireT', lob: { kind: 'cannonball', dur: 0.95, ox: -5.0, oy: 2.7, r: 0.36 } },
    bflameback: { k: 'wave', T: 1.0, n: 4, gap: 0.22, step: 3.1, back: true, w: 2.5, h: 1.4, dmg: 9, kind: 'fire', fire: 0.2, fl: 'flameT' },
    bbroad: { k: 'combo', a: 'bcannon', b: 'bflame', dt: 2.1 },
    ladlehunt: { k: 'homing', T: 1.75, lock: 0.85, n: [1, 1, 2], gap: 1.95, w: 2.4, h: 2.4, dmg: 13, kind: 'stew', tangle: 0.4, fl: 'throwT', lob: { kind: 'pot', dur: 0.7, ox: -2.3, oy: 5.0, r: 0.5 } },
    tailback: { k: 'wave', T: 1.0, n: 4, gap: 0.22, step: 3.2, back: true, bT: 1.3, bsp: 3.7, bw: 2.0, w: 2.4, h: 0.9, dmg: 11, kind: 'shock', iy: 3 },
    cheeserain: { k: 'volley', ord: 'rl', T: 1.2, n: 4, sp: 3.4, gap: 0.2, w: 1.7, h: 2.4, dmg: 10, kind: 'scrapfall', fl: 'squeakT', lob: { kind: 'cheese', dur: 0.8, sky: true, drift: 2, g: 7, r: 0.5 } },
    bitefeint: { k: 'feint', Ta: 1.2, T: 1.05, w: 2.8, h: 2.4, dmg: 14, kind: 'slam', iy: 2 },
    squeakroll: { k: 'combo', a: 'cheeseroll', one: true, b: 'squeak', dt: 2.1 },
    // Francesco
    redpens: { k: 'volley', ord: 'lr', T: 1.35, n: [3, 4, 5], sp: 2.9, gap: 0.11, w: 1.7, h: 2.2, dmg: 9, kind: 'pen', fl: 'throwT', lob: { kind: 'redpen', dur: 0.7, ox: -1.2, oy: 3.5, g: 5, r: 0.3 } },
    dictionary: { k: 'homing', T: 1.95, lock: 0.95, w: 3.2, h: 2.6, dmg: 13, kind: 'book', iy: 2, fl: 'slamT', lob: { kind: 'book', dur: 0.8, sky: true, drift: 1, g: 12, r: 0.7 } },
    chalkcloud: { k: 'volley', ord: 'io', T: 1.4, n: 3, sp: 3.6, gap: 0.3, w: 2.6, h: 2.0, dmg: 7, kind: 'chalk', tangle: 0.4, fl: 'dustT', lob: { kind: 'chalkbag', dur: 0.85, ox: -1.0, oy: 3.0, r: 0.3 } },
    dictation: { k: 'roller', T: 1.0, n: [1, 2, 2], gap: 1.95, rel: 7.5, r: 0.7, skin: 'paper', dmg: 10, fl: 'rollT' },
    register: { k: 'homing', T: 2.1, n: [1, 1, 2], gap: 1.95, lock: 0.7, w: 2.8, h: 6, dmg: 11, kind: 'spot', fl: 'lampT' },
    exam: { k: 'combo', a: 'chalkcloud', b: 'dictation', dt: 2.1 }
  };
  // the echoes of earlier bosses the Watchmaker calls back (small ghosts, ONE of their attacks each)
  var ECHOES = [
    { type: 'boss_rottame', s: 0.62, d: { k: 'feint', Ta: 1.15, T: 1.1, w: 3.0, h: 2.5, dmg: 16, kind: 'slam', iy: 3, lob: { kind: 'scrapchunk', dur: 0.75, sky: true, drift: 2, g: 6, r: 0.9 } } },
    { type: 'boss_gigante', s: 0.62, d: { k: 'roller', T: 1.0, n: 2, gap: 1.95, rel: 8, r: 0.8, skin: 'boulder', dmg: 14 } },
    { type: 'boss_treno', s: 0.6, d: { k: 'wall', T: 1.5, n: 5, sp: 2.9, w: 2.4, h: 2.8, dmg: 13, kind: 'steam', iy: 1.5 } },
    { type: 'boss_elefante', s: 0.66, d: { k: 'wave', T: 1.0, n: 5, gap: 0.25, step: 3.3, w: 2.4, h: 0.9, dmg: 12, kind: 'shock', iy: 3.5 } },
    { type: 'boss_corsaro', s: 0.5, d: { k: 'volley', ord: 'io', T: 1.35, n: 4, sp: 3.4, gap: 0.28, w: 2.4, h: 2.5, dmg: 14, kind: 'blast', lob: { kind: 'cannonball', dur: 0.9, sky: true, drift: 6, g: 12, r: 0.36 } } },
    { type: 'boss_tempesta', s: 0.7, d: { k: 'homing', T: 1.9, lock: 0.85, w: 2.8, h: 6, dmg: 13, kind: 'twister', ix: -2, iy: 3 } }
  ];
  // DODGE MOMENTS: one signature attack per boss that only the dodge answers. fx = how the blow is drawn.
  var SIG = {
    sig_ancora: { fx: 'drop', skin: 'anchor' }, sig_palla: { fx: 'drop', skin: 'ball' }, sig_lancia: { fx: 'ram' }, sig_fulmine: { fx: 'bolt', col: '#9ff3ff' },
    sig_pugno: { fx: 'wave', col: '#d9b25f', art: 'wave_dust' }, sig_bordata: { fx: 'beam', col: '#ffb347', art: 'beam_f' }, sig_fischio: { fx: 'wave', col: '#e6f4ee', art: 'wave_steam' }, sig_zanna: { fx: 'wave', col: '#c8a878', art: 'wave_dust' },
    sig_urlo: { fx: 'wave', col: '#ff6a3a', art: 'wave_song' }, sig_specchio: { fx: 'beam', col: '#fff2b0', art: 'beam_g' }, sig_picchiata: { fx: 'dive' }, sig_catena: { fx: 'drop', skin: 'anchor' },
    sig_fiammata: { fx: 'wave', col: '#ff7a1a', art: 'wave_fire' }, sig_mattarello: { fx: 'drop', skin: 'pin' }, sig_lancetta: { fx: 'drop', skin: 'hand' },
    sig_riesenbiss: { fx: 'bite' }, sig_penna: { fx: 'pen' }
  };
  var TIMERS = ['flameT', 'beamT', 'pinT', 'throwT', 'sweepT', 'chimeT', 'brakeT', 'whipT', 'biteT', 'squeakT', 'digT', 'cheeseT', 'slamT', 'dustT', 'rollT', 'lampT', 'quizT', 'boardT'];   // boss pose timers, counted down in hostile time
  var MAUSEN = { de: 'Ich will mausen!', it: 'Voglio rubare il formaggio!', es: '¡Quiero robar queso!' };
  var SAY = {
    shut: { it: 'CHIUSO', de: 'GESPERRT', es: 'CERRADO' }, brake: { it: 'FRENA!', de: 'BREMS!', es: '¡FRENA!' },
    board: { it: 'ALL\'ARREMBAGGIO!', de: 'ENTERN!', es: '¡AL ABORDAJE!' }
  };
  // After a watched intro scene (it already speaks the start line) the fight opens with these few words instead.
  var GO = {
    boss_pescatore: { it: 'Attento all\'amo!', de: 'Pass auf den Haken auf!', es: '¡Cuidado con el anzuelo!' },
    boss_rottame: { it: 'Tutti in ginocchio!', de: 'Alle auf die Knie!', es: '¡Todos de rodillas!' },
    boss_cavaliere: { it: 'Lancia in resta!', de: 'Lanze hoch!', es: '¡Lanza en ristre!' },
    boss_tempesta: { it: 'Ecco la mia previsione!', de: 'Hier kommt meine Vorhersage!', es: '¡Aquí está mi pronóstico!' },
    boss_gigante: { it: 'Troppo rumore!', de: 'Zu laut!', es: '¡Demasiado ruido!' },
    boss_corsaro: { it: 'Tutti ai cannoni!', de: 'Alle an die Kanonen!', es: '¡Todos a los cañones!' },
    boss_treno: { it: 'In carrozza!', de: 'Alles einsteigen!', es: '¡Viajeros al tren!' },
    boss_elefante: { it: 'Basta campanelli!', de: 'Schluss mit dem Klingeln!', es: '¡Basta de timbres!' },
    boss_regina: { it: 'Silenzio!', de: 'Ruhe!', es: '¡Silencio!' },
    boss_gabbiere: { it: 'Ti vedo!', de: 'Ich sehe dich!', es: '¡Te veo!' },
    boss_gladiatori: { it: 'Motori accesi!', de: 'Motoren an!', es: '¡Motores en marcha!' },
    boss_ammiraglio: { it: 'Arca, avanti tutta!', de: 'Arche, volle Kraft voraus!', es: '¡Arca, a toda máquina!' },
    boss_basilisco: { it: 'Tic, tac, fuoco!', de: 'Tick, tack, Feuer!', es: '¡Tic, tac, fuego!' },
    boss_nonna3000: { it: 'La cena è pronta!', de: 'Das Essen ist fertig!', es: '¡La cena está lista!' },
    boss_orologiaio: { it: 'Il tempo è scaduto!', de: 'Die Zeit ist um!', es: '¡Se acabó el tiempo!' },
    boss_aaron: { it: 'L\'esame comincia adesso!', de: 'Die Prüfung beginnt jetzt!', es: '¡El examen empieza ahora!' },
    boss_francesco: { it: 'Prima l\'articolo!', de: 'Zuerst der Artikel!', es: '¡Primero, el artículo!' }
  };
  var lastScene = null, sceneEar = null;                 // story.js: bus 'storyEnd' { id, skipped }
  function hearScenes() { if (RB.bus && RB.bus.on && sceneEar !== RB.bus) { sceneEar = RB.bus; RB.bus.on('storyEnd', function (e) { lastScene = e || null; }); } }
  function scenePlaying() { try { return RB.story && RB.story.playing ? RB.story.playing() : null; } catch (e) { return null; } }
  var STEADY = 0.16;      // strength of the hand that keeps a blocked bike on its wheels
  var SIG_DMG = { facile: 0.2, normale: 0.26, difficile: 0.35, estremo: 0.4, ultra: 0.45 };   // share of hpMax a missed dodge moment costs (before half of the armour)
  var SIG_NOW = 0.38;            // s before the impact when the press window opens (the dodge lasts 0.4 s)
  var COUNTER_T = 2, COUNTER_MUL = 1.4;

  // ---- Francesco, the language teacher: everything he writes is in the language the player is learning
  function learnLang() { var s = RB.save && RB.save.settings, l = s && s.learn; return l === 'de' || l === 'es' ? l : 'it'; }
  var FRA = {
    name: {
      it: { it: 'Francesco, il prof d\'italiano', de: 'Francesco, der Italienischlehrer', es: 'Francesco, el profesor de italiano' },
      de: { it: 'Francesco, il prof di tedesco', de: 'Francesco, der Deutschlehrer', es: 'Francesco, el profesor de alemán' },
      es: { it: 'Francesco, il prof di spagnolo', de: 'Francesco, der Spanischlehrer', es: 'Francesco, el profesor de español' }
    },
    arts: { it: ['il', 'lo', 'la'], de: ['der', 'die', 'das'], es: ['el', 'la', 'los'] },
    // article gates: noun in the learned language | the same in the two help languages. Only nouns with one possible article.
    nouns: {
      it: ['il freno|die Bremse|el freno', 'il motore|der Motor|el motor', 'il casco|der Helm|el casco', 'il ponte|die Brücke|el puente', 'il treno|der Zug|el tren', 'il pane|das Brot|el pan', 'il latte|die Milch|la leche', 'il miele|der Honig|la miel',
        'la ruota|das Rad|la rueda', 'la chiave|der Schlüssel|la llave', 'la catena|die Kette|la cadena', 'la strada|die Straße|la carretera', 'la notte|die Nacht|la noche', 'la nave|das Schiff|el barco', 'la luce|das Licht|la luz', 'la scuola|die Schule|la escuela',
        'lo zaino|der Rucksack|la mochila', 'lo zucchero|der Zucker|el azúcar', 'lo schermo|der Bildschirm|la pantalla', 'lo sconto|der Rabatt|el descuento', 'lo scheletro|das Skelett|el esqueleto', 'lo scudo|der Schild|el escudo', 'lo straniero|der Ausländer|el extranjero', 'lo scontrino|der Kassenbon|el recibo'],
      de: ['der Motor|il motore|el motor', 'der Helm|il casco|el casco', 'der Hafen|il porto|el puerto', 'der Mond|la luna|la luna', 'der Schlüssel|la chiave|la llave', 'der Turm|la torre|la torre', 'der Koffer|la valigia|la maleta', 'der Löffel|il cucchiaio|la cuchara',
        'die Brücke|il ponte|el puente', 'die Sonne|il sole|el sol', 'die Kette|la catena|la cadena', 'die Schule|la scuola|la escuela', 'die Bremse|il freno|el freno', 'die Gabel|la forchetta|el tenedor', 'die Stadt|la città|la ciudad', 'die Milch|il latte|la leche',
        'das Rad|la ruota|la rueda', 'das Brot|il pane|el pan', 'das Haus|la casa|la casa', 'das Fenster|la finestra|la ventana', 'das Schiff|la nave|el barco', 'das Licht|la luce|la luz', 'das Fahrrad|la bicicletta|la bicicleta', 'das Dach|il tetto|el tejado'],
      es: ['el puente|il ponte|die Brücke', 'el freno|il freno|die Bremse', 'el motor|il motore|der Motor', 'el sol|il sole|die Sonne', 'el tren|il treno|der Zug', 'el viento|il vento|der Wind', 'el puerto|il porto|der Hafen', 'el viaje|il viaggio|die Reise',
        'la llave|la chiave|der Schlüssel', 'la leche|il latte|die Milch', 'la noche|la notte|die Nacht', 'la luz|la luce|das Licht', 'la rueda|la ruota|das Rad', 'la sal|il sale|das Salz', 'la miel|il miele|der Honig', 'la flor|il fiore|die Blume',
        'los frenos|i freni|die Bremsen', 'los puentes|i ponti|die Brücken', 'los trenes|i treni|die Züge', 'los motores|i motori|die Motoren', 'los tomates|i pomodori|die Tomaten', 'los puertos|i porti|die Häfen', 'los viajes|i viaggi|die Reisen', 'los días|i giorni|die Tage']
    },
    help: { it: ['de', 'es'], de: ['it', 'es'], es: ['it', 'de'] },
    // false friends of exactly the language he teaches, written on the board between the attacks (2 lines of 14 characters)
    board: {
      it: ['burro =\nButter', 'caldo =\nwarm', 'camera =\nZimmer', 'firma =\nUnterschrift', 'nonno =\nOpa'],
      de: ['kalt =\nfreddo', 'Gift =\nveleno', 'Firma =\nazienda', 'also =\ndunque', 'Kamera =\nfotocamera'],
      es: ['carta =\nBrief', 'vaso =\nGlas', 'éxito =\nErfolg', 'gimnasio =\nTurnhalle', 'regalo =\nGeschenk']
    }
  };


  // ------------------------------------------------------------------ ground lookup
  // Same data as sim.groundY but aware of a reference height, so enemies ignore tunnel ceilings.
  function makeGround(level, sim) {
    var chunks = (level && level.chunks) || [], solids = (level && level.solids) || [];
    var items = [], i, k, p, x0, x1;
    for (i = 0; i < chunks.length; i++) {
      p = chunks[i] && chunks[i].pts;
      if (!p || p.length < 2) continue;
      items.push({ c: 1, x0: p[0][0], x1: p[p.length - 1][0], p: p });
    }
    for (i = 0; i < solids.length; i++) {
      p = solids[i] && solids[i].poly;
      if (!p || p.length < 3) continue;
      x0 = Infinity; x1 = -Infinity;
      for (k = 0; k < p.length; k++) { if (p[k][0] < x0) x0 = p[k][0]; if (p[k][0] > x1) x1 = p[k][0]; }
      items.push({ c: 0, x0: x0, x1: x1, p: p });
    }
    if (!items.length) {
      return function (x) {
        var y = (sim && typeof sim.groundY === 'function') ? sim.groundY(x) : 0;
        return (typeof y === 'number' && isFinite(y)) ? y : null;
      };
    }
    var gx0 = Infinity, gx1 = -Infinity, BW = 8;
    for (i = 0; i < items.length; i++) { if (items[i].x0 < gx0) gx0 = items[i].x0; if (items[i].x1 > gx1) gx1 = items[i].x1; }
    var nb = max(1, ceil((gx1 - gx0) / BW) + 1), buckets = [];
    for (i = 0; i < nb; i++) buckets.push([]);
    for (i = 0; i < items.length; i++) {
      var b0 = clamp(floor((items[i].x0 - gx0) / BW), 0, nb - 1), b1 = clamp(floor((items[i].x1 - gx0) / BW), 0, nb - 1);
      for (k = b0; k <= b1; k++) buckets[k].push(items[i]);
    }
    return function (x, yRef) {
      if (!(x >= gx0 && x <= gx1)) return null;
      var bk = buckets[clamp(floor((x - gx0) / BW), 0, nb - 1)];
      var hasRef = (typeof yRef === 'number' && isFinite(yRef));
      var lim = hasRef ? yRef + 4 : Infinity, low = null, high = null, y, n, it, P;
      for (n = 0; n < bk.length; n++) {
        it = bk[n];
        if (x < it.x0 || x > it.x1) continue;
        P = it.p;
        if (it.c) {
          var lo = 0, hi = P.length - 1, mid;
          while (hi - lo > 1) { mid = (lo + hi) >> 1; if (P[mid][0] <= x) lo = mid; else hi = mid; }
          var a = P[lo], b = P[hi];
          y = a[1] + (b[1] - a[1]) * clamp((x - a[0]) / ((b[0] - a[0]) || 1e-9), 0, 1);
        } else {
          var top = -Infinity, bot = Infinity, e, e1, xa, xb, ya, yb, yy;
          for (e = 0; e < P.length; e++) {
            e1 = (e + 1) % P.length; xa = P[e][0]; xb = P[e1][0]; ya = P[e][1]; yb = P[e1][1];
            if ((x < xa && x < xb) || (x > xa && x > xb)) continue;
            if (abs(xb - xa) < 1e-9) { if (max(ya, yb) > top) top = max(ya, yb); if (min(ya, yb) < bot) bot = min(ya, yb); }
            else { yy = ya + (yb - ya) * (x - xa) / (xb - xa); if (yy > top) top = yy; if (yy < bot) bot = yy; }
          }
          if (top === -Infinity) continue;
          if (hasRef && bot > yRef + 1.0 && top > yRef + 1.6) continue;     // a ceiling / overhead slab
          y = top;
        }
        if (y <= lim) { if (low === null || y > low) low = y; }
        else if (high === null || y < high) high = y;
      }
      return low !== null ? low : high;
    };
  }

  // ==================================================================== manager
  function create(level, sim, stats, opts) {
    level = level || {}; stats = stats || {}; opts = opts || {};
    var def = level.def || {};
    var ground = makeGround(level, sim);
    var D = clamp(num(def.difficulty, def.n ? 1 + (def.n - 1) * 9 / 29 : 3), 1, 10);
    var hpMul = 0.85 + 0.07 * D, dmgMul = 0.8 + 0.05 * D, cdMul = 1.16 - 0.04 * D, telMul = 1.12 - 0.025 * D;
    // v13 difficulty mode (opts.difficulty: profile or id, else the current RB.difficulty). Normale = all 1.
    var DP = null;
    try {
      if (opts.difficulty && typeof opts.difficulty === 'object') DP = opts.difficulty;
      else if (RB.difficulty && typeof opts.difficulty === 'string' && RB.difficulty.profile) DP = RB.difficulty.profile(opts.difficulty);
      // Phase A: the ride profile also scales the enemies up to the bike's strength (forRide); fallback: the plain mode
      else if (RB.difficulty && typeof RB.difficulty.forRide === 'function') DP = RB.difficulty.forRide(stats, def);
      else if (RB.difficulty && RB.difficulty.profile) DP = RB.difficulty.profile();
    } catch (eD) { DP = null; }
    if (!DP) { try { if (RB.difficulty && RB.difficulty.profile) DP = RB.difficulty.profile(); } catch (eD2) { DP = null; } }
    function dpv(k) { return clamp(num(DP && DP[k], 1), 0.2, /Hp$/.test(k) ? 60 : 20); }   // Phase A: room for the bike-strength scaling (world 3 / Leggenda: hp up to ×60)
    var dCount = dpv('enemyCount'), dAggr = dpv('aggression'), dBossHp = dpv('bossHp');
    var dBossDmgK = dpv('bossDmg') / dpv('enemyDmg');
    var dTung = !!(DP && DP.tungtung);
    if (dTung && RB.paint && RB.paint.preload) { try { RB.paint.preload(['special/tung*']); } catch (err) { } }
    hpMul *= dpv('enemyHp'); dmgMul *= dpv('enemyDmg');
    if (dAggr !== 1) { cdMul /= dAggr; telMul /= Math.sqrt(dAggr); }
    // Phase A: shorter (Ultra) / longer (Facile) warnings, more raiders alive at once, an extra boss phase, epic Tung Tung
    telMul *= clamp(num(DP && DP.telegraph, 1), 0.4, 1.6);
    var maxActive = clamp(Math.round(num(DP && DP.maxActive, MAX_ACTIVE)), 1, 20);
    var dExtraPhase = !!(DP && DP.bossExtraPhase), dEpic = !!(DP && DP.sahurEpic);
    var EPIC_SCALE = 1.35, EPIC_SPEED = 1.25, SAHUR_WARN = 2.5;
    var mass = clamp(num(stats.mass, 110), 50, 400);
    var rnd = mulberry(((def.seed | 0) ^ 0x5EED1E) + 77);
    var finishX = num(level.finishX, num(level.bounds && level.bounds.maxX, 1e9));
    var lvSeed = (def.seed | 0) ^ hash2(def.n | 0, 0x51A7);
    var levelGang = hash2(lvSeed, 0x6A6) % GANGS.length;     // the crew that rules this stretch of road

    var list = [], projectiles = [], zones = [], fires = [], fx = [], debris = [], bolts = [];
    var spawns = [], pending = [], idSeq = 1, T = 0, sahurDef = null, mgrDrawTung = null;
    // world 4 update: rolling obstacles, delayed parts of an attack, hostile time factor, the Watchmaker's pulse, dodge moments, laser, camera time
    var rollers = [], queue = [], hk = 1, pace = 1, paceT = 0, sigCd = 0, beamFx = null, realDt = 0, cineSeen = 0;
    var skyFx = [], mside = false;                         // v14: sky effects (falling / freed biplanes), missile rack side
    var bossDef = null, boss = null, bossState = 0;      // 0 waiting, 1 fighting, 2 defeated
    var wcd = 0, flameT = 0, emptyCd = 0, invuln = 0, burnCd = 0, tangle = 0, tauntCd = 0, deadTaunt = false, introWait = null;
    var tether = null, gust = null, pendingQuiz = -1, ropeFx = null;
    var barCd = 0, barGy = 0;                            // the raiders' barricade that closes the arena at x1
    var gate = 0;                                        // the gang attacks one after the other, never all at once
    var GATE = (1.25 - 0.05 * D) / dAggr;
    var P = { x: 0, y: 0, vx: 0, vy: 0, gy: 0, h: 0, air: false, dead: false, angle: 0 };

    var mgr = {
      list: list, boss: null, projectiles: projectiles, zones: zones, fires: fires, kills: 0,
      tether: null, gust: null, dodgeCue: null, rollers: rollers, timeK: 1, cineT: 0, difficulty: D, mode: DP ? DP.id || 'normale' : 'normale',
      profile: DP, maxActive: maxActive, epic: dEpic, extraPhase: dExtraPhase,
      update: update, draw: draw, reset: reset, damageBoss: damageBoss, quizWrong: function () { teacherQuiz(false); }, destroy: destroy, destroyed: false,
      spawn: function (type, x) { return spawnEnemy(TYPES[type] ? type : 'predone', num(x, P.x + 30), 0); },
      // for the abilities of the skill tree (skills.js): one enemy / a share of the boss's life (never past a phase) / carried off / effects; still = seconds of frozen enemies
      still: 0, blast: blast, boom: boom, bolt: addBolt, hit: function (e, dmg, src) { return damageEnemy(e, dmg, src || 'skill', false); },
      bossHit: function (share) {
        var b = boss, dmg; if (!b || b.dead || b.under || b.st === 'intro' || b.st === 'stagger' || b.st === 'morph') return 0;
        dmg = min(b.hpMax * clamp(num(share, 0), 0, 0.15), b.hp - phaseFloor(b)); if (!(dmg > 0)) return 0;
        b.hp -= dmg; b.flash = 0.2; emit('enemyHit', { enemy: b, dmg: dmg, source: 'skill' }); checkPhase(b); if (b.hp <= 0) killEnemy(b, 'skill'); return dmg;
      },
      take: function (e) { if (!e || e.dead || e.boss) return; cancelPending(e); if (tether && tether.owner === e) dropTether(false); e.dead = true; e.gone = true; mgr.kills++; emit('enemyKilled', { enemy: e, scrap: e.def.scrap, airborne: false, x: e.x, y: e.y }); },
      // draw one Tung Tung figure into any ctx already scaled to metres, y up (café cameo)
      drawTung: function (ctx, pose, t) { if (ctx && mgrDrawTung) { try { mgrDrawTung(ctx, pose, t || 0); } finally { g = null; } } }
    };

    function st() { return sim && sim.state ? sim.state : null; }
    function say(line, force) {
      if (!line || (!force && tauntCd > 0) || ((level.leap || level.flight) && P.x > (level.leap || level.flight).glassX) || (level.storm && P.x > level.storm.x0 && P.x < level.storm.xb)) return;
      tauntCd = force ? 3 : 6;
      emit('taunt', { it: line.it, de: line.de, es: line.es, nospeak: !!line.nospeak });
    }
    function pick(arr) { return arr[floor(rnd() * arr.length) % arr.length]; }

    // the painted pictures are fetched while the bike is still on its way
    function artFor(type, small) {
      var B = RB.bossArt, l;
      try { if (B && RB.paint && RB.paint.preload && (l = small ? B.foeIds && B.foeIds(type) : B.artIds && B.artIds(type)) && l.length) RB.paint.preload(l); } catch (err) { /* the old drawing stays */ }
    }

    function setupSpawns() {
      spawns.length = 0; pending.length = 0;
      var en = def.enemies, seen = {}, i;
      if (en && en.length) {
        for (i = 0; i < en.length; i++) {
          var s = en[i];
          if (!s || typeof s.x !== 'number' || !isFinite(s.x)) continue;
          var cnt = clamp(floor(num(s.count, 1)), 1, 6);
          if (dCount !== 1) cnt = clamp(Math.round(cnt * dCount), 1, 12);           // difficulty: fewer / more raiders
          spawns.push({ type: TYPES[s.type] ? s.type : 'predone', x: s.x, count: cnt, gap: num(s.gap, 0), done: false });
        }
        spawns.sort(function (a, b) { return a.x - b.x; });
      }
      // Tung Tung Tung Sahur (Ultra only; def.sahur overrides the table; def.sahur === false switches him off)
      sahurDef = null;
      var sh = def.sahur !== undefined ? def.sahur : SAHUR[def.id];
      if (dTung && sh && typeof sh.x === 'number' && isFinite(sh.x) && (!sh.sahurTime || sahurTime())) sahurDef = { x: sh.x, done: false };
      // ULTRA BOSS TUNG TUNG SAHUR: he is on the road in every level (early on, whatever the hour)
      if (!sahurDef && dTung && def.sahur !== false) {
        var sx0 = num(level.startX, 0), sLen = finishX - sx0;
        sahurDef = { x: sx0 + clamp(sLen * 0.22, 40, 160), done: false, ultra: true };
      }
      mgr.sahur = sahurDef ? { x: sahurDef.x, state: 'waiting' } : null;
      bossDef = null;
      var bd = def.boss;
      if (bd && bd.type && BOSSES[bd.type]) {
        var bx1 = num(bd.x1, finishX - 20), bx0 = num(bd.x0, bx1 - 260);
        if (bx1 < bx0 + 30) bx1 = bx0 + 30;
        bossDef = { type: bd.type, x0: bx0, x1: bx1 };
        artFor(bd.type);
      }
      for (i = 0; en && i < en.length; i++) if (en[i] && en[i].type && !seen[en[i].type]) { seen[en[i].type] = 1; artFor(en[i].type, true); }
      try { if (RB.paint && RB.paint.preload) RB.paint.preload(pictures(def)); } catch (err) { /* the old drawing stays */ }
      // Phase A (Ultra, profile.sahurEpic): Tung Tung comes back later in the level (~55 % and ~85 %), before the arena
      if (sahurDef) {
        sahurDef.warnT = -1; sahurDef.wave = 0; sahurDef.waves = [];
        if (dEpic) {
          var wx0 = num(level.startX, 0), wLen = finishX - wx0, wLim = bossDef ? bossDef.x0 - 25 : finishX - 30, wPrev = sahurDef.x;
          [0.55, 0.85].forEach(function (f) {
            var wx = wx0 + wLen * f;
            if (wx > wPrev + 40 && wx < wLim) { sahurDef.waves.push(wx); wPrev = wx; }
          });
        }
      }
    }

    function reset() {
      list.length = 0; projectiles.length = 0; zones.length = 0; fires.length = 0; fx.length = 0; debris.length = 0; bolts.length = 0; skyFx.length = 0; rollers.length = 0; queue.length = 0;
      hk = 1; pace = 1; paceT = 0; sigCd = 0; beamFx = null; cineSeen = num(mgr.cineT, 0); mgr.dodgeCue = null; mgr.timeK = 1; mgr.still = 0;
      idSeq = 1; T = 0; boss = null; bossState = 0; mgr.boss = null; mgr.kills = 0;
      wcd = 0; flameT = 0; emptyCd = 0; invuln = 0; burnCd = 0; tangle = 0; tauntCd = 0; deadTaunt = false; introWait = null;
      tether = null; mgr.tether = null; gust = null; mgr.gust = null; pendingQuiz = -1; ropeFx = null; gate = 0; barCd = 0;
      rnd = mulberry(((def.seed | 0) ^ 0x5EED1E) + 77);
      setupSpawns();
      if (sim) { try { sim.finishLocked = false; } catch (e) { /* frozen sim */ } }
    }

    // end of the ride (finish, crash, retry, quit): forget everything, never touch the sim again
    function destroy() {
      if (mgr.destroyed) return;
      reset();
      mgr.destroyed = true;
      spawns.length = 0; pending.length = 0; bossDef = null;
    }

    // ---------------------------------------------------------------- player access
    function readPlayer() {
      var s = st();
      if (!s) { P.dead = true; return; }
      P.x = num(s.x, P.x); P.y = num(s.y, P.y); P.vx = num(s.vx, 0); P.vy = num(s.vy, 0);
      P.angle = num(s.angle, 0);
      P.air = !!s.airborne;
      P.dead = !!(s.crashed || s.finished);
      var gy = ground(P.x, P.y + 1);
      P.gy = gy === null ? P.y - 0.6 : gy;
      P.h = gy === null ? (P.air ? 99 : 0) : max(0, P.y - 0.6 - gy);
      if (!P.air && P.h < 1.2) P.h = 0;
    }
    function pred(t) { return P.x + clamp(P.vx, -3, 36) * t / hk; }      // t in hostile time
    // pure shove of the whole bike (dv in m/s). No contact point is passed on purpose: an off-centre
    // impulse would spin the bike onto its head, and being flipped by a hit you could not steer is no fun.
    // The bike pushes against something solid (stunned boss, barricade): with the throttle open it would climb and tip over
    // backwards. A pure turning moment (two equal, opposite pushes) brings the front wheel back to the road.
    var blockT = 0, tipA = 0;
    function steady(dt) {
      var s = st(), a = s ? num(s.angle, 0) : 0, w = (a - tipA) / max(dt, 1e-3);
      tipA = a;
      if (!(blockT > 0)) return;
      blockT -= dt;
      if (!s || P.dead || a !== a || abs(w) > 30) return;
      var g0 = ground(P.x - 0.6, P.y + 1), g1 = ground(P.x + 0.6, P.y + 1), sl = g0 === null || g1 === null ? 0 : Math.atan2(g1 - g0, 1.2);
      var over = a - sl - 0.12;
      if (over <= 0 || over > 2) return;
      var m = clamp((over * 60 + w * 9) * dt, 0, 1.2) * mass * STEADY;
      if (m > 0 && typeof sim.applyImpulse === 'function') { sim.applyImpulse(0, -m, P.x + 0.8, P.y); sim.applyImpulse(0, m, P.x - 0.8, P.y); }
    }
    function push(dvx, dvy) {
      if (!(dvx === dvx && dvy === dvy) || (dvx === 0 && dvy === 0)) return;
      if (sim && typeof sim.applyImpulse === 'function') sim.applyImpulse(dvx * mass, dvy * mass);
    }
    // hurt the bike: returns true if the hit landed (false during mercy frames / when dead)
    function furyOn() { var s = st(); return !!(s && s.fury); }
    function hurt(dmg, dvx, dvy, source, x, y, force) {
      if (P.dead) return false;
      if (furyOn()) return false;                       // FURIA TOTALE: untouchable
      if (invuln > 0 && !force) return false;
      // v4 "Schivata!": the dodge's i-frames let every attack pass through (the first one is a perfect dodge)
      if (!force && sim && typeof sim.dodgeHit === 'function' && sim.dodgeHit(source, num(x, P.x), num(y, P.y + 0.15))) return false;
      if (sim && sim.lid && sim.lid(num(x, P.x), num(y, P.y + 0.6))) { invuln = BOSS_IFRAME; return false; }      // skill "Il coperchio di Nonna"
      // a boss fight is long and has no checkpoint: its blows hurt a bit less and buy a longer mercy window,
      // so one volley (scrap rain, bombs, rockfall) costs at most one hit
      var fromBoss = !!BOSSES[source];
      dmg = max(0, dmg * dmgMul * (fromBoss ? BOSS_DMG * dBossDmgK : 1));
      // Phase A: whatever the mode and the bike-strength scaling, no single blow takes more than 30 % of the bike
      var hs0 = st(), hcap = hs0 ? num(hs0.hpMax, 0) * 0.3 : 0;
      if (hcap > 0 && dmg > hcap) dmg = hcap;
      invuln = fromBoss ? BOSS_IFRAME : IFRAME;
      var hx = num(x, P.x), hy = num(y, P.y + 0.15);
      if (sim && typeof sim.hit === 'function') sim.hit(hx, hy, 0, 0, dmg, source);
      push(dvx || 0, dvy || 0);
      emit('playerHit', { dmg: dmg, source: source, x: hx, y: hy });
      if (rnd() < 0.3) say(pick(TAUNTS.hit));
      return true;
    }

    // fuel/charge ripped off a wreck: long fights must never end with an empty tank (no checkpoints!)
    function loot(frac, x, y) {
      if (P.dead || !sim || typeof sim.addEnergy !== 'function') return;
      sim.addEnergy(frac);
      emit('loot', { energy: frac, x: x, y: y });
    }

    // ---------------------------------------------------------------- effects
    function boom(x, y, r, kind) {
      if (fx.length > 28) fx.shift();
      fx.push({ x: x, y: y, r: r, t: 0, dur: kind === 'spark' ? 0.22 : (kind === 'dust' ? 0.5 : 0.48), kind: kind || 'fire' });
    }
    function scatter(x, y, n, col, speed) {
      for (var i = 0; i < n; i++) {
        if (debris.length > 44) debris.shift();
        var a = rnd() * PI, sp = (speed || 7) * (0.4 + rnd() * 0.8);
        debris.push({ x: x, y: y, vx: cos(a) * sp + P.vx * 0.3, vy: sin(a) * sp + 2, s: 0.1 + rnd() * 0.22, rot: rnd() * TAU, w: (rnd() - 0.5) * 16, t: 0, dur: 0.9 + rnd() * 0.6, col: col });
      }
    }
    function addBolt(x0, y0, x1, y1, col, dur) {
      var n = 6, pts = [x0, y0], dx = x1 - x0, dy = y1 - y0, l = sqrt(dx * dx + dy * dy) || 1, k;
      for (k = 1; k < n; k++) {
        var j = (rnd() - 0.5) * min(1.2, l * 0.16);
        pts.push(x0 + dx * k / n - dy / l * j, y0 + dy * k / n + dx / l * j);
      }
      pts.push(x1, y1);
      if (bolts.length > 14) bolts.shift();
      bolts.push({ p: pts, t: 0, dur: dur || 0.16, col: col || '#9ff3ff' });
    }

    // ---------------------------------------------------------------- spawning
    function nearestGroundX(x, yRef, dir) {
      if (ground(x, yRef) !== null) return x;
      for (var d = 1; d <= 40; d += 1) {
        if (ground(x + dir * d, yRef) !== null) return x + dir * d + dir * 0.6;
        if (ground(x - dir * d, yRef) !== null) return x - dir * d - dir * 0.6;
      }
      return x;
    }
    function makeEnemy(type, tdef, x, y, isBoss) {
      var hp = isBoss ? Math.round(tdef.hp * dBossHp) : Math.round(tdef.hp * hpMul);
      return {
        id: (isBoss ? 'b' : 'e') + (idSeq++), type: type, def: tdef, boss: !!isBoss, name: tdef.name,
        x: x, y: y, angle: 0, vx: 0, vy: 0, hp: hp, hpMax: hp, dead: false,
        dir: 1, st: 'approach', tm: 0, cd: 1 + rnd() * 1.5, life: 0, age: 0, stun: 0, burn: 0, burnDps: 0, flash: 0,
        wheel: 0, jump: null, fall: 0, blocked: false, contactCd: 0, near: 0, nearCd: 0,
        lz: null, ldir: 1, lreach: 1, lT: 0.6, aimX: 0, aimY: 0, slot: 0, gy: y, ghost: false,
        hw: tdef.hw, y0: tdef.y0, y1: tdef.y1,
        seed: 0, look: null, shieldOff: false
      };
    }
    function spawnEnemy(type, x, idx) {
      var td = TYPES[type], ex = x, ey, e;
      if (td.from === 'behind') ex = P.x - (type === 'tungtung' ? 12 : 17) - idx * (td.gap || 4);
      ex = nearestGroundX(ex, P.y + 4, td.from === 'behind' ? -1 : 1);
      var gy = ground(ex, P.y + 6);
      if (gy === null) gy = P.gy;
      ey = gy;
      if (td.fly) ey = gy + 6 + rnd() * 1.5;
      if (td.tower) ey = gy + td.tower;
      e = makeEnemy(type, td, ex, ey, false);
      e.gy = gy; e.slot = idx;
      e.seed = hash2(lvSeed + idSeq * 7919, floor(ex * 4) ^ (type.charCodeAt(0) << 8) ^ type.length);
      e.look = makeLook(e.seed, levelGang);
      e.look2 = makeLook(e.seed ^ 0x5BD1E995, levelGang); e.look2.gang = e.look.gang; e.look2.gi = e.look.gi;   // a second crew member
      e.dir = (td.from === 'behind') ? 1 : -1;
      if (type === 'buggy' || type === 'motocarro') e.dir = 1;
      if (type === 'kamikaze' || type === 'cecchino' || type === 'catapulta') e.st = 'wait';
      if (type === 'cavaliere') e.st = 'wait';
      if (type === 'gabbiano') { e.st = 'hover'; e.cd = 1.2 + rnd(); }
      if (type === 'talpa') { e.st = 'wait'; e.digs = 0; }
      if (type === 'pipistrello') { e.st = 'hover'; e.cd = 1.0 + idx * 0.5 + rnd() * 0.3; ey = gy + 5 + rnd(); e.y = ey; }
      if (type === 'ragno') { e.st = 'wait'; e.y = gy + RAGNO_H; e.drops = 0; }
      if (type === 'spora') { e.st = 'drift'; e.alt = 1.7 + rnd() * 0.6; e.y = gy + e.alt; }
      if (type === 'tungtung') {
        e.st = 'chase'; e.cd = 1.2; e.beat = 0.2; e.bi = 0; e.hitT = 0; e.bonks = 0; e.swingT = 0; e.look2 = null;
        if (dEpic) { e.epic = true; e.hw *= EPIC_SCALE; e.y1 *= EPIC_SCALE; e.batCd = 2.2; }   // Ultra: the nemesis, bigger and faster
      }
      // v14 world 3
      if (type === 'zeppelin') { e.st = 'cruise'; e.cd = 1.6 + idx * 1.3 + rnd() * 0.5; e.alt = 7.4 + (idx % 2) * 1.2; e.y = gy + e.alt + 1; e.bombs = 0; e.bay = 0; e.dir = 1; }
      if (type === 'aquilone') { e.st = 'hover'; e.cd = 1.4 + idx * 0.7 + rnd() * 0.4; e.y = gy + 7 + rnd(); e.swoops = 0; }
      if (type === 'nembo') { e.st = 'drift'; e.cd = 1.5 + idx * 1.1 + rnd() * 0.5; e.alt = 8.2 + (idx % 2) * 0.8; e.y = gy + e.alt + 1; e.strikes = 0; e.charge = 0; e.dir = 1; }
      if (type === 'arpionista') { e.st = 'approach'; e.cd = 2 + idx * 1.5; e.y = gy + 4; }
      if (type === 'torretta') { e.st = 'wait'; e.cd = 0.8 + idx * 0.6; e.aimA = 0.6; e.tgtA = 0.6; e.recoil = 0; }
      if (type === 'paracadutista') { e.st = 'chute'; e.air = true; e.y = gy + 13 + idx * 1.5; e.cd = 0.6 + idx * 0.6; e.sway = rnd() * 6; e.dir = -1; }
      // world 4
      if (type === 'automa') { e.spring = 1; e.cd = 1.4 + idx * 1.2; }
      if (type === 'bombarda') { e.st = 'wait'; e.cd = 0.8 + idx * 0.6; e.recoil = 0; }
      if (type === 'drone') { e.st = 'hover'; e.cd = 1.4 + idx * 1.0 + rnd() * 0.4; e.y = gy + 7; e.shots = 0; e.beam = 0; }
      if (type === 'robocameriere') { e.dir = 1; e.cd = 1.3 + idx * 1.1; }
      if (type === 'cucu') { e.st = 'hover'; e.cd = 1.5 + idx * 1.1 + rnd() * 0.4; e.y = gy + 7.5; e.hours = 0; e.dives = 0; }
      if (type === 'paradosso') { e.ahead = false; e.cd = 1.6 + idx * 1.1; }
      if (td.fixed) {                                    // parked on the verge: lean with the slope once
        var ya = ground(ex - 0.9, gy + 1), yb = ground(ex + 0.9, gy + 1);
        if (ya !== null && yb !== null) e.angle = clamp(atan2(yb - ya, 1.8), -0.35, 0.35);
      }
      if (td.from === 'behind') e.vx = type === 'tungtung' ? max(P.vx * 0.8, 3) : max(P.vx, 6) + 5;
      list.push(e);
      emit('enemySpawn', { enemy: e });
      return e;
    }
    function tailType(t) { return t === 'drone' || t === 'cucu'; }
    function tailCount() { for (var i = 0, n = 0; i < list.length; i++) if (!list[i].dead && tailType(list[i].type) && list[i].st !== 'retreat') n++; return n; }
    // seconds one of them has followed the bike; after TAIL_T it flies off as soon as its attack is over
    function tailDone(e, dt) { if (abs(e.x - P.x) < 14) e.tailT = num(e.tailT, 0) + dt; return e.tailT > 8; }
    function activeCount() {
      var n = 0;
      for (var i = 0; i < list.length; i++) if (!list[i].dead && !list[i].boss) n++;
      return n;
    }
    function updateSpawns() {
      var i, s, k;
      for (i = 0; i < spawns.length; i++) {
        s = spawns[i];
        if (s.done) continue;
        if (P.x < s.x - 30) break;
        s.done = true;
        if (P.x > s.x + 60) continue;                 // started far beyond it (should not happen)
        for (k = 0; k < s.count; k++) pending.push({ type: s.type, x: s.x + k * (s.gap || TYPES[s.type].gap || 4), idx: k, group: i });
        if (rnd() < 0.55) {
          // the crew's own battle cry now and then (picked by hash: the gameplay RNG sequence stays the same)
          var own = s.type === 'cavaliere' ? TAUNTS.knight : (TAUNTS[s.type] || TAUNTS.spawn), hh = hash2(lvSeed, i * 31 + 5);
          var line = pick(own);
          if (!TAUNTS[s.type] && s.type !== 'cavaliere' && (hh & 3) === 0) line = TAUNTS.gang[levelGang];
          say(line);
        }
      }
      while (pending.length && activeCount() < maxActive) {
        for (k = 0; k < pending.length; k++) if (!tailType(pending[k].type) || tailCount() < 3) break;
        if (k === pending.length) break;                 // only drones / cuckoos are waiting and three already follow
        var q = pending.splice(k, 1)[0];
        if (tailType(q.type) && P.x > q.x + 45) continue;       // the bike is long past them
        if (bossState === 2) continue;
        spawnEnemy(q.type, q.x, q.idx);
      }
      if (sahurDef && bossState !== 1) {
        if (!sahurDef.done && P.x >= sahurDef.x) {
          if (dEpic && sahurDef.warnT < 0) {             // Ultra: the war drums roll ~2.5 s before he jumps out
            sahurDef.warnT = SAHUR_WARN;
            emit('sahurWarn', { x: P.x - 12, ultra: true, wave: sahurDef.wave, t: SAHUR_WARN });
            if (mgr.sahur) mgr.sahur.state = 'warning';
          } else if (!dEpic || sahurDef.warnT === 0) {
            sahurDef.done = true;
            var tt = spawnEnemy('tungtung', sahurDef.x, 0);
            mgr.sahur = { x: sahurDef.x, state: 'running', id: tt.id, wave: sahurDef.wave };
            var sev = { enemy: tt, x: tt.x, y: tt.y };
            if (dEpic) { sev.ultra = true; sev.wave = sahurDef.wave; }
            emit('sahurSpawn', sev);
            say(TAUNTS.tungtung[0], true);
          }
        } else if (sahurDef.done && sahurDef.wave < sahurDef.waves.length && P.x >= sahurDef.waves[sahurDef.wave]) {
          // he returns only if he was beaten or outrun (while he still chases you the wave is skipped)
          var alive = false;
          for (var ti = 0; ti < list.length; ti++) if (list[ti].type === 'tungtung' && !list[ti].dead && list[ti].st !== 'retreat') alive = true;
          sahurDef.wave++;
          if (!alive) { sahurDef.done = false; sahurDef.x = P.x; sahurDef.warnT = -1; }
        }
      }
      if (bossDef && bossState === 0 && P.x >= bossDef.x0) startBoss();
    }
    function startBoss() {
      var bd = BOSSES[bossDef.type];
      var bx = min(P.x + 24, bossDef.x1 - bd.hw - 1.2);
      bx = nearestGroundX(bx, P.y + 6, -1);
      var bgy = ground(bossDef.x1 + 1.2, P.y + 8);
      barGy = bgy === null ? P.gy : bgy;
      var gy = ground(bx, P.y + 8); if (gy === null) gy = P.gy;
      var b = makeEnemy(bossDef.type, bd, bx, bd.fly ? gy + bd.alt + 4 : gy, true);
      b.gy = gy; b.phase = 1; b.phases = bd.phases; b.title = bd.title; b.taunt = bd.taunt.start; b.reward = bd.reward; b.big = bd.big;
      b.st = 'intro'; b.tm = 2.0; b.seq = 0; b.atkCount = 0; b.atk = null; b.side = 1; b.grounded = false;
      b.ball = { x: bx, y: gy + 5, stuck: 0 }; b.ballZ = null; b.hasStone = true; b.escorted = false; b.stunSaid = 0;
      b.sinceSig = 1; b.sigWait = 0; b.sig = null; b.counterT = 0; b.nextId = null; b.lastAtk = null; sigCd = 4;
      b.offset = bd.offset; b.spring = 1; b.handA = 0; b.handB = 0; b.pace = 1; b.strikes = 0; b.poseT = 0;
      if (RB.paint && RB.paint.art) { RB.paint.art('world/shut_wall'); if (bd.type === 'boss_aaron' || b.type === 'boss_aaron') { RB.paint.art('world/learner_car'); RB.paint.art('world/learner_wheel'); } }
      b.morph = 0; b.form = bd.morph ? bd.morph.first : null; b.under = false; b.dug = 0; b.mausT = 3; b.sayT = 0; b.baitCd = 0; b.cheeseT = 0;
      b.board = ''; b.boardOk = null; b.boardT = 0; b.boardN = 0; b.sinceDuel = 0;
      b.vx = max(P.vx, 4);
      boss = b; mgr.boss = b; bossState = 1;
      list.push(b);
      try { sim.finishLocked = true; } catch (e) { /* ignore */ }
      // the intro scene starts inside 'bossStart' (story.js) and holds the ride; the boss card reads b.taunt in the same event
      var sid = bossDef.type + '_intro', S = RB.story, fresh = false;
      try { fresh = !!(GO[bossDef.type] && S && S.enabled && S.scenes && S.scenes[sid] && S.isSeen && !S.isSeen(sid)); } catch (e2) { fresh = false; }
      if (fresh) b.taunt = GO[bossDef.type];
      hearScenes(); lastScene = null;
      emit('enemySpawn', { enemy: b });
      emit('bossStart', { boss: b });
      if (GO[bossDef.type] && scenePlaying() === sid) introWait = sid;
      else { b.taunt = bd.taunt.start; say(bd.taunt.start, true); }
    }

    // ---------------------------------------------------------------- ground movement
    function planJump(e, nx, dir) {
      var d, gx, yy, lx = null, ly = 0;
      for (d = 0.75; d <= 46; d += 0.75) {
        gx = nx + dir * d; yy = ground(gx, e.y + 8);
        if (yy !== null) {
          lx = gx; ly = yy;
          var y2 = ground(gx + dir * 0.9, yy + 2);
          if (y2 !== null) { lx = gx + dir * 0.9; ly = y2; }
          break;
        }
      }
      if (lx === null) return false;
      var w = abs(lx - e.x), sp = max(abs(e.vx), 8);
      var Tj = clamp(w / sp, 0.45, 2.4);
      if (ly > e.y) Tj = max(Tj, sqrt(2 * (ly - e.y) / EG) + 0.25);
      e.jump = { x0: e.x, y0: e.y, x1: lx, y1: ly, T: Tj, t: 0, vx: (lx - e.x) / Tj, vy: (ly - e.y) / Tj + 0.5 * EG * Tj };
      return true;
    }
    function moveGround(e, dt) {
      var j = e.jump;
      if (j) {
        j.t += dt;
        if (j.t >= j.T) { e.x = j.x1; e.y = j.y1; e.jump = null; e.fall = 0; e.vy = 0; boom(e.x, e.y + 0.1, 0.8 + e.hw * 0.3, 'dust'); }
        else {
          e.x = j.x0 + j.vx * j.t; e.y = j.y0 + j.vy * j.t - 0.5 * EG * j.t * j.t;
          e.vy = j.vy - EG * j.t;
          e.angle += (clamp(atan2(e.vy, abs(j.vx) + 6) * 0.5, -0.5, 0.5) * sgn(j.vx) - e.angle) * min(1, 6 * dt);
          e.wheel -= j.vx * dt * 2.4;
        }
        return;
      }
      var nx = e.x + e.vx * dt;
      var gy = ground(nx, e.y);
      if (gy === null) {
        if (abs(e.vx) < 0.6) { e.vx = 0; return; }
        if (!planJump(e, nx, sgn(e.vx))) { e.vx = 0; e.blocked = true; }
        return;
      }
      e.blocked = false;
      e.x = nx;
      if (gy >= e.y) {
        var rise = gy - e.y, mr = 16 * dt;
        if (rise > mr) { e.y += mr; e.vx *= (1 - min(1, 5 * dt)); } else e.y = gy;
        e.fall = 0;
      } else {
        e.fall += EG * dt;
        e.y = max(gy, e.y - e.fall * dt);
        if (e.y === gy) e.fall = 0;
      }
      e.vy = 0;
      var ya = ground(e.x - 0.7, e.y + 0.5), yb = ground(e.x + 0.7, e.y + 0.5);
      if (ya !== null && yb !== null) e.angle += (clamp(atan2(yb - ya, 1.4), -0.9, 0.9) - e.angle) * min(1, 10 * dt);
      e.wheel -= e.vx * dt * 2.4;
    }
    // drive towards a world x with the bike's speed as feed-forward
    function follow(e, wantX, dt, maxV, acc) {
      var tv = P.dead ? 0 : clamp(P.vx + (wantX - e.x) * 1.7, -maxV, maxV);
      var dv = tv - e.vx, ma = acc * dt;
      e.vx += clamp(dv, -ma, ma);
    }
    // the last part of a lunge is kinematic: arrive at the announced spot exactly when the zone fires
    function lungeSteer(e, dt) {
      var z = e.lz;
      if (!z) return false;
      if (z.done || z.dead) { e.lz = null; return false; }
      if (z.t > e.lT) return false;
      var tx = z.x - e.ldir * e.lreach;
      e.vx = clamp((tx - e.x) / max(z.t, dt), -52, 52);
      return true;
    }

    // ---------------------------------------------------------------- danger zones
    function addZone(o) {
      var gy = ground(o.x, P.y + 4);
      var z = {
        x: o.x, w: o.w || 2.2, h: o.h || 2.0, t: o.T, T: o.T, dmg: o.dmg || 0, src: o.src || 'enemy', owner: o.owner || null,
        kind: o.kind || 'blast', ix: o.ix || 0, iy: o.iy || 0, lob: o.lob || null, launched: false, needOwner: !!o.needOwner,
        tangle: o.tangle || 0, fire: o.fire || 0, done: false, dead: false, gy: gy === null ? P.gy : gy, hole: gy === null, hit: false,
        lock: 0, feint: 0, early: 0, skin: null, bm: null, label: null, soft: false
      };
      if (z.kind === 'safe' || z.kind === 'gateok') z.hole = true;      // nothing comes down here
      zones.push(z);
      return z;
    }
    function launchLob(z) {
      var L = z.lob, o = z.owner, x0, y0;
      z.launched = true;
      if (L.abs) { x0 = L.x0; y0 = L.y0; }
      else if (L.sky) { x0 = z.x + (L.drift || 0); y0 = z.gy + 15; }
      else if (o && !o.dead) { x0 = o.x + (L.ox || 0) * (o.boss ? 1 : o.dir); y0 = o.y + (L.oy || 1); }
      else { z.dead = true; return; }
      var tt = max(0.05, z.t - z.early), g = L.g === undefined ? PG : L.g;
      projectiles.push({
        kind: L.kind, from: 'enemy', x: x0, y: y0, vx: (z.x - x0) / tt, vy: (z.gy + (L.ty || 0.3) - y0) / tt + 0.5 * g * tt,
        g: g, life: tt, r: L.r || 0.3, zone: z, rot: 0, dmg: 0
      });
    }
    function resolveZone(z) {
      z.done = true;
      if (z.kind === 'safe' || z.kind === 'gateok') return;
      var o = z.owner;
      if (z.needOwner) {
        if (!o || o.dead || o.stun > 0 || abs(o.x + o.ldir * o.lreach - z.x) > 3) return;
      }
      if (z.kind === 'lunge' && (!o || o.dead)) return;
      var gy = z.gy, inX = abs(P.x - z.x) < z.w / 2 + 0.45, hitNow = false;
      if (!P.dead && inX && P.h < z.h && !z.hole) {
        var away = sgn(P.x - z.x), sh = z.soft ? st() : null;      // a wrong article never finishes the bike off
        hitNow = hurt(sh ? min(z.dmg, max(0, num(sh.hp, 99) - 2) / max(0.1, dmgMul * BOSS_DMG * dBossDmgK)) : z.dmg, z.ix + (z.kind === 'blast' || z.kind === 'stone' || z.kind === 'slam' ? away * 1.6 : 0), z.iy, z.src, z.x, gy + 0.5);
        if (hitNow && z.tangle) tangle = z.tangle;
        if (hitNow && z.kind === 'hook' && o && !o.dead && !tether) attachTether(o, 1);
      } else if (!P.dead) {
        var margin = abs(P.x - z.x) - (z.w / 2 + 0.45);
        if (margin < 1.0) emit('nearMiss', { enemy: o || { id: 'zone', type: z.src }, x: z.x, y: gy });
      }
      z.hit = hitNow;
      switch (z.kind) {
        case 'blast': boom(z.x, gy + 0.6, z.w * 0.62, 'fire'); scatter(z.x, gy + 0.4, 4, '#3a2e26', 7); emit('explode', { x: z.x, y: gy + 0.5, harmless: !hitNow, enemy: true }); break;
        case 'fire': boom(z.x, gy + 0.4, z.w * 0.45, 'fire'); fires.push({ x: z.x, w: z.w + 0.4, gy: gy, t: z.fire || 2.4, dur: z.fire || 2.4 }); break;
        case 'slam': boom(z.x, gy + 0.3, z.w * 0.7, 'dust'); scatter(z.x, gy + 0.3, 6, '#b98a4a', 9); emit('explode', { x: z.x, y: gy + 0.5, harmless: true, enemy: true, slam: true }); break;
        case 'stone': boom(z.x, gy + 0.3, z.w * 0.6, 'dust'); scatter(z.x, gy + 0.3, 5, '#d9b25f', 8); break;
        case 'shock': boom(z.x, gy + 0.2, z.w * 0.5, 'dust'); break;
        case 'scrapfall': boom(z.x, gy + 0.3, z.w * 0.5, 'spark'); scatter(z.x, gy + 0.3, 3, '#7a5a3a', 6); break;
        case 'rock': boom(z.x, gy + 0.3, z.w * 0.55, 'dust'); scatter(z.x, gy + 0.3, 4, '#c9a15a', 7); break;
        case 'lightning': addBolt(z.x + 1.5, gy + 16, z.x, gy, '#e8fbff', 0.22); addBolt(z.x - 1, gy + 16, z.x, gy, '#9ff3ff', 0.22); boom(z.x, gy + 0.4, 1.3, 'spark'); break;
        case 'net': boom(z.x, gy + 0.3, 0.9, 'dust'); break;
        case 'hook': if (o && !o.dead) addBolt(o.x - o.hw, o.y + 2.4, z.x, gy + 0.5, '#c9b48a', 0.3); boom(z.x, gy + 0.3, 0.9, 'dust'); scatter(z.x, gy + 0.3, 3, '#8a7a5a', 6); break;
        case 'skybolt':
          var bs = boltSrc(o, z);
          addBolt(bs[0], bs[1], z.x, gy, '#e8fbff', 0.24); addBolt(bs[0] + 0.4, bs[1], z.x + 0.2, gy, '#ffd34d', 0.2); boom(z.x, gy + 0.4, 1.3, 'spark'); sfx('thunder'); break;
        case 'glare': boom(z.x, gy + 0.5, z.w * 0.45, 'fire'); scatter(z.x, gy + 0.4, 3, '#ffe9a8', 6); break;
        case 'strafe': for (var si = 0; si < 4; si++) boom(z.x - z.w / 2 + (si + 0.5) * z.w / 4, gy + 0.3, 0.45, 'dust'); boom(z.x, gy + 0.4, 0.6, 'spark'); break;
        case 'pulse': boom(z.x, gy + 0.5, 1.6, 'ring'); break;
        case 'glass': boom(z.x, gy + 0.3, 0.8, 'spark'); scatter(z.x, gy + 0.3, 4, '#7fc28a', 6); break;
        case 'drill': boom(z.x, gy + 0.4, 1.1, 'dust'); scatter(z.x, gy + 0.3, 6, '#6a5040', 8); break;
        case 'steam': boom(z.x, gy + 1.0, 1.5, 'steam'); boom(z.x + 0.6, gy + 2.0, 1.2, 'steam'); break;
        case 'wagon': boom(z.x, gy + 0.6, 1.4, 'dust'); scatter(z.x, gy + 0.6, 6, '#2a2420', 9); scatter(z.x, gy + 0.6, 3, '#8a4b2a', 7); break;
        case 'bone': boom(z.x, gy + 0.3, z.w * 0.55, 'dust'); scatter(z.x, gy + 0.3, 4, '#e9dcc0', 7); break;
        case 'echo': boom(z.x, gy + 0.5, 1.6, 'ring'); break;
        case 'spore':
          boom(z.x, gy + 1.2, 1.8, 'spore');
          fires.push({ x: z.x, w: z.w * 0.85, gy: gy, t: 0.28, dur: 0.28, spore: true, src: o && o.boss ? o.type : 'spora', dmg: 3 });
          break;
        // world 4 update
        case 'stew': boom(z.x, gy + 0.3, z.w * 0.45, 'stew'); scatter(z.x, gy + 0.3, 5, '#c8742a', 6); scatter(z.x, gy + 0.3, 3, '#e8e0d0', 6); break;
        case 'twister': boom(z.x, gy + 0.5, 1.6, 'dust'); boom(z.x, gy + 2, 1.3, 'dust'); scatter(z.x, gy + 0.6, 5, '#d8b070', 9); break;
        case 'beam': boom(z.x, gy + 0.4, z.w * 0.5, 'fire'); if (o && !o.dead && z.bm) addBolt(o.x + (z.bm.bx || 0), o.y + (z.bm.by || 3), z.x, gy, z.bm.bc || '#ffb347', 0.22); break;
        case 'laser': boom(z.x, gy + 0.3, 0.8, 'spark'); boom(z.x - z.w * 0.3, gy + 0.2, 0.5, 'spark'); boom(z.x + z.w * 0.3, gy + 0.2, 0.5, 'spark'); break;
        case 'blade': boom(z.x, gy + 0.6, 1.1, 'spark'); scatter(z.x, gy + 0.3, 3, '#ffd34d', 7); break;
        case 'cone': boom(z.x, gy + 0.3, 0.7, 'dust'); scatter(z.x, gy + 0.3, 3, '#ff7a1a', 6); break;
        case 'pen': boom(z.x, gy + 0.3, 0.6, 'spark'); scatter(z.x, gy + 0.3, 3, '#e0232a', 6); break;
        case 'chalk': boom(z.x, gy + 0.5, z.w * 0.6, 'dust'); scatter(z.x, gy + 0.4, 4, '#f4f4ee', 6); break;
        case 'spot': boom(z.x, gy + 0.4, z.w * 0.5, 'ring'); break;
        case 'gate': case 'book': case 'parkbay':
          boom(z.x, gy + 0.3, z.w * 0.5, 'dust'); scatter(z.x, gy + 0.3, 4, '#f2f2f2', 7);
          emit('explode', { x: z.x, y: gy + 0.5, harmless: true, enemy: true, slam: true }); break;
        default: break;
      }
      if (hitNow && o && o.type === 'predone') { o.st = 'pass'; }
    }
    function updateZones(dt) {
      for (var i = zones.length - 1; i >= 0; i--) {
        var z = zones[i];
        if (z.dead) { zones.splice(i, 1); continue; }
        if (z.done) { z.t -= dt; if (z.t < -0.25) zones.splice(i, 1); continue; }
        z.t -= dt;
        if (z.lock && z.t > z.lock && !P.dead) {            // a mark that follows the bike until it locks
          z.x += clamp(pred(z.t) - z.x, -30 * dt, 30 * dt);
          var hgy = ground(z.x, P.y + 4); z.hole = hgy === null; if (hgy !== null) z.gy = hgy;
        }
        if (z.feint && z.t <= z.feint) { z.dead = true; boom(z.x, z.gy + 0.4, 0.8, 'dust'); continue; }   // only a feint
        if (z.lob && !z.launched && z.t <= z.lob.dur + z.early) launchLob(z);
        if (z.t <= 0 && !z.dead) resolveZone(z);
      }
    }
    function cancelZones(owner) {
      // only marks them: lists are compacted by their own update loops (this can run mid-iteration)
      for (var i = 0; i < zones.length; i++) if (zones[i].owner === owner && !zones[i].done) zones[i].dead = true;
    }
    function updateFires(dt) {
      if (burnCd > 0) burnCd -= dt;
      for (var i = fires.length - 1; i >= 0; i--) {
        var f = fires[i];
        f.t -= dt;
        if (f.t <= 0) { fires.splice(i, 1); continue; }
        if (!P.dead && burnCd <= 0 && f.dur - f.t > 0.3 && abs(P.x - f.x) < f.w / 2 + 0.3 && P.h < 1.2 && abs(P.gy - f.gy) < 2.5) {
          if (hurt(f.dmg || 3, 0, 0, f.src || 'fuoco', P.x, P.y - 0.3)) burnCd = 0.6;
        }
      }
    }

    // ---------------------------------------------------------------- damage to enemies
    function killEnemy(e, src) {
      if (e.dead) return;
      if (e.boss && dExtraPhase && !e.risen && !P.dead) { riseBoss(e); return; }   // Ultra: it gets up once more
      e.dead = true; e.hp = 0;
      var cy = e.y + (e.y0 + e.y1) * 0.5;
      if (e.boss) { defeatBoss(e); return; }
      if (tether && tether.owner === e) dropTether(false);
      cancelPending(e);
      if ((e.type === 'talpa' || e.type === 'ragno') && e.lz) { e.lz.dead = true; e.lz = null; }
      if (e.type === 'nembo' || e.type === 'drone' || e.type === 'cucu') cancelZones(e);           // a cloud shot down: its bolts never come   // no eruption / drop without its maker
      if (e.type === 'spora' && src !== 'self') {         // popped from afar: the cloud never comes
        if (e.lz) { e.lz.dead = true; e.lz = null; }
        boom(e.x, e.y, 0.9, 'spore');
      }
      if (src === 'self') return;                        // a kamikaze that blew itself up is no kill
      mgr.kills++;
      var sc = e.def.scrap + floor(D / 4);
      boom(e.x, cy, 1.3 + e.hw * 0.5, 'fire');
      scatter(e.x, cy, 6, '#5a3a28', 8);
      if (e.type === 'kamikaze') explodeKamikaze(e, true);
      loot(0.04, e.x, cy);
      if (e.type === 'tungtung') {                       // the log splits: +67 comes from core ('sahurDefeated')
        sc = 0;
        scatter(e.x, cy, 8, '#a8743e', 9); scatter(e.x, cy + 0.6, 4, '#e8c98f', 7);
        if (mgr.sahur) mgr.sahur.state = 'defeated';
        say(TAUNTS.tungdead, true);
      }
      emit('enemyKilled', { enemy: e, scrap: sc, airborne: P.air, x: e.x, y: cy });
      if (e.type === 'tungtung') emit('sahurDefeated', { enemy: e, x: e.x, y: cy, bonus: e.def.bonus, airborne: P.air });
    }
    function cancelPending(e) {
      // attacks that were only announced die with the attacker; things already in the air still land
      for (var i = 0; i < zones.length; i++) {
        var z = zones[i];
        if (z.owner === e && !z.done && (z.needOwner || (z.lob && !z.launched && !z.lob.sky && !z.lob.abs))) z.dead = true;
      }
    }
    // Bosses are armoured: between their stuns weapons only scratch them (BOSS_ARMOR), the cyan weak point
    // of a stunned boss takes BOSS_STUN_MUL, and while it staggers into a new phase (and during its intro) it
    // takes nothing at all. One phase can never be skipped: damage stops at the next phase threshold.
    function bossMul(e, front) {
      if (e.st === 'intro' || e.st === 'stagger' || e.st === 'morph' || e.under) return 0;
      var ck = e.counterT > 0 ? COUNTER_MUL : 1;           // a dodge moment answered: 2 s of open cover
      ck *= guard(e, e.st === 'stun' || e.counterT > 0);
      if (e.st === 'stun') return BOSS_STUN_MUL * ck;
      return ck * BOSS_ARMOR * (e.def.shield && front ? e.def.shield : 1);
    }
    function shieldUp(e) { return e.type === 'scudiero' && !e.shieldOff && e.st !== 'open' && e.stun <= 0; }
    // hp share where phase ph ends (def.cuts = own marks, otherwise even steps)
    function phaseCut(e, ph) { return ph >= e.phases ? 0 : (e.def.cuts ? num(e.def.cuts[ph - 1], 0) : 1 - ph / e.phases); }
    function phaseFloor(e) { return e.hpMax * phaseCut(e, e.phase); }
    // def.pace = seconds each phase is meant to last: a bike that is far ahead of that hits thicker cover for a moment,
    // so a strong weapon still shortens the fight but never skips a phase. Weak bikes never notice it.
    function guard(e, open) {
      var p = e.def.pace;
      if (!p || e.risen) return 1;
      var top = e.phase > 1 ? e.hpMax * phaseCut(e, e.phase - 1) : e.hpMax, fl = phaseFloor(e);
      var ahead = (top - e.hp) / max(1, top - fl) - num(e.phT, 0) / num(p[min(e.phase, p.length) - 1], 12);
      return ahead <= 0 ? 1 : max(open ? 0.3 : 0.12, 1 - ahead * (open ? 2.5 : 5));
    }
    function damageEnemy(e, dmg, src, front) {
      if (!e || e.dead || !(dmg > 0)) return 0;
      if (hidden(e)) return 0;                           // a mole under the road cannot be hit
      if (e.boss) {
        dmg *= bossMul(e, front);
        if (!(dmg > 0)) { e.flash = 0.05; return 0; }
        var fl = phaseFloor(e);
        if (e.hp - dmg < fl) dmg = max(0, e.hp - fl);
        if (!(dmg > 0)) return 0;
      } else if (e.type === 'cavaliere' && front && e.stun <= 0 && e.st !== 'dazed') dmg *= 0.35;
      else if (e.type === 'scudiero') {
        if ((src === 'harpoon' || src === 'skyharpoon') && !e.shieldOff) {           // the harpoon rips the shield wall away for good
          e.shieldOff = true; e.st = 'open'; e.tm = 2.2; e.lz = null; cancelPending(e);
          boom(e.x + 1.1 * e.dir, e.y + 1.2, 0.9, 'spark'); scatter(e.x + 1.1 * e.dir, e.y + 1.2, 4, '#6f6a63', 7);
        } else if (front && shieldUp(e)) { dmg *= e.def.shield; boom(e.x + e.dir * 1.2, e.y + 1.1, 0.4, 'spark'); }
      }
      e.hp -= dmg; e.flash = 0.12;
      emit('enemyHit', { enemy: e, dmg: dmg, source: src });
      if (e.boss) { checkPhase(e); if (e.hp <= 0) killEnemy(e, src); }
      else if (e.hp <= 0) killEnemy(e, src);
      return dmg;
    }
    function checkPhase(b) {
      if (b.dead || b.hp <= 0) return;
      var want = 1;
      while (want < b.phases && b.hp <= b.hpMax * phaseCut(b, want) + 1e-6) want++;
      if (want > b.phases) want = b.phases;
      if (want <= b.phase) return;
      b.phase = want; b.phT = 0;
      cancelZones(b); clearBossExtras(b);
      if (tether && tether.owner === b) dropTether(false);
      b.lz = null; b.atk = null; b.atkCount = 0; b.seq = 0; b.ballZ = null; b.grounded = false; b.stunSaid = 0;
      b.st = 'stagger'; b.tm = 1.6;
      if (b.type === 'boss_gladiatori') planeFalls(b);
      gust = null; mgr.gust = null;
      boom(b.x, b.y + (b.y0 + b.y1) * 0.5, 2.2 + b.hw * 0.3, 'fire');
      scatter(b.x, b.y + b.y1 * 0.6, 8, '#6a4a30', 10);
      loot(0.25, b.x, b.y + b.y1 * 0.5);
      emit('bossPhase', { boss: b, phase: b.phase });
      summonTung(b);                                    // Ultra: every new phase, the boss calls Tung Tung Sahur
      var lines = b.def.taunt.phase;
      say(lines[min(lines.length - 1, b.phase - 2)], true);
      pendingQuiz = 0.9; b.sinceDuel = 0;
      if (b.def.morph && b.phase >= b.def.morph.from && b.form === b.def.morph.first) startMorph(b);
    }
    function summonTung(b) {
      if (!dTung || P.dead) return;
      var tt = spawnEnemy('tungtung', P.x - 12, 0);
      var sev = { enemy: tt, x: tt.x, y: tt.y, summoned: true, boss: b.type };
      if (dEpic) sev.ultra = true;
      emit('sahurSpawn', sev);
      say(TAUNTS.tungtung[0], true);
    }
    // Phase A (Ultra, profile.bossExtraPhase): the first time a boss falls it rises again for one EXTRA phase with
    // 45 % of its hp (attacks of its last phase, a new word duel, Tung Tung summoned). The HUD shows FASE n+1/n+1.
    function riseBoss(b) {
      b.risen = true;
      b.phases = (b.def.phases || 1) + 1; b.phase = b.phases;
      b.hp = b.hpMax * 0.45; b.flash = 0.3;
      cancelZones(b); clearBossExtras(b);
      if (tether && tether.owner === b) dropTether(false);
      b.lz = null; b.atk = null; b.atkCount = 0; b.seq = 0; b.ballZ = null; b.grounded = false; b.stunSaid = 0;
      b.st = 'stagger'; b.tm = 2.0;
      gust = null; mgr.gust = null;
      var cy = b.y + (b.y0 + b.y1) * 0.5;
      boom(b.x, cy, 2.6 + b.hw * 0.3, 'fire'); boom(b.x, cy + 1, 2.0 + b.hw * 0.2, 'ring');
      scatter(b.x, cy, 10, '#6a4a30', 11);
      emit('bossPhase', { boss: b, phase: b.phase, extra: true });
      emit('bossRise', { boss: b, phase: b.phase });
      summonTung(b);
      var lines = b.def.taunt.phase;
      say(lines[lines.length - 1], true);
      pendingQuiz = 0.9;
    }
    function defeatBoss(b) {
      b.dead = true; b.hp = 0;
      clearBossExtras(b); bossState = 2; boss = null; mgr.boss = null; mgr.kills++;
      cancelZones(b);
      if (tether) dropTether(false);
      gust = null; mgr.gust = null; pendingQuiz = -1;
      try { sim.finishLocked = false; } catch (e) { /* ignore */ }
      var cy = b.y + (b.y0 + b.y1) * 0.5, i;
      for (i = 0; i < 7; i++) {
        fx.push({ x: b.x + (rnd() - 0.5) * b.hw * 2, y: b.y + b.y0 + rnd() * (b.y1 - b.y0), r: 1.4 + rnd() * 2.2, t: -i * 0.16, dur: 0.55, kind: 'fire' });
      }
      scatter(b.x, cy, 16, '#5a3a28', 13);
      scatter(b.x, cy, 8, '#ff7a1a', 10);
      if (bossDef) {                                     // the barricade at the end of the arena goes up too
        fx.push({ x: bossDef.x1 + 1.2, y: barGy + 2, r: 3.2, t: -0.5, dur: 0.6, kind: 'fire' });
        fx.push({ x: bossDef.x1 + 1.6, y: barGy + 4, r: 2.4, t: -0.75, dur: 0.6, kind: 'fire' });
      }
      // the rest of the gang runs for it
      var fled = false;
      for (i = 0; i < list.length; i++) if (!list[i].dead && !list[i].boss) { list[i].st = 'retreat'; list[i].lz = null; fled = true; }
      for (i = 0; i < zones.length; i++) if (!zones[i].done) zones[i].dead = true;
      pending.length = 0;
      emit('explode', { x: b.x, y: cy, harmless: true, enemy: true, big: true });
      emit('enemyKilled', { enemy: b, scrap: 0, airborne: P.air, x: b.x, y: cy });
      emit('bossDefeated', { boss: b, scrap: b.reward });
      say(b.def.taunt.defeat, true);
      if (b.type === 'boss_gladiatori') freePlanes(b);
      if (fled) tauntCd = 2.5;
    }
    function damageBoss(frac) {
      var b = boss;
      if (!b || b.dead) return 0;
      var dmg = b.hpMax * clamp(num(frac, 0.15), 0, 1);
      dmg = min(dmg, b.hp - phaseFloor(b) + (b.phase >= b.phases ? 0 : 0));
      if (!(dmg > 0)) return 0;
      b.hp -= dmg; b.flash = 0.3;
      addBolt(P.x + 0.5, P.y + 1.2, b.x, b.y + (b.y0 + b.y1) * 0.5, '#ffe9a8', 0.35);
      boom(b.x, b.y + (b.y0 + b.y1) * 0.5, 2.4, 'spark');
      emit('enemyHit', { enemy: b, dmg: dmg, source: 'duello' });
      checkPhase(b);
      if (b.hp <= 0) killEnemy(b, 'duello');
      else teacherQuiz(true);
      return dmg;
    }
    function blast(x, y, r, dmg, src) {
      boom(x, y, r, 'fire');
      hitRollers(x, y, r, dmg);
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (e.dead) continue;
        var cx = clamp(x, e.x - e.hw, e.x + e.hw), cy = clamp(y, e.y + e.y0, e.y + e.y1);
        var d = sqrt((cx - x) * (cx - x) + (cy - y) * (cy - y));
        if (d < r) damageEnemy(e, dmg * (1 - 0.6 * d / r), src, false);
      }
    }
    function explodeKamikaze(e, byPlayer) {
      var cy = e.y + 0.6, R = 2.5;
      boom(e.x, cy, R, 'fire'); scatter(e.x, cy, 5, '#a8482a', 9);
      emit('explode', { x: e.x, y: cy, harmless: !!byPlayer, enemy: true });
      var d = sqrt((P.x - e.x) * (P.x - e.x) + (P.y - cy) * (P.y - cy));
      var rr = byPlayer ? 1.4 : R;
      if (d < rr) hurt((byPlayer ? 8 : 18) * (1 - 0.5 * d / rr), sgn(P.x - e.x) * 2.2, 2.2, 'kamikaze', e.x, cy);
      else if (!byPlayer && d < R + 1) emit('nearMiss', { enemy: e, x: e.x, y: cy });
      for (var i = 0; i < list.length; i++) {
        var o = list[i];
        if (o === e || o.dead) continue;
        var dx = clamp(e.x, o.x - o.hw, o.x + o.hw) - e.x, dy = clamp(cy, o.y + o.y0, o.y + o.y1) - cy;
        if (dx * dx + dy * dy < R * R) damageEnemy(o, 30, 'kamikaze', false);
      }
    }

    // ---------------------------------------------------------------- tether (harpoon rope on the bike)
    function attachTether(owner, dir) {
      tether = { owner: owner, dir: dir, t: 0, brakeT: 0, max: owner.boss ? 4.2 : 4.5 };
      mgr.tether = tether;
      emit('tether', { on: true, enemy: owner });
      if (!owner.boss) say(pick(TAUNTS.tether));
    }
    function dropTether(cut) {
      if (!tether) return;
      var o = tether.owner;
      if (cut && o && !o.dead) {
        if (!o.boss) { o.stun = 1.4; o.st = 'approach'; o.cd = 6 * cdMul; }
        emit('nearMiss', { enemy: o, x: P.x, y: P.y });
        boom(P.x - 0.6, P.y + 0.3, 0.6, 'spark');
      }
      tether = null; mgr.tether = null;
      emit('tether', { on: false, enemy: o, cut: !!cut });
    }
    function updateTether(dt, input) {
      var t = tether;
      if (!t) return;
      var o = t.owner;
      if (!o || o.dead || P.dead) { dropTether(false); return; }
      t.t += dt;
      var s = st();
      if (input && input.brake > 0.5) t.brakeT += dt; else t.brakeT = max(0, t.brakeT - dt * 0.5);
      var dist = abs(o.x - P.x);
      if (t.brakeT >= 0.35 || (P.air && num(s.airTime, 0) > 0.28) || dist > 24) { dropTether(true); return; }
      push(t.dir * (o.boss ? 5.5 : 6.5) * dt, 0);
      if (t.dir < 0) {                                   // truck reels the bike in, then rams
        if (t.t > t.max || dist < o.hw + 1.4) {
          if (dist < o.hw + 5) hurt(12, 3, 1.5, o.type, P.x - 0.6, P.y);
          o.cd = 5 * cdMul; o.st = 'approach';
          dropTether(false);
        }
      } else if (dist < o.hw + 1.5) {                    // dragged into the war rig's rear spikes
        hurt(14, -5, 2, o.type, P.x + 0.6, P.y);
        dropTether(false);
      } else if (t.t > t.max) dropTether(false);
    }

    // ---------------------------------------------------------------- regular enemy AI
    function startLunge(e, Tz, w, dmg, reach, dir, src, target) {
      e.ldir = dir; e.lreach = reach; e.lT = min(0.62, Tz * 0.5);
      e.lz = addZone({ x: target === undefined ? pred(Tz) : target, T: Tz, w: w, h: 1.9, dmg: dmg, src: src || e.type, owner: e, kind: 'lunge', ix: dir * 3.2, iy: 1.6, needOwner: true });
      return e.lz;
    }
    function aiPredone(e, dt) {
      var td = e.def;
      if (e.st === 'approach') {
        follow(e, P.x - 5.5 - e.slot * 2.2, dt, max(td.maxV, P.vx + 6), td.acc);
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && e.x < P.x - 2.5 && e.x > P.x - 11 && !e.jump) {
          gate = GATE;
          startLunge(e, 1.3 * telMul, 1.9, 9, 0.9, 1);
          e.st = 'lunge';
        }
      } else if (e.st === 'lunge') {
        if (!lungeSteer(e, dt)) follow(e, P.x - 5, dt, max(td.maxV, P.vx + 6), td.acc);
        if (!e.lz) { e.st = 'pass'; e.tm = 3.2; }
      } else if (e.st === 'pass') {                      // shows off in front of the bike: shoot it now
        follow(e, P.x + 6 + e.slot * 1.8, dt, max(td.maxV, P.vx + 9), td.acc);
        e.tm -= dt;
        if (e.tm <= 0) { e.st = 'approach'; e.cd = (1.6 + rnd()) * cdMul; }
      }
    }
    function aiBuggy(e, dt) {
      var td = e.def;
      follow(e, P.x + 9.5 + e.slot * 3, dt, max(td.maxV, P.vx + 8), td.acc);
      e.cd -= dt;
      if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 18 && !e.jump) {
        gate = GATE;
        e.cd = (4.0 + rnd() * 1.0) * cdMul;
        var Tz = 1.35 * telMul;
        addZone({ x: pred(Tz) + (rnd() - 0.5) * 0.6, T: Tz, w: 2.5, h: 1.6, dmg: 8, src: 'buggy', owner: e, kind: 'fire', fire: 1.7, lob: { kind: 'molotov', dur: 0.95, ox: -0.3, oy: 1.6, r: 0.22 } });
        e.throwT = 0.3;
      }
    }
    function aiArpione(e, dt) {
      var td = e.def;
      if (tether && tether.owner === e) { follow(e, P.x - 4.2, dt, max(td.maxV, P.vx + 5), td.acc); return; }
      follow(e, P.x - 9 - e.slot * 3, dt, max(td.maxV, P.vx + 6), td.acc);
      if (e.st === 'approach') {
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && !tether && e.x < P.x - 3 && e.x > P.x - 15 && !e.jump) { gate = GATE + 1; e.st = 'aim'; e.tm = 1.0 * telMul; }
      } else if (e.st === 'aim') {
        e.tm -= dt;
        if (e.tm <= 0) {
          e.st = 'approach'; e.cd = 6 * cdMul;
          var dist = P.x - e.x;
          emit('shot', { weapon: 'enemy_harpoon', enemy: true, x: e.x, y: e.y + 1.7 });
          if (!P.dead && !tether && dist > 2 && dist < 16 && P.h < 2.2) {
            if (hurt(3, -1.2, 0, 'arpione', P.x - 0.6, P.y + 0.2)) attachTether(e, -1);
          } else if (!P.dead && dist < 18) emit('nearMiss', { enemy: e, x: P.x, y: P.y });
        }
      }
    }
    function aiKamikaze(e, dt) {
      var dx = P.x - e.x;
      if (e.st === 'wait') { if (abs(dx) < 30) e.st = 'roll'; return; }
      if (e.st === 'roll') {
        e.dir = sgn(dx);
        var tv = P.dead ? 0 : e.dir * 4.6;
        e.vx += clamp(tv - e.vx, -e.def.acc * dt, e.def.acc * dt);
        if (!P.dead && abs(dx) < 6.5 && abs(P.y - e.y) < 3.2) { e.st = 'fuse'; e.tm = 0.6; }
      } else if (e.st === 'fuse') {
        e.tm -= dt;
        if (e.tm <= 0) { explodeKamikaze(e, false); killEnemy(e, 'self'); }
      }
    }
    function aiCecchino(e, dt) {
      var dx = P.x - e.x, dist = sqrt(dx * dx + (P.y - e.y) * (P.y - e.y));
      e.dir = sgn(dx);
      if (e.st === 'wait') {
        e.cd -= dt;
        if (!P.dead && dist < 24 && abs(dx) > 3.5 && e.cd <= 0 && gate <= 0.4) { gate = max(gate, 0.6); e.st = 'aim'; e.tm = 1.25 * telMul; }
      } else if (e.st === 'aim') {
        e.tm -= dt; e.aimX = P.x; e.aimY = P.y + 0.3;
        if (P.dead || dist > 28) { e.st = 'wait'; e.cd = 1; }
        else if (e.tm <= 0) {
          e.st = 'lock'; e.tm = 0.5;
          e.aimX = P.x + P.vx * 0.5; e.aimY = P.y + 0.3 + (P.air ? P.vy * 0.5 - 0.5 * 9.8 * 0.25 : 0);
          if (e.aimY < P.gy + 0.5 && !P.air) e.aimY = P.gy + 0.9;
        }
      } else if (e.st === 'lock') {
        e.tm -= dt;
        if (e.tm <= 0) {
          e.st = 'wait'; e.cd = 2.7 * cdMul;
          var sx = e.x, sy = e.y + 1.05, ax = e.aimX - sx, ay = e.aimY - sy, l = sqrt(ax * ax + ay * ay) || 1;
          ax /= l; ay /= l;
          var px = P.x - sx, py = P.y + 0.3 - sy, along = px * ax + py * ay, perp = abs(px * ay - py * ax);
          addBolt(sx, sy, sx + ax * (l + 6), sy + ay * (l + 6), '#ffd0c0', 0.14);
          emit('shot', { weapon: 'enemy_rifle', enemy: true, x: sx, y: sy });
          if (!P.dead && along > 0 && along < l + 6 && perp < 0.75) hurt(14, ax * 1.5, 0.6, 'cecchino', P.x, P.y + 0.3);
          else if (!P.dead && perp < 1.75) emit('nearMiss', { enemy: e, x: P.x, y: P.y });
        }
      }
    }
    function aiGabbiano(e, dt) {
      if (e.st === 'hover') {
        var wx = P.x + 5.5 + e.slot * 2.2 + sin(T * 0.9 + e.slot) * 1.5, wy = P.gy + 5.6 + sin(T * 2.1 + e.slot * 1.7) * 0.5 + max(0, P.h - 2);
        var k = min(1, 2.6 * dt);
        e.vx += ((wx - e.x) * 2.4 + P.vx - e.vx) * k; e.vy += ((wy - e.y) * 2.4 - e.vy) * k;
        if (P.dead) { e.vx *= (1 - k); }
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.dir = e.vx - P.vx < -0.5 ? -1 : 1;
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 14) {
          gate = GATE;
          var Tz = 1.15 * telMul;
          e.lz = addZone({ x: pred(Tz), T: Tz, w: 2.0, h: 2.3, dmg: 8, src: 'gabbiano', owner: e, kind: 'lunge', ix: -1, iy: 0 });
          e.st = 'dive'; e.sx = e.x; e.sy = e.y; e.dir = -1;
        }
      } else if (e.st === 'dive') {
        var z = e.lz;
        if (!z || z.dead || z.done) { e.st = 'climb'; e.tm = 0.9; e.lz = null; e.vx = P.vx + 6; e.vy = 7; }
        else {
          var s = clamp(1 - z.t / z.T, 0, 1);
          var nx = lerp(e.sx, z.x, s), ny = e.sy + (z.gy + 0.9 - e.sy) * s * s;
          e.vx = (nx - e.x) / max(dt, 1e-4); e.vy = (ny - e.y) / max(dt, 1e-4);
          e.x = nx; e.y = ny;
        }
      } else {                                           // climb away
        e.tm -= dt; e.dir = 1;
        e.vy += (5 - e.vy) * min(1, 3 * dt);
        e.x += e.vx * dt; e.y += e.vy * dt;
        if (e.tm <= 0) { e.st = 'hover'; e.cd = (2.6 + rnd()) * cdMul; }
      }
      e.angle = clamp(e.vy * 0.05, -0.6, 0.6) * e.dir;
      var g = ground(e.x, e.y + 2);
      if (g !== null && e.y < g + 0.6) e.y = g + 0.6;
    }
    function aiCavaliere(e, dt) {
      var td = e.def, dx = P.x - e.x;
      if (e.st === 'wait') {
        e.dir = -1;
        if (!P.dead && gate <= 0 && dx > -24 && dx < 0 && abs(dx) < 22) {
          gate = GATE + 0.3;
          startLunge(e, 1.35 * telMul, 2.3, 16, 1.5, -1);
          e.st = 'joust';
          say(pick(TAUNTS.knight));
        } else if (dx > 4) { e.st = 'approach'; e.cd = 1.5; }
      } else if (e.st === 'joust' || e.st === 'charge') {
        var was = e.lz;
        if (!lungeSteer(e, dt)) {
          if (e.st === 'charge') follow(e, P.x - 6, dt, max(td.maxV, P.vx + 6), td.acc);
          else e.vx += clamp(-2 - e.vx, -td.acc * dt, td.acc * dt);
        }
        if (!e.lz) {
          var missed = was && !was.hit;
          e.st = missed ? 'dazed' : 'recover'; e.tm = missed ? 1.7 : 0.7;
          e.after = was && was.kind === 'lunge' ? e.ldir : 1;
        }
      } else if (e.st === 'dazed' || e.st === 'recover') {
        e.vx *= (1 - min(1, 3.5 * dt));
        e.tm -= dt;
        if (e.tm <= 0) { e.st = 'approach'; e.cd = (1.2 + rnd()) * cdMul; }
      } else if (e.st === 'approach') {
        e.dir = 1;
        follow(e, P.x - 6.5, dt, max(td.maxV, P.vx + 7), td.acc);
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && e.x < P.x - 3 && e.x > P.x - 12 && !e.jump) {
          gate = GATE + 0.3;
          startLunge(e, 1.3 * telMul, 2.3, 16, 1.5, 1);
          e.st = 'charge';
        }
      }
    }
    // Vespa: overtakes with a sabre slash, waits in front, then drops back past the bike with a second slash
    function aiVespa(e, dt) {
      var td = e.def, mv = max(td.maxV, P.vx + 9);
      e.weave = sin(T * 4.2 + e.slot * 1.9);
      if (e.st === 'approach') {
        follow(e, P.x - 4 - e.slot * 1.8 + e.weave * 0.8, dt, mv, td.acc);
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && e.x < P.x - 1.5 && e.x > P.x - 10 && !e.jump) {
          gate = GATE * 0.85;
          startLunge(e, 1.1 * telMul, 1.7, 7, 0.8, 1);
          e.st = 'slash';
        }
      } else if (e.st === 'slash' || e.st === 'back') {
        if (!lungeSteer(e, dt)) follow(e, e.st === 'slash' ? P.x - 3 : P.x + 5, dt, mv, td.acc);
        if (!e.lz) {
          if (e.st === 'slash') { e.st = 'ahead'; e.tm = 1.6 + rnd() * 0.8; }
          else { e.st = 'approach'; e.cd = (1.5 + rnd()) * cdMul; }
        }
      } else if (e.st === 'ahead') {                      // shows off in front of the bike: easy target
        follow(e, P.x + 6.5 + e.slot * 1.5 + e.weave, dt, mv + 4, td.acc);
        e.tm -= dt;
        if (e.tm <= 0 && gate <= 0 && !P.dead && e.x > P.x + 3 && e.x < P.x + 13 && !e.jump) {
          gate = GATE * 0.85;
          startLunge(e, 1.2 * telMul, 1.7, 7, 0.8, -1);
          e.st = 'back';
        } else if (e.tm < -4) { e.st = 'approach'; e.cd = 1; }
      }
    }
    // Motocarro (Ape with a crow's nest): putters along in front, the lookout throws bottles in pairs.
    // It is slow: a fast bike overtakes it and then the bottles fly forward at it.
    function aiMotocarro(e, dt) {
      var td = e.def;
      follow(e, P.x + 10 + e.slot * 3, dt, td.maxV, td.acc);
      e.cd -= dt;
      if (e.st === 'spot') {
        e.tm -= dt;
        if (e.tm <= 0) {
          e.st = 'approach'; e.cd = (3.8 + rnd() * 1.0) * cdMul;
          var Tz = 1.25 * telMul, base = pred(Tz);
          for (var k = 0; k < 2; k++) {
            addZone({ x: base + k * 2.8 + (rnd() - 0.5) * 0.4, T: Tz + k * 0.38, w: 2.1, h: 1.8, dmg: 6, src: 'motocarro', owner: e, kind: 'glass', lob: { kind: 'bottle', dur: 0.9, ox: -0.2, oy: 2.45, r: 0.18 } });
          }
          e.throwT = 0.35;
        }
      } else if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 18 && !e.jump) {
        gate = GATE;
        e.st = 'spot'; e.tm = 0.45 * telMul;              // the spyglass glints first
      }
    }
    // Catapulta: parked on the verge, lobs barrels and giant pastizzi high over the road
    function aiCatapulta(e, dt) {
      var dx = P.x - e.x;
      e.dir = dx < -1 ? -1 : 1;
      if (e.armT > 0) e.armT -= dt;
      if (e.st === 'wait') {
        e.cd -= dt;
        if (!P.dead && dx > -36 && dx < 12 && e.cd <= 0 && gate <= 0.3) {
          var Tz = 1.65 * telMul, tx = pred(Tz);
          if (abs(tx - e.x) < 34) {
            gate = max(gate, 0.75);
            e.shots = (e.shots || 0) + 1;
            e.lobZ = addZone({ x: tx, T: Tz, w: 2.6, h: 2.4, dmg: 12, src: 'catapulta', owner: e, kind: 'blast', lob: { kind: e.shots % 2 ? 'pastizzone' : 'barrel', dur: 1.05, ox: 0.9, oy: 3.6, r: 0.42 } });
            e.st = 'load'; e.cd = 3.3 * cdMul;
          }
        }
      } else if (e.st === 'load') {
        var z = e.lobZ;
        if (!z || z.dead || z.launched || z.done) { e.st = 'wait'; e.armT = 0.5; e.lobZ = null; }
      }
    }
    // Scudiero: a shield wall riding backwards in front of the bike. It brakes into the bike (the bash);
    // a missed bash leaves the shield down for a moment. The harpoon tears the shield off for good.
    function aiScudiero(e, dt) {
      var td = e.def;
      e.dir = -1;
      if (e.st === 'approach' || e.st === 'recover') {
        follow(e, P.x + 8 + e.slot * 3.5, dt, max(td.maxV, P.vx + 7), td.acc * (e.st === 'recover' ? 1.4 : 1));
        if (e.st === 'recover') { e.tm -= dt; if (e.tm <= 0) e.st = 'approach'; return; }
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && e.x > P.x + 3 && e.x < P.x + 14 && !e.jump) {
          gate = GATE + 0.3;
          startLunge(e, 1.3 * telMul, 2.2, 12, 1.3, -1);
          e.st = 'bash';
          if (rnd() < 0.35) say(pick(TAUNTS.scudiero));
        }
      } else if (e.st === 'bash') {
        var was = e.lz;
        if (!lungeSteer(e, dt)) e.vx += clamp(P.vx - 2 - e.vx, -td.acc * dt, td.acc * dt);
        if (!e.lz) {
          var missed = was && !was.hit;
          e.st = missed ? 'open' : 'recover'; e.tm = missed ? 2.0 : 0.9;
        }
      } else if (e.st === 'open') {                       // shield lowered, catching its breath: hit it now
        e.vx *= (1 - min(1, 2.5 * dt));
        e.tm -= dt;
        if (e.tm <= 0) { e.st = 'recover'; e.tm = 0.8; e.cd = (1.6 + rnd()) * cdMul; }
      }
    }
    // Zattera: a barrel raft on wheels with a sail; its deck cannon fires over the bike from behind
    function aiZattera(e, dt) {
      var td = e.def;
      follow(e, P.x - 10 - e.slot * 3, dt, max(td.maxV, P.vx + 5), td.acc);
      if (e.recoil > 0) e.recoil -= dt;
      if (e.st === 'approach') {
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && e.x < P.x - 3 && e.x > P.x - 17 && !e.jump) {
          gate = GATE + 0.2;
          e.st = 'fuse'; e.tm = 0.55 * telMul;
        }
      } else if (e.st === 'fuse') {
        e.tm -= dt;
        if (e.tm <= 0) {
          e.st = 'approach'; e.cd = (4.4 + rnd()) * cdMul; e.recoil = 0.4;
          var n = D >= 6 ? 2 : 1, Tz = 1.35 * telMul;
          for (var k = 0; k < n; k++) addZone({ x: pred(Tz + k * 0.4) + k * 1.2, T: Tz + k * 0.4, w: 2.5, h: 2.4, dmg: 11, src: 'zattera', owner: e, kind: 'blast', lob: { kind: 'cannonball', dur: Tz + k * 0.4, ox: 1.1, oy: 1.45, r: 0.3 } });
          boom(e.x + 1.5 * e.dir, e.y + 1.5, 0.7, 'fire');
        }
      }
    }
    // Tung Tung Tung Sahur: runs after the bike drumming his bat on the road (tung-tung-tung … pause). He is a bit
    // slower than the bike's top speed: on the flat you outrun him, on a climb he catches up. Close behind the
    // bike he raises the bat ("!") and bonks it forward (small damage, a shove, never a spin); after two bonks,
    // ~24 s or 32 m behind he gives up. Stomp him, ram him or shoot him: the log splits and pays +67.
    var TUNG_BEATS = [0.27, 0.27, 0.62];
    function tungBeat(e, dt, fast) {
      e.beat -= dt * (fast ? 1.6 : 1);
      if (e.hitT > 0) e.hitT -= dt;
      if (e.beat > 0) return;
      e.bi = (e.bi + 1) % 3;
      e.beat += TUNG_BEATS[e.bi];
      e.hitT = 0.13;
      var bx = e.x + 0.95 * e.dir;
      boom(bx, e.y + 0.08, 0.35, 'dust');
      emit('tung', { x: bx, y: e.y, i: e.bi, dist: abs(P.x - e.x), enemy: e });
    }
    function aiTung(e, dt) {
      var td = e.def, d = P.x - e.x, spK = e.epic ? EPIC_SPEED : 1, acc = td.acc * spK;
      var topV = num(stats.topSpeed, 8), maxV = clamp(topV * 0.86 * spK, 5.5, td.maxV * spK);
      if (e.epic) maxV = max(5.5, min(maxV, topV * 0.97));   // a bike at full speed still slowly gets away on the flat
      e.dir = 1;
      if (e.st === 'chase') {
        var tv = P.dead ? 0 : min(maxV, max(0, P.vx + (d - 1.6) * 0.9));
        e.vx += clamp(tv - e.vx, -acc * dt, acc * dt);
        tungBeat(e, dt, false);
        e.cd -= dt;
        if (e.epic) e.batCd -= dt;
        if (!P.dead && e.cd <= 0 && gate <= 0 && d > 0.2 && d < 2.8 && P.h < 1.6 && !e.jump) {
          gate = GATE * 0.6;
          e.st = 'windup'; e.tm = 0.5 * telMul;
        } else if (e.epic && !P.dead && e.batCd <= 0 && gate <= 0 && d > 3.2 && d < 10 && P.h < 1.6 && !e.jump) {
          // Ultra: the bat lunge — a red mark on the road, then he leaps forward swinging (brake or boost out of it)
          gate = GATE * 0.8;
          startLunge(e, 1.0 * telMul, 2.2, 8, 1.3, 1);
          e.st = 'bat'; e.batCd = 3.4 * cdMul;
          emit('tung', { x: e.x + 1, y: e.y, i: 3, dist: abs(P.x - e.x), enemy: e, big: true });
        }
        if (!P.dead && (e.epic ? (e.age > 30 || d > 40 || e.bonks >= 3) : (e.age > 24 || d > 32 || e.bonks >= 2))) {
          e.st = 'retreat'; e.lz = null; e.dir = -1;
          if (mgr.sahur) mgr.sahur.state = 'gone';
          say(pick(TAUNTS.tungbye), true);
        }
      } else if (e.st === 'windup') {
        e.vx += clamp(P.vx - e.vx, -td.acc * dt, td.acc * dt);
        e.tm -= dt;
        if (e.tm <= 0) {
          e.swingT = 0.3;
          var dd = P.x - (e.x + 0.85);
          if (!P.dead && abs(dd) < 1.55 && P.h < 1.6) {
            if (hurt(7, 2.4, 0.9, 'tungtung', P.x - 0.5, P.y + 0.3)) { e.bonks++; say(pick(TAUNTS.tunghit), true); }
          } else if (!P.dead && abs(dd) < 3) emit('nearMiss', { enemy: e, x: e.x + 0.9, y: e.y + 1 });
          boom(e.x + 1.0, e.y + 0.15, 0.6, 'dust');
          emit('tung', { x: e.x + 1, y: e.y, i: 3, dist: abs(P.x - e.x), enemy: e, big: true });
          e.st = 'drum'; e.tm = 1.3; e.cd = 1.2 * cdMul;
        }
      } else if (e.st === 'bat') {
        var lz = e.lz;
        if (!lungeSteer(e, dt)) e.vx += clamp(min(maxV * 1.2, P.vx + 4) - e.vx, -acc * dt, acc * dt);
        tungBeat(e, dt, true);
        if (lz && lz.done) {
          e.swingT = 0.3;
          if (lz.hit) { e.bonks++; say(pick(TAUNTS.tunghit), true); }
          boom(e.x + 1.2, e.y + 0.15, 0.8, 'dust');
          e.st = 'drum'; e.tm = 0.9; e.cd = max(e.cd, 0.8 * cdMul);
        } else if (!e.lz) { e.st = 'chase'; }
      } else if (e.st === 'drum') {                     // stops to drum in triumph: the moment to get away (or hit him)
        e.vx *= (1 - min(1, 4 * dt));
        tungBeat(e, dt, true);
        e.tm -= dt;
        if (e.tm <= 0) e.st = 'chase';
      }
      if (e.swingT > 0) e.swingT -= dt;
    }

    // ---------------------------------------------------------------- v12 world 2: the creatures of the rust
    // Talpa (mole driller): digs along under the road (only a mound of earth shows), marks the spot ahead where it
    // will burst out, erupts there and sits dizzy on the surface for a moment (the moment to hit it), digs in again.
    // Underground it cannot be hit. Three eruptions, then it burrows away.
    function hidden(e) { return (e.type === 'talpa' && e.st !== 'up') || e.under === true; }
    function aiTalpa(e, dt) {
      var td = e.def, dx = P.x - e.x;
      if (e.st === 'wait') {
        e.vx = 0;
        if (!P.dead && dx > -30 && dx < 40) { e.st = 'dig'; e.cd = (0.7 + rnd() * 0.6) * cdMul; e.digs = 0; }
        return;
      }
      if (e.st === 'dig') {
        follow(e, P.x + 7 + e.slot * 4, dt, max(td.maxV, P.vx + 6), td.acc);
        e.dir = 1;
        e.cd -= dt;
        if ((e.digs || 0) >= 3 || e.age > 30) { e.st = 'retreat'; return; }
        if (e.cd <= 0 && gate <= 0 && !P.dead && !e.jump) {
          gate = GATE;
          var Tz = 1.35 * telMul;
          e.lz = addZone({ x: pred(Tz), T: Tz, w: 2.2, h: 1.7, dmg: 13, src: 'talpa', owner: e, kind: 'drill', iy: 1.0 });
          e.st = 'tunnel';
        }
      } else if (e.st === 'tunnel') {                   // races to the marked spot under the road
        var z = e.lz;
        if (!z || z.dead || z.done) {
          e.lz = null; e.digs = (e.digs || 0) + 1;
          if (z && !z.dead) { e.x = z.x; var gz = ground(e.x, e.y + 2); if (gz !== null) e.y = gz; }
          e.st = 'up'; e.tm = 2.0; e.vx = 0; e.dir = P.x > e.x ? 1 : -1;
          return;
        }
        e.vx = clamp((z.x - e.x) / max(z.t, dt), -40, 40); e.dir = e.vx < 0 ? -1 : 1;
      } else if (e.st === 'up') {                       // out in the open, dizzy
        e.vx *= (1 - min(1, 6 * dt));
        e.tm -= dt;
        if (e.tm <= 0) { e.st = 'dig'; e.cd = (1.6 + rnd()) * cdMul; boom(e.x, e.y + 0.2, 0.9, 'dust'); }
      }
    }
    // Pipistrello (rust-bat drone): flies in trios above the bike; the three dive one after the other, each onto its
    // own red mark. A few seconds of hovering between the dives; after ~22 s they fly off.
    function aiPipistrello(e, dt) {
      if (e.st === 'hover') {
        var wx = P.x + 4.2 + e.slot * 1.7 + sin(T * 1.3 + e.slot * 2.1) * 1.2, wy = P.gy + 4.4 + sin(T * 3.1 + e.slot * 1.3) * 0.45 + max(0, P.h - 2);
        var k = min(1, 2.8 * dt);
        e.vx += ((wx - e.x) * 2.4 + P.vx - e.vx) * k; e.vy += ((wy - e.y) * 2.4 - e.vy) * k;
        if (P.dead) e.vx *= (1 - k);
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.dir = e.vx - P.vx < -0.5 ? -1 : 1;
        e.cd -= dt;
        if (e.age > 22 && !P.dead) { e.st = 'retreat'; return; }
        if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 13) {
          gate = GATE * 0.4;                              // the trio dives in quick succession
          var Tz = 1.05 * telMul;
          e.lz = addZone({ x: pred(Tz), T: Tz, w: 1.8, h: 2.2, dmg: 8, src: 'pipistrello', owner: e, kind: 'lunge', ix: -0.8, iy: 0 });
          e.st = 'dive'; e.sx = e.x; e.sy = e.y; e.dir = -1;
        }
      } else if (e.st === 'dive') {
        var z = e.lz;
        if (!z || z.dead || z.done) { e.st = 'climb'; e.tm = 0.8; e.lz = null; e.vx = P.vx + 5; e.vy = 7; }
        else {
          var s = clamp(1 - z.t / z.T, 0, 1);
          var nx = lerp(e.sx, z.x, s), ny = e.sy + (z.gy + 0.8 - e.sy) * s * s;
          e.vx = (nx - e.x) / max(dt, 1e-4); e.vy = (ny - e.y) / max(dt, 1e-4);
          e.x = nx; e.y = ny;
        }
      } else {
        e.tm -= dt; e.dir = 1;
        e.vy += (5 - e.vy) * min(1, 3 * dt);
        e.x += e.vx * dt; e.y += e.vy * dt;
        if (e.tm <= 0) { e.st = 'hover'; e.cd = (2.8 + rnd()) * cdMul; }
      }
      e.angle = clamp(e.vy * 0.05, -0.6, 0.6) * e.dir;
      var g = ground(e.x, e.y + 2);
      if (g !== null && e.y < g + 0.55) e.y = g + 0.55;
    }
    // Ragno (iron spider): hangs on its thread under the vault, creeps along above the bike, marks a spot on the
    // road and drops onto it. Down there it is slow: ram it, stomp it, shoot it. Then it climbs back up (3 drops).
    var RAGNO_H = 6.2;
    function aiRagno(e, dt) {
      var gy = ground(e.x, e.y - 0.5);
      if (gy === null) gy = e.gy; else e.gy = gy;
      if (e.st === 'wait') {
        e.y += (gy + RAGNO_H - e.y) * min(1, 3 * dt);
        if (!P.dead && P.x > e.x - 24 && P.x < e.x + 8) { e.st = 'creep'; e.cd = (0.6 + rnd() * 0.5) * cdMul; e.drops = 0; }
        return;
      }
      if (e.st === 'creep') {                            // along the vault, just ahead of the bike
        var wx = P.x + 5 + e.slot * 2.5, k = min(1, 2.2 * dt);
        e.vx += ((wx - e.x) * 2 + P.vx - e.vx) * k;
        e.x += e.vx * dt;
        e.y += (gy + RAGNO_H - e.y) * min(1, 3 * dt);
        e.cd -= dt;
        if ((e.drops || 0) >= 3 || e.age > 30) { e.st = 'retreat'; return; }
        if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 14) {
          gate = GATE;
          var Tz = 1.4 * telMul;
          e.lz = addZone({ x: pred(Tz), T: Tz, w: 2.3, h: 2.4, dmg: 14, src: 'ragno', owner: e, kind: 'slam', iy: 0.8 });
          e.st = 'aim'; e.sx = e.x; e.sy = e.y;
        }
      } else if (e.st === 'aim') {                       // slides above the mark, then lets the thread run
        var z = e.lz;
        if (!z || z.dead || z.done) {
          e.lz = null; e.drops = (e.drops || 0) + 1;
          if (z && !z.dead) e.x = z.x;
          var g2 = ground(e.x, e.y); e.y = g2 === null ? gy : g2;
          e.st = 'down'; e.tm = 1.9; e.vx = 0; e.vy = 0;
          return;
        }
        var u = clamp(1 - (z.t - 0.38) / max(0.05, z.T - 0.38), 0, 1);
        e.x = lerp(e.sx, z.x, u * (2 - u)); e.vx = 0;
        if (z.t < 0.38) { var f = clamp(1 - z.t / 0.38, 0, 1); e.y = lerp(z.gy + RAGNO_H, z.gy, f * f); }
        else e.y = z.gy + RAGNO_H;
      } else if (e.st === 'down') {                      // on the road: legs flailing
        e.y = gy; e.vx = 0;
        e.tm -= dt;
        if (e.tm <= 0) { e.st = 'climb'; e.tm = 0.9; }
      } else if (e.st === 'climb') {
        e.tm -= dt;
        e.y += (gy + RAGNO_H - e.y) * min(1, 3.2 * dt);
        if (e.tm <= 0) { e.st = 'creep'; e.cd = (1.7 + rnd()) * cdMul; }
      }
      e.dir = 1;
    }
    // Minatore: a miner in a mine cart in front of the bike lights a stick of dynamite (the fuse sparkles first)
    // and lobs it back onto the road.
    function aiMinatore(e, dt) {
      var td = e.def;
      follow(e, P.x + 9.5 + e.slot * 3, dt, max(td.maxV, P.vx + 7), td.acc);
      e.cd -= dt;
      if (e.st === 'light') {
        e.tm -= dt;
        if (e.tm <= 0) {
          e.st = 'approach'; e.cd = (4.2 + rnd()) * cdMul; e.throwT = 0.35;
          var Tz = 1.35 * telMul;
          addZone({ x: pred(Tz) + (rnd() - 0.5) * 0.6, T: Tz, w: 2.6, h: 2.2, dmg: 13, src: 'minatore', owner: e, kind: 'blast', lob: { kind: 'dynamite', dur: 1.0, ox: -0.4, oy: 2.0, r: 0.2 } });
        }
      } else if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 18 && !e.jump) {
        gate = GATE;
        e.st = 'light'; e.tm = 0.5 * telMul;
      }
    }
    // Spora (rust spore mine): drifts low over the road and bobs. Near the bike it swells and bursts into a short
    // rust cloud (the red mark shows how wide). Popped by a shot from afar it does nothing.
    function sporeBurst(e, T0) {
      if (e.st === 'swell') return;
      e.st = 'swell'; e.tm = T0; e.vx = 0;
      e.lz = addZone({ x: e.x, T: T0, w: 4.0, h: 3.0, dmg: 10, src: 'spora', owner: e, kind: 'spore' });
    }
    function aiSpora(e, dt) {
      var gy = ground(e.x, e.y + 1);
      if (gy === null) gy = e.gy; else e.gy = gy;
      e.y += (gy + (e.alt || 1.9) + sin(T * 1.7 + e.slot * 2.3) * 0.25 - e.y) * min(1, 2 * dt);
      if (e.st === 'drift') {
        e.vx += (-0.8 - e.vx) * min(1, dt);
        e.x += e.vx * dt;
        var dx = P.x - e.x, dy = P.y + 0.4 - e.y;
        if (!P.dead && abs(dx) < 3.6 && abs(dy) < 2.6) sporeBurst(e, 0.6 * telMul);
        if (e.age > 40) e.st = 'retreat';
      } else if (e.st === 'swell') {
        e.tm -= dt;
        if (!e.lz || e.lz.dead || e.lz.done) killEnemy(e, 'self');
      }
    }
    // ---------------------------------------------------------------- v14 world 3 "Malta nel Cielo": the sky fleet
    // Flyers keep pace with the bike on a spring (its speed as feed-forward) and never need ground under them;
    // the paratrooper only lands where there is road (never into the void) and then rides like a predone.
    function sfx(name) { try { if (RB.audio && RB.audio.sfx) RB.audio.sfx(name); } catch (eA) { /* ignore */ } }
    function flyTo(e, wx, wy, dt, kk) {
      var k = min(1, (kk || 2.4) * dt);
      e.vx += ((wx - e.x) * 2.2 + (P.dead ? 0 : P.vx) - e.vx) * k;
      e.vy += ((wy - e.y) * 2.4 - e.vy) * k;
      e.x += e.vx * dt; e.y += e.vy * dt;
    }
    function skyFloor(e, clear) {                         // never through an island (over the void there is nothing to hit)
      var g0 = ground(e.x, e.y + 2);
      if (g0 === null) return;
      e.gy = g0;
      if (e.y < g0 + clear) { e.y = g0 + clear; if (e.vy < 0) e.vy = 0; }
    }
    function skyRef() { return P.gy + (P.h < 20 ? max(0, P.h - 2) * 0.6 : 0); }
    // Zeppelin: cruises ahead of the bike high up; the bomb bay opens (red), then a stick of bombs falls on the marks
    function aiZeppelin(e, dt) {
      e.dir = 1;
      if (e.bay > 0) e.bay -= dt;
      flyTo(e, P.x + 9 + e.slot * 4.5 + sin(T * 0.5 + e.slot) * 1.5, skyRef() + e.alt + sin(T * 1.1 + e.slot) * 0.4, dt, 1.6);
      skyFloor(e, 3.5);
      e.angle = clamp((e.vx - P.vx) * 0.01, -0.12, 0.12);
      if ((e.age > 30 || e.bombs >= 4) && e.st !== 'bay' && !P.dead) { e.st = 'retreat'; return; }
      e.cd -= dt;
      if (e.st === 'bay') {
        e.tm -= dt;
        if (e.tm <= 0) {
          e.st = 'cruise'; e.cd = (4.0 + rnd()) * cdMul; e.bombs++; e.bay = 1.0;
          var Tz = 1.4 * telMul, n = D >= 6 ? 3 : 2, offs = [0, -3.2, 3.2];
          for (var k = 0; k < n; k++) addZone({ x: pred(Tz + k * 0.3) + offs[k], T: Tz + k * 0.3, w: 2.4, h: 2.4, dmg: 11, src: 'zeppelin', owner: e, kind: 'blast', lob: { kind: 'zbomb', dur: 0.95, ox: 0, oy: -0.95, r: 0.28, g: 10 } });
        }
      } else if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 20) {
        gate = GATE; e.st = 'bay'; e.tm = 0.45 * telMul;
      }
    }
    // Aquilone: a raider hanging from a rag kite; hovers above the bike and swoops onto its mark (3 swoops)
    function aiAquilone(e, dt) {
      if (e.st === 'hover') {
        flyTo(e, P.x + 6 + e.slot * 2.6 + sin(T * 0.8 + e.slot * 2) * 2, skyRef() + 6.3 + sin(T * 1.7 + e.slot) * 0.6, dt, 2.4);
        e.dir = e.vx - P.vx < -0.5 ? -1 : 1;
        e.cd -= dt;
        if ((e.swoops >= 3 || e.age > 26) && !P.dead) { e.st = 'retreat'; return; }
        if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 14) {
          gate = GATE;
          var Tz = 1.25 * telMul;
          e.lz = addZone({ x: pred(Tz), T: Tz, w: 2.1, h: 2.3, dmg: 10, src: 'aquilone', owner: e, kind: 'lunge', ix: -1.4, iy: 0.5 });
          e.st = 'swoop'; e.sx = e.x; e.sy = e.y; e.dir = -1; e.swoops++;
        }
      } else if (e.st === 'swoop') {
        var z = e.lz;
        if (!z || z.dead || z.done) { e.st = 'climb'; e.tm = 1.0; e.lz = null; e.vx = P.vx + 7; e.vy = 8; }
        else {
          var s = clamp(1 - z.t / z.T, 0, 1);
          var nx = lerp(e.sx, z.x, s), ny = e.sy + (z.gy + 1.1 - e.sy) * s * s;
          e.vx = (nx - e.x) / max(dt, 1e-4); e.vy = (ny - e.y) / max(dt, 1e-4); e.x = nx; e.y = ny;
        }
      } else {
        e.tm -= dt; e.dir = 1;
        e.vy += (6 - e.vy) * min(1, 3 * dt); e.x += e.vx * dt; e.y += e.vy * dt;
        if (e.tm <= 0) { e.st = 'hover'; e.cd = (2.8 + rnd()) * cdMul; }
      }
      e.angle = clamp(e.vy * 0.04, -0.5, 0.5) * e.dir;
      if (e.st !== 'swoop') skyFloor(e, 1.2);
    }
    // Nembo: an angry little storm cloud ahead and above; it darkens and crackles, then bolts strike its marks.
    // Shot down, its pending bolts never come (killEnemy cancels them).
    function aiNembo(e, dt) {
      e.dir = 1;
      if (e.charge > 0) e.charge -= dt;
      flyTo(e, P.x + 7 + e.slot * 4 + sin(T * 0.6 + e.slot * 1.7) * 1.2, skyRef() + e.alt + sin(T * 0.9 + e.slot) * 0.3, dt, 1.8);
      skyFloor(e, 4);
      if ((e.strikes >= 4 || e.age > 30) && e.st !== 'charge' && !P.dead) { e.st = 'retreat'; return; }
      e.cd -= dt;
      if (e.st === 'charge') {
        e.tm -= dt;
        if (e.tm <= 0) {
          e.st = 'drift'; e.cd = (4.2 + rnd()) * cdMul; e.strikes++;
          var Tz = 1.2 * telMul, n = D >= 7 ? 3 : 2, offs = [0, -3.4, 3.4];
          for (var k = 0; k < n; k++) addZone({ x: pred(Tz + k * 0.35) + offs[k], T: Tz + k * 0.35, w: 2.0, h: 12, dmg: 10, src: 'nembo', owner: e, kind: 'skybolt' });
          e.charge = Tz + n * 0.35;
        }
      } else if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 16) { gate = GATE; e.st = 'charge'; e.tm = 0.4 * telMul; }
    }
    // Arpionista: a flying skiff behind the bike; aims (dashed red line), then harpoons it like the arpione truck
    function aiArpionista(e, dt) {
      var tied = !!(tether && tether.owner === e);
      flyTo(e, tied ? P.x - 4.6 : P.x - 8.5 - e.slot * 3, skyRef() + (tied ? 2.6 : 3.4) + sin(T * 2 + e.slot) * 0.35, dt, 2.2);
      skyFloor(e, 1.6);
      e.dir = 1;
      e.angle = clamp(e.vy * 0.04, -0.3, 0.3);
      if (tied) return;
      if (e.age > 32 && e.st === 'approach' && !P.dead) { e.st = 'retreat'; return; }
      if (e.st === 'approach') {
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && !tether && e.x < P.x - 3 && e.x > P.x - 15) { gate = GATE + 1; e.st = 'aim'; e.tm = 1.0 * telMul; }
      } else if (e.st === 'aim') {
        e.tm -= dt;
        if (e.tm <= 0) {
          e.st = 'approach'; e.cd = 6.5 * cdMul;
          var dist = P.x - e.x;
          emit('shot', { weapon: 'enemy_harpoon', enemy: true, x: e.x + 1.2, y: e.y + 0.35 });
          if (!P.dead && !tether && dist > 2 && dist < 16 && P.h < 2.6) { if (hurt(3, -1.2, 0, 'arpionista', P.x - 0.6, P.y + 0.2)) attachTether(e, -1); }
          else if (!P.dead && dist < 18) emit('nearMiss', { enemy: e, x: P.x, y: P.y });
        }
      }
    }
    // Torretta: a fixed deck turret of the Arca; the barrel glows while it aims, then shells fall on the marks
    function aiTorretta(e, dt) {
      var dx = P.x - e.x;
      e.dir = dx < -1 ? -1 : 1;
      if (e.recoil > 0) e.recoil -= dt;
      e.aimA += ((e.tgtA || 0.6) - e.aimA) * min(1, 5 * dt);
      if (e.st === 'wait') {
        e.cd -= dt;
        if (!P.dead && dx > -34 && dx < 14 && e.cd <= 0 && gate <= 0.3) { gate = max(gate, 0.7); e.st = 'aim'; e.tm = 0.5 * telMul; e.tgtA = clamp(0.25 + abs(pred(1.5) - e.x) * 0.025, 0.3, 1.0); }
      } else if (e.st === 'aim') {
        e.tm -= dt;
        if (e.tm <= 0) {
          var Tz = 1.5 * telMul, tx = pred(Tz);
          e.st = 'wait'; e.cd = 3.6 * cdMul;
          if (abs(tx - e.x) < 34) {
            var n = D >= 6 ? 2 : 1;
            for (var k = 0; k < n; k++) addZone({ x: k ? pred(Tz + 0.35) - 3.0 : tx, T: Tz + k * 0.35, w: 2.4, h: 2.4, dmg: 12, src: 'torretta', owner: e, kind: 'blast', lob: { kind: 'shell', dur: 1.0, ox: 1.3, oy: 1.4, r: 0.24 } });
            e.recoil = 0.35;
            boom(e.x + e.dir * 1.4, e.y + 1.5, 0.6, 'fire');
          }
        }
      }
    }
    // Paracadutista: drifts down under a patched chute keeping pace with the bike, marks a spot on the road ahead
    // (never over the void), cuts the chute and lands right on it; then rams on a motor scooter like a predone.
    function aiParacadutista(e, dt) {
      if (e.st === 'chute') {
        e.sway = (e.sway || 0) + dt;
        e.dir = -1;
        var wx = P.x + 8 + e.slot * 3 + sin(e.sway * 1.3) * 1.2;
        e.vx += ((wx - e.x) * 1.2 + (P.dead ? 0 : P.vx) - e.vx) * min(1, 1.6 * dt);
        e.x += e.vx * dt;
        var gy = ground(e.x, e.y);
        if (gy !== null) e.gy = gy;
        e.y = max(e.y - 1.2 * dt, (gy !== null ? gy : P.gy) + 4.5);
        if (e.age > 24 && !P.dead) { e.st = 'retreat'; return; }
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 18) {
          var Tz = 1.5 * telMul, tx = pred(Tz);
          if (ground(tx, P.y + 4) === null || ground(tx - 1.2, P.y + 4) === null || ground(tx + 1.2, P.y + 4) === null) { e.cd = 0.25; return; }
          gate = GATE;
          e.ldir = 1; e.lreach = 0;
          e.lz = addZone({ x: tx, T: Tz, w: 2.2, h: 2.2, dmg: 10, src: 'paracadutista', owner: e, kind: 'slam', iy: 1.2, needOwner: true });
          e.st = 'drop'; e.sx = e.x; e.sy = e.y; e.vx = 0;
        }
      } else if (e.st === 'drop') {
        var z = e.lz;
        if (!z || z.dead || z.done) {
          e.lz = null;
          if (z && !z.dead) e.x = z.x;
          var g2 = ground(e.x, e.y + 1);
          if (g2 === null || e.y - g2 > 3) { e.st = 'chute'; e.cd = 0.5; return; }   // (mark cancelled above a gap)
          e.y = g2; e.gy = g2; e.air = false; e.vx = max(0, P.vx * 0.6); e.vy = 0; e.fall = 0;
          e.st = 'approach'; e.cd = (1.2 + rnd() * 0.6) * cdMul; e.life = 0; e.dir = 1;
          boom(e.x, e.y + 0.2, 1.1, 'dust');
          return;
        }
        var u = clamp(1 - z.t / z.T, 0, 1);
        e.x = lerp(e.sx, z.x, u); e.y = lerp(e.sy, z.gy, u * u); e.vx = 0;
      } else aiPredone(e, dt);
    }

    // ---------------------------------------------------------------- world 4 "Malta nel Tempo": the clockwork toys
    // Automa: a wind-up knight ahead of the bike; three marked lance charges, then the spring has run down and he stands still
    function aiAutoma(e, dt) {
      var td = e.def;
      if (e.st === 'approach') {
        e.dir = -1;
        follow(e, P.x + 10 + e.slot * 3, dt, max(td.maxV, P.vx + 9), td.acc);
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && e.x > P.x + 4 && e.x < P.x + 17 && !e.jump) {
          gate = GATE;
          startLunge(e, 1.35 * telMul, 2.2, 13, 1.4, -1);
          e.st = 'lunge';
        }
      } else if (e.st === 'lunge') {
        if (!lungeSteer(e, dt)) follow(e, P.x + 9, dt, max(td.maxV, P.vx + 8), td.acc);
        if (!e.lz) { e.spring -= 0.34; e.st = e.spring <= 0.01 ? 'flat' : 'pass'; e.tm = e.st === 'flat' ? 2.8 : 1.1; e.life = min(e.life, td.life - 4); }
      } else if (e.st === 'pass') {                        // rolls out behind the bike, then gallops past it again
        e.dir = 1; e.tm -= dt;
        follow(e, e.tm > 0.6 ? P.x - 4 : P.x + 10, dt, max(td.maxV, P.vx + 10), td.acc * 1.3);
        if ((e.tm <= 0 && e.x > P.x + 5) || e.tm < -5) { e.st = 'approach'; e.cd = (0.9 + rnd() * 0.7) * cdMul; }
      } else if (e.st === 'flat') {                        // run down: trundles just ahead of the bike, wide open
        e.dir = 1;
        follow(e, P.x + 6, dt, max(14, P.vx + 3), 14);
        e.tm -= dt;
        if (e.tm <= 0) { e.spring = 1; e.st = 'approach'; e.cd = 1.2 * cdMul; }
      }
    }
    // Bombarda: a fixed clockwork cannon; ticks faster and faster, then lobs its shots onto the marks
    function aiBombarda(e, dt) {
      var dx = P.x - e.x;
      e.dir = dx < -1 ? -1 : 1;
      if (e.recoil > 0) e.recoil -= dt;
      if (e.st === 'wait') {
        e.cd -= dt;
        if (!P.dead && dx > -34 && dx < 12 && e.cd <= 0 && gate <= 0.3) { gate = max(gate, 0.7); e.st = 'aim'; e.tm = 0.7 * telMul; }
      } else if (e.st === 'aim') {
        e.tm -= dt;
        if (e.tm <= 0) {
          e.st = 'wait'; e.cd = 3.7 * cdMul;
          var Tz = 1.5 * telMul, n = D >= 7 ? 3 : 2, offs = [0, -3.3, 3.3];
          if (abs(pred(Tz) - e.x) < 36) {
            for (var k = 0; k < n; k++) addZone({ x: pred(Tz + k * 0.35) + offs[k], T: Tz + k * 0.35, w: 2.5, h: 2.4, dmg: 13, src: 'bombarda', owner: e, kind: 'blast', lob: { kind: 'cannonball', dur: 1.0, ox: 1.0, oy: 1.9, r: 0.34 } });
            e.recoil = 0.45; boom(e.x + e.dir * 1.1, e.y + 1.9, 0.8, 'fire');
          }
        }
      }
    }
    // Drone: hovers ahead, sweeps its light cone over the bike, then burns a marked strip of road with the laser
    function aiDrone(e, dt) {
      e.dir = -1;
      flyTo(e, P.x + 6.5 + e.slot * 3.4 + sin(T * 0.9 + e.slot * 2) * 1.3, skyRef() + 5.6 + sin(T * 1.9 + e.slot) * 0.35, dt, 2.4);
      skyFloor(e, 2.5);
      e.angle = clamp((e.vx - P.vx) * 0.03, -0.3, 0.3);
      if (e.beam > 0) e.beam -= dt;
      if ((tailDone(e, dt) || e.shots >= 5 || e.age > 28) && e.st === 'hover' && !P.dead) { e.st = 'retreat'; return; }
      e.cd -= dt;
      if (e.st === 'scan') {
        e.tm -= dt;
        if (e.tm <= 0) {
          var Tz = 1.25 * telMul;
          e.lz = addZone({ x: pred(Tz), T: Tz, w: 3.4, h: 2.4, dmg: 12, src: 'drone', owner: e, kind: 'laser' });
          e.st = 'fire'; e.shots++;
        }
      } else if (e.st === 'fire') {
        var z = e.lz;
        if (!z || z.done || z.dead) {
          if (z && z.done) { e.beam = 0.25; e.bx = z.x; e.by = z.gy; e.bw = z.w * 0.5; }
          e.lz = null; e.st = 'hover'; e.cd = (3.1 + rnd()) * cdMul;
        }
      } else if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 16) { gate = GATE; e.st = 'scan'; e.tm = 0.8 * telMul; }
    }
    // Robocameriere: one-wheeled waiter in front of the bike; serves plates of powdered stew onto the marks (sticky)
    function aiRobocameriere(e, dt) {
      var td = e.def;
      e.dir = 1;
      follow(e, P.x + 7.5 + e.slot * 3.2 + sin(T * 1.4 + e.slot * 2) * 1.0, dt, max(td.maxV, P.vx + 8), td.acc);
      e.cd -= dt;
      if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 18 && !e.jump) {
        gate = GATE; e.cd = (3.7 + rnd()) * cdMul; e.throwT = 0.4;
        var Tz = 1.3 * telMul, n = D >= 7 ? 3 : 2, offs = [0, -3, 3];
        for (var k = 0; k < n; k++) addZone({ x: pred(Tz + k * 0.3) + offs[k], T: Tz + k * 0.3, w: 2.1, h: 1.9, dmg: 9, src: 'robocameriere', owner: e, kind: 'stew', tangle: 0.6, lob: { kind: 'plate', dur: 0.85, ox: -0.4, oy: 2.0, r: 0.3 } });
      }
    }
    // Cucù: a cuckoo clock on little wings; on the "hour" the bird dives three times in a row, each time at a fresh mark
    function aiCucu(e, dt) {
      flyTo(e, P.x + 6 + e.slot * 3.2 + sin(T * 0.7 + e.slot * 2) * 1.4, skyRef() + 6.0 + sin(T * 1.5 + e.slot) * 0.4, dt, 2.2);
      skyFloor(e, 2.6);
      e.dir = -1; e.angle = sin(T * 2 + e.slot) * 0.06; tailDone(e, dt);
      if (e.st === 'hover') {
        if ((e.tailT > 8 || e.hours >= 4 || e.age > 32) && !P.dead) { e.st = 'retreat'; return; }
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x) < 15) { gate = GATE + 2.6; e.st = 'dive'; e.dives = 0; e.hours++; e.lz = null; sfx('cuckoo'); }
      } else if (e.st === 'dive') {
        if (!e.lz || e.lz.done || e.lz.dead) {
          if (e.dives >= 3 || P.dead) { e.lz = null; e.st = 'hover'; e.cd = (3.4 + rnd()) * cdMul; return; }
          var Tz = (e.dives ? max(1.8, 1.8 * telMul) : 1.2 * telMul);         // one dodge per dive
          e.lz = addZone({ x: pred(Tz), T: Tz, w: 2.0, h: 2.3, dmg: 9, src: 'cucu', owner: e, kind: 'lunge', ix: -1, iy: 0.3 });
          e.dives++;
        }
      }
    }
    // Paradosso: the rider's own echo out of another moment. Keeps to the bike's speed behind or ahead of it, then lunges
    function aiParadosso(e, dt) {
      var td = e.def, off = e.ahead ? 8 : -6.5;
      if (e.st === 'approach') {
        follow(e, P.x + off, dt, max(td.maxV, P.vx + 12), td.acc);
        e.dir = e.ahead ? -1 : 1;
        e.cd -= dt;
        if (e.cd <= 0 && gate <= 0 && !P.dead && abs(e.x - P.x - off) < 3.5 && !e.jump) {
          gate = GATE;
          startLunge(e, 1.25 * telMul, 2.0, 13, 1.0, e.ahead ? -1 : 1);
          e.st = 'lunge';
        }
      } else {
        if (!lungeSteer(e, dt)) follow(e, P.x + off, dt, max(td.maxV, P.vx + 12), td.acc);
        if (!e.lz) { e.st = 'approach'; e.ahead = !e.ahead; e.cd = (2.2 + rnd()) * cdMul; }
      }
    }

    // ---- boss helpers (world 3)
    var GLAD_POS = [[1.3, 0.15], [-1.5, 0.95], [-1.7, -0.75]];      // Fede (lead), Speranza, Carità
    function planesOf(b) { return b.type === 'boss_gladiatori' ? clamp(b.phases - b.phase + 1, 1, 3) : 1; }
    function planeAt(b, i) { var n = planesOf(b), p = GLAD_POS[i] || GLAD_POS[0]; return { x: n === 1 && i === 0 ? 0 : p[0], y: p[1] }; }
    function planeFalls(b) {                               // one plane leaves the formation at every phase change
      var idx = planesOf(b), p0 = GLAD_POS[idx] || GLAD_POS[2];
      skyFx.push({ kind: 'fallplane', idx: idx, x: b.x + p0[0], y: b.y + p0[1], vx: max(P.vx, 4) * 0.8, vy: 1.5, rot: 0, w: -1.4, t: 0, dur: 3.2 });
      b.hw = idx >= 2 ? 2.6 : 1.6;
    }
    function freePlanes(b) {                               // the rust falls away: the three ghosts salute and fly into the sun
      for (var i = 0; i < 3; i++) {
        skyFx.push({ kind: 'freed', idx: i, x: b.x + GLAD_POS[i][0], y: b.y + GLAD_POS[i][1], vx: max(P.vx, 6) + 2 + i * 0.8, vy: 2.2 + i * 0.4, rot: 0, w: 0, t: -0.5 - i * 0.35, dur: 6 });
      }
    }
    function boltSrc(o, z) {                               // where a sky bolt comes from: the cloud, the Cuore, or the sky
      if (o && !o.dead) {
        if (o.type === 'boss_ammiraglio') return [o.x + 2.3, o.y + 5.4];
        return [o.x, o.y - 0.4];
      }
      return [z.x + 1, z.gy + 13];
    }
    function updateSkyFx(dt) {
      for (var i = skyFx.length - 1; i >= 0; i--) {
        var f = skyFx[i];
        f.t += dt;
        if (f.t >= f.dur) { skyFx.splice(i, 1); continue; }
        if (f.t < 0) continue;
        if (f.kind === 'fallplane') { f.vy -= 4 * dt; f.rot += f.w * dt; }
        else if (f.kind === 'echo') { f.vx = P.dead ? 0 : P.vx; var eg = ground(f.x, f.gy + 2); if (eg !== null) { f.gy = eg; f.y = eg; } }
        else { f.vx += 1.5 * dt; f.vy += 1.0 * dt; f.rot = sin(f.t * 5) * 0.25 * max(0, 1 - f.t * 0.6); }
        f.x += f.vx * dt; f.y += f.vy * dt;
      }
    }
    function updateEnemy(e, dt) {
      var td = e.def;
      if (e.slowT > 0) { e.slowT -= dt; dt *= 0.5; }        // hit by the Watchmaker's hands
      e.age += dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.contactCd > 0) e.contactCd -= dt;
      if (e.nearCd > 0) e.nearCd -= dt;
      if (e.throwT > 0) e.throwT -= dt;
      if (e.burn > 0) {
        e.burn -= dt;
        e.hp -= e.burnDps * dt;
        if (e.hp <= 0) { killEnemy(e, 'flamer'); return; }
      }
      if (e.st === 'retreat') {
        if (td.fly || e.air) { e.vy += (6 - e.vy) * min(1, 2 * dt); e.vx += (-6 - e.vx) * min(1, 2 * dt); e.x += e.vx * dt; e.y += e.vy * dt; e.dir = -1; }
        else if (!td.tower && !td.fixed) { e.vx += clamp((P.vx - 12) - e.vx, -14 * dt, 14 * dt); moveGround(e, dt); }
        return;
      }
      if (e.stun > 0) {
        e.stun -= dt;
        if (e.air || td.sky) { e.vx *= (1 - min(1, 1.5 * dt)); e.x += e.vx * dt; e.y -= 0.6 * dt; skyFloor(e, td.fly ? 1.0 : 0.3); }   // a stunned flyer stalls and sinks
        else if (!td.fly && !td.tower && !td.fixed) { e.vx *= (1 - min(1, 2.5 * dt)); moveGround(e, dt); }
        return;
      }
      if (td.life && e.st === 'approach') { e.life += dt; if (e.life > td.life && !e.lz && !(tether && tether.owner === e)) { e.st = 'retreat'; return; } }
      switch (e.type) {
        case 'predone': aiPredone(e, dt); break;
        case 'buggy': aiBuggy(e, dt); e.life += dt; if (e.life > td.life) e.st = 'retreat'; break;
        case 'arpione': aiArpione(e, dt); break;
        case 'kamikaze': aiKamikaze(e, dt); break;
        case 'cecchino': aiCecchino(e, dt); break;
        case 'gabbiano': aiGabbiano(e, dt); break;
        case 'cavaliere': aiCavaliere(e, dt); break;
        case 'vespa': aiVespa(e, dt); break;
        case 'motocarro': aiMotocarro(e, dt); break;
        case 'catapulta': aiCatapulta(e, dt); break;
        case 'scudiero': aiScudiero(e, dt); break;
        case 'zattera': aiZattera(e, dt); break;
        case 'tungtung': aiTung(e, dt); break;
        case 'talpa': aiTalpa(e, dt); break;
        case 'pipistrello': aiPipistrello(e, dt); break;
        case 'ragno': aiRagno(e, dt); break;
        case 'minatore': aiMinatore(e, dt); break;
        case 'spora': aiSpora(e, dt); break;
        case 'zeppelin': aiZeppelin(e, dt); break;
        case 'aquilone': aiAquilone(e, dt); break;
        case 'nembo': aiNembo(e, dt); break;
        case 'arpionista': aiArpionista(e, dt); break;
        case 'torretta': aiTorretta(e, dt); break;
        case 'paracadutista': aiParacadutista(e, dt); break;
        case 'automa': aiAutoma(e, dt); break;
        case 'bombarda': aiBombarda(e, dt); break;
        case 'drone': aiDrone(e, dt); break;
        case 'robocameriere': aiRobocameriere(e, dt); break;
        case 'cucu': aiCucu(e, dt); break;
        case 'paradosso': aiParadosso(e, dt); break;
        default: break;
      }
      if (e.dead) return;
      if (hidden(e) && e.st !== 'retreat') {             // the mole moves under the road: no obstacles down there
        e.x += e.vx * dt;
        var hg = ground(e.x, e.y + 4);
        if (hg !== null) e.y = hg;
        e.fall = 0; e.blocked = false;
        return;
      }
      if (!td.fly && !td.tower && !td.fixed && !e.air) {
        moveGround(e, dt);
        if (e.blocked && td.life) e.st = 'retreat';
        if (e.type !== 'cavaliere' && e.type !== 'kamikaze' && e.type !== 'scudiero' && e.type !== 'talpa' && e.type !== 'automa' && e.type !== 'paradosso' && abs(e.vx) > 0.5) e.dir = 1;
      }
    }

    // ---------------------------------------------------------------- boss AI
    // the warning time of a boss's attacks: the mode's, but never shorter than def.telMin (the two bonus bosses: always readable)
    function telOf(b) { return max(telMul, num(b && b.def && b.def.telMin, 0)); }
    // starts one attack, returns how long it lasts
    function runAtk(b, id) {
      var tm = telOf(b), ph = min(b.phase, b.def.phases || b.phase), i, n, Tz, base, dur = 1.5;
      switch (id) {
        // ---- Pescatore
        case 'net':
          Tz = 1.4 * tm;
          addZone({ x: pred(Tz), T: Tz, w: 2.8, h: 1.9, dmg: 6, src: b.type, owner: b, kind: 'net', tangle: 1.6, lob: { kind: 'net', dur: 0.95, ox: -1.2, oy: 3.6, r: 0.7 } });
          dur = Tz + 0.25; break;
        case 'barrels':
          Tz = 1.3 * tm; base = pred(Tz);
          for (i = 0; i < 3; i++) addZone({ x: base + (i - 1) * 3.4, T: Tz + i * 0.3, w: 2.4, h: 2.2, dmg: 12, src: b.type, owner: b, kind: 'blast', lob: { kind: 'barrel', dur: 0.95, ox: -2.2, oy: 2.6, r: 0.4 } });
          dur = Tz + 0.9; break;
        // ---- Re dei Rottami
        case 'slam':
          Tz = 1.35 * tm;
          b.ballZ = addZone({ x: pred(Tz), T: Tz, w: 3.2, h: 2.5, dmg: 20, src: b.type, owner: b, kind: 'slam', iy: 3 });
          if (ph >= 2) {
            addZone({ x: b.ballZ.x - 3.7, T: Tz + 0.45, w: 2.2, h: 0.9, dmg: 9, src: b.type, owner: b, kind: 'shock', iy: 3 });
            addZone({ x: b.ballZ.x + 3.7, T: Tz + 0.45, w: 2.2, h: 0.9, dmg: 9, src: b.type, owner: b, kind: 'shock', iy: 3 });
          }
          dur = Tz + 0.75; break;
        case 'rain':
          n = 3 + ph; Tz = 1.5 * tm; base = pred(Tz + 0.2);
          for (i = 0; i < n; i++) addZone({ x: base + (i - (n - 1) / 2) * 2.7 + (rnd() - 0.5) * 0.6, T: Tz + i * 0.13, w: 1.7, h: 2.6, dmg: 8, src: b.type, owner: b, kind: 'scrapfall', lob: { kind: 'scrapchunk', dur: 0.75, sky: true, drift: 3, g: 6, r: 0.4 } });
          dur = Tz + n * 0.13 + 0.3; break;
        case 'magnet':
          Tz = 1.75 * tm;
          b.ballZ = addZone({ x: pred(Tz) + 3.6, T: Tz, w: 3.2, h: 2.5, dmg: 20, src: b.type, owner: b, kind: 'slam', iy: 3 });
          dur = Tz + 0.7; break;
        // ---- Cavaliere Nero
        case 'joust':
        case 'charge':                                   // from the front or from behind, wherever he is
          startLunge(b, 1.3 * tm, 2.5, 18, 2.4, b.x > P.x ? -1 : 1, b.type);
          dur = 1.3 * tm + 0.5; break;
        case 'mace':
          Tz = 1.2 * tm;
          addZone({ x: pred(Tz), T: Tz, w: 2.3, h: 2.2, dmg: 12, src: b.type, owner: b, kind: 'blast', lob: { kind: 'mace', dur: 0.8, ox: 0, oy: 2.6, r: 0.35 } });
          addZone({ x: pred(Tz) - 3.2, T: Tz + 0.35, w: 2.0, h: 2.2, dmg: 10, src: b.type, owner: b, kind: 'blast', lob: { kind: 'mace', dur: 0.8, ox: 0, oy: 2.6, r: 0.3 } });
          dur = Tz + 0.6; break;
        // ---- Strega della Tempesta
        case 'bombs':
          n = 2 + ph; Tz = 1.25 * tm; base = pred(Tz + 0.25);
          for (i = 0; i < n; i++) addZone({ x: base + (i - (n - 1) / 2) * 3.0, T: Tz + i * 0.16, w: 2.4, h: 2.6, dmg: 13, src: b.type, owner: b, kind: 'blast', lob: { kind: 'bomb', dur: 0.85, ox: 0, oy: -1, r: 0.36 } });
          dur = Tz + n * 0.25 + 0.2; break;
        case 'gust':
          gust = { t: 0, tel: 1.0 * tm, dur: 1.0 * tm + 1.7, power: 6.5 + ph }; mgr.gust = gust;
          dur = gust.dur + 0.1; break;
        case 'dive':
          Tz = 1.3 * tm;
          b.lz = addZone({ x: pred(Tz), T: Tz, w: 2.7, h: 2.3, dmg: 16, src: b.type, owner: b, kind: 'lunge', ix: -3, iy: 2 });
          b.sx = b.x; b.sy = b.y; b.lT = 0.75;
          dur = Tz + 0.15; break;
        case 'lightning':
          Tz = 0.95 * tm; base = pred(Tz + 0.3);
          var order = [0, 1, -1, 2, -2];
          n = 3 + (D > 6 ? 1 : 0);
          for (i = 0; i < n; i++) addZone({ x: base + order[i] * 3.1, T: Tz + i * 0.32, w: 2.0, h: 12, dmg: 12, src: b.type, owner: b, kind: 'lightning' });
          dur = Tz + n * 0.32 + 0.1; break;
        // ---- Gigante
        case 'roll':
          n = ph >= 2 ? 4 : 3; Tz = 1.05 * tm;
          var hop = 0.72, mid = pred(Tz + hop), px0 = b.x - 0.5, py0 = b.y + 6.6;
          for (i = 0; i < n; i++) {
            var zx = mid + (1 - i) * 5.2, zz = addZone({ x: zx, T: Tz + i * hop, w: 2.8, h: 2.7, dmg: 20, src: b.type, owner: b, kind: 'stone', iy: 3, lob: { kind: 'megastone', dur: i === 0 ? Tz * 0.6 : hop, abs: true, x0: px0, y0: py0, r: 1.3, ty: 1.3, g: 22 } });
            px0 = zx; py0 = zz.gy + 1.3;
          }
          b.hasStone = false; b.stoneT = Tz + n * hop + 0.4;
          dur = Tz + n * hop; break;
        case 'stomp':
          Tz = 0.95 * tm; n = 5;
          for (i = 0; i < n; i++) addZone({ x: b.x - 3.4 * (i + 1), T: Tz + i * 0.27, w: 2.5, h: 0.9, dmg: 11, src: b.type, owner: b, kind: 'shock', iy: 3.5 });
          b.stompT = Tz;
          dur = Tz + n * 0.27; break;
        case 'rockfall':
          n = 5; Tz = 1.15 * tm; base = pred(Tz + 0.35);
          for (i = 0; i < n; i++) addZone({ x: base + (i - 2) * 2.8 + (rnd() - 0.5) * 0.8, T: Tz + ((i * 2) % 5) * 0.2, w: 2.0, h: 2.6, dmg: 14, src: b.type, owner: b, kind: 'rock', lob: { kind: 'rock', dur: 0.8, sky: true, drift: 1.5, g: 8, r: 0.55 } });
          dur = Tz + 1.1; break;
        // ---- Gran Corsaro
        case 'cannon':
          n = 1 + ph; Tz = 1.4 * tm; base = pred(Tz);
          var offs = [0, 3.6, -3.6, 7];
          for (i = 0; i < n; i++) addZone({ x: base + offs[i], T: Tz + i * 0.3, w: 2.4, h: 2.5, dmg: 15, src: b.type, owner: b, kind: 'blast', lob: { kind: 'cannonball', dur: 0.9, ox: i % 2 ? 2.5 : -3.5, oy: 5.4, r: 0.36 } });
          dur = Tz + n * 0.3 + 0.2; break;
        case 'molotov':                                  // one mark on the bike, the next two close the road behind it
          Tz = 1.35 * tm; base = pred(Tz);
          for (i = 0; i < 3; i++) addZone({ x: base - i * 3.5, T: Tz + i * 0.18, w: 2.2, h: 1.6, dmg: 8, src: b.type, owner: b, kind: 'fire', fire: i ? 1.1 : 0.28, lob: { kind: 'molotov', dur: 0.9, ox: -5, oy: 4.4, r: 0.22 } });
          dur = Tz + 0.8; break;
        case 'flames':                                   // a line of fire runs over the road, faster than the bike: one dodge
          Tz = 1.25 * tm; base = pred(Tz) - 4;
          for (i = 0; i < 4; i++) addZone({ x: base + i * 4.2, T: Tz + i * 0.12, w: 2.1, h: 1.4, dmg: 9, src: b.type, owner: b, kind: 'fire', fire: 0.18, lob: { kind: 'molotov', dur: 0.8, ox: -6.5, oy: 2.2, r: 0.22 } });
          dur = Tz + 0.8; break;
        case 'harpoon':
          b.aimT = 1.6 * tm;                             // the sight follows the bike, locks, then the harpoon flies: dodge it
          var hz = addZone({ x: pred(b.aimT), T: b.aimT, w: 2.0, h: 2.6, dmg: 4, src: b.type, owner: b, kind: 'hook', ix: 1 });
          hz.lock = 0.7 * tm;
          dur = b.aimT + 0.5; break;
        case 'escort':
          n = 0;
          for (i = 0; i < list.length; i++) if (!list[i].dead && !list[i].boss) n++;
          if (n < 3) { spawnEnemy('predone', P.x, 0); spawnEnemy('predone', P.x, 1); }
          dur = 0.8; break;
        case 'mines':                                    // rolling sea mines, one after the other (they can be shot)
          dur = runDef(b, { k: 'roller', T: 0.95, n: 2, gap: 1.95, rel: 7.5, r: 0.6, skin: 'mine', dmg: 14 }, ph); break;
        // ---- Treno Fantasma (world 2)
        case 'steam':                                    // the safety valves blow: jets of steam on the road
          n = ph >= 2 ? 3 : 2; Tz = 1.3 * tm; base = pred(Tz);
          for (i = 0; i < n; i++) addZone({ x: base + (i - (n - 1) / 2) * 3.6, T: Tz + i * 0.13, w: 2.6, h: 2.8, dmg: 11, src: b.type, owner: b, kind: 'steam', iy: 1.5 });
          b.steamT = Tz + n * 0.13; dur = Tz + n * 0.13 + 0.2; break;
        case 'coal':                                     // the stoker shovels glowing coal over the tender
          n = 2 + ph; Tz = 1.25 * tm; base = pred(Tz + 0.2);
          for (i = 0; i < n; i++) addZone({ x: base + (i - (n - 1) / 2) * 3.0 + (rnd() - 0.5) * 0.5, T: Tz + i * 0.15, w: 2.2, h: 2.4, dmg: 10, src: b.type, owner: b, kind: 'blast', lob: { kind: 'coal', dur: 0.9, ox: -b.hw + 1.4, oy: 3.6, r: 0.3 } });
          b.shovelT = 0.6; dur = Tz + n * 0.24 + 0.2; break;
        case 'wagon':                                    // a runaway wagon rolls in from behind on the old rails
          Tz = 1.6 * tm; base = pred(Tz);
          var wz = addZone({ x: base, T: Tz, w: 3.0, h: 1.8, dmg: 14, src: b.type, owner: b, kind: 'wagon', ix: 4, iy: 2, lob: { kind: 'wagon', dur: Tz - 0.02, abs: true, x0: P.x - 34, y0: 0, g: 0, r: 1.0, ty: 0.72 } });
          wz.lob.y0 = wz.gy + 0.72;
          b.whistle = 0.9; dur = Tz + 0.3; break;
        // ---- Elefante di Ferro (world 2)
        case 'quake':                                    // it stamps: shock waves run back along the floor
          n = ph >= 2 ? 6 : 5; Tz = 0.95 * tm;
          for (i = 0; i < n; i++) addZone({ x: b.x - b.hw - 1.0 - 3.3 * i, T: Tz + i * 0.26, w: 2.4, h: 0.9, dmg: 11, src: b.type, owner: b, kind: 'shock', iy: 3.5 });
          b.stompT = Tz; dur = Tz + n * 0.26; break;
        case 'tusk':                                     // lowers the tusks and charges back at the bike
          startLunge(b, 1.3 * tm, 2.8, 17, b.hw + 0.6, b.x > P.x ? -1 : 1, b.type);
          dur = 1.3 * tm + 0.6; break;
        case 'bones':                                    // trumpets: old bones rain from the vault
          n = 4 + ph; Tz = 1.15 * tm; base = pred(Tz + 0.3);
          for (i = 0; i < n; i++) addZone({ x: base + (i - (n - 1) / 2) * 2.7 + (rnd() - 0.5) * 0.6, T: Tz + ((i * 2) % n) * 0.2, w: 1.9, h: 2.6, dmg: 12, src: b.type, owner: b, kind: 'bone', lob: { kind: 'bone', dur: 0.8, sky: true, drift: 1, g: 8, r: 0.5 } });
          b.trumpetT = 0.9; dur = Tz + n * 0.2 + 0.2; break;
        // ---- Regina della Ruggine (world 2)
        case 'echo':                                     // she sings into the Oracle's echo: rings run along the floor
          n = 4 + (ph >= 3 ? 1 : 0); Tz = 1.0 * tm;
          for (i = 0; i < n; i++) {
            addZone({ x: b.x - 2.4 - 3.3 * i, T: Tz + i * 0.27, w: 2.4, h: 1.0, dmg: 10, src: b.type, owner: b, kind: 'echo', iy: 3 });
            if (i < 2) addZone({ x: b.x + 2.4 + 3.3 * i, T: Tz + i * 0.27, w: 2.4, h: 1.0, dmg: 10, src: b.type, owner: b, kind: 'echo', iy: 3 });
          }
          b.singT = Tz + n * 0.27; dur = Tz + n * 0.27 + 0.1; break;
        case 'spores':                                   // rust spores rain down and hang in the air
          n = 2 + ph; Tz = 1.2 * tm; base = pred(Tz + 0.25);
          for (i = 0; i < n; i++) addZone({ x: base + (i - (n - 1) / 2) * 3.2, T: Tz + i * 0.16, w: 2.4, h: 2.6, dmg: 7, src: b.type, owner: b, kind: 'spore', lob: { kind: 'sporeball', dur: 0.85, ox: 0, oy: -0.4, r: 0.36 } });
          dur = Tz + n * 0.25 + 0.2; break;
        case 'bats':                                     // calls her children: three rust bats
          n = 0;
          for (i = 0; i < list.length; i++) if (!list[i].dead && list[i].type === 'pipistrello') n++;
          for (i = 0; i < 3 - n; i++) {
            if (activeCount() >= maxActive) break;
            var bt = spawnEnemy('pipistrello', b.x - 1, i);
            bt.x = b.x - 0.6 - i * 1.4; bt.y = b.y + 0.4; bt.cd = 1.0 + i * 0.45;
          }
          b.callT = 0.9; dur = 1.0; break;
        // ---- Gabbiere dell'Arca (world 3)
        case 'glare':                                    // the spyglass catches the sun: a burning beam onto the mark
          n = ph >= 2 ? 2 : 1; Tz = 1.3 * tm;
          for (i = 0; i < n; i++) addZone({ x: pred(Tz + i * 0.55) + (i ? -2.8 : 0), T: Tz + i * 0.55, w: 3.0, h: 2.6, dmg: 12, src: b.type, owner: b, kind: 'glare' });
          dur = Tz + n * 0.55 + 0.1; break;
        case 'anchors':                                  // anchors on chains drop from the crane arm
          n = 1 + ph; Tz = 1.3 * tm;
          var aoff = [0, -3.3, 3.3];
          for (i = 0; i < n; i++) addZone({ x: pred(Tz + i * 0.28) + aoff[i], T: Tz + i * 0.28, w: 2.2, h: 2.6, dmg: 13, src: b.type, owner: b, kind: 'slam', iy: 2, lob: { kind: 'anchor', dur: 0.85, ox: -3.1, oy: 4.2, r: 0.5 } });
          dur = Tz + n * 0.28 + 0.2; break;
        case 'chainnet':                                 // a chain net flung over the road: caught = slowed down
          Tz = 1.4 * tm;
          addZone({ x: pred(Tz), T: Tz, w: 2.8, h: 2.0, dmg: 6, src: b.type, owner: b, kind: 'net', tangle: 1.4, lob: { kind: 'chainnet', dur: 1.0, ox: 1.2, oy: 3.2, r: 0.7 } });
          if (ph >= 2) addZone({ x: pred(Tz + 0.5) - 3.2, T: Tz + 0.5, w: 2.4, h: 2.0, dmg: 6, src: b.type, owner: b, kind: 'net', tangle: 1.2, lob: { kind: 'chainnet', dur: 1.0, ox: 1.2, oy: 3.2, r: 0.6 } });
          dur = Tz + 0.6; break;
        case 'gulls':                                    // whistles up the mechanical gulls of the harbour
          n = 0;
          for (i = 0; i < list.length; i++) if (!list[i].dead && list[i].type === 'gabbiano') n++;
          for (i = 0; i < 2 - n; i++) {
            if (activeCount() >= maxActive) break;
            var gl = spawnEnemy('gabbiano', b.x - 1, i);
            gl.x = b.x - 1 - i * 1.4; gl.y = b.y + 7 + i * 0.5; gl.cd = 1.3 + i * 0.6;
          }
          b.whistleT = 1.0; dur = 1.0; break;
        // ---- Fede, Speranza e Carità (world 3): three ghost biplanes, one HP bar
        case 'strafe':                                   // the formation strafes the road: a long marked stretch
          n = ph >= 2 ? 2 : 1; Tz = 1.25 * tm;
          for (i = 0; i < n; i++) addZone({ x: pred(Tz + i * 0.65) + (i ? -4.4 : 0), T: Tz + i * 0.65, w: 4.6, h: 2.4, dmg: 10, src: b.type, owner: b, kind: 'strafe' });
          b.strafeT = Tz + n * 0.65; dur = Tz + n * 0.65; break;
        case 'bombs3':                                   // every plane still flying drops its bomb on its own mark
          n = planesOf(b) + (ph >= 3 ? 1 : 0); Tz = 1.3 * tm;
          var boff = [0, -3.4, 3.4, -6.8];
          for (i = 0; i < n; i++) {
            var pl = planeAt(b, i % planesOf(b));
            addZone({ x: pred(Tz + i * 0.3) + boff[i], T: Tz + i * 0.3, w: 2.4, h: 2.5, dmg: 12, src: b.type, owner: b, kind: 'blast', lob: { kind: 'gbomb', dur: 0.85, ox: pl.x, oy: pl.y - 0.45, r: 0.28, g: 12 } });
          }
          dur = Tz + n * 0.3 + 0.2; break;
        case 'loop':                                     // a loop, then the formation dives onto the mark
          Tz = 1.4 * tm;
          b.lz = addZone({ x: pred(Tz), T: Tz, w: 2.8, h: 2.4, dmg: 15, src: b.type, owner: b, kind: 'lunge', ix: -3, iy: 2 });
          b.sx = b.x; b.sy = b.y; b.lT = 0.75;
          dur = Tz + 0.2; break;
        // ---- Ammiraglio dell'Arca (world 3, final)
        case 'broadside':                                // the deck cannons fire a broadside over the bike
          n = 2 + min(2, ph - 1); Tz = 1.35 * tm;
          var soff = [0, -3.5, 3.5, -7];
          for (i = 0; i < n; i++) addZone({ x: pred(Tz + i * 0.3) + soff[i], T: Tz + i * 0.3, w: 2.5, h: 2.5, dmg: 13, src: b.type, owner: b, kind: 'blast', lob: { kind: 'shell', dur: 0.9, ox: i % 2 ? 2.6 : -2.4, oy: 5.2, r: 0.3 } });
          b.fireT = Tz * 0.5; dur = Tz + n * 0.3 + 0.2; break;
        case 'paras':                                    // "all'arrembaggio": paratroopers jump from the bridge
          n = 0;
          for (i = 0; i < list.length; i++) if (!list[i].dead && list[i].type === 'paracadutista') n++;
          for (i = 0; i < 2 - n; i++) {
            if (activeCount() >= maxActive) break;
            var pa = spawnEnemy('paracadutista', P.x + 16 + i * 5, i);
            pa.y = max(pa.y, b.y + 9); pa.cd = 0.9 + i * 0.8;
          }
          b.callT = 1.0; dur = 1.1; break;
        case 'zepp':                                     // a zeppelin casts off from the Arca
          n = 0;
          for (i = 0; i < list.length; i++) if (!list[i].dead && list[i].type === 'zeppelin') n++;
          if (n < 1 && activeCount() < maxActive) { var zp = spawnEnemy('zeppelin', b.x + 2, 0); zp.y = b.y + 10; zp.cd = 1.6; }
          b.callT = 1.0; dur = 1.1; break;
        case 'storm':                                    // the Cuore discharges: bolts on the marks
          n = 3 + (ph >= 4 ? 1 : 0); Tz = 1.1 * tm;
          var lof = [0, 3.4, -3.4, 6.8];
          for (i = 0; i < n; i++) addZone({ x: pred(Tz + i * 0.32) + lof[i], T: Tz + i * 0.32, w: 2.0, h: 12, dmg: 12, src: b.type, owner: b, kind: 'skybolt' });
          b.coreT = Tz + n * 0.32; dur = Tz + n * 0.32 + 0.1; break;
        case 'pulse':                                    // a low-gravity pulse: rings run back along the deck and toss the bike up
          n = 5; Tz = 1.0 * tm;
          for (i = 0; i < n; i++) addZone({ x: b.x - b.hw - 1.0 - 3.3 * i, T: Tz + i * 0.26, w: 2.4, h: 1.0, dmg: 10, src: b.type, owner: b, kind: 'pulse', iy: 4 });
          b.pulseT = Tz + n * 0.26; dur = Tz + n * 0.26 + 0.1; break;
        case 'tilt':                                     // the Arca tilts: everything on deck rains down, the deck slides back
          n = 5 + (D > 6 ? 1 : 0); Tz = 1.2 * tm; base = pred(Tz + 0.3);
          for (i = 0; i < n; i++) addZone({ x: base + (i - (n - 1) / 2) * 2.8 + (rnd() - 0.5) * 0.6, T: Tz + ((i * 2) % n) * 0.2, w: 1.9, h: 2.6, dmg: 12, src: b.type, owner: b, kind: 'scrapfall', lob: { kind: 'crate', dur: 0.8, sky: true, drift: -2, g: 8, r: 0.45 } });
          b.tiltT = Tz + n * 0.2 + 0.6; dur = Tz + n * 0.2 + 0.3; break;
        // ---- hand-written variants of the world 4 update
        case 'feintjoust':                               // a false mark first, then the real charge with its full warning
          var Tf = 1.15 * tm;
          addZone({ x: pred(Tf), T: Tf, w: 2.5, h: 1.9, dmg: 18, src: b.type, owner: b, kind: 'slam' }).feint = 0.45;
          later(Tf - 0.45, function () { startLunge(b, 1.15 * tm, 2.5, 18, 2.4, b.x > P.x ? -1 : 1, b.type); });
          dur = Tf - 0.45 + 1.15 * tm + 0.5; break;
        case 'bram':                                     // the Basilisco rams back at the bike
          startLunge(b, 1.3 * tm, 3.0, 15, b.hw + 0.7, -1, b.type); b.stompT = 1.3 * tm;
          dur = 1.3 * tm + 0.6; break;
        case 'fullbrake':                                // Aaron: "Vollbremsung!" - the car brakes right in front of the bike
          startLunge(b, 1.3 * tm, 2.6, 13, b.hw + 0.6, -1, b.type); b.brakeT = 1.3 * tm;
          dur = 1.3 * tm + 0.6; break;
        case 'bite':                                     // the mouse snaps at the mark; a miss shows the L plate on its back
          startLunge(b, 1.3 * tm, 2.8, 15, b.hw + 0.7, -1, b.type);
          var bz = b.lz;
          later(1.3 * tm - 0.3, function () { b.biteT = 0.45; });
          later(1.3 * tm + 0.05, function () { if (!bz.hit) { b.counterT = max(b.counterT, 1.8); emit('bossCounter', { boss: b, sec: 1.8 }); } });
          dur = 1.3 * tm + 0.7; break;
        case 'dig':                                      // digs in, follows the bike under the road and pops up at the mark
          Tz = 2.0 * tm; b.digT = 0.6;
          b.lz = addZone({ x: pred(Tz), T: Tz, w: 3.0, h: 2.6, dmg: 14, src: b.type, owner: b, kind: 'drill', iy: 2.5 });
          b.lz.lock = 0.9 * tm; b.ldir = -1; b.lreach = 0; b.lT = 0.8 * tm;
          boom(b.x, b.y + 0.4, 1.8, 'dust'); b.under = true;
          later(Tz - 0.05, function () { b.under = false; b.digT = 0.6; b.contactCd = 1.4; });
          dur = Tz + 0.9; break;
        case 'articlegate': dur = articleGate(b, ph); break;
        case 'tailwhip':                                 // the bare tail sweeps the road: jump the rings
          later(max(0, ATK.tailwhip.T * tm - 0.2), function () { b.whipT = 0.6; });
          dur = runDef(b, ATK.tailwhip, ph); break;
        case 'echoboss': dur = callEcho(b, ph); break;
        case 'echoboss2':
          dur = callEcho(b, ph);
          later(2.1, function () { callEcho(b, ph); });
          dur = max(dur, 2.1) + 2.0; break;
        case 'timepulse':                                // the clock runs slow, next time fast: everything hostile follows it
          b.pulseT = 1.4; b.pulseN = (b.pulseN || 0) + 1;
          var pk = b.pulseN % 2 ? 0.6 : 1.28;
          later(0.7, function () { pace = pk; paceT = pk < 1 ? 4.6 : 3.4; boom(b.x, b.y + 6.6, 7, 'ring'); emit('timePulse', { k: pk, sec: paceT }); /* holds until the blow has landed */ });
          // first the new time is felt, then one marked blow: a sight in slow time, the bells in fast time
          later(pk < 1 ? 1.0 : 1.5, function () { runDef(b, single(ATK[pk < 1 ? 'glyphhunt' : 'chimes']), ph); });
          dur = pk < 1 ? 1.0 + ATK.glyphhunt.T * tm + 0.4 : 1.5 + ATK.chimes.T * tm + 0.4; break;
        case 'midnight':                                 // twelve strikes: the bells come down one after the other
          var moff = [0, 4.6, -4.6, 4.6, -4.6], strike = function (k) {
            return function () {
              b.strikes = k + 1; sfx('chime');
              zoneOf(b, ATK.chimes, pred(1.6 * tm) + moff[k % 5], 1.6 * tm);      // every fifth stroke is meant for the bike
            };
          };
          b.strikes = 0; b.chimeT = 8.4;
          for (i = 0; i < 12; i++) later(0.6 + i * 0.6, strike(i));
          later(9.0, function () { b.strikes = 0; });
          dur = 9.1; break;
        default: dur = ATK[id] ? runDef(b, ATK[id], ph) : 0.5; break;
      }
      return dur;
    }
    // ---------------------------------------------------------------- attack variants (data: ATK), see the table above
    function pn(v, ph) { return typeof v === 'number' ? v : (v && v.length ? v[min(ph, v.length) - 1] : 1); }
    function later(delay, fn) { queue.push({ t: delay, f: fn }); }      // hostile time; forgotten at a phase change
    function updateQueue(dt) {
      for (var i = 0; i < queue.length; i++) {
        var q = queue[i];
        q.t -= dt;
        if (q.t <= 0) { queue.splice(i, 1); i--; if (!P.dead) q.f(); if (!boss) { queue.length = 0; return; } }
      }
    }
    function zoneOf(b, d, x, T) {
      return addZone({ x: x, T: T, w: d.w, h: d.h, dmg: d.dmg, src: b.type, owner: b, kind: d.kind, ix: d.ix, iy: d.iy, tangle: d.tangle, fire: d.fire, lob: d.lob || null });
    }
    function runDef(b, d, ph, org) {
      var tm = telOf(b), n = pn(d.n === undefined ? 1 : d.n, ph), Tz = d.T * tm, gap = d.gap || 0, i, k, z, base, o = org || b, dur = 1.2;
      var nose = org ? org.x - 1.5 : b.x - (b.def.fly ? 1 : b.hw);
      switch (d.k) {
        case 'volley':
          base = pred(Tz + gap * (n - 1) * 0.4);
          for (i = 0; i < n; i++) {
            k = d.ord === 'lr' ? i - (n - 1) / 2 : (d.ord === 'rl' ? (n - 1) / 2 - i : (i % 2 ? 1 : -1) * ceil(i / 2));
            z = zoneOf(b, d, base + k * d.sp, Tz + i * gap); z.bm = d;
          }
          dur = Tz + n * gap + 0.2; break;
        case 'wall':
          base = pred(Tz); k = floor((n - 1) / 2) + (rnd() < 0.5 ? 1 : (n % 2 ? -1 : 0));
          for (i = 0; i < n; i++) if (i !== k) zoneOf(b, d, base + (i - (n - 1) / 2) * d.sp, Tz);
          addZone({ x: base + (k - (n - 1) / 2) * d.sp, T: Tz, w: d.sp * 2 - d.w - 0.9, h: 0.01, dmg: 0, src: b.type, owner: b, kind: 'safe' });
          dur = Tz + 0.35; break;
        case 'mines':
          var fu = d.fuse * tm;
          base = pred(Tz + fu);
          for (i = 0; i < n; i++) {
            z = zoneOf(b, d, base + (i - (n - 1) / 2) * d.sp, Tz + fu + i * gap);
            z.early = fu; z.skin = d.skin; z.lob = { kind: d.lob.kind, dur: Tz * 0.8, ox: d.lob.ox, oy: d.lob.oy, r: d.lob.r };
          }
          dur = Tz + fu + n * gap; break;
        case 'feint':
          var Ta = d.Ta * tm, Tb = max(d.T * tm, 0.7), cut = 0.45;
          z = zoneOf(b, d, pred(Ta), Ta); z.lob = null; z.feint = cut;
          if (d.ball) b.ballZ = z;
          later(Ta - cut, function () { var z2 = zoneOf(b, d, pred(Tb), Tb); if (d.ball) b.ballZ = z2; });
          dur = Ta - cut + Tb + 0.45; break;
        case 'homing':
          for (i = 0; i < n; i++) {
            z = zoneOf(b, d, pred(Tz + i * gap), Tz + i * gap);
            z.lock = max(d.lock * tm, d.lob ? d.lob.dur + 0.03 : 0.5); z.bm = d;
          }
          dur = Tz + (n - 1) * gap + 0.25; break;
        case 'roller':
          for (i = 0; i < n; i++) rollers.push({ x: nose, y: o.y, own: o, off: nose - o.x, vx: 0, r: d.r, skin: d.skin, dmg: d.dmg, rel: d.rel, src: b.type, wait: Tz + i * gap, T: Tz, t: 0, rot: 0, hp: 24 * hpMul, done: false, dead: false });
          dur = Tz + (n - 1) * gap + 0.9; break;
        case 'wave':
          base = pred(Tz) + (nose - P.x) - 1;                  // where its nose will be when the first ring starts
          for (i = 0; i < n; i++) zoneOf(b, d, base - i * d.step, Tz + i * gap);
          dur = Tz + n * gap + 0.1;
          if (d.back) {
            later(n * gap + 1.8, function () { runDef(b, { k: 'volley', ord: 'lr', T: d.bT || d.T, n: n - 1, sp: d.bsp || d.step - 0.5, gap: gap * 0.6, w: d.bw || d.w, h: d.h, dmg: d.dmg, kind: d.kind, iy: d.iy, fire: d.fire }, ph); });
            dur = n * gap + 1.8 + Tz + (n - 1) * gap + 0.1;
          }
          break;
        case 'summon':
          k = 0;
          for (i = 0; i < list.length; i++) if (!list[i].dead && list[i].type === d.type) k++;
          for (i = 0; i < n - k; i++) {
            if (activeCount() >= maxActive) break;
            var su = spawnEnemy(d.type, b.x - b.hw - 1 - i * 2.5, i);
            if (d.up) su.y = b.y + d.up;
            su.cd = 1.0 + i * 0.9;
          }
          dur = d.dur || 1; break;
        case 'combo':
          i = d.one ? runDef(b, single(ATK[d.a]), ph) : runAtk(b, d.a);   // one: a single roller, so the second half keeps its distance
          later(d.dt, function () { runAtk(b, d.b); });
          dur = max(i, d.dt + atkLen(d.b, ph)); break;
        default: break;
      }
      if (d.fl) b[d.fl] = max(b[d.fl] || 0, d.k === 'roller' ? Tz : (d.k === 'summon' ? 0.9 : dur - 0.2));
      return dur;
    }
    function single(d) { var o = {}, k; for (k in d) o[k] = d[k]; o.n = 1; return o; }
    // how long the second half of a combo lasts (an estimate is enough: the boss only has to wait for it)
    function atkLen(id, ph) {
      var d = ATK[id], n;
      if (d) { n = pn(d.n === undefined ? 1 : d.n, ph); return d.T * telMul + n * (d.gap || 0) + 0.3; }
      return 1.3 * telMul + 1.0;
    }
    function callEcho(b, ph) {
      var ec = ECHOES[(b.echoN || 0) % ECHOES.length];
      b.echoN = (b.echoN || 0) + 1; b.callT = 0.9;
      var gh = { kind: 'echo', type: ec.type, s: ec.s, x: P.x + 9.5, y: P.gy, gy: P.gy, vx: P.vx, vy: 0, t: 0, dur: 9 };
      skyFx.push(gh);
      var du = runDef(b, ec.d, ph, gh);
      gh.dur = (ec.d.k === 'roller' ? ec.d.T * telMul + ec.d.gap * ec.d.n : du) + 0.6;
      boom(gh.x, gh.gy + 2, 2.4, 'ring');
      return du;
    }
    // shuffled bag per phase: every attack of the phase comes up, never the same one twice in a row
    function chooseAtk(b) {
      var ph = min(b.phase, b.def.phases || b.phase), pool = b.def.attacks[ph - 1], i, k;
      if (!b.bag || b.bagPh !== ph || !b.bag.length) {
        b.bagPh = ph; b.bag = pool.slice();
        for (i = b.bag.length - 1; i > 0; i--) { k = floor(rnd() * (i + 1)) % (i + 1); var tmp = b.bag[i]; b.bag[i] = b.bag[k]; b.bag[k] = tmp; }
      }
      for (k = b.bag.length - 1; k > 0 && b.bag[k] === b.lastAtk; k--) { /* next one */ }
      if (b.bag[k] === b.lastAtk && pool.length > 1) {      // only the last one is left in the bag: take another
        do { i = floor(rnd() * pool.length) % pool.length; } while (pool[i] === b.lastAtk);
        b.nextId = pool[i];
      } else b.nextId = b.bag.splice(k, 1)[0];
    }
    function bossAttack(b, id) {
      var dur = runAtk(b, id);
      b.lastAtk = id; b.nextId = null; b.sinceSig++; b.sigWait = 0;
      b.atk = { id: id, t: 0, dur: dur };
      b.st = 'atk';
      emit('bossAttack', { boss: b, id: id });
    }

    // ---------------------------------------------------------------- dodge moments ("SCHIVA!")
    // One big blow that follows the bike: only the dodge's i-frames answer it. 0 = not due, 1 = go, 2 = due, but wait
    // (dodge cooling down, bike in the air / just hit / in a net or on a rope, a word duel about to open).
    function sigReady(b) {
      var s = st(), d = s && s.dodge;
      if (!b.def.sig || !d || typeof sim.dodgeHit !== 'function' || sigCd > 0 || b.sinceSig < 2 || b.phase < (b.def.sigFrom || 1)) return 0;
      if (!d.ready || pendingQuiz >= 0 || invuln > 0 || tether || tangle > 0 || gust || P.h > 2.5 || rollers.length || P.vx < -1) return 2;
      for (var i = 0; i < zones.length; i++) if (!zones[i].done && !zones[i].dead && zones[i].dmg > 0 && abs(pred(zones[i].t) - zones[i].x) < 5) return 2;
      return 1;
    }
    function startSig(b) {
      var id = b.def.sig, mode = mgr.mode, soft = mode === 'facile' || mode === 'normale';
      var T0 = clamp(1.3 * telMul, soft ? 0.95 : 0.75, 1.3) * max(1, hk);
      sigCd = mode === 'ultra' ? 5 : num(b.def.sigGap, 7);
      b.sinceSig = 0; b.sigWait = 0; b.nextId = null;
      b.sig = { id: id, t: T0, T: T0, now: false, rec: 0, press: 9, act: false, grace: 0.1, fx: SIG[id], x0: b.x - (b.def.fly ? 0 : b.hw), y0: b.y + (b.y0 + b.y1) * 0.55, z: null };
      b.atk = { id: id, t: 0, dur: T0 + 0.5, sig: true };
      b.st = 'atk';
      gate = max(gate, T0 + 0.6);                          // the gang holds its fire meanwhile
      if (b.sig.fx.fx === 'ram' || b.sig.fx.fx === 'dive') {
        b.lz = b.sig.z = { x: pred(T0), gy: P.gy, t: T0, T: T0, done: false, dead: false, kind: 'sig', h: 2 };
        b.ldir = b.x > P.x ? -1 : 1; b.lreach = 0; b.lT = min(0.62, T0 * 0.5); b.sx = b.x; b.sy = b.y;
      }
      mgr.dodgeCue = { t: T0 / hk, attack: id, T: T0 / hk, boss: b.type };      // t counts down in real seconds
      emit('dodgeCue', { phase: 'warn', boss: b, t: T0 / hk, lead: SIG_NOW, attack: id });
    }
    function endSig(b, ok, perfect, cancelled) {
      var s = b.sig;
      if (!s) return;
      b.sig = null; mgr.dodgeCue = null;
      if (s.z) s.z.done = true;
      var ev = { phase: 'end', ok: !!ok, perfect: !!perfect, boss: b, attack: s.id, window: COUNTER_T };
      if (cancelled) ev.cancelled = true;
      emit('dodgeCue', ev);
    }
    function updateSig(b, dt, rdt) {
      var s = b.sig, sst = st(), d = sst && sst.dodge;
      if (!s) return;
      if (P.dead) { endSig(b, false, false, true); return; }
      s.t -= dt;
      var left = s.t / hk;
      if (s.z) { s.z.t = max(s.t, 0); s.z.x = P.x + P.vx * max(0, left); s.z.gy = P.gy; }
      if (mgr.dodgeCue) mgr.dodgeCue.t = max(0, left);
      if (!s.now && left <= SIG_NOW) {
        s.now = true;
        if (s.fx.fx === 'bite') b.biteT = 0.45;
        emit('dodgeCue', { phase: 'now', boss: b, t: max(0, left), attack: s.id });
      }
      if (d && d.active) { if (!s.act) s.press = left; s.act = true; s.rec = 0.1; } else { s.act = false; s.rec -= rdt; }
      if (s.t > 0) return;
      var fury = furyOn(), ok = fury || s.act || s.rec > 0;
      if (!ok && s.grace > 0) { s.grace -= rdt; return; }  // a press a blink too late still counts
      if (ok) {
        if (d && d.active) sim.dodgeHit(b.type, P.x, P.y + 0.3);   // the dodge's own reward (perfect dodge, boost)
        invuln = max(invuln, 0.3);
        b.counterT = COUNTER_T;
        emit('bossCounter', { boss: b, sec: COUNTER_T });
      } else { sigHurt(b); sigCd = max(sigCd, mgr.mode === 'ultra' ? 6 : 12); }   // a missed one buys a longer pause
      sigImpactFx(b, s, ok);
      endSig(b, ok, ok && !fury && s.press <= 0.22, false);
    }
    // a missed dodge moment: a share of hpMax, only half of the armour counts, never from full to zero
    function sigHurt(b) {
      if (sim.lid && sim.lid(P.x, P.y + 0.6)) { invuln = BOSS_IFRAME; return; }
      var s = st(), hm = num(s.hpMax, 100), ar = clamp(num(s.armorReduce, 0), 0, 0.9), fr = SIG_DMG[mgr.mode] || SIG_DMG.normale;
      var raw = hm * fr * (1 - ar * 0.5) / (1 - ar);
      // on facile / normale a missed moment never finishes the bike: it takes at most 60 % of what is left
      if (mgr.mode === 'facile' || mgr.mode === 'normale') raw = min(raw, max(0, num(s.hp, hm)) * 0.6 / (1 - ar));
      invuln = BOSS_IFRAME;
      if (typeof sim.hit === 'function') sim.hit(P.x, P.y + 0.15, 0, 0, raw, b.type);
      push(-min(4, max(0, P.vx) * 0.4), 2);
      emit('playerHit', { dmg: raw * (1 - ar), source: b.type, x: P.x, y: P.y + 0.3, sig: true });
      say(pick(TAUNTS.hit));
    }
    function sigImpactFx(b, s, ok) {
      var f = s.fx.fx, x = P.x, y = P.gy;
      if (f === 'drop') { boom(x, y + 0.3, 2.6, 'dust'); scatter(x, y + 0.3, 7, '#b98a4a', 9); }
      else if (f === 'bolt') { for (var i = -1; i < 2; i++) addBolt(x + 2 + i, y + 17, x + i * 0.5, y, i ? s.fx.col : '#ffffff', 0.32); boom(x, y + 0.4, 2, 'spark'); }
      else if (f === 'beam') { boom(x, y + 0.5, 2.0, 'fire'); boom(x + 1.6, y + 0.4, 1.2, 'spark'); }
      else if (f === 'wave') { boom(x, y + 0.5, 2.6, 'ring'); boom(x - 0.6, y + 0.3, 1.6, 'dust'); }
      else boom(x, y + 0.6, 1.6, 'spark');
      emit('explode', { x: x, y: y + 0.5, harmless: ok, enemy: true, big: true, slam: true });
    }
    // everything a boss has going besides its zones: called at a phase change, when it rises again and when it falls
    function clearBossExtras(b) {
      endSig(b, false, false, true);
      queue.length = 0;
      for (var i = 0; i < rollers.length; i++) { rollers[i].dead = true; boom(rollers[i].x, rollers[i].y + rollers[i].r, 0.8, 'dust'); }
      for (i = 0; i < skyFx.length; i++) if (skyFx[i].kind === 'echo') skyFx[i].dur = min(skyFx[i].dur, skyFx[i].t + 0.3);
      if (pace !== 1) emit('timePulse', { k: 1, sec: 0 });
      pace = 1; paceT = 0;
      b.counterT = 0; b.strikes = 0; b.nextId = null; b.bag = null; b.under = false;
      for (i = 0; i < TIMERS.length; i++) b[TIMERS[i]] = 0;
    }

    // ---------------------------------------------------------------- rolling obstacles
    function breakRoller(r, shot) {
      r.dead = true;
      boom(r.x, r.y + r.r, r.r * 1.6, r.skin === 'keg' ? 'fire' : 'dust');
      scatter(r.x, r.y + r.r, 5, r.skin === 'boulder' ? '#b98f45' : (r.skin === 'skull' ? '#e9dcc0' : (r.skin === 'cheese' ? '#f2c230' : '#6a4a30')), 7);
      if (shot) emit('explode', { x: r.x, y: r.y + r.r, harmless: true, enemy: false });
      if (r.skin === 'cheese' && !r.struck) cheeseBait(r.x, r.y);
    }
    function hitRoller(r, dmg) { r.hp -= dmg; r.flash = 0.1; if (r.hp <= 0) breakRoller(r, true); }
    function hitRollers(x, y, rad, dmg) {
      for (var i = 0; i < rollers.length; i++) {
        var r = rollers[i], dx = r.x - x, dy = r.y + r.r - y;
        if (!r.dead && dx * dx + dy * dy < (rad + r.r) * (rad + r.r)) hitRoller(r, dmg);
      }
    }
    function updateRollers(dt) {
      for (var i = rollers.length - 1; i >= 0; i--) {
        var r = rollers[i], gy;
        if (r.dead) { rollers.splice(i, 1); continue; }
        if (r.flash > 0) r.flash -= dt;
        if (r.wait > 0) {                                  // wound up at its owner's nose: the arrow on the road shows it
          r.wait -= dt;
          if (!r.own || r.own.dead) { r.dead = true; continue; }
          r.x = r.own.x + r.off; gy = ground(r.x, r.own.y + 1.5); if (gy !== null) r.y = gy;
          if (r.wait <= 0) { r.vx = P.vx / hk - r.rel; boom(r.x, r.y + 0.3, 0.9, 'dust'); }
          continue;
        }
        r.t += dt;
        var side = r.x - P.x;
        r.x += r.vx * dt; r.rot += r.rel * dt / r.r;
        gy = ground(r.x, r.y + 1.2);
        if (gy === null || gy > r.y + 1.6) { breakRoller(r); continue; }
        r.y += clamp(gy - r.y, -9 * dt, 14 * dt);
        if (P.dead) { if (r.t > 5) r.dead = true; continue; }
        var now = r.x - P.x, reach = r.r + 0.55;
        if (!r.done && (abs(now) < reach || (side > 0) !== (now > 0)) && P.y - 0.5 < r.y + r.r * 1.7) {
          r.done = true;                                   // one chance per obstacle: hit, or passed through in the dodge
          if (hurt(r.dmg, -2.5, 2.2, r.src, r.x, r.y + r.r)) { r.struck = true; breakRoller(r); continue; }
        }
        if (!r.done && now < -reach) { r.done = true; emit('nearMiss', { enemy: { id: 'roller', type: r.src }, x: r.x, y: r.y }); }
        if (r.t > 3.6 || now < -16 || now > 40) breakRoller(r);
      }
    }

    // ---------------------------------------------------------------- the bonus bosses change their form (def.morph)
    // Aaron turns into a giant mouse, Francesco grows out of flying exam papers. The morph runs in REAL time: core stops
    // the ride for the camera and counts those seconds in mgr.cineT. Nobody can hurt anybody meanwhile; the duel opens afterwards.
    function startMorph(b) {
      b.st = 'morph'; b.form = 'morph'; b.tm = 9; b.morphT = 0; b.morph = 0; pendingQuiz = -1;
      for (var i = 0; i < projectiles.length; i++) if (projectiles[i].from === 'enemy') projectiles[i].life = 0;
      fires.length = 0;
      for (i = fx.length - 1; i >= 0; i--) if (fx[i].kind === 'fire') fx.splice(i, 1);
      b.burn = 0;
      emit('bossMorph', { boss: b.type, x: b.x, y: b.y, t: b.def.morph.t });
    }
    function updateMorph(b) {
      var m = b.def.morph;
      b.morphT += realDt; b.morph = clamp(b.morphT / m.t, 0, 1);
      invuln = max(invuln, 0.5); gate = max(gate, 0.8);
      if (b.morph < 1) return;
      b.form = m.form; b.hw = m.hw; b.y1 = m.y1; b.offset = m.offset;
      b.st = 'stagger'; b.tm = 0.6; pendingQuiz = 0.4;
      boom(b.x, b.y + 3, 3.4, 'ring'); boom(b.x, b.y + 0.4, 2.6, 'dust'); scatter(b.x, b.y + 1.5, 10, '#d8d4c8', 10);
      if (b.type === 'boss_aaron') mausen(b, true);
    }
    // "Ich will mausen!": always in German, whatever language is learned (mausen = to pinch cheese), with a help line
    function mausen(b, force) {
      if (!force && b.mausT > 0) return;
      var loud = b.form === 'maus';
      b.mausT = 8.5 + rnd() * 3; b.sayT = 2.6;
      emit('catchphrase', { boss: b, text: MAUSEN.de, lang: 'de', help: { it: MAUSEN.it, es: MAUSEN.es }, loud: loud, x: b.x, y: b.y + b.y1 });
      try {
        var sv = RB.save && RB.save.settings;
        if (sv && sv.tts && sv.sound !== false && RB.italian && RB.italian.speak) RB.italian.speak(MAUSEN.de, loud ? 0.7 : 0.9, { lang: 'de' });
      } catch (eS) { /* no voice */ }
    }
    // a cheese wheel that breaks open on the road (shot, or rolled past the bike) distracts him for 2 s
    function cheeseBait() {
      var b = boss;
      if (!b || b.type !== 'boss_aaron' || b.form !== 'maus' || b.baitCd > 0 || b.sig || b.under || P.dead || (b.st !== 'idle' && b.st !== 'atk')) return;
      b.baitCd = 14; b.cheeseT = 2;
      forceStun(b, 2);
      say(b.def.taunt.cheese, true);
    }
    // ---------------------------------------------------------------- Francesco: the article gates
    // Three marked lanes in a row, each with an article; the board shows a noun. The lane with the right article is safe,
    // the other two slam. Brake or speed up to stand in the right one. It hurts, but it never finishes the bike off.
    function articleGate(b, ph) {
      var L = learnLang(), pool = FRA.nouns[L], mode = mgr.mode, i, k, x, z;
      var Tz = max(mode === 'facile' ? 3.4 : 2.6, 2.9 * telMul) * max(1, hk), sp = 4.3, base = pred(Tz);
      for (i = -1; i < 2; i++) if (ground(base + i * sp, P.y + 4) === null) return runAtk(b, 'redpens');      // no room here
      do { k = floor(rnd() * pool.length) % pool.length; } while (k === b.lastNoun);
      b.lastNoun = k;
      var row = pool[k].split('|'), cut = row[0].indexOf(' '), art = row[0].slice(0, cut), noun = row[0].slice(cut + 1);
      var arts = FRA.arts[L].slice(), help = {}, off = floor(rnd() * 3) % 3;
      help[FRA.help[L][0]] = row[1]; help[FRA.help[L][1]] = row[2];
      for (i = 0; i < off; i++) arts.push(arts.shift());
      if (rnd() < 0.5) arts.reverse();
      for (i = 0; i < 3; i++) {
        x = base + (i - 1) * sp;
        z = addZone({ x: x, T: Tz, w: sp - 0.9, h: 40, dmg: arts[i] === art ? 0 : 9, src: b.type, owner: b, kind: arts[i] === art ? 'gateok' : 'gate', iy: 2 });
        z.label = arts[i]; z.soft = true;
      }
      b.gateX = base + (arts.indexOf(art) - 1) * sp; b.gateY = ground(b.gateX, P.y + 4);
      b.board = '… ' + noun; b.boardOk = null; b.boardT = Tz + 2; b.quizT = Tz;
      emit('articleGate', { boss: b, phase: 'start', noun: noun, article: art, articles: arts, lang: L, help: help, t: Tz / hk });
      later(Tz + 0.02, function () {
        var ok = true;
        for (var j = 0; j < 3; j++) if (arts[j] !== art && abs(P.x - (base + (j - 1) * sp)) < (sp - 0.9) / 2 + 0.45) ok = false;
        b.board = row[0]; b.boardOk = ok; b.boardT = 1.9;
        emit('articleGate', { boss: b, phase: 'end', ok: ok, noun: noun, article: art, full: row[0], lang: L, help: help });
      });
      return Tz + 0.7;
    }
    // a word duel answered during the fight: right = he drops the red pen, wrong = only a big red mark on the board
    function teacherQuiz(ok) {
      var b = boss;
      if (!b || b.dead || b.type !== 'boss_francesco' || P.dead) return;
      if (!ok) { b.board = '✗'; b.boardOk = false; b.boardT = 1.8; return; }
      if ((b.st !== 'idle' && b.st !== 'atk') || b.sig) return;
      forceStun(b, 2.2); say(b.def.taunt.good, true);
    }
    function forceStun(b, sec) {
      cancelZones(b); queue.length = 0; b.lz = null; b.atk = null; b.atkCount = 0; b.jump = null;
      b.st = 'stun'; b.tm = sec;
      emit('bossStun', { boss: b, on: true });
    }

    function bossAtkTick(b, dt) {
      var a = b.atk;
      a.t += dt;
      if (a.id === 'magnet' && !P.dead && a.t > 0.25 && a.t < a.dur - 0.75) push(6.5 * dt, 0);
      if (a.id === 'tilt' && !P.dead && a.t > 0.4) push(-2.6 * dt, 0);                  // the Arca tilts: the deck slides the bike back
      if (a.id === 'harpoon' && b.aimT > 0) {
        b.aimT -= dt;
        if (b.aimT <= 0) {
          b.aimT = 0;
          emit('shot', { weapon: 'enemy_harpoon', enemy: true, x: b.x - b.hw, y: b.y + 2.4 });
        }
      }
    }
    function updateGust(dt) {
      var g = gust;
      if (!g) return;
      g.t += dt;
      if (g.t >= g.dur) { gust = null; mgr.gust = null; return; }
      if (g.t > g.tel && !P.dead) {
        var k = min(1, (g.t - g.tel) * 4) * min(1, (g.dur - g.t) * 4);
        push(-g.power * k * dt * (P.air ? 1.25 : 1), P.air ? 2.2 * k * dt : 0);
      }
    }
    function updateBoss(b, dt) {
      var bd = b.def, x1 = bossDef ? bossDef.x1 : 1e9, ph = min(b.phase, bd.phases || b.phase), xEnd = x1 - bd.hw - 1.2;
      b.age += dt;
      if (b.st !== 'intro' && b.st !== 'stagger' && b.st !== 'morph') b.phT = num(b.phT, 0) + dt / hk;
      if (b.flash > 0) b.flash -= dt;
      if (b.contactCd > 0) b.contactCd -= dt;
      if (b.stoneT > 0) { b.stoneT -= dt; if (b.stoneT <= 0) b.hasStone = true; }
      if (b.stompT > 0) b.stompT -= dt;
      if (b.steamT > 0) b.steamT -= dt;
      if (b.shovelT > 0) b.shovelT -= dt;
      if (b.whistle > 0) b.whistle -= dt;
      if (b.trumpetT > 0) b.trumpetT -= dt;
      if (b.singT > 0) b.singT -= dt;
      if (b.callT > 0) b.callT -= dt;
      if (b.whistleT > 0) b.whistleT -= dt;
      if (b.fireT > 0) b.fireT -= dt;
      if (b.coreT > 0) b.coreT -= dt;
      if (b.pulseT > 0) b.pulseT -= dt;
      if (b.tiltT > 0) b.tiltT -= dt;
      if (b.strafeT > 0) b.strafeT -= dt;
      for (var tk = 0; tk < TIMERS.length; tk++) if (b[TIMERS[tk]] > 0) b[TIMERS[tk]] -= dt;
      var rdt = dt / hk;                                    // the player's own time
      b.poseT += realDt;                                    // real seconds since the entrance (camera moments included)
      if (b.counterT > 0) b.counterT -= rdt;
      if (paceT > 0) { paceT -= rdt; if (paceT <= 0) { pace = 1; emit('timePulse', { k: 1, sec: 0 }); } }
      b.pace = pace;
      if (b.type === 'boss_orologiaio') { b.handA += dt * (b.sweepT > 0 ? 9 : (b.strikes > 0 ? 3 : 0.7)); b.handB += dt * 0.12; }
      if (b.type === 'boss_basilisco') b.spring += ((b.st === 'stun' ? 0 : 1 - min(1, b.atkCount / (bd.stunAfter[ph - 1] + 0.5))) - b.spring) * min(1, 3 * dt);
      if (b.type === 'boss_aaron') {
        if (b.sayT > 0) b.sayT -= realDt;
        if (b.mausT > 0) b.mausT -= rdt;
        if (b.baitCd > 0) b.baitCd -= rdt;
        b.dug = clamp(b.dug + (b.under ? 2.2 : -3) * dt, 0, 1);
        if (b.st === 'idle' && !P.dead) mausen(b);
      }
      if (b.type === 'boss_francesco' && b.boardT <= 0) {     // between two gates: a false friend of the language he teaches
        var fb = FRA.board[learnLang()];
        b.board = fb[b.boardN++ % fb.length]; b.boardOk = null; b.boardT = 5;
      }
      updateQueue(dt);
      if (b.dead) return;
      if (b.st === 'morph') updateMorph(b);
      if (b.burn > 0) { b.burn -= dt; b.hp = max(phaseFloor(b), b.hp - b.burnDps * dt * bossMul(b, false)); checkPhase(b); if (b.hp <= 0) { killEnemy(b, 'flamer'); return; } }

      // ---- state machine
      if (b.st === 'intro' || b.st === 'stagger') {
        b.tm -= dt;
        if (b.tm <= 0) { b.st = 'idle'; b.tm = bd.gap[ph - 1] * 0.7; }
      } else if (b.st === 'idle') {
        b.tm -= dt;
        if (!b.nextId) chooseAtk(b);
        if (b.tm <= 0 && !P.dead && !b.jump && abs(b.x - P.x) < 40) {
          var sr = sigReady(b);
          if (sr === 2 && b.sigWait < 2) b.sigWait += rdt;       // due: gives the bike a moment to get ready for it
          else if (bd.duelEvery && ++b.sinceDuel > bd.duelEvery && pendingQuiz < 0) { b.sinceDuel = 0; pendingQuiz = 0.3; b.tm = 1.0; }   // the teacher asks more often
          else {
            if (sr === 1) startSig(b);
            else { if (!b.nextId) chooseAtk(b); bossAttack(b, b.nextId); }
            b.seq++;
          }
        }
      } else if (b.st === 'atk') {
        bossAtkTick(b, dt);
        if (b.sig) updateSig(b, dt, rdt);
        if (b.dead) return;
        if (b.st === 'atk' && b.atk.t >= b.atk.dur && !b.sig) {
          b.atk = null; b.atkCount++;
          if (b.type === 'boss_cavaliere') b.side = b.ldir;      // ends where the charge carried him
          // the knight only loses his balance in front of the bike, where he can be rammed
          if (b.atkCount >= bd.stunAfter[ph - 1] && (b.type !== 'boss_cavaliere' || b.x > P.x + 1.5 || b.x > xEnd - 5)) {
            b.st = 'stun'; b.tm = bd.stunDur; b.atkCount = 0;
            if (bd.fly) { b.grounded = true; b.vx = clamp(P.vx + 8, 6, 30); }   // skids to a halt in front of the bike
            if (b.stunSaid < 2) { b.stunSaid++; say(bd.taunt.stun, b.stunSaid === 1); }
            emit('bossStun', { boss: b, on: true });
          } else { b.st = 'idle'; b.tm = bd.gap[ph - 1] * cdMul * (!bd.fly && b.x >= xEnd - 1 ? 1.5 : 1); }   // last stand at the barricade: slower
        }
      } else if (b.st === 'stun') {
        b.tm -= dt;
        if (b.tm <= 0) { b.st = 'idle'; b.tm = bd.gap[ph - 1] * 0.6; b.grounded = false; b.ballZ = null; b.contactCd = 1.2; emit('bossStun', { boss: b, on: false }); }
      }

      // ---- movement
      var stunned = (b.st === 'stun' || b.st === 'stagger' || b.st === 'morph');
      if (bd.fly) {
        var z = b.lz;
        if (z && (z.done || z.dead)) { b.lz = z = null; }
        if (z && z.t <= b.lT) {                                      // the dive
          var s = clamp(1 - z.t / b.lT, 0, 1);
          if (!b.diving) { b.diving = true; b.sx = b.x; b.sy = b.y; }
          var nx = lerp(b.sx, z.x, s), ny = lerp(b.sy, z.gy + 1.3, s * s);
          b.vx = (nx - b.x) / max(dt, 1e-4); b.vy = (ny - b.y) / max(dt, 1e-4); b.x = nx; b.y = ny;
        } else {
          b.diving = false;
          var gyb = ground(b.x, b.y + 3); if (gyb === null) gyb = b.gy; else b.gy = gyb;
          var wx, wy, k = min(1, 2.4 * dt);
          if (b.grounded) { wx = b.x + b.vx * 0.2; wy = gyb + 1.25; b.vx *= (1 - min(1, 2.2 * dt)); b.vy = (wy - b.y) * 6; }
          else {
            wx = min(P.x + bd.offset + sin(T * 0.7) * 2.5, x1 - 2);
            wy = max(P.gy, gyb) + bd.alt + sin(T * 1.6) * 0.7 + max(0, P.h - 3) * 0.6;
            b.vx += ((wx - b.x) * 2.2 + (P.dead ? 0 : P.vx) - b.vx) * k;
            b.vy += ((wy - b.y) * 2.4 - b.vy) * k;
          }
          b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.y < gyb + 1.2) b.y = gyb + 1.2;
          if (b.grounded && b.x > xEnd) { b.x = xEnd; b.vx = min(0, b.vx); }   // a stunned flyer skids to a halt inside the arena, never into the barricade
        }
        b.angle += (clamp(b.vy * 0.03 - (b.grounded ? 0.18 : 0), -0.5, 0.5) - b.angle) * min(1, 5 * dt);
      } else {
        var kin = !stunned && lungeSteer(b, dt);
        if (!kin) {
          if (stunned) b.vx *= (1 - min(1, 3.2 * dt));
          else {
            var off = b.offset;
            if (b.type === 'boss_cavaliere') off = b.side > 0 ? bd.offset : -7.5;
            var want = min(P.x + off, xEnd);
            follow(b, want, dt, max(bd.maxV, P.vx + 10), bd.acc);
          }
        }
        if (b.x >= xEnd && b.vx > 0 && !b.jump) b.vx = 0;
        moveGround(b, dt);
        b.gy = b.y;
        if (b.type === 'boss_cavaliere') b.dir = b.lz ? b.ldir : (b.x > P.x ? -1 : 1);
      }
      // hostile time runs at its own pace, but the boss still keeps up with the bike
      if (hk !== 1 && !stunned && !b.lz && !b.jump && !P.dead) {
        var kx = b.x + P.vx * (rdt - dt), kg = bd.fly ? 0 : ground(kx, b.y + 1);
        if (kx < xEnd && kg !== null) { b.x = kx; if (!bd.fly && abs(kg - b.y) < 1.5) b.y = kg; }
      }
      b.ghost = !stunned && !bd.fly && b.x < P.x - b.hw - 0.5 && b.type !== 'boss_cavaliere';

      // ---- wrecking ball of the Re dei Rottami
      if (b.type === 'boss_rottame') {
        var tipX = b.x - 5.2, tipY = b.y + 8.2, ball = b.ball, bz = b.ballZ;
        var rx = tipX + sin(T * 1.7) * 0.6, ry = tipY - 3.0;
        if (bz && !bz.dead) {
          if (!bz.done) {
            var u = clamp(1 - bz.t / 0.5, 0, 1);
            if (u > 0) { ball.x = lerp(ball.x, bz.x, u * u); ball.y = lerp(max(ball.y, tipY - 1), bz.gy + 1.1, u * u); }
            else { ball.x += (tipX - ball.x) * min(1, 6 * dt); ball.y += (tipY + 0.8 - ball.y) * min(1, 6 * dt); }
          } else if (b.st === 'stun' || bz.t > -0.5) { ball.x = bz.x; ball.y = bz.gy + 1.0; }
          else { b.ballZ = null; }
        } else { ball.x += (rx - ball.x) * min(1, 5 * dt); ball.y += (ry - ball.y) * min(1, 5 * dt); }
      }
    }

    // ---------------------------------------------------------------- player weapons
    function weaponOf() {
      var w = stats.weapon || (sim && sim.stats && sim.stats.weapon) || null;
      if (!w || typeof w !== 'object') return null;
      var kind = w.kind || w.type;
      if (!kind || kind === 'none' || !WEAPON_DEF[kind]) return null;
      return w;
    }
    function wv(w, key) { var d = WEAPON_DEF[w.kind || w.type]; return num(w[key], d[key]); }
    function pickTarget(range, preferFly) {
      var best = null, bs = 1e9;
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (e.dead || (e.boss && e.st === 'intro') || hidden(e)) continue;
        var dx = e.x - P.x, dy = e.y + (e.y0 + e.y1) * 0.5 - (P.y + 0.4);
        var d = max(0, sqrt(dx * dx + dy * dy) - e.hw);
        if (d > (dx > -1 ? range : range * 0.6)) continue;
        var sc = d + (dx < -1 ? 3 : 0) - (preferFly && e.def.fly ? 4 : 0);
        if (sc < bs) { bs = sc; best = e; }
      }
      return best;
    }
    function fireWeapon(w, kind) {
      var dmg = wv(w, 'dmg'), range = wv(w, 'range'), ca = cos(P.angle), sa = sin(P.angle);
      var mx = P.x + ca * 0.95, my = P.y + 0.55 + sa * 0.95, tgt, i, dx, dy, d, a;
      if (kind === 'flamer') {
        flameT = 0.18; hitRollers(mx + range * 0.5, my, range * 0.45, dmg);
        for (i = 0; i < list.length; i++) {
          var e = list[i];
          if (e.dead) continue;
          var ex = clamp(mx, e.x - e.hw, e.x + e.hw) - mx, ey = clamp(my, e.y + e.y0, e.y + e.y1) - my;
          var lx = ex * ca + ey * sa, ly = -ex * sa + ey * ca;
          if (lx > -0.3 && lx < range && abs(ly) < 0.7 + 0.32 * lx) {
            damageEnemy(e, dmg, 'flamer', e.dir < 0);
            if (!e.dead && !(shieldUp(e) && e.dir < 0)) { e.burn = 1.5; e.burnDps = dmg * wv(w, 'rate') * 0.2; }
          }
        }
        for (i = projectiles.length - 1; i >= 0; i--) {           // burn nets and bottles out of the air
          var p = projectiles[i];
          if (p.from !== 'enemy' || (p.kind !== 'net' && p.kind !== 'molotov')) continue;
          dx = p.x - mx; dy = p.y - my;
          var plx = dx * ca + dy * sa, ply = -dx * sa + dy * ca;
          if (plx > 0 && plx < range + 0.5 && abs(ply) < 1 + 0.35 * plx) { if (p.zone) p.zone.dead = true; boom(p.x, p.y, 0.6, 'spark'); projectiles.splice(i, 1); }
        }
        return;
      }
      if (kind === 'saw') {
        // twin circular saws: everything within reach in front of the bike is cut (bosses too)
        var cut = false;
        hitRollers(mx + 1, my, 1.6, dmg);
        for (i = 0; i < list.length; i++) {
          var es = list[i];
          if (es.dead) continue;
          var sx = clamp(mx, es.x - es.hw, es.x + es.hw) - mx, sy = clamp(my, es.y + es.y0, es.y + es.y1) - my;
          var slx = sx * ca + sy * sa, sly = -sx * sa + sy * ca;
          if (slx > -0.6 && slx < range && abs(sly) < 1.3) { damageEnemy(es, dmg, 'saw', es.dir < 0); cut = true; }
        }
        if (cut) boom(mx + ca * 0.8, my + sa * 0.8, 0.5, 'spark');
        return;
      }
      tgt = pickTarget(range, kind === 'skyharpoon');
      if (kind === 'tesla' || kind === 'fulmine' || kind === 'thunder' || kind === 'laser') hitRollers(P.x + 4, P.y, kind === 'laser' ? 5 : 3.5, dmg);
      if (kind === 'laser') {                           // world 4 prism laser: a steady beam onto the first body it meets
        var la = tgt ? atan2(tgt.y + (tgt.y0 + tgt.y1) * 0.5 - my, tgt.x - mx) : P.angle, lc = cos(la), ls = sin(la), ld = range, lhit = null;
        for (i = 0; i < list.length; i++) {
          var le = list[i];
          if (le.dead || hidden(le)) continue;
          var lt0 = rayBox(mx, my, lc, ls, le.x - le.hw, le.y + le.y0, le.x + le.hw, le.y + le.y1);
          if (lt0 !== null && lt0 < ld) { ld = lt0; lhit = le; }
        }
        beamFx = { x: mx + lc * ld - P.x, y: my + ls * ld - P.y, t: 0.16 };
        if (lhit) { damageEnemy(lhit, dmg, 'laser', lhit.dir < 0); boom(mx + lc * ld, my + ls * ld, 0.35, 'spark'); }
        return;
      }
      if (kind === 'thunder') {                         // v14 thunder cannon: a golden chain; every link is stunned for a moment
        if (!tgt) { addBolt(mx, my, mx + ca * 3.5, my + sa * 3.5 + 0.8, '#ffe14a', 0.14); return; }
        var tfx = mx, tfy = my, tcur = tgt, thit = [], tch = clamp(floor(num(w.chain, 6)), 1, 8), tk;
        for (tk = 0; tk < tch && tcur; tk++) {
          var tcx = tcur.x, tcy = tcur.y + (tcur.y0 + tcur.y1) * 0.5;
          addBolt(tfx, tfy, tcx, tcy, tk ? '#ffd34d' : '#fff6d8', 0.26);
          if (!tk) addBolt(tfx, tfy + 0.2, tcx, tcy + 0.3, '#ffe9a8', 0.2);
          thit.push(tcur);
          damageEnemy(tcur, dmg * Math.pow(0.85, tk), 'thunder', false);
          if (!tcur.dead && !tcur.boss) {
            tcur.stun = max(tcur.stun, 0.45);
            if (tcur.lz && tcur.lz.kind === 'lunge') { tcur.lz.dead = true; tcur.lz = null; }
          }
          tfx = tcx; tfy = tcy;
          var tn = null, tnd = 6.5;
          for (i = 0; i < list.length; i++) {
            var to = list[i];
            if (to.dead || thit.indexOf(to) >= 0 || hidden(to)) continue;
            d = sqrt((to.x - tcx) * (to.x - tcx) + (to.y + (to.y0 + to.y1) * 0.5 - tcy) * (to.y + (to.y0 + to.y1) * 0.5 - tcy)) - to.hw;
            if (d < tnd) { tnd = d; tn = to; }
          }
          tcur = tn;
        }
        return;
      }
      if (kind === 'tesla' || kind === 'fulmine') {
        var big = kind === 'fulmine';
        if (!tgt) { addBolt(mx, my, mx + ca * 3, my + sa * 3 + 0.6, big ? '#c8a8ff' : '#9ff3ff', 0.12); return; }
        var fromX = mx, fromY = my, cur = tgt, hitIds = [], chain = clamp(floor(num(w.chain, big ? 5 : 3)), 1, 6), k;
        for (k = 0; k < chain && cur; k++) {
          var cx = cur.x, cy = cur.y + (cur.y0 + cur.y1) * 0.5;
          addBolt(fromX, fromY, cx, cy, big ? (k ? '#b48cff' : '#f0e6ff') : (k ? '#7de3ff' : '#d8fbff'), big ? 0.24 : 0.18);
          hitIds.push(cur);
          damageEnemy(cur, dmg * Math.pow(big ? 0.8 : 0.7, k), kind, false);
          fromX = cx; fromY = cy;
          var nxt = null, nd = 5.5;
          for (i = 0; i < list.length; i++) {
            var o = list[i];
            if (o.dead || hitIds.indexOf(o) >= 0) continue;
            d = sqrt((o.x - cx) * (o.x - cx) + (o.y + (o.y0 + o.y1) * 0.5 - cy) * (o.y + (o.y0 + o.y1) * 0.5 - cy)) - o.hw;
            if (d < nd) { nd = d; nxt = o; }
          }
          cur = nxt;
        }
        return;
      }
      var tx, ty, has = !!tgt;
      if (has) { tx = tgt.x; ty = tgt.y + (tgt.y0 + tgt.y1) * 0.55; }
      if (kind === 'pastizzi') {
        var Tf, vx, vy;
        if (has) {
          d = sqrt((tx - mx) * (tx - mx) + (ty - my) * (ty - my));
          Tf = clamp(d / 17, 0.4, 1.3);
          tx += (tgt.vx) * Tf;
          vx = (tx - mx) / Tf; vy = (ty - my) / Tf + 0.5 * PG * Tf;
        } else { vx = P.vx + 12 * ca - 7 * sa; vy = max(P.vy, 0) * 0.4 + 9 + 8 * sa; }
        projectiles.push({ kind: 'pastizzo', from: 'player', x: mx, y: my + 0.2, vx: vx, vy: vy, g: PG, life: 2.6, r: 0.24, dmg: dmg, aoe: 2.4, rot: 0, zone: null });
      } else if (kind === 'scrap') {
        a = has ? atan2(ty - my, tx + tgt.vx * 0.15 - mx) : P.angle;
        for (i = 0; i < 5; i++) {
          var aa = a + (i - 2) * 0.07 + (rnd() - 0.5) * 0.05, sp = 40 + rnd() * 6;
          projectiles.push({ kind: 'pellet', from: 'player', x: mx, y: my, vx: cos(aa) * sp + P.vx * 0.5, vy: sin(aa) * sp, g: 4, life: range / 40 + 0.05, r: 0.12, dmg: dmg / 4, aoe: 0, rot: aa, zone: null });
        }
        boom(mx, my, 0.5, 'spark');
      } else if (kind === 'gatling') {
        a = has ? atan2(ty - my, tx + tgt.vx * 0.1 - mx) : P.angle;
        a += (rnd() - 0.5) * 0.06;
        projectiles.push({ kind: 'pellet', from: 'player', x: mx, y: my, vx: cos(a) * 46 + P.vx * 0.5, vy: sin(a) * 46, g: 2, life: range / 46 + 0.05, r: 0.14, dmg: dmg, aoe: 0, rot: a, zone: null });
      } else if (kind === 'fuochi') {
        // a festa rocket: flies up and curves onto the target, then bursts in colours (splash)
        var rvx = P.vx + 10 * ca, rvy = 10 + 4 * sa;
        projectiles.push({ kind: 'firework', from: 'player', x: mx, y: my + 0.3, vx: rvx, vy: rvy, g: 2, life: 2.4, r: 0.22, dmg: dmg, aoe: 3, rot: 0, zone: null,
                           homing: tgt || null, hue: (T * 137) % 360 | 0 });
      } else if (kind === 'harpoon') {
        if (has) { d = sqrt((tx - mx) * (tx - mx) + (ty - my) * (ty - my)); tx += (tgt.vx - P.vx * 0) * (d / 36); a = atan2(ty - my, tx - mx); }
        else a = P.angle + 0.08;
        projectiles.push({ kind: 'spear', from: 'player', x: mx, y: my, vx: cos(a) * 36, vy: sin(a) * 36, g: 3, life: range / 36 + 0.1, r: 0.2, dmg: dmg, aoe: 0, rot: a, zone: null, rope: true });
      } else if (kind === 'skyharpoon') {               // v14 sky harpoon: aims at flyers first, faster, reels in and stuns
        if (has) { d = sqrt((tx - mx) * (tx - mx) + (ty - my) * (ty - my)); tx += tgt.vx * (d / 42); ty += (tgt.vy || 0) * (d / 42); a = atan2(ty - my, tx - mx); }
        else a = P.angle + 0.2;
        projectiles.push({ kind: 'skyspear', from: 'player', x: mx, y: my, vx: cos(a) * 42, vy: sin(a) * 42, g: 2, life: range / 42 + 0.1, r: 0.24, dmg: dmg, aoe: 0, rot: a, zone: null, rope: true, sky: true });
      } else if (kind === 'ballista') {                 // world 4 siege ballista: a bolt as long as the bike, through everything in line
        if (has) { d = sqrt((tx - mx) * (tx - mx) + (ty - my) * (ty - my)); tx += tgt.vx * (d / 58); a = atan2(ty - my, tx - mx); } else a = P.angle + 0.05;
        projectiles.push({ kind: 'bolt', from: 'player', x: mx, y: my, vx: cos(a) * 58, vy: sin(a) * 58, g: 1, life: range / 58 + 0.15, r: 0.32, dmg: dmg, aoe: 0, rot: a, zone: null, pierced: [] });
        boom(mx, my, 0.5, 'dust'); push(-0.4, 0);
      } else if (kind === 'clockblade') {               // world 4 clock hands: out and back again, they hit on both ways
        for (i = 0; i < 2; i++) projectiles.push({ kind: 'clockhand', from: 'player', x: mx, y: my + 0.3 + i * 0.3, vx: P.vx + 24, vy: i ? 7 : -1, g: 0, life: 3, r: 0.45, dmg: dmg * 0.5, aoe: 0, rot: 0, zone: null,
          tgt: tgt || null, leg: 0, big: !i, reach: range, age: 0, hitAt: 0, pierced: [] });
      } else if (kind === 'missile') {                  // v14 rust missiles: homing rockets with a smoke trail and a splash
        mside = !mside;
        projectiles.push({ kind: 'missile', from: 'player', x: mx - ca * 0.3, y: my + 0.35 + (mside ? 0.12 : -0.05), vx: P.vx + 8 * ca - 3 * sa, vy: 6 + 3 * sa + (mside ? 1.5 : -0.5),
                           g: 3, life: 2.6, r: 0.22, dmg: dmg, aoe: 2.8, rot: 0, zone: null, homing: tgt || null, hs: 30, trail: [], trT: 0, src: 'missile' });
      }
    }
    function updateWeapon(dt, input) {
      if (wcd > 0) wcd -= dt;
      if (flameT > 0) flameT -= dt;
      if (emptyCd > 0) emptyCd -= dt;
      if (P.dead) return;
      var w = weaponOf();
      if (!w) return;
      var kind = w.kind || w.type;
      if (kind === 'ram') return;
      if (!input || !input.fire || wcd > 0) return;
      var need = max(0, wv(w, 'energy')), s = st();
      if (need > 0 && typeof s.energy === 'number' && s.energy < need) {
        if (emptyCd <= 0) { emptyCd = 0.6; emit('weaponEmpty', { weapon: kind }); }
        return;
      }
      wcd = 1 / (max(0.2, wv(w, 'rate')) * (furyOn() ? 2 : 1));      // FURIA TOTALE: every weapon fires twice as fast
      if (need > 0 && sim && typeof sim.addEnergy === 'function' && s.energyMax > 0) sim.addEnergy(-need / s.energyMax);
      emit('shot', { weapon: kind, x: P.x + 0.9, y: P.y + 0.55 });
      fireWeapon(w, kind);
    }

    // ---------------------------------------------------------------- projectiles
    function rayBox(x, y, c, s, x0, y0, x1, y1) {           // distance along the ray to a box, or null
      var a = -1e9, b = 1e9, t0, t1, tmp;
      if (abs(c) < 1e-6) { if (x < x0 || x > x1) return null; }
      else { t0 = (x0 - x) / c; t1 = (x1 - x) / c; if (t0 > t1) { tmp = t0; t0 = t1; t1 = tmp; } a = max(a, t0); b = min(b, t1); }
      if (abs(s) < 1e-6) { if (y < y0 || y > y1) return null; }
      else { t0 = (y0 - y) / s; t1 = (y1 - y) / s; if (t0 > t1) { tmp = t0; t0 = t1; t1 = tmp; } a = max(a, t0); b = min(b, t1); }
      return b < 0 || a > b ? null : max(0, a);
    }
    // the ballista bolt and the clock hands go through bodies: every body once per flight (per way for the hands)
    function pierceStep(p, dt) {
      var i, e, dx, dy, d, tx, ty, k;
      if (p.kind === 'clockhand') {
        p.age += dt; p.rot -= 22 * dt;
        if (p.leg === 0 && (p.age > 0.95 || (p.pierced.length && p.age - p.hitAt > 0.12))) { p.leg = 1; p.pierced = []; p.age = 0; }
        if (p.leg) { tx = P.x; ty = P.y + 0.6; }
        else if (p.tgt && !p.tgt.dead) { tx = p.tgt.x; ty = p.tgt.y + (p.tgt.y0 + p.tgt.y1) * 0.5; }
        else { tx = P.x + p.reach; ty = P.y + 1.2; }
        dx = tx - p.x; dy = ty - p.y; d = sqrt(dx * dx + dy * dy) || 1;
        if (p.leg && (d < 1.2 || p.age > 1.6)) return true;
        if (p.leg || !p.pierced.length) { k = min(1, 9 * dt); p.vx += (dx / d * 32 + P.vx * 0.8 - p.vx) * k; p.vy += (dy / d * 32 - p.vy) * k; }
      } else p.rot = atan2(p.vy, p.vx);
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      hitRollers(p.x, p.y, p.r, p.dmg);
      for (i = 0; i < list.length; i++) {
        e = list[i];
        if (e.dead || hidden(e) || p.pierced.indexOf(e) >= 0) continue;
        var pad = p.r + abs(p.vx - e.vx) * dt * 0.5;
        if (p.x < e.x - e.hw - pad || p.x > e.x + e.hw + pad || p.y < e.y + e.y0 - p.r || p.y > e.y + e.y1 + p.r) continue;
        var dm = p.dmg * (p.kind === 'bolt' ? Math.pow(0.88, p.pierced.length) : 1);
        p.pierced.push(e); p.hitAt = p.age;
        damageEnemy(e, dm, p.kind === 'bolt' ? 'ballista' : 'clockblade', p.kind === 'bolt' && e.dir < 0 && p.vx > 0);
        boom(p.x, p.y, p.kind === 'bolt' ? 0.8 : 0.5, 'spark');
        if (e.dead || e.boss) continue;
        if (p.kind === 'clockhand') e.slowT = 1.6; else e.vx += 5;
      }
      if (p.kind === 'bolt') { var gy = ground(p.x, p.y + 1); if (gy !== null && p.y < gy - 0.1) { boom(p.x, gy, 0.7, 'dust'); return true; } }
      return p.life <= 0;
    }
    function updateProjectiles(rdt, hdt) {
      for (var i = projectiles.length - 1; i >= 0; i--) {
        var p = projectiles[i];
        if (p.zone && p.zone.dead) { projectiles.splice(i, 1); continue; }
        if (p.pierced) { if (pierceStep(p, rdt)) projectiles.splice(i, 1); continue; }
        var dt = p.from === 'enemy' ? hdt : rdt;
        p.vy -= p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.life -= dt;
        if (p.homing) {                                   // festa rocket: steer onto its target
          var ht = p.homing;
          if (ht.dead) p.homing = null;
          else {
            var hdx = ht.x - p.x, hdy = ht.y + (ht.y0 + ht.y1) * 0.5 - p.y, hd = sqrt(hdx * hdx + hdy * hdy) || 1, hs = p.hs || 24;
            p.vx += (hdx / hd * hs - p.vx) * min(1, 4 * dt); p.vy += (hdy / hd * hs - p.vy) * min(1, 4 * dt);
          }
        }
        if (p.trail) { p.trT -= dt; if (p.trT <= 0) { p.trT = 0.035; p.trail.push(p.x, p.y); if (p.trail.length > 16) p.trail.splice(0, 2); } }
        if (p.kind !== 'pellet' && p.kind !== 'spear' && p.kind !== 'firework' && p.kind !== 'skyspear' && p.kind !== 'missile') p.rot += dt * (p.kind === 'megastone' ? -5 : 9);
        else p.rot = atan2(p.vy, p.vx);
        if (p.from === 'enemy') { if (p.life <= 0) projectiles.splice(i, 1); continue; }
        // --- player projectile
        var hitE = null, k, e, hitR = false;
        for (k = 0; k < rollers.length && !p.aoe; k++) {
          var ro = rollers[k];
          if (!ro.dead && abs(p.x - ro.x) < ro.r + p.r && abs(p.y - ro.y - ro.r) < ro.r + p.r) { hitRoller(ro, p.dmg); boom(p.x, p.y, 0.4, 'spark'); hitR = true; break; }
        }
        if (hitR) { projectiles.splice(i, 1); continue; }
        for (k = 0; k < list.length; k++) {
          e = list[k];
          if (e.dead) continue;
          if (p.x > e.x - e.hw - p.r && p.x < e.x + e.hw + p.r && p.y > e.y + e.y0 - p.r && p.y < e.y + e.y1 + p.r) { hitE = e; break; }
        }
        var gy = null;
        if (!hitE && (p.aoe || p.life <= 0.3)) gy = ground(p.x, p.y + 1.5);
        var grounded = gy !== null && p.y <= gy + 0.05;
        if (hitE || grounded || p.life <= 0) {
          if (p.aoe) {
            var fw = p.kind === 'firework', ms = p.kind === 'missile';
            blast(p.x, grounded ? gy + 0.3 : p.y, p.aoe, p.dmg, p.src || (fw ? 'fuochi' : 'pastizzi'));
            if (ms) { scatter(p.x, p.y, 4, '#8a4b2a', 8); scatter(p.x, p.y, 2, '#ffb347', 7); }
            else if (fw) { scatter(p.x, p.y, 4, '#ff3df0', 8); scatter(p.x, p.y, 3, '#ffe14a', 7); scatter(p.x, p.y, 3, '#4af0ff', 7); }
            else scatter(p.x, p.y, 3, '#f0c46a', 6);
            emit('explode', { x: p.x, y: p.y, harmless: true, enemy: false, weapon: p.src || (fw ? 'fuochi' : 'pastizzi') });
          }
          else if (hitE) {
            var front = (p.vx > 0) === (hitE.dir < 0);
            damageEnemy(hitE, p.dmg, p.kind === 'spear' ? 'harpoon' : (p.kind === 'skyspear' ? 'skyharpoon' : 'scrap'), front);
            boom(p.x, p.y, 0.45, 'spark');
            if (p.rope) {
              ropeFx = { e: hitE, t: 0.45 };
              if (!hitE.dead && !hitE.boss) {
                hitE.stun = max(hitE.stun, p.sky ? 1.3 : 0.9);
                hitE.vx += clamp((P.x - hitE.x), -1, 1) * 9;
                if (p.sky && (hitE.def.fly || hitE.air)) hitE.vy = (hitE.vy || 0) - 5;            // reeled down out of the sky
                if (hitE.def.fly && !hitE.dead) damageEnemy(hitE, p.dmg, p.sky ? 'skyharpoon' : 'harpoon', false);
                if (tether && tether.owner === hitE) dropTether(false);
                if (hitE.lz) { hitE.lz.dead = true; hitE.lz = null; }
              }
            }
          }
          projectiles.splice(i, 1);
        }
      }
    }

    // ---------------------------------------------------------------- body contacts
    function contacts() {
      if (P.dead) return;
      var w = weaponOf(), ram = (w && (w.kind || w.type) === 'ram') ? wv(w, 'dmg') : 0;
      if (stats.extras && stats.extras.indexOf && stats.extras.indexOf('spikes') >= 0 && ram < 8) ram = 8;
      if (stats.extras && stats.extras.indexOf && stats.extras.indexOf('drill') >= 0 && ram < 24) ram = 24;   // La Talpa's drill nose
      if (furyOn() && ram < 40) ram = 40;                                                                  // FURIA: you are the weapon
      var pb = P.y - 0.6, pt = P.y + 1.0;
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (e.dead || e.carried) continue;
        var dx = abs(P.x - e.x) - (e.hw + 0.7), top = e.y + e.y1, bot = e.y + e.y0;
        var over = dx < 0 && pb < top && pt > bot;
        var rel = P.vx - e.vx;
        if (!over) {
          // near-miss bookkeeping: brushed past within a metre without touching
          var nearNow = dx < 1.0 && pb < top + 1.0 && pt > bot - 1.0;
          if (nearNow) { if (e.near === 0 && abs(rel) > 4 && e.nearCd <= 0) e.near = 1; }
          else if (e.near !== 0) {
            if (e.near === 1 && !e.boss) { e.nearCd = 3; emit('nearMiss', { enemy: e, x: e.x, y: e.y + e.y1 * 0.5 }); }
            e.near = 0;
          }
          continue;
        }
        e.near = -1;
        if (hidden(e)) continue;
        if (e.type === 'spora') { if (e.st === 'drift') sporeBurst(e, 0.25); continue; }   // touching it pops it in your face
        if (e.type === 'kamikaze') { if (e.st !== 'fuse') { e.st = 'fuse'; e.tm = 0.6; } continue; }   // touching it only lights the fuse
        if (e.contactCd > 0) {
          // a stunned boss stays solid between two rams
          if (e.boss && (e.st === 'stun' || e.st === 'stagger') && !e.ghost) { var cl = e.x > P.x ? rel : -rel; if (cl > 0) push(-(cl + 0.5) * sgn(e.x - P.x), 0); blockT = 0.6; }
          continue;
        }
        var stomp = (P.air || P.vy < -3) && P.vy < -1.5 && pb > bot + (top - bot) * 0.45;
        if (e.boss) {
          var weak = (e.st === 'stun' || e.st === 'stagger');
          if (e.ghost || e.under || e.st === 'intro' || e.st === 'morph') continue;
          var closing = e.x > P.x ? rel : -rel;       // the bike may also back into a boss behind it
          if (weak && (closing > 1.2 || stomp)) {
            var sp = stomp ? max(closing, -P.vy) : closing;
            damageEnemy(e, max(e.hpMax * (e.big ? 0.07 : 0.11) * clamp(sp / 8, 0.6, 1.3) / (e.st === 'stun' ? 1.6 : 1), ram * 1.5), stomp ? 'stomp' : 'ram', false);
            e.contactCd = 1.0; blockT = 1.2;
            loot(0.06, P.x, P.y + 1);
            boom((P.x + e.x - sgn(e.x - P.x) * e.hw) * 0.5, P.y + 0.3, 1.2, 'spark');
            if (stomp) push(0, max(0, -P.vy) + 6); else push(-(closing + 1.5) * sgn(e.x - P.x), 2);
          } else if (!weak && !e.def.fly && e.type !== 'boss_cavaliere' && e.x > P.x && rel > 0.5) {
            // its rear is all spikes: at speed that hurts, a slow bump just shoves the bike back
            if (rel > 3) {
              e.contactCd = 1.0;
              if (ram > 0) damageEnemy(e, ram, 'ram', false);
              else hurt(6, 0, 0, e.type, P.x + 0.7, P.y);
              push(-min(rel + 4, max(0, P.vx + 4)), 2);      // a boss that comes flying at the bike shoves it back at 4 m/s, not at its own speed
            } else { e.contactCd = 0.25; push(-(rel + 1.5), 0); blockT = 0.6; }
          } else if (!weak && stomp && e.def.fly) {
            e.contactCd = 0.8;
            damageEnemy(e, 25 + ram, 'stomp', false);
            push(0, max(0, -P.vy) + 6);
          }
          continue;
        }
        if (stomp) {
          e.contactCd = 0.6;
          damageEnemy(e, 25 + ram, 'stomp', false);
          push(0, max(0, -P.vy) * 0.9 + 6);
          boom(e.x, top, 0.8, 'spark');
        } else if ((rel > 3 && e.x > P.x && P.vx > 1) || (rel < -3 && e.x < P.x && P.vx < -1)) {
          // the bike drives into it
          e.contactCd = 0.6;
          var wall = shieldUp(e) && (e.x > P.x) === (e.dir < 0);      // straight into the spiked shield wall
          damageEnemy(e, (ram > 0 ? ram : 6) * clamp(abs(rel) / 6, 0.5, 2), 'ram', wall);
          if (!e.dead && !e.def.tower && !e.def.fly && !e.def.fixed) e.vx += rel * (wall ? 0.2 : 0.5);
          push(-rel * (wall ? 0.5 : (ram > 0 ? 0.12 : 0.28)), 0);
          if (wall) hurt(5, 0, 0.6, e.type, P.x + 0.6 * sgn(e.x - P.x), P.y + 0.3);
          boom((P.x + e.x) * 0.5, P.y + 0.2, 0.6, 'spark');
        }
      }
    }

    // ---------------------------------------------------------------- update
    function update(dt, input) {
      if (mgr.destroyed || !(dt > 0) || !isFinite(dt)) return;
      if (dt > 0.05) dt = 0.05;
      var ct = num(mgr.cineT, 0);                          // camera moments: core counts their real seconds here
      realDt = max(dt, min(0.1, ct - cineSeen)); cineSeen = ct;
      T += dt * hk;
      readPlayer();
      if (invuln > 0) invuln -= dt;
      if (gate > 0) gate -= dt * hk;
      if (sigCd > 0) sigCd -= dt;
      if (beamFx) { beamFx.t -= dt; if (beamFx.t <= 0) beamFx = null; }
      if (tauntCd > 0) tauntCd -= dt;
      if (introWait && scenePlaying() !== introWait) {   // the intro is over: skipped = the whole line, watched = a few words
        if (boss && !boss.dead) say(lastScene && lastScene.id === introWait && (typeof lastScene.said === 'boolean' ? !lastScene.said : lastScene.skipped) ? boss.def.taunt.start : GO[boss.type], true);
        introWait = null;
      }
      if (P.dead) {
        var s = st();
        if (s && s.crashed && !deadTaunt && (list.length > 0)) { deadTaunt = true; say(pick(TAUNTS.dead), true); }
        if (tether) dropTether(false);
        tangle = 0;
      } else {
        if (sahurDef && sahurDef.warnT > 0) sahurDef.warnT = max(0, sahurDef.warnT - dt);
        updateSpawns();
        if (tangle > 0) { tangle -= dt; push(-P.vx * min(1, 2.4 * dt), 0); }
        if (barCd > 0) barCd -= dt;
        if (bossState === 1 && bossDef && P.x > bossDef.x1 - 0.7 && P.vx > -1.5) {   // nobody leaves the arena
          // the barricade acts like a wall: it cancels the forward speed and bounces the bike back a little
          // (purely horizontal, so it never kicks the bike over backwards)
          push(-(max(0, P.vx) + 1.5) - (P.x - (bossDef.x1 - 0.7)) * 2, 0); blockT = 0.6;
          if (barCd <= 0) { barCd = 0.8; boom(P.x + 0.8, P.y + 0.3, 0.9, 'spark'); emit('barrier', { x: bossDef.x1 }); }
        }
      }
      updateWeapon(dt, input);
      // hostile time: time fields / golden hour (sim.state.timeK) x the Watchmaker's pulse. The bike's own time stays real.
      var s0 = st(), i, e;
      hk = clamp(num(s0 && s0.timeK, 1), 0.25, 2) * pace; mgr.timeK = hk;
      // the great leap belongs to the rider alone: whoever is still around turns back at the glass wall
      var flL = level && (level.flight || level.storm), cvL = level && level.convoy;       // out in the open they turn away in good time instead
      if (flL && P.x > (flL.x0 != null && flL.xb ? flL.x0 - 34 : flL.glassX - 26) && P.x < (flL.xb || 1e9) || cvL && P.x > cvL - 30 && P.x < cvL + 90) {
        if (tether) dropTether(false);
        for (i = 0; i < list.length; i++) { e = list[i]; if (!e.dead && !e.boss && e.st !== 'retreat') { cancelPending(e); e.st = 'retreat'; e.lz = null; } }
      }
      var lpL = level && (level.leap || level.flight), stL = level && level.storm; if (lpL && P.x > lpL.glassX || stL && P.x > stL.x0 && P.x < stL.xb) {      // and nobody rides into the sandstorm
        if (tether) dropTether(false); for (i = 0; i < list.length; i++) { e = list[i]; if (!e.dead && !e.boss) { cancelPending(e); e.dead = true; e.gone = true; } } projectiles.length = 0; zones.length = 0; }
      var hdt = dt * hk; if (mgr.still > 0) { mgr.still -= dt; hdt *= 0.03; }      // skill "Il tempo si ferma"
      for (i = 0; i < list.length; i++) {
        e = list[i];
        if (e.dead || e.carried) continue;                 // (carried: in the claws of the blue bird)
        if (e.boss) updateBoss(e, hdt); else updateEnemy(e, hdt);
      }
      updateGust(hdt);
      updateTether(dt, input);
      updateRollers(hdt);
      updateZones(hdt);
      updateFires(dt);
      updateProjectiles(dt, hdt);
      updateSkyFx(dt);
      contacts();
      steady(dt);
      if (pendingQuiz >= 0) {
        pendingQuiz -= dt;
        if (pendingQuiz < 0) { pendingQuiz = -1; if (boss && !boss.dead && !P.dead) { sigCd = max(sigCd, 3); emit('quiz', { boss: true, enemy: boss, phase: boss.phase, grammar: boss.type === 'boss_francesco' }); } }
      }
      // effects
      var fdt = boss && boss.st === 'morph' ? realDt : dt;       // the camera slows the ride down, not the smoke
      for (i = fx.length - 1; i >= 0; i--) { fx[i].t += fdt; if (fx[i].t >= fx[i].dur) fx.splice(i, 1); }
      for (i = bolts.length - 1; i >= 0; i--) { bolts[i].t += fdt; if (bolts[i].t >= bolts[i].dur) bolts.splice(i, 1); }
      for (i = debris.length - 1; i >= 0; i--) {
        var d = debris[i];
        d.t += fdt; d.vy -= 18 * fdt; d.x += d.vx * fdt; d.y += d.vy * fdt; d.rot += d.w * fdt;
        if (d.t >= d.dur) debris.splice(i, 1);
      }
      if (ropeFx) { ropeFx.t -= dt; if (ropeFx.t <= 0 || ropeFx.e.dead) ropeFx = null; }
      // clean-up / despawn
      for (i = list.length - 1; i >= 0; i--) {
        e = list[i];
        if (e.dead) { list.splice(i, 1); continue; }
        if (e.boss) continue;
        if (e.x < P.x - 45 || e.x > P.x + 90 || (e.st === 'retreat' && e.x < P.x - 26) || e.y > P.y + 60 || e.x !== e.x || e.y !== e.y) {
          if (tether && tether.owner === e) dropTether(false);
          cancelPending(e);
          e.dead = true; e.gone = true;
          list.splice(i, 1);
        }
      }
      if (sim && bossState === 1 && boss && !boss.dead && sim.finishLocked !== true) { try { sim.finishLocked = true; } catch (err) { /* ignore */ } }
    }

    // ==================================================================== drawing
    var g = null, vw = null;
    var HI = 'rgba(255,255,255,0.26)', SH = 'rgba(0,0,0,0.30)';
    var RUST = '#8a4b2a', RUST2 = '#6b3a22', DARK = '#2b2622', STEEL = '#6f6a63', STEEL2 = '#4c4843', ORANGE = '#ff7a1a', CYAN = '#39e6ff',
      RED = '#d8342a', BONE = '#e9dcc0', STONE = '#d9b25f', STONE2 = '#b98f45', TYRE = '#1c1917', CLOTH = '#4a3b32', FLAME1 = '#ffe9a8', FLAME2 = '#ffb347', FLAME3 = '#e0421a';
    var FONT = 'bold 40px "Arial Black", Impact, "Helvetica Neue", sans-serif';

    function B(x, y, w, h, c) {
      g.fillStyle = c; g.fillRect(x, y, w, h);
      var e = (w < h ? w : h) * 0.24; if (e > 0.05) e = 0.05;
      g.fillStyle = HI; g.fillRect(x, y + h - e, w, e);
      g.fillStyle = SH; g.fillRect(x, y, w, e);
    }
    function Bf(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
    function Gl(x, y, w, h, c) {
      var p = (w < h ? w : h) * 0.6; if (p > 0.05) p = 0.05;
      g.fillStyle = c; g.globalAlpha = 0.3; g.fillRect(x - p, y - p, w + 2 * p, h + 2 * p);
      g.globalAlpha = 1; g.fillRect(x, y, w, h);
    }
    function Ci(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    function Pg(a, c) {
      g.fillStyle = c; g.beginPath(); g.moveTo(a[0], a[1]);
      for (var i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]);
      g.closePath(); g.fill();
    }
    function Ln(a, lw, c) {
      g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(a[0], a[1]);
      for (var i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]);
      g.stroke();
    }
    function Tk(x1, y1, x2, y2, th, c) {              // thick bevelled bar between two points
      var dx = x2 - x1, dy = y2 - y1, l = sqrt(dx * dx + dy * dy);
      if (l < 1e-4) return;
      g.save(); g.translate(x1, y1); g.rotate(atan2(dy, dx));
      B(-th * 0.3, -th / 2, l + th * 0.6, th, c);
      g.restore();
    }
    function txt(s, x, y, size, c) {
      g.save(); g.translate(x, y); g.scale(size / 40, -size / 40);
      g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(s, 2, 3);
      g.fillStyle = c; g.fillText(s, 0, 0);
      g.restore();
    }
    // ---- shading kit: cached colour shades and glow gradients (nothing allocated per frame after warm-up)
    var LTC = {}, DKC = {}, glowCache = {}, glowCtx = null, HX = 0, HY = 0;
    var C_CYAN = '57,230,255', C_ORANGE = '255,122,26', C_RED = '235,45,30', C_GOLD = '255,206,90', C_VIOLET = '196,140,255', C_BLUE = '120,180,255', C_FIRE = '255,150,50';
    function mixHex(c, k) {
      if (typeof c !== 'string' || c.length !== 7 || c.charAt(0) !== '#') return c;
      var n = parseInt(c.slice(1), 16), r = (n >> 16) & 255, gg = (n >> 8) & 255, bb = n & 255;
      if (k > 0) { r += (255 - r) * k; gg += (255 - gg) * k; bb += (255 - bb) * k; } else { r *= 1 + k; gg *= 1 + k; bb *= 1 + k; }
      return 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (bb | 0) + ')';
    }
    function lt(c) { return LTC[c] || (LTC[c] = mixHex(c, 0.26)); }
    function dk(c) { return DKC[c] || (DKC[c] = mixHex(c, -0.4)); }
    // voxel block: front face, lit top and a dark side receding up-right (depth d)
    function V(x, y, w, h, c, d) {
      if (d === undefined) { d = (w < h ? w : h) * 0.3; if (d > 0.24) d = 0.24; }
      var dx = d * 0.6, dy = d * 0.5;
      g.fillStyle = dk(c); g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w + dx, y + dy); g.lineTo(x + w + dx, y + h + dy); g.lineTo(x + w, y + h); g.closePath(); g.fill();
      g.fillStyle = lt(c); g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + dx, y + h + dy); g.lineTo(x + w + dx, y + h + dy); g.lineTo(x + w, y + h); g.closePath(); g.fill();
      g.fillStyle = c; g.fillRect(x, y, w, h);
      g.fillStyle = SH; g.fillRect(x, y, w, min(0.07, h * 0.18));
    }
    function rv(x, y, w, n) {                         // a row of rivets
      if (n < 1) return;
      var s = 0.075, st = n > 1 ? (w - s) / (n - 1) : 0, i;
      g.fillStyle = '#2a231f'; for (i = 0; i < n; i++) g.fillRect(x + i * st, y, s, s);
      g.fillStyle = 'rgba(255,236,200,0.5)'; for (i = 0; i < n; i++) g.fillRect(x + i * st, y + s * 0.5, s * 0.5, s * 0.5);
    }
    function rust(x, y, w, h, n, seed) {               // rust streaks running down from the top edge
      g.fillStyle = 'rgba(96,42,16,0.38)';
      for (var i = 0; i < n; i++) {
        var u = (seed * 0.618 + i * 0.381) % 1, len = h * (0.25 + 0.45 * ((u * 7.3) % 1));
        g.fillRect(x + u * w, y + h - len, 0.06 + 0.05 * (i % 2), len);
      }
    }
    function hazard(x, y, w, h) {                      // yellow/black warning stripes
      var n = max(2, Math.round(w / 0.3)), s = w / n;
      for (var i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#1a1714' : '#e8b020'; g.fillRect(x + i * s, y, s, h); }
    }
    function glowGrad(rgb) {
      if (glowCtx !== g) { glowCache = {}; glowCtx = g; }
      var gr = glowCache[rgb];
      if (!gr && g.createRadialGradient) {
        gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        gr.addColorStop(0, 'rgba(' + rgb + ',0.9)'); gr.addColorStop(0.38, 'rgba(' + rgb + ',0.34)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
        glowCache[rgb] = gr;
      }
      return gr;
    }
    function glow(x, y, rx, ry, rgb, a) {               // soft light: a cached unit gradient, scaled
      if (!(a > 0.01)) return;
      var gr = glowGrad(rgb);
      if (!gr) return;
      var ga = g.globalAlpha;
      g.save(); g.translate(x, y); g.scale(rx, ry); g.globalAlpha = ga * min(1, a); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore();
    }
    function wheel(x, y, r, rot, spikes, hub, spokes) {
      var i, n = spokes || 6, a;
      Ci(x, y, r, TYRE);
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = '#2f2a26';
      for (i = 0; i < 8; i++) { g.rotate(TAU / 8); g.fillRect(r * 0.82, -r * 0.11, r * 0.18, r * 0.22); }
      g.restore();
      Ci(x, y, r * 0.66, hub || STEEL2);
      Ci(x, y, r * 0.55, '#221d1a');
      g.save(); g.translate(x, y); g.rotate(rot);
      g.strokeStyle = hub || STEEL2; g.lineWidth = r * 0.1; g.beginPath();
      for (i = 0; i < n; i++) { a = i * TAU / n; g.moveTo(0, 0); g.lineTo(cos(a) * r * 0.58, sin(a) * r * 0.58); }
      g.stroke();
      if (spikes) {
        g.fillStyle = BONE;
        for (i = 0; i < spikes; i++) {
          g.rotate(TAU / spikes);
          g.beginPath(); g.moveTo(r * 0.92, -r * 0.13); g.lineTo(r * 1.32, 0); g.lineTo(r * 0.92, r * 0.13); g.fill();
        }
      }
      g.restore();
      Ci(x, y, r * 0.22, ORANGE); Ci(x - r * 0.05, y + r * 0.05, r * 0.09, '#ffd9a0');
      g.strokeStyle = 'rgba(255,240,210,0.25)'; g.lineWidth = r * 0.07; g.beginPath(); g.arc(x, y, r * 0.62, 0.5, 2.0); g.stroke();
    }
    function woodWheel(x, y, r, rot) {
      Ci(x, y, r, '#4a3424'); Ci(x, y, r * 0.8, '#2a1d14');
      g.save(); g.translate(x, y); g.rotate(rot);
      g.strokeStyle = '#8a6440'; g.lineWidth = r * 0.14; g.beginPath();
      for (var i = 0; i < 8; i++) { var a = i * TAU / 8; g.moveTo(0, 0); g.lineTo(cos(a) * r * 0.82, sin(a) * r * 0.82); }
      g.stroke(); g.restore();
      g.strokeStyle = STEEL2; g.lineWidth = r * 0.1; g.beginPath(); g.arc(x, y, r * 0.95, 0, TAU); g.stroke();
      Ci(x, y, r * 0.2, STEEL);
    }
    function flame(x, y, len, wd, t) {                 // points to -x
      var f = 0.75 + 0.25 * sin(t * 37 + x * 3);
      Pg([x, y - wd, x - len * f, y, x, y + wd], FLAME3);
      Pg([x, y - wd * 0.6, x - len * f * 0.65, y, x, y + wd * 0.6], FLAME2);
      Pg([x, y - wd * 0.3, x - len * f * 0.35, y, x, y + wd * 0.3], FLAME1);
    }
    function fireUp(x, y, wd, ht, t, seed) {           // flame pointing up; wd = half its width at the ground
      if (RB.bossArt && RB.bossArt.fire && RB.bossArt.fire(g, x, y, wd, ht, t, seed, 1)) return;
      var f = 0.7 + 0.3 * sin(t * 23 + seed * 5.3);
      Pg([x - wd, y, x + wd * 0.2 * sin(t * 9 + seed), y + ht * f, x + wd, y], FLAME3);
      Pg([x - wd * 0.6, y, x, y + ht * f * 0.62, x + wd * 0.6, y], FLAME2);
      Pg([x - wd * 0.3, y, x, y + ht * f * 0.32, x + wd * 0.3, y], FLAME1);
    }
    function smokeStack(x, y, t, seed, hot) {
      for (var i = 0; i < 4; i++) {
        var u = ((t * 0.8 + i / 4 + seed) % 1);
        g.globalAlpha = 0.38 * (1 - u);
        Ci(x - u * 2.4 + sin(t * 2 + i) * 0.1, y + u * 2.0, 0.22 + u * 0.6, hot ? (u < 0.3 ? '#4a2418' : '#3a302c') : '#2a2422');
      }
      g.globalAlpha = 1;
    }
    function sparks(x, y, t, seed) {                   // short bursts of sparks from a damaged part
      var u = (t * 1.9 + seed) % 1;
      if (u > 0.28) return;
      var k = u / 0.28, i, a, d = 0.15 + k * 0.75;
      g.globalAlpha = 1 - k; g.strokeStyle = '#ffd34d'; g.lineWidth = 0.05; g.beginPath();
      for (i = 0; i < 5; i++) { a = 0.4 + i * 0.55 + seed; g.moveTo(x + cos(a) * d * 0.5, y + sin(a) * d * 0.5 - k * k * 0.3); g.lineTo(x + cos(a) * d, y + sin(a) * d - k * k * 0.5); }
      g.stroke(); g.globalAlpha = 1;
    }
    function chain(x0, y0, x1, y1, sag, t, seed) {    // a swinging chain between two hooks
      var sw = sin(t * 2.6 + seed) * 0.18, n = 10, i, u, x, y;
      for (i = 0; i <= n; i++) {
        u = i / n; x = x0 + (x1 - x0) * u + sw * sin(u * PI) * 0.5; y = y0 + (y1 - y0) * u - (sag + sw * 0.4) * sin(u * PI);
        g.fillStyle = i % 2 ? STEEL2 : '#8a847a'; g.fillRect(x - 0.08, y - 0.05, 0.16, 0.1);
      }
    }
    function hangChain(x, y, len, t, seed) {           // a chain dangling from (x,y) with a hook
      var a = sin(t * 2.2 + seed) * 0.28, n = 6, i, u;
      for (i = 0; i <= n; i++) {
        u = i / n;
        g.fillStyle = i % 2 ? STEEL2 : '#8a847a'; g.fillRect(x + sin(a * u) * len * u - 0.06, y - cos(a * u) * len * u - 0.06, 0.12, 0.12);
      }
      var ex = x + sin(a) * len, ey = y - cos(a) * len;
      g.strokeStyle = '#8a847a'; g.lineWidth = 0.06; g.beginPath(); g.arc(ex + 0.1, ey - 0.1, 0.12, PI * 0.9, PI * 2.4); g.stroke();
    }
    function hole(x, y, w, h) {                        // a plate torn off: ribs and embers behind
      Bf(x, y, w, h, '#120d0b');
      Bf(x, y + h * 0.45, w, h * 0.1, '#3a2e26'); Bf(x + w * 0.3, y, w * 0.08, h, '#3a2e26'); Bf(x + w * 0.7, y, w * 0.08, h, '#3a2e26');
      g.fillStyle = 'rgba(255,110,30,0.35)'; g.fillRect(x, y, w, h * 0.3);
      g.strokeStyle = '#8a847a'; g.lineWidth = 0.04; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w * 0.2, y + h * 0.75); g.lineTo(x + w * 0.35, y + h); g.stroke();
    }
    function cracks(list, wr, t) {                     // list items: [threshold, x0, y0, x1, y1, ...]
      for (var i = 0; i < list.length; i++) {
        var c = list[i], k;
        if (wr < c[0]) continue;
        g.beginPath(); g.moveTo(c[1], c[2]);
        for (k = 3; k < c.length; k += 2) {               // each segment gets a kink and a little side branch
          var mx = (c[k - 2] + c[k]) * 0.5 + (c[k + 1] - c[k - 1]) * 0.18, my = (c[k - 1] + c[k + 1]) * 0.5 - (c[k] - c[k - 2]) * 0.18;
          g.lineTo(mx, my); g.lineTo(c[k], c[k + 1]);
          g.moveTo(mx, my); g.lineTo(mx + (c[k + 1] - c[k - 1]) * 0.35, my - (c[k] - c[k - 2]) * 0.35); g.moveTo(c[k], c[k + 1]);
        }
        g.strokeStyle = '#120c0a'; g.lineWidth = 0.065; g.stroke();
        if (wr > 0.5) { g.strokeStyle = wr > 0.8 ? '#ffc06a' : '#e0521a'; g.globalAlpha = 0.55 + 0.4 * sin(t * 6 + i * 1.7); g.lineWidth = 0.028; g.stroke(); g.globalAlpha = 1; }
      }
    }
    function isWeak(b) { return b.st === 'stun' || b.st === 'stagger'; }
    function wreckOf(b) { return b.hpMax > 0 ? clamp(1 - b.hp / b.hpMax, 0, 1) : 0; }
    // the wind-up before an attack (0..1): the last 0.7 s of the pause and the first moments of the attack
    function windupOf(b) {
      if (b.st === 'idle' && b.tm < 0.7) return clamp(1 - b.tm / 0.7, 0, 1);
      if (b.st === 'atk' && b.atk) return clamp(1 - b.atk.t / 0.5, 0, 1);
      return 0;
    }
    function nextAtk(b) {
      if (b.st === 'atk' && b.atk) return b.atk.id;
      return b.nextId || null;
    }
    function outline(pts, t) {                         // pulsing cyan silhouette in the stun window
      var p = 0.5 + 0.5 * sin(t * 12), i;
      g.beginPath(); g.moveTo(pts[0], pts[1]);
      for (i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      g.closePath();
      g.strokeStyle = CYAN;
      g.globalAlpha = 0.16; g.lineWidth = 0.34 + 0.16 * p; g.stroke();
      g.globalAlpha = 0.5 + 0.4 * p; g.lineWidth = 0.07 + 0.05 * p; g.stroke();
      g.globalAlpha = 1;
    }
    function stunAura(b, cx, cy, rx, ry, t) {
      if (isWeak(b)) glow(cx, cy, rx * (1 + 0.08 * sin(t * 9)), ry * (1 + 0.08 * sin(t * 9)), C_CYAN, 0.5);
      else if (b.phase >= b.phases && b.phases > 1) glow(cx, cy, rx * 0.9, ry * 0.9, C_FIRE, 0.16 + 0.05 * sin(t * 5));
    }
    function stars(x, y, r, t) {
      for (var i = 0; i < 3; i++) {
        var a = t * 5 + i * TAU / 3;
        Pg([x + cos(a) * r - 0.09, y + sin(a) * r * 0.35, x + cos(a) * r, y + sin(a) * r * 0.35 + 0.12, x + cos(a) * r + 0.09, y + sin(a) * r * 0.35, x + cos(a) * r, y + sin(a) * r * 0.35 - 0.12], '#ffd34d');
      }
    }
    function pips(e) {
      var n = clamp(ceil(e.hpMax / 14), 2, 7), full = ceil(n * e.hp / e.hpMax), w = 0.2, x0 = e.x - n * w * 0.5, y = e.y + e.y1 + 0.5 + (e.def.tower ? 0.2 : 0);
      Bf(x0 - 0.04, y - 0.04, n * w + 0.04, 0.2, 'rgba(0,0,0,0.5)');
      for (var i = 0; i < n; i++) Bf(x0 + i * w, y, w - 0.05, 0.12, i < full ? (full <= n / 3 ? RED : ORANGE) : '#4a4038');
    }
    function alertMark(x, y, t) {                      // "!" built from blocks
      var s = 1 + 0.15 * sin(t * 18);
      if (hit('alert', x, y, s, s)) return;
      Pg([x - 0.34 * s, y, x, y + 0.72 * s, x + 0.34 * s, y], RED);
      Bf(x - 0.05, y + 0.26, 0.1, 0.26, '#fff');
      Bf(x - 0.05, y + 0.1, 0.1, 0.1, '#fff');
    }
    function maltese(x, y, r, c) {                     // eight-pointed cross
      g.save(); g.translate(x, y); g.fillStyle = c;
      for (var i = 0; i < 4; i++) {
        g.beginPath(); g.moveTo(0, 0); g.lineTo(-r * 0.42, r); g.lineTo(0, r * 0.72); g.lineTo(r * 0.42, r); g.closePath(); g.fill();
        g.rotate(PI / 2);
      }
      g.restore();
    }

    // ---- the pirates themselves (crews, hats, patches, beards, parrots, Jolly Rogers)
    var DEF_LOOK = makeLook(12345, 0);
    function hat(x, y, k, L, G, t) {                   // (x,y) = top-left of the head
      var h = L.hat, f;
      if (h === 0) {                                     // bandana with flapping knot
        B(x - 0.02 * k, y - 0.1 * k, 0.38 * k, 0.14 * k, G.acc);
        f = sin(t * 13 + L.phase) * 0.07 * k;
        Pg([x, y - 0.03 * k, x - 0.3 * k, y + f, x - 0.25 * k, y - 0.13 * k + f, x, y - 0.1 * k], G.acc);
        Bf(x + 0.06 * k, y - 0.05 * k, 0.05 * k, 0.05 * k, '#f2e6cc'); Bf(x + 0.22 * k, y - 0.08 * k, 0.05 * k, 0.05 * k, '#f2e6cc');
      } else if (h === 1) {                              // tricorn with gold trim
        Pg([x - 0.16 * k, y - 0.03 * k, x - 0.02 * k, y + 0.26 * k, x + 0.17 * k, y + 0.13 * k, x + 0.38 * k, y + 0.26 * k, x + 0.52 * k, y - 0.03 * k], '#1a1612');
        Bf(x - 0.14 * k, y - 0.04 * k, 0.64 * k, 0.045 * k, '#d9a820');
        Bf(x + 0.13 * k, y + 0.04 * k, 0.09 * k, 0.08 * k, BONE);
      } else if (h === 2) {                              // horned helmet
        Pg([x - 0.03 * k, y - 0.05 * k, x + 0.05 * k, y + 0.14 * k, x + 0.17 * k, y + 0.2 * k, x + 0.3 * k, y + 0.14 * k, x + 0.37 * k, y - 0.05 * k], STEEL);
        Bf(x - 0.04 * k, y - 0.07 * k, 0.42 * k, 0.05 * k, STEEL2); Bf(x + 0.08 * k, y + 0.08 * k, 0.1 * k, 0.04 * k, HI);
        Pg([x + 0.02 * k, y + 0.05 * k, x - 0.2 * k, y + 0.34 * k, x + 0.11 * k, y + 0.12 * k], BONE);
        Pg([x + 0.32 * k, y + 0.05 * k, x + 0.5 * k, y + 0.34 * k, x + 0.23 * k, y + 0.12 * k], BONE);
      } else {                                           // captain's cap with a gold badge
        B(x - 0.02 * k, y - 0.05 * k, 0.38 * k, 0.17 * k, '#1d2433');
        Bf(x + 0.22 * k, y - 0.07 * k, 0.24 * k, 0.05 * k, '#0e0c0a');
        Bf(x + 0.12 * k, y + 0.01 * k, 0.1 * k, 0.07 * k, '#ffd34d');
      }
    }
    function parrot(x, y, k, L, t) {
      var c = L.parrotCol, fl = sin(t * 9 + L.phase) > 0.55;
      B(x - 0.08 * k, y, 0.15 * k, 0.2 * k, c);
      B(x - 0.04 * k, y + 0.18 * k, 0.13 * k, 0.12 * k, c);
      Bf(x + 0.08 * k, y + 0.2 * k, 0.07 * k, 0.06 * k, '#ffd34d');
      Bf(x + 0.03 * k, y + 0.25 * k, 0.03 * k, 0.03 * k, '#111');
      Pg([x - 0.08 * k, y + 0.04 * k, x - 0.22 * k, y - 0.18 * k, x - 0.02 * k, y + 0.02 * k], c === '#2fa84a' ? '#d8342a' : '#ffd34d');
      if (fl) Pg([x - 0.04 * k, y + 0.15 * k, x - 0.32 * k, y + 0.36 * k, x + 0.02 * k, y + 0.06 * k], dk(c));
      else Bf(x - 0.07 * k, y + 0.03 * k, 0.1 * k, 0.13 * k, dk(c));
    }
    // a pirate sitting (or standing) at (x,y), facing +x. armA = arm angle; the hand ends in HX/HY.
    function pirate(x, y, k, L, t, armA, stand) {
      var G = L.gang, aa = armA === undefined ? -0.45 : armA;
      if (stand) { B(x - 0.17 * k, y - 0.6 * k, 0.14 * k, 0.6 * k, '#2a2320'); B(x + 0.04 * k, y - 0.6 * k, 0.14 * k, 0.6 * k, '#2a2320'); }
      else Tk(x - 0.05 * k, y + 0.05 * k, x + 0.3 * k, y - 0.28 * k, 0.13 * k, '#2a2320');
      V(x - 0.2 * k, y, 0.38 * k, 0.56 * k, G.coat, 0.08 * k);
      if (G.stripe) { Bf(x - 0.2 * k, y + 0.18 * k, 0.38 * k, 0.07 * k, G.stripe); Bf(x - 0.2 * k, y + 0.34 * k, 0.38 * k, 0.07 * k, G.stripe); }
      Bf(x - 0.2 * k, y + 0.05 * k, 0.38 * k, 0.07 * k, G.acc);
      Bf(x - 0.03 * k, y + 0.04 * k, 0.08 * k, 0.09 * k, '#ffd34d');
      HX = x + 0.06 * k + cos(aa) * 0.46 * k; HY = y + 0.44 * k + sin(aa) * 0.46 * k;
      Tk(x + 0.06 * k, y + 0.44 * k, HX, HY, 0.11 * k, G.coat);
      Bf(HX - 0.05 * k, HY - 0.05 * k, 0.1 * k, 0.1 * k, L.skin);
      var hx = x - 0.13 * k, hy = y + 0.56 * k;
      if (L.hat === 4) {                                 // skull mask and a crest: the old-school raider
        B(hx, hy, 0.34 * k, 0.32 * k, BONE);
        Gl(hx + 0.15 * k, hy + 0.15 * k, 0.16 * k, 0.07 * k, G.glow);
        Bf(hx + 0.12 * k, hy + 0.03 * k, 0.2 * k, 0.04 * k, DARK);
        Pg([hx - 0.03 * k, hy + 0.3 * k, hx + 0.1 * k, hy + 0.58 * k, hx + 0.17 * k, hy + 0.32 * k, hx + 0.27 * k, hy + 0.52 * k, hx + 0.33 * k, hy + 0.3 * k], G.acc);
      } else {
        B(hx, hy, 0.34 * k, 0.32 * k, L.skin);
        if (L.goggles) Gl(hx + 0.12 * k, hy + 0.15 * k, 0.22 * k, 0.07 * k, G.glow);
        else Bf(hx + 0.22 * k, hy + 0.16 * k, 0.06 * k, 0.06 * k, '#120e0c');
        if (L.patch && !L.goggles) { Ln([hx, hy + 0.26 * k, hx + 0.34 * k, hy + 0.12 * k], 0.03 * k, '#120e0c'); Bf(hx + 0.19 * k, hy + 0.11 * k, 0.12 * k, 0.11 * k, '#120e0c'); }
        if (L.beard) Pg([hx + 0.03 * k, hy + 0.1 * k, hx + 0.36 * k, hy + 0.1 * k, hx + 0.3 * k, hy - 0.1 * k, hx + 0.19 * k, hy - 0.2 * k, hx + 0.1 * k, hy - 0.06 * k], L.beardCol);
        hat(hx, hy + 0.32 * k, k, L, G, t);
      }
      if (L.parrot) parrot(x - 0.2 * k, y + 0.56 * k, k, L, t);
    }
    function emblem(cx, cy, e, L) {                    // the crew's Jolly Roger symbol
      var G = L.gang, s = G.sym;
      if (L.flag === 0) { Ln([cx - e, cy - e * 0.9, cx + e, cy + e * 0.5], e * 0.24, s); Ln([cx + e, cy - e * 0.9, cx - e, cy + e * 0.5], e * 0.24, s); }
      else if (L.flag === 1) { Ln([cx - e * 1.1, cy - e, cx - e * 0.2, cy, cx + e, cy + e * 0.6], e * 0.16, s); Ln([cx + e * 1.1, cy - e, cx + e * 0.2, cy, cx - e, cy + e * 0.6], e * 0.16, s); }
      else if (L.flag === 2) { Ln([cx - e, cy - e, cx + e, cy + e * 0.5], e * 0.2, s); Ln([cx + e, cy - e, cx - e, cy + e * 0.5], e * 0.2, s); Bf(cx - e * 1.15, cy - e * 1.15, e * 0.4, e * 0.4, s); Bf(cx + e * 0.75, cy - e * 1.15, e * 0.4, e * 0.4, s); }
      else Pg([cx - e * 1.1, cy - e * 0.7, cx, cy - e * 0.2, cx + e * 1.1, cy - e * 0.7, cx, cy - e * 1.2], '#e8b54a');
      Ci(cx, cy + e * 0.25, e * 0.55, s); Bf(cx - e * 0.3, cy - e * 0.28, e * 0.6, e * 0.34, s);
      Bf(cx - e * 0.32, cy + e * 0.18, e * 0.22, e * 0.22, G.flag); Bf(cx + e * 0.1, cy + e * 0.18, e * 0.22, e * 0.22, G.flag);
    }
    function jolly(x, y, w, h, L, t) {                 // flag flying from a pole top at (x,y), streaming to -x
      var G = L.gang, ph = t * 9 + L.phase, i, n = 4, sx = -w / n;
      g.fillStyle = G.flag; g.beginPath(); g.moveTo(x, y);
      for (i = 1; i <= n; i++) g.lineTo(x + sx * i, y + sin(ph - i * 0.9) * 0.06 * i);
      for (i = n; i >= 0; i--) g.lineTo(x + sx * i, y - h + sin(ph - i * 0.9) * 0.06 * i);
      g.closePath(); g.fill();
      Bf(x - 0.04, y - h, 0.04, h, 'rgba(0,0,0,0.25)');
      emblem(x - w * 0.5, y - h * 0.5 + sin(ph - 1.8) * 0.12, (w < h ? w : h) * 0.26, L);
    }

    // ---- regular enemies (drawn facing +x, origin on the ground under the middle)
    function drawPredone(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, i;
      var lean = e.st === 'lunge' && e.lz && e.lz.t < e.lT ? 0.12 : 0;
      g.rotate(lean);
      for (i = 0; i < L.stacks; i++) flame(-1.05, 0.46 + i * 0.13, 0.45 + (abs(e.vx) > 10 ? 0.5 : 0) - i * 0.1, 0.07, t + i);
      wheel(-0.72, 0.42, 0.42, e.wheel, 8, STEEL2, 5); wheel(0.78, 0.42, 0.42, e.wheel, 8, STEEL2, 5);
      Tk(-0.72, 0.42, 0.1, 0.5, 0.13, G.paint2); Tk(0.1, 0.5, 0.62, 0.98, 0.12, G.paint); Tk(0.78, 0.42, 0.6, 1.02, 0.1, STEEL2);
      V(-0.62, 0.62, 0.95, 0.2, G.paint, 0.1); B(-0.22, 0.36, 0.46, 0.34, DARK); Bf(-0.14, 0.44, 0.3, 0.05, STEEL);
      Gl(-0.58, 0.7, 0.6, 0.05, G.glow);
      for (i = 0; i < L.stacks; i++) Tk(-0.3, 0.44 + i * 0.05, -1.05, 0.46 + i * 0.13, 0.08, STEEL);
      if (L.spoiler === 1) { Ln([-0.5, 0.82, -0.72, 1.12], 0.05, STEEL2); Pg([-0.5, 1.16, -1.12, 1.22, -1.02, 1.08, -0.5, 1.06], G.paint2); }
      else if (L.spoiler === 2) Pg([0.58, 1.04, 0.98, 1.1, 0.86, 0.8], G.paint2);
      Pg([0.95, 0.5, 1.5, 0.6, 0.95, 0.74], BONE); Pg([0.95, 0.26, 1.38, 0.3, 0.95, 0.46], BONE);
      B(0.5, 0.98, 0.3, 0.09, DARK);
      pirate(-0.2, 0.8, 1, L, t);
      Ln([-0.75, 0.82, -0.75, 1.95], 0.05, DARK);
      jolly(-0.75, 1.95, 0.75, 0.48, L, t);
    }
    function drawBuggy(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, L2 = e.look2 || L, i;
      for (i = 0; i < L.stacks; i++) flame(-1.5, 0.6 + i * 0.13, 0.55 - i * 0.1, 0.09, t + i);
      wheel(-0.95, 0.5, 0.5, e.wheel, 8, STEEL2, 6); wheel(1.0, 0.46, 0.46, e.wheel, 8, STEEL2, 6);
      V(-1.4, 0.5, 2.7, 0.34, G.paint, 0.14); V(-1.3, 0.84, 1.1, 0.36, G.paint2, 0.12); B(0.5, 0.84, 0.75, 0.2, STEEL2);
      Gl(-1.3, 0.54, 2.4, 0.05, G.glow); rv(-1.25, 0.68, 2.3, 9);
      Ln([-0.25, 0.84, -0.25, 1.62, 0.55, 1.62, 0.8, 0.86], 0.08, STEEL);
      Ln([-1.25, 1.2, -0.25, 1.62], 0.07, STEEL);
      if (L.spoiler === 1) { Ln([-1.2, 1.2, -1.3, 1.62], 0.05, STEEL2); Pg([-1.65, 1.66, -0.95, 1.72, -1.0, 1.58, -1.6, 1.54], G.paint2); }
      else if (L.spoiler === 2) { B(-0.2, 1.62, 0.7, 0.1, DARK); for (i = 0; i < 3; i++) Gl(-0.15 + i * 0.22, 1.66, 0.12, 0.06, '#ffe9a8'); }
      Pg([1.3, 0.42, 1.85, 0.52, 1.3, 0.7], BONE); Pg([1.3, 0.7, 1.75, 0.86, 1.3, 0.96], BONE);
      Pg([-1.2, 1.2, -1.05, 1.55, -0.9, 1.2], BONE); Pg([-0.85, 1.2, -0.7, 1.5, -0.55, 1.2], BONE);
      pirate(0.1, 0.84, 0.9, L, t);
      // thrower standing in the back, arm up with a bottle
      var thrown = e.throwT > 0;
      pirate(-0.85, 1.32, 0.85, L2, t, thrown ? 0.3 : 2.1, true);
      if (!thrown) { B(HX - 0.07, HY, 0.14, 0.26, '#3f7d4e'); fireUp(HX, HY + 0.26, 0.08, 0.3, t, 1); }
      Ln([-0.25, 1.62, -0.25, 2.35], 0.05, DARK);
      jolly(-0.25, 2.35, 0.6, 0.38, L, t);
    }
    function drawArpione(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang;
      flame(-1.85, 0.7, 0.5, 0.12, t);
      wheel(-1.1, 0.56, 0.56, e.wheel, 0, RUST2, 6); wheel(1.15, 0.56, 0.56, e.wheel, 0, RUST2, 6);
      V(-1.75, 0.6, 3.5, 0.5, G.paint2, 0.16); V(0.45, 1.1, 1.2, 0.85, G.paint, 0.18); Bf(0.95, 1.4, 0.6, 0.36, '#1d2b33'); Gl(0.95, 1.36, 0.6, 0.04, G.glow);
      Pg([1.0, 1.74, 1.18, 1.74, 0.98, 1.44], 'rgba(255,255,255,0.25)');
      B(-1.7, 1.1, 2.1, 0.22, STEEL2); Gl(-1.7, 0.7, 3.3, 0.05, ORANGE); rv(-1.6, 0.92, 3.1, 10);
      hazard(-1.75, 0.62, 0.45, 0.16);
      Pg([1.7, 0.6, 2.2, 0.7, 1.7, 0.95], BONE); Pg([1.7, 0.95, 2.1, 1.1, 1.7, 1.2], BONE);
      var a = clamp(atan2((P.y + 0.3) - (e.y + 1.75), (P.x - e.x) * e.dir), -0.5, 0.9);
      B(-0.95, 1.32, 0.5, 0.3, DARK);
      g.save(); g.translate(-0.7, 1.72); g.rotate(a);
      B(-0.5, -0.12, 1.3, 0.24, STEEL);
      Gl(-0.3, -0.03, 0.5, 0.06, e.st === 'aim' ? RED : ORANGE);
      if (!(tether && tether.owner === e)) Pg([0.8, -0.1, 1.5, 0, 0.8, 0.1], BONE);
      g.restore();
      if (e.st === 'aim') glow(-0.4, 1.72, 0.8, 0.5, C_RED, 0.5 + 0.3 * sin(t * 20));
      pirate(-1.35, 1.3, 0.85, L, t);
      B(-0.2, 1.32, 0.5, 0.5, '#5a4a3a'); Ci(0.05, 1.57, 0.2, '#8a7a5a');
      Ln([1.4, 1.95, 1.4, 2.6], 0.05, DARK);
      jolly(1.4, 2.6, 0.62, 0.4, L, t);
    }
    function drawKamikaze(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, hot = e.st === 'fuse', bl = hot && sin(t * 60) > 0;
      wheel(-0.4, 0.3, 0.3, e.wheel, 0, STEEL2, 4); wheel(0.4, 0.3, 0.3, e.wheel, 0, STEEL2, 4);
      B(-0.62, 0.3, 1.24, 0.16, STEEL2);
      V(-0.38, 0.46, 0.76, 0.78, bl ? '#fff2c8' : (L.gi === 1 ? RED : G.paint), 0.12);
      Bf(-0.38, 0.62, 0.76, 0.07, DARK); Bf(-0.38, 0.98, 0.76, 0.07, DARK);
      Pg([-0.16, 0.72, 0, 0.95, 0.16, 0.72], '#ffd34d'); Bf(-0.03, 0.76, 0.06, 0.1, DARK);
      if (hot) glow(0, 0.85, 1.2, 1.0, C_ORANGE, 0.6);
      fireUp(0, 1.24, 0.26, 0.55 + (hot ? 0.4 : 0), t, e.x);
      Pg([0.62, 0.34, 0.95, 0.4, 0.62, 0.46], BONE); Pg([-0.62, 0.34, -0.95, 0.4, -0.62, 0.46], BONE);
    }
    function drawCecchino(e, t) {
      var L = e.look || DEF_LOOK, H = e.def.tower;
      Tk(-0.55, -H, -0.4, 0, 0.14, RUST2); Tk(0.55, -H, 0.4, 0, 0.14, RUST2);
      Ln([-0.5, -H * 0.72, 0.45, -H * 0.4, -0.45, -H * 0.4, 0.5, -H * 0.08], 0.06, STEEL2);
      V(-0.75, -0.12, 1.5, 0.14, RUST, 0.1); B(-0.75, 0.02, 0.1, 0.5, STEEL2); V(0.4, 0.02, 0.35, 0.5, RUST, 0.1);
      Gl(-0.75, -0.16, 1.5, 0.04, ORANGE);
      Pg([-0.7, 1.55, 0, 1.85, 0.75, 1.55], RUST2); Tk(-0.62, 0.5, -0.62, 1.55, 0.07, STEEL2);
      pirate(-0.1, 0.02, 0.95, L, t, -0.1);
      var a = clamp(atan2(P.y + 0.3 - (e.y + 1.05), abs(P.x - e.x)), -1.2, 0.6);
      g.save(); g.translate(0.2, 1.05); g.rotate(a);
      B(-0.2, -0.05, 1.2, 0.1, DARK); B(0.25, 0.05, 0.3, 0.08, STEEL); Gl(0.95, -0.03, 0.08, 0.06, RED);
      g.restore();
      if (e.st === 'lock') glow(0.2 + cos(a) * 1.0, 1.05 + sin(a) * 1.0, 0.45, 0.45, C_RED, 0.8);
      Ln([0.0, 1.8, 0.0, 2.55], 0.05, DARK);
      jolly(0.0, 2.55, 0.62, 0.4, L, t);
    }
    function drawGabbiano(e, t) {
      if (RB.bossArt && RB.bossArt.helper && RB.bossArt.helper(g, e, t, gdrop)) return;
      var L = e.look || DEF_LOOK, fl = sin(t * 16 + e.slot * 2) * 0.45, dive = e.st === 'dive';
      if (dive) fl = 0.55;
      B(-0.42, -0.16, 0.84, 0.3, BONE); B(0.38, -0.08, 0.26, 0.26, '#f4f0e4');
      Pg([0.64, -0.02, 0.98, 0.02, 0.64, 0.12], ORANGE);
      Gl(0.46, 0.05, 0.1, 0.08, dive ? RED : L.gang.glow);
      Pg([-0.42, -0.1, -0.85, 0.02, -0.42, 0.1], L.gang.paint);
      Pg([-0.3, 0.1, -0.05, 0.1 + 0.9 * fl + 0.25, 0.3, 0.1], '#cfc9bb'); Pg([-0.3, 0.1, -0.5, 0.75 * fl + 0.2, -0.05, 0.4 * fl + 0.15], STEEL);
      B(-0.15, -0.34, 0.3, 0.18, DARK); Gl(-0.1, -0.4, 0.2, 0.05, dive ? RED : CYAN);
      Ci(0, 0.3, 0.09, STEEL2);
    }
    function knightFigure(x, y, s, armor, trim, plume, lanceA, lanceLen, shieldCol) {
      B(x - 0.24 * s, y, 0.46 * s, 0.66 * s, armor); Bf(x - 0.24 * s, y + 0.28 * s, 0.46 * s, 0.06 * s, trim);
      Tk(x - 0.05 * s, y + 0.05 * s, x + 0.34 * s, y - 0.3 * s, 0.16 * s, armor);
      B(x - 0.16 * s, y + 0.66 * s, 0.4 * s, 0.4 * s, armor);
      Bf(x + 0.02 * s, y + 0.8 * s, 0.24 * s, 0.07 * s, '#0c0c0c'); Gl(x + 0.08 * s, y + 0.81 * s, 0.16 * s, 0.045 * s, trim);
      Pg([x - 0.14 * s, y + 1.06 * s, x - 0.5 * s, y + 1.42 * s, x + 0.02 * s, y + 1.22 * s, x + 0.1 * s, y + 1.06 * s], plume);
      g.save(); g.translate(x + 0.2 * s, y + 0.38 * s); g.rotate(lanceA);
      B(-0.7 * s, -0.05 * s, lanceLen, 0.1 * s, '#7a5a3a'); B(-0.1 * s, -0.12 * s, 0.26 * s, 0.24 * s, armor);
      Pg([lanceLen - 0.7 * s, -0.11 * s, lanceLen - 0.1 * s, 0, lanceLen - 0.7 * s, 0.11 * s], BONE);
      Pg([lanceLen - 1.1 * s, 0.05 * s, lanceLen - 1.5 * s, 0.36 * s, lanceLen - 1.5 * s, 0.05 * s], plume);
      g.restore();
      Pg([x + 0.3 * s, y + 0.62 * s, x + 0.82 * s, y + 0.62 * s, x + 0.82 * s, y + 0.12 * s, x + 0.56 * s, y - 0.16 * s, x + 0.3 * s, y + 0.12 * s], shieldCol);
      maltese(x + 0.56 * s, y + 0.3 * s, 0.2 * s, '#ffffff');
      Bf(x + 0.3 * s, y + 0.58 * s, 0.52 * s, 0.045 * s, HI);
    }
    function drawCavaliere(e, t) {
      var L = e.look || DEF_LOOK, charging = (e.st === 'joust' || e.st === 'charge'), dazed = e.st === 'dazed';
      if (dazed) g.rotate(sin(t * 9) * 0.09);
      flame(-1.2, 0.56, charging ? 1.0 : 0.45, 0.1, t);
      wheel(-0.8, 0.46, 0.46, e.wheel, 0, STEEL, 8); wheel(0.85, 0.46, 0.46, e.wheel, 0, STEEL, 8);
      V(-0.85, 0.52, 1.75, 0.3, STEEL, 0.12); B(-0.3, 0.3, 0.6, 0.36, DARK); Pg([0.7, 0.5, 1.4, 0.44, 1.1, 0.95, 0.7, 0.95], STEEL2);
      Gl(-0.8, 0.6, 1.5, 0.05, RED); rv(-0.75, 0.72, 1.5, 6);
      Pg([-0.85, 0.82, -1.3, 0.4, -0.5, 0.52], L.gang.flag);
      knightFigure(-0.15, 0.84, 1, '#8b8f96', ORANGE, L.gang.acc, charging ? -0.03 : (dazed ? -0.5 : 0.5), 2.9, RED);
      if (dazed) stars(-0.2, 2.35, 0.4, t);
    }
    // ---- the new crews
    function drawVespa(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, w = e.weave || 0, z = e.lz, armA = 1.25;
      g.rotate(w * 0.05);
      if (z && !z.done && z.t < 0.5) { var u = clamp(1 - z.t / 0.5, 0, 1); armA = e.st === 'back' ? 1.4 + u * 1.7 : 1.6 - u * 2.3; }
      flame(-0.88, 0.34, 0.3 + (abs(e.vx) > 12 ? 0.35 : 0), 0.06, t);
      wheel(-0.55, 0.27, 0.27, e.wheel, 0, STEEL2, 5); wheel(0.62, 0.27, 0.27, e.wheel, 0, STEEL2, 5);
      B(-0.35, 0.3, 0.8, 0.1, DARK);
      g.fillStyle = G.paint; g.beginPath(); g.moveTo(-0.9, 0.38); g.quadraticCurveTo(-0.92, 0.98, -0.34, 0.96); g.lineTo(0.02, 0.88); g.lineTo(0.06, 0.38); g.closePath(); g.fill();
      g.fillStyle = HI; g.fillRect(-0.62, 0.88, 0.5, 0.05);
      g.fillStyle = dk(G.paint); g.fillRect(-0.85, 0.42, 0.85, 0.08);
      g.fillStyle = G.paint; g.beginPath(); g.moveTo(0.34, 0.36); g.lineTo(0.56, 0.36); g.quadraticCurveTo(0.7, 0.9, 0.5, 1.16); g.lineTo(0.37, 1.12); g.closePath(); g.fill();
      Bf(0.39, 0.46, 0.06, 0.55, dk(G.paint));
      g.fillStyle = G.paint2; g.beginPath(); g.moveTo(0.28, 0.3); g.quadraticCurveTo(0.62, 0.78, 0.96, 0.3); g.lineTo(0.86, 0.3); g.quadraticCurveTo(0.62, 0.62, 0.38, 0.3); g.closePath(); g.fill();
      Tk(0.47, 1.08, 0.58, 1.3, 0.07, STEEL2); B(0.42, 1.27, 0.34, 0.12, G.paint);
      Ci(0.8, 1.33, 0.085, '#fff3c8'); glow(0.95, 1.33, 0.45, 0.25, C_GOLD, 0.35);
      B(-0.62, 0.95, 0.56, 0.1, '#2a2018');
      Ci(-0.94, 0.68, 0.2, TYRE); Ci(-0.94, 0.68, 0.1, STEEL);
      Ln([-0.78, 0.95, -1.0, 2.0], 0.035, DARK);
      jolly(-1.0, 2.0, 0.45, 0.28, L, t);
      pirate(-0.33, 0.95, 0.82, L, t, armA);
      g.save(); g.translate(HX, HY); g.rotate(armA);
      Bf(0.0, -0.08, 0.06, 0.16, '#d9a820');
      Pg([0.06, -0.035, 0.62, -0.07, 0.72, 0.03, 0.06, 0.035], '#dfe6ea'); Bf(0.06, 0.0, 0.6, 0.02, '#ffffff');
      g.restore();
      if (z && !z.done && z.t < 0.2) { g.globalAlpha = 0.5; g.strokeStyle = '#ffffff'; g.lineWidth = 0.05; g.beginPath(); g.arc(HX, HY, 0.7, e.st === 'back' ? 1.6 : -0.9, e.st === 'back' ? 3.1 : 1.4); g.stroke(); g.globalAlpha = 1; }
    }
    function drawMotocarro(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, L2 = e.look2 || L, i;
      for (i = 0; i < 3; i++) { var u = ((t * 1.4 + i / 3 + e.slot * 0.3) % 1); g.globalAlpha = 0.3 * (1 - u); Ci(-1.25 - u * 1.4, 0.42 + u * 0.7, 0.12 + u * 0.3, '#cfc8ba'); }
      g.globalAlpha = 1;
      wheel(-0.72, 0.3, 0.3, e.wheel, 0, STEEL2, 5); wheel(0.88, 0.3, 0.3, e.wheel, 0, STEEL2, 5);
      V(-1.22, 0.42, 1.42, 0.44, G.paint2, 0.14);
      for (i = 0; i < 4; i++) Bf(-1.15 + i * 0.34, 0.5, 0.05, 0.3, dk(G.paint2));
      V(-1.1, 0.86, 0.38, 0.3, '#7a5a3a', 0.08); Bf(-1.1, 0.98, 0.38, 0.04, '#5e442c');
      for (i = 0; i < 3; i++) { B(-0.62 + i * 0.12, 0.86, 0.08, 0.26, '#3f8a5e'); Bf(-0.6 + i * 0.12, 1.12, 0.04, 0.08, '#2f6a46'); }
      g.fillStyle = G.paint; g.beginPath(); g.moveTo(0.15, 0.42); g.lineTo(0.15, 1.56); g.lineTo(0.74, 1.56); g.quadraticCurveTo(1.14, 1.36, 1.14, 0.92); g.lineTo(1.12, 0.42); g.closePath(); g.fill();
      g.fillStyle = lt(G.paint); g.fillRect(0.15, 1.5, 0.6, 0.06);
      Bf(0.42, 1.0, 0.52, 0.42, '#1d2b33'); Pg([0.5, 1.4, 0.64, 1.4, 0.48, 1.06], 'rgba(255,255,255,0.22)');
      B(0.54, 1.02, 0.2, 0.22, L.skin); Bf(0.64, 1.12, 0.04, 0.04, '#111');
      Bf(0.15, 0.62, 0.97, 0.06, G.acc);
      Ci(1.1, 0.82, 0.08, '#fff3c8'); glow(1.22, 0.82, 0.45, 0.28, C_GOLD, 0.3);
      // mast and crow's nest
      Tk(-0.55, 0.86, -0.55, 2.12, 0.09, '#7a5a3a');
      Ln([-0.55, 2.0, 0.15, 1.52], 0.025, '#5e442c'); Ln([-0.55, 2.0, -1.2, 0.86], 0.025, '#5e442c');
      var spot = e.st === 'spot', thr = e.throwT > 0;
      pirate(-0.55, 2.05, 0.72, L2, t, spot ? 0.15 : (thr ? 2.7 : 1.9));
      if (spot) {
        g.save(); g.translate(HX, HY); g.rotate(0.15); B(-0.05, -0.05, 0.5, 0.1, '#d9a820'); g.restore();
        glow(HX + 0.5, HY + 0.08, 0.35, 0.35, '255,255,255', 0.6 + 0.4 * sin(t * 30));
      } else if (!thr) { B(HX - 0.06, HY, 0.12, 0.24, '#3f8a5e'); }
      V(-0.95, 2.0, 0.8, 0.42, '#7a5a3a', 0.1); Bf(-0.95, 2.12, 0.8, 0.05, STEEL2); Bf(-0.95, 2.3, 0.8, 0.05, STEEL2);
      Ln([-0.9, 2.4, -0.9, 3.05], 0.045, DARK);
      jolly(-0.9, 3.05, 0.55, 0.34, L, t);
    }
    function drawCatapulta(e, t) {
      var L = e.look || DEF_LOOK, i, a = 1.2, z = e.lobZ, kind;
      if (e.st === 'load' && z && !z.launched) { var u = clamp(1 - (z.t - z.lob.dur) / max(0.1, z.T - z.lob.dur), 0, 1); a = 1.2 + (u * u * (3 - 2 * u)) * 2.48; }
      else if (e.armT > 0) { var v = e.armT / 0.5; a = 1.2 + v * v * v * 2.48; }
      kind = e.st === 'load' ? ((e.shots || 0) % 2 ? 'pastizzone' : 'barrel') : (((e.shots || 0) + 1) % 2 ? 'pastizzone' : 'barrel');
      woodWheel(-0.9, 0.48, 0.48, 0); woodWheel(0.95, 0.48, 0.48, 0);
      V(-1.45, 0.52, 2.9, 0.3, '#7a5a3a', 0.14); Bf(-1.0, 0.52, 0.08, 0.3, STEEL2); Bf(0.6, 0.52, 0.08, 0.3, STEEL2);
      Tk(-0.35, 0.82, 0.2, 1.9, 0.15, '#5e442c'); Tk(0.75, 0.82, 0.2, 1.9, 0.15, '#5e442c');
      B(0.95, 0.82, 0.35, 0.3, '#5a6a4a'); Bf(0.95, 0.94, 0.35, 0.05, DARK);
      Pg([0.95, 1.12, 1.15, 1.26, 1.35, 1.12, 1.15, 1.0], '#e8b54a');
      var crank = e.st === 'load' ? t * 6 : 0;
      Ci(-0.85, 1.05, 0.2, '#5e442c'); Tk(-0.85, 1.05, -0.85 + cos(crank) * 0.3, 1.05 + sin(crank) * 0.3, 0.06, STEEL2);
      Ln([-0.85, 1.05, 0.2 + cos(a + PI) * 0.6, 1.88 + sin(a + PI) * 0.6], 0.03, '#c9b58a');
      pirate(-1.2, 0.84, 0.82, L, t, e.st === 'load' ? crank : -0.2, true);
      g.save(); g.translate(0.2, 1.88); g.rotate(a);
      B(-0.75, -0.08, 2.95, 0.16, '#8a6440'); Bf(0.6, -0.1, 0.08, 0.2, STEEL2);
      B(-0.95, -0.3, 0.38, 0.55, STEEL2); Bf(-0.95, -0.05, 0.38, 0.06, DARK);
      B(1.95, 0.08, 0.36, 0.2, '#5e442c');
      if (e.st === 'load' || e.st === 'wait') {
        if (kind === 'barrel') { B(1.97, 0.26, 0.32, 0.38, '#5a6a4a'); Bf(1.97, 0.4, 0.32, 0.05, DARK); }
        else { Pg([1.92, 0.38, 2.13, 0.6, 2.34, 0.38, 2.13, 0.24], '#e8b54a'); Pg([2.0, 0.38, 2.13, 0.5, 2.26, 0.38, 2.13, 0.3], '#f7dc8a'); }
      }
      g.restore();
      Ci(0.2, 1.88, 0.12, STEEL);
      if (e.st === 'load' && z && z.t - z.lob.dur < 0.45) glow(0.2 + cos(a) * 2.1, 1.88 + sin(a) * 2.1, 0.7, 0.7, C_FIRE, 0.5);
      Ln([-1.35, 0.82, -1.35, 2.7], 0.05, DARK);
      jolly(-1.35, 2.7, 0.7, 0.44, L, t);
    }
    function drawScudiero(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, bash = e.st === 'bash' && e.lz && e.lz.t < e.lT + 0.4, open = e.st === 'open' || e.stun > 0;
      var sa = 0;
      if (e.shieldOff) sa = 0; else if (open) sa = -1.15 * clamp((2.0 - max(0, e.tm)) * 3, 0, 1);
      if (bash) g.rotate(-0.05);
      flame(-1.25, 0.78, bash ? 0.95 : 0.4, 0.09, t);
      wheel(-0.85, 0.32, 0.32, e.wheel, 6, STEEL2, 5); wheel(0.0, 0.32, 0.32, e.wheel, 6, STEEL2, 5); wheel(0.85, 0.32, 0.32, e.wheel, 6, STEEL2, 5);
      V(-1.22, 0.45, 2.1, 0.5, G.paint2, 0.16); rv(-1.12, 0.78, 1.9, 8); hazard(-1.22, 0.47, 0.5, 0.14);
      B(-1.25, 0.95, 0.22, 0.6, STEEL); Bf(-1.25, 1.55, 0.22, 0.06, DARK);
      pirate(-0.25, 0.95, 0.95, L, t, open ? 0.9 : -0.05, true);
      if (open && !e.shieldOff) stars(-0.3, 2.35, 0.35, t);
      if (e.shieldOff) {
        V(0.85, 0.45, 0.3, 0.45, STEEL2, 0.1);
        Pg([0.85, 0.9, 0.95, 1.08, 1.05, 0.92, 1.12, 1.1, 1.15, 0.9], STEEL2);
        sparks(1.0, 1.0, t, e.slot + 0.3);
      } else {
        g.save(); g.translate(0.9, 0.45); g.rotate(sa);
        V(0, 0, 0.42, 1.95, STEEL, 0.16);
        Bf(0, 0.62, 0.42, 0.05, dk(STEEL)); Bf(0, 1.28, 0.42, 0.05, dk(STEEL));
        for (var i = 0; i < 3; i++) rv(0.06, 0.24 + i * 0.65, 0.3, 3);
        hazard(0, 0.02, 0.42, 0.14);
        Bf(0.1, 1.92, 0.22, 0.03, G.acc);
        for (i = 0; i < 4; i++) Pg([0.42, 0.25 + i * 0.45, 0.82, 0.33 + i * 0.45, 0.42, 0.43 + i * 0.45], BONE);
        rust(0.0, 0.0, 0.42, 1.95, 3, e.slot + 1);
        Ln([0.21, 1.95, 0.21, 2.45], 0.04, DARK);
        g.restore();
        if (!open) jolly(0.9 + 0.21, 2.9, 0.55, 0.34, L, t);
      }
      if (bash) glow(1.4, 1.2, 0.9, 1.3, C_RED, 0.35 + 0.25 * sin(t * 25));
    }
    function drawZattera(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, i, rc = e.recoil > 0 ? e.recoil * 0.6 : 0, fuse = e.st === 'fuse';
      wheel(-1.1, 0.3, 0.3, e.wheel, 0, RUST2, 5); wheel(0.0, 0.3, 0.3, e.wheel, 0, RUST2, 5); wheel(1.1, 0.3, 0.3, e.wheel, 0, RUST2, 5);
      for (i = 0; i < 3; i++) {
        var x0 = -1.55 + i * 1.05;
        V(x0, 0.4, 0.98, 0.44, i === 1 ? RUST : G.paint2, 0.12);
        Bf(x0 + 0.18, 0.4, 0.06, 0.44, DARK); Bf(x0 + 0.74, 0.4, 0.06, 0.44, DARK);
      }
      V(-1.62, 0.84, 3.24, 0.14, '#7a5a3a', 0.1);
      for (i = 0; i < 6; i++) Bf(-1.5 + i * 0.55, 0.86, 0.03, 0.1, '#4a3424');
      B(-0.38, 0.98, 0.1, 2.05, '#7a5a3a');
      Bf(-1.15, 2.78, 1.6, 0.06, '#5e442c'); Bf(-1.15, 1.36, 1.6, 0.05, '#5e442c');
      Ln([-0.33, 3.02, 0.95, 0.98], 0.025, '#4a3424'); Ln([-0.33, 3.02, -1.6, 0.98], 0.025, '#4a3424');
      var f = sin(t * 3.2 + L.phase) * 0.08;
      g.fillStyle = G.sail; g.beginPath(); g.moveTo(-1.1, 2.76); g.lineTo(0.4, 2.76);
      g.quadraticCurveTo(0.78 + f, 2.07, 0.4, 1.4); g.lineTo(-1.1, 1.4); g.quadraticCurveTo(-0.82 + f, 2.07, -1.1, 2.76); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(-1.0, 1.42, 0.3, 1.32);
      Bf(0.05, 1.6, 0.22, 0.18, dk(G.sail)); Bf(-0.9, 2.4, 0.18, 0.16, dk(G.sail));
      emblem(-0.32 + f, 2.06, 0.3, L);
      Ln([-0.33, 3.0, -0.33, 3.2], 0.04, DARK);
      Pg([-0.33, 3.2, -0.85, 3.12 + f, -0.33, 3.02], G.acc);
      B(0.6 - rc, 0.98, 0.55, 0.22, '#5e442c'); Ci(0.75 - rc, 0.98, 0.1, STEEL2); Ci(1.05 - rc, 0.98, 0.1, STEEL2);
      g.save(); g.translate(0.92 - rc, 1.24); g.rotate(0.55);
      B(-0.3, -0.14, 1.05, 0.28, '#2a2523'); Bf(0.72, -0.17, 0.12, 0.34, STEEL); Bf(-0.3, -0.06, 0.1, 0.12, STEEL2);
      g.restore();
      if (fuse) { fireUp(0.6 - rc, 1.32, 0.05, 0.16 + 0.08 * sin(t * 40), t, 3); glow(0.6 - rc, 1.38, 0.4, 0.4, C_FIRE, 0.7); }
      if (e.recoil > 0) { g.globalAlpha = e.recoil * 1.5; Ci(1.55, 1.85, 0.35, '#d8d0c0'); Ci(1.85, 2.0, 0.25, '#e8e0d0'); g.globalAlpha = 1; }
      pirate(0.1, 0.98, 0.82, L, t, fuse ? -0.25 : -0.8, true);
    }

    // ---- bosses (origin on the ground under the middle; bosses always face +x except the knight)
    // ---- Tung Tung Tung Sahur: a tall living log of voxel planks, big round eyes, stubby limbs and a wooden bat.
    // Facing +x. Origin = ground contact between the feet. e.hitT = bat down on the road (drum), e.st 'windup' =
    // bat raised, e.swingT = the bonk. Used by the café cameo too (e.cameo: no running, looks at the audience).
    var BARK = '#8a5a2e', BARK2 = '#6e4422', BARK3 = '#a8743e', HEART = '#e8c98f', RING = '#b88a52', BATW = '#e2c290';
    // painted pieces (art-src/special/tung.js, 1 unit = 1 cm, pivots = the joints of the old drawing below, which stays as the fallback)
    var TUNG = ['body', 'pupil', 'lid', 'brow', 'mouth', 'shout', 'arm_b', 'arm', 'fist', 'bat', 'leg_b', 'leg', 'sprout'], tungOk = false;
    function tungReady() {
      if (tungOk) return true; if (!(RB.paint && RB.paint.art && RB.paint.drawArt)) return false;
      var n = 0; TUNG.forEach(function (k) { var a = RB.paint.art('special/tung_' + k); if (a && a.ready) n++; }); return (tungOk = n === TUNG.length);
    }
    function tg(k, x, y, rot, sx, sy, a) { g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (sx != null) g.scale(sx, sy == null ? sx : sy); RB.paint.drawArt(g, 'special/tung_' + k, 0, 0, { scale: 0.01, alpha: a == null ? 1 : a }); g.restore(); }
    function paintTung(e, t) {
      var sp = abs(e.vx || 0), run = !e.cameo && sp > 0.6 && e.st !== 'drum', ph = (e.age || t) * (run ? 5 + sp * 0.9 : 0);
      var bob = run ? abs(sin(ph)) * 0.07 : (e.hitT > 0 ? -0.03 : 0), lA = run ? sin(ph) * 0.18 : 0, up = run ? Math.max(0, Math.cos(ph)) * 0.07 : 0, dn = run ? Math.max(0, -Math.cos(ph)) * 0.07 : 0;
      tg('leg_b', -0.155 + lA, up, run ? lA * 0.5 : 0); tg('leg', 0.155 - lA, dn, run ? -lA * 0.5 : 0);
      g.save(); g.translate(0, bob);
      tg('arm_b', -0.32, 1.25, -0.25 + (run ? sin(ph) * 0.5 : 0));
      tg('sprout', 0.08, 2.24, sin(t * 2.3) * 0.07 + (run ? -0.12 + sin(ph * 2) * 0.1 : 0));
      tg('body', 0, 0);
      var angry = e.st === 'windup' || e.st === 'bat' || e.swingT > 0, shout = e.hitT > 0 || angry || (e.cameo && sin(t * 7.3) > 0.6);
      var lx = e.cameo ? 0.01 : clamp((P.x - e.x) * 0.02, -0.04, 0.05), ly = e.cameo ? -0.01 : clamp((P.y - e.y - 1.6) * 0.02, -0.05, 0.04), bl = (t * 0.31) % 1 > 0.965 ? 1 : 0;
      tg('pupil', -0.04 + lx, 1.635 + ly, 0, angry ? 0.86 : 1); tg('pupil', 0.26 + lx, 1.635 + ly, 0, angry ? 0.86 : 1);
      if (bl) { tg('lid', -0.04, 1.64, 0, 0.86, -0.72); tg('lid', 0.26, 1.64, 0, 0.86, -0.72); }
      if (bl || angry) { tg('lid', -0.04, 1.64 + (bl ? 0 : 0.05), 0, 0.86, bl ? 0.86 : 0.62); tg('lid', 0.26, 1.64 + (bl ? 0 : 0.05), 0, 0.86, bl ? 0.86 : 0.62); }
      if (angry) { tg('brow', -0.05, 1.775, -0.42, 1.05); tg('brow', 0.27, 1.775, 0.42, -1.05, 1.05); }
      else { var bu = shout ? 0.05 : 0.015 * sin(t * 1.7); tg('brow', -0.05, 1.845 + bu, 0.1, 0.92); tg('brow', 0.27, 1.845 + bu, -0.1, -0.92, 0.92); }
      if (shout) tg('shout', 0.12, 1.29, 0, 1, 1 + 0.08 * sin(t * 31)); else tg('mouth', 0.12, 1.32);
      var ba = -0.55;
      if (e.cameo) ba = e.hitT > 0 ? -1.15 : -0.35;
      else if (e.st === 'windup' || e.st === 'bat') ba = 1.9;
      else if (e.swingT > 0) ba = lerp(-1.25, 1.2, clamp(e.swingT / 0.3, 0, 1) * 0.6);
      else if (e.hitT > 0) ba = -1.2;
      else if (e.st === 'drum') ba = -0.2;
      g.save(); g.translate(0.3, 1.22); g.rotate(ba); tg('arm', 0, 0); tg('bat', 0, 0); tg('fist', 0, 0); g.restore();
      g.restore();
      if (!e.cameo) { g.globalAlpha = 1; glow(0.1, 1.64 + bob, 0.55, 0.35, C_GOLD, 0.12); }
    }
    function drawTung(e, t) {
      if (tungReady()) { paintTung(e, t); return; }
      var sp = abs(e.vx || 0), run = !e.cameo && sp > 0.6 && e.st !== 'drum';
      var ph = (e.age || t) * (run ? 5 + sp * 0.9 : 0);
      var bob = run ? abs(sin(ph)) * 0.07 : (e.hitT > 0 ? -0.03 : 0);
      var lA = run ? sin(ph) * 0.18 : 0, lB = -lA;
      // legs + blocky feet
      B(-0.24 + lA, 0, 0.17, 0.46, BARK2); B(-0.27 + lA, 0, 0.26, 0.09, '#3a2414');
      B(0.07 + lB, 0, 0.17, 0.46, BARK); B(0.05 + lB, 0, 0.27, 0.09, '#3a2414');
      g.save(); g.translate(0, bob);
      // the log: planks of bark with darker grain, a lighter edge, two knots
      V(-0.36, 0.42, 0.72, 1.78, BARK, 0.14);
      Bf(-0.36, 0.42, 0.1, 1.78, BARK3);
      Bf(-0.13, 0.5, 0.035, 1.6, BARK2); Bf(0.08, 0.46, 0.03, 1.2, BARK2); Bf(0.24, 0.9, 0.03, 1.25, BARK2);
      Bf(-0.22, 0.95, 0.12, 0.08, BARK2); Bf(-0.2, 0.93, 0.08, 0.12, '#4a2c16');
      Bf(0.15, 0.62, 0.1, 0.07, BARK2);
      // sawn top with tree rings and a sprout
      B(-0.36, 2.2, 0.72, 0.1, HEART);
      Bf(-0.26, 2.235, 0.52, 0.025, RING); Bf(-0.14, 2.26, 0.28, 0.02, RING);
      Bf(0.04, 2.3, 0.04, 0.2, '#5a7a2a'); Pg([0.08, 2.46, 0.26, 2.56, 0.12, 2.4], '#7fb64a');
      // face: brows, big eyes (pupils on the rider), mouth
      var angry = e.st === 'windup' || e.st === 'bat' || e.swingT > 0, shout = e.hitT > 0 || angry || (e.cameo && sin(t * 7.3) > 0.6);
      var lx = e.cameo ? 0.02 : clamp((P.x - e.x) * 0.02, -0.04, 0.05), ly = e.cameo ? -0.01 : clamp((P.y - e.y - 1.6) * 0.02, -0.04, 0.04);
      Bf(-0.16, 1.5, 0.24, 0.28, '#fbf6ea'); Bf(0.14, 1.5, 0.24, 0.28, '#fbf6ea');
      Bf(-0.08 + lx, 1.57 + ly, 0.1, 0.12, '#141010'); Bf(0.22 + lx, 1.57 + ly, 0.1, 0.12, '#141010');
      Bf(-0.06 + lx, 1.65 + ly, 0.03, 0.03, '#ffffff'); Bf(0.24 + lx, 1.65 + ly, 0.03, 0.03, '#ffffff');
      if (angry) { Pg([-0.18, 1.86, 0.1, 1.8, 0.1, 1.86, -0.18, 1.92], '#3a2414'); Pg([0.12, 1.8, 0.4, 1.86, 0.4, 1.92, 0.12, 1.86], '#3a2414'); }
      else { Bf(-0.17, 1.84, 0.26, 0.05, '#3a2414'); Bf(0.13, 1.84, 0.26, 0.05, '#3a2414'); }
      if (shout) { Bf(0.02, 1.2, 0.24, 0.18, '#2a1208'); Bf(0.05, 1.2, 0.18, 0.05, '#c0443a'); }
      else Bf(0.02, 1.3, 0.24, 0.045, '#2a1208');
      // back arm (hangs / swings while running)
      g.save(); g.translate(-0.32, 1.25); g.rotate(-0.25 + (run ? sin(ph) * 0.5 : 0)); B(-0.08, -0.5, 0.15, 0.5, BARK2); g.restore();
      // front arm + bat: carried forward, down on the road for a "tung", raised for the bonk, then swung
      var ba = -0.55;
      if (e.cameo) ba = e.hitT > 0 ? -1.15 : -0.35;
      else if (e.st === 'windup' || e.st === 'bat') ba = 1.9;
      else if (e.swingT > 0) ba = lerp(-1.25, 1.2, clamp(e.swingT / 0.3, 0, 1) * 0.6);
      else if (e.hitT > 0) ba = -1.2;
      else if (e.st === 'drum') ba = -0.2;
      g.save(); g.translate(0.3, 1.22); g.rotate(ba);
      B(0, -0.07, 0.36, 0.15, BARK);                                    // forearm
      Pg([0.3, -0.035, 1.3, -0.08, 1.38, -0.04, 1.38, 0.04, 1.3, 0.08, 0.3, 0.035], BATW);   // the bat: thin handle, fat barrel
      Bf(0.3, -0.04, 0.16, 0.08, '#3a2a1e');                            // grip tape
      Bf(0.8, -0.015, 0.45, 0.02, 'rgba(120,80,40,0.45)');
      B(0.26, -0.09, 0.12, 0.18, BARK3);                                // fist
      g.restore();
      g.restore();
      // a warm glow on the eyes at night so he reads in the dark
      if (!e.cameo) { g.globalAlpha = 1; glow(0.1, 1.64 + bob, 0.55, 0.35, C_GOLD, 0.18); }
    }
    mgrDrawTung = function (ctx, e, t) { g = ctx; drawTung(e, t); };

    function weakPoint(x, y, r, b, t) {
      var on = isWeak(b);
      Ci(x, y, r * 1.15, '#15110f'); Ci(x, y, r, DARK);
      if (on) {
        var p = 0.75 + 0.25 * sin(t * 14);
        glow(x, y, r * 3.4 * p, r * 3.4 * p, C_CYAN, 0.9);
        Ci(x, y, r * 0.78, CYAN); Ci(x, y, r * 0.38, '#eaffff');
        g.strokeStyle = CYAN; g.lineWidth = r * 0.16;
        g.beginPath(); g.arc(x, y, r * 1.5, t * 3, t * 3 + 1.1); g.stroke();
        g.beginPath(); g.arc(x, y, r * 1.5, t * 3 + PI, t * 3 + PI + 1.1); g.stroke();
      } else { Ci(x, y, r * 0.7, '#1f5560'); Ci(x, y, r * 0.3, '#2f8f9f'); Bf(x - r * 0.3, y + r * 0.2, r * 0.25, r * 0.15, 'rgba(255,255,255,0.35)'); }
    }
    var OUT_PESC = [-3.3, 2.5, -2.9, 0.25, 2.6, 0.25, 3.5, 2.75, 3.45, 3.6, 3.05, 2.2, 1.45, 2.1, 1.42, 3.45, 0.5, 3.45, 0.5, 2.0, -1.75, 2.0, -1.85, 3.1, -2.75, 3.05, -2.95, 2.1, -3.3, 3.3];
    var CR_PESC = [[0.3, 1.2, 1.9, 1.5, 1.4, 1.9, 1.15], [0.5, -1.6, 1.0, -1.2, 1.5, -1.5, 1.85], [0.7, 0.2, 1.95, 0.5, 1.5, 0.1, 1.2, 0.45, 0.95], [0.85, -2.6, 1.9, -2.2, 1.4, -2.5, 1.0]];
    function drawPescatore(b, t) {
      var stun = b.st === 'stun', wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), i;
      stunAura(b, 0, 2.0, 4.8, 3.2, t);
      gwheel(-2.3, 0.6, 0.6, b.wheel, 0, RUST2, 6); gwheel(-0.6, 0.6, 0.6, b.wheel, 0, RUST2, 6); gwheel(2.0, 0.6, 0.6, b.wheel, 0, RUST2, 6);
      V(-2.95, 0.62, 5.7, 0.22, STEEL2, 0.12); rv(-2.8, 0.68, 5.4, 12);
      // outboard motor at the stern with a spinning propeller
      V(-3.8, 0.95, 0.55, 0.92, '#3a3532', 0.12); Bf(-3.75, 1.55, 0.45, 0.07, ORANGE); Bf(-3.8, 1.2, 0.55, 0.04, DARK);
      Tk(-3.52, 0.95, -3.52, 0.42, 0.12, STEEL2);
      g.globalAlpha = 0.65; g.fillStyle = STEEL; g.beginPath(); g.ellipse(-3.52, 0.38, 0.07, 0.06 + 0.28 * abs(sin(t * 23)), 0, 0, TAU); g.fill(); g.globalAlpha = 1;
      if (stun || wr > 0.55) smokeStack(-3.55, 1.95, t, 0.3, true); else { flame(-3.8, 1.4, 0.6, 0.1, t); glow(-4.1, 1.4, 0.6, 0.35, C_FIRE, 0.35); }
      // the luzzu: planked hull in the old colours, high stem and stern posts
      Pg([-3.3, 2.5, -2.9, 0.85, 2.6, 0.85, 3.5, 2.75, 2.5, 1.95, -2.5, 1.95], '#1f6fb5');
      Pg([-3.12, 1.75, -2.9, 0.85, 2.6, 0.85, 3.02, 1.75], '#f2c230');
      Pg([-3.0, 1.25, -2.9, 0.85, 2.6, 0.85, 2.8, 1.25], '#c8372d');
      Bf(-3.06, 1.5, 6.0, 0.1, '#2f8a4a');
      g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 0.035; g.beginPath();
      g.moveTo(-3.05, 1.08); g.lineTo(2.7, 1.08); g.moveTo(-3.1, 1.38); g.lineTo(2.88, 1.38); g.moveTo(-3.16, 1.65); g.lineTo(2.98, 1.65); g.moveTo(-3.22, 2.2); g.lineTo(3.25, 2.3);
      for (i = 0; i < 9; i++) { g.moveTo(-2.6 + i * 0.62, 0.9); g.lineTo(-2.6 + i * 0.62, 0.98); }
      g.stroke();
      Pg([-2.9, 0.85, 2.6, 0.85, 2.72, 1.02, -2.98, 1.02], 'rgba(0,0,0,0.25)');
      Bf(-2.5, 1.9, 5.0, 0.09, HI); V(-2.55, 1.95, 5.1, 0.1, '#7a5a3a', 0.08);
      Tk(3.15, 2.0, 3.42, 3.55, 0.22, '#c8372d'); Bf(3.3, 3.5, 0.26, 0.12, '#2f8a4a');
      Tk(-3.0, 2.0, -3.25, 3.25, 0.2, '#c8372d'); Bf(-3.38, 3.2, 0.26, 0.12, '#2f8a4a');
      // lantern on the stern post
      B(-3.42, 3.32, 0.22, 0.26, '#3a3532'); Bf(-3.38, 3.36, 0.14, 0.16, '#ffd88a'); glow(-3.31, 3.44, 0.7, 0.7, C_GOLD, 0.45 + 0.1 * sin(t * 11));
      if (wr > 0.45) hole(-1.5, 1.05, 0.6, 0.38);
      if (wr > 0.7) hole(0.9, 1.15, 0.5, 0.42);
      cracks(CR_PESC, wr, t);
      // the eye of Osiris on the bow (it glares red before an attack)
      glow(2.35, 1.6, 0.8, 0.55, C_RED, wu * 0.85);
      g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(2.35, 1.6, 0.42, 0.22, 0, 0, TAU); g.fill();
      Ci(2.33, 1.6, 0.17, wu > 0.3 ? '#c8372d' : '#1b4f8a'); Ci(2.3, 1.6, 0.08, '#0b0b0b'); Ci(2.27, 1.65, 0.035, '#ffffff');
      Ln([1.9, 1.84, 2.35, 1.95, 2.8, 1.8], 0.06, '#0b0b0b'); Ln([2.1, 1.38, 2.0, 1.14], 0.05, '#0b0b0b');
      // wheelhouse
      V(-1.75, 2.05, 1.1, 0.9, '#e8dcc0', 0.16); Bf(-1.6, 2.45, 0.38, 0.32, '#ffd88a'); Bf(-1.6, 2.6, 0.38, 0.03, '#7a5a3a');
      glow(-1.41, 2.61, 0.55, 0.45, C_GOLD, 0.3 + 0.08 * sin(t * 7)); V(-1.85, 2.95, 1.32, 0.12, '#c8372d', 0.1);
      if (wr > 0.35) smokeStack(-1.2, 3.1, t, 0.7, wr > 0.6);
      // fish barrels in the stern (the barrel catapult glows before 'barrels')
      if (na === 'barrels') glow(-2.3, 2.3, 1.0, 0.8, C_FIRE, wu * 0.8);
      V(-2.75, 1.95, 0.42, 0.55, RUST, 0.1); V(-2.28, 1.95, 0.42, 0.55, '#5a6a4a', 0.1); Bf(-2.75, 2.18, 0.42, 0.05, DARK); Bf(-2.28, 2.18, 0.42, 0.05, DARK);
      // mast, patched lateen sail and a pennant
      B(-0.15, 1.95, 0.16, 2.6, '#7a5a3a');
      var sw = sin(t * 3 + b.x * 0.2) * 0.14, sw2 = sin(t * 3 + 1.3) * 0.1;
      g.fillStyle = '#d8c8a0'; g.beginPath(); g.moveTo(-0.05, 4.45); g.quadraticCurveTo(-1.0 - sw2, 4.0, -1.95 - sw, 3.3); g.quadraticCurveTo(-0.9, 2.8 + sw2, -0.05, 2.3); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.13)'; g.beginPath(); g.moveTo(-0.05, 3.6); g.lineTo(-1.2 - sw, 3.25); g.lineTo(-0.05, 2.9); g.fill();
      Bf(-0.8, 3.5, 0.24, 0.2, '#b89a68'); Bf(-0.5, 2.85, 0.2, 0.18, '#a8874f');
      if (wr > 0.6) Pg([-0.7, 3.2, -0.95, 3.0, -0.55, 2.95], '#2a2018');
      Pg([-0.07, 4.55, -0.75, 4.45 + sw2, -0.07, 4.35], '#c8372d');
      // net arm with a swinging net bundle
      var up = na === 'net' ? wu * 0.6 : 0, tx = -1.3, ty = 3.9 + up, pa = sin(t * 2.4) * 0.28;
      Tk(0, 3.6, tx, ty, 0.1, STEEL2);
      if (!(b.atk && b.atk.id === 'net' && b.atk.t > 0.4)) {
        var nx = tx + sin(pa) * 0.55, ny = ty - cos(pa) * 0.55;
        Ln([tx, ty, nx, ny], 0.03, '#c9b58a');
        if (na === 'net') glow(nx, ny, 0.9, 0.9, C_FIRE, wu * 0.8);
        g.globalAlpha = 0.9; Ci(nx, ny - 0.1, 0.36, '#7a8a6a'); g.globalAlpha = 1;
        Ln([nx - 0.3, ny - 0.3, nx + 0.25, ny + 0.1, nx - 0.3, ny + 0.1, nx + 0.25, ny - 0.3], 0.03, DARK);
        Ci(nx - 0.3, ny - 0.38, 0.07, ORANGE); Ci(nx + 0.3, ny - 0.38, 0.07, ORANGE);
      }
      // dried fish on a line
      Ln([0.0, 3.0, 1.4, 2.5], 0.02, '#c9b58a');
      for (i = 0; i < 3; i++) { var fx0 = 0.35 + i * 0.36, fy0 = 2.87 - i * 0.13; Pg([fx0, fy0, fx0 - 0.06, fy0 - 0.3, fx0 + 0.06, fy0 - 0.3], '#b8c4c8'); }
      // the fisherman: oilskin, white beard, straw hat and a smoking pipe
      V(0.7, 1.95, 0.5, 0.75, '#e0b020', 0.1); Bf(0.7, 2.25, 0.5, 0.05, '#a87e10');
      B(0.76, 2.7, 0.4, 0.36, '#c98a5a');
      Pg([0.74, 2.82, 1.2, 2.82, 1.12, 2.58, 0.95, 2.5, 0.8, 2.62], '#ece6da');
      Bf(1.02, 2.9, 0.08, 0.07, '#111'); if (wu > 0.2) glow(1.06, 2.93, 0.25, 0.2, C_RED, wu);
      Pg([0.5, 3.06, 0.96, 3.42, 1.42, 3.06], '#d8c070'); Bf(0.5, 3.02, 0.92, 0.07, '#9a8040'); Bf(0.62, 3.1, 0.7, 0.05, '#c8372d');
      Bf(1.15, 2.74, 0.22, 0.05, '#4a3424'); Bf(1.33, 2.74, 0.07, 0.12, '#4a3424');
      for (i = 0; i < 3; i++) { var pu = ((t * 0.7 + i / 3) % 1); g.globalAlpha = 0.45 * (1 - pu); Ci(1.38 - pu * 0.6, 2.95 + pu * 0.9, 0.05 + pu * 0.12, '#e8e4dc'); }
      g.globalAlpha = 1;
      Tk(1.1, 2.5, 1.6, 2.2 + (stun ? sin(t * 20) * 0.1 : 0), 0.13, '#e0b020');
      if (stun) stars(1.0, 3.6, 0.45, t);
      if (wr > 0.6) sparks(-0.4, 1.3, t, 0.2);
      weakPoint(-2.75, 1.62, 0.3, b, t);
      if (isWeak(b)) outline(OUT_PESC, t);
    }
    var OUT_ROTT = [-4.5, 0.25, 4.5, 0.25, 5.3, 1.05, 4.3, 2.8, 4.3, 3.95, 2.6, 3.95, 2.5, 4.9, 1.4, 4.9, 1.0, 4.95, 0.3, 4.95, 0.2, 3.25, -2.2, 3.3, -3.9, 2.45, -4.85, 2.2, -4.85, 1.3, -4.5, 1.0];
    var CR_ROTT = [[0.3, 2.0, 3.3, 2.4, 2.9, 2.2, 2.4, 2.6, 2.0], [0.5, -3.0, 2.3, -2.6, 1.95, -2.9, 1.7], [0.65, 3.4, 1.7, 3.7, 2.2, 3.5, 2.6], [0.8, -1.0, 1.6, -0.6, 2.1, -1.0, 2.35]];
    function drawRottame(b, t) {
      var stun = b.st === 'stun', wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), i;
      stunAura(b, 0, 2.6, 6.0, 3.6, t);
      gwheel(-3.4, 0.85, 0.85, b.wheel, 10, RUST2, 8); gwheel(-1.5, 0.85, 0.85, b.wheel, 10, RUST2, 8); gwheel(2.9, 0.85, 0.85, b.wheel, 10, RUST2, 8);
      V(-4.5, 0.95, 8.9, 0.6, RUST2, 0.2); Gl(-4.4, 1.12, 8.6, 0.07, ORANGE); rv(-4.3, 1.3, 8.4, 18); hazard(-4.5, 0.98, 0.9, 0.42);
      hangChain(-0.8, 0.98, 0.65, t, 1); hangChain(0.5, 0.98, 0.5, t, 2.3);
      // armoured cab
      V(1.3, 1.55, 2.9, 2.1, RUST, 0.24); rust(1.3, 1.55, 2.9, 2.1, 6, 3);
      Bf(1.3, 2.35, 2.9, 0.05, dk(RUST)); rv(1.4, 3.45, 2.7, 9); rv(1.4, 1.65, 2.7, 9);
      Bf(2.6, 2.55, 1.4, 0.7, '#1d2b33'); Pg([2.75, 3.22, 3.05, 3.22, 2.85, 2.58, 2.6, 2.58], 'rgba(255,255,255,0.18)'); Gl(2.6, 2.5, 1.4, 0.05, CYAN); Bf(3.2, 2.55, 0.08, 0.7, RUST2);
      for (i = 0; i < 5; i++) Bf(4.25, 1.65 + i * 0.2, 0.22, 0.08, '#2a2523');
      Ci(4.3, 2.35, 0.17, '#fff1b8'); glow(4.5, 2.35, 1.1, 0.5, C_GOLD, 0.45);
      Pg([4.2, 0.95, 5.3, 1.05, 4.2, 1.6], BONE); Pg([4.2, 1.6, 5.0, 1.85, 4.2, 2.2], BONE); Pg([4.2, 2.2, 4.8, 2.5, 4.2, 2.8], BONE);
      V(1.5, 3.65, 2.4, 0.3, STEEL2, 0.14);
      if (wr > 0.4) hole(1.55, 1.85, 0.75, 0.55);
      // crown of exhaust pipes: he is a king
      for (i = 0; i < 4; i++) {
        var px = 1.6 + i * 0.55, ph = 0.5 + (i % 2) * 0.3;
        V(px, 3.95, 0.24, ph, STEEL, 0.08);
        Pg([px, 3.95 + ph, px + 0.12, 4.35 + ph, px + 0.24, 3.95 + ph], '#ffd34d');
        if (b.phase >= 2 || wr > 0.3) fireUp(px + 0.12, 4.4 + ph, 0.12, 0.45, t, i);
      }
      smokeStack(1.7, 4.9, t, 0, stun || wr > 0.5); smokeStack(3.1, 5.0, t, 0.45, stun || wr > 0.5);
      // the king on his throne behind the cab: fur cape, crown, a wrench for a sceptre
      V(0.2, 1.55, 1.0, 1.5, STEEL2, 0.14); Pg([0.15, 3.05, 0.25, 3.35, 0.35, 3.05], BONE); Pg([1.05, 3.05, 1.15, 3.35, 1.25, 3.05], BONE);
      V(0.35, 3.05, 0.7, 0.9, '#7a1410', 0.12); Bf(0.35, 3.05, 0.7, 0.12, '#ece6da'); Bf(0.62, 3.2, 0.06, 0.6, '#ffd34d');
      B(0.42, 3.95, 0.56, 0.5, BONE); Bf(0.5, 3.98, 0.4, 0.06, DARK);
      glow(0.75, 4.18, 0.5, 0.3, C_RED, 0.55 + 0.25 * wu + 0.1 * sin(t * 6)); Gl(0.55, 4.14, 0.15, 0.09, RED); Gl(0.78, 4.14, 0.15, 0.09, RED);
      Pg([0.38, 4.45, 0.46, 4.85, 0.6, 4.5, 0.7, 4.9, 0.8, 4.5, 0.94, 4.85, 1.02, 4.45], '#ffd34d'); Ci(0.7, 4.62, 0.06, '#d8342a'); Ci(0.5, 4.56, 0.04, '#2fa84a'); Ci(0.9, 4.56, 0.04, '#2fa84a');
      var sc = stun ? sin(t * 20) * 0.1 : 0;
      Tk(1.0, 3.6, 1.35, 4.3 + sc, 0.1, STEEL); Pg([1.25, 4.3 + sc, 1.3, 4.6 + sc, 1.42, 4.4 + sc, 1.5, 4.62 + sc, 1.5, 4.3 + sc], STEEL);
      // slewing platform with a junk pile
      V(-3.9, 1.55, 3.9, 0.9, RUST, 0.2); rv(-3.8, 2.28, 3.7, 10); rust(-3.9, 1.55, 3.9, 0.9, 5, 7);
      V(-1.25, 2.45, 0.6, 0.7, '#d8d4c8', 0.12); Bf(-1.2, 2.75, 0.5, 0.03, '#9a968c');
      Ci(-0.35, 2.7, 0.25, TYRE); Ci(-0.35, 2.7, 0.12, '#4a4440'); Ci(-0.35, 2.98, 0.25, TYRE); Ci(-0.35, 2.98, 0.12, '#4a4440');
      V(-3.0, 2.45, 1.6, 0.8, STEEL2, 0.16); Bf(-2.8, 2.7, 1.2, 0.08, ORANGE);
      if (wr > 0.7) { hole(-2.8, 2.55, 0.6, 0.45); fireUp(-2.5, 3.25, 0.2, 0.6, t, 5); }
      // the crane: hydraulic ram and a lattice boom reaching back over the bike
      Tk(-0.9, 2.45, -2.75, 4.6, 0.26, STEEL); Tk(-0.9, 2.45, -1.9, 3.6, 0.16, '#c9c2b4');
      var ax = -2.2, ay = 3.0, bx = -1.6, by = 3.0, cx = -5.2, cy = 8.2;
      Tk(ax, ay, cx, cy, 0.22, RUST2); Tk(bx, by, cx, cy, 0.18, STEEL2);
      g.strokeStyle = RUST2; g.lineWidth = 0.08; g.beginPath();
      for (i = 0; i < 8; i++) {
        var u0 = i / 8, u1 = (i + 1) / 8;
        g.moveTo(ax + (cx - ax) * u0, ay + (cy - ay) * u0); g.lineTo(bx + (cx - bx) * u1, by + (cy - by) * u1);
        g.moveTo(bx + (cx - bx) * u1, by + (cy - by) * u1); g.lineTo(ax + (cx - ax) * u1, ay + (cy - ay) * u1);
      }
      g.stroke();
      Ln([0.8, 3.9, -5.2, 8.2], 0.05, DARK);
      Ci(-5.2, 8.2, 0.34, STEEL); Ci(-5.2, 8.2, 0.14, DARK);
      if (na === 'slam' || na === 'magnet') glow(-5.2, 8.2, 1.0, 1.0, na === 'magnet' ? C_BLUE : C_FIRE, wu * 0.9);
      if (wr > 0.55) sparks(-3.6, 5.6, t, 1.1);
      // electromagnet coils on the tail
      V(-4.85, 1.3, 0.36, 0.9, '#3a3532', 0.1);
      for (i = 0; i < 4; i++) Bf(-4.85, 1.38 + i * 0.2, 0.36, 0.08, '#c87a3a');
      if (na === 'magnet' || (b.atk && b.atk.id === 'magnet')) glow(-4.8, 1.75, 1.2, 1.0, C_BLUE, max(wu, b.atk && b.atk.id === 'magnet' ? 0.7 : 0));
      cracks(CR_ROTT, wr, t);
      if (wr > 0.35) smokeStack(2.6, 3.9, t, 0.8, true);
      weakPoint(-3.6, 2.0, 0.42, b, t);
      if (b.atk && b.atk.id === 'magnet') {
        g.globalAlpha = 0.35 + 0.25 * sin(t * 30);
        Ln([-4.4, 1.4, -8.5, 0.8], 0.09, '#9fd0ff'); Ln([-4.4, 1.9, -8.5, 1.9], 0.09, '#9fd0ff'); Ln([-4.4, 1.65, -8.0, 1.25 + sin(t * 17) * 0.2], 0.05, '#ffffff');
        g.globalAlpha = 1;
      }
      if (stun) stars(0.7, 5.3, 0.5, t);
      if (isWeak(b)) outline(OUT_ROTT, t);
    }
    var ballGrad = null, ballCtx = null;
    function drawRottameBall(b, t) {                   // in world space (not rotated with the truck)
      if (RB.bossArt && RB.bossArt.ball && RB.bossArt.ball(g, b, bv)) return;
      var tipX = b.x - 5.2, tipY = b.y + 8.2, bx = b.ball.x, by = b.ball.y, i, n = 10;
      var mx = (tipX + bx) * 0.5 + sin(t * 3) * 0.1, my = (tipY + by) * 0.5 - 0.2;
      for (i = 0; i <= n; i++) {
        var u = i / n, x = (1 - u) * (1 - u) * tipX + 2 * u * (1 - u) * mx + u * u * bx, y = (1 - u) * (1 - u) * tipY + 2 * u * (1 - u) * my + u * u * (by + 0.9);
        g.fillStyle = i % 2 ? STEEL2 : '#8a847a'; g.fillRect(x - 0.09, y - 0.09, 0.18, 0.18);
      }
      var wu = b.ballZ && !b.ballZ.done ? clamp(1 - b.ballZ.t / 0.8, 0, 1) : 0;
      if (wu > 0) glow(bx, by, 2.2, 2.2, C_FIRE, wu * 0.8);
      g.fillStyle = BONE;
      for (i = 0; i < 8; i++) {
        var a = i * TAU / 8 + 0.3, c = cos(a), s = sin(a);
        g.beginPath(); g.moveTo(bx + c * 1.05 - s * 0.2, by + s * 1.05 + c * 0.2); g.lineTo(bx + c * 1.62, by + s * 1.62); g.lineTo(bx + c * 1.05 + s * 0.2, by + s * 1.05 - c * 0.2); g.fill();
      }
      if (ballCtx !== g) { ballCtx = g; ballGrad = null; if (g.createRadialGradient) { ballGrad = g.createRadialGradient(-0.35, 0.4, 0.05, 0, 0, 1); ballGrad.addColorStop(0, '#9a948a'); ballGrad.addColorStop(0.45, '#4a4540'); ballGrad.addColorStop(1, '#1c1917'); } }
      g.save(); g.translate(bx, by); g.scale(1.15, 1.15); g.fillStyle = ballGrad || '#3a3532'; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore();
      Bf(bx - 1.12, by - 0.06, 2.24, 0.12, 'rgba(0,0,0,0.35)');
      for (i = 0; i < 5; i++) Bf(bx - 0.9 + i * 0.42, by - 0.04, 0.08, 0.08, '#c9c2b4');
      B(bx - 0.2, by + 0.95, 0.4, 0.3, STEEL);
    }
    var OUT_CAV = [-1.95, 0.05, 2.0, 0.05, 2.95, 0.95, 1.9, 1.55, 1.3, 2.3, 0.6, 3.0, 0.5, 3.55, -0.8, 3.6, -0.6, 2.9, -0.6, 1.4, -1.8, 1.6];
    var CR_CAV = [[0.35, -0.3, 2.3, -0.05, 2.0, -0.2, 1.75], [0.6, 0.4, 0.9, 0.8, 1.15, 0.6, 1.35], [0.8, -1.2, 0.95, -0.8, 1.2]];
    function drawCavaliereBoss(b, t) {
      var charging = !!(b.lz && b.lz.t < b.lT + 0.5), weak = isWeak(b), wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), i;
      if (weak) g.rotate(sin(t * 8) * 0.07);
      stunAura(b, 0, 1.6, 2.8, 2.4, t);
      // black cape streaming back from the shoulders (tattered as he weakens)
      var cw = sin(t * 7) * 0.15, rag = wr > 0.5 ? 0.25 : 0;
      g.fillStyle = '#5e0e0b'; g.beginPath(); g.moveTo(-0.5, 2.75); g.quadraticCurveTo(-1.6, 2.9 + cw, -2.6 - (charging ? 0.6 : 0), 2.3 + cw);
      g.lineTo(-2.45 - rag, 1.9 + cw); g.lineTo(-2.1, 2.05 + cw - rag); g.lineTo(-1.85 - rag, 1.75 + cw); g.lineTo(-1.5, 1.95 - rag); g.quadraticCurveTo(-0.9, 1.9, -0.5, 1.9); g.closePath(); g.fill();
      flame(-1.9, 0.8, charging ? 1.6 : 0.7, 0.16, t); flame(-1.9, 1.1, charging ? 1.2 : 0.5, 0.12, t + 1);
      if (charging) { glow(-2.4, 0.95, 1.2, 0.6, C_RED, 0.5); g.globalAlpha = 0.35; for (i = 0; i < 4; i++) Bf(-3.6 - i * 0.6 - ((t * 20) % 0.6), 0.6 + i * 0.55, 1.0, 0.05, '#ffffff'); g.globalAlpha = 1; }
      wheel(-1.25, 0.68, 0.68, b.wheel, 12, '#2a2a2e', 7); wheel(1.35, 0.68, 0.68, b.wheel, 12, '#2a2a2e', 7);
      // armoured bike: black plates with crimson trim
      V(-1.5, 0.75, 3.0, 0.5, '#1c1c20', 0.2); V(-0.6, 0.45, 1.1, 0.5, '#0f0f12', 0.12); V(-1.7, 1.25, 1.3, 0.3, '#26262c', 0.12);
      rv(-1.4, 1.1, 2.8, 9);
      Pg([1.1, 0.7, 2.35, 0.6, 1.85, 1.5, 1.1, 1.5], '#26262c'); Pg([1.1, 1.5, 1.85, 1.5, 1.95, 1.6, 1.1, 1.6], '#3a3a42'); Pg([2.35, 0.6, 2.95, 0.95, 2.1, 1.15], BONE);
      Gl(-1.4, 0.9, 2.5, 0.07, RED); Gl(1.3, 1.2, 0.5, 0.06, RED);
      Ci(2.1, 1.05, 0.13, '#ffb0a0'); glow(2.4, 1.05, 0.9, 0.45, C_RED, 0.45 + 0.15 * sin(t * 4));
      Pg([-1.5, 1.25, -2.4, 0.5, -0.8, 0.8], '#7a1410'); Pg([-1.4, 1.2, -2.0, 0.42, -1.6, 0.8], '#a01a14');
      maltese(-0.05, 0.98, 0.2, '#c9c9c9');
      if (wr > 0.4) smokeStack(-1.4, 1.5, t, 0.2, wr > 0.7);
      // the Black Knight
      var x = -0.2, y = 1.3, s = 1.45, lanceA = charging ? -0.02 : (weak ? -0.55 : 0.42 - (na === 'joust' || na === 'charge' ? wu * 0.4 : 0));
      V(x - 0.24 * s, y, 0.46 * s, 0.66 * s, '#15151a', 0.12); Bf(x - 0.24 * s, y + 0.28 * s, 0.46 * s, 0.06 * s, RED);
      Bf(x - 0.2 * s, y + 0.5 * s, 0.38 * s, 0.03 * s, '#3a3a44'); Bf(x - 0.2 * s, y + 0.14 * s, 0.38 * s, 0.03 * s, '#3a3a44');
      Tk(x - 0.05 * s, y + 0.05 * s, x + 0.34 * s, y - 0.3 * s, 0.16 * s, '#15151a');
      if (wr < 0.6) { V(x - 0.34 * s, y + 0.52 * s, 0.3 * s, 0.2 * s, '#26262c', 0.06); Pg([x - 0.34 * s, y + 0.72 * s, x - 0.28 * s, y + 0.86 * s, x - 0.2 * s, y + 0.72 * s], BONE); }
      V(x - 0.16 * s, y + 0.66 * s, 0.4 * s, 0.4 * s, '#15151a', 0.08);
      Bf(x + 0.02 * s, y + 0.8 * s, 0.24 * s, 0.07 * s, '#0c0c0c');
      glow(x + 0.15 * s, y + 0.835 * s, 0.45, 0.22, C_RED, 0.6 + 0.3 * wu + 0.1 * sin(t * 9));
      Gl(x + 0.08 * s, y + 0.81 * s, 0.16 * s, 0.045 * s, RED);
      Bf(x + 0.08 * s, y + 0.66 * s, 0.03 * s, 0.14 * s, '#0c0c0c'); Bf(x + 0.15 * s, y + 0.66 * s, 0.03 * s, 0.14 * s, '#0c0c0c');
      var pw = sin(t * 8) * 0.08;
      Pg([x - 0.14 * s, y + 1.06 * s, x - 0.62 * s, y + 1.4 * s + pw, x - 0.5 * s, y + 1.2 * s + pw, x - 0.7 * s, y + 1.15 * s + pw, x + 0.02 * s, y + 1.22 * s, x + 0.1 * s, y + 1.06 * s], '#a01a14');
      Pg([-0.4, 2.95, -0.75, 3.5, -0.2, 3.1], BONE); Pg([0.2, 2.95, 0.5, 3.5, 0.02, 3.1], BONE);
      // lance with a pennant (its tip glows before a joust)
      var L = 4.6;
      g.save(); g.translate(x + 0.2 * s, y + 0.38 * s); g.rotate(lanceA);
      B(-0.7 * s, -0.05 * s, L, 0.1 * s, '#4a3424'); for (i = 0; i < 5; i++) Bf(-0.4 + i * 0.6, -0.07 * s, 0.08, 0.14 * s, '#a01a14');
      Pg([0.1 * s, -0.22 * s, 0.5 * s, -0.06 * s, 0.5 * s, 0.06 * s, 0.1 * s, 0.22 * s], '#3a3a44');
      Pg([L - 0.7 * s, -0.11 * s, L - 0.1 * s, 0, L - 0.7 * s, 0.11 * s], '#dfe6ea');
      var pf = sin(t * 12) * 0.06;
      Pg([L - 1.1 * s, 0.05 * s, L - 1.65 * s, 0.3 * s + pf, L - 1.5 * s, 0.18 * s + pf, L - 1.65 * s, 0.05 * s + pf], '#a01a14');
      if (charging || na === 'joust' || na === 'charge') glow(L - 0.4 * s, 0, 0.8, 0.5, C_RED, max(charging ? 0.8 : 0, wu));
      g.restore();
      // mace raised before 'mace'
      if (na === 'mace' && wu > 0) { var mx = x - 0.1, my = y + 1.4 + wu * 0.4; Ln([x, y + 0.6, mx, my], 0.06, '#4a4440'); glow(mx, my, 0.6, 0.6, C_FIRE, wu * 0.7); Ci(mx, my, 0.22, STEEL2); for (i = 0; i < 6; i++) Ci(mx + cos(i + t * 6) * 0.24, my + sin(i + t * 6) * 0.24, 0.06, BONE); }
      // heater shield with the eight-pointed cross
      Pg([x + 0.3 * s, y + 0.62 * s, x + 0.82 * s, y + 0.62 * s, x + 0.82 * s, y + 0.12 * s, x + 0.56 * s, y - 0.16 * s, x + 0.3 * s, y + 0.12 * s], '#b3201a');
      Pg([x + 0.3 * s, y + 0.62 * s, x + 0.82 * s, y + 0.62 * s, x + 0.82 * s, y + 0.56 * s, x + 0.3 * s, y + 0.56 * s], '#d8c8a0');
      maltese(x + 0.56 * s, y + 0.3 * s, 0.2 * s, '#ffffff');
      Bf(x + 0.3 * s, y + 0.58 * s, 0.52 * s, 0.045 * s, HI);
      cracks(CR_CAV, wr, t);
      if (wr > 0.6) sparks(0.8, 1.0, t, 0.6);
      weakPoint(-1.1, 1.0, 0.26, b, t);
      if (weak) stars(-0.1, 3.6, 0.6, t);
      if (weak) outline(OUT_CAV, t);
    }
    var OUT_TEMP = [-4.9, 1.6, -4.4, 2.3, -0.6, 3.6, 0.2, 1.3, 4.2, 2.5, 3.5, -0.2, 2.7, -0.5, 1.6, -1.0, -1.3, -1.0, -3.3, -0.3];
    var CR_TEMP = [[0.4, -1.0, -0.4, -0.6, -0.8, -0.2, -0.55], [0.65, 0.6, -0.5, 1.0, -0.85, 1.3, -0.6]];
    function drawTempesta(b, t) {
      var grounded = b.grounded, weak = isWeak(b), wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), flap = grounded ? -0.25 : sin(t * 2.2) * 0.12, i;
      stunAura(b, 0, 0.9, 5.2, 3.0, t);
      // her own little storm cloud
      g.globalAlpha = 0.28;
      for (i = 0; i < 5; i++) Ci(-2.4 + i * 1.2 + sin(t * 0.7 + i) * 0.3, 3.4 + sin(t * 0.9 + i * 2) * 0.2 + (i % 2) * 0.3, 0.9 + (i % 3) * 0.25, '#3a3348');
      g.globalAlpha = 1;
      if ((t * 1.7) % 3 < 0.08 || (na === 'lightning' && wu > 0.5 && sin(t * 40) > 0.6)) { Ln([-1.2, 3.2, -0.9, 2.5, -1.3, 2.1, -1.0, 1.4], 0.06, '#e8fbff'); glow(-1.0, 2.6, 1.5, 1.5, '210,240,255', 0.5); }
      // sand-sail wings: patched cloth on scrap spars, rippling trailing edge
      var r1 = sin(t * 7) * 0.1, r2 = sin(t * 7 + 1.5) * 0.1;
      g.save(); g.rotate(flap);
      g.fillStyle = '#c9a36a'; g.beginPath(); g.moveTo(-0.3, 0.3); g.lineTo(-4.4, 2.3); g.lineTo(-4.0, 1.2 + r1); g.lineTo(-3.3, -0.3 + r2); g.lineTo(-2.3, -0.4 + r1); g.lineTo(-1.2, -0.6); g.closePath(); g.fill();
      Pg([-0.3, 0.3, -3.3, -0.3 + r2, -2.4, 0.9], '#a8804a');
      Ln([-0.3, 0.3, -4.4, 2.3], 0.1, RUST2); Ln([-0.3, 0.1, -3.3, -0.3 + r2], 0.07, RUST2); Ln([-0.3, 0.2, -4.0, 1.2 + r1], 0.05, RUST2);
      Bf(-2.6, 0.6, 0.35, 0.3, '#b08850'); Bf(-3.5, 1.2, 0.3, 0.25, '#8a6a3a');
      if (wr > 0.45) Pg([-2.2, 1.0, -2.6, 1.3, -2.4, 0.7], '#1c1612');
      Pg([-4.4, 2.3, -4.9, 1.6, -4.0, 1.8], RED);
      g.restore();
      g.save(); g.rotate(-flap);
      g.fillStyle = '#d8b47a'; g.beginPath(); g.moveTo(0.3, 0.3); g.lineTo(4.2, 2.5); g.lineTo(3.9, 1.2 + r2); g.lineTo(3.5, -0.2 + r1); g.lineTo(2.4, -0.4 + r2); g.lineTo(1.2, -0.6); g.closePath(); g.fill();
      Pg([0.3, 0.3, 3.5, -0.2 + r1, 2.4, 1.0], '#b89058');
      Ln([0.3, 0.3, 4.2, 2.5], 0.1, RUST2); Ln([0.3, 0.1, 3.5, -0.2 + r1], 0.07, RUST2); Ln([0.3, 0.2, 3.9, 1.2 + r2], 0.05, RUST2);
      if (wr > 0.65) Pg([2.2, 1.1, 2.7, 1.35, 2.5, 0.85], '#1c1612');
      g.restore();
      // tall mast sail with the storm eye (it spins faster before a gust or lightning)
      Pg([0, 0.4, -0.6, 3.6, 1.5, 0.6], '#e3c890'); Ln([0, 0.4, -0.6, 3.6], 0.09, RUST2);
      var eyeHot = (na === 'gust' || na === 'lightning') ? wu : 0, spin = t * (2 + eyeHot * 8);
      glow(0.35, 1.45, 0.9 + eyeHot * 0.8, 0.9 + eyeHot * 0.8, C_VIOLET, 0.45 + eyeHot * 0.5);
      Ci(0.35, 1.45, 0.36, '#2a2030');
      g.strokeStyle = '#c8a8ff'; g.lineWidth = 0.05; g.beginPath(); g.arc(0.35, 1.45, 0.28, spin, spin + 2.2); g.stroke(); g.beginPath(); g.arc(0.35, 1.45, 0.18, spin + PI, spin + PI + 2.2); g.stroke();
      Ci(0.35, 1.45, 0.08, '#fff');
      // gondola: riveted hull, glowing portholes, bomb racks and a pusher propeller
      V(-1.3, -1.0, 2.9, 0.8, RUST, 0.16); Pg([1.6, -1.0, 2.7, -0.5, 1.6, -0.2], RUST2); rv(-1.2, -0.38, 2.7, 10); rust(-1.3, -1.0, 2.9, 0.8, 4, 2);
      for (i = 0; i < 3; i++) { Ci(-0.6 + i * 0.75, -0.62, 0.13, '#2a2422'); Ci(-0.6 + i * 0.75, -0.62, 0.09, '#ffd88a'); }
      glow(0.15, -0.62, 1.6, 0.4, C_GOLD, 0.25);
      B(-1.6, -0.7, 0.4, 0.4, STEEL2);
      g.globalAlpha = 0.6; g.fillStyle = STEEL; g.beginPath(); g.ellipse(-1.75, -0.5, 0.06, 0.08 + 0.5 * abs(sin(t * 21)), 0, 0, TAU); g.fill(); g.globalAlpha = 1; Ci(-1.75, -0.5, 0.08, DARK);
      if (na === 'bombs') glow(-0.1, -1.3, 1.4, 0.6, C_FIRE, wu * 0.9);
      B(-0.9, -1.25, 0.4, 0.28, DARK); B(0.3, -1.25, 0.4, 0.28, DARK);
      Ci(-0.7, -1.32, 0.17, '#2a2422'); Ci(0.5, -1.32, 0.17, '#2a2422'); Ci(-0.75, -1.27, 0.05, '#6a625a'); Ci(0.45, -1.27, 0.05, '#6a625a');
      if (!grounded) { flame(-1.95, -0.5, 0.9, 0.13, t); } else { smokeStack(-1.5, -0.3, t, 0.5, true); g.globalAlpha = 0.5; Ci(-1.0, -1.1, 0.5, '#d8c090'); Ci(0.6, -1.1, 0.4, '#d8c090'); g.globalAlpha = 1; }
      if (!grounded) { g.globalAlpha = 0.5; for (i = 0; i < 5; i++) { var su = ((t * 1.3 + i * 0.2) % 1); Bf(-1.4 - su * 3.0, -1.1 - su * 0.8 + sin(i * 3) * 0.2, 0.08, 0.08, '#e8d4a8'); } g.globalAlpha = 1; }
      cracks(CR_TEMP, wr, t);
      if (wr > 0.35) smokeStack(-1.0, -0.2, t, 0.25, wr > 0.6);
      if (wr > 0.6) sparks(1.0, -0.6, t, 0.9);
      // the witch: hood, streaming cloak, violet eyes, a staff with a storm orb
      Pg([0.1, 0.5, -1.4 - sin(t * 8) * 0.2, 0.9 + sin(t * 6) * 0.2, -1.0, 0.4 + sin(t * 7) * 0.15, -1.3 - sin(t * 9) * 0.15, 0.15, 0.1, -0.1], '#5a3f72');
      V(0.1, -0.2, 0.5, 0.75, '#3a2a4a', 0.08); Bf(0.1, 0.1, 0.5, 0.05, '#c9a36a');
      B(0.16, 0.55, 0.42, 0.4, '#2a1f36'); Bf(0.3, 0.62, 0.28, 0.22, '#0c0812');
      glow(0.45, 0.72, 0.35, 0.22, C_VIOLET, 0.7 + 0.3 * wu); Bf(0.34, 0.7, 0.07, 0.05, '#f0dcff'); Bf(0.48, 0.7, 0.07, 0.05, '#f0dcff');
      Pg([0.14, 0.95, 0.3, 1.45, 0.6, 0.95], '#2a1f36');
      var oy = 0.85 + sin(t * 5) * 0.15 + (eyeHot > 0 ? eyeHot * 0.3 : 0);
      Tk(0.5, 0.3, 1.15, oy - 0.1, 0.1, '#3a2a4a'); Ln([1.2, oy - 0.8, 1.2, oy + 0.2], 0.06, '#5e442c');
      glow(1.2, oy, 0.5 + eyeHot * 0.7, 0.5 + eyeHot * 0.7, C_VIOLET, 0.6 + eyeHot * 0.4); Ci(1.2, oy, 0.13, '#d8b8ff'); Ci(1.18, oy + 0.03, 0.05, '#ffffff');
      if (na === 'gust' && wu > 0) { g.strokeStyle = '#f3e2b8'; g.lineWidth = 0.05; g.globalAlpha = wu; for (i = 0; i < 3; i++) { g.beginPath(); g.arc(1.2, oy, 0.5 + i * 0.35, spin + i, spin + i + 1.8); g.stroke(); } g.globalAlpha = 1; }
      weakPoint(-0.4, -0.6, 0.3, b, t);
      if (weak) outline(OUT_TEMP, t);
    }

    // ---- v12 world 2 "Malta di Sotto": the creatures of the rust (same voxel kit, local metres, y up, facing +x)
    var C_GHOST = '120,255,200', C_RUSTGLOW = '255,96,40', C_SPORE = '255,140,60';
    var IRON = '#3a3634', IRON2 = '#25211f', OCHRE = '#b5482a', BONE2 = '#cdbd98';
    function drawTalpa(e, t) {
      var up = e.st === 'up', k, i;
      if (!up) {                                         // only a mound of earth moving under the road
        var mv = abs(e.vx) > 1 ? 1 : 0.4, w = 1.0 + 0.1 * sin(t * 9 + e.x);
        Pg([-w - 0.3, 0, -w * 0.5, 0.32 + 0.06 * mv, 0, 0.46 + 0.05 * sin(t * 13), w * 0.55, 0.34, w + 0.25, 0], '#4a3a2e');
        Pg([-w * 0.5, 0.3, 0, 0.44, w * 0.5, 0.32, 0, 0.22], '#6a5442');
        for (i = 0; i < 3; i++) { k = (t * 2.2 + i * 0.33) % 1; Bf(-0.6 + i * 0.55 - k * 0.4 * mv, 0.3 + k * 0.5 * mv, 0.12, 0.12, i % 2 ? '#7a6250' : '#3a2e26'); }
        if (e.st === 'tunnel') {                         // the drill tip breaks the surface for a moment
          var dx0 = 0.75 * (e.dir || 1);
          Pg([dx0 - 0.2 * e.dir, 0.25, dx0 + 0.45 * e.dir, 0.62, dx0 + 0.12 * e.dir, 0.25], '#c9c4b8');
          glow(0, 0.4, 1.4, 0.7, C_RUSTGLOW, 0.25 + 0.15 * sin(t * 20));
        }
        return;
      }
      var wob = sin(t * 7) * 0.05;
      // treads
      B(-0.95, 0.02, 1.7, 0.34, '#1c1917'); for (i = 0; i < 6; i++) Bf(-0.9 + i * 0.29, 0.04, 0.12, 0.3, '#3a3532');
      // body: rust-brown plates like fur
      V(-0.85, 0.3, 1.25, 0.7, '#6b4a34', 0.14); V(-0.7, 0.98, 0.9, 0.22, '#7c5a40', 0.1);
      for (i = 0; i < 4; i++) Bf(-0.8 + i * 0.3, 0.55 + (i % 2) * 0.18, 0.18, 0.06, '#4a3122');
      rust(-0.85, 0.3, 1.25, 0.7, 3, e.slot + 1);
      // head with goggles and claws
      B(0.35, 0.45, 0.42, 0.5, '#7c5a40');
      Gl(0.48, 0.78, 0.2, 0.12, e.stun > 0 ? CYAN : '#ffb347'); Gl(0.48, 0.62, 0.2, 0.06, '#ffd9a0');
      Pg([0.36, 0.45, 0.25, 0.18, 0.42, 0.3, 0.5, 0.14, 0.58, 0.45], BONE);
      // the drill: spinning cone with a spiral stripe
      g.save(); g.translate(0.78, 0.72 + wob);
      Pg([0, -0.3, 0.95, 0, 0, 0.3], '#a8a296');
      var sp = (t * 6) % 1;
      for (i = 0; i < 3; i++) { var u = (i + sp) / 3; Ln([u * 0.95 - 0.05, -0.3 * (1 - u), u * 0.95 + 0.1, 0.3 * (1 - u)], 0.05, '#5c5650'); }
      g.restore();
      stars(0, 1.55, 0.45, t);
    }
    function drawPipistrello(e, t) {
      if (RB.bossArt && RB.bossArt.helper && RB.bossArt.helper(g, e, t, gdrop)) return;
      var fl = sin(t * 18 + e.slot * 2.1), dive = e.st === 'dive', i;
      if (dive) fl = 0.6;
      glow(0, 0, 0.9, 0.6, C_RUSTGLOW, 0.2);
      // wings: scalloped rust membranes
      var wy = 0.12 + fl * 0.45;
      Pg([-0.1, 0.06, -0.45, wy + 0.25, -0.85, wy + 0.05, -0.7, wy - 0.12, -0.55, wy - 0.05, -0.38, wy - 0.18], '#7a3a22');
      Pg([0.1, 0.06, 0.45, wy + 0.25, 0.85, wy + 0.05, 0.7, wy - 0.12, 0.55, wy - 0.05, 0.38, wy - 0.18], '#8a4426');
      Ln([-0.1, 0.06, -0.45, wy + 0.25, -0.85, wy + 0.05], 0.04, IRON2); Ln([0.1, 0.06, 0.45, wy + 0.25, 0.85, wy + 0.05], 0.04, IRON2);
      // body + ears + eyes
      B(-0.2, -0.22, 0.4, 0.42, IRON); Bf(-0.2, -0.05, 0.4, 0.05, OCHRE);
      Pg([-0.18, 0.2, -0.12, 0.38, -0.04, 0.2], IRON); Pg([0.04, 0.2, 0.12, 0.38, 0.18, 0.2], IRON);
      Gl(-0.12, 0.04, 0.08, 0.07, dive ? '#ffffff' : RED); Gl(0.04, 0.04, 0.08, 0.07, dive ? '#ffffff' : RED);
      for (i = 0; i < 2; i++) Pg([-0.08 + i * 0.12, -0.22, -0.04 + i * 0.12, -0.32, 0 + i * 0.12, -0.22], BONE);
    }
    function drawRagno(e, t) {
      var down = e.st === 'down', hang = !down, i, a, s2;
      if (hang) Ln([0, 0.9, 0, 9.5], 0.035, 'rgba(220,210,190,0.75)');
      var walk = down ? sin(t * 16) * 0.12 : sin(t * 3) * 0.05;
      // eight legs, four a side
      for (i = 0; i < 4; i++) {
        var lx = -0.3 + i * 0.2, ph = (i % 2 ? 1 : -1) * walk;
        s2 = down ? 0 : 0.35;
        Ln([lx, 0.55, lx - 0.55 - i * 0.05, 0.95 - s2 + ph, lx - 0.75 - i * 0.08, 0.02 + s2 * 0.6 + ph], 0.07, IRON2);
        Ln([lx + 0.1, 0.55, lx + 0.65 + i * 0.05, 0.95 - s2 - ph, lx + 0.85 + i * 0.08, 0.02 + s2 * 0.6 - ph], 0.07, IRON);
      }
      // abdomen with a glowing rust mark, head with eyes
      Ci(-0.12, 0.6, 0.42, IRON); Ci(-0.2, 0.68, 0.3, '#4a4440');
      Pg([-0.2, 0.86, -0.08, 0.6, -0.2, 0.36, -0.32, 0.6], OCHRE); glow(-0.2, 0.6, 0.5, 0.5, C_RUSTGLOW, 0.35 + 0.15 * sin(t * 6));
      Ci(0.33, 0.5, 0.22, IRON2);
      for (i = 0; i < 4; i++) { a = i * 0.5 - 0.7; Gl(0.38 + cos(a) * 0.1, 0.52 + sin(a) * 0.1, 0.06, 0.06, e.lz ? '#ffffff' : '#ff6a2a'); }
      Pg([0.48, 0.38, 0.62, 0.3, 0.5, 0.44], BONE); Pg([0.48, 0.5, 0.64, 0.46, 0.5, 0.56], BONE);
      if (down) stars(0, 1.35, 0.4, t);
    }
    function drawMinatore(e, t) {
      var L = e.look || DEF_LOOK, i, lit = e.st === 'light';
      // the mine cart: riveted iron tub on four small wheels
      wheel(-0.62, 0.26, 0.26, e.wheel, 0, STEEL2, 4); wheel(0.66, 0.26, 0.26, e.wheel, 0, STEEL2, 4);
      Pg([-1.05, 0.42, 1.05, 0.42, 1.2, 1.25, -1.2, 1.25], '#5a4a3c');
      Pg([-0.95, 0.5, 0.95, 0.5, 1.06, 1.15, -1.06, 1.15], '#6e5a48');
      Bf(-1.2, 1.18, 2.4, 0.1, IRON); rv(-1.0, 0.95, 2.0, 7); rust(-1.0, 0.5, 2.0, 0.65, 4, 2);
      for (i = 0; i < 4; i++) Ci(-0.7 + i * 0.45, 1.28, 0.16, i % 2 ? '#1c1a18' : '#2c2826');
      Gl(-1.0, 0.62, 1.9, 0.04, ORANGE);
      // the miner in the tub, with a hard hat and its lamp
      pirate(-0.15, 0.95, 0.85, L, t, lit || e.throwT > 0 ? 1.9 : -0.4);
      var hx = -0.15 - 0.13 * 0.85, hy = 0.95 + 0.56 * 0.85;
      Pg([hx - 0.05, hy + 0.24, hx + 0.02, hy + 0.42, hx + 0.32, hy + 0.42, hx + 0.4, hy + 0.24], '#d9a820');
      Bf(hx - 0.08, hy + 0.22, 0.5, 0.05, '#b5861a');
      Ci(hx + 0.38, hy + 0.34, 0.06, '#fff2c8'); glow(hx + 0.42, hy + 0.34, 0.6, 0.35, C_GOLD, 0.6);
      if (lit) {                                          // the stick of dynamite with a sparkling fuse
        Tk(HX, HY, HX + 0.05, HY + 0.34, 0.11, '#c8302a');
        sparks(HX + 0.05, HY + 0.4, t * 3, 0.3); glow(HX + 0.05, HY + 0.42, 0.35, 0.35, C_GOLD, 0.7 + 0.3 * sin(t * 40));
      }
    }
    function drawSpora(e, t) {
      var sw = e.st === 'swell', k = sw ? 1 + clamp(1 - e.tm / 0.6, 0, 1) * 0.5 : 1, p = 1 + 0.06 * sin(t * 5 + e.slot), r = 0.36 * k * p, i, a;
      glow(0, 0, 1.0 * k, 1.0 * k, sw ? C_RED : C_SPORE, sw ? 0.7 : 0.35);
      for (i = 0; i < 8; i++) { a = i * TAU / 8 + t * 0.6; Ln([cos(a) * r * 0.8, sin(a) * r * 0.8, cos(a) * r * 1.45, sin(a) * r * 1.45], 0.05, '#7a3a22'); Ci(cos(a) * r * 1.5, sin(a) * r * 1.5, 0.05, '#ffb36a'); }
      Ci(0, 0, r, sw && sin(t * 40) > 0 ? '#ffd0a0' : '#a8502a');
      Ci(-r * 0.25, r * 0.25, r * 0.45, '#d8783a');
      Ci(r * 0.2, -r * 0.15, r * 0.18, '#5a2414');
    }

    // ---- boss: Il Treno Fantasma — a rust locomotive with a ghost-green lamp, driving ahead of the bike
    var OUT_TRENO = [-6.1, 0.4, 6.4, 0.4, 6.6, 1.0, 5.6, 1.2, 5.6, 3.3, 4.9, 3.3, 4.9, 4.6, 4.3, 4.6, 4.3, 3.3, 0.9, 3.3, 0.9, 4.4, -1.0, 4.4, -1.0, 2.9, -6.0, 2.9];
    var CR_TRENO = [[0.25, 2.0, 2.9, 2.4, 2.4, 2.1, 1.9], [0.45, -4.6, 2.6, -4.2, 2.1, -4.5, 1.6], [0.6, 3.6, 2.8, 3.9, 2.3, 3.6, 1.8], [0.8, -0.4, 4.1, -0.1, 3.6, -0.4, 3.1]];
    function puff(x, y, r, a, c) { g.globalAlpha = a; Ci(x, y, r, c); g.globalAlpha = 1; }
    function drawTreno(b, t) {
      var stun = b.st === 'stun', wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), i, u;
      stunAura(b, 0, 2.2, 7.5, 3.6, t);
      glow(5.8, 2.2, 3.2, 1.6, stun ? C_CYAN : C_GHOST, 0.35);          // the headlamp lights the vault ahead
      // ---- tender (rear, towards the bike)
      gwheel(-4.9, 0.5, 0.5, b.wheel, 0, STEEL2, 6); gwheel(-3.6, 0.5, 0.5, b.wheel, 0, STEEL2, 6); gwheel(-2.0, 0.5, 0.5, b.wheel, 0, STEEL2, 6);
      V(-6.0, 0.6, 5.0, 2.0, '#2c2a2c', 0.22); Bf(-6.0, 1.5, 5.0, 0.08, '#5a2414');
      rv(-5.8, 2.35, 4.6, 12); rust(-6.0, 0.6, 5.0, 2.0, 6, 3);
      Pg([-5.8, 2.6, -5.2, 3.15, -4.1, 2.95, -3.0, 3.25, -1.9, 2.9, -1.2, 2.6], '#141212');    // coal heap
      for (i = 0; i < 5; i++) Ci(-5.3 + i * 0.9, 2.8 + (i % 2) * 0.15, 0.12, (sin(t * 5 + i) > 0.3 || (na === 'coal' && wu > 0.2)) ? '#ff7a1a' : '#3a2a20');
      Bf(-6.25, 0.75, 0.3, 0.5, IRON); Ci(-6.3, 1.0, 0.22, '#4c4843');                         // buffers
      if (b.shovelT > 0) { u = b.shovelT / 0.6; Tk(-1.6, 2.6, -2.6 - u, 3.4 + u * 0.4, 0.1, '#7a5a3a'); }
      // ---- cab with the firebox glow
      V(-1.0, 0.6, 2.0, 2.3, '#2f2b2a', 0.2); B(-1.2, 2.9, 2.4, 0.22, '#1d1a19');
      Bf(-0.7, 1.7, 0.7, 0.75, stun ? '#9ff3ff' : '#7affc8'); Bf(-0.6, 1.8, 0.5, 0.55, stun ? '#eaffff' : '#c8ffe8');
      glow(-0.35, 2.05, 0.9, 0.8, stun ? C_CYAN : C_GHOST, 0.6);
      Bf(-0.6, 0.75, 1.2, 0.45, '#120c0a'); glow(0, 0.95, 1.1, 0.5, C_FIRE, 0.55 + 0.25 * sin(t * 9));
      // ---- boiler + smokestack + dome
      V(0.9, 1.3, 4.7, 1.9, '#26282a', 0.22);
      for (i = 0; i < 4; i++) Bf(1.3 + i * 1.1, 1.3, 0.12, 1.9, '#3c3e40');
      rust(0.9, 1.3, 4.7, 1.9, 5, 7); cracks(CR_TRENO, wr, t);
      V(2.3, 3.2, 0.8, 0.45, '#3c3e40', 0.1); V(4.3, 3.2, 0.6, 1.3, '#1d1e20', 0.12); B(4.15, 4.45, 0.9, 0.18, '#3c3e40');
      // smoke from the stack, steam from the valves
      for (i = 0; i < 4; i++) { u = (t * 0.7 + i / 4) % 1; puff(4.6 - u * 3.2, 4.8 + u * 2.0, 0.35 + u * 0.8, 0.35 * (1 - u), '#4a4a48'); }
      var valve = stun ? 1 : (na === 'steam' ? wu : 0) + (b.steamT > 0 ? 1 : 0);
      if (valve > 0.05) for (i = 0; i < 3; i++) { u = (t * 2.2 + i / 3) % 1; puff(2.7 - u * 1.2, 3.7 + u * 1.6, 0.25 + u * 0.7, 0.55 * (1 - u) * min(1, valve), '#e8f4f0'); }
      // ---- driving wheels with the connecting rod, cowcatcher and the ghost headlamp
      var rot = b.wheel, rx = cos(rot) * 0.38, ry = sin(rot) * 0.38;
      gwheel(1.6, 0.75, 0.72, rot, 0, '#6a1c18', 10); gwheel(3.3, 0.75, 0.72, rot, 0, '#6a1c18', 10); gwheel(4.95, 0.65, 0.55, rot, 0, '#6a1c18', 8);
      Tk(1.6 + rx, 0.75 + ry, 3.3 + rx, 0.75 + ry, 0.12, '#b9b2a6');
      Pg([5.6, 1.25, 6.55, 0.35, 5.6, 0.35], '#5a2414'); for (i = 0; i < 3; i++) Ln([5.65, 1.1 - i * 0.25, 6.3 - i * 0.2, 0.4], 0.05, IRON2);
      B(5.6, 2.2, 0.35, 0.6, '#3c3e40'); Gl(5.85, 2.3, 0.22, 0.4, stun ? '#ffffff' : '#9fffd8');
      // the whistle before a runaway wagon
      if (b.whistle > 0) { glow(2.7, 3.8, 0.8, 0.8, C_GOLD, b.whistle); txt('FIUUU!', 2.7, 5.4 + (0.9 - b.whistle), 0.42, '#e8fff4'); }
      weakPoint(0, 2.05, 0.38, b, t);
      if (stun) stars(1.5, 4.8, 0.7, t);
      if (isWeak(b)) outline(OUT_TRENO, t);
    }

    // ---- boss: L'Elefante di Ferro — fossil bones, iron plates and glowing rust; it faces the bike (-x)
    var OUT_ELE = [2.9, 2.6, 2.4, 3.9, 0.5, 4.4, -1.9, 4.1, -2.6, 3.0, -2.4, 0, 1.9, 0, 2.2, 1.4, 3.6, 1.3, 3.7, 2.0];
    var CR_ELE = [[0.25, -1.0, 3.6, -0.6, 3.1, -0.9, 2.6], [0.5, 0.6, 3.2, 1.0, 2.7, 0.7, 2.2], [0.75, -1.8, 2.6, -1.4, 2.2, -1.7, 1.8]];
    function drawElefante(b, t) {
      var stun = b.st === 'stun', wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), i;
      var stomp = b.stompT > 0 ? clamp(b.stompT / 0.95, 0, 1) : 0, charge = b.lz && !b.lz.done ? 1 : 0;
      g.scale(-1, 1);                                   // local +x = towards the bike
      stunAura(b, 0, 2.4, 3.6, 3.0, t);
      if (na === 'quake' && wu > 0) glow(1.6, 0.1, 2.2, 0.6, C_FIRE, wu * 0.8);
      var crouch = stun ? 0.7 : 0, walk = stun ? 0 : sin(b.x * 1.1) * 0.35, lift = max(stomp, na === 'quake' ? wu * 0.8 : 0);
      g.translate(0, -crouch * 0.5);
      // legs: bone pillars wrapped in iron bands (front leg lifts to stamp)
      var legs = [[-1.7, walk], [-0.9, -walk], [0.9, walk], [1.6, -walk]];
      for (i = 0; i < 4; i++) {
        var lx = legs[i][0] + legs[i][1] * 0.3, ly = (i === 3 ? lift * 1.1 : 0) + crouch * 0.5, fd = gdrop(-lx, 0.4, 0.8);
        V(lx - 0.32, ly - fd, 0.64, 1.7 + fd - ly * 0.4, i % 2 ? BONE2 : BONE, 0.14);
        Bf(lx - 0.34, ly + 0.5, 0.68, 0.14, IRON); Bf(lx - 0.34, ly + 1.1, 0.68, 0.12, IRON);
        Bf(lx - 0.36, ly - fd, 0.72, 0.16, '#5a5048');
      }
      // body: an iron barrel with fossil ribs on top
      Pg([-2.4, 1.5, -2.5, 3.0, -1.6, 3.9, 0.4, 4.2, 1.8, 3.8, 2.2, 2.9, 2.0, 1.5], '#4a4442');
      Pg([-2.2, 1.7, -2.25, 2.9, -1.5, 3.65, 0.4, 3.95, 1.6, 3.6, 1.95, 2.8, 1.8, 1.7], '#5c5450');
      for (i = 0; i < 6; i++) { var rx = -1.7 + i * 0.62; Ln([rx, 3.75 + (i > 1 && i < 5 ? 0.25 : 0), rx + 0.2, 2.2], 0.16, BONE); }
      Bf(-2.3, 2.0, 4.2, 0.12, OCHRE); rust(-2.2, 1.7, 4.0, 2.1, 5, 4);
      cracks(CR_ELE, wr, t);
      glow(-0.2, 2.6, 1.3, 1.0, stun ? C_CYAN : C_RUSTGLOW, 0.3 + 0.1 * sin(t * 4));
      // tail
      Ln([-2.4, 3.0, -2.9, 2.3 + sin(t * 3) * 0.2, -2.8, 1.8], 0.08, IRON2);
      // head, ear plate, trunk and tusks
      var hy = charge ? -0.45 : 0, nod = sin(t * 2.2) * 0.08;
      g.save(); g.translate(2.2, 3.0 + hy); g.rotate(charge ? -0.25 : nod);
      V(-0.3, -0.9, 1.2, 1.5, '#5c5450', 0.16);
      Pg([-0.2, 0.55, -1.2, 0.9, -1.4, -0.2, -0.9, -1.1, -0.2, -0.7], b.trumpetT > 0 ? '#7a6a60' : '#3c3634');   // ear
      Ln([-1.0, 0.5, -1.2, -0.3, -0.8, -0.9], 0.06, OCHRE);
      var eyeC = stun ? CYAN : (wu > 0.4 ? '#ff5a2a' : '#ffb347');
      Gl(0.45, 0.15, 0.2, 0.16, eyeC); glow(0.55, 0.22, 0.6, 0.45, stun ? C_CYAN : C_FIRE, 0.6);
      var tw = b.trumpetT > 0 ? 1 : 0, sw2 = sin(t * 2.6) * 0.25;
      var tr = [0.75, -0.6, 1.05 + tw * 0.3, -1.3 + sw2 + tw * 1.4, 1.0 + tw * 0.6, -2.0 + sw2 * 1.4 + tw * 2.4, 0.75 + tw * 0.9, -2.5 + sw2 + tw * 3.0];
      for (i = 0; i < tr.length - 2; i += 2) Tk(tr[i], tr[i + 1], tr[i + 2], tr[i + 3], 0.34 - i * 0.03, i % 4 ? '#4a4442' : '#625a54');
      Pg([0.7, -0.55, 1.9, -1.25, 2.6, -0.7, 2.75, -0.35, 2.3, -0.75, 1.75, -0.95, 0.85, -0.3], BONE);    // tusk
      Pg([0.5, -0.7, 1.4, -1.45, 1.95, -1.1, 1.4, -1.2, 0.65, -0.5], BONE2);
      g.restore();
      if (b.trumpetT > 0) { g.save(); g.scale(-1, 1); txt('PRUUU!', -3.4, 5.0 + (0.9 - b.trumpetT), 0.44, '#ffe9a8'); g.restore(); }
      weakPoint(-0.2, 2.6, 0.38, b, t);
      if (stun) stars(1.8, 4.8, 0.6, t);
      if (isWeak(b)) outline(OUT_ELE, t);
    }

    // ---- final boss: La Regina della Ruggine — floats over the Ruggine Madre, rust wings and an ochre crown
    var OUT_REG = [-0.9, 1.9, 0.9, 1.9, 2.6, 0.9, 1.2, 0.1, 1.3, -1.6, -1.3, -1.6, -1.2, 0.1, -2.6, 0.9];
    var CR_REG = [[0.3, -0.6, 0.2, -0.3, -0.3, -0.5, -0.8], [0.55, 0.5, -0.1, 0.2, -0.6, 0.45, -1.1], [0.8, -0.2, 1.4, 0.1, 1.0]];
    function drawRegina(b, t) {
      var stun = b.st === 'stun' || b.grounded, wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), i, a, u;
      var fl = stun ? 0.15 : sin(t * 4.2) * 0.35, ph = b.phase;
      stunAura(b, 0, 0, 3.2, 2.6, t);
      glow(0, -0.2, 3.4, 2.6, stun ? C_CYAN : C_RUSTGLOW, 0.22 + 0.06 * ph);
      // wings: two ragged rust membranes with ochre spirals
      for (var sd = -1; sd <= 1; sd += 2) {
        var wy = 0.9 + fl;
        Pg([0.3 * sd, 0.9, 1.4 * sd, wy + 0.9, 2.7 * sd, wy + 0.5, 2.5 * sd, wy - 0.2, 2.2 * sd, wy - 0.05, 1.9 * sd, wy - 0.6, 1.5 * sd, wy - 0.35, 1.1 * sd, wy - 0.9, 0.5 * sd, 0.1], sd < 0 ? '#6a2a1a' : '#7e3420');
        Ln([0.3 * sd, 0.9, 1.4 * sd, wy + 0.9, 2.7 * sd, wy + 0.5], 0.07, IRON2);
        g.strokeStyle = '#d8783a'; g.lineWidth = 0.06; g.globalAlpha = 0.7;
        g.beginPath(); g.arc(1.5 * sd, wy + 0.15, 0.32, t * sd, t * sd + TAU * 0.8); g.stroke();
        g.beginPath(); g.arc(1.5 * sd, wy + 0.15, 0.14, t * sd + 1, t * sd + 1 + TAU * 0.7); g.stroke();
        g.globalAlpha = 1;
      }
      // gown: tattered rust cloth down to the lake
      var hem = [];
      for (i = 0; i <= 8; i++) { u = i / 8; hem.push(-1.25 + u * 2.5, -1.6 + ((i % 2) ? 0.25 : 0) + sin(t * 3 + i) * 0.08); }
      Pg([-0.45, 0.3, 0.45, 0.3, 1.25, -1.45].concat(hem.slice().reverse().reduce(function (acc, v, idx, arr) { if (idx % 2 === 0) acc.push(arr[idx + 1], v); return acc; }, [])).concat([-1.25, -1.45]), '#5a1e14');
      Pg([-0.3, 0.3, 0.3, 0.3, 0.8, -1.4, -0.8, -1.4], '#7a2a1a');
      for (i = 0; i < 3; i++) { g.strokeStyle = OCHRE; g.lineWidth = 0.06; g.beginPath(); g.arc(-0.45 + i * 0.45, -0.85 + (i % 2) * 0.25, 0.18, t * 0.7 + i, t * 0.7 + i + TAU * 0.75); g.stroke(); }
      cracks(CR_REG, wr, t);
      // torso, arms, head
      V(-0.35, 0.3, 0.7, 0.75, '#4a2a24', 0.1);
      var armUp = (na === 'bats' || b.callT > 0) ? 1 : (na === 'spores' ? wu : 0);
      Tk(-0.3, 0.9, -0.9 - armUp * 0.2, 0.4 + armUp * 1.2, 0.14, '#4a2a24'); Tk(0.3, 0.9, 0.9 + armUp * 0.2, 0.4 + armUp * 1.2, 0.14, '#4a2a24');
      if (armUp > 0.3) { glow(-1.1, 0.5 + armUp * 1.2, 0.6, 0.6, C_SPORE, armUp * 0.6); glow(1.1, 0.5 + armUp * 1.2, 0.6, 0.6, C_SPORE, armUp * 0.6); }
      B(-0.24, 1.05, 0.48, 0.52, '#6a4a40');
      var sing = b.singT > 0 || (na === 'echo' && wu > 0);
      var eyeC = stun ? CYAN : '#ffd34d';
      Gl(-0.15, 1.32, 0.12, 0.07, eyeC); Gl(0.05, 1.32, 0.12, 0.07, eyeC);
      if (sing) { Ci(0, 1.15, 0.08, '#120806'); for (i = 0; i < 3; i++) { u = (t * 1.6 + i / 3) % 1; g.globalAlpha = 0.7 * (1 - u); g.strokeStyle = '#ffb36a'; g.lineWidth = 0.06; g.beginPath(); g.arc(0, 1.15, 0.3 + u * 1.6, PI * 0.95, PI * 1.6); g.stroke(); g.beginPath(); g.arc(0, 1.15, 0.3 + u * 1.6, -PI * 0.6, PI * 0.05); g.stroke(); } g.globalAlpha = 1; }
      // the crown: rust spikes with a red-ochre spiral jewel
      for (i = 0; i < 5; i++) { a = -0.22 + i * 0.11; Pg([a - 0.05, 1.56, a, 1.85 + (i === 2 ? 0.2 : 0) + (i % 2 ? 0 : 0.08), a + 0.05, 1.56], i === 2 ? '#d8783a' : '#8a4b2a'); }
      Ci(0, 1.66, 0.06, '#ff5a2a');
      // the heart of rust: the weak point (cyan while she is down)
      glow(0, 0.6, 0.9, 0.9, stun ? C_CYAN : C_RUSTGLOW, 0.6);
      weakPoint(0, 0.6, 0.3, b, t);
      if (stun) stars(0, 2.3, 0.55, t);
      if (isWeak(b)) outline(OUT_REG, t);
    }
    var OUT_GIG = [-1.4, 0, 1.35, 0, 1.35, 2.2, 1.85, 3.5, 1.85, 5.0, 1.2, 5.0, 1.2, 6.55, -1.2, 6.55, -1.2, 5.0, -1.85, 5.0, -1.85, 3.5, -1.6, 2.2];
    var CR_GIG = [[0.2, -1.2, 4.8, -0.9, 4.3, -1.1, 3.8], [0.4, 1.0, 3.4, 1.3, 2.9, 1.1, 2.4], [0.55, -0.6, 6.4, -0.3, 6.1, -0.5, 5.9], [0.7, 0.6, 4.9, 0.3, 4.4, 0.6, 3.9, 0.4, 3.6], [0.85, -1.4, 2.9, -0.9, 2.6, -1.1, 2.3]];
    function drawGigante(b, t) {
      var stun = b.st === 'stun', wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), walk = stun ? 0 : sin(b.x * 0.9) * 0.5, stomp = b.stompT > 0 ? clamp(b.stompT / 0.9, 0, 1) : 0;
      var crouch = stun ? 0.8 : 0, carve = stun ? 0.3 : 0.75 + 0.25 * sin(t * 3);
      stunAura(b, 0, 3.4, 3.4, 4.4, t);
      if (na === 'stomp' && wu > 0) glow(0.9, 0.1, 2.2, 0.6, C_FIRE, wu * 0.8);
      g.translate(0, -crouch);
      // legs of stacked limestone blocks
      var fd1 = gdrop(-0.82 + walk * 0.5, 0.5, 0.9), fd2 = stomp > 0 ? 0 : gdrop(0.82 - walk * 0.5, 0.5, 0.9);   // (render) feet planted on a slope
      V(-1.3 + walk * 0.5, 0 + crouch - fd1, 0.95, 1.0 + fd1, STONE2, 0.2); V(-1.2 + walk * 0.4, 1.0 + crouch * 0.6, 0.8, 1.2, STONE, 0.18);
      V(0.35 - walk * 0.5, 0 + crouch + stomp * 1.2 - fd2, 0.95, 1.0 + fd2, STONE2, 0.2); V(0.4 - walk * 0.4, 1.0 + crouch * 0.6 + stomp * 0.8, 0.8, 1.2, STONE, 0.18);
      if (abs(walk) > 0.45) { g.globalAlpha = 0.35; Ci(-0.8 + walk * 0.5, crouch + 0.1, 0.4, '#d8c090'); Ci(0.8 - walk * 0.5, crouch + 0.1, 0.35, '#d8c090'); g.globalAlpha = 1; }
      // torso: megalith slabs with glowing spiral carvings
      V(-1.6, 2.2, 3.2, 1.3, STONE2, 0.24); V(-1.85, 3.5, 3.7, 1.5, STONE, 0.24); B(-1.3, 2.0, 2.6, 0.3, '#8a6a3a');
      Bf(-1.85, 4.2, 3.7, 0.07, SH); Bf(-1.6, 2.9, 3.2, 0.06, SH);
      g.fillStyle = 'rgba(120,80,40,0.25)'; g.fillRect(-1.5, 3.6, 0.25, 0.25); g.fillRect(0.9, 4.5, 0.3, 0.2); g.fillRect(-0.2, 2.4, 0.2, 0.2);
      glow(-0.6, 3.9, 0.9, 0.9, stun ? C_CYAN : C_FIRE, 0.35 * carve); glow(0.75, 3.1, 0.7, 0.7, stun ? C_CYAN : C_FIRE, 0.3 * carve);
      g.strokeStyle = stun ? '#2f8f9f' : '#ffb347'; g.lineWidth = 0.09; g.globalAlpha = carve;
      g.beginPath(); g.arc(-0.6, 3.9, 0.42, 0, TAU * 0.8); g.stroke(); g.beginPath(); g.arc(-0.6, 3.9, 0.2, 1, TAU * 0.8 + 1); g.stroke();
      g.beginPath(); g.arc(0.75, 3.1, 0.34, 2, TAU * 0.8 + 2); g.stroke(); g.beginPath(); g.arc(0.75, 3.1, 0.15, 3, TAU * 0.7 + 3); g.stroke();
      g.globalAlpha = 1;
      if (wr > 0.5) { Pg([1.85, 5.0, 1.35, 5.0, 1.85, 4.5], '#1a1410'); Pg([-1.6, 2.2, -1.1, 2.2, -1.6, 2.7], '#1a1410'); }
      cracks(CR_GIG, wr, t);
      // moss and capers
      Bf(-1.85, 4.92, 1.2, 0.1, '#5f7a3a'); Bf(0.6, 3.45, 0.9, 0.08, '#5f7a3a');
      // head: a trilithon with deep glowing eyes
      V(-0.95, 5.0, 0.6, 1.0, STONE, 0.14); V(0.35, 5.0, 0.6, 1.0, STONE, 0.14); V(-1.2, 6.0, 2.4, 0.55, STONE2, 0.2);
      Bf(-0.35, 5.0, 0.7, 1.0, '#1a1410');
      var eyeA = stun ? 0.3 : 0.75 + 0.25 * wu, eyeC = stun ? '#2f8f9f' : (wu > 0.4 ? '#ff6a2a' : '#ffb347');
      glow(-0.06, 5.62, 0.8, 0.5, stun ? C_CYAN : (wu > 0.4 ? C_RED : C_FIRE), eyeA);
      Gl(-0.22, 5.55, 0.16, 0.14, eyeC); Gl(0.1, 5.55, 0.16, 0.14, eyeC);
      Pg([-1.0, 6.55, -0.7, 6.95, -0.3, 6.55], '#4f7a3a'); Pg([0.2, 6.55, 0.6, 6.85, 0.9, 6.55], '#4f7a3a'); Ci(-0.68, 6.86, 0.06, '#f0e8f8'); Ci(0.58, 6.8, 0.06, '#f0e8f8');
      // arms
      var up = b.hasStone ? 1 : 0, sw = b.hasStone ? 0 : sin(t * 3) * 0.2;
      if (up) { Tk(-1.7, 4.7, -1.2, 6.9, 0.7, STONE2); Tk(1.7, 4.7, 0.4, 6.9, 0.7, STONE2); }
      else { Tk(-1.7, 4.7, -2.6, 2.9 + sw, 0.7, STONE2); V(-3.0, 2.3 + sw, 0.9, 0.8, STONE, 0.16); Tk(1.7, 4.7, 2.5, 3.0 - sw, 0.7, STONE2); V(2.2, 2.4 - sw, 0.9, 0.8, STONE, 0.16); }
      if (b.hasStone) { if (na === 'roll') glow(-0.5, 7.9, 2.0, 2.0, C_FIRE, wu * 0.8); megastone(-0.5, 7.9, 1.3, t * 0.3, na === 'roll' ? wu : 0); }
      weakPoint(0, 3.0, 0.36, b, t);
      if (stun) { g.globalAlpha = 0.5; Ci(1.4 + sin(t * 2) * 0.3, 6.9, 0.2, '#cfc0a0'); Ci(1.9 + sin(t * 2.4) * 0.3, 7.3, 0.14, '#cfc0a0'); g.globalAlpha = 1; stars(0, 7.2, 0.6, t); }
      if (isWeak(b)) outline(OUT_GIG, t);
    }
    function megastone(x, y, r, rot, hot) {
      Ci(x, y, r, STONE2); Ci(x - r * 0.12, y + r * 0.12, r * 0.86, STONE); Ci(x - r * 0.35, y + r * 0.4, r * 0.25, '#ead19a');
      g.save(); g.translate(x, y); g.rotate(rot);
      g.strokeStyle = hot > 0.2 ? '#ffb347' : '#8a6a3a'; g.lineWidth = r * 0.09;
      g.beginPath(); g.arc(0, 0, r * 0.55, 0, TAU * 0.75); g.stroke();
      g.beginPath(); g.arc(r * 0.1, 0, r * 0.28, 1, TAU * 0.75 + 1); g.stroke();
      Bf(-r * 0.9, -r * 0.06, r * 0.4, r * 0.1, '#8a6a3a'); Bf(r * 0.5, r * 0.3, r * 0.35, r * 0.09, '#8a6a3a');
      g.restore();
    }
    function turret(x, y, a, hot, s, heat, kick) {
      V(x - 0.55 * s, y, 1.1 * s, 0.55 * s, STEEL2, 0.12); Gl(x - 0.45 * s, y + 0.38 * s, 0.9 * s, 0.06 * s, hot ? RED : ORANGE);
      g.save(); g.translate(x, y + 0.6 * s); g.rotate(a);
      B(-1.9 * s + kick, -0.16 * s, 1.9 * s, 0.32 * s, DARK); B(-2.1 * s + kick, -0.22 * s, 0.3 * s, 0.44 * s, STEEL);
      Bf(-1.2 * s + kick, -0.18 * s, 0.1 * s, 0.36 * s, STEEL2);
      if (heat > 0) glow(-2.15 * s + kick, 0, 0.7 * s, 0.5 * s, C_FIRE, heat);
      g.restore();
      V(x - 0.3 * s, y + 0.55 * s, 0.6 * s, 0.4 * s, RUST, 0.1); rv(x - 0.25 * s, y + 0.8 * s, 0.5 * s, 3);
    }
    var OUT_COR = [-8.5, 1.5, -7.4, 0.3, 7.4, 0.3, 8.6, 0.5, 7.3, 3.1, 5.8, 3.2, 5.8, 4.6, 3.6, 4.6, 3.2, 4.2, -7.3, 4.2, -7.4, 3.7, -8.1, 3.3];
    var CR_COR = [[0.25, -5.8, 3.6, -5.4, 3.1, -5.7, 2.6], [0.45, 4.0, 4.4, 4.4, 3.9, 4.2, 3.4], [0.6, -1.5, 3.0, -1.0, 2.5, -1.4, 2.0, -1.1, 1.7], [0.8, 6.2, 2.9, 6.6, 2.4, 6.3, 2.0]];
    var CREW = [makeLook(4242, 0), makeLook(777, 2), makeLook(31337, 3)];
    CREW[0].gang = GANGS[0]; CREW[1].gang = GANGS[2]; CREW[2].gang = GANGS[0]; CREW[2].parrot = true; CREW[2].parrotCol = '#2fa84a';
    function drawCorsaro(b, t) {
      var ph = b.phase, stun = b.st === 'stun', wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), i;
      stunAura(b, 0, 2.8, 9.5, 4.2, t);
      // ---- trailer (rear, towards the bike): wheels, spiked tail, turrets
      for (i = 0; i < 3; i++) gwheel(-6.3 + i * 1.75, 0.9, 0.9, b.wheel, 10, RUST2, 8);
      gwheel(1.6, 0.95, 0.95, b.wheel, 10, RUST2, 8); gwheel(3.5, 0.95, 0.95, b.wheel, 10, RUST2, 8); gwheel(6.3, 0.95, 0.95, b.wheel, 10, RUST2, 8);
      V(-7.4, 1.1, 8.0, 0.5, RUST2, 0.2); V(-7.3, 1.6, 7.7, 2.3, RUST, 0.26); V(-7.3, 3.9, 7.7, 0.3, STEEL2, 0.16);
      rust(-7.3, 1.6, 7.7, 2.3, 9, 5);
      Bf(-7.3, 2.7, 7.7, 0.09, SH); Bf(-4.8, 1.6, 0.1, 2.3, SH); Bf(-2.3, 1.6, 0.1, 2.3, SH);
      rv(-7.2, 3.72, 7.5, 22); rv(-7.2, 1.7, 7.5, 22);
      Gl(-7.2, 1.25, 7.6, 0.08, ORANGE); Gl(-7.2, 3.6, 7.6, 0.06, ph >= 3 ? RED : ORANGE);
      hazard(-7.4, 1.12, 1.1, 0.4);
      if (wr > 0.4) hole(-6.4, 2.0, 0.9, 0.6);
      if (wr > 0.65) { hole(-1.8, 2.9, 0.8, 0.55); fireUp(-1.4, 3.45, 0.22, 0.6, t, 9); }
      // rear ram spikes + harpoon port (glows before the harpoon)
      Pg([-7.4, 1.2, -8.5, 1.5, -7.4, 1.9], BONE); Pg([-7.4, 2.0, -8.3, 2.4, -7.4, 2.8], BONE); Pg([-7.4, 2.9, -8.1, 3.3, -7.4, 3.7], BONE);
      B(-7.6, 2.2, 0.5, 0.4, DARK);
      if (na === 'harpoon' || (b.atk && b.atk.id === 'harpoon' && b.aimT > 0)) glow(-7.7, 2.4, 0.9, 0.7, C_RED, max(wu, 0.6 + 0.3 * sin(t * 20)));
      // skull-and-wrench banner painted on the side
      Ci(-3.6, 2.9, 0.56, BONE); Bf(-3.88, 2.28, 0.56, 0.32, BONE); Ci(-3.8, 2.95, 0.15, DARK); Ci(-3.4, 2.95, 0.15, DARK);
      Bf(-3.75, 2.32, 0.08, 0.14, DARK); Bf(-3.55, 2.32, 0.08, 0.14, DARK);
      Tk(-4.5, 2.2, -2.7, 3.5, 0.11, BONE); Tk(-4.5, 3.5, -2.7, 2.2, 0.11, BONE);
      chain(-6.9, 3.5, -5.0, 3.5, 0.45, t, 0.4); chain(-2.2, 3.5, -0.3, 3.5, 0.4, t, 1.9);
      // turrets on the roof (aim back and down at the bike; muzzles glow before a cannonade)
      var aim = clamp(atan2((P.y - (b.y + 4.6)), -(P.x - b.x)) * -1, -0.35, 0.55);
      var heat = na === 'cannon' ? wu : 0, kick = (b.atk && b.atk.id === 'cannon' && b.atk.t < 0.6 && b.atk.t > 0.3) ? 0.25 : 0;
      turret(-5.6, 4.2, aim, ph >= 2, 1, heat, kick); turret(-2.2, 4.2, aim * 0.8, ph >= 3, 1.15, heat, kick);
      // crew on the roof (the molotov thrower raises a burning bottle before throwing)
      var mol = (na === 'molotov' || na === 'flames') ? wu : 0;
      pirate(-4.0, 4.2, 0.9, CREW[0], t, mol > 0 ? 2.0 : -0.3);
      if (mol > 0) { B(HX - 0.06, HY, 0.12, 0.24, '#3f7d4e'); fireUp(HX, HY + 0.24, 0.08, 0.3, t, 2); glow(HX, HY + 0.3, 0.6, 0.6, C_FIRE, mol); }
      pirate(-0.9, 4.2, 0.9, CREW[1], t, 0.4);
      // ---- coupling + tractor
      B(0.2, 1.3, 1.0, 0.4, DARK); chain(0.0, 1.55, 1.2, 1.55, 0.2, t, 3);
      V(0.9, 1.15, 6.4, 0.55, RUST2, 0.18); V(1.2, 1.7, 2.4, 1.5, STEEL2, 0.2);
      for (i = 0; i < 6; i++) Bf(1.35 + i * 0.36, 1.85, 0.08, 1.2, '#3a3532');
      V(3.6, 1.7, 2.2, 2.9, RUST, 0.26); V(5.8, 1.7, 1.5, 1.5, RUST2, 0.2); rust(3.6, 1.7, 2.2, 2.9, 5, 8);
      rv(3.7, 4.42, 2.0, 7); rv(5.9, 3.0, 1.3, 4);
      Bf(4.5, 3.3, 1.2, 0.8, '#1d2b33'); Pg([4.6, 4.05, 4.9, 4.05, 4.7, 3.35, 4.5, 3.35], 'rgba(255,255,255,0.18)'); Gl(4.5, 3.25, 1.2, 0.05, CYAN); Bf(5.05, 3.3, 0.08, 0.8, RUST2);
      for (i = 0; i < 5; i++) Bf(7.18, 1.8 + i * 0.22, 0.14, 0.1, '#2a2523');
      Ci(7.2, 2.95, 0.16, '#fff1b8'); glow(7.4, 2.95, 1.2, 0.55, C_GOLD, 0.5);
      Gl(1.0, 1.32, 6.2, 0.08, ORANGE);
      Pg([7.3, 1.0, 8.6, 0.5, 7.3, 2.6], STEEL); Pg([7.3, 2.6, 8.2, 2.5, 7.3, 3.1], BONE); Pg([7.6, 1.6, 8.5, 1.5, 7.7, 2.0], BONE);
      for (i = 0; i < 4; i++) Pg([7.4 + i * 0.3, 0.55 + i * 0.12, 7.55 + i * 0.3, 0.3 + i * 0.12, 7.7 + i * 0.3, 0.55 + i * 0.12], BONE);
      // supercharger with a running belt + stacks
      V(1.5, 3.2, 1.7, 0.6, STEEL, 0.14); V(1.8, 3.8, 1.1, 0.4, DARK, 0.1); Gl(1.9, 3.92, 0.9, 0.06, ph >= 3 ? RED : CYAN);
      g.strokeStyle = '#1a1714'; g.lineWidth = 0.06; g.setLineDash && g.setLineDash([0.15, 0.1]); g.lineDashOffset = -t * 3;
      g.beginPath(); g.moveTo(1.6, 3.3); g.lineTo(1.6, 2.2); g.lineTo(3.0, 2.2); g.lineTo(3.0, 3.3); g.stroke();
      g.setLineDash && g.setLineDash([]); g.lineDashOffset = 0;
      V(3.2, 4.6, 0.3, 1.5, STEEL, 0.1); V(5.9, 4.6, 0.3, 1.3, STEEL, 0.1);
      fireUp(3.35, 6.1, 0.14, ph >= 2 ? 0.8 : 0.35, t, 4); fireUp(6.05, 5.9, 0.14, ph >= 2 ? 0.7 : 0.3, t, 5);
      smokeStack(3.35, 6.3, t, 0.1, ph >= 3 || stun); smokeStack(6.05, 6.1, t, 0.55, ph >= 3 || stun);
      if (wr > 0.45) smokeStack(1.8, 3.4, t, 0.3, true);
      if (wr > 0.6) sparks(2.4, 3.0, t, 0.5);
      // the Gran Corsaro on the cab roof: plumed tricorn, red coat, braided beard, eye patch, hook and parrot
      var cw = sin(t * 7) * 0.2;
      Pg([4.0, 5.5, 2.9 - cw, 5.2, 3.1 - cw * 0.5, 4.75, 4.0, 4.7], '#a01a14');
      V(4.0, 4.6, 0.7, 1.0, '#7a1410', 0.12); Bf(4.0, 4.9, 0.7, 0.08, '#3a2414');
      for (i = 0; i < 3; i++) Bf(4.5, 4.75 + i * 0.25, 0.07, 0.07, '#ffd34d');
      Bf(3.95, 5.5, 0.22, 0.08, '#ffd34d'); Bf(4.55, 5.5, 0.22, 0.08, '#ffd34d');
      B(4.08, 5.6, 0.54, 0.46, '#c98a5a');
      Pg([4.1, 5.72, 4.66, 5.72, 4.6, 5.4, 4.45, 5.18, 4.3, 5.4], '#15130f'); Bf(4.4, 5.12, 0.06, 0.12, '#d8342a');
      Ln([4.08, 5.98, 4.62, 5.82], 0.03, '#111'); Bf(4.38, 5.82, 0.14, 0.13, '#111');
      glow(4.27, 5.85, 0.35, 0.25, C_RED, 0.6 + 0.4 * wu); Bf(4.2, 5.84, 0.08, 0.06, '#ff5a3a');
      Pg([3.7, 6.06, 4.35, 6.6, 5.0, 6.06], '#15151a'); Bf(3.7, 6.02, 1.3, 0.09, '#ffd34d');
      Pg([3.9, 6.2, 3.3 - cw * 0.5, 6.75, 3.6, 6.85, 4.1, 6.35], '#e9dcc0');
      Ci(4.35, 6.28, 0.08, BONE);
      var hk = sin(t * 4) * 0.15 + (wu > 0 ? wu * 0.4 : 0);
      Tk(4.6, 5.3, 5.3, 5.7 + hk, 0.16, '#7a1410'); Ln([5.3, 5.75 + hk, 5.5, 6.0 + hk, 5.65, 5.8 + hk], 0.07, STEEL);
      parrot(4.0, 5.55, 1.1, CREW[2], t);
      // big pirate flag
      Ln([-6.9, 4.2, -6.9, 7.4], 0.09, DARK);
      var fp = t * 7 + b.x * 0.1, n = 6, fw = 2.0, fh = 1.35, rag = wr > 0.55 ? 0.25 : 0;
      g.fillStyle = '#15151a'; g.beginPath(); g.moveTo(-6.9, 7.3);
      for (i = 1; i <= n; i++) g.lineTo(-6.9 - fw * i / n, 7.3 + sin(fp - i * 0.7) * 0.05 * i);
      for (i = n; i >= 0; i--) g.lineTo(-6.9 - fw * i / n + (i === n ? rag : 0), 7.3 - fh + sin(fp - i * 0.7) * 0.05 * i + (i % 2 ? rag : 0));
      g.closePath(); g.fill();
      var ey = 6.62 + sin(fp - 2.1) * 0.15;
      Ln([-8.35, ey - 0.42, -7.45, ey + 0.32], 0.09, '#dfe6ea'); Ln([-7.45, ey - 0.42, -8.35, ey + 0.32], 0.09, '#dfe6ea');
      Ci(-7.9, ey + 0.12, 0.26, BONE); Bf(-8.04, ey - 0.16, 0.28, 0.16, BONE); Bf(-8.02, ey + 0.08, 0.09, 0.09, '#15151a'); Bf(-7.86, ey + 0.08, 0.09, 0.09, '#15151a');
      if (ph >= 3) { fireUp(-6.0, 4.2, 0.4, 1.2, t, 1); fireUp(-1.0, 4.2, 0.5, 1.5, t, 2); fireUp(2.4, 3.8, 0.4, 1.1, t, 3); glow(-1.0, 4.8, 2.0, 1.4, C_FIRE, 0.35); }
      cracks(CR_COR, wr, t);
      weakPoint(-7.0, 1.55, 0.36, b, t); weakPoint(0.7, 2.3, 0.42, b, t);
      txt('CORSARO', -1.2, 2.05, 0.62, '#e9dcc0');
      if (stun) stars(4.35, 7.0, 0.6, t);
      if (isWeak(b)) outline(OUT_COR, t);
    }

    // ---- the barricade that closes a boss arena until the boss is beaten
    // a painted picture, u = metres per picture unit; false = not there (yet): keep the drawing
    function pic(id, x, y, u, rot) {
      var e = RB.paint && RB.paint.art ? RB.paint.art('world/' + id) : null;
      if (!e || !e.ready || !e.img) return false;
      g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(u, -u); g.drawImage(e.img, -e.px, -e.py, e.w, e.h); g.restore(); return true;
    }
    // ---- painted warnings, blows and boards (art-src/hit). HPM = pixels of a picture per metre; pictures with a direction look along the y or x axis.
    // hit: at (x, y), sx / sy = size (1 = as painted, sx < 0 mirrored). false = not there (yet): the old drawing stays
    var HPM = { jaw_up: 74, jaw_dn: 74, wave_dust: 62, wave_steam: 62, wave_fire: 62, wave_song: 62, beam_f: 52, beam_g: 52, beam_v: 52, beam_c: 52, cone_g: 70, cone_r: 70, bolt_a: 34, bolt_b: 34, twist_a: 46, ink: 60, blade: 60, chain: 60, shade: 60,
      puff_s: 60, puff_t: 60, puff_r: 60, puff_d: 60, stew: 56, spark: 56, chips: 60, bar_r: 62, bar_h: 62, bar_g: 62, bar_b: 62, bar_a: 62, bar_v: 62, bar_c: 62, bar_w: 62, post_o: 86, post_h: 86, arr_r: 84, arr_o: 84, arr_g: 84, arr_w: 84, arr_b: 84, arr_a: 84, arr_v: 84,
      sight_y: 64, sight_r: 64, ring_r: 100, ring_w: 100, line_r: 60, line_w: 60, line_b: 60, line_a: 60, line_v: 60, bay: 60, bay_p: 84, alert: 80, bub_l: 72, bub_c: 72, tail_l: 72, tail_c: 72, slate_0: 100, slate_1: 100, slate_2: 100, plate: 84, gpost: 60,
      echo_rottame: 27.28, echo_gigante: 27.28, echo_treno: 27.28, echo_elefante: 27.28, echo_corsaro: 27.28, echo_tempesta: 27.28 };
    var LANES = ['b', 'a', 'v'];
    function hitArt(id) { var e = RB.paint && RB.paint.art ? RB.paint.art('hit/' + id) : null; return e && e.ready && e.img ? e : null; }
    function hit(id, x, y, sx, sy, rot, a) {
      var e = hitArt(id), k = 1 / HPM[id]; if (!e) return false;
      g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (a !== undefined) g.globalAlpha *= clamp(a, 0, 1); g.scale(sx * k, -sy * k); g.drawImage(e.img, -e.px, -e.py, e.w, e.h); g.restore(); return true;
    }
    function hitLine(id, len, x0, y0, x1, y1, w, a) { var dx = x1 - x0, dy = y1 - y0; return hit(id, x0, y0, sqrt(dx * dx + dy * dy) / len, w, atan2(dy, dx), a); }      // a strip painted len metres long, from the first to the second point
    function hitBolt(x0, y0, x1, y1, a, i) { var dx = x0 - x1, dy = y0 - y1, l = sqrt(dx * dx + dy * dy) / 10; return hit(i % 2 ? 'bolt_b' : 'bolt_a', x1, y1, max(0.42, min(1.15, l)) * (i % 4 > 1 ? -1 : 1), l, atan2(dy, dx) - PI / 2, a); }
    function hitCone(id, x0, y0, x1, y1, hw, a) {        // light from a point to a foot of half the width hw
      var e = hitArt(id), k = 1 / HPM[id]; if (!e) return false;
      g.save(); g.globalAlpha *= clamp(a, 0, 1); g.transform(hw, 0, (x1 - x0) / 2, (y1 - y0) / 2, x0, y0); g.scale(k, k); g.drawImage(e.img, -e.px, -e.py, e.w, e.h); g.restore(); return true;
    }
    function hitDash(x0, y0, x1, y1, w, a) {             // aiming line: short strokes that run to the mark
      var dx = x1 - x0, dy = y1 - y0, l = sqrt(dx * dx + dy * dy), n = min(40, ceil(l / 0.75)), e = hitArt('line_r'), k = 1 / HPM.line_r, i; if (!e || !(l > 0)) return false;
      g.save(); g.globalAlpha *= a; g.translate(x0, y0); g.rotate(atan2(dy, dx)); g.scale(k * 0.16, -k * w); for (i = 0; i < n; i++) g.drawImage(e.img, i * 0.75 / 0.16 / k - e.px, -e.py, e.w, e.h); g.restore(); return true;
    }
    var BOLTC = { '#e8fbff': 1, '#9ff3ff': 1, '#ffffff': 1, '#7de3ff': 1, '#d8fbff': 1, '#ffb347': 'beam_f', '#ff9a3a': 'beam_f', '#ffd0c0': 'beam_f', '#ffe14a': 'beam_g', '#ffd34d': 'beam_g', '#ffe9a8': 'beam_g', '#fff6d8': 'beam_g', '#c48cff': 'beam_v', '#c8a8ff': 'beam_v', '#b48cff': 'beam_v', '#f0e6ff': 'beam_v' };      // 1 = lightning
    // splinters: every colour of scatter() gets the row of the closest material in chips
    var CHIPC = ['#8a7664', '#3a2c2c', '#c9a066', '#8a5a34', '#e8d8b4', '#5cae86', '#e0a838', '#f2752a', '#d8303a', '#f2ece0', '#c8702a', '#96502e'], chipRow = {};
    function rowOf(col) {
      var r = chipRow[col], i, c, d, b = 1e9, n; if (r !== undefined) return r; c = parseInt(String(col).slice(1), 16) || 0; r = 0;
      for (i = 0; i < CHIPC.length; i++) { n = parseInt(CHIPC[i].slice(1), 16); d = abs((n >> 16) - (c >> 16)) + abs((n >> 8 & 255) - (c >> 8 & 255)) + abs((n & 255) - (c & 255)); if (d < b) { b = d; r = i; } } return (chipRow[col] = r);
    }
    function drawBarricade(x, y, t) {
      if (pic('shut_wall', x, y, 1 / 60)) { fireUp(x + 2.05, y + 1.0, 0.32, 1.1, t, 4); fireUp(x - 0.3, y + 5.5, 0.3, 0.9, t, 7); txt(SAY.shut[learnLang()], x - 0.2, y + 3.05, learnLang() === 'it' ? 0.34 : 0.27, '#2b2622'); return; }
      B(x - 1.5, y, 3.0, 1.3, RUST2); B(x - 1.2, y + 1.3, 2.6, 1.2, RUST); B(x - 1.4, y + 2.5, 2.4, 1.1, STEEL2); B(x - 0.9, y + 3.6, 2.0, 1.0, RUST2); B(x - 1.1, y + 4.6, 1.6, 0.9, RUST);
      Bf(x - 1.2, y + 1.9, 2.6, 0.08, SH); Gl(x - 1.4, y + 2.6, 2.4, 0.07, ORANGE); Gl(x - 0.9, y + 3.7, 2.0, 0.06, RED);
      for (var i = 0; i < 5; i++) Pg([x - 1.4 + (i % 2) * 0.2, y + 0.5 + i * 1.0, x - 2.5 + (i % 2) * 0.2, y + 0.8 + i * 1.0, x - 1.4 + (i % 2) * 0.2, y + 1.1 + i * 1.0], BONE);
      Tk(x - 1.9, y, x + 0.6, y + 5.6, 0.16, STEEL); Tk(x + 1.6, y, x - 0.8, y + 5.6, 0.16, STEEL);
      B(x + 1.7, y, 0.7, 1.0, '#3a3532'); fireUp(x + 2.05, y + 1.0, 0.32, 1.1, t, 4);
      fireUp(x - 0.3, y + 5.5, 0.3, 0.9, t, 7);
      B(x - 1.35, y + 2.75, 2.3, 0.6, '#e9dcc0'); Bf(x - 1.35, y + 2.75, 2.3, 0.1, RED); Bf(x - 1.35, y + 3.25, 2.3, 0.1, RED);
      txt(SAY.shut[learnLang()], x - 0.2, y + 3.05, learnLang() === 'it' ? 0.34 : 0.27, '#2b2622');
    }

    // ---- projectiles
    // ---- v14 world 3 "Malta nel Cielo": the sky fleet (drawn facing +x, flyers around their centre)
    var BRASS = '#c9a227', BRASS2 = '#8a6a1a', NAVY = '#1f2a44', C_SUN = '255,236,150';
    var ELL = [];                                       // unit circle, 14 points (cached: no ctx.ellipse needed)
    for (var ei = 0; ei < 14; ei++) ELL.push(cos(ei * TAU / 14), sin(ei * TAU / 14));
    function ell(cx, cy, rx, ry, c) {
      g.fillStyle = c; g.beginPath(); g.moveTo(cx + rx, cy);
      for (var i = 2; i < ELL.length; i += 2) g.lineTo(cx + ELL[i] * rx, cy + ELL[i + 1] * ry);
      g.closePath(); g.fill();
    }
    function prop(x, y, r, t, sp) {                     // a propeller seen from the side: blurred disc + one visible blade
      var a = abs(sin(t * (sp || 40)));
      g.globalAlpha = 0.3; Bf(x - 0.04, y - r, 0.08, r * 2, '#d8d0c0'); g.globalAlpha = 1;
      Bf(x - 0.05, y - r * a, 0.1, r * a * 2, '#4a3a2a'); Ci(x, y, 0.07, DARK);
    }
    function anchorShape(x, y, s, c) {                  // (x,y) = the ring on top
      Ci(x, y, 0.12 * s, c); Bf(x - 0.06 * s, y - 0.95 * s, 0.12 * s, 0.9 * s, c); Bf(x - 0.28 * s, y - 0.3 * s, 0.56 * s, 0.1 * s, c);
      Ln([x - 0.5 * s, y - 0.62 * s, x - 0.36 * s, y - 0.92 * s, x, y - 1.02 * s, x + 0.36 * s, y - 0.92 * s, x + 0.5 * s, y - 0.62 * s], 0.12 * s, c);
      Pg([x - 0.5 * s, y - 0.5 * s, x - 0.62 * s, y - 0.72 * s, x - 0.4 * s, y - 0.7 * s], c); Pg([x + 0.5 * s, y - 0.5 * s, x + 0.62 * s, y - 0.72 * s, x + 0.4 * s, y - 0.7 * s], c);
    }
    function canopy(cx, cy, rx, ry, c1, c2) {           // a patched parachute dome, base centred at (cx,cy)
      for (var i = 0; i < 6; i++) {
        var a0 = PI - i * PI / 6, a1 = PI - (i + 1) * PI / 6;
        Pg([cx, cy - ry * 0.12, cx + cos(a0) * rx, cy + sin(a0) * ry, cx + cos(a1) * rx, cy + sin(a1) * ry], i % 2 ? c1 : c2);
      }
      Bf(cx - rx * 0.3, cy + ry * 0.45, rx * 0.22, ry * 0.2, '#d8c8a0');
    }
    function drawZeppelin(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, bay = e.st === 'bay', i;
      Pg([-1.5, 0.45, -2.2, 1.2, -1.95, 0.4], RUST2); Pg([-1.5, 0.15, -2.2, -0.5, -1.95, 0.2], RUST2);   // tail fins
      Ln([-1.95, 1.15, -1.95, 1.6], 0.05, DARK); jolly(-1.95, 1.6, 0.6, 0.36, L, t);
      ell(0, 0.32, 1.95, 0.72, '#7a4128'); ell(0.05, 0.44, 1.78, 0.54, RUST);                               // envelope
      for (i = -3; i <= 3; i++) Bf(i * 0.48 - 0.03, -0.3 + abs(i) * 0.07, 0.06, 1.2 - abs(i) * 0.15, RUST2);
      Bf(-0.95, 0.55, 0.38, 0.28, '#9a6a3a'); rv(-0.9, 0.6, 0.3, 3); Bf(0.55, 0.05, 0.32, 0.24, '#5a3a28');
      Bf(-1.75, 0.27, 3.55, 0.08, G.paint); emblem(1.15, 0.5, 0.17, L);
      Ln([-0.5, -0.36, -0.6, -0.5], 0.05, STEEL2); Ln([0.5, -0.36, 0.6, -0.5], 0.05, STEEL2);              // gondola
      V(-0.8, -0.95, 1.5, 0.45, DARK, 0.1); Gl(-0.55, -0.74, 0.85, 0.12, G.glow);
      B(0.32, -0.72, 0.2, 0.2, L.skin);
      prop(-0.95, -0.72, 0.32, t, 50);
      Bf(-0.4, -1.0, 0.6, 0.1, bay || e.bay > 0.6 ? RED : STEEL2);                                            // bomb bay
      if (bay) glow(-0.1, -1.0, 0.8, 0.5, C_RED, 0.5 + 0.4 * sin(t * 24));
    }
    function drawAquilone(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, sw = e.st === 'swoop', tilt = sw ? -0.35 : sin(t * 2.3 + e.slot) * 0.12, i;
      g.save(); g.translate(0, 0.55); g.rotate(tilt);
      Pg([-0.95, 0, 0.05, 0.72, 1.0, 0.05, 0.05, -0.32], G.sail); Pg([0.05, 0.72, 1.0, 0.05, 0.05, -0.32], dk(G.sail));
      Bf(-0.45, 0.05, 0.3, 0.2, '#d8c8a0'); Bf(0.4, 0.15, 0.22, 0.16, '#8a6a4a');
      Ln([-0.95, 0, 1.0, 0.05], 0.05, '#5a4030'); Ln([0.05, 0.72, 0.05, -0.32], 0.05, '#5a4030');
      emblem(0.3, 0.2, 0.13, L);
      var tl = [-0.95, 0];
      for (i = 1; i <= 4; i++) tl.push(-0.95 - i * 0.3, sin(t * 7 + i) * 0.12 - i * 0.05);
      Ln(tl, 0.04, G.acc);
      g.restore();
      Ln([-0.35, 0.05, -0.5, 0.55], 0.02, '#d8d0c0'); Ln([0.35, 0.05, 0.5, 0.6], 0.02, '#d8d0c0');
      Ln([-0.42, 0.05, 0.42, 0.05], 0.06, STEEL2);
      pirate(-0.05, -0.55, 0.8, L, t, 1.35, true);
      if (sw) glow(0, -0.6, 0.8, 0.5, C_RED, 0.35);
    }
    function drawNembo(e, t) {
      var ch = e.st === 'charge' || e.charge > 0, fl = ch && sin(t * 40) > 0, i;
      glow(0, -0.1, 1.9, 1.2, fl ? C_GOLD : C_BLUE, ch ? 0.45 : 0.15);
      g.globalAlpha = 0.45;
      for (i = 0; i < 6; i++) { var rx = -1.1 + i * 0.44, ry = -0.6 - ((t * 3 + i * 0.37) % 1) * 1.4; Ln([rx, ry, rx - 0.12, ry - 0.35], 0.035, '#9fb8d8'); }
      g.globalAlpha = 1;
      Ci(-0.9, -0.1, 0.62, '#3c3a44'); Ci(0.95, -0.05, 0.6, '#3c3a44'); Ci(-0.3, 0.3, 0.75, '#4a4854'); Ci(0.45, 0.35, 0.68, '#4a4854'); Ci(0, -0.2, 0.7, '#44424e');
      Ci(-0.5, -0.45, 0.4, '#5a3a30'); Ci(0.5, -0.45, 0.4, '#5a3a30'); Bf(-1.2, -0.62, 2.4, 0.2, '#4a3028');
      Ci(-0.25, 0.6, 0.32, fl ? '#8a8a9a' : '#5c5a66');
      var eyeC = fl ? '#fff6d8' : '#ffd34d';
      Pg([-0.55, 0.25, -0.12, 0.08, -0.15, -0.02, -0.55, 0.1], eyeC); Pg([0.55, 0.25, 0.12, 0.08, 0.15, -0.02, 0.55, 0.1], eyeC);
      Bf(-0.32, 0.0, 0.08, 0.08, '#120e0c'); Bf(0.24, 0.0, 0.08, 0.08, '#120e0c');
      Pg([-0.3, -0.34, 0, -0.22, 0.3, -0.34, 0.3, -0.4, 0, -0.3, -0.3, -0.4], '#120e0c');
      if (ch && sin(t * 30) > -0.2) { Ln([-0.4, -0.7, -0.25, -0.95, -0.45, -1.05, -0.3, -1.35], 0.05, '#ffe14a'); Ln([0.5, -0.7, 0.62, -1.0, 0.45, -1.15], 0.05, '#ffe14a'); }
    }
    function drawArpionista(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, aim = e.st === 'aim', rw = 1.5 * abs(cos(t * 30));
      Ln([-0.2, 0.1, -0.2, 0.9], 0.08, STEEL2);                                                             // rotor
      g.globalAlpha = 0.3; Bf(-1.7, 0.9, 3.0, 0.06, '#d8d0c0'); g.globalAlpha = 1;
      Bf(-0.2 - rw, 0.88, rw * 2, 0.08, STEEL); Ci(-0.2, 0.92, 0.1, DARK);
      Pg([-1.55, 0.15, 1.5, 0.15, 1.15, -0.45, -1.2, -0.45], G.paint2); Pg([-1.45, 0.1, 1.4, 0.1, 1.15, -0.2, -1.25, -0.2], G.paint);   // hull
      rv(-1.3, -0.08, 2.5, 8); Bf(-1.55, 0.12, 3.05, 0.07, RUST2); Gl(-1.2, -0.42, 2.3, 0.04, G.glow);
      prop(-1.6, -0.2, 0.3, t, 45);
      Ln([-1.45, 0.15, -1.45, 0.95], 0.05, DARK); jolly(-1.45, 0.95, 0.5, 0.32, L, t);
      var a = clamp(atan2((P.y + 0.3) - (e.y + 0.35), P.x - e.x), -0.8, 0.5);
      g.save(); g.translate(1.0, 0.35); g.rotate(a);
      B(-0.35, -0.1, 1.0, 0.2, STEEL); Gl(-0.2, -0.03, 0.4, 0.06, aim ? RED : ORANGE);
      if (!(tether && tether.owner === e)) Pg([0.65, -0.09, 1.15, 0, 0.65, 0.09], BONE);
      g.restore();
      if (aim) glow(1.1, 0.35, 0.7, 0.45, C_RED, 0.5 + 0.3 * sin(t * 20));
      pirate(-0.85, 0.15, 0.8, L, t);
      pirate(0.45, 0.15, 0.72, e.look2 || L, t, -0.1);
    }
    var DOME = [];
    for (var di = 0; di <= 8; di++) DOME.push(cos(PI * di / 8) * 0.85, 0.85 + sin(PI * di / 8) * 0.85);
    function drawTorretta(e, t) {
      var L = e.look || DEF_LOOK, G = L.gang, aim = e.st === 'aim', kick = e.recoil > 0 ? e.recoil * 0.6 : 0;
      V(-1.15, 0, 2.3, 0.5, STEEL2, 0.16); hazard(-1.15, 0, 2.3, 0.12); rv(-1.05, 0.32, 2.1, 7);
      g.save(); g.translate(0.2, 1.1); g.rotate(e.aimA || 0.6);
      B(-0.2 - kick, -0.13, 1.4, 0.26, DARK); B(1.05 - kick, -0.17, 0.25, 0.34, STEEL);
      if (aim) glow(1.25 - kick, 0, 0.6, 0.45, C_FIRE, 0.45 + 0.4 * sin(t * 24));
      g.restore();
      Pg(DOME, RUST); Pg([-0.85, 0.85, 0.85, 0.85, 0.6, 1.3, -0.6, 1.3], RUST2); rust(-0.8, 0.6, 1.6, 0.9, 3, e.slot);
      Bf(-0.86, 0.55, 1.72, 0.3, RUST2); rv(-0.8, 0.7, 1.6, 6);
      B(-0.55, 1.55, 0.32, 0.26, L.skin); Gl(-0.5, 1.66, 0.24, 0.07, G.glow);
      hat(-0.55, 1.81, 0.9, L, G, t);
      Gl(-0.6, 0.62, 1.2, 0.05, aim ? RED : G.glow);
    }
    function drawParacadutista(e, t) {
      if (RB.bossArt && RB.bossArt.helper && RB.bossArt.helper(g, e, t, gdrop)) return;
      var L = e.look || DEF_LOOK, G = L.gang;
      if (e.air) {
        var drop = e.st === 'drop', sw = sin((e.sway || 0) * 1.3) * 0.12, i;
        if (!drop) {
          g.save(); g.translate(0, 0.95); g.rotate(sw);
          for (i = 0; i < 5; i++) Ln([0, 0.1, -1.3 + i * 0.65, 2.1], 0.02, '#d8d0c0');
          canopy(0, 2.05, 1.5, 1.0, G.sail, '#d8c8a8');
          g.restore();
        } else {
          var u = e.lz ? clamp(1 - e.lz.t / e.lz.T, 0, 1) : 1;
          g.globalAlpha = max(0, 1 - u * 1.2); canopy(0.8 * u, 3.0 + u * 2.6, 1.3, 0.7, G.sail, '#d8c8a8'); g.globalAlpha = 1;
        }
        B(-0.42, 0.62, 0.22, 0.42, G.paint2);
        pirate(0, 0.55, 1, L, t, drop ? -1.2 : 1.6, true);
      } else {
        gwheel(-0.5, 0.2, 0.2, e.wheel, 0, STEEL2, 4); gwheel(0.55, 0.2, 0.2, e.wheel, 0, STEEL2, 4);
        V(-0.62, 0.25, 1.12, 0.12, G.paint2, 0.06); Tk(0.5, 0.3, 0.42, 1.25, 0.07, STEEL); Ln([0.3, 1.25, 0.58, 1.25], 0.06, DARK);
        B(-0.72, 0.3, 0.25, 0.25, DARK); flame(-0.74, 0.42, 0.35 + (abs(e.vx) > 10 ? 0.3 : 0), 0.06, t);
        Pg([0.7, 0.18, 1.05, 0.28, 0.7, 0.4], BONE);
        B(-0.34, 1.0, 0.2, 0.4, G.sail);
        var lean = e.st === 'lunge' && e.lz && e.lz.t < e.lT ? 0.15 : 0;
        g.save(); g.rotate(-lean); pirate(0, 0.95, 0.9, L, t, -0.2, true); g.restore();
      }
    }

    // ---- boss: Il Gabbiere dell'Arca — a ship's mast walking on four crane legs, the lookout in the crow's nest
    var OUT_GAB = [-2.6, 0, 2.6, 0, 1.9, 2.35, 1.0, 2.95, 0.35, 2.95, 0.35, 5.95, 1.0, 6.0, 1.0, 7.0, -1.0, 7.0, -1.0, 6.0, -0.35, 5.95, -0.35, 2.95, -1.0, 2.95, -1.9, 2.35];
    var CR_GAB = [[0.25, -1.2, 2.9, -0.8, 2.6, -1.1, 2.4], [0.5, 0.1, 4.6, -0.15, 4.2, 0.1, 3.8], [0.7, 0.6, 6.8, 0.2, 6.45, 0.5, 6.1], [0.85, 1.2, 2.8, 1.5, 2.55, 1.3, 2.4]];
    var LOOKOUT = makeLook(5005, 1); LOOKOUT.hat = 3; LOOKOUT.goggles = false; LOOKOUT.patch = true; LOOKOUT.parrot = false;
    function spyAngle(b) { return clamp(atan2((P.y + 0.3) - (b.y + 7.05), abs(P.x - b.x) + 2), -0.9, 0.1); }
    function drawGabbiere(b, t) {
      var stun = b.st === 'stun', wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), i;
      g.scale(-1, 1);                                   // local +x = towards the bike
      stunAura(b, 0, 3.4, 3.4, 4.0, t);
      var crouch = stun ? 0.6 : 0, walk = stun ? 0 : sin(b.x * 1.3) * 0.4;
      g.translate(0, -crouch * 0.4);
      var feet = [[-2.3, walk], [-1.0, -walk], [1.0, walk], [2.3, -walk]];
      for (i = 0; i < 4; i++) {
        var fx = feet[i][0] + feet[i][1] * 0.4, lift = max(0, feet[i][1]) * 0.5, hx = feet[i][0] * 0.55, fd = gdrop(-fx, 0.4, 0.8);
        var kx = (fx + hx) * 0.5 + (i < 2 ? -0.35 : 0.35), ky = 1.4 + lift * 0.5, col = i % 2 ? RUST2 : RUST;
        Tk(hx, 2.5, kx, ky, 0.2, col); Tk(kx, ky, fx, lift - fd + 0.12, 0.18, col);
        Ln([hx, 2.4, kx, ky + 0.15, hx + 0.1, 2.0, kx + 0.05, ky - 0.1, fx, lift - fd + 0.5], 0.035, STEEL2);
        Bf(fx - 0.3, lift - fd, 0.6, 0.14, STEEL2);
      }
      V(-1.9, 2.35, 3.8, 0.6, RUST2, 0.18); Bf(-1.9, 2.55, 3.8, 0.08, OCHRE); rv(-1.8, 2.8, 3.6, 10); hazard(-1.9, 2.35, 0.8, 0.14);
      var anc = na === 'anchors' ? wu : 0;
      Tk(0.8, 2.9, 2.6, 4.6, 0.16, STEEL2); Tk(2.6, 4.6, 3.15, 4.4, 0.12, STEEL2);
      if (!(b.atk && b.atk.id === 'anchors' && b.atk.t > 0.4)) { hangChain(3.1, 4.4, 1.0 - anc * 0.4, t, 1.3); anchorShape(3.1, 3.3 + anc * 0.4, 0.7, STEEL); }
      else hangChain(3.1, 4.4, 0.5, t, 1.3);
      B(-1.65, 2.95, 0.75, 0.6, DARK); Ci(-1.27, 3.25, 0.24, '#8a847a'); Ci(-1.27, 3.25, 0.1, DARK);   // the net reel
      V(-0.28, 2.95, 0.56, 3.1, '#6a4a30', 0.12); rust(-0.28, 2.95, 0.56, 3.1, 3, 2);                      // the mast
      for (i = 0; i < 6; i++) Ln([-0.25, 3.1 + i * 0.48, 0.25, 3.3 + i * 0.48], 0.035, '#c9b58a');
      Tk(-1.6, 5.25, 1.6, 5.25, 0.12, '#5a3e28');
      Pg([-1.5, 5.18, 1.5, 5.18, 1.2, 4.15 + sin(t * 2) * 0.1, -1.3, 4.25], 'rgba(216,200,160,0.85)'); Bf(-0.8, 4.5, 0.4, 0.3, '#a88a60');
      cracks(CR_GAB, wr, t);
      V(-1.0, 6.0, 2.0, 0.9, '#7a5a3a', 0.14); Bf(-1.0, 6.3, 2.0, 0.07, IRON2); Bf(-1.0, 6.65, 2.0, 0.07, IRON2);   // the coffa
      B(-0.25, 6.9, 0.36, 0.34, LOOKOUT.skin); Bf(-0.05, 7.04, 0.07, 0.07, '#120e0c'); hat(-0.25, 7.24, 1, LOOKOUT, LOOKOUT.gang, t);
      var glare = b.atk && b.atk.id === 'glare', gl = na === 'glare' ? wu : 0;
      g.save(); g.translate(0.15, 7.05); g.rotate(spyAngle(b));
      B(0, -0.13, 1.2, 0.26, BRASS); B(1.1, -0.17, 0.65, 0.34, BRASS2); B(1.7, -0.21, 0.25, 0.42, BRASS);
      Ci(1.95, 0, 0.17, glare || gl > 0.3 ? '#fff6c8' : '#5fa8c8');
      if (glare || gl > 0) glow(1.95, 0, 1.2, 1.2, C_SUN, glare ? 0.9 : gl);
      g.restore();
      Ln([0, 7.0, 0, 8.0], 0.05, DARK); Pg([0, 8.0, -0.9, 7.88 + sin(t * 6) * 0.06, 0, 7.72], RED);
      if (b.whistleT > 0) { g.save(); g.scale(-1, 1); txt('FIIIU!', -1.4, 8.1 + (1 - b.whistleT) * 0.5, 0.45, '#ffe9a8'); g.restore(); }
      weakPoint(0, 2.65, 0.36, b, t);
      if (stun) stars(0, 7.9, 0.6, t);
      if (isWeak(b)) outline(OUT_GAB, t);
    }

    // ---- boss: Fede, Speranza e Carità — three ghostly biplanes bound in rust, flying in formation (one HP bar)
    var GLAD_COL = ['#7a8a7e', '#6e8292', '#8a7e70'], GLAD_TAG = ['F', 'S', 'C'];
    function biplane(x, y, s, idx, t, ghost, rot) {
      if (RB.bossArt && RB.bossArt.biplane && RB.bossArt.biplane(g, x, y, s, idx, t, ghost, rot)) return;
      var c = ghost ? '#cffbea' : GLAD_COL[idx], pa = abs(sin(t * 38 + idx));
      g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(s, s);
      glow(0, 0, 1.8, 1.0, C_GHOST, ghost ? 0.55 : 0.22);
      Bf(-0.45, -0.34, 1.3, 0.1, dk(c));
      Pg([-1.25, 0.02, -1.55, 0.45, -1.35, 0.47, -1.05, 0.1], c); Bf(-1.5, -0.03, 0.45, 0.07, dk(c));
      Pg([-1.25, -0.05, 0.75, -0.2, 0.95, 0, 0.85, 0.22, -1.25, 0.1], c);
      Bf(-0.1, 0.12, 0.35, 0.12, '#1a1a1a');
      Ci(0.05, 0.32, 0.12, ghost ? '#eafff6' : '#9fd8c8'); Bf(0.05, 0.3, 0.14, 0.05, '#2a5a5a');
      Ln([-0.05, 0.25, -0.5, 0.3 + sin(t * 12 + idx) * 0.06], 0.05, '#e8e0d0');
      Ln([-0.2, -0.28, -0.25, 0.5], 0.04, DARK); Ln([0.5, -0.28, 0.45, 0.5], 0.04, DARK); Ln([-0.2, -0.28, 0.45, 0.5], 0.02, '#c8c0b0');
      Bf(-0.5, 0.48, 1.4, 0.11, c); Bf(-0.5, 0.56, 1.4, 0.03, lt(c));
      Bf(0.75, -0.15, 0.2, 0.32, STEEL2);
      g.globalAlpha = 0.35; Bf(1.0, -0.55, 0.05, 1.1, '#e8e0d0'); g.globalAlpha = 1;
      Bf(0.98, -0.5 * pa, 0.07, pa, '#4a3a2a'); Ci(1.02, 0.01, 0.07, DARK);
      if (!ghost) {
        Bf(-0.9, -0.08, 0.3, 0.17, RUST); Bf(0.2, 0.46, 0.35, 0.12, RUST2); Ci(-0.6, -0.12, 0.06, OCHRE); Ci(0.6, 0.5, 0.05, OCHRE);
        Ln([-0.4, -0.3, -0.5, -0.7, -0.35, -0.92], 0.05, STEEL2);
      }
      txt(GLAD_TAG[idx], -1.32, 0.24, 0.24, ghost ? '#ffffff' : '#f2e6cc');
      g.restore();
    }
    function drawGladiatori(b, t) {
      var stun = b.st === 'stun' || b.grounded, n = planesOf(b), na = nextAtk(b), wu = windupOf(b), z = b.lz, loopA = 0, i, pp;
      stunAura(b, 0, 0.2, 3.6, 2.2, t);
      if (b.atk && b.atk.id === 'loop' && z && !z.done && !z.dead && z.t > b.lT) loopA = clamp(1 - (z.t - b.lT) / max(0.1, z.T - b.lT), 0, 1) * TAU;
      g.save(); if (loopA) g.rotate(loopA);
      for (i = n - 1; i >= 0; i--) {
        pp = planeAt(b, i);
        biplane(pp.x, pp.y + sin(t * 2 + i * 1.7) * 0.12, i ? 0.92 : 1, i, t, false, stun ? -0.12 : 0);
        if (na === 'bombs3' && wu > 0) glow(pp.x, pp.y - 0.4, 0.45, 0.32, C_RED, wu);
      }
      g.restore();
      if (b.strafeT > 0) { g.globalAlpha = 0.7; for (i = 0; i < n; i++) { pp = planeAt(b, i); Ln([pp.x + 1.05, pp.y - 0.05, pp.x + 1.05 + 1.5, pp.y - 1.6], 0.05, '#ffe9a8'); } g.globalAlpha = 1; }
      pp = planeAt(b, 0);
      if (isWeak(b)) weakPoint(pp.x + 0.95, pp.y + 0.02, 0.22, b, t);
      if (stun) stars(0, 1.7, 0.6, t);
      if (isWeak(b)) outline([-b.hw, b.y0, b.hw, b.y0, b.hw, b.y1, -b.hw, b.y1], t);
    }

    // ---- final boss: L'Ammiraglio dell'Arca — a walking bridge-tower plugged into the Cuore dell'Arca
    var OUT_AMM = [-3.4, 0.2, 3.4, 0.2, 3.6, 2.2, 3.9, 4.4, 1.6, 4.5, 1.4, 8.2, -0.8, 8.2, -1.0, 4.5, -3.4, 4.5, -3.3, 2.2];
    var CR_AMM = [[0.2, -2.6, 4.2, -2.2, 3.7, -2.5, 3.2], [0.4, 2.2, 3.9, 2.6, 3.4, 2.3, 2.9], [0.6, 0.2, 6.3, -0.2, 5.8, 0.1, 5.2], [0.8, -1.4, 3.6, -0.9, 3.0, -1.3, 2.5, -1.0, 2.3]];
    var ADMIRAL = makeLook(1940, 2); ADMIRAL.beard = true; ADMIRAL.beardCol = '#e8e2d4'; ADMIRAL.skin = '#e0a878';
    function drawAmmiraglio(b, t) {
      var stun = b.st === 'stun', wr = wreckOf(b), wu = windupOf(b), na = nextAtk(b), ph = b.phase, i;
      var tilt = b.tiltT > 0 ? sin(min(1, b.tiltT) * PI) * 0.1 : (ph >= 4 ? 0.035 * sin(t * 1.3) : 0);
      g.scale(-1, 1);                                   // local +x = towards the bike
      stunAura(b, 0, 4.0, 4.4, 4.6, t);
      g.rotate(-tilt);
      var crouch = stun ? 0.7 : 0, walk = stun ? 0 : sin(b.x * 0.8) * 0.45;
      g.translate(0, -crouch * 0.5);
      var legs = [[-2.6, walk], [-1.2, -walk], [1.2, walk], [2.6, -walk]];
      for (i = 0; i < 4; i++) {
        var lx = legs[i][0] + legs[i][1] * 0.5, up = max(0, legs[i][1]) * 0.6, fd = gdrop(-lx, 0.4, 0.8);
        V(lx - 0.3, up - fd + 0.2, 0.6, 2.0 + fd - up, i % 2 ? STEEL2 : '#55504a', 0.14);
        Bf(lx - 0.13, 1.1 + up * 0.5, 0.26, 1.1, '#b8b0a0');
        B(lx - 0.45, up - fd, 0.9, 0.24, DARK); Bf(lx - 0.32, 1.9, 0.64, 0.1, OCHRE);
      }
      // the hull: a warship's bow section, the ram towards the bike
      Pg([-3.4, 2.1, 2.8, 2.1, 3.9, 4.4, -3.4, 4.4], '#4a4440'); Pg([-3.2, 2.3, 2.7, 2.3, 3.6, 4.2, -3.2, 4.2], '#5c5650');
      Bf(-3.4, 2.9, 6.6, 0.12, RUST); rust(-3.2, 2.3, 6.2, 1.9, 8, 7); rv(-3.1, 4.0, 6.4, 18); rv(-3.1, 2.45, 5.8, 16);
      for (i = 0; i < 4; i++) { Ci(-2.4 + i * 1.3, 3.4, 0.18, ph >= 3 ? '#ff7a3a' : '#ffd34d'); Ci(-2.4 + i * 1.3, 3.42, 0.09, '#fff2c0'); }
      Gl(-3.3, 2.15, 6.8, 0.07, ph >= 3 ? RED : ORANGE);
      Pg([3.6, 2.2, 4.3, 2.55, 3.75, 2.95], BONE); B(3.2, 2.25, 0.5, 0.36, DARK);           // ram + harpoon port
      if (na === 'harpoon' || (b.atk && b.atk.id === 'harpoon' && b.aimT > 0)) glow(3.6, 2.4, 0.9, 0.7, C_RED, max(wu, 0.6 + 0.3 * sin(t * 20)));
      if (wr > 0.4) hole(-2.6, 2.6, 0.8, 0.55);
      if (wr > 0.7) { hole(0.8, 3.3, 0.7, 0.5); fireUp(1.15, 3.8, 0.2, 0.5, t, 4); }
      cracks(CR_AMM, wr, t);
      // deck cannons (broadside), mirrored so their barrels point at the bike
      var heat = na === 'broadside' ? wu : 0, kick = b.fireT > 0 ? 0.25 : 0;
      for (i = 0; i < 2; i++) { g.save(); g.translate(i ? -2.4 : 2.4, 0); g.scale(-1, 1); turret(0, 4.4, -0.35, ph >= 2, 0.8, heat, kick); g.restore(); }
      // the Cuore dell'Arca on the rear deck: caged until phase 3, then exposed and crackling
      var cx = -2.3, cy = 5.4, open = ph >= 3, pulse = 0.85 + 0.15 * sin(t * (open ? 9 : 4));
      Ln([-1.6, 5.2, -1.0, 6.1], 0.14, DARK); Ln([-1.7, 5.7, -1.0, 7.0], 0.1, IRON2);
      glow(cx, cy, 1.7 * pulse, 1.7 * pulse, isWeak(b) ? C_CYAN : C_RUSTGLOW, open ? 0.85 : 0.45);
      Ci(cx, cy, 0.72, '#8a2a12'); Ci(cx, cy, 0.56 * pulse, '#ff6a2a'); Ci(cx - 0.12, cy + 0.12, 0.24, '#ffd08a');
      if (!open) {
        for (i = 0; i < 5; i++) Ln([cx + (i - 2) * 0.3, cy - 0.8, cx + (i - 2) * 0.33, cy + 0.82], 0.08, IRON2);
        Bf(cx - 0.85, cy - 0.06, 1.7, 0.12, IRON);
      } else {
        for (i = 0; i < 5; i++) Bf(cx + (i - 2) * 0.3 - 0.04, cy - 0.95, 0.08, 0.25, IRON2);
        if (sin(t * 30) > -0.3) { Ln([cx, cy + 0.7, cx + 0.3, cy + 1.2, cx - 0.1, cy + 1.5, cx + 0.2, cy + 2.0], 0.05, '#ffe9a8'); Ln([cx - 0.6, cy + 0.3, cx - 1.1, cy + 0.6, cx - 1.0, cy + 1.1], 0.04, '#ffd34d'); }
      }
      if (b.coreT > 0 || (na === 'storm' && wu > 0)) glow(cx, cy, 2.4, 2.4, C_GOLD, 0.5 + 0.3 * sin(t * 30));
      if (b.pulseT > 0) { g.globalAlpha = 0.6; g.strokeStyle = '#9ff3ff'; g.lineWidth = 0.08; g.beginPath(); g.arc(cx, cy, 0.9 + ((t * 3) % 1) * 2.2, 0, TAU); g.stroke(); g.globalAlpha = 1; }
      // the bridge tower and the Admiral at the window
      V(-1.0, 4.4, 2.6, 2.2, '#4a4440', 0.2); V(-0.8, 6.6, 2.2, 1.3, '#5c5650', 0.16); rv(-0.9, 6.3, 2.4, 8);
      Bf(-0.6, 6.85, 1.8, 0.65, '#1d2b33');
      B(0.12, 6.6, 0.55, 0.38, NAVY); Bf(0.08, 6.92, 0.16, 0.06, BRASS); Bf(0.55, 6.92, 0.16, 0.06, BRASS);
      B(0.22, 6.98, 0.34, 0.32, ADMIRAL.skin);
      Pg([0.22, 7.08, 0.58, 7.08, 0.52, 6.86, 0.4, 6.78, 0.28, 6.86], ADMIRAL.beardCol);
      Gl(0.44, 7.16, 0.09, 0.08, ph >= 3 ? '#ff5a2a' : '#ffd34d');
      Pg([0.04, 7.3, 0.78, 7.3, 0.62, 7.52, 0.4, 7.66, 0.18, 7.52], '#141210'); Bf(0.04, 7.3, 0.74, 0.04, BRASS);
      Pg([-0.55, 7.45, -0.25, 7.45, 0.1, 6.9, -0.2, 6.9], 'rgba(255,255,255,0.16)');
      var rw = 0.9 * abs(cos(t * 6));
      Ln([0.6, 7.9, 0.6, 8.3], 0.07, STEEL2); Bf(0.6 - rw, 8.28, rw * 2, 0.07, STEEL);
      V(-0.75, 7.9, 0.45, 0.45, '#3a3634', 0.08); Bf(-0.75, 8.2, 0.45, 0.1, RED); smokeStack(-0.52, 8.4, t, 0.3, ph >= 3);
      Ln([1.4, 7.9, 1.4, 8.9], 0.05, DARK); jolly(1.4, 8.9, 0.8, 0.5, ADMIRAL, t);
      if (b.callT > 0) { g.save(); g.scale(-1, 1); txt(SAY.board[learnLang()], -0.5, 9.4 + (1 - b.callT) * 0.4, 0.42, '#ffe9a8'); g.restore(); }
      if (isWeak(b)) weakPoint(cx, cy, 0.34, b, t);
      if (stun) stars(0.3, 8.7, 0.7, t);
      if (isWeak(b)) outline(OUT_AMM, t);
    }
    // sky effects in world space: a plane leaving the formation, the freed ghosts flying into the sun
    function drawSkyFx(f, t) {
      if (f.t < 0) return;
      if (f.kind === 'echo') { drawEcho(f, t); return; }
      var a = f.kind === 'fallplane' ? clamp((f.dur - f.t) / 1.0, 0, 1) : clamp(min(f.t * 2, (f.dur - f.t) / 1.5), 0, 1);
      g.globalAlpha = a;
      if (f.kind === 'fallplane') { for (var i = 1; i < 4; i++) puff(f.x - f.vx * 0.06 * i, f.y - f.vy * 0.06 * i + 0.2, 0.25 + i * 0.12, 0.35 * a / i, '#3a302c'); g.globalAlpha = a; }
      biplane(f.x, f.y, 1, f.idx, t, f.kind === 'freed', f.rot);
      g.globalAlpha = 1;
    }
    function drawProjectile(p, t) {
      if (RB.bossArt && RB.bossArt.shot && RB.bossArt.shot(g, p, t, P.x, P.y)) return;
      switch (p.kind) {
        case 'molotov':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); B(-0.09, -0.16, 0.18, 0.32, '#3f7d4e'); g.restore();
          fireUp(p.x, p.y + 0.1, 0.1, 0.4, t, p.x); break;
        case 'net':
          g.globalAlpha = 0.85; Ci(p.x, p.y, 0.7, '#7a8a6a'); g.globalAlpha = 1;
          Ln([p.x - 0.6, p.y - 0.3, p.x + 0.6, p.y + 0.3], 0.04, DARK); Ln([p.x - 0.6, p.y + 0.3, p.x + 0.6, p.y - 0.3], 0.04, DARK);
          Ln([p.x, p.y - 0.7, p.x, p.y + 0.7], 0.04, DARK); Ci(p.x - 0.6, p.y - 0.4, 0.09, STEEL); Ci(p.x + 0.6, p.y - 0.4, 0.09, STEEL); break;
        case 'barrel':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); B(-0.3, -0.4, 0.6, 0.8, '#5a6a4a'); Bf(-0.3, -0.08, 0.6, 0.1, DARK); g.restore();
          g.globalAlpha = 0.4; Ci(p.x - p.vx * 0.03, p.y - p.vy * 0.03 + 0.3, 0.3, '#8aa04a'); g.globalAlpha = 1; break;
        case 'bomb':
          Ci(p.x, p.y, 0.36, '#2a2422'); Ci(p.x - 0.1, p.y + 0.1, 0.16, '#55504a'); Pg([p.x - 0.2, p.y + 0.3, p.x, p.y + 0.75, p.x + 0.2, p.y + 0.3], STEEL2);
          Ci(p.x, p.y - 0.3, 0.08, sin(t * 40) > 0 ? RED : '#ffd34d'); break;
        case 'cannonball':
          g.globalAlpha = 0.35; Ci(p.x - p.vx * 0.03, p.y - p.vy * 0.03, 0.3, FLAME2); g.globalAlpha = 1;
          Ci(p.x, p.y, 0.36, '#1a1716'); Ci(p.x - 0.1, p.y + 0.1, 0.14, '#55504a'); break;
        case 'mace':
          Ci(p.x, p.y, p.r, STEEL2); g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
          Pg([p.r * 0.7, -0.1, p.r * 1.8, 0, p.r * 0.7, 0.1], BONE); Pg([-p.r * 0.7, -0.1, -p.r * 1.8, 0, -p.r * 0.7, 0.1], BONE);
          Pg([-0.1, p.r * 0.7, 0, p.r * 1.8, 0.1, p.r * 0.7], BONE); Pg([-0.1, -p.r * 0.7, 0, -p.r * 1.8, 0.1, -p.r * 0.7], BONE); g.restore(); break;
        case 'scrapchunk':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); B(-0.35, -0.22, 0.7, 0.44, RUST); B(-0.1, 0.1, 0.5, 0.26, STEEL2); g.restore(); break;
        case 'rock':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); B(-0.5, -0.42, 1.0, 0.84, STONE2); B(-0.3, -0.5, 0.6, 0.4, STONE); g.restore(); break;
        case 'megastone': megastone(p.x, p.y, p.r, p.rot, 0); break;
        case 'bottle':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); B(-0.08, -0.16, 0.16, 0.24, '#3f8a5e'); Bf(-0.04, 0.08, 0.08, 0.12, '#2f6a46'); Bf(-0.05, -0.1, 0.03, 0.14, 'rgba(255,255,255,0.45)'); g.restore(); break;
        case 'pastizzone':
          glow(p.x, p.y, 0.9, 0.9, C_FIRE, 0.5);
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
          Pg([-0.55, 0, 0, 0.34, 0.55, 0, 0, -0.34], '#d9a23a'); Pg([-0.36, 0, 0, 0.2, 0.36, 0, 0, -0.2], '#f2cf7a'); Ln([-0.4, 0.02, 0.4, -0.02], 0.04, '#b5802a'); g.restore();
          g.globalAlpha = 0.45; Ci(p.x - p.vx * 0.04, p.y - p.vy * 0.04 + 0.2, 0.25, '#fff'); g.globalAlpha = 1; break;
        case 'pastizzo':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
          Pg([-0.3, 0, 0, 0.2, 0.3, 0, 0, -0.2], '#e8b54a'); Pg([-0.18, 0, 0, 0.1, 0.18, 0, 0, -0.1], '#f7dc8a'); g.restore();
          g.globalAlpha = 0.4; Ci(p.x - p.vx * 0.025, p.y - p.vy * 0.025, 0.16, '#fff'); g.globalAlpha = 1; break;
        case 'pellet':
          Ln([p.x, p.y, p.x - p.vx * 0.022, p.y - p.vy * 0.022], 0.09, '#ffd9a0'); break;
        case 'firework':
          g.globalAlpha = 0.55; Ln([p.x, p.y, p.x - p.vx * 0.05, p.y - p.vy * 0.05], 0.16, '#ffb347'); g.globalAlpha = 1;
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); B(-0.32, -0.07, 0.5, 0.14, (p.hue & 1) ? '#ff3df0' : '#4af0ff'); Pg([0.18, -0.11, 0.36, 0, 0.18, 0.11], '#ffe14a'); g.restore(); break;
        case 'spear':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); B(-0.9, -0.04, 0.9, 0.08, STEEL); Pg([0, -0.12, 0.42, 0, 0, 0.12], BONE); g.restore();
          Ln([P.x + 0.6, P.y + 0.5, p.x - cos(p.rot) * 0.9, p.y - sin(p.rot) * 0.9], 0.04, '#b9a27a'); break;
        case 'coal':
          glow(p.x, p.y, 0.6, 0.6, C_FIRE, 0.6);
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); Pg([-0.3, -0.1, -0.1, 0.26, 0.28, 0.14, 0.24, -0.22, -0.05, -0.28], '#1c1816'); Bf(-0.1, -0.05, 0.18, 0.12, '#ff7a1a'); g.restore(); break;
        case 'dynamite':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); B(-0.08, -0.22, 0.16, 0.44, '#c8302a'); Bf(-0.08, 0.06, 0.16, 0.05, '#e8d4a8'); g.restore();
          Ci(p.x + sin(p.rot) * 0.26, p.y + cos(p.rot) * 0.26, 0.07, sin(t * 50) > 0 ? '#fff6d8' : '#ffb347'); break;
        case 'wagon':
          g.save(); g.translate(p.x, p.y - 0.72);
          g.globalAlpha = 0.5; for (var wi = 1; wi < 4; wi++) Bf(-1.3 - wi * 0.9, 0.5, 0.7, 0.08, '#e8f4f0'); g.globalAlpha = 1;
          wheel(-0.75, 0.32, 0.32, t * 30, 0, STEEL2, 4); wheel(0.75, 0.32, 0.32, t * 30, 0, STEEL2, 4);
          Pg([-1.3, 0.5, 1.3, 0.5, 1.45, 1.6, -1.45, 1.6], '#4a3c30'); Pg([-1.18, 0.6, 1.18, 0.6, 1.3, 1.5, -1.3, 1.5], '#5e4c3c');
          Bf(-1.45, 1.55, 2.9, 0.1, '#2a2420'); for (wi = 0; wi < 4; wi++) Ci(-0.9 + wi * 0.6, 1.65, 0.2, '#1c1a18');
          glow(1.4, 0.8, 0.9, 0.5, C_GHOST, 0.4); g.restore(); break;
        case 'bone':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot + 0.6);
          B(-0.5, -0.07, 1.0, 0.14, BONE); Ci(-0.52, 0.08, 0.12, BONE); Ci(-0.52, -0.08, 0.12, BONE); Ci(0.52, 0.08, 0.12, BONE); Ci(0.52, -0.08, 0.12, BONE); g.restore(); break;
        case 'sporeball':
          glow(p.x, p.y, 0.9, 0.9, C_SPORE, 0.55); Ci(p.x, p.y, 0.3, '#a8502a'); Ci(p.x - 0.08, p.y + 0.08, 0.14, '#d8783a'); break;
        // ---- v14 world 3
        case 'zbomb':
          Ci(p.x, p.y, 0.26, '#2a2422'); Ci(p.x - 0.08, p.y + 0.08, 0.1, '#55504a');
          Pg([p.x - 0.18, p.y + 0.18, p.x - 0.22, p.y + 0.5, p.x + 0.22, p.y + 0.5, p.x + 0.18, p.y + 0.18], RUST2);
          Ci(p.x, p.y - 0.24, 0.07, sin(t * 40) > 0 ? RED : '#ffd34d'); break;
        case 'gbomb':
          glow(p.x, p.y, 0.6, 0.6, C_GHOST, 0.45); Ci(p.x, p.y, 0.24, '#3a4a44'); Pg([p.x - 0.16, p.y + 0.16, p.x, p.y + 0.5, p.x + 0.16, p.y + 0.16], '#6a8a7e'); break;
        case 'shell':
          g.globalAlpha = 0.35; Ci(p.x - p.vx * 0.03, p.y - p.vy * 0.03, 0.26, FLAME2); g.globalAlpha = 1;
          g.save(); g.translate(p.x, p.y); g.rotate(atan2(p.vy, p.vx)); B(-0.32, -0.12, 0.44, 0.24, BRASS2); Pg([0.12, -0.12, 0.34, 0, 0.12, 0.12], STEEL); g.restore(); break;
        case 'anchor':
          g.save(); g.translate(p.x, p.y + 0.45); g.rotate(sin(p.rot * 0.3) * 0.4); anchorShape(0, 0, 0.75, STEEL); g.restore();
          Ln([p.x, p.y + 0.5, p.x - p.vx * 0.12, p.y - p.vy * 0.12 + 1.4], 0.06, '#8a847a'); break;
        case 'chainnet':
          g.globalAlpha = 0.85; Ci(p.x, p.y, 0.7, '#5a5650'); g.globalAlpha = 1;
          Ln([p.x - 0.6, p.y - 0.3, p.x + 0.6, p.y + 0.3], 0.06, STEEL); Ln([p.x - 0.6, p.y + 0.3, p.x + 0.6, p.y - 0.3], 0.06, STEEL);
          Ln([p.x, p.y - 0.7, p.x, p.y + 0.7], 0.06, STEEL); Ln([p.x - 0.7, p.y, p.x + 0.7, p.y], 0.06, STEEL);
          Ci(p.x - 0.6, p.y - 0.4, 0.1, IRON2); Ci(p.x + 0.6, p.y - 0.4, 0.1, IRON2); break;
        case 'crate':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot * 0.5); B(-0.42, -0.42, 0.84, 0.84, '#8a6a40');
          Ln([-0.4, -0.4, 0.4, 0.4], 0.07, '#5a4028'); Ln([-0.4, 0.4, 0.4, -0.4], 0.07, '#5a4028'); Bf(-0.42, -0.06, 0.84, 0.12, RUST2); g.restore(); break;
        case 'skyspear':
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); B(-1.0, -0.045, 1.0, 0.09, BRASS);
          Pg([0, -0.13, 0.45, 0, 0, 0.13], STEEL); Ln([0.05, 0.12, -0.2, 0.3], 0.05, STEEL); Ln([0.05, -0.12, -0.2, -0.3], 0.05, STEEL); g.restore();
          Ln([P.x + 0.6, P.y + 0.5, p.x - cos(p.rot) * 1.0, p.y - sin(p.rot) * 1.0], 0.045, '#d8c08a'); break;
        case 'missile':
          if (p.trail) {
            for (var mi = 0; mi < p.trail.length; mi += 2) {
              var mk = (mi + 2) / (p.trail.length + 2);
              g.globalAlpha = 0.42 * mk; Ci(p.trail[mi], p.trail[mi + 1], 0.12 + (1 - mk) * 0.32, mk > 0.75 ? '#8a7a6a' : '#5a524c');
            }
            g.globalAlpha = 1;
          }
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
          flame(-0.32, 0, 0.35, 0.08, t + p.x);
          B(-0.32, -0.08, 0.52, 0.16, RUST); Pg([0.2, -0.08, 0.38, 0, 0.2, 0.08], '#d8d0c0');
          Pg([-0.32, 0.06, -0.42, 0.2, -0.2, 0.06], RUST2); Pg([-0.32, -0.06, -0.42, -0.2, -0.2, -0.06], RUST2); Bf(-0.1, -0.08, 0.06, 0.16, ORANGE);
          g.restore(); break;
        // ---- world 4 update
        case 'bolt':
          g.globalAlpha = 0.35; Ln([p.x - cos(p.rot) * 2, p.y - sin(p.rot) * 2, p.x - cos(p.rot) * 5.5, p.y - sin(p.rot) * 5.5], 0.3, '#ffe9a8'); g.globalAlpha = 1;
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); B(-2.3, -0.08, 2.4, 0.16, '#a8764a'); Pg([0, -0.24, 0.75, 0, 0, 0.24, 0.12, 0], STEEL); Pg([-2.3, 0.08, -2.7, 0.34, -1.8, 0.08], '#d8322a'); Pg([-2.3, -0.08, -2.7, -0.34, -1.8, -0.08], '#d8322a'); Bf(-0.2, -0.12, 0.2, 0.24, BRASS); g.restore(); break;
        case 'clockhand':
          glow(p.x, p.y, 1.3, 1.3, C_GOLD, 0.45); g.globalAlpha = 0.35; item('hand', p.x - p.vx * 0.015, p.y - p.vy * 0.015, p.big ? 0.62 : 0.46, p.rot + 0.7, t); g.globalAlpha = 1; item('hand', p.x, p.y, p.big ? 0.62 : 0.46, p.rot, t); break;
        case 'stopsign': case 'plate': case 'gear': case 'keg': item(p.kind, p.x, p.y, p.r, p.kind === 'plate' ? sin(p.rot) * 0.3 : p.rot, t); break;
        case 'redpen': item('redpen', p.x, p.y, 0.42, atan2(p.vy, p.vx), t); break;
        case 'needle': case 'cheese': case 'dumpling': case 'pot': case 'chime': case 'clock': case 'cone': case 'book': case 'chalkbag': case 'mine':
          item(p.kind, p.x, p.y, max(0.3, p.r) * 1.15, p.kind === 'needle' || p.kind === 'chime' || p.kind === 'book' ? sin(t * 9 + p.x) * 0.15 : p.rot, t); break;
        default: Ci(p.x, p.y, p.r || 0.2, ORANGE); break;
      }
    }
    // ================================================================ world 4 update: drawing
    // small things that fly, roll, lie on the road or hang over the bike: drawn in units of their radius
    function item(kind, x, y, r, rot, t) {
      if (RB.bossArt && RB.bossArt.item && RB.bossArt.item(g, kind, x, y, r, rot, t)) return;
      var i, a;
      g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(r, r);
      switch (kind) {
        case 'needle': B(-0.12, -1.6, 0.24, 2.6, '#d8c08a'); Pg([-0.42, -1.0, 0, -2.3, 0.42, -1.0], '#ffe9a8'); Ci(0, 1.1, 0.42, BRASS2); Ci(0, 1.1, 0.2, DARK); break;
        case 'dumpling':
          Pg([-1, -0.35, -0.8, 0.3, -0.35, 0.72, 0, 0.95, 0.35, 0.72, 0.8, 0.3, 1, -0.35, 0.5, -0.62, -0.5, -0.62], '#f2e2bd'); Pg([-0.8, 0, -0.3, 0.6, 0, 0.8, -0.1, 0.1], '#fff6dc');
          Ln([0, 0.92, -0.25, 0.3], 0.1, '#c9ac74'); Ln([0, 0.92, 0.28, 0.3], 0.1, '#c9ac74'); Ln([0, 0.92, 0, 0.25], 0.1, '#c9ac74'); break;
        case 'pot': Pg([-0.95, 0.55, 0.95, 0.55, 0.72, -0.8, -0.72, -0.8], '#8a8f94'); Bf(-0.95, 0.1, 1.86, 0.16, '#5f6468'); B(-1.08, 0.5, 2.16, 0.24, '#b8bdc2'); B(-0.22, 0.74, 0.44, 0.24, DARK); Ln([-0.95, 0.4, -1.3, 0.3, -1.25, 0], 0.14, DARK); Ln([0.95, 0.4, 1.3, 0.3, 1.25, 0], 0.14, DARK); Pg([-0.75, 0.4, -0.45, 0.4, -0.5, -0.6, -0.62, -0.6], 'rgba(255,255,255,0.4)'); break;
        case 'chime': Pg([-0.4, 0.95, 0.4, 0.95, 0.62, 0.1, 1.0, -0.75, -1.0, -0.75, -0.62, 0.1], BRASS); Pg([-0.3, 0.85, -0.05, 0.85, -0.25, -0.65, -0.72, -0.65], '#fff0b8'); Bf(-1.05, -0.86, 2.1, 0.2, BRASS2); Ci(0, -1.0, 0.24, DARK); B(-0.16, 0.95, 0.32, 0.28, STEEL2); break;
        case 'clock':
          Ci(0, 0, 1, BRASS2); Ci(0, 0, 0.8, '#fff4d6'); for (i = 0; i < 12; i++) { a = i * TAU / 12; Ci(cos(a) * 0.65, sin(a) * 0.65, 0.06, DARK); }
          Ln([0, 0, cos(t * 9) * 0.55, sin(t * 9) * 0.55], 0.1, '#c02a1e'); Ln([0, 0, 0, 0.4], 0.12, DARK); Ci(-0.62, 0.95, 0.34, BRASS); Ci(0.62, 0.95, 0.34, BRASS); break;
        case 'plate': g.save(); g.scale(1, 0.42); Ci(0, 0, 1.15, '#eef2f4'); Ci(0, 0, 0.8, '#cfd6da'); g.restore(); Pg([-0.6, 0.05, -0.3, 0.5, 0.2, 0.62, 0.62, 0.05], '#c8742a'); Ci(-0.1, 0.4, 0.16, '#e8a04a'); break;
        case 'stopsign':
          g.beginPath(); for (i = 0; i < 8; i++) { a = (i + 0.5) * TAU / 8; g.lineTo(cos(a) * 1.15, sin(a) * 1.15); } g.closePath(); g.fillStyle = '#f4f0e8'; g.fill();
          g.beginPath(); for (i = 0; i < 8; i++) { a = (i + 0.5) * TAU / 8; g.lineTo(cos(a), sin(a)); } g.closePath(); g.fillStyle = '#c8201a'; g.fill(); txt('STOP', 0, 0, 0.62, '#ffffff'); break;
        case 'cone': Pg([-0.62, -0.72, 0.62, -0.72, 0.14, 1.0, -0.14, 1.0], '#ff6a14'); Pg([-0.42, -0.12, 0.42, -0.12, 0.3, 0.32, -0.3, 0.32], '#fff4e6'); B(-0.85, -0.95, 1.7, 0.25, '#d8480a'); break;
        case 'redpen': B(-1.9, -0.2, 2.5, 0.4, '#d01f26'); Pg([0.6, -0.2, 1.3, 0, 0.6, 0.2], '#f2d9a8'); Pg([1.05, -0.07, 1.3, 0, 1.05, 0.07], '#7a0c10'); B(-2.2, -0.24, 0.45, 0.48, '#f4ead2'); Bf(-1.7, 0.04, 2.2, 0.08, 'rgba(255,255,255,0.5)'); break;
        case 'book': B(-1.15, -0.85, 2.3, 1.7, '#7a2a1e'); Bf(-1.0, -0.72, 2.1, 0.18, '#f2e6c8'); Bf(-1.0, -0.5, 2.1, 0.05, '#c9b88a'); B(-1.15, -0.85, 0.3, 1.7, '#561a12'); Bf(-0.6, 0.15, 1.45, 0.42, BRASS); Bf(-0.5, 0.25, 1.25, 0.08, '#561a12'); break;
        case 'chalkbag': Ci(0, 0, 0.9, '#e8e6da'); Pg([-0.4, 0.7, 0.4, 0.7, 0.2, 1.15, -0.2, 1.15], '#cfcaba'); Ln([-0.35, 0.72, 0.35, 0.72], 0.14, '#8a6a40'); break;
        case 'barrel': case 'keg':
          B(-0.8, -1, 1.6, 2, '#7a4a28'); Bf(-0.5, -1, 0.1, 2, '#5a341a'); Bf(0.35, -1, 0.1, 2, '#5a341a'); Bf(-0.86, -0.72, 1.72, 0.22, STEEL2); Bf(-0.86, 0.5, 1.72, 0.22, STEEL2); Ci(0, 0, 0.26, kind === 'keg' ? RED : '#3a2214'); break;
        case 'bomb': Ci(0, 0, 1, '#25201e'); Ci(-0.3, 0.35, 0.3, '#5e5852'); B(-0.2, 0.9, 0.4, 0.3, STEEL2); Ln([0, 1.2, 0.3, 1.55], 0.14, '#c9b58a'); Ci(0.3, 1.58, 0.2 + 0.08 * sin(t * 40), '#ffd34d'); break;
        case 'coal': Pg([-1, -0.4, -0.4, 0.85, 0.8, 0.6, 0.95, -0.5, 0, -0.95], '#1c1816'); Pg([-0.4, -0.25, 0.1, 0.4, 0.5, -0.2], '#ff7a1a'); break;
        case 'spore': Ci(0, 0, 0.9, '#a8502a'); Ci(-0.3, 0.3, 0.35, '#e88a4a'); Ci(0.35, -0.2, 0.25, '#7a3018'); break;
        case 'ghost': Pg([-0.8, -0.95, -0.4, -0.65, 0, -0.95, 0.4, -0.65, 0.8, -0.95, 0.75, 0.3, 0.4, 0.9, -0.4, 0.9, -0.75, 0.3], '#cfeee2'); Ci(-0.28, 0.25, 0.15, DARK); Ci(0.28, 0.25, 0.15, DARK); break;
        case 'mine': Ci(0, 0, 0.9, '#3a4a50'); for (i = 0; i < 8; i++) { a = i * TAU / 8; Ln([cos(a) * 0.8, sin(a) * 0.8, cos(a) * 1.25, sin(a) * 1.25], 0.2, STEEL); } Ci(0, 0, 0.3, sin(t * 18) > 0 ? RED : '#5a1510'); break;
        case 'tire': Ci(0, 0, 1, '#1d1a19'); for (i = 0; i < 8; i++) { a = i * TAU / 8; Ln([cos(a) * 0.82, sin(a) * 0.82, cos(a), sin(a)], 0.16, '#3a3532'); } Ci(0, 0, 0.55, '#8a4a28'); Ci(0, 0, 0.4, '#2a2320'); break;
        case 'boulder': Pg([-0.95, -0.35, -0.75, 0.6, -0.1, 1, 0.7, 0.75, 1, 0, 0.7, -0.75, -0.1, -1], '#b98f5a'); Pg([-0.75, 0.6, -0.1, 1, 0.7, 0.75, 0.2, 0.35, -0.4, 0.3], '#dcb880'); Ln([0.1, -0.7, 0.25, -0.1, 0.6, 0.1], 0.1, '#7a5a34'); break;
        case 'cart': Pg([-1, -0.4, 1, -0.4, 1.15, 0.7, -1.15, 0.7], '#5e4c3c'); Bf(-1.15, 0.6, 2.3, 0.16, STEEL2); for (i = 0; i < 4; i++) Ci(-0.75 + i * 0.5, 0.78, 0.26, '#1c1a18'); break;
        case 'skull': Ci(0, 0.12, 0.92, BONE); B(-0.5, -0.98, 1.0, 0.5, BONE); Ci(-0.36, 0.1, 0.27, DARK); Ci(0.36, 0.1, 0.27, DARK); Pg([-0.12, -0.2, 0, 0.05, 0.12, -0.2], DARK); Ln([-0.2, -0.95, -0.2, -0.6], 0.08, DARK); Ln([0.15, -0.95, 0.15, -0.6], 0.08, DARK); break;
        case 'coil': for (i = 0; i < 3; i++) { g.strokeStyle = i % 2 ? '#a07a3a' : '#d8b468'; g.lineWidth = 0.24; g.beginPath(); g.arc(0, 0, 0.9 - i * 0.26, 0, TAU); g.stroke(); } Ln([0.8, 0.2, 1.15, 0.5], 0.2, '#d8b468'); break;
        case 'gear': for (i = 0; i < 10; i++) { a = i * TAU / 10; Ln([cos(a) * 0.7, sin(a) * 0.7, cos(a) * 1.05, sin(a) * 1.05], 0.3, BRASS2); } Ci(0, 0, 0.82, BRASS); Ci(0, 0, 0.55, BRASS2); for (i = 0; i < 5; i++) { a = i * TAU / 5; Ln([0, 0, cos(a) * 0.6, sin(a) * 0.6], 0.14, BRASS); } Ci(0, 0, 0.2, DARK); break;
        case 'cheese': Ci(0, 0, 1, '#d99a1e'); Ci(0, 0, 0.88, '#f7cf4a'); Ci(-0.35, 0.3, 0.2, '#d9a32a'); Ci(0.4, 0.1, 0.24, '#d9a32a'); Ci(-0.1, -0.45, 0.17, '#d9a32a'); Ci(0.15, 0.6, 0.12, '#d9a32a'); break;
        case 'paper': Ci(0, 0, 1, '#f6f1e2'); g.strokeStyle = '#c9c0a4'; g.lineWidth = 0.08; g.beginPath(); for (i = 0; i < 26; i++) { a = i * 0.7; g.lineTo(cos(a) * (0.12 + i * 0.03), sin(a) * (0.12 + i * 0.03)); } g.stroke(); Ln([0.5, -0.7, 0.85, -0.3], 0.1, '#d01f26'); Ln([-0.8, 0.2, -0.6, 0.65], 0.08, '#3a5a9a'); break;
        case 'ball': Ci(0, 0, 1, '#3a3532'); for (i = 0; i < 8; i++) { a = i * TAU / 8; Pg([cos(a) * 0.95 - sin(a) * 0.2, sin(a) * 0.95 + cos(a) * 0.2, cos(a) * 1.45, sin(a) * 1.45, cos(a) * 0.95 + sin(a) * 0.2, sin(a) * 0.95 - cos(a) * 0.2], BONE); } Ci(-0.3, 0.35, 0.3, '#7a746a'); break;
        case 'pin': B(-1.25, -0.42, 2.5, 0.84, '#d9a868'); Bf(-1.2, 0.12, 2.4, 0.14, '#f2cf98'); B(-1.8, -0.17, 0.55, 0.34, '#8a4a28'); B(1.25, -0.17, 0.55, 0.34, '#8a4a28'); break;
        case 'hand': B(-0.16, -0.9, 0.32, 2.4, '#2a2026'); Ci(0, 0.5, 0.38, '#2a2026'); Ci(0, 0.5, 0.2, BRASS); Pg([-0.55, -0.7, 0, -1.9, 0.55, -0.7, 0, -0.95], '#2a2026'); Pg([-0.2, -0.95, 0, -1.65, 0.2, -0.95], BRASS); break;
        case 'anchor': anchorShape(0, 0.4, 1, STEEL); break;
        default: Ci(0, 0, 1, ORANGE); break;
      }
      g.restore();
    }
    function drawRoller(r, t) {
      if (r.wait > 0) {                                  // the warning: an arrow on the road and the thing trembling at its owner's nose
        var u = clamp(1 - r.wait / r.T, 0, 1);
        if (r.wait > r.T) return;
        g.globalAlpha = 0.35 + 0.45 * u;
        if (hitArt('arr_r') && hitArt('arr_o')) for (var j = 0; j < 3; j++) hit(j ? 'arr_o' : 'arr_r', r.x - 1.6 - j * 1.5 - ((t * 3) % 1.5), r.y + 0.12 + 0.3 * SK, 0.72 * SK, 0.9 * SK, -PI / 2, 1);
        else for (var i = 0; i < 3; i++) { var ax = r.x - 1.6 - i * 1.5 - ((t * 3) % 1.5); Pg([ax, r.y + 0.12, ax + 0.7 * SK, r.y + 0.12 + 0.38 * SK, ax + 0.45 * SK, r.y + 0.12, ax + 0.7 * SK, r.y - 0.05], i ? ORANGE : RED); }
        g.globalAlpha = 1;
        rollerBody(r, r.x + sin(t * 40) * 0.05 * u, t, 0.6 + 0.4 * u); return;
      }
      if (hit('shade', r.x, r.y, r.r * 1.35, 1)) { i = floor(t * 12); hit('puff_d', r.x + r.r * 1.3, r.y + 0.26, 0.42, 0.42, i * 0.5, 0.75); hit('puff_d', r.x + r.r * 1.3 + 0.7, r.y + 0.32, 0.3, 0.3, -i * 0.4, 0.5); }
      else { g.globalAlpha = 0.35; Bf(r.x - r.r, r.y - 0.04, r.r * 2, 0.12, '#1a100a');
      g.globalAlpha = 0.3; Ci(r.x + r.r * 1.3, r.y + 0.25, 0.35, '#d8c090'); Ci(r.x + r.r * 2, r.y + 0.3, 0.25, '#d8c090'); g.globalAlpha = 1; }
      rollerBody(r, r.x, t, 1);
      if (r.flash > 0) { g.globalAlpha = 0.5; Ci(r.x, r.y + r.r, r.r, '#fff'); g.globalAlpha = 1; }
    }
    function rollerBody(r, x, t, k) {
      if (r.skin === 'car') {                            // right before left: a little learner's car crosses the road
        g.save(); g.translate(x, r.y); g.scale(k, k);
        if (pic('learner_car', 0, 0, 1 / 120)) {
          pic('learner_wheel', -0.54, 0.28, 1 / 118, r.rot); pic('learner_wheel', 0.54, 0.28, 1 / 118, r.rot);
          glow(-1.2, 0.58, 0.7, 0.4, C_GOLD, 0.6); txt('L', 0, 1.52, 0.32, '#c8201a'); g.restore(); return;
        }
        V(-0.95, 0.3, 1.9, 0.5, '#e8d040', 0.2); Pg([-0.6, 0.8, 0.55, 0.8, 0.35, 1.3, -0.4, 1.3], '#e8d040'); Pg([-0.45, 0.84, 0.4, 0.84, 0.26, 1.2, -0.32, 1.2], '#9fd8e8');
        wheel(-0.55, 0.28, 0.28, r.rot, 0, STEEL2, 5); wheel(0.55, 0.28, 0.28, r.rot, 0, STEEL2, 5); Ci(-0.95, 0.58, 0.1, '#fff6d8'); glow(-1.2, 0.58, 0.7, 0.4, C_GOLD, 0.6);
        B(-0.22, 1.32, 0.44, 0.34, '#f4f4f4'); txt('L', 0, 1.49, 0.34, '#c8201a'); g.restore(); return;
      }
      if (r.skin === 'cart') { item('cart', x, r.y + 0.75, r.r, 0, t); wheel(x - 0.45, r.y + 0.25, 0.25, r.rot, 0, STEEL2, 4); wheel(x + 0.45, r.y + 0.25, 0.25, r.rot, 0, STEEL2, 4); return; }
      item(r.skin, x, r.y + r.r, r.r * k, r.rot, t);
    }
    // extra drawing of the new zone kinds, on top of the common red mark
    function zoneExtra(z, t) {
      var o = z.owner, y = z.gy, hw = z.w / 2, u = clamp(1 - z.t / z.T, 0, 1), i, a;
      if (z.skin && z.t < z.early && z.launched) { item(z.skin, z.x, y + 0.35, 0.36, 0, t); if (sin(t * (z.t < 0.5 ? 50 : 18)) > 0) glow(z.x, y + 0.5, 1.1, 0.9, C_RED, 0.6); }
      if (z.lock && hit(z.t > z.lock ? 'sight_y' : 'sight_r', z.x, y + 0.9, 1, 1, z.t > z.lock ? t * 3 : 0)) { /* painted sight */ }
      else if (z.lock) {                                 // it follows the bike: a rotating sight until it locks
        g.save(); g.translate(z.x, y + 0.9); g.rotate(z.t > z.lock ? t * 3 : 0); g.strokeStyle = z.t > z.lock ? '#ffd34d' : RED; g.lineWidth = 0.09 * SK;
        for (i = 0; i < 4; i++) { a = i * TAU / 4; g.beginPath(); g.arc(0, 0, 0.85, a + 0.25, a + 1.3); g.stroke(); } g.restore();
      }
      switch (z.kind) {
        case 'twister':
          i = floor(t * 10); if (hit('twist_a', z.x + sin(i * 1.3) * 0.12, y, i % 2 ? 0.96 : -0.96, 1 + 0.03 * sin(i * 2.1), sin(t * 3) * 0.05, 0.35 + 0.6 * u)) break;
          g.globalAlpha = 0.3 + 0.5 * u;
          for (i = 0; i < 9; i++) { var tw = 0.3 + i * 0.17; g.strokeStyle = i % 2 ? '#e8cf98' : '#b8935a'; g.lineWidth = 0.17; g.beginPath(); if (g.ellipse) g.ellipse(z.x + sin(t * 5 + i * 0.7) * 0.22, y + 0.2 + i * 0.62, tw, tw * 0.28, 0, t * 9 + i, t * 9 + i + 4.6); g.stroke(); }
          g.globalAlpha = 1; break;
        case 'beam':
          if (o && !o.dead && z.bm) {
            var bx = o.x + (z.bm.bx || 0), by = o.y + (z.bm.by || 3);
            if (hitLine(z.bm.bc === '#c48cff' ? 'beam_v' : 'beam_f', 8, bx, by, z.x, y, 0.3 + 0.9 * u, 0.25 + 0.5 * u)) { glow(bx, by, 0.9, 0.9, z.bm.bc === '#c48cff' ? C_VIOLET : C_FIRE, u); break; }
            g.globalAlpha = 0.1 + 0.3 * u; Pg([bx, by + 0.12, bx, by - 0.12, z.x - hw * u, y, z.x + hw * u, y], z.bm.bc || '#ffb347'); g.globalAlpha = 0.6 * u; Ln([bx, by, z.x, y], 0.06, '#ffffff'); g.globalAlpha = 1;
            glow(bx, by, 0.9, 0.9, C_FIRE, u);
          } break;
        case 'spot':
          if (o && !o.dead && hitCone('cone_g', o.x - 2.3, o.y + 3.0, z.x, y, hw * 1.05, 0.6 + 0.4 * u)) { glow(z.x, y + 0.2, hw * 1.2, 0.6, C_GOLD, 0.7); break; }
          if (o && !o.dead) { g.globalAlpha = 0.16 + 0.24 * u; Pg([o.x - 2.35, o.y + 3.15, o.x - 2.2, o.y + 2.9, z.x + hw, y, z.x - hw, y], '#fff6c0'); g.globalAlpha = 1; glow(z.x, y + 0.2, hw * 1.2, 0.6, C_GOLD, 0.7); } break;
        case 'laser': if (hit('bar_c', z.x, y + 0.1, z.w / 2.95, 0.5 + 0.7 * u, 0, 0.6 + 0.4 * u)) break; g.globalAlpha = 0.5 + 0.5 * u; Ln([z.x - hw, y + 0.1, z.x + hw, y + 0.1], 0.06 + 0.1 * u, '#39e6ff'); for (i = 0; i < 6; i++) Ci(z.x - hw + ((i / 6 + t * 0.7) % 1) * z.w, y + 0.14, 0.07, '#e8fdff'); g.globalAlpha = 1; break;
        case 'blade': if (hit('blade', z.x, y - 0.04, hw, (0.5 + u) / 1.5, 0, 0.35 + 0.6 * u)) break; g.globalAlpha = 0.25 + 0.5 * u; Pg([z.x - hw, y, z.x, y + 0.5 + u, z.x + hw, y], '#3a2a48'); Ln([z.x - hw * u, y + 0.08, z.x + hw * u, y + 0.08], 0.09, BRASS); g.globalAlpha = 1; break;
        case 'parkbay':
          if (hit('bay', z.x, y, hw / 1.7, 1) && hit('bay_p', z.x, y + 2.12, 1, 1)) break;
          g.globalAlpha = 0.9; Ln([z.x - hw, y + 0.9, z.x - hw, y + 0.06, z.x + hw, y + 0.06, z.x + hw, y + 0.9], 0.13, '#ffffff'); g.globalAlpha = 1; B(z.x - 0.42, y + 1.7, 0.84, 0.84, '#1f5fc0'); txt('P', z.x, y + 2.12, 0.8, '#ffffff'); break;
        default: break;
      }
    }
    // the article gates: three lanes that look alike, each with its article on a sign (which one is right is not given away)
    var FZ = { on: false, l: 0, r: 0, t: 0, b: 0 };        // free part of the picture in world metres
    function freeArea() {
      var f = null;
      FZ.on = !!(vw && isFinite(vw.x0) && isFinite(vw.x1) && vw.x1 > vw.x0 && isFinite(vw.y0) && isFinite(vw.y1) && vw.y1 > vw.y0);
      if (!FZ.on) return;
      try { f = RB.ui && RB.ui.freeZone ? RB.ui.freeZone() : null; } catch (err) { f = null; }
      var W = vw.x1 - vw.x0, H = vw.y1 - vw.y0, l = f ? num(f.l, 0) : 0.02, r = f ? num(f.r, 1) : 0.98, tp = f ? num(f.t, 0.28) : 0.28, bt = f ? num(f.b, 1) : 1;
      if (r - l < 0.3) { l = 0.02; r = 0.98; }
      FZ.l = vw.x0 + l * W; FZ.r = vw.x0 + r * W; FZ.t = vw.y1 - clamp(tp, 0, 0.45) * H; FZ.b = vw.y1 - bt * H;
    }
    // a word that never slips under a display, a button or over the edge
    function txtIn(s, x, y, size, c) {
      if (FZ.on) {
        var hw = s.length * size * 0.34;
        g.save(); g.font = FONT; if (g.measureText) hw = num(g.measureText(s).width, 0) * size / 80 || hw; g.restore();
        hw += 0.15; x = FZ.r - FZ.l > hw * 2 ? clamp(x, FZ.l + hw, FZ.r - hw) : (FZ.l + FZ.r) / 2; y = min(y, FZ.t - size * 0.75);
      }
      txt(s, x, y, size, c);
    }
    var HITIT = { it: 'COLPISCI!', de: 'JETZT!', es: '¡GOLPEA!' }, LANE = ['#5ad0ff', '#ffb347', '#e58cff'];
    function gateSign(z, x, y, k, col, inside) {
      if (!hit('slate_' + max(0, LANE.indexOf(col)), x, y, k, k)) { V(x - 1.25 * k, y, 2.5 * k, 1.15 * k, '#1f4a38', 0.14); Bf(x - 1.25 * k, y, 2.5 * k, 0.16 * k, col); Bf(x - 1.25 * k, y + 1.06 * k, 2.5 * k, 0.09 * k, '#a87440'); }
      txt(z.label || '?', x, y + 0.63 * k, 0.95 * k, inside ? '#ffe98a' : '#f6f6ee');
    }
    // The three answers hang in one row between the bike and the boss, in the order of their lanes. As soon as a lane comes near, its
    // sign moves over it; until then a thread or a small arrow in the colour of the lane shows where it is.
    var GS = [];
    function drawGateSigns(b) {
      var n = 0, z, i, k, sp, l, r, y, x, w, m = 0, top;
      GS.length = 0;
      for (i = 0; i < zones.length; i++) { z = zones[i]; if (!z.done && !z.dead && (z.kind === 'gate' || z.kind === 'gateok')) GS.push(z); }
      n = GS.length;
      if (!n) return;
      GS.sort(function (p, q) { return p.x - q.x; });
      w = max(3.4, b.board.length * 0.56 + 0.9);
      if (FZ.on) { l = FZ.l; r = FZ.r; if (b.x > P.x) r = min(r, max(b.x - b.hw - 0.6, l + 5)); top = FZ.t; }
      else { l = GS[0].x - 1.3; r = GS[n - 1].x + 1.3; top = GS[0].gy + 6.4; }
      // either in front of the bike (then it may hang low) or over it: whichever makes the words bigger
      var need = max(n * 2.65, w + 0.2), l2 = max(l, P.x + 1.3), ka = min((r - l2) / need, (top - P.y - 0.7) / 2.95), kb = min((r - l) / need, (top - P.y - 1.9) / 2.95);
      if (b.signLow ? ka < kb * 0.88 : ka > kb * 1.12) b.signLow = !b.signLow;
      k = clamp(b.signLow ? ka : kb, 0.62, min(SK, 1.25));
      if (b.signLow) l = l2;
      sp = 2.65 * k;
      y = min(top - 2.95 * k, max(GS[0].gy, P.y - 0.5) + (b.signLow ? 2.2 : 3.1));
      for (i = 0; i < n; i++) {
        z = GS[i]; x = clamp(z.x, l + 1.3 * k + i * sp, r - 1.3 * k - (n - 1 - i) * sp); if (i && x < z.sx0 + sp) x = z.sx0 + sp;
        if (i + 1 < n) GS[i + 1].sx0 = x;
        var c = LANE[i % 3], inside = abs(P.x - z.x) < z.w / 2 + 0.45;
        if (z.x < r + 0.4) { if (!hitLine('line_' + LANES[i % 3], 3, x, y, z.x, z.gy + 0.15, 0.8 * SK, 0.85)) { g.globalAlpha = 0.75; Ln([x, y, z.x, z.gy + 0.15], 0.06 * SK, c); g.globalAlpha = 1; } }
        else if (!hit('arr_' + LANES[i % 3], x + 0.33 * k, y - 0.25 * k, 0.5 * k, 0.75 * k, PI / 2)) Pg([x - 0.2 * k, y - 0.42 * k, x + 0.35 * k, y - 0.22 * k, x - 0.2 * k, y - 0.02 * k], c);
        if (!hit('bar_' + LANES[i % 3], z.x, z.gy + 0.03, z.w / 2.95, 0.95 * SK)) Bf(z.x - z.w / 2, z.gy, z.w, 0.12 * SK, c);
        gateSign(z, x, y, k, c, inside); m += x;
      }
      if (!b.board) return;
      x = clamp(m / n, l + w * k / 2 + 0.08, max(l + w * k / 2 + 0.08, r - w * k / 2 - 0.08)); y += 1.42 * k;
      var pe = hitArt('plate'), pw, ph, pc, pu, pt, pf;
      if (pe) {                                          // the enamel plate: both ends as painted, the middle stretched to the word
        pw = pe.img.naturalWidth || pe.img.width; ph = pe.img.naturalHeight || pe.img.height; pc = 60 / HPM.plate; pu = w * k + 0.16; pt = 1.52 * k; pf = pc * k; g.save(); g.translate(x - pu / 2, y - 0.08); g.scale(1, -1);
        g.drawImage(pe.img, 0, 0, 60, ph, 0, -pt, pf, pt * ph / (1.52 * HPM.plate)); g.drawImage(pe.img, 60, 0, pw - 120, ph, pf - 0.01, -pt, pu - 2 * pf + 0.02, pt * ph / (1.52 * HPM.plate)); g.drawImage(pe.img, pw - 60, 0, 60, ph, pu - pf, -pt, pf, pt * ph / (1.52 * HPM.plate)); g.restore();
      } else { B(x - w * k / 2 - 0.08, y - 0.08, w * k + 0.16, 1.25 * k + 0.16, '#1b2140'); Bf(x - w * k / 2, y, w * k, 1.25 * k, '#fff8e2'); Bf(x - w * k / 2, y, w * k, 0.14 * k, '#c8302a'); }
      txt(b.board, x, y + 0.7 * k, 0.95 * k, '#1b2140');
    }
    function drawGate(z, t) {
      var y = z.gy, hw = z.w / 2, u = clamp(1 - z.t / z.T, 0, 1), hot = z.t < 0.5, inside = abs(P.x - z.x) < hw + 0.45;
      if (hitArt('gpost') && hitArt('line_r')) {
        if (inside) hit('bar_w', z.x, y + 0.1, z.w / 2.95, 1.7, 0, hot ? 0.85 : 0.55);
        hit('gpost', z.x - hw, y, 1, 1); hit('gpost', z.x + hw, y, -1, 1); hit(hot && sin(t * 40) > 0 ? 'line_w' : 'line_r', z.x - hw, y + 0.42, z.w * u / 3, 1.7); return;
      }
      g.globalAlpha = hot ? 0.5 : 0.28; Bf(z.x - hw, y - 0.08, z.w, 0.32, inside ? '#ffffff' : '#4a7ad8'); g.globalAlpha = 1;
      V(z.x - hw - 0.1, y, 0.2, 3.5, '#8a5a34', 0.12); V(z.x + hw - 0.1, y, 0.2, 3.5, '#8a5a34', 0.12);
      Bf(z.x - hw, y + 0.32, z.w * u, 0.1, hot && sin(t * 40) > 0 ? '#ffffff' : ORANGE);
    }
    function drawSafe(z, t) {                            // the hole in a wall of blows
      var y = z.gy, hw = z.w / 2, by = y + 1.5 + 0.2 * sin(t * 8);
      if (z.t > 1.7) return;
      if (hit('bar_g', z.x, y + 0.04, z.w / 2.95, 1.15 * SK)) { hit('arr_g', z.x, by, 1.1 * SK, 1.1 * SK); return; }
      g.globalAlpha = 0.4; Bf(z.x - hw, y - 0.06, z.w, 0.26, '#4af08a'); g.globalAlpha = 0.9; Bf(z.x - hw, y, z.w, 0.08, '#c8ffd8');
      Pg([z.x - 0.45 * SK, by + 0.6 * SK, z.x, by, z.x + 0.45 * SK, by + 0.6 * SK, z.x, by + 0.3 * SK], '#4af08a'); g.globalAlpha = 1;
    }
    // the signature blow of a boss on its way to the bike
    function drawSig(b, t) {
      var s = b.sig, f = s.fx.fx, u = clamp(1 - s.t / s.T, 0, 1), left = max(0, s.t), x = P.x, y = P.gy, i, k, q;
      var col = s.fx.col || '#ffb347', now = s.now;
      g.globalAlpha = 0.25 + 0.4 * u; g.strokeStyle = now ? '#ffffff' : '#ff5a2a'; g.lineWidth = (now ? 0.16 : 0.1) * SK;
      g.globalAlpha = 1; k = (1.3 + left * 3.4) / 1.7;
      if (hit(now ? 'ring_w' : 'ring_r', x, y + 0.08, k, k, 0, now ? 1 : 0.72 + 0.28 * u)) { /* painted */ }
      else if ((g.globalAlpha = 0.25 + 0.4 * u) && g.ellipse) { g.beginPath(); g.ellipse(x, y + 0.08, 1.3 + left * 3.4, 0.3 + left * 0.8, 0, 0, TAU); g.stroke(); }
      g.globalAlpha = 1;
      if (f === 'drop') {
        if (!hit('shade', x, y + 0.05, 1.75 + 1.1 * u, 1.9, 0, 0.5 + 0.5 * u)) { g.globalAlpha = 0.2 + 0.4 * u; g.save(); g.translate(x, y + 0.05); g.scale(1.6 + u, 0.32); Ci(0, 0, 1, '#120a08'); g.restore(); g.globalAlpha = 1; }
        k = left > 0.42 ? 1 : left / 0.42; q = y + 1.6 + 10.5 * k * k;
        if (s.fx.skin !== 'pin') { if (hitArt('chain')) { g.save(); g.translate(x, q + 1.3); g.rotate(-0.05); for (i = 1; i < 9; i++) hit('chain', 0, i * 1.6, 1, 1); g.restore(); } else Ln([x, q + 1.5, x + 0.6, q + 14], 0.12, '#6a645c'); }
        glow(x, q, 3, 3, C_RED, 0.35 + 0.4 * u); item(s.fx.skin, x, q, s.fx.skin === 'hand' ? 2.1 : 1.55, s.fx.skin === 'hand' ? 0 : sin(t * 5) * 0.16 * k, t);
      } else if (f === 'wave') {
        k = u * u; q = s.x0 + (b.x - (b.def.fly ? 0 : b.hw) - s.x0) * (1 - k); q = q + (x + 0.7 - q) * k;
        var wh = 1.2 + 1.9 * u, wt = floor(t * 12);
        if (hit(s.fx.art, q, y, (0.5 + 0.5 * wh / 3.1) * (1 + 0.03 * sin(wt * 2.1)), wh / 3.1 * (1 + 0.04 * sin(wt * 1.7)), 0, 0.35 + 2.2 * u)) { for (i = 0; i < 3; i++) hit(s.fx.art === 'wave_steam' ? 'puff_s' : 'puff_d', q + 1.9 + i * 0.8, y + 0.35 + 0.3 * abs(sin(wt * 0.8 + i * 1.7)), 0.6 - i * 0.12, 0.6 - i * 0.12, i + (wt >> 1) * 0.35, 0.75 - i * 0.18); return; }
        g.globalAlpha = 0.28; Pg([q, y, q + 2.6, y, q + 0.8, y + wh * 0.9], col); g.globalAlpha = 0.85;
        Pg([q + 1.2, y - 0.05, q + 0.75, y + wh * 0.65, q - 0.45, y + wh, q + 0.1, y + wh * 0.55, q - 0.25, y - 0.05], col); g.globalAlpha = 1;
        Ln([q - 0.4, y + wh * 0.98, q + 0.12, y + wh * 0.55, q - 0.2, y], 0.1, '#ffffff');
        for (i = 0; i < 5; i++) Ci(q + 0.9 + i * 0.45, y + 0.25 + abs(sin(t * 9 + i * 1.7)) * 0.7, 0.2, i % 2 ? '#e8d4a8' : col);
      } else if (f === 'beam') {
        var sx = b.x - (b.def.fly ? 0.4 : b.hw), sy = b.y + (b.y0 + b.y1) * 0.55;
        glow(sx, sy, 1 + 1.6 * u, 1 + 1.6 * u, C_FIRE, 0.4 + 0.6 * u);
        if (hitLine(s.fx.art, 8, sx, sy, x + 0.2, P.y + 0.35, now ? 1.7 + 0.25 * sin(t * 60) : 0.35 + 0.9 * u, now ? 1 : 0.35 + 0.4 * u)) return;
        g.globalAlpha = 0.15 + 0.3 * u; Pg([sx, sy + 0.2, sx, sy - 0.2, x - 1.2 * u, y, x + 1.2 * u, y + 1.8 * u], col); g.globalAlpha = now ? 0.95 : 0.4; Ln([sx, sy, x, P.y + 0.4], now ? 0.22 : 0.06, '#ffffff'); g.globalAlpha = 1;
      } else if (f === 'bolt') {
        if (hitArt('bolt_a')) for (i = -2; i < 3; i++) { k = i * (2.2 * (1 - u) + 0.15); hit((i + floor(t * 12)) % 2 ? 'bolt_b' : 'bolt_a', x + k, y, (i ? 0.7 : 1) * ((floor(t * 9) + i) % 2 ? -1 : 1), 1.5, k * 0.02, 0.25 + 0.7 * u * (sin(t * 45 + i) > 0 ? 1 : 0.4)); }
        else for (i = -2; i < 3; i++) { k = i * (2.2 * (1 - u) + 0.15); g.globalAlpha = 0.25 + 0.6 * u * (sin(t * 45 + i) > 0 ? 1 : 0.4); Ln([x + k * 1.6, y + 15, x + k + 0.4, y + 8.5, x + k - 0.3, y + 5, x + k, y], i ? 0.06 : 0.12, i ? col : '#ffffff'); }
        g.globalAlpha = 1; glow(x, y + 12, 5, 2, C_CYAN, 0.6 * u);
      } else if (f === 'bite') {                         // two rows of giant teeth close around the bike
        k = left > 0.5 ? 1 : left / 0.5; q = 0.5 + 2.6 * k;
        if (hitArt('jaw_dn') && hit('jaw_up', x + 0.1, P.y + q + 0.72, 1, 1, sin(t * 30) * 0.012 * k, 0.4 + 0.9 * u)) { hit('jaw_dn', x + 0.1, y, 1, 0.94, 0, 0.4 + 0.9 * u); return; }
        g.globalAlpha = 0.35 + 0.6 * u;
        Pg([x - 2.4, P.y + q + 1.5, x + 2.6, P.y + q + 1.8, x + 2.6, P.y + q + 0.6, x - 2.4, P.y + q + 0.6], '#b8323a'); Pg([x - 2.2, y - 0.5, x + 2.6, y - 0.5, x + 2.6, y + 0.12, x - 2.2, y + 0.12], '#b8323a');
        for (i = 0; i < 5; i++) { var tx = x - 2.2 + i * 0.95; k = i === 1 || i === 2 ? 1.5 : 0.8; Pg([tx, P.y + q + 0.7, tx + 0.9, P.y + q + 0.7, tx + 0.62, P.y + q + 0.7 - k, tx + 0.24, P.y + q + 0.7 - k], '#fff6dc'); Pg([tx, y + 0.05, tx + 0.8, y + 0.05, tx + 0.4, y + 0.75], '#efe0b8'); }
        g.globalAlpha = 1;
      } else if (f === 'pen') {                          // the great red pen crosses out the whole road
        k = u * u; q = b.x + (x - b.x) * k;
        var ie = hitArt('ink'), iw, il = b.x + 3 - q;
        if (ie) for (i = 0; i * 4 < il; i++) { iw = min(4, il - i * 4) / 4; g.save(); g.translate(q + i * 4, y + 0.14); g.scale(1 / 60, -1 / 60); g.drawImage(ie.img, 0, 0, (ie.img.naturalWidth || ie.img.width) * iw, ie.img.naturalHeight || ie.img.height, 0, -ie.py, ie.w * iw, ie.h); g.restore(); }
        else { Ln([q, y + 0.12, b.x + 3, y + 0.12], 0.26, '#d01f26'); Ln([q, y + 0.2, b.x + 3, y + 0.2], 0.07, '#ff8a8a'); }
        glow(q, y + 0.5, 2.2, 1.6, C_RED, 0.5 + 0.4 * u); item('redpen', q + 1.1, y + 1.95, 2.0, -2.15 + sin(t * 20) * 0.05, t);
      } else {
        g.globalAlpha = 0.7 + 0.3 * sin(t * 25);
        for (i = 0; i < 4; i++) { k = x + (b.x - x) * (i + 1 - (t * 2) % 1) / 5; q = P.y + 0.6 + (b.def.fly ? (b.y - P.y) * (k - x) / ((b.x - x) || 1) : 0); !hit(now ? 'arr_w' : 'arr_r', k, q, 1.05, 1.05, (b.def.fly ? atan2(P.y - b.y, x - b.x) : (b.x > x ? PI : 0)) + PI / 2) ? Pg([k + 0.4 * b.ldir, q, k - 0.35 * b.ldir, q + 0.42, k - 0.1 * b.ldir, q, k - 0.35 * b.ldir, q - 0.42], now ? '#ffffff' : RED) : 0; }
        g.globalAlpha = 1;
      }
    }
    // the Watchmaker calls fights out of the past: see-through, cyan, cached per boss
    var echoCache = {};
    function drawEcho(f, t) {
      var ea = clamp(min(f.t * 3, (f.dur - f.t) * 3), 0, 1) * (0.85 + 0.15 * sin(t * 17)), ei = 'echo_' + String(f.type).slice(5);
      if (HPM[ei] && hitArt(ei)) { hit(ei, f.x + 0.35 + 0.12 * sin(t * 9), f.gy, f.s, f.s, 0, 0.26 * ea); hit(ei, f.x, f.gy, f.s, f.s, 0, 0.8 * ea); return; }
      if (typeof document === 'undefined' || !document.createElement) return;
      var c = echoCache[f.type], S = 26, W0 = 520, H0 = 380;
      if (!c) {
        c = echoCache[f.type] = document.createElement('canvas'); c.width = W0; c.height = H0;
        var old = g, ctx2 = c.getContext && c.getContext('2d');
        if (!ctx2) return;
        var d = makeEnemy(f.type, BOSSES[f.type], P.x, 0); d.boss = true; d.st = 'idle'; d.tm = 9; d.x = 0; d.y = 0; d.angle = 0; d.jump = { t: 0, dur: 1 }; d.vx = 0; d.echo = true; d.phase = 1; d.form = null;
        try { g = ctx2; g.save(); g.translate(W0 / 2, H0 - 30 - (d.def.fly ? 90 : 0)); g.scale(S, -S); g.lineCap = 'round'; g.lineJoin = 'round'; drawEnemy(d, 1); g.restore(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(60,225,255,0.62)'; g.fillRect(0, 0, W0, H0); } catch (eE) { /* no ghost, the marks are enough */ } finally { g = old; }
      }
      var a = clamp(min(f.t * 3, (f.dur - f.t) * 3), 0, 1), k = f.s / S;
      for (var i = 0; i < 2; i++) {
        g.save(); g.globalAlpha = a * (i ? 0.62 : 0.24) * (0.85 + 0.15 * sin(t * 17)); g.translate(f.x + (i ? 0 : 0.35), f.gy); g.scale(k, -k); g.drawImage(c, -W0 / 2, -(H0 - 30)); g.restore();
      }
      g.globalAlpha = 1;
    }
    // (mx, my) = the mouth, topY = top of the head. The box stays below the HUD (28 % of the picture) and inside both edges and never
    // lies over the bike; it is drawn before the warning signs, so a sign is always on top of it.
    function bubble(mx, my, topY, main, help, loud, t) {
      var w = main.length * (loud ? 0.36 : 0.27) + 1.3, h = loud ? 1.9 : 1.55, bs = min(SK, 1.45), j = loud ? sin(t * 40) * 0.05 : 0;
      var ok = vw && isFinite(vw.x0) && isFinite(vw.x1) && vw.x1 > vw.x0 && isFinite(vw.y0) && isFinite(vw.y1) && vw.y1 > vw.y0;
      var L = ok ? vw.x0 + 0.3 : -1e9, R = ok ? vw.x1 - 0.3 : 1e9, top = ok ? min(vw.y1 - (vw.y1 - vw.y0) * 0.28, FZ.t) : 1e9;
      var cx, by, above = topY + 0.7 + h * bs <= top;
      if (above) { cx = mx + 1; by = topY + 0.7; bs = min(bs, (R - L) / w); }
      else {
        var rx = min(mx - 1.0, R), lx = P.x < rx ? max(L, P.x + 1.5) : L, over = rx - lx < w * 0.6;
        if (over) lx = L;                                // the bike is too close: over its head
        bs = clamp((rx - lx) / w, 0.5, bs);
        by = min(my - h * bs * 0.4, top - h * bs);
        if (over) { by = max(by, P.y + 2.3); bs = clamp((top - by) / h, 0.5, bs); }
        cx = rx - w * bs / 2;
      }
      cx = clamp(cx, L + w * bs / 2, max(L + w * bs / 2, R - w * bs / 2));
      var tx = mx - cx, ty = (above ? topY + 0.1 : my) - by, ex = above ? clamp(tx + 0.5, -w * bs * 0.4, w * bs * 0.4) : w * bs / 2 - 0.05, ey = above ? 0.05 : clamp(ty, 0.35 * bs, (h - 0.35) * bs), hw = 0.28 * bs;
      g.save(); g.translate(cx + j, by);
      var tail = function (k, c) { if (above) Pg([ex - hw * k, ey, ex + hw * k, ey, tx * k + ex * (1 - k), ty * k], c); else if (tx > ex) Pg([ex, ey - hw * k, ex, ey + hw * k, ex + (tx - ex) * k, ey + (ty - ey) * k], c); };
      if (hitArt(loud ? 'tail_l' : 'tail_c') && hit(loud ? 'bub_l' : 'bub_c', 0, 0, bs * w / (loud ? 7.06 : 5.62), bs)) hit(loud ? 'tail_l' : 'tail_c', ex, ey, sqrt((tx - ex) * (tx - ex) + (ty - ey) * (ty - ey)) / 1.12, bs * 0.95, atan2(ty - ey, tx - ex));
      else { tail(1, '#1a1210'); g.save(); g.scale(bs, bs); B(-w / 2, 0, w, h, '#1a1210'); Bf(-w / 2 + 0.1, 0.1, w - 0.2, h - 0.2, loud ? '#ffe14a' : '#fff8e6'); g.restore();
      tail(0.72, loud ? '#ffe14a' : '#fff8e6'); }
      g.scale(bs / 40, -bs / 40); g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = loud ? '#a80e0e' : '#2a1a14';
      var sc = loud ? 0.72 : 0.54; g.save(); g.translate(0, -h * 0.62 * 40); g.scale(sc, sc); g.fillText(main, 0, 0); g.restore();
      g.fillStyle = '#5a4030'; g.translate(0, -h * 0.25 * 40); sc = g.measureText ? num(g.measureText(help).width, 0) : 0; sc = sc > 0 ? min(0.36, (w - 0.7) * 40 / sc) : 0.32; g.scale(sc, sc); g.fillText(help, 0, 0); g.restore();
    }
    // ---- the six clockwork toys
    function windKey(x, y, r, rot) {                     // a butterfly key, seen turning
      var c = cos(rot);
      B(x - 0.05, y - 0.05, 0.1, r * 0.8, STEEL2); g.save(); g.translate(x, y + r); g.scale(0.25 + 0.75 * abs(c), 1); Ci(-r * 0.55, 0.05, r * 0.5, BRASS); Ci(r * 0.55, 0.05, r * 0.5, BRASS); Ci(-r * 0.55, 0.05, r * 0.24, DARK); Ci(r * 0.55, 0.05, r * 0.24, DARK); B(-r * 0.2, -r * 0.2, r * 0.4, r * 0.5, BRASS2); g.restore();
    }
    function drawAutoma(e, t) {
      if (RB.bossArt && RB.bossArt.automa && RB.bossArt.automa(g, e, t)) return;
      var flat = e.st === 'flat', ch = e.st === 'lunge', ga = flat ? 0 : sin(e.x * 2.1) * 0.09, rot = -e.x * 2.6 * e.dir, sp = num(e.spring, 1);
      // tin horse on a wheeled board
      V(-1.05, 0.26, 2.1, 0.16, '#7a2f24', 0.12); Bf(-1.05, 0.32, 2.1, 0.05, BRASS); wheel(-0.7, 0.24, 0.24, rot, 0, BRASS2, 5); wheel(0.75, 0.24, 0.24, rot, 0, BRASS2, 5);
      g.save(); g.translate(0, ga);
      Tk(-0.55, 0.45, -0.5, 0.95, 0.16, '#8f98a0'); Tk(0.45, 0.45, 0.42, 0.95, 0.16, '#8f98a0'); Tk(-0.3, 0.45, -0.34, 0.95, 0.14, '#6a7278'); Tk(0.68, 0.5, 0.56, 0.95, 0.14, '#6a7278');
      V(-0.75, 0.85, 1.4, 0.52, '#b4bdc4', 0.16); Bf(-0.75, 0.85, 1.4, 0.16, '#b02a22'); for (var i = 0; i < 5; i++) Pg([-0.75 + i * 0.28, 0.85, -0.47 + i * 0.28, 0.85, -0.61 + i * 0.28, 0.68], i % 2 ? '#e8c24a' : '#b02a22');
      rv(-0.68, 1.22, 1.2, 7); Pg([0.42, 1.2, 0.72, 1.3, 1.02, 1.88, 0.72, 1.98], '#b4bdc4'); Pg([0.7, 1.96, 1.0, 1.92, 1.36, 1.62, 1.26, 1.46, 0.9, 1.62], '#cfd6da'); Ci(0.95, 1.8, 0.05, flat ? DARK : CYAN); Pg([0.7, 1.95, 0.76, 2.18, 0.86, 1.94], '#8f98a0'); Ln([0.6, 1.9, 0.38, 1.4], 0.12, '#b02a22');
      Ln([-0.75, 1.3, -1.0, 1.1, -0.98, 0.8], 0.1, '#b02a22');
      // the knight
      g.save(); g.translate(-0.05, 1.36); if (flat) g.rotate(0.45);
      V(-0.24, 0, 0.46, 0.5, '#9aa4ac', 0.12); Bf(-0.1, 0.02, 0.18, 0.46, '#b02a22'); Bf(-0.04, 0.14, 0.06, 0.24, '#fff'); Bf(-0.1, 0.23, 0.18, 0.06, '#fff');
      V(-0.19, 0.52, 0.38, 0.36, '#c4ccd2', 0.1); Bf(-0.02, 0.66, 0.22, 0.06, flat ? '#2a2422' : '#39e6ff'); Pg([-0.12, 0.88, 0.04, 0.9, -0.3, 1.2, -0.42, 1.02], '#d8322a');
      windKey(-0.36, 0.1, 0.24, flat ? 0.4 : t * (ch ? 16 : 7));
      g.restore();
      // lance and shield
      g.save(); g.translate(0.16, 1.55); g.rotate(flat ? -0.7 : (ch ? 0 : 0.42)); Tk(-0.6, 0, 1.6, 0, 0.09, '#e8dcc0'); for (i = 0; i < 4; i++) Bf(-0.3 + i * 0.45, -0.045, 0.18, 0.09, '#b02a22'); Pg([0.12, -0.17, 0.3, 0, 0.12, 0.17], BRASS); Pg([1.6, -0.1, 2.0, 0, 1.6, 0.1], STEEL); g.restore();
      Pg([-0.02, 1.88, 0.36, 1.88, 0.34, 1.55, 0.17, 1.38, 0, 1.55], '#b02a22'); Pg([0.12, 1.85, 0.22, 1.85, 0.21, 1.46, 0.13, 1.46], '#f4ead2');
      g.restore();
      // spring gauge: three lamps
      for (i = 0; i < 3; i++) Ci(-0.35 + i * 0.35, 0.53, 0.07, sp > i * 0.34 + 0.05 ? '#ffd34d' : '#3a2f28');
      if (flat) for (i = 0; i < 3; i++) Ci(0.2 + cos(t * 5 + i * 2.1) * 0.5, 2.55 + sin(t * 5 + i * 2.1) * 0.14, 0.09, '#ffe14a');
    }
    function drawBombarda(e, t) {
      var aim = e.st === 'aim', k = e.recoil > 0 ? e.recoil : 0, tick = aim ? t * 14 : t * 2, i;
      V(-1.25, 0, 2.5, 0.22, '#5a4028', 0.18); rv(-1.15, 0.08, 2.3, 8);
      Pg([-1.15, 0.22, 1.0, 0.22, 0.65, 0.95, -0.6, 0.95], '#8a5e34'); Pg([-1.0, 0.28, -0.2, 0.28, -0.35, 0.85, -0.6, 0.85], '#a8764a'); Ln([-1.15, 0.24, -0.6, 0.94, 0.65, 0.94, 1.0, 0.24], 0.07, '#4a3018');
      item('gear', -0.95, 0.52, 0.42, tick * 0.4, t); item('gear', -0.42, 0.36, 0.26, -tick * 0.65, t);
      g.save(); g.translate(0, 1.08); g.rotate(0.62); g.translate(-k * 0.9, 0);
      Pg([-0.75, -0.42, 0.95, -0.3, 0.95, 0.3, -0.75, 0.42], '#a86a2c'); Pg([-0.75, 0.12, 0.95, 0.08, 0.95, 0.3, -0.75, 0.42], '#d89a4a'); Ci(-0.75, 0, 0.42, '#8a5420'); Ci(-1.16, 0, 0.13, BRASS);
      B(0.85, -0.42, 0.28, 0.84, '#c08038'); Bf(-0.1, -0.38, 0.12, 0.76, BRASS2); Bf(0.4, -0.34, 0.1, 0.68, BRASS2); Ci(1.13, 0, 0.26, '#160e0a');
      if (aim) glow(1.25, 0, 0.8, 0.6, C_FIRE, 0.4 + 0.5 * abs(sin(t * 20)));
      Ln([-0.5, 0.4, -0.62, 0.66, -0.5, 0.78], 0.05, '#e8d4a8'); if (aim) { Ci(-0.5, 0.78, 0.09, '#ffd34d'); glow(-0.5, 0.78, 0.4, 0.4, C_GOLD, 0.9); }
      g.restore();
      item('clock', 0.55, 0.62, 0.36, 0, aim ? t * 2.5 : t * 0.3);
      if (k > 0) glow(1.2, 2.1, 1.4, 1.2, C_FIRE, k * 2);
    }
    function drawDrone(e, t) {
      var scan = e.st === 'scan', hot = scan || e.st === 'fire', i;
      Tk(-0.7, 0.18, 0.7, 0.18, 0.08, '#4a5a66');
      for (i = -1; i < 2; i += 2) { B(i * 0.72 - 0.07, 0.14, 0.14, 0.2, '#2f3a44'); g.globalAlpha = 0.45; g.save(); g.translate(i * 0.72, 0.4); g.scale(0.52, 0.06); Ci(0, 0, 1, '#bfefff'); g.restore(); g.globalAlpha = 1; Ln([i * 0.72 - 0.5 * cos(t * 43 + i), 0.4, i * 0.72 + 0.5 * cos(t * 43 + i), 0.4], 0.05, '#e8f8ff'); }
      Pg([-0.55, 0.06, -0.38, 0.32, 0.38, 0.32, 0.55, 0.06, 0.36, -0.24, -0.36, -0.24], '#e8edf0'); Pg([-0.38, 0.32, 0.38, 0.32, 0.48, 0.16, -0.48, 0.16], '#ffffff'); Pg([-0.44, -0.1, 0.44, -0.1, 0.36, -0.24, -0.36, -0.24], '#a8b4bc');
      Bf(-0.46, 0.05, 0.92, 0.05, hot ? RED : CYAN); Ci(0.1, -0.18, 0.21, '#1a2228'); Ci(0.12, -0.2, 0.14, hot ? '#ff3a2a' : '#1fb8d8'); Ci(0.07, -0.14, 0.05, '#ffffff'); glow(0.12, -0.2, 0.55, 0.5, hot ? C_RED : C_CYAN, 0.6);
      Ln([-0.3, -0.24, -0.4, -0.44], 0.05, '#4a5a66'); Ln([0.4, -0.2, 0.5, -0.44], 0.05, '#4a5a66'); Ln([-0.34, 0.32, -0.42, 0.62], 0.03, '#4a5a66'); Ci(-0.42, 0.64, 0.05, sin(t * 7) > 0 ? RED : '#5a1510');
    }
    function drawRobocameriere(e, t) {
      var sw = sin(t * 3 + e.slot) * 0.05, thr = e.throwT > 0 ? e.throwT / 0.4 : 0, i;
      wheel(0, 0.32, 0.32, -e.x * 2.8, 0, '#c8d2d8', 8); Tk(0, 0.32, 0, 0.78, 0.13, '#5a666e');
      g.save(); g.translate(0, 0.72); g.rotate(-sw - thr * 0.2);
      Pg([-0.36, 0, 0.36, 0, 0.44, 0.9, -0.44, 0.9], '#22262c'); Pg([-0.13, 0, 0.36, 0, 0.44, 0.9, -0.02, 0.9], '#f4f4f0'); Pg([-0.44, 0.9, 0.1, 0.9, -0.12, 0.2, -0.36, 0], '#2f343c');
      for (i = 0; i < 3; i++) Ci(0.18, 0.18 + i * 0.2, 0.035, '#22262c'); Pg([0, 0.84, 0.17, 0.75, 0, 0.66], '#d01f26'); Pg([0.34, 0.84, 0.17, 0.75, 0.34, 0.66], '#d01f26'); Ci(0.17, 0.75, 0.05, '#8a1014');
      V(-0.27, 0.94, 0.56, 0.4, '#d8dfe4', 0.12); Bf(-0.2, 1.04, 0.44, 0.2, '#10282e'); Ci(-0.06, 1.15, 0.055, CYAN); Ci(0.13, 1.15, 0.055, CYAN); g.strokeStyle = BRASS; g.lineWidth = 0.035; g.beginPath(); g.arc(0.13, 1.15, 0.1, 0, TAU); g.stroke();
      Ln([0.0, 0.99, 0.08, 1.02, 0.16, 0.99], 0.045, '#22262c'); Ln([0, 1.34, 0, 1.5], 0.035, '#5a666e'); Ci(0, 1.53, 0.055, sin(t * 6) > 0 ? '#ffd34d' : '#7a5a10');
      // the tray on a raised arm, plates of powdered stew steaming on it
      Tk(-0.38, 0.72, -0.66, 0.98, 0.09, '#b8c4cc'); Tk(-0.66, 0.98, -0.58, 1.38 + thr * 0.25, 0.09, '#b8c4cc');
      g.save(); g.translate(-0.5, 1.44 + thr * 0.25); g.rotate(sw * 2 + thr * 0.5); B(-0.62, 0, 1.24, 0.07, '#cfd6da'); for (i = 0; i < 3 - (thr > 0.3 ? 1 : 0); i++) { item('plate', -0.38 + i * 0.38, 0.16, 0.19, 0, t); g.globalAlpha = 0.35; Ci(-0.38 + i * 0.38 + sin(t * 3 + i) * 0.05, 0.42 + ((t * 0.5 + i * 0.3) % 1) * 0.3, 0.07, '#fff'); g.globalAlpha = 1; } g.restore();
      Tk(0.4, 0.7, 0.6, 0.45, 0.09, '#b8c4cc'); Pg([0.5, 0.48, 0.74, 0.48, 0.7, 0.05, 0.54, 0.05], '#ffffff'); Ln([0.56, 0.4, 0.6, 0.1], 0.02, '#c8c8c0');
      g.restore();
    }
    function cuckooBird(x, y, s, dir, open, t) {
      g.save(); g.translate(x, y); g.scale(s * dir, s);
      Pg([-0.62, 0.12, -0.2, -0.24, 0.24, -0.2, 0.4, 0.06, 0.2, 0.28, -0.24, 0.22], '#3f7fb0'); Pg([-0.3, 0.16, 0.05, 0.12, -0.18, 0.5 + 0.18 * sin(t * 30), -0.55, 0.42], '#2f5f88'); Pg([-0.16, -0.2, 0.24, -0.2, 0.36, 0, 0, 0.02], '#f2d9b0');
      Ci(0.36, 0.2, 0.22, '#4a90c4'); Ci(0.43, 0.25, 0.06, '#fff'); Ci(0.45, 0.25, 0.03, DARK); Pg([0.54, 0.24, 0.9, 0.22 + open * 0.1, 0.54, 0.14], '#f2a02a'); Pg([0.54, 0.15, 0.82, 0.08 - open * 0.12, 0.54, 0.06], '#d8801a'); g.restore();
    }
    function drawCucu(e, t) {
      var fl = sin(t * 15) * 0.35, div = e.st === 'dive', i;
      Pg([-0.6, 0.35, -1.5, 0.62 + fl, -1.35, 0.3 + fl * 0.6, -1.15, 0.22 + fl * 0.4, -0.6, 0.05], '#e8d9b8'); Pg([0.6, 0.35, 1.5, 0.62 + fl, 1.35, 0.3 + fl * 0.6, 1.15, 0.22 + fl * 0.4, 0.6, 0.05], '#e8d9b8');
      V(-0.62, -0.5, 1.24, 1.05, '#7a4a28', 0.14); Bf(-0.54, -0.44, 0.08, 0.95, '#5a3218'); Bf(0.46, -0.44, 0.08, 0.95, '#5a3218');
      Pg([-0.95, 0.5, 0.95, 0.5, 0, 1.18], '#4a2a16'); Pg([-0.8, 0.52, 0, 1.08, 0, 0.9, -0.55, 0.52], '#8a5a34'); for (i = 0; i < 5; i++) Ci(-0.72 + i * 0.36, 0.5, 0.09, '#3f7a3a');
      Ci(0, 1.15, 0.11, '#c8322a'); item('clock', 0, -0.06, 0.38, 0, div ? t * 2 : t * 0.2); Bf(-0.17, 0.52, 0.34, 0.32, '#160c08');
      if (!div) cuckooBird(0.02, 0.64, 0.24, 1, 0, 0); else { Pg([-0.17, 0.52, -0.17, 0.84, -0.42, 0.8, -0.42, 0.5], '#a8764a'); Pg([0.17, 0.52, 0.17, 0.84, 0.42, 0.8, 0.42, 0.5], '#a8764a'); }
      var ps = sin(t * 4) * 0.2; Ln([0, -0.5, ps, -0.92], 0.04, BRASS2); Ci(ps, -0.96, 0.11, BRASS); Ln([-0.32, -0.5, -0.32, -0.8 - 0.08 * sin(t)], 0.025, STEEL2); Pg([-0.39, -0.8, -0.25, -0.8, -0.28, -1.02, -0.36, -1.02], '#5a3a20');
    }
    function drawParadosso(e, t) {                        // the player's bike as a cyan echo with a colour fringe
      var fl = 0.55 + 0.2 * sin(t * 23) + (sin(t * 71) > 0.9 ? -0.3 : 0), i, dx, c, rot = -e.x * 3 * e.dir;
      for (i = 0; i < 3; i++) {
        dx = i === 0 ? -0.13 - 0.05 * sin(t * 13) : (i === 1 ? 0.12 : 0); c = i === 0 ? '#ff3a8a' : (i === 1 ? '#3affc8' : '#7af0ff');
        g.save(); g.translate(dx, 0); g.globalAlpha = i === 2 ? fl + 0.25 : 0.32;
        g.strokeStyle = c; g.lineWidth = 0.1; g.beginPath(); g.arc(-0.6, 0.33, 0.3, 0, TAU); g.stroke(); g.beginPath(); g.arc(0.65, 0.33, 0.3, 0, TAU); g.stroke();
        if (i === 2) { g.lineWidth = 0.04; for (var k = 0; k < 3; k++) { var a = rot + k * TAU / 6; Ln([-0.6 - cos(a) * 0.28, 0.33 - sin(a) * 0.28, -0.6 + cos(a) * 0.28, 0.33 + sin(a) * 0.28], 0.035, c); Ln([0.65 - cos(a) * 0.28, 0.33 - sin(a) * 0.28, 0.65 + cos(a) * 0.28, 0.33 + sin(a) * 0.28], 0.035, c); } }
        Ln([-0.6, 0.33, -0.15, 0.4, 0.4, 0.82, -0.35, 0.8, -0.15, 0.4], 0.09, c); Ln([0.65, 0.33, 0.42, 0.95, 0.3, 1.02], 0.08, c); Ln([-0.55, 0.85, -0.12, 0.86], 0.12, c);
        Tk(-0.25, 0.92, -0.02, 1.32, 0.2, c); Tk(0, 1.28, 0.32, 1.02, 0.1, c); Tk(-0.22, 0.9, 0.02, 0.62, 0.12, c); Tk(0.02, 0.62, -0.08, 0.38, 0.1, c); Ci(0.04, 1.54, 0.17, c);
        Pg([-0.1, 1.38, -0.55, 1.3 + 0.08 * sin(t * 14), -0.6, 1.18 + 0.08 * sin(t * 14 + 1), -0.12, 1.24], c); g.restore();
      }
      g.globalAlpha = 0.8; Bf(0.05, 1.52, 0.16, 0.06, '#ffffff'); g.globalAlpha = 0.5;
      for (i = 0; i < 4; i++) { k = (t * 1.7 + i * 0.27) % 1; Bf(-0.9 - k * 1.1, 0.25 + i * 0.38, 0.5 * (1 - k), 0.05, '#7af0ff'); }
      g.globalAlpha = 1; glow(0, 0.8, 1.6, 1.3, C_CYAN, 0.3);
    }
    // things of the new enemies that live in the world, not on their body
    function drawToyWorld(e, t) {
      if (e.type === 'drone') {
        if (e.st === 'scan') { var sa = sin(t * 5) * 1.6; if (!hitCone('cone_r', e.x, e.y - 0.2, P.x + sa, P.gy, 1.5, 0.75 + 0.2 * sin(t * 20))) { g.globalAlpha = 0.2 + 0.1 * sin(t * 20); Pg([e.x, e.y - 0.2, P.x + sa - 1.5, P.gy, P.x + sa + 1.5, P.gy], '#ff6a5a'); g.globalAlpha = 1; } }
        else if (e.st === 'fire' && e.lz) { var du = clamp(1 - e.lz.t / e.lz.T, 0, 1), px = e.lz.x + e.lz.w * 0.5 * sin(t * 6) * (1 - du); if (!hitLine('line_r', 3, e.x - 0.12, e.y - 0.2, px, e.lz.gy, 0.7 + du, 0.55 + 0.45 * du)) { g.globalAlpha = 0.35 + 0.4 * du; Ln([e.x - 0.12, e.y - 0.2, px, e.lz.gy], 0.04 + 0.06 * du, '#ff4a3a'); g.globalAlpha = 1; } }
        if (e.beam > 0) { var bk = e.beam / 0.25, bxx = e.bx + e.bw * (1 - 2 * bk); g.globalAlpha = 0.5; Pg([e.x - 0.12, e.y - 0.2, e.bx - e.bw, e.by, e.bx + e.bw, e.by], '#39e6ff'); g.globalAlpha = 1; if (!hitLine('beam_c', 8, e.x - 0.12, e.y - 0.2, bxx, e.by, 0.5)) { Ln([e.x - 0.12, e.y - 0.2, bxx, e.by], 0.22, '#39e6ff'); Ln([e.x - 0.12, e.y - 0.2, bxx, e.by], 0.09, '#ffffff'); } glow(bxx, e.by, 1.2, 0.8, C_CYAN, 0.9); }
      } else if (e.type === 'cucu' && e.st === 'dive' && e.lz && !e.lz.done) {      // the bird leaves its door and dives at the mark
        var u = clamp(1 - e.lz.t / 0.55, 0, 1), hx = e.x, hy = e.y + 0.75, ux = u * u, bx = hx + (e.lz.x - hx) * ux, by = hy + (e.lz.gy + 0.5 - hy) * ux + sin(u * PI) * 0.8;
        g.setLineDash && g.setLineDash([0.12, 0.12]); Ln([hx, hy, bx, by], 0.05, '#c8c0b0'); g.setLineDash && g.setLineDash([]);
        cuckooBird(bx, by, 0.62 + 0.3 * u, e.lz.x < hx ? -1 : 1, 0.5 + 0.5 * sin(t * 25), t);
      }
    }

    // ---- zones, fires, effects
    var SK = 1;                                          // sign scale, set in draw() from the pixels per metre
    function drawZone(z, t) {
      if (z.done || z.dead) return;
      if (z.kind === 'gate' || z.kind === 'gateok') { drawGate(z, t); return; }
      if (z.kind === 'safe') { drawSafe(z, t); return; }
      zoneExtra(z, t);
      if (z.t > 1.7 && !z.lock) return;
      var u = clamp(z.t / min(z.T, 1.7), 0, 1), hw = z.w / 2, y = z.gy, hot = z.t < 0.3;
      var blink = hot ? (sin(t * 55) > 0 ? 1 : 0.55) : 0.75;
      if (hitArt('arr_o') && hitArt('post_h') && hitArt('post_o') && hitArt('arr_r') && hit(hot ? 'bar_h' : 'bar_r', z.x, y + 0.03, z.w / 2.95, 1.15 * SK, 0, hot ? blink : 0.92)) {      // bar on the road, corner posts that close in = the countdown, arrows
        var px = hw + u * 1.8 + 0.12 * SK, pb = y + 1.0 + (z.h > 1.2 ? 0.5 : 0) + 0.2 * sin(t * 10 + z.x) + u * 1.1, pa = hot ? 1 : 0.92, zq;
        hit(hot ? 'post_h' : 'post_o', z.x - px, y, SK, SK, 0, pa); hit(hot ? 'post_h' : 'post_o', z.x + px, y, -SK, SK, 0, pa); hit('arr_o', z.x, pb + 0.46 * SK, SK, SK, 0, pa); hit('arr_r', z.x, pb, SK, SK, 0, pa);
        if (z.kind === 'lightning' && z.t < 0.6) hit('bolt_a', z.x, y, 0.45, 1.4, 0, 0.3 + 0.2 * (sin(t * 40) > 0 ? 1 : 0));
        if (z.kind === 'skybolt' && z.t < 0.7) { zq = boltSrc(z.owner, z); hitBolt(zq[0], zq[1], z.x, y, 0.25 + 0.3 * (sin(t * 40) > 0 ? 1 : 0), 1); }
        return;
      }
      g.globalAlpha = 0.22 * blink + (hot ? 0.18 : 0);
      Bf(z.x - hw, y - 0.1, z.w, 0.1 + 0.24 * SK, RED);
      g.globalAlpha = blink;
      Bf(z.x - hw, y - 0.02, z.w, 0.1 * SK, hot ? '#ffe9a8' : RED);
      // closing brackets = the countdown
      var bx = hw + u * 1.8;
      var bk = 0.12 * SK, bh = 0.62 * SK, bc = hot ? '#fff' : ORANGE;
      Bf(z.x - bx - bk, y, bk, bh, bc); Bf(z.x - bx - bk, y, 0.4 * SK, 0.1 * SK, bc);
      Bf(z.x + bx, y, bk, bh, bc); Bf(z.x + bx - 0.28 * SK, y, 0.4 * SK, 0.1 * SK, bc);
      // bobbing chevrons above
      var by = y + 1.0 + (z.h > 1.2 ? 0.5 : 0) + 0.2 * sin(t * 10 + z.x) + u * 1.1;
      Pg([z.x - 0.4 * SK, by + 0.5 * SK, z.x, by, z.x + 0.4 * SK, by + 0.5 * SK, z.x, by + 0.2 * SK], RED);
      Pg([z.x - 0.4 * SK, by + 0.95 * SK, z.x, by + 0.45 * SK, z.x + 0.4 * SK, by + 0.95 * SK, z.x, by + 0.65 * SK], ORANGE);
      g.globalAlpha = 1;
      if (z.kind === 'lightning' && z.t < 0.6) { g.globalAlpha = 0.4; Ln([z.x, y, z.x + 0.3, y + 14], 0.05, CYAN); g.globalAlpha = 1; }
      if (z.kind === 'skybolt' && z.t < 0.7) { var zs = boltSrc(z.owner, z); g.globalAlpha = 0.25 + 0.3 * (sin(t * 40) > 0 ? 1 : 0); Ln([zs[0], zs[1], z.x + 0.2, y + 3, z.x, y], 0.05, '#ffe9a8'); g.globalAlpha = 1; }
    }
    function drawFire(f, t) {
      var a = clamp(f.t / 0.5, 0, 1), n = 5, wd = f.w / n * 0.62, i;
      if (f.spore) {                                     // a hanging cloud of rust spores
        glow(f.x, f.gy + 1.0, f.w * 0.6, 1.3, C_SPORE, 0.5 * a);
        if (hitArt('puff_r')) { for (i = 0; i < 5; i++) hit('puff_r', f.x + (i / 4 - 0.5) * f.w * 0.8, f.gy + 0.6 + ((i * 5) % 3) * 0.4 + sin(t * 2 + i) * 0.12, i % 2 ? 0.62 : -0.78, 0.7, sin(t * 0.9 + i * 2) * 0.3, 0.8 * a); return; }
        g.globalAlpha = 0.45 * a;
        for (i = 0; i < 6; i++) Ci(f.x - f.w / 2 + (i + 0.5) * f.w / 6, f.gy + 0.6 + ((i * 5) % 3) * 0.35 + sin(t * 2 + i) * 0.15, 0.45 + (i % 2) * 0.2, i % 2 ? '#b5482a' : '#8a3a22');
        g.globalAlpha = 0.8 * a;
        for (i = 0; i < 8; i++) Ci(f.x - f.w / 2 + ((i * 0.37 + t * 0.15) % 1) * f.w, f.gy + 0.3 + ((i * 0.61 + t * 0.3) % 1) * 2.0, 0.06, '#ffb36a');
        g.globalAlpha = 1; return;
      }
      if (!hit('shade', f.x, f.gy, f.w / 1.9, 1.2, 0, 0.9 * a)) { g.globalAlpha = 0.35 * a; Bf(f.x - f.w / 2, f.gy - 0.05, f.w, 0.16, '#2a1510'); } g.globalAlpha = a;
      for (i = 0; i < n; i++) fireUp(f.x + (i / (n - 1) - 0.5) * (f.w - 2 * wd), f.gy, wd, 0.8 + 0.5 * ((i * 7) % 3) / 2, t, i + f.x);
      g.globalAlpha = 1;
    }
    function drawFx(f) {
      if (f.t < 0) return;
      if ((f.kind === 'fire' || f.kind === 'dust') && RB.paint && RB.paint.burst && RB.paint.dust) {
        g.save(); g.globalAlpha = clamp((1 - f.t / f.dur) * 1.7, 0, 1);
        if (f.kind === 'fire' && RB.render && RB.render.blast && RB.render.blast(g, f.x, f.y, f.t, { r: f.r * 1.25, life: f.dur, seed: abs(f.x * 7 | 0) })) { g.restore(); return; }
        if (f.kind === 'fire') RB.paint.burst(g, f.x, f.y, f.t, { r: f.r, life: f.dur, smoke: '#a07a64', seed: abs(f.x * 7 | 0) });
        else if (hitArt('puff_d')) { var du = f.t / f.dur, dr = f.r * (0.4 + 0.45 * sqrt(du)), di; for (di = 0; di < 3; di++) hit('puff_d', f.x + (di === 2 ? 0 : di * 2 - 1) * dr * 0.85, f.y + dr * (di === 2 ? 0.4 : 0.1) + du * 0.3, dr * (di ? 0.62 : -0.55), dr * 0.55, (di - 1) * (0.2 + du * 0.3)); }
        else RB.paint.dust(g, f.x, f.y, f.t, { r: f.r * 0.5, life: f.dur, color: '#d8c090', seed: abs(f.x * 7 | 0) });
        g.restore(); return;
      }
      var u = f.t / f.dur, r = f.r * (0.35 + 0.65 * sqrt(u));
      if (f.kind === 'dust') {
        g.globalAlpha = 0.5 * (1 - u);
        Ci(f.x - r * 0.8, f.y + r * 0.15, r * 0.5, '#d8c090'); Ci(f.x + r * 0.8, f.y + r * 0.15, r * 0.5, '#d8c090'); Ci(f.x, f.y + r * 0.3, r * 0.6, '#e8d4a8');
        g.globalAlpha = 1; return;
      }
      if ((f.kind === 'steam' || f.kind === 'spore') && hitArt('puff_t') && hitArt('puff_r')) {      // brush puffs that swell, turn a little and thin out
        var pf = f.kind === 'steam', pk = r * 0.72, pA = clamp((1 - u) * 1.7, 0, 1) * 0.92, pr = (f.x * 3) % 6;
        hit(pf ? 'puff_t' : 'puff_r', f.x - r * 0.6, f.y, pk * 0.85, pk * 0.85, pr + u * 0.5, pA); hit(pf ? 'puff_s' : 'puff_r', f.x + r * 0.5, f.y + r * 0.2 + u * 0.3, -pk * 0.8, pk * 0.8, pr * 0.5 - u * 0.4, pA); hit(pf ? 'puff_s' : 'puff_r', f.x, f.y + r * 0.5 + u * 0.5, pk, pk, u * 0.35, pA); return;
      }
      if (f.kind === 'steam' || f.kind === 'spore') {
        g.globalAlpha = 0.6 * (1 - u);
        var sc = f.kind === 'steam' ? '#eef6f2' : '#b5482a';
        Ci(f.x - r * 0.6, f.y, r * 0.6, sc); Ci(f.x + r * 0.5, f.y + r * 0.2, r * 0.55, sc); Ci(f.x, f.y + r * 0.5, r * 0.7, sc);
        g.globalAlpha = 1; return;
      }
      if (f.kind === 'ring') {                         // torn brush arcs, on twos
        var tw = floor(f.t * 12), k, ka, kb, kw; g.globalAlpha = 0.85 * (1 - u); g.fillStyle = '#ffd9a0';
        for (k = 0; k < 9; k++) {
          ka = k * 0.698 + ((k * 7 + tw * 3) % 5) * 0.05; kb = ka + 0.3 + ((k * 5 + tw) % 4) * 0.09; kw = 0.05 + ((k * 3 + tw) % 3) * 0.05;
          g.beginPath(); g.ellipse(f.x, f.y, r * 1.4, r * 0.5, 0, ka, kb); g.ellipse(f.x, f.y, max(0.01, r * 1.4 - kw * 2.4), max(0.01, r * 0.5 - kw), 0, kb - 0.08, ka + 0.05, true); g.closePath(); g.fill();
        }
        g.globalAlpha = 1; return;
      }
      if (f.kind === 'stew' && hit('stew', f.x, f.y - 0.28, r / 1.05, r / 1.05 * (0.45 + 0.95 * sin(PI * min(1, 0.15 + u * 0.85))), 0, clamp((1 - u) * 2.4, 0, 1))) return;
      if (f.kind === 'stew') {
        g.globalAlpha = 0.85 * (1 - u);
        Ci(f.x - r * 0.7, f.y - 0.05, r * 0.45, '#b5602a'); Ci(f.x + r * 0.6, f.y, r * 0.5, '#c8742a'); Ci(f.x, f.y + r * 0.2, r * 0.55, '#e09a4a'); Ci(f.x + r * 0.2, f.y + r * 0.55, r * 0.18, '#7aa03a');
        g.globalAlpha = 1; return;
      }
      if (f.kind === 'spark' && hit('spark', f.x, f.y, r * 1.15, r * 1.15, f.x * 5 % 6, clamp((1 - u) * 1.8, 0, 1))) return;
      if (f.kind === 'spark') {
        g.globalAlpha = 1 - u;
        Ci(f.x, f.y, r * 0.5, '#fff6d8');
        Ln([f.x - r, f.y, f.x + r, f.y], 0.06, '#ffd34d'); Ln([f.x, f.y - r, f.x, f.y + r], 0.06, '#ffd34d');
        g.globalAlpha = 1; return;
      }
      g.globalAlpha = (1 - u) * 0.9;
      Ci(f.x, f.y, r, u < 0.5 ? FLAME3 : '#3a2a24');
      if (u < 0.7) Ci(f.x, f.y + r * 0.08, r * 0.7, FLAME2);
      if (u < 0.4) Ci(f.x, f.y + r * 0.12, r * 0.42, FLAME1);
      g.globalAlpha = (1 - u) * 0.5; g.strokeStyle = '#ffe9a8'; g.lineWidth = 0.12 * (1 - u) + 0.02;
      g.beginPath(); g.arc(f.x, f.y, f.r * (0.5 + u * 0.9), 0, TAU); g.stroke();
      g.globalAlpha = 1;
    }
    // (render) wheel / foot contact points per type, local x before the facing flip: while a body rolls on the
    // ground it is drawn on the chord between the ground under its rear and front contact, so long rigs neither
    // hover over a crest nor dig into a dip (draw only; the simulation keeps its own e.y / e.angle)
    var DRAW_WB = { predone: [-0.72, 0.78], buggy: [-0.95, 1.0], arpione: [-1.1, 1.15], kamikaze: [-0.4, 0.4], cavaliere: [-0.8, 0.85],
      vespa: [-0.55, 0.62], motocarro: [-0.72, 0.88], catapulta: [-0.9, 0.95], scudiero: [-0.85, 0.85], zattera: [-1.1, 1.1], tungtung: [-0.3, 0.3],
      boss_pescatore: [-2.3, 2.0], boss_rottame: [-3.4, 2.9], boss_cavaliere: [-1.25, 1.35], boss_gigante: [-0.9, 0.9], boss_corsaro: [-6.3, 6.3],
      talpa: [-0.8, 0.8], minatore: [-0.62, 0.66], boss_treno: [-4.9, 4.95], boss_elefante: [-1.7, 1.7],
      paracadutista: [-0.5, 0.55], torretta: [-0.9, 0.9], boss_gabbiere: [-2.3, 2.3], boss_ammiraglio: [-2.6, 2.6],
      automa: [-0.7, 0.75], bombarda: [-1.0, 1.0], robocameriere: [-0.3, 0.3], paradosso: [-0.6, 0.65],
      boss_basilisco: [-3.2, 3.2], boss_nonna3000: [-1.6, 1.6], boss_orologiaio: [-2, 2], boss_aaron: [-1.35, 1.35], boss_francesco: [-1.9, 1.9] };
    var bv = { gdrop: null, planeAt: null };              // what js/boss-art.js gets to see (one object, filled per boss)
    function drawPose(e) {
      var wb = DRAW_WB[e.type], fl, xa, xb, ya, yb, ang, cy, tmp;
      dpY = e.y; dpA = e.angle; dpE = e; dpOn = false;
      if (!wb || e.def.fly || e.def.tower || e.jump || e.dead) return;
      fl = (e.dir < 0 && (!e.boss || e.type === 'boss_cavaliere')) ? -1 : 1;
      xa = e.x + fl * wb[0]; xb = e.x + fl * wb[1]; if (xa > xb) { tmp = xa; xa = xb; xb = tmp; }
      ya = ground(xa, e.y + 1.5); yb = ground(xb, e.y + 1.5);
      if (ya === null || yb === null) return;
      ang = atan2(yb - ya, xb - xa); cy = ya + (yb - ya) * (e.x - xa) / ((xb - xa) || 1);
      if (abs(cy - e.y) > 1.4 || abs(ang) > 0.75 || (e.fall > 0 && e.y - cy > 0.12)) return;   // really airborne: as simulated
      dpY = cy; dpA = e.type === 'boss_gigante' || e.type === 'boss_nonna3000' || e.type === 'boss_orologiaio' || e.form === 'maus' || e.form === 'paper' ? ang * 0.25 : ang; dpOn = true;   // the giant walks upright
    }
    var dpY = 0, dpA = 0, dpE = null, dpOn = false;
    // (render) a wheel of a long rig on its own suspension: drops into a dip / tucks up on a crest under the
    // rigid chassis chord, with a dark strut to the frame
    function gdrop(x, up, down) {               // how far the ground lies below the drawn chassis line at local x
      var e = dpE, ux, wx, wy, gy, ca;
      if (!dpOn || !e) return 0;
      ux = (e.dir < 0 && (!e.boss || e.type === 'boss_cavaliere')) ? -x : x; ca = cos(dpA);
      wx = e.x + ux * ca; wy = dpY + ux * sin(dpA); gy = ground(wx, wy + 1.5);
      return gy === null ? 0 : clamp((wy - gy) * ca, -up, down);
    }
    function gwheel(x, y, r, rot, spikes, hub, spokes) {
      var d = gdrop(x, 0.25, 0.85);
      if (d > 0.04) { Bf(x - r * 0.16, y - d, r * 0.32, d + r * 0.2, '#2a2420'); Bf(x - r * 0.07, y - d, r * 0.14, d + r * 0.2, STEEL2); }
      wheel(x, y - d, r, rot, spikes, hub, spokes);
    }
    var artErr = {};
    var fv = {};                                          // what the painted small enemies get to see (one object, filled per enemy)
    function drawEnemy(e, t) {
      g.save();
      drawPose(e);
      g.translate(e.x, dpY);
      if (e.ghost) g.globalAlpha = 0.55;
      if (!e.def.tower) g.rotate(dpA);
      if (e.dir < 0 && (!e.boss || e.type === 'boss_cavaliere')) g.scale(-1, 1);
      if (e.stun > 0 && !e.boss) g.rotate(sin(t * 22) * 0.05);
      var art = false;
      if (e.boss && RB.bossArt && RB.bossArt.draw) {      // js/boss-art.js draws the bosses; the older drawings stay as a fallback
        bv.t = t; bv.ppm = vw && vw.ppm; bv.dpr = vw && vw.dpr; bv.px = P.x; bv.py = P.y; bv.wu = windupOf(e); bv.na = nextAtk(e); bv.planes = planesOf(e); bv.gdrop = gdrop;
        bv.cue = e.sig ? clamp(1 - e.sig.t / e.sig.T, 0, 1) : 0; bv.counter = e.counterT > 0 ? clamp(e.counterT / COUNTER_T, 0, 1) : 0; bv.echo = !!e.echo;
        bv.planeAt = planeAt;
        g.save();
        try { art = !!RB.bossArt.draw(g, e, bv); } catch (eA) { if (!artErr[e.type]) { artErr[e.type] = 1; if (typeof console !== 'undefined') console.error('[boss-art]', e.type, eA); } }
        g.restore();
      }
      if (!art && !e.boss && RB.bossArt && RB.bossArt.foe) { fv.px = P.x; fv.py = P.y; fv.tether = !!(tether && tether.owner === e); fv.drop = gdrop; art = !!RB.bossArt.foe(g, e, t, fv); }
      if (!art) switch (e.type) {
        case 'automa': drawAutoma(e, t); break;
        case 'bombarda': drawBombarda(e, t); break;
        case 'drone': drawDrone(e, t); break;
        case 'robocameriere': drawRobocameriere(e, t); break;
        case 'cucu': drawCucu(e, t); break;
        case 'paradosso': drawParadosso(e, t); break;
        case 'predone': drawPredone(e, t); break;
        case 'buggy': drawBuggy(e, t); break;
        case 'arpione': drawArpione(e, t); break;
        case 'kamikaze': drawKamikaze(e, t); break;
        case 'cecchino': drawCecchino(e, t); break;
        case 'gabbiano': drawGabbiano(e, t); break;
        case 'cavaliere': drawCavaliere(e, t); break;
        case 'vespa': drawVespa(e, t); break;
        case 'motocarro': drawMotocarro(e, t); break;
        case 'catapulta': drawCatapulta(e, t); break;
        case 'scudiero': drawScudiero(e, t); break;
        case 'zattera': drawZattera(e, t); break;
        case 'tungtung': if (e.epic) g.scale(EPIC_SCALE, EPIC_SCALE); drawTung(e, t); break;
        case 'boss_pescatore': drawPescatore(e, t); break;
        case 'boss_rottame': drawRottame(e, t); break;
        case 'boss_cavaliere': drawCavaliereBoss(e, t); break;
        case 'boss_tempesta': drawTempesta(e, t); break;
        case 'boss_gigante': drawGigante(e, t); break;
        case 'boss_corsaro': drawCorsaro(e, t); break;
        case 'talpa': drawTalpa(e, t); break;
        case 'pipistrello': drawPipistrello(e, t); break;
        case 'ragno': drawRagno(e, t); break;
        case 'minatore': drawMinatore(e, t); break;
        case 'spora': drawSpora(e, t); break;
        case 'boss_treno': drawTreno(e, t); break;
        case 'boss_elefante': drawElefante(e, t); break;
        case 'boss_regina': drawRegina(e, t); break;
        case 'zeppelin': drawZeppelin(e, t); break;
        case 'aquilone': drawAquilone(e, t); break;
        case 'nembo': drawNembo(e, t); break;
        case 'arpionista': drawArpionista(e, t); break;
        case 'torretta': drawTorretta(e, t); break;
        case 'paracadutista': drawParacadutista(e, t); break;
        case 'boss_gabbiere': drawGabbiere(e, t); break;
        case 'boss_gladiatori': drawGladiatori(e, t); break;
        case 'boss_ammiraglio': drawAmmiraglio(e, t); break;
        default: B(-e.hw, 0, e.hw * 2, e.y1, RUST); break;
      }
      if (e.flash > 0 && !art && !e.echo) { g.globalAlpha = 0.4; Bf(-e.hw, e.y0, e.hw * 2, e.y1 - e.y0, '#ffffff'); }
      if (e.burn > 0) { g.globalAlpha = 1; fireUp(-e.hw * 0.4, e.y1 * 0.7, 0.2, 0.6, t, 1); fireUp(e.hw * 0.4, e.y1 * 0.5, 0.2, 0.5, t, 2); }
      g.restore();
      g.globalAlpha = 1;
    }

    // v4 "Schivata!": cyan afterimages of the bike trail behind it while the dodge's i-frames run
    function drawDodgeGhost() {
      var s = st(), d = s && s.dodge;
      if (!d || !d.active || !s.wheels || !s.chassis) return;
      var k = clamp(d.t / (d.dur || 0.4), 0, 1), w0 = s.wheels[0], w1 = s.wheels[1], r = w0.r || 0.33;
      for (var j = 3; j >= 1; j--) {
        var ox = -s.vx * 0.045 * j, oy = -s.vy * 0.045 * j;
        g.globalAlpha = 0.42 * k * (1 - j * 0.24);
        g.strokeStyle = CYAN; g.lineWidth = 0.09;
        g.beginPath(); g.arc(w0.x + ox, w0.y + oy, r, 0, TAU); g.stroke();
        g.beginPath(); g.arc(w1.x + ox, w1.y + oy, r, 0, TAU); g.stroke();
        Ln([w0.x + ox, w0.y + oy, s.chassis.x + ox, s.chassis.y + 0.45 + oy, w1.x + ox, w1.y + oy], 0.12, CYAN);
        if (s.rider && s.rider.head) Ci(s.rider.head.x + ox, s.rider.head.y + oy, 0.2, CYAN);
      }
      g.globalAlpha = 1;
    }
    function draw(ctx, view) {
      if (!ctx) return;
      g = ctx; vw = view || null;
      SK = vw && vw.ppm > 0 ? clamp(44 * num(vw.dpr, 1) / vw.ppm, 1, 1.7) : 1;
      freeArea();
      var t = (vw && typeof vw.t === 'number') ? vw.t : T;
      var x0 = vw && isFinite(vw.x0) ? vw.x0 : -Infinity, x1 = vw && isFinite(vw.x1) ? vw.x1 : Infinity;
      var i, e, z;
      g.save();
      g.lineCap = 'round'; g.lineJoin = 'round';

      // gust streaks of the storm witch
      if (gust && vw && isFinite(x0) && isFinite(x1)) {
        var blowing = gust.t > gust.tel, n = blowing ? 14 : 7, vy0 = num(vw.y0, P.y - 6), vy1 = num(vw.y1, P.y + 8), sp = blowing ? 46 : 16, span = x1 - x0 + 12;
        g.globalAlpha = blowing ? 0.5 : 0.28;
        for (i = 0; i < n; i++) {
          var sx = x1 + 6 - ((t * sp * (0.7 + (i % 5) * 0.12) + i * 37.7) % span), sy = vy0 + ((i * 0.618) % 1) * (vy1 - vy0), ln = blowing ? 4 + (i % 3) : 2;
          if (!hitLine('line_w', 3, sx, sy, sx + ln, sy + 0.12, 1)) Ln([sx, sy, sx + ln, sy + 0.12], 0.07, i % 3 ? '#f3e2b8' : CYAN);
        }
        g.globalAlpha = 1;
      }

      drawDodgeGhost();
      if (bossState === 1 && bossDef && bossDef.x1 + 1.2 > x0 - 6 && bossDef.x1 + 1.2 < x1 + 6) drawBarricade(bossDef.x1 + 1.2, barGy, t);
      for (i = 0; i < fires.length; i++) if (fires[i].x > x0 - 4 && fires[i].x < x1 + 4) drawFire(fires[i], t);
      for (i = 0; i < list.length; i++) {
        e = list[i];
        if (!e.dead && e.boss && e.sayT > 0 && e.st !== 'stun' && e.x - e.hw - 9 < x1) { var mm = e.form === 'maus'; bubble(e.x - (mm ? 3.2 : e.hw + 0.1), e.y + (mm ? 4.4 : 2.2), e.y + e.y1, MAUSEN.de, '(' + (learnLang() === 'es' ? MAUSEN.es : MAUSEN.it) + ')', mm, t); }
      }
      for (i = 0; i < zones.length; i++) { z = zones[i]; if (z.x > x0 - 4 && z.x < x1 + 4) drawZone(z, t); }
      for (i = 0; i < list.length; i++) if (!list[i].dead && (list[i].type === 'drone' || list[i].type === 'cucu')) drawToyWorld(list[i], t);
      // v14: the Gabbiere's spyglass beam burns towards its mark
      for (i = 0; i < zones.length; i++) {
        z = zones[i];
        if (z.kind !== 'glare' || z.done || z.dead || !z.owner || z.owner.dead || z.t > z.T) continue;
        var gb = z.owner, ga = spyAngle(gb), gsx = gb.x - (0.15 + cos(ga) * 1.95), gsy = gb.y + 7.05 + sin(ga) * 1.95, gu = clamp(1 - z.t / z.T, 0, 1);
        if (hitCone('cone_g', gsx, gsy, z.x, z.gy, max(0.05, z.w * 0.5 * gu), 0.45 + 0.55 * gu)) continue;
        g.globalAlpha = 0.1 + 0.35 * gu; Pg([gsx, gsy + 0.15, gsx, gsy - 0.15, z.x - z.w * 0.5 * gu, z.gy, z.x + z.w * 0.5 * gu, z.gy], '#fff2b0');
        g.globalAlpha = 0.4 * gu; Ln([gsx, gsy, z.x, z.gy], 0.06, '#ffffff'); g.globalAlpha = 1;
      }

      // sniper lasers and harpoon aim lines (under the bodies)
      for (i = 0; i < list.length; i++) {
        e = list[i];
        if (e.dead) continue;
        if (e.type === 'cecchino' && (e.st === 'aim' || e.st === 'lock')) {
          var lsx = e.x + e.dir * 0.2, lsy = e.y + 1.05, lock = e.st === 'lock';
          var ldx = e.aimX - lsx, ldy = e.aimY - lsy, ll = sqrt(ldx * ldx + ldy * ldy) || 1, ext = lock ? (ll + 6) / ll : 1;
          if (hitLine(lock ? 'line_w' : 'line_r', 3, lsx, lsy, lsx + ldx * ext, lsy + ldy * ext, lock ? 1.5 : 0.9, lock ? 0.95 : 0.7) && hit('sight_r', e.aimX, e.aimY, lock ? 0.42 : 0.32, lock ? 0.42 : 0.32, lock ? 0 : t * 3)) continue;
          g.globalAlpha = lock ? 0.9 : 0.5;
          Ln([lsx, lsy, lsx + ldx * ext, lsy + ldy * ext], lock ? 0.09 : 0.045, lock ? '#ffe6e0' : RED);
          g.globalAlpha = lock ? 0.9 : 0.6;
          Ci(e.aimX, e.aimY, lock ? 0.22 : 0.14, RED);
          g.globalAlpha = 1;
        } else if (e.type === 'arpione' && e.st === 'aim') {
          g.globalAlpha = 0.6; g.setLineDash && g.setLineDash([0.4, 0.3]);
          if (!hitDash(e.x - 0.5, e.y + 1.75, P.x - 0.5, P.y + 0.3, 1, 1.3)) Ln([e.x - 0.5, e.y + 1.75, P.x - 0.5, P.y + 0.3], 0.05, RED);
          g.setLineDash && g.setLineDash([]); g.globalAlpha = 1;
        } else if (e.type === 'arpionista' && e.st === 'aim') {
          g.globalAlpha = 0.6; g.setLineDash && g.setLineDash([0.4, 0.3]);
          if (!hitDash(e.x + 1.2, e.y + 0.35, P.x - 0.5, P.y + 0.3, 1, 1.3)) Ln([e.x + 1.2, e.y + 0.35, P.x - 0.5, P.y + 0.3], 0.05, RED);
          g.setLineDash && g.setLineDash([]); g.globalAlpha = 1;
        } else if ((e.type === 'boss_corsaro' || e.type === 'boss_ammiraglio') && e.atk && e.atk.id === 'harpoon' && e.aimT > 0) {
          g.globalAlpha = 0.6; g.setLineDash && g.setLineDash([0.4, 0.3]);
          if (!hitDash(e.x - e.hw, e.y + 2.4, P.x + 0.5, P.y + 0.3, 1.2, 1.3)) Ln([e.x - e.hw, e.y + 2.4, P.x + 0.5, P.y + 0.3], 0.06, RED);
          g.setLineDash && g.setLineDash([]); g.globalAlpha = 1;
        }
      }

      // bodies: bosses first (they are the backdrop of the fight), then the gang
      for (i = 0; i < list.length; i++) {
        e = list[i];
        if (e.dead || !e.boss) continue;
        if (e.x + e.hw + 9 < x0 || e.x - e.hw - 9 > x1) continue;
        drawEnemy(e, t);
        if (e.type === 'boss_rottame') drawRottameBall(e, t);
        if (e.type === 'boss_francesco') drawGateSigns(e);
        if (e.type === 'boss_francesco' && e.boardOk !== null && e.boardT > 0 && e.gateX !== undefined && e.board.length > 2) txtIn(e.board, e.gateX, e.gateY + 2.6 + (1.9 - e.boardT) * 0.4, 1.0, '#7dffa0');
        if (e.st === 'stun') { var tall = FZ.on && e.y + e.y1 + 1.0 > FZ.t; txtIn(HITIT[learnLang()], tall && e.hw < 4 ? e.x - e.hw - 2.6 * SK : e.x, e.y + e.y1 + 1.5 + sin(t * 8) * 0.12, 0.6 * SK, CYAN); }      // no room over a tall boss: beside its head
      }
      for (i = 0; i < list.length; i++) {
        e = list[i];
        if (e.dead || e.boss) continue;
        if (e.x + e.hw + 3 < x0 || e.x - e.hw - 3 > x1) continue;
        drawEnemy(e, t);
        pips(e);
        if (e.lz && !e.lz.done && e.lz.t < 1.2) alertMark(e.x, e.y + e.y1 + 0.85, t);
        else if (e.st === 'fuse' || e.st === 'windup' || e.st === 'bat') alertMark(e.x, e.y + e.y1 + 0.85, t);
        if (e.type === 'tungtung' && e.hitT > 0 && e.st !== 'retreat') txt('TUNG!', e.x + 1.1, e.y + 1.0 + (0.13 - e.hitT) * 3, 0.42, '#ffe9a8');
      }

      // tether rope + hint
      if (tether && tether.owner && !tether.owner.dead) {
        var o = tether.owner, ox = o.boss ? o.x - o.hw - 0.1 : (o.def.fly ? o.x + 1.6 : o.x + 0.2), oy = o.boss ? o.y + 2.4 : (o.def.fly ? o.y + 0.35 : o.y + 1.75);
        var px = P.x + (tether.dir > 0 ? 0.6 : -0.6), py = P.y + 0.3, tight = 0.35 + 0.15 * sin(t * 30);
        g.strokeStyle = '#c9b58a'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(ox, oy);
        g.quadraticCurveTo((ox + px) * 0.5, min(oy, py) - tight, px, py); g.stroke();
        Pg([px - 0.15, py - 0.12, px + 0.2 * tether.dir, py, px - 0.15, py + 0.12], BONE);
        if (sin(t * 12) > -0.3) txtIn(SAY.brake[learnLang()], P.x, P.y + 2.7, 0.62, '#ffd34d');
      }
      // net over the bike
      if (tangle > 0 && RB.bossArt && RB.bossArt.item && RB.bossArt.item(g, 'net', P.x, P.y + 0.4, 1.3, 0.2, t)) { /* the painted net */ }
      else if (tangle > 0) {
        g.globalAlpha = 0.7; Ci(P.x, P.y + 0.4, 1.15, '#7a8a6a'); g.globalAlpha = 1;
        Ln([P.x - 1, P.y - 0.2, P.x + 1, P.y + 1], 0.04, DARK); Ln([P.x - 1, P.y + 1, P.x + 1, P.y - 0.2], 0.04, DARK); Ln([P.x, P.y - 0.7, P.x, P.y + 1.5], 0.04, DARK);
      }

      for (i = 0; i < rollers.length; i++) if (!rollers[i].dead && rollers[i].x > x0 - 4 && rollers[i].x < x1 + 4) drawRoller(rollers[i], t);
      if (boss && boss.sig && !P.dead) drawSig(boss, t);
      for (i = 0; i < skyFx.length; i++) if (skyFx[i].x > x0 - 6 && skyFx[i].x < x1 + 6) drawSkyFx(skyFx[i], t);
      for (i = 0; i < projectiles.length; i++) { var p = projectiles[i]; if (p.x > x0 - 3 && p.x < x1 + 3) drawProjectile(p, t); }

      // player weapon effects
      if (flameT > 0 && !P.dead) {
        var w = weaponOf(), range = w ? wv(w, 'range') : 4;
        g.save(); g.translate(P.x, P.y + 0.55); g.rotate(P.angle); var fbl = RB.bossArt && RB.bossArt.breath && RB.bossArt.breath(g, 0.85, 0, range + 0.55, 0, 0.95, t, 0, 0.95); g.scale(-1, 1);
        if (!fbl) for (i = 0; i < 5; i++) {
          var fu = ((t * 6 + i * 0.2) % 1), fxp = -(0.95 + fu * (range - 0.6)), fr = 0.16 + fu * 0.55;
          g.globalAlpha = 0.85 * (1 - fu * 0.8);
          Ci(fxp, sin(t * 31 + i * 2) * 0.12 * (1 + fu * 2), fr, fu < 0.3 ? FLAME1 : (fu < 0.65 ? FLAME2 : FLAME3));
        }
        g.restore(); g.globalAlpha = 1;
      }
      if (beamFx && !P.dead) {                           // prism laser: one beam, split into its colours at the edges
        var bmx = P.x + cos(P.angle) * 0.9 - sin(P.angle) * 0.5, bmy = P.y + sin(P.angle) * 0.9 + cos(P.angle) * 0.5, bex = P.x + beamFx.x, bey = P.y + beamFx.y, ba0 = clamp(beamFx.t / 0.1, 0, 1);
        g.globalAlpha = 0.35 * ba0; Ln([bmx, bmy + 0.09, bex, bey + 0.09], 0.12, '#ff4a6a'); Ln([bmx, bmy - 0.09, bex, bey - 0.09], 0.12, '#4a8aff'); g.globalAlpha = 0.8 * ba0; Ln([bmx, bmy, bex, bey], 0.17, '#4affd0');
        g.globalAlpha = ba0; Ln([bmx, bmy, bex, bey], 0.07, '#ffffff'); glow(bex, bey, 0.9, 0.9, C_CYAN, 0.9); g.globalAlpha = 1;
      }
      if (ropeFx && !ropeFx.e.dead) Ln([P.x + 0.6, P.y + 0.5, ropeFx.e.x, ropeFx.e.y + (ropeFx.e.y0 + ropeFx.e.y1) * 0.5], 0.05, '#c9b58a');
      for (i = 0; i < bolts.length; i++) {
        var bo = bolts[i], ba = 1 - bo.t / bo.dur, bl = bo.p.length;
        if (BOLTC[bo.col] === 1 && hitBolt(bo.p[0], bo.p[1], bo.p[bl - 2], bo.p[bl - 1], ba * 1.3, i)) continue;
        if (BOLTC[bo.col] && BOLTC[bo.col] !== 1 && hitLine(BOLTC[bo.col], 8, bo.p[0], bo.p[1], bo.p[bl - 2], bo.p[bl - 1], 1.1, ba * 1.2)) continue;
        g.globalAlpha = ba * 0.45; Ln(bo.p, 0.26, bo.col);
        g.globalAlpha = ba; Ln(bo.p, 0.08, '#ffffff');
      }
      g.globalAlpha = 1;
      var chipE = debris.length ? hitArt('chips') : null, chipC = chipE ? (chipE.img.naturalWidth || chipE.img.width) / 4 : 0;
      for (i = 0; i < debris.length; i++) {
        var d = debris[i];
        if (d.x < x0 - 2 || d.x > x1 + 2) continue;
        g.save(); g.translate(d.x, d.y); g.rotate(d.rot); g.globalAlpha = clamp((d.dur - d.t) * 3, 0, 1);
        if (chipE) g.drawImage(chipE.img, (abs(d.s * 97 | 0) % 4) * chipC, rowOf(d.col) * chipC, chipC, chipC, -d.s * 1.45, -d.s * 1.45, d.s * 2.9, d.s * 2.9);
        else { Bf(-d.s, -d.s * 0.7, d.s * 2, d.s * 1.4, d.col); Bf(-d.s, d.s * 0.4, d.s * 2, d.s * 0.3, HI); }
        g.restore();
      }
      g.globalAlpha = 1;
      for (i = 0; i < fx.length; i++) if (fx[i].x > x0 - 6 && fx[i].x < x1 + 6) drawFx(fx[i]);
      g.globalAlpha = 1;
      g.restore();
    }

    reset();
    return mgr;
  }

  // ------------------------------------------------------------------ public info for UI / audio / render
  function info(type) {
    var d = TYPES[type] || BOSSES[type];
    if (!d) return null;
    return { type: type, boss: !!BOSSES[type], big: !!d.big, name: d.name, desc: d.desc || d.title || null, title: d.title || null,
      taunt: d.taunt ? d.taunt.start : null, reward: d.reward || d.scrap || 0, hp: d.hp, phases: d.phases || 1, plural: PLURAL[type] || null, fly: !!d.fly };
  }
  // café cameo: a pixel-space ctx (y down). x, y = feet, h = figure height in px; pose {hitT, t}
  var cameoMgr = null;
  function drawTungCameo(ctx, x, y, h, t, hitT) {
    if (!ctx) return;
    if (!cameoMgr) cameoMgr = create({ def: { id: 'cafe' } }, null, {});
    ctx.save(); ctx.translate(x, y); ctx.scale(h / 2.6, -h / 2.6);
    try { cameoMgr.drawTung(ctx, { cameo: true, vx: 0, age: t, hitT: hitT || 0, st: 'drum', swingT: 0, x: 0, y: 0 }, t); } catch (e) { /* ignore */ }
    ctx.restore();
  }
  // the painted warnings and blows a stage needs (art-src/hit), and the kinds its boss calls to help: they are loaded before the ride
  var CALLS = { escort: 'predone', bats: 'pipistrello', gulls: 'gabbiano', paras: 'paracadutista', zepp: 'zeppelin' };
  var HITS = 'bar_r bar_h post_o post_h arr_r arr_o alert shade puff_d puff_s puff_t puff_r spark chips line_r line_w sight_y sight_r bolt_a bolt_b beam_f beam_g beam_c cone_r bar_c twist_a'.split(' ');
  var HITB = 'ring_r ring_w arr_w bar_g arr_g cone_g'.split(' '), HITK = { drop: ['chain'], bite: ['jaw_up', 'jaw_dn', 'bub_l', 'bub_c', 'tail_l', 'tail_c'], pen: ['ink', 'slate_0', 'slate_1', 'slate_2', 'plate', 'gpost', 'bar_b', 'bar_a', 'bar_v', 'bar_w', 'line_b', 'line_a', 'line_v', 'arr_b', 'arr_a', 'arr_v'] };
  function pictures(def) {
    var l = [], B = BOSSES[def && def.boss && (def.boss.type || def.boss)], A = RB.bossArt, f;
    if (!def || !B && !(def.enemies && def.enemies.length)) return l;
    function add(a) { (a || []).forEach(function (k) { l.push('hit/' + k); }); }
    function atk(id) {
      var d = ATK[id], k = CALLS[id] || (d && d.k === 'summon' ? d.type : null); if (k && A && A.foeIds) l = l.concat(A.foeIds(k) || []);
      if (!d) return; if (d.k === 'combo') { atk(d.a); atk(d.b); }
      if (d.kind === 'stew') add(['stew']); if (d.kind === 'blade') add(['blade']); if (d.kind === 'parkbay') add(['bay', 'bay_p']); if (d.bc === '#c48cff') add(['beam_v']);
    }
    add(HITS); if ((def.enemies || []).some(function (e) { return e && e.type === 'robocameriere'; })) add(['stew']);
    if (B) {
      add(HITB); (B.attacks || []).forEach(function (p) { p.forEach(atk); });
      f = SIG[B.sig]; if (f) { add(f.art ? [f.art] : null); add(HITK[f.fx]); }
      if ((def.boss.type || def.boss) === 'boss_orologiaio') add(ECHOES.map(function (e) { return 'echo_' + e.type.slice(5); }));
    }
    return l.filter(function (k, i) { return l.indexOf(k) === i; });
  }
  RB.enemies = {
    pictures: pictures,
    sahurHour: null,            // tests / debug: pretend the clock shows this hour (2–4 = sahur time)
    sahurLevels: SAHUR,
    drawTungFigure: drawTungCameo,   // the café cameo (story.js) reuses the voxel log
    create: create,
    types: Object.keys(TYPES),
    bossTypes: Object.keys(BOSSES),
    info: info,
    taunts: TAUNTS,
    weaponDefaults: WEAPON_DEF,
    plural: PLURAL
  };
})();
