// Episodes for levels 16-30 and the bonus levels of world 1. Data only: format in w4/story-room/STAGE.md, story in BIBLE.md, joins in LINKS.md.
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : global, RB = root.RB = root.RB || {};
  var E = RB.storyEpisodes = RB.storyEpisodes || {};

  function t(it, de, es) { return { it: it, de: de, es: es }; }                       // one text, same meaning in all three
  function L(it, de, es) { return { L: { it: it, de: de, es: es } }; }                // one text for each language that is being LEARNED
  function R(x, expr, k, more) { return C('rider', x, expr, k, more); }
  function C(id, x, expr, k, more) { var o = { id: id, x: x, expr: expr, k: k }, q; for (q in more || {}) o[q] = more[q]; return o; }
  // the shared picture of two scenes (LINKS.md); what = shape name, or 'prop:bike', or 'who:rider'
  function J(kind, what, x, y, s, dir, colour, sound, sees) {
    var o = { kind: kind, x: x, y: y, s: s, dir: dir, sound: sound }, p = what.split(':');
    if (p[1]) o[p[0]] = p[1]; else o.shape = what;
    if (colour) o.colour = colour;
    if (sees) o.sees = sees;
    return o;
  }
  // one picture: the wide ones are sharp all the way, the close ones have a soft background; `more` = every other field of the shot
  function W(size, angle, move, why, more) { return shot('wide', size, angle, 'deep', move, why, more); }
  function N(type, size, angle, move, why, more) { return shot(type, size, angle, 'shallow', move, why, more); }
  function shot(type, size, angle, focus, move, why, more) { var o = { type: type, size: size, angle: angle, focus: focus, move: move, why: why }, q; for (q in more || {}) o[q] = more[q]; return o; }
  function bike(from, to, more) { var o = { id: 'bike', x: from, go: { x: to }, rider: true }, q; for (q in more || {}) o[q] = more[q]; return o; }
  // a wrong answer: broken only in the language that is being learned, the two help languages keep the correct sentence (g = the good sentence)
  function bad(g, it, de, es) { return L(t(it, g.de, g.es), t(g.it, de, g.es), t(g.it, g.de, es)); }
  // the friendly correction: the right form of the learned language, said in all three languages
  function fix(it, de, es) { function f(w) { return t('Quasi! Qui si dice «' + w + '».', 'Fast! Hier sagt man „' + w + '“.', '¡Casi! Aquí se dice «' + w + '».'); } return { expr: 'neutral', line: L(f(it), f(de), f(es)) }; }
  function good(it, de, es) { return { expr: 'happy', line: t(it, de, es) }; }

  // people, copied from the bible (section 4), so that they look the same everywhere
  var CORSARO2 = { base: 'corsaro', name: t('Un Corsaro', 'Ein Korsar', 'Un Corsario'), build: 1.2 };
  var CORSARO3 = { base: 'corsaro', name: t('Un Corsaro', 'Ein Korsar', 'Un Corsario'), tall: 0.9 };

  // ================================================================= 16 Marsa: hidden in a barrel, the rider hears where the missing part is
  E.marsa = {
    title: t('Nel cantiere dei Corsari', 'In der Werft der Korsaren', 'En el astillero'),
    set: 'harbour', time: 'night', tone: 'tense', cast: { corsaro2: CORSARO2 },
    words: ['accelerare', 'frenare', 'il manubrio', "l'olio", 'la benzina'],
    pics: { accelerare: '💨', frenare: '🛑', 'il manubrio': 'bike', "l'olio": 'bottle', 'la benzina': '⛽' },
    shots: [
      W('ews', 'low', 'pan', 'tiny bike before a giant wreck', { vista: 'wreck', d: 3.6, set: 'desert', time: 'dusk', weather: 'dust', score: 'mystery', chars: [], props: [bike(-0.95, -0.6)] }),
      W('ws', 'ground', 'track', 'low beside the wheel, dust', { vista: 'dunes', set: 'strada', time: 'dusk', weather: 'dust', fx: 'dust', sfx: 'radio', chars: [], props: [bike(-0.35, 0.1)],
        voice: true, who: 'guze', line: t('Campione, vedi già il cantiere? È lì che i Corsari riparano le loro navi.', 'Champion, siehst du die Werft schon? Dort reparieren die Korsaren ihre Schiffe.', 'Campeón, ¿ya ves el astillero? Allí reparan sus barcos los corsarios.') }),
      N('medium', 'ms', 'eye', 'static', 'half inside the barrel', { time: 'dusk', score: 'chase', expr: 'scared', k: 0.5, chars: [R(-0.25, 'scared', 0.5, { look: 'right' })], props: [{ id: '🛢️', x: -0.25, y: 0, s: 1.6, front: true }],
        who: 'rider', line: t('Sono già dentro. Aspetta, arrivano due Corsari! Mi nascondo in un barile.', 'Ich bin schon drin. Warte, da kommen zwei Korsaren! Ich verstecke mich in einem Fass.', 'Ya estoy dentro. ¡Espera, vienen dos corsarios! Me escondo en un barril.') }),
      W('ws', 'low', 'static', 'two small men under the hull', { time: 'dusk', colossus: 'ship', chars: [C('corsaro', 0.05, 'determined', 0.5, { pose: 'point', look: 'corsaro2' }), C('corsaro2', 0.4, 'tired', 0.4, { look: 'corsaro' })], props: [{ id: '🛢️', x: -0.65 }, { id: 'lantern', x: 0.22, y: 0.1 }, { id: '⛽', x: 0.62 }],
        who: 'corsaro', line: t('Sbrigati, carica la benzina sulla barca! Domani mattina andiamo a Gozo.', 'Beeil dich und lad das Benzin auf das Boot! Morgen früh fahren wir nach Gozo.', '¡Date prisa, carga la gasolina en el barco! Mañana temprano vamos a Gozo.') }),
      N('two', 'cowboy', 'knee', 'static', 'the answer we need', { time: 'dusk', chars: [C('corsaro', -0.35, 'determined', 0.4, { look: 'corsaro2' }), C('corsaro2', 0.35, 'tired', 0.4, { look: 'corsaro' })],
        who: 'corsaro2', line: t('Di nuovo a Gozo? E perché?', 'Schon wieder nach Gozo? Warum denn?', '¿Otra vez a Gozo? ¿Por qué?'), who2: 'corsaro', line2: t('Perché ci aspetta il Gran Corsaro. Il pezzo per riparare il cavo ce l\'ha lui.', 'Weil der Große Korsar dort auf uns wartet. Er hat doch das Teil für das Kabel.', 'Porque nos espera el Gran Corsario. Él tiene la pieza para el cable.') }),
      N('close', 'cu', 'eye', 'push', 'he has heard it', { time: 'dusk', expr: 'shocked', k: 0.4, chars: [R(-0.12, 'shocked', 0.4, { look: 'right' })],
        who: 'rider', line: t('Hai sentito, Ġużè? Anche il Gran Corsaro è a Gozo!', 'Hast du das gehört, Ġużè? Der Große Korsar ist auch auf Gozo!', '¿Lo has oído, Ġużè? ¡El Gran Corsario también está en Gozo!') }),
      W('ws', 'dutch', 'hand', 'they have seen him', { time: 'dusk', score: 'chase', hit: 'metal', shake: 0.3, chars: [C('corsaro', 0.35, 'angry', 0.7, { pose: 'point', look: 'left' }), C('corsaro2', 0.65, 'shocked', 0.5, { look: 'left' })], props: [{ id: '🛢️', x: -0.5 }],
        who: 'corsaro', line: t('Ehi, c\'è qualcuno nel barile! Prendetelo!', 'He, da sitzt einer im Fass! Schnappt ihn euch!', '¡Eh, hay alguien en el barril! ¡Cogedlo!') }),
      W('fs', 'ground', 'track', 'low beside him in backlight, the convoy behind him', { d: 1.6, vista: 'convoy', set: 'desert', time: 'dusk', weather: 'dust', sun: 1, sunX: 0.3, sil: 0.9, shake: 0.4, chars: [], ride: { from: -0.12, to: 0.02, light: 0 }, convoy: { n: 5, from: -0.55, to: -0.35, s: 2.2 } }),
      W('ews', 'low', 'track', 'the convoy chases one bike, black against the low sun', { vista: 'convoy', set: 'desert', time: 'dusk', weather: 'dust', sun: 1, sunX: 0.4, sil: 0.95, hit: 'warhorn', sfx: 'radio', chars: [], ride: { from: 0.05, to: 0.45, light: 0 }, convoy: { n: 7, from: -0.45, to: -0.1, s: 1.6 },
        voice: true, who: 'guze', line: t('Dai gas, campione! Vai alla Grotta Azzurra: il pescatore ha una barca.', 'Gib Gas, Champion! Fahr zur Blauen Grotte, da ist der Fischer mit seinem Boot.', '¡Acelera, campeón! Ve a la Gruta Azul: el pescador tiene un barco.') }),
      W('ws', 'ground', 'track', 'away along the dark road', { d: 2.2, set: 'strada', time: 'night', weather: 'dust', chars: [], props: [bike(-0.2, 0.76)], out: J('continue', 'prop:bike', 0.88, 0.75, 0.18, 'right', '#20304a', 'under_arches') }),
      // ---- lesson
      { type: 'words', who: 'guze' },
      { type: 'rule', who: 'guze',
        rule: L(
          t('Quando dici a un amico che cosa fare: *frena!* Quando non deve farlo: *non frenare!*', 'Wenn du einem Freund sagst, was er tun soll: *frena!* Wenn er etwas nicht tun soll: *non frenare!*', 'Cuando le dices a un amigo qué hacer: *frena!* Cuando no debe hacerlo: *non frenare!*'),
          t('Quando dici a un amico che cosa fare, togli «du» e «-st»: du bremst → *brems!*', 'Wenn du einem Freund sagst, was er tun soll, fallen „du“ und „-st“ weg: du bremst → *brems!*', 'Cuando le dices a un amigo qué hacer, quitas «du» y «-st»: du bremst → *brems!*'),
          t('Quando dici a un amico che cosa fare: *¡frena!* Quando non deve farlo: *¡no frenes!*', 'Wenn du einem Freund sagst, was er tun soll: *¡frena!* Wenn er etwas nicht tun soll: *¡no frenes!*', 'Cuando le dices a un amigo qué hacer: *¡frena!* Cuando no debe hacerlo: *¡no frenes!*')),
        ex: [
          t('*Frena* prima della curva!', '*Brems* vor der Kurve!', '¡*Frena* antes de la curva!'),
          t('*Tieni* bene il manubrio e *non accelerare*!', '*Halt* den Lenker gut fest und *gib* kein Gas!', '¡*Sujeta* bien el manillar y *no aceleres*!'),
          t('*Controlla* l\'olio e *fai* benzina, per favore.', '*Prüf* bitte das Öl und *fahr* tanken.', '*Mira* el aceite y *echa* gasolina, por favor.')] },
      { type: 'check', who: 'guze',
        line: t('Un tuo amico guida troppo veloce. Che cosa gli dici?', 'Dein Freund fährt zu schnell. Was sagst du zu ihm?', 'Un amigo tuyo conduce demasiado rápido. ¿Qué le dices?'),
        options: [
          { ok: true, t: t('Guida più piano, per favore!', 'Fahr bitte langsamer!', '¡Conduce más despacio, por favor!'), re: good('Giusto, così parli a un amico.', 'Richtig, so sprichst du mit einem Freund.', 'Correcto, así le hablas a un amigo.') },
          { t: bad(t('Guida più piano, per favore!', 'Fahr bitte langsamer!', '¡Conduce más despacio, por favor!'), 'Guidare più piano, per favore!', 'Fährst bitte langsamer!', '¡Conducir más despacio, por favor!'), re: fix('guida', 'fahr', 'conduce') },
          { t: t('Guidi più piano, per favore!', 'Fahren Sie bitte langsamer!', '¡Conduzca más despacio, por favor!'), re: { expr: 'neutral', line: t('Così parli a una persona che non conosci. A un amico dai del tu.', 'So sprichst du mit jemandem, den du nicht kennst. Einen Freund duzt du.', 'Así le hablas a alguien que no conoces. A un amigo lo tuteas.') } }],
        why: L(
          t('Con un amico: tu *guidi* → *guida!*', 'Bei einem Freund: tu *guidi* → *guida!*', 'Con un amigo: tu *guidi* → *guida!*'),
          t('Con un amico: du *fährst* → *fahr!*', 'Bei einem Freund: du *fährst* → *fahr!*', 'Con un amigo: du *fährst* → *fahr!*'),
          t('Con un amico: tú *conduces* → *¡conduce!*', 'Bei einem Freund: tú *conduces* → *¡conduce!*', 'Con un amigo: tú *conduces* → *¡conduce!*')) }
    ]
  };

  // ================================================================= 17 Blue Grotto: the fisherman's net brings up the cable, and it is cut
  E.blue_grotto = {
    title: t('Il cavo tagliato', 'Das durchgeschnittene Kabel', 'El cable cortado'),
    set: 'mare', time: 'day', tone: 'warm',
    words: ['la grotta', 'tuffarsi', "l'onda", 'la rete', 'profondo'],
    pics: { 'la grotta': '🕳️', tuffarsi: '🏊', "l'onda": '🌊', 'la rete': '🕸️', profondo: 'anchor' },
    shots: [
      W('ews', 'high', 'drone', 'one bike along endless cliffs', { vista: 'cliffs', d: 4, set: 'cliffs', time: 'dawn', score: 'wonder', chars: [], props: [bike(-0.76, -0.4)], 'in': J('continue', 'prop:bike', 0.12, 0.75, 0.18, 'right', '#3a78a0', 'under_arches') }),
      W('ws', 'low', 'static', 'a small boat below the rock', { set: 'cliffs', time: 'dawn', chars: [R(-0.55, 'happy', 0.4, { pose: 'wave', look: 'pescatore' }), C('pescatore', 0.45, 'neutral', 0.3, { look: 'rider' })], props: [{ id: 'boat', x: 0.75 }, { id: 'bike', x: -0.8 }],
        who: 'rider', line: t('Buongiorno! Devo andare a Gozo. Mi porti con la tua barca?', 'Guten Morgen! Ich muss nach Gozo. Nimmst du mich mit deinem Boot mit?', '¡Buenos días! Tengo que ir a Gozo. ¿Me llevas en tu barco?') }),
      N('medium', 'ms', 'eye', 'static', 'he pulls with all his strength', { chars: [C('pescatore', 0.22, 'tired', 0.5, { pose: 'hold', look: 'left' })], props: [{ id: 'rope', by: 'pescatore' }],
        who: 'pescatore', line: t('Volentieri, ma prima mi aiuti con la rete? È impigliata in qualcosa.', 'Gern, aber hilfst du mir erst mit dem Netz? Es hängt da unten irgendwo fest.', 'Con gusto, pero ¿me ayudas primero con la red? Está enganchada en algo.') }),
      W('ews', 'low', 'tiltup', 'a cave as high as a cathedral', { vista: 'cathedral', d: 3.4, set: 'cave', time: 'day', score: 'silence', chars: [], props: [] }),
      N('insert', 'ecu', 'top', 'static', 'something thick in the net', { frame: 'insert', prop: 'rope', shake: 0.2, score: 'mystery',
        who: 'rider', line: t('La rete è impigliata in un cavo grosso. Ma questo è il cavo della corrente!', 'Das Netz hängt an einem dicken Kabel fest. Das ist ja das Stromkabel!', 'La red está enganchada en un cable gordo. ¡Pero si es el cable de la luz!') }),
      N('two', 'mcu', 'eye', 'static', 'both bend over the end', { chars: [R(-0.32, 'shocked', 0.4, { look: 'pescatore' }), C('pescatore', 0.32, 'shocked', 0.5, { pose: 'point', look: 'down' })],
        who: 'pescatore', line: t('Guarda qui: non si è rotto da solo. Qualcuno l\'ha tagliato!', 'Schau mal hier, das ist nicht gerissen. Das hat jemand durchgeschnitten!', 'Mira aquí: no se ha roto solo. ¡Alguien lo ha cortado!') }),
      W('ws', 'eye', 'static', 'two people on a huge sea', { time: 'golden', chars: [R(-0.3, 'determined', 0.5, { look: 'pescatore' }), C('pescatore', 0.3, 'worried', 0.4, { look: 'rider' })],
        who: 'rider', line: t('E chi fa una cosa del genere? Dobbiamo dirlo subito a tutti!', 'Wer macht denn so was? Das müssen wir sofort allen erzählen!', '¿Quién hace una cosa así? ¡Tenemos que contárselo a todos!') }),
      W('ews', 'high', 'pull', 'low sun over the sea, a tiny boat', { time: 'golden', chars: [], props: [{ id: 'boat', x: -0.1, y: 0, go: { x: 0.15 } }],
        who: 'pescatore', line: t('Lo dico io per radio. Ci vediamo a Marsaxlokk, da lì partiamo per Gozo.', 'Das gebe ich über Funk durch. Wir treffen uns im Hafen von Marsaxlokk und fahren dann nach Gozo.', 'Lo digo yo por radio. Nos vemos en Marsaxlokk, y de allí salimos para Gozo.') , out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'market' } }),
      // ---- lesson
      { type: 'words', who: 'pescatore' },
      { type: 'rule', who: 'pescatore',
        rule: L(
          t('Quando fai qualcosa a te stesso, usi *mi*, *ti*, *si*: io *mi lavo*, tu *ti lavi*.', 'Wenn du etwas mit dir selbst machst, nimmst du *mi*, *ti*, *si*: io *mi lavo*, tu *ti lavi*.', 'Cuando haces algo a ti mismo, usas *mi*, *ti*, *si*: io *mi lavo*, tu *ti lavi*.'),
          t('Quando fai qualcosa a te stesso, usi *mich*, *dich*, *sich*: ich *wasche mich*, du *wäschst dich*.', 'Wenn du etwas mit dir selbst machst, nimmst du *mich*, *dich*, *sich*: ich *wasche mich*, du *wäschst dich*.', 'Cuando haces algo a ti mismo, usas *mich*, *dich*, *sich*: ich *wasche mich*, du *wäschst dich*.'),
          t('Quando fai qualcosa a te stesso, usi *me*, *te*, *se*: yo *me lavo*, tú *te lavas*.', 'Wenn du etwas mit dir selbst machst, nimmst du *me*, *te*, *se*: yo *me lavo*, tú *te lavas*.', 'Cuando te haces algo a ti mismo, usas *me*, *te*, *se*: yo *me lavo*, tú *te lavas*.')),
        ex: [
          L(t('D\'estate *mi tuffo* sempre dalla barca.', 'Im Sommer springe ich immer vom Boot ins Wasser.', 'En verano siempre me tiro al agua desde el barco.'), t('Dopo il bagno mi asciugo al sole.', 'Nach dem Baden *trockne* ich *mich* in der Sonne *ab*.', 'Después del baño me seco al sol.'), t('D\'estate faccio sempre il bagno.', 'Im Sommer bade ich immer im Meer.', 'En verano siempre *me baño* en el mar.')),
          t('Marco *si siede* davanti alla grotta e guarda le onde.', 'Marco *setzt sich* vor die Grotte und schaut den Wellen zu.', 'Marco *se sienta* delante de la cueva y mira las olas.'),
          t('Qui l\'acqua è profonda: *ti senti* sicuro?', 'Hier ist das Wasser tief. *Fühlst* du *dich* sicher?', 'Aquí el agua es profunda. ¿*Te sientes* seguro?')] },
      { type: 'check', who: 'pescatore',
        line: t('Che cosa fai dopo una giornata al mare?', 'Was machst du nach einem Tag am Meer?', '¿Qué haces después de un día en el mar?'),
        options: [
          { ok: true, t: t('Mi lavo e poi mi riposo un po\'.', 'Ich wasche mich und ruhe mich dann ein bisschen aus.', 'Me lavo y luego me relajo un poco.'), re: good('Fai bene, il sale va via solo così.', 'Gute Idee, nur so geht das Salz ab.', 'Haces bien, la sal solo se va así.') },
          { t: bad(t('Mi lavo e poi mi riposo un po\'.', 'Ich wasche mich und ruhe mich dann ein bisschen aus.', 'Me lavo y luego me relajo un poco.'), 'Si lavo e poi si riposo un po\'.', 'Ich wasche sich und ruhe sich dann ein bisschen aus.', 'Se lavo y luego se relajo un poco.'), re: fix('mi lavo', 'ich wasche mich', 'me lavo') },
          { t: bad(t('Mi lavo e poi mi riposo un po\'.', 'Ich wasche mich und ruhe mich dann ein bisschen aus.', 'Me lavo y luego me relajo un poco.'), 'Mi lava e poi mi riposa un po\'.', 'Ich wasche mir und ruhe mir dann ein bisschen aus.', 'Me lava y luego me relaja un poco.'), re: fix('mi lavo', 'ich wasche mich', 'me lavo') }],
        why: L(
          t('Io → *mi*, tu → *ti*, lui e lei → *si*.', 'Io → *mi*, tu → *ti*, lui und lei → *si*.', 'Io → *mi*, tu → *ti*, lui y lei → *si*.'),
          t('Ich → *mich*, du → *dich*, er e sie → *sich*.', 'Ich → *mich*, du → *dich*, er und sie → *sich*.', 'Ich → *mich*, du → *dich*, er y sie → *sich*.'),
          t('Yo → *me*, tú → *te*, él ed ella → *se*.', 'Yo → *me*, tú → *te*, él und ella → *se*.', 'Yo → *me*, tú → *te*, él y ella → *se*.')) }
    ]
  };

  // ================================================================= 18 Marsaxlokk: the donkey runs away with Nonna's pot
  E.marsaxlokk = {
    title: t('L\'asino e la pentola', 'Der Esel und der Topf', 'El burro y la olla'),
    set: 'harbour', time: 'day', tone: 'funny',
    words: ['il mercato', 'il sacchetto', 'il sale', 'la pentola', 'il pesce'],
    pics: { 'il mercato': '🏪', 'il sacchetto': '🛍️', 'il sale': '🧂', 'la pentola': 'pot', 'il pesce': 'fish' },
    shots: [
      W('ews', 'eye', 'pan', 'coloured boats, huge morning sun', { vista: 'place', d: 3.6, weather: 'dust', score: 'home', chars: [], props: [bike(-0.8, -0.45), { id: 'boat', x: 0.35 }, { id: 'boat', x: 0.75 }], 'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'market' } }),
      W('ws', 'eye', 'track', 'riding past the stalls', { sfx: 'radio', chars: [], props: [bike(-0.4, 0), { id: 'fish', x: 0.45, y: 0.1 }, { id: 'crate', x: 0.7 }],
        voice: true, who: 'nonna', line: t('Tesoro, sei già al mercato? Compra pane e pesce per il viaggio!', 'Schatz, bist du schon auf dem Markt? Kauf Brot und Fisch für die Überfahrt!', 'Cariño, ¿ya estás en el mercado? ¡Compra pan y pescado para el viaje!') }),
      N('medium', 'ms', 'eye', 'static', 'the place beside him is empty', { expr: 'confused', k: 0.5, chars: [R(-0.2, 'confused', 0.5, { look: 'right' })],
        who: 'rider', line: t('Ho già tutto nel sacchetto, Nonna. Però la tua pentola è sparita! Un attimo fa era qui.', 'Ich habe schon alles in der Tüte, Nonna. Nur dein Topf ist plötzlich weg! Der stand doch hier.', 'Ya lo tengo todo en la bolsa, Nonna. ¡Pero tu olla no está! Hace un momento estaba aquí.') }),
      W('ws', 'low', 'static', 'she points across the harbour', { score: 'comic', chars: [C('frutt', -0.2, 'shocked', 0.5, { pose: 'point', look: 'right' }), R(-0.5, 'shocked', 0.4, { look: 'right' })], props: [{ id: 'donkey', flip: 1, s: 2.6, x: 0.45, go: { x: 0.95 } }, { id: 'pot', x: 0.45, y: 0.19, s: 0.9, on: 1, go: { x: 0.95 } }],
        who: 'frutt', line: t('L\'ha presa il mio asino! Guarda, sta scappando tra le barche!', 'Den hat mein Esel! Schau, er läuft da hinten zwischen den Booten weg!', '¡La tiene mi burro! ¡Mira, se escapa entre los barcos!') }),
      W('ws', 'ground', 'track', 'chase, camera at the wheel', { d: 1.6, weather: 'dust', fx: 'lines', score: 'chase', chars: [], props: [bike(-0.9, -0.2), { id: 'donkey', flip: 1, s: 2.6, x: 0.1, go: { x: 0.8 } }, { id: 'pot', x: 0.1, y: 0.19, s: 0.9, on: 1, go: { x: 0.8 } }] }),
      W('ews', 'high', 'drone', 'two dust trails through the harbour', { weather: 'dust', chars: [], props: [{ id: 'donkey', flip: 1, s: 1.3, x: 0, go: { x: 0.5 } }, bike(-0.6, -0.1)],
        voice: true, who: 'rider', line: t('Fermati! Quella è la pentola di mia nonna!', 'Bleib stehen! Das ist der Topf von meiner Nonna!', '¡Para! ¡Esa es la olla de mi Nonna!') }),
      N('split', 'mcu', 'eye', 'static', 'she hears the noise', { otherTime: 'day', radio: true, sfx: 'radio', set: 'cucina', otherSet: 'harbour', other: 'rider', otherExpr: 'tired', expr: 'confused', k: 0.4,
        who: 'nonna', line: t('Ma che cosa succede lì?', 'Was ist denn bei dir los?', '¿Pero qué pasa ahí?'), who2: 'rider', line2: t('L\'asino è saltato sulla barca con la tua pentola in testa!', 'Der Esel ist mit deinem Topf auf dem Kopf ins Boot gesprungen!', '¡El burro ha saltado al barco con tu olla en la cabeza!') }),
      W('ws', 'eye', 'static', 'donkey in the boat, very calm', { score: 'comic', chars: [C('pescatore', -0.15, 'worried', 0.4, { pose: 'point', look: 'right' }), R(-0.5, 'tired', 0.4, { look: 'pescatore' })], props: [{ id: 'donkey', x: 0.48, y: 0.05, s: 2.4, on: 1 }, { id: 'boat', x: 0.45, s: 4 }, { id: 'pot', x: 0.8, s: 1 }],
        who: 'pescatore', line: t('L\'asino può venire con noi, ma stanotte non partiamo: il faro è spento.', 'Der Esel darf gern mit, aber heute Nacht können wir nicht fahren, weil der Leuchtturm aus ist.', 'El burro puede venir, pero esta noche no salimos porque el faro está apagado.') }),
      W('ews', 'low', 'static', 'a dark tower on the horizon', { time: 'dusk', score: 'mystery', chars: [R(-0.45, 'thinking', 0.4, { look: 'right' })],
        who: 'rider', line: t('Allora chiamo il guardiano per radio e gli chiedo che cosa è successo.', 'Dann rufe ich den Wärter über Funk an und frage, was da los ist.', 'Entonces llamo al farero por radio y le pregunto qué ha pasado.'), out: J('look', 'who:rider', 0.44, 0.45, 0.4, 'still', null, 'lens_turns', 'lamp') }),
      // ---- lesson
      { type: 'words', who: 'frutt' },
      { type: 'rule', who: 'frutt',
        rule: L(
          t('Con le città usi *a*, con le persone *da*: *a* Roma, *dal* medico. *Su* + *il* diventa *sul*.', 'Bei Städten nimmst du *a*, bei Personen *da*: *a* Roma, *dal* medico. *Su* + *il* wird zu *sul*.', 'Con ciudades usas *a*, con personas *da*, con el contenido *di*: vado *a* Malta, *dal* medico.'),
          t('Dov\'è una cosa? *Auf dem* Tisch. Dove la metti? *Auf den* Tisch.', 'Wo ist etwas? *Auf dem* Tisch. Wohin stellst du es? *Auf den* Tisch.', '¿Dónde está? *auf dem* Tisch. ¿Adónde lo pones? *auf den* Tisch.'),
          t('Dove sei? *en* el mercado. Dove vai? *al* mercado. Da dove vieni? *del* mercado.', 'Wo bist du? *En* el mercado. Wohin gehst du? *Al* mercado. Woher kommst du? *Del* mercado.', '¿Dónde estás? *En* el mercado. ¿Adónde vas? *Al* mercado. ¿De dónde vienes? *Del* mercado.')),
        ex: [
          t('Vado *al* mercato con mia madre.', 'Ich gehe mit meiner Mutter *auf den* Markt.', 'Voy *al* mercado con mi madre.'),
          t('Il pesce è già *nella* pentola.', 'Der Fisch ist schon *im* Topf.', 'El pescado ya está *en la* olla.'),
          L(t('Il sale è *nel* sacchetto *sul* tavolo.', 'Das Salz ist in der Tüte auf dem Tisch.', 'La sal está *en la* bolsa y el pan está *en la* mesa.'), t('Il sale è nel sacchetto sul tavolo.', 'Das Salz ist *in der* Tüte *auf dem* Tisch.', 'La sal está *en la* bolsa y el pan está *en la* mesa.'), t('Il sale è *nel* sacchetto *sul* tavolo.', 'Das Salz ist in der Tüte, und das Brot ist auf dem Tisch.', 'La sal está *en la* bolsa y el pan está *en la* mesa.'))] },
      { type: 'check', who: 'frutt',
        line: t('Scusa, dov\'è il pesce?', 'Entschuldigung, wo ist der Fisch?', 'Perdona, ¿dónde está el pescado?'),
        options: [
          { ok: true, t: t('Il pesce è sul tavolo.', 'Der Fisch liegt auf dem Tisch.', 'El pescado está en la mesa.'), re: good('Grazie, adesso lo vedo!', 'Danke, jetzt sehe ich ihn!', '¡Gracias, ahora lo veo!') },
          { t: bad(t('Il pesce è sul tavolo.', 'Der Fisch liegt auf dem Tisch.', 'El pescado está en la mesa.'), 'Il pesce è al tavolo.', 'Der Fisch liegt auf den Tisch.', 'El pescado está a la mesa.'), re: fix('sul tavolo', 'auf dem Tisch', 'en la mesa') },
          { t: bad(t('Il pesce è sul tavolo.', 'Der Fisch liegt auf dem Tisch.', 'El pescado está en la mesa.'), 'Il pesce è su il tavolo.', 'Der Fisch liegt auf der Tisch.', 'El pescado está de la mesa.'), re: fix('sul tavolo', 'auf dem Tisch', 'en la mesa') }],
        why: L(
          t('*Su* + *il* diventa una parola sola: *sul*.', '*Su* + *il* wird ein einziges Wort: *sul*.', '*Su* + *il* se convierte en una palabra: *sul*.'),
          t('Alla domanda «dove?» *der* diventa *dem*: auf *dem* Tisch.', 'Auf die Frage „wo?“ wird *der* zu *dem*: auf *dem* Tisch.', 'A la pregunta «¿dónde?», *der* Tisch pasa a *dem* Tisch.'),
          t('Per dire dove si trova una cosa usi *en*.', 'Wenn du sagst, wo etwas ist, nimmst du *en*.', 'Para decir dónde está una cosa usas *en*.')) }
    ]
  };

  // ================================================================= 19 Delimara: the lighthouse is dark, the keeper needs a battery
  E.delimara = {
    title: t('Il faro è spento', 'Der Leuchtturm ist aus', 'El faro está apagado'),
    set: 'cliffs', time: 'dusk', tone: 'sad',
    words: ['il faro', "l'orizzonte", 'la nave', 'la costa', "l'onda"],
    pics: { 'il faro': '🗼', "l'orizzonte": '🌅', 'la nave': '🚢', 'la costa': '🏖️', "l'onda": '🌊' },
    shots: [
      W('ews', 'low', 'push', 'one weak light, far off', { vista: 'place', d: 4, weather: 'dust', score: 'grief', chars: [R(-0.6, 'neutral', 0.3, { look: 'right', behind: true })], 'in': J('look', 'lantern', 0.76, 0.35, 0.06, 'still', '#fff6dc', 'lens_turns') }),
      W('ws', 'eye', 'track', 'riding along the edge', { vista: 'place', sfx: 'radio', chars: [], props: [bike(-0.5, -0.05)],
        voice: true, who: 'rider', line: t('Buonasera! Perché il faro è spento? Stanotte vogliamo andare a Gozo.', 'Guten Abend! Warum ist denn der Leuchtturm aus? Wir wollen heute Nacht nach Gozo fahren.', '¡Buenas tardes! ¿Por qué está apagado el faro? Esta noche queremos ir a Gozo.') }),
      N('medium', 'ms', 'low', 'static', 'an old man, one lantern', { time: 'dusk', chars: [C('faro', 0.2, 'sad', 0.5, { pose: 'hold', look: 'left' })], props: [{ id: 'lantern', by: 'faro' }],
        who: 'faro', line: t('Lo accenderei volentieri, ma la batteria è scarica e quassù non ne trovo una nuova.', 'Ich würde ihn gern einschalten, aber die Batterie ist leer, und hier oben bekomme ich keine neue.', 'Lo encendería con gusto, pero la batería está descargada y aquí arriba no encuentro otra.') }),
      W('ews', 'high', 'static', 'a ship lost in the dark', { voice: true, set: 'mare', time: 'dusk', weather: 'fog', score: 'dread', chars: [], props: [{ id: 'ship', x: 0.2, y: 0.2, s: 2, on: 1, go: { x: 0.35 } }],
        who: 'faro', line: t('Senza faro le navi non vedono la costa. È molto pericoloso.', 'Ohne Licht sehen die Schiffe die Küste nicht, und das ist sehr gefährlich.', 'Sin faro los barcos no ven la costa, y eso es muy peligroso.') }),
      N('close', 'cu', 'eye', 'push', 'a good idea', { expr: 'happy', k: 0.4, score: 'home', chars: [R(-0.12, 'happy', 0.4, { look: 'right' })],
        who: 'rider', line: t('Io ho una batteria di riserva. Potrei portargliela: basterebbe per il faro?', 'Ich habe noch eine Ersatzbatterie. Die könnte ich Ihnen bringen. Würde die reichen?', 'Tengo una batería de repuesto. Podría llevársela. ¿Bastaría para el faro?') }),
      W('ws', 'low', 'static', 'he waves the lantern up there', { time: 'dusk', chars: [C('faro', 0.35, 'happy', 0.5, { pose: 'wave', look: 'left' })], props: [{ id: 'lantern', x: 0.6, y: 0.3 }],
        who: 'faro', line: t('Certo che basterebbe! Vada piano però, il vento sulla costa è fortissimo.', 'Ja, die würde reichen! Fahren Sie aber langsam, der Wind an der Küste ist sehr stark.', '¡Claro que bastaría! Vaya despacio, el viento en la costa es muy fuerte.') }),
      N('insert', 'cu', 'ground', 'static', 'battery strapped on', { frame: 'insert', d: 1.4, prop: 'battery', sfx: 'clank' }),
      W('ews', 'low', 'pan', 'tiny rider, black tower, huge sky', { vista: 'place', time: 'night', weather: 'dust', score: 'wonder', chars: [], props: [bike(-0.7, -0.3)],
        voice: true, who: 'rider', line: t('Stia tranquillo, tra poco sono da Lei!', 'Keine Sorge, ich bin gleich bei Ihnen!', '¡No se preocupe, enseguida estoy con usted!') }),
      // ---- lesson
      { type: 'words', who: 'faro' },
      { type: 'rule', who: 'faro',
        rule: L(
          t('Quando chiedi con gentilezza o parli di un desiderio, dici *vorrei*, *potresti* o *mi piacerebbe*.', 'Wenn du höflich fragst oder dir etwas wünschst, sagst du *vorrei*, *potresti* oder *mi piacerebbe*.', 'Cuando pides algo con amabilidad o deseas algo, dices *vorrei*, *potresti* o *mi piacerebbe*.'),
          t('Con *möchte*, *kann* e *muss* il secondo verbo va alla fine: Ich *möchte* das Meer *sehen*.', 'Bei *möchte*, *kann* und *muss* steht das zweite Verb am Ende: Ich *möchte* das Meer *sehen*.', 'Con *möchte*, *kann* y *muss* el segundo verbo va al final: Ich *möchte* das Meer *sehen*.'),
          t('Con *me gusta* dici che cosa ti piace, con *me gustaría* che cosa vorresti fare.', 'Mit *me gusta* sagst du, was du magst, mit *me gustaría*, was du gern tun würdest.', 'Con *me gusta* dices lo que te gusta, con *me gustaría* lo que quieres hacer.')),
        ex: [
          t('*Vorrei* vedere il faro.', 'Ich *möchte* den Leuchtturm *sehen*.', '*Me gustaría* ver el faro.'),
          L(t('*Potresti* aspettare? La nave è in ritardo.', 'Könntest du warten? Das Schiff hat Verspätung.', '¿Podrías esperar? El barco llega tarde.'), t('Puoi aspettare? La nave è in ritardo.', '*Kannst* du bitte *warten*? Das Schiff hat Verspätung.', '¿Puedes esperar? El barco llega tarde.'), t('Mi piace la nave bianca.', 'Mir gefällt das weiße Schiff.', '*Me gusta* el barco blanco.')),
          L(t('*Mi piacerebbe* stare qui e guardare le onde all\'orizzonte.', 'Ich würde gern hierbleiben und die Wellen am Horizont anschauen.', 'Me gustaría quedarme aquí y mirar las olas en el horizonte.'), t('Devo guardare l\'orizzonte.', 'Ich *muss* den Horizont *beobachten*.', 'Tengo que mirar el horizonte.'), t('Mi piacciono le onde e l\'orizzonte.', 'Ich mag die Wellen und den Horizont.', '*Me gustan* las olas y el horizonte.'))] },
      { type: 'check', who: 'faro',
        line: t('Che cosa ti piacerebbe fare domani?', 'Was möchtest du morgen gern machen?', '¿Qué te gustaría hacer mañana?'),
        options: [
          { ok: true, t: t('Vorrei andare al mare.', 'Ich möchte ans Meer fahren.', 'Me gustaría ir al mar.'), re: good('Bella idea, vengo anch\'io!', 'Schöne Idee, da komme ich mit!', '¡Buena idea, voy contigo!') },
          { t: bad(t('Vorrei andare al mare.', 'Ich möchte ans Meer fahren.', 'Me gustaría ir al mar.'), 'Volerei andare al mare.', 'Ich möchte fahren ans Meer.', 'Yo gustaría ir al mar.'), re: fix('vorrei', 'ich möchte ans Meer fahren', 'me gustaría') },
          { t: bad(t('Vorrei andare al mare.', 'Ich möchte ans Meer fahren.', 'Me gustaría ir al mar.'), 'Vorrei vado al mare.', 'Ich möchte ans Meer fahre.', 'Me gustaría voy al mar.'), re: fix('vorrei andare', 'ich möchte … fahren', 'me gustaría ir') }],
        why: L(
          t('*Volere* diventa *vorrei*, e dopo viene l\'infinito: *andare*.', 'Aus *volere* wird *vorrei*, und danach kommt die Grundform: *andare*.', '*Volere* pasa a *vorrei*, y después va el infinitivo: *andare*.'),
          t('Dopo *möchte* il secondo verbo va alla fine e resta all\'infinito: *fahren*.', 'Nach *möchte* steht das zweite Verb am Ende, in der Grundform: *fahren*.', 'Después de *möchte* el segundo verbo va al final, en infinitivo: *fahren*.'),
          t('Si dice sempre *me gustaría* e poi l\'infinito: *ir*.', 'Man sagt immer *me gustaría* und dann die Grundform: *ir*.', 'Siempre se dice *me gustaría* y luego el infinitivo: *ir*.')) }
    ]
  };

  // ================================================================= 20 Hal Far (boss: storm witch): nobody listens to her weather report
  E.hal_far = {
    title: t('La Strega della tempesta', 'Die Sturmhexe', 'La bruja de la tormenta'),
    set: 'storm', time: 'storm', tone: 'triumph',
    words: ['volare', 'scappare', 'la sfida', 'la trappola', 'cadere'],
    pics: { volare: '🪂', scappare: '🏃', 'la sfida': 'glove', 'la trappola': '🪤', cadere: '🍂' },
    shots: [
      W('ews', 'ground', 'static', 'a storm as tall as the sky', { vista: 'storm', d: 4, weather: 'dust', score: 'dread', hit: 'boom', chars: [], props: [bike(-0.85, -0.55)] }),
      W('ws', 'low', 'track', 'against the wind on the runway', { vista: 'dunes', set: 'strada', time: 'storm', weather: 'dust', fx: 'dust', sfx: 'radio', chars: [], props: [bike(-0.45, -0.1)],
        voice: true, who: 'guze', line: t('Campione, il faro funziona! Adesso ci ferma solo la tempesta della Strega di Ħal Far.', 'Champion, der Leuchtturm geht wieder! Jetzt hält uns nur noch der Sturm der Hexe von Ħal Far auf.', 'Campeón, ¡el faro funciona! Ahora solo nos frena la tormenta de la bruja de Ħal Far.') }),
      W('ws', 'high', 'static', 'he shouts into the sky', { weather: 'dust', chars: [R(-0.3, 'determined', 0.5, { look: 'up' })], props: [{ id: 'bike', x: -0.6 }],
        who: 'rider', line: t('Allora parlo con lei. Ehi, Strega, mi senti? Perché fai questa tempesta?', 'Dann rede ich mit ihr. Hallo, Hexe, hörst du mich? Warum machst du so einen Sturm?', 'Entonces hablo con ella. ¡Eh, bruja! ¿Me oyes? ¿Por qué haces esta tormenta?') }),
      N('medium', 'cowboy', 'low', 'push', 'she stands in the wind', { score: 'mystery', weather: 'dust', chars: [C('strega', 0.2, 'angry', 0.5, { pose: 'hips', look: 'left' })],
        who: 'strega', line: t('Perché nessuno ascolta le mie previsioni del tempo! Ogni sera parlo alla radio, e tutti la spengono.', 'Weil keiner meinen Wetterbericht hört! Jeden Abend rede ich im Radio, und alle schalten ab.', '¡Porque nadie escucha mi pronóstico del tiempo! Cada noche hablo por la radio y todos la apagan.') }),
      N('close', 'cu', 'eye', 'static', 'he means it', { expr: 'listen', k: 0.4, chars: [R(-0.12, 'listen', 0.4, { look: 'right' })],
        who: 'rider', line: t('Mi dispiace davvero. Da oggi ti ascolto io, te lo prometto.', 'Das tut mir wirklich leid. Ab heute höre ich dir zu, das verspreche ich dir.', 'Lo siento de verdad. Desde hoy te escucho yo, te lo prometo.') }),
      W('ews', 'low', 'tiltup', 'she is as big as the storm', { voice: true, vista: 'storm', set: 'desert', time: 'storm', weather: 'lightning', hit: 'boom', score: 'march', chars: [R(-0.7, 'worried', 0.4, { look: 'up', behind: true })],
        who: 'strega', line: t('Lo dicono tutti! Penso che tu abbia paura. Se resisti alla mia tempesta, ti credo.', 'Das sagen alle! Ich glaube, du hast Angst. Wenn du meinen Sturm aushältst, glaube ich dir.', '¡Eso dicen todos! Creo que tienes miedo. Si aguantas mi tormenta, te creeré.') }),
      N('insert', 'ecu', 'eye', 'static', 'goggles down', { frame: 'insert', d: 1.2, prop: 'helmet' }),
      W('ews', 'aerial', 'pull', 'one dot rides into the wall of sand', { vista: 'storm', weather: 'dust', score: 'chase', chars: [], props: [bike(-0.5, -0.2)],
        voice: true, who: 'rider', line: t('Va bene, accetto la sfida! Se vinco, però, fai partire le barche.', 'Gut, abgemacht! Wenn ich das schaffe, lässt du aber die Boote fahren.', '¡De acuerdo, acepto el reto! Si gano, dejas salir los barcos.'), out: J('sound', 'prop:bike', 0.2, 0.8, 0.12, 'still', '#6a4a30', 'mic_on') }),
      // ---- lesson
      { type: 'words', who: 'strega' },
      { type: 'rule', who: 'strega',
        rule: L(
          t('Dopo *penso che* e *voglio che* il verbo cambia: è → *sia*, ha → *abbia*, viene → *venga*.', 'Nach *penso che* und *voglio che* ändert sich das Verb: è → *sia*, ha → *abbia*, viene → *venga*.', 'Después de *penso che* y *voglio che* cambia el verbo: è → *sia*, ha → *abbia*, viene → *venga*.'),
          t('Dopo *mit*, *bei*, *von* e *aus* l\'articolo cambia: der → *dem*, die → *der*, das → *dem*.', 'Nach *mit*, *bei*, *von* und *aus* ändert sich der Artikel: der → *dem*, die → *der*, das → *dem*.', 'Después de *mit*, *bei*, *von* y *aus* cambia el artículo: der → *dem*, die → *der*, das → *dem*.'),
          t('Dopo *quiero que* e *espero que* il verbo cambia: es → *sea*, tiene → *tenga*, viene → *venga*.', 'Nach *quiero que* und *espero que* ändert sich das Verb: es → *sea*, tiene → *tenga*, viene → *venga*.', 'Después de *quiero que* y *espero que* cambia el verbo: es → *sea*, tiene → *tenga*, viene → *venga*.')),
        ex: [
          L(t('Penso che *sia* una trappola: scappiamo!', 'Ich glaube, das ist eine Falle. Lass uns abhauen!', 'Creo que es una trampa. ¡Vámonos!'), t('Il topo scappa con il formaggio dalla trappola.', 'Die Maus läuft mit *dem* Käse aus *der* Falle.', 'El ratón escapa con el queso de la trampa.'), t('Non voglio che tu cada nella trappola.', 'Ich will nicht, dass du in die Falle gehst.', 'No quiero que *caigas* en la trampa.')),
          L(t('Voglio che tu *vinca* la sfida.', 'Ich will, dass du das Duell gewinnst.', 'Quiero que ganes el reto.'), t('Dopo la sfida parlo con la Strega.', 'Nach *dem* Wettkampf rede ich mit *der* Hexe.', 'Después del reto hablo con la bruja.'), t('Voglio che tu vinca la sfida.', 'Ich will, dass du das Duell gewinnst.', 'Quiero que *ganes* el reto.')),
          L(t('Spero che la bici *voli* e non *cada*.', 'Ich hoffe, dass das Fahrrad fliegt und nicht hinfällt.', 'Espero que la bici vuele y no se caiga.'), t('Con la bici si può volare, ma anche cadere.', 'Mit *dem* Fahrrad kann man fliegen, aber auch hinfallen.', 'Con la bici se puede volar, pero también caer.'), t('Spero che la bici voli e non cada.', 'Ich hoffe, dass das Fahrrad fliegt und nicht hinfällt.', 'Espero que la bici *vuele* y no se *caiga*.'))] },
      { type: 'check', who: 'strega',
        line: L(t('Che cosa pensi del tempo di oggi?', 'Wie findest du das Wetter heute?', '¿Qué te parece el tiempo de hoy?'), t('Con che cosa vai al lavoro?', 'Womit fährst du zur Arbeit?', '¿En qué vas al trabajo?'), t('Che cosa speri per domani?', 'Was hoffst du für morgen?', '¿Qué esperas para mañana?')),
        options: [
          { ok: true, t: L(t('Penso che sia troppo ventoso.', 'Ich finde, es ist zu windig.', 'Creo que hace demasiado viento.'), t('Ci vado con la bici.', 'Ich fahre mit dem Fahrrad.', 'Voy en bici.'), t('Spero che ci sia il sole.', 'Ich hoffe, dass die Sonne scheint.', 'Espero que haga sol.')), re: good('Sono d\'accordo con te!', 'Das sehe ich genauso!', '¡Estoy de acuerdo contigo!') },
          { t: L(t('Penso che è troppo ventoso.', 'Ich finde, es ist zu windig.', 'Creo que hace demasiado viento.'), t('Ci vado con la bici.', 'Ich fahre mit das Fahrrad.', 'Voy en bici.'), t('Spero che ci sia il sole.', 'Ich hoffe, dass die Sonne scheint.', 'Espero que hace sol.')), re: fix('penso che sia', 'mit dem Fahrrad', 'espero que haga') },
          { t: L(t('Penso che essere troppo ventoso.', 'Ich finde, es ist zu windig.', 'Creo que hace demasiado viento.'), t('Ci vado con la bici.', 'Ich fahre mit der Fahrrad.', 'Voy en bici.'), t('Spero che ci sia il sole.', 'Ich hoffe, dass die Sonne scheint.', 'Espero que hacer sol.')), re: fix('penso che sia', 'mit dem Fahrrad', 'espero que haga') }],
        why: L(
          t('Dopo *penso che* non dici *è*, ma *sia*.', 'Nach *penso che* sagst du nicht *è*, sondern *sia*.', 'Después de *penso che* no dices *è*, sino *sia*.'),
          t('*Mit* vuole sempre il dativo: das Fahrrad → mit *dem* Fahrrad.', 'Nach *mit* steht immer der Dativ: das Fahrrad → mit *dem* Fahrrad.', '*Mit* siempre lleva dativo: das Fahrrad → mit *dem* Fahrrad.'),
          t('Dopo *espero que* non dici *hace*, ma *haga*.', 'Nach *espero que* sagst du nicht *hace*, sondern *haga*.', 'Después de *espero que* no dices *hace*, sino *haga*.')) }
    ]
  };

  // ================================================================= 21 Cirkewwa: the ferry has gone, so jump after it; the captain of that night
  E.cirkewwa = {
    title: t('Il salto sul traghetto', 'Der Sprung auf die Fähre', 'El salto al ferry'),
    set: 'coast', time: 'night', tone: 'sad',
    words: ['il traghetto', 'il biglietto', 'partire', 'arrivare', 'la partenza'],
    pics: { 'il traghetto': '⛴️', 'il biglietto': 'ticket', partire: '🛫', arrivare: '🏁', 'la partenza': 'clock' },
    shots: [
      W('ews', 'low', 'push', 'the ferry leaves without him', { d: 4, vista: 'ramp', weather: 'rain', score: 'wonder', chars: [], ride: { from: -0.85, to: -0.5 }, props: [{ id: 'ferry', x: 0.45, y: 0.13, s: 0.8, on: 1, go: { x: 0.65 } }] }),
      W('ws', 'eye', 'static', 'too late on the empty quay', { sfx: 'radio', chars: [R(-0.35, 'worried', 0.5, { look: 'right' })], props: [{ id: 'bike', x: -0.65 }],
        who: 'rider', line: t('Ġużè, la barca del pescatore si è rotta nella tempesta, e ho perso anche il traghetto per Gozo!', 'Ġużè, das Boot vom Fischer ist im Sturm kaputtgegangen, und die Fähre nach Gozo habe ich auch verpasst!', '¡Ġużè, la barca del pescador se ha roto con la tormenta y he perdido el ferry a Gozo!') }),
      N('split', 'mcu', 'eye', 'static', 'an idea over the radio', { otherTime: 'night', radio: true, sfx: 'radio', set: 'officina', otherSet: 'coast', other: 'rider', otherExpr: 'shocked', expr: 'happy', k: 0.5,
        who: 'guze', line: t('Allora saltaci sopra! In fondo al molo c\'è una rampa.', 'Dann spring doch einfach drauf! Am Ende vom Kai steht eine Rampe.', '¡Entonces salta a bordo! Al final del muelle hay una rampa.'), who2: 'rider', line2: t('Saltare su un traghetto? Stai scherzando!', 'Auf eine Fähre springen? Das ist doch nicht dein Ernst!', '¿Saltar a un ferry? ¡Estás de broma!') }),
      N('insert', 'cu', 'eye', 'static', 'his old ticket', { frame: 'insert', prop: 'ticket', score: 'grief',
        who: 'rider', line: t('Sai, sono arrivato a Malta proprio con un traghetto così, la notte del blackout.', 'Weißt du, mit so einer Fähre bin ich nach Malta gekommen, in der Nacht, als der Strom ausfiel.', '¿Sabes? Llegué a Malta en un ferry como ese, la noche del apagón.') }),
      W('ews', 'high', 'drone', 'that night: one ship, giant waves', { voice: true, vista: 'sea', set: 'mare', time: 'storm', weather: 'lightning', hit: 'boom', score: 'dread', chars: [], props: [{ id: 'ferry', x: -0.1, y: 0.08, s: 2, on: 1 }],
        who: 'rider', line: t('C\'era una tempesta terribile, ma il capitano ha salvato tutti: eravamo in trecento.', 'Es war ein furchtbarer Sturm, aber der Kapitän hat uns alle gerettet. Wir waren dreihundert Leute.', 'Había una tormenta terrible, pero el capitán nos salvó a todos. Éramos trescientas personas.') }),
      W('ws', 'high', 'static', 'alone by the dark water', { voice: true, score: 'home', sfx: 'radio', chars: [R(-0.2, 'sad', 0.3, { look: 'right' })],
        who: 'guze', line: t('E tu l\'hai ringraziato?', 'Hast du dich denn bei ihm bedankt?', '¿Y le diste las gracias?'), who2: 'rider', line2: t('No, purtroppo no. Se un giorno lo ritrovo, lo farò subito.', 'Nein, leider nicht. Wenn ich ihn eines Tages wiederfinde, hole ich das sofort nach.', 'No, por desgracia no. Si un día lo encuentro, lo haré enseguida.') }),
      W('fs', 'ground', 'track', 'low beside him, full throttle', { d: 1.4, vista: 'dunes', weather: 'rain', shake: 0.3, chars: [], ride: 1, score: 'chase' }),
      W('ws', 'low', 'drone', 'the bike flies over the sea', { set: 'mare', time: 'night', chars: [], props: [bike(-0.7, 0.1, { y: 0.1, rot: -0.25, go: { x: 0.1, y: 0.6, rot: 0 } })],
        voice: true, who: 'rider', line: t('Va bene, ci provo. Incrocia le dita per me!', 'Na gut, ich versuche es. Drück mir die Daumen!', 'Vale, lo intento. ¡Deséame suerte!'), out: J('continue', 'prop:bike', 0.55, 0.38, 0.18, 'right', '#0e2230', 'breath_held') }),
      // ---- lesson
      { type: 'words', who: 'guze' },
      { type: 'rule', who: 'guze',
        rule: L(
          t('Quando parli del futuro, cambia la fine del verbo: *partirò*, *partirai*, *partirà*.', 'Wenn du über die Zukunft sprichst, ändert sich das Ende vom Verb: *partirò*, *partirai*, *partirà*.', 'Cuando hablas del futuro, cambia el final del verbo: *partirò*, *partirai*, *partirà*.'),
          t('Quando parli del futuro, usi *werden*. L\'altro verbo va alla fine: Ich *werde* morgen *fahren*.', 'Wenn du über die Zukunft sprichst, nimmst du *werden*. Das andere Verb steht am Ende: Ich *werde* morgen *fahren*.', 'Cuando hablas del futuro, usas *werden*. El otro verbo va al final: Ich *werde* morgen *fahren*.'),
          t('Quando parli del futuro, usi *ir a* e l\'infinito: *Voy a salir* mañana.', 'Wenn du über die Zukunft sprichst, nimmst du *ir a* und die Grundform: *Voy a salir* mañana.', 'Cuando hablas del futuro, usas *ir a* y el infinitivo: *Voy a salir* mañana.')),
        ex: [
          t('Il traghetto *partirà* alle otto.', 'Die Fähre *wird* um acht Uhr *abfahren*.', 'El ferry *va a salir* a las ocho.'),
          t('Prima della partenza *comprerò* due biglietti.', 'Vor der Abfahrt *werde* ich zwei Fahrkarten *kaufen*.', 'Antes de la salida *voy a comprar* dos billetes.'),
          t('Quando *arriverai* a Gozo?', 'Wann *wirst* du auf Gozo *ankommen*?', '¿Cuándo *vas a llegar* a Gozo?')] },
      { type: 'check', who: 'guze',
        line: t('Che cosa farai domani?', 'Was wirst du morgen machen?', '¿Qué vas a hacer mañana?'),
        options: [
          { ok: true, t: t('Prenderò il traghetto per Gozo.', 'Ich werde die Fähre nach Gozo nehmen.', 'Voy a tomar el ferry a Gozo.'), re: good('Buon viaggio, allora!', 'Dann wünsche ich dir eine gute Reise!', '¡Buen viaje, entonces!') },
          { t: bad(t('Prenderò il traghetto per Gozo.', 'Ich werde die Fähre nach Gozo nehmen.', 'Voy a tomar el ferry a Gozo.'), 'Prenderà il traghetto per Gozo.', 'Ich wird die Fähre nach Gozo nehmen.', 'Voy tomar el ferry a Gozo.'), re: fix('prenderò', 'ich werde … nehmen', 'voy a tomar') },
          { t: bad(t('Prenderò il traghetto per Gozo.', 'Ich werde die Fähre nach Gozo nehmen.', 'Voy a tomar el ferry a Gozo.'), 'Prenderò a il traghetto per Gozo.', 'Ich werde die Fähre nach Gozo genommen.', 'Va a tomar el ferry a Gozo.'), re: fix('prenderò il traghetto', 'ich werde … nehmen', 'voy a tomar') }],
        why: L(
          t('Con *io* il futuro finisce sempre in *-ò*: *prenderò*.', 'Bei *io* endet das Futur immer auf *-ò*: *prenderò*.', 'Con *io* el futuro termina siempre en *-ò*: *prenderò*.'),
          t('Ich *werde*, du *wirst*, er *wird*, e alla fine l\'infinito: *nehmen*.', 'Ich *werde*, du *wirst*, er *wird*, und am Ende die Grundform: *nehmen*.', 'Ich *werde*, du *wirst*, er *wird*, y al final el infinitivo: *nehmen*.'),
          t('Yo *voy*, tú *vas*, él *va*, poi sempre *a* e l\'infinito.', 'Yo *voy*, tú *vas*, él *va*, danach immer *a* und die Grundform.', 'Yo *voy*, tú *vas*, él *va*, y después siempre *a* y el infinitivo.')) }
    ]
  };
  // ================================================================= 22 Comino: a rest, Nonna asks about Mila
  E.comino = {
    title: t('Perché avete litigato?', 'Warum habt ihr euch gestritten?', '¿Por qué discutisteis?'),
    set: 'coast', time: 'day', tone: 'warm',
    words: ['avere paura', 'sorridere', 'piangere', 'il coraggio', 'stanco'],
    pics: { 'avere paura': '😨', sorridere: '🙂', piangere: '😢', 'il coraggio': '🦁', stanco: '🥱' },
    shots: [
      W('ews', 'aerial', 'drone', 'one bike, a turquoise sea', { d: 4, score: 'wonder', chars: [], props: [bike(0.1, 0.45, { y: 0.6, go: { x: 0.45, y: 0 } })], 'in': J('continue', 'prop:bike', 0.55, 0.38, 0.18, 'right', '#1d9aa6', 'breath_held') }),
      W('ws', 'eye', 'static', 'alone on an empty beach', { voice: true, sfx: 'radio', chars: [R(-0.4, 'tired', 0.4, { pose: 'sit', look: 'right' })], props: [{ id: 'bike', x: -0.75 }],
        who: 'nonna', line: t('Tesoro, sei arrivato bene a Comino?', 'Mein Schatz, bist du gut auf Comino angekommen?', 'Cariño, ¿has llegado bien a Comino?'), who2: 'rider', line2: t('Sì, Nonna. Il traghetto fa una sosta qui, così mi riposo un po\' sulla spiaggia.', 'Ja, Nonna. Die Fähre macht hier Pause, deshalb ruhe ich mich kurz am Strand aus.', 'Sí, Nonna. El ferry hace una parada aquí, así que descanso un poco en la playa.') }),
      N('split', 'mcu', 'eye', 'static', 'she asks carefully', { otherTime: 'day', radio: true, sfx: 'radio', set: 'cucina', otherSet: 'coast', other: 'rider', otherExpr: 'sad', expr: 'care', k: 0.5, score: 'home',
        who: 'nonna', line: t('Posso chiederti una cosa? Perché avete litigato, tu e tua sorella?', 'Darf ich dich etwas fragen? Warum hast du dich eigentlich mit deiner Schwester gestritten?', '¿Puedo preguntarte algo? ¿Por qué discutisteis tu hermana y tú?') }),
      N('insert', 'cu', 'eye', 'push', 'the photo of his sister', { frame: 'insert', prop: 'photo',
        who: 'rider', line: t('Avevo promesso a Mila di andare a trovarla, ma poi ho sempre rimandato.', 'Ich hatte Mila versprochen, sie zu besuchen, aber dann habe ich es immer wieder verschoben.', 'Le había prometido a Mila ir a verla, pero siempre lo dejaba para después.') }),
      W('ews', 'low', 'static', 'tiny figure, endless sea', { vista: 'place', time: 'golden', score: 'grief', chars: [R(-0.55, 'sad', 0.5, { look: 'right', behind: true })],
        who: 'rider', line: t('Lei piangeva, e io mi sono pure arrabbiato, invece di chiederle scusa.', 'Sie hat geweint, und ich bin auch noch wütend geworden, statt mich zu entschuldigen.', 'Ella lloraba y yo encima me enfadé, en vez de pedirle perdón.') }),
      W('ws', 'eye', 'static', 'her voice over the water', { voice: true, time: 'golden', sfx: 'radio', score: 'home', chars: [R(-0.35, 'listen', 0.4, { look: 'right' })], props: [{ id: 'radio', x: -0.05, y: 0 }],
        who: 'nonna', line: t('Capita a tutti di sbagliare. Chiamala appena il telefono funziona, e chiedile scusa!', 'Jeder macht mal einen Fehler. Ruf sie an, sobald das Telefon wieder geht, und entschuldige dich!', 'Todos nos equivocamos alguna vez. ¡Llámala en cuanto funcione el teléfono y pídele perdón!') }),
      N('close', 'cu', 'eye', 'static', 'he smiles again', { time: 'golden', expr: 'happy', k: 0.4, chars: [R(-0.12, 'happy', 0.4, { look: 'right' })],
        who: 'rider', line: t('Hai ragione, lo farò. Grazie, Nonna, adesso mi sento meglio.', 'Du hast recht, das mache ich. Danke, Nonna, jetzt geht es mir besser.', 'Tienes razón, lo haré. Gracias, Nonna, ahora me siento mejor.') }),
      W('ews', 'low', 'pan', 'Gozo and its fort across the channel', { vista: 'ramp', time: 'golden', score: 'march', chars: [R(-0.6, 'determined', 0.4, { look: 'right' })],
        who: 'rider', line: t('Guarda, laggiù si vede già Gozo! Il mio traghetto riparte tra poco.', 'Da drüben sieht man ja schon Gozo! Meine Fähre fährt gleich weiter.', '¡Mira, allí ya se ve Gozo! Mi ferry sale enseguida.'), out: J('look', 'who:rider', 0.44, 0.45, 0.4, 'still', null, 'polite_cough', 'tower') }),
      // ---- lesson
      { type: 'words', who: 'nonna' },
      { type: 'rule', who: 'nonna',
        rule: L(
          t('Per dire a un amico di non fare una cosa, usi *non* e l\'infinito: *non piangere!*', 'Wenn ein Freund etwas nicht tun soll, nimmst du *non* und die Grundform: *non piangere!*', 'Para decirle a un amigo que no haga algo, usas *non* y el infinitivo: *non piangere!*'),
          t('Per dire a un amico che cosa fare, togli «du» e «-st»: du kommst → *komm!*', 'Wenn du einem Freund sagst, was er tun soll, fallen „du“ und „-st“ weg: du kommst → *komm!*', 'Para decirle a un amigo qué hacer, quitas «du» y «-st»: du kommst → *komm!*'),
          t('Per dire a un amico di non fare una cosa, il verbo cambia: lloras → *¡no llores!*', 'Wenn ein Freund etwas nicht tun soll, ändert sich das Verb: lloras → *¡no llores!*', 'Para decirle a un amigo que no haga algo, el verbo cambia: lloras → *¡no llores!*')),
        ex: [
          t('*Non piangere*, *sorridi*!', '*Wein* nicht, *lächle* doch mal!', '*No llores*, ¡*sonríe*!'),
          t('*Non avere* paura, *abbi* coraggio!', '*Hab* keine Angst, *sei* mutig!', '*No tengas* miedo, ¡*ten* valor!'),
          t('Sei stanco? Allora *va\'* a dormire.', 'Bist du müde? Dann *geh* schlafen.', '¿Estás cansado? Entonces *vete* a dormir.')] },
      { type: 'check', who: 'nonna',
        line: t('Un\'amica ha paura del buio. Che cosa le dici?', 'Eine Freundin hat Angst im Dunkeln. Was sagst du zu ihr?', 'Una amiga tiene miedo a la oscuridad. ¿Qué le dices?'),
        options: [
          { ok: true, t: t('Non avere paura, sono qui.', 'Hab keine Angst, ich bin da.', 'No tengas miedo, estoy aquí.'), re: good('Che carino, così si calma di sicuro.', 'Das ist lieb von dir, so beruhigt sie sich bestimmt.', 'Qué amable, así seguro que se calma.') },
          { t: bad(t('Non avere paura, sono qui.', 'Hab keine Angst, ich bin da.', 'No tengas miedo, estoy aquí.'), 'Non hai paura, sono qui.', 'Hast keine Angst, ich bin da.', 'No tienes miedo, estoy aquí.'), re: fix('non avere paura', 'hab keine Angst', 'no tengas miedo') },
          { t: bad(t('Non avere paura, sono qui.', 'Hab keine Angst, ich bin da.', 'No tengas miedo, estoy aquí.'), 'Non abbi paura, sono qui.', 'Haben keine Angst, ich bin da.', 'No ten miedo, estoy aquí.'), re: fix('non avere paura', 'hab keine Angst', 'no tengas miedo') }],
        why: L(
          t('Con «tu» e *non* il verbo resta all\'infinito: *non avere*.', 'Bei „tu“ und *non* bleibt das Verb in der Grundform: *non avere*.', 'Con «tu» y *non* el verbo queda en infinitivo: *non avere*.'),
          t('Du *hast* → *hab!* Senza «du» e senza «-st».', 'Du *hast* → *hab!* Ohne „du“ und ohne „-st“.', 'Du *hast* → *hab!* Sin «du» y sin «-st».'),
          t('Con *no* si usa il congiuntivo: *ten* → *no tengas*.', 'Mit *no* nimmt man den Subjuntivo: *ten* → *no tengas*.', 'Con *no* se usa el subjuntivo: *ten* → *no tengas*.')) }
    ]
  };

  // ================================================================= 23 Chambray: through the corsairs' fort with a group of tourists
  E.chambray = {
    title: t('Visita guidata', 'Eine Führung durch das Fort', 'Visita guiada'),
    set: 'harbour', time: 'golden', tone: 'funny', cast: { corsaro2: CORSARO2, corsaro3: CORSARO3 },
    words: ['il ponte', 'la galleria', "l'uscita", 'attraversare', 'la scorciatoia'],
    pics: { 'il ponte': '🌉', 'la galleria': '🚇', "l'uscita": '🚪', attraversare: '🚸', 'la scorciatoia': 'map' },
    shots: [
      W('ews', 'low', 'tiltup', 'a fortress as big as a mountain', { d: 4, vista: 'place', time: 'golden', weather: 'dust', score: 'march', chars: [], props: [bike(-0.85, -0.6)], 'in': J('look', 'tower', 0.74, 0.45, 0.3, 'still', '#b59a6c', 'polite_cough') }),
      W('ws', 'eye', 'static', 'a knight with a little flag', { chars: [C('cavaliere', 0.35, 'proud', 0.5, { pose: 'wave', look: 'left' }), R(-0.5, 'happy', 0.4, { look: 'cavaliere' })], props: [{ id: 'flag', by: 'cavaliere', hand: 'f', dy: -0.5, x: 0.5, y: 0.9 }],
        who: 'rider', line: t('Ma Lei è il Cavaliere Nero di Birgu! Che cosa ci fa qui a Gozo?', 'Sie sind doch der Schwarze Ritter aus Birgu! Was machen Sie denn hier auf Gozo?', '¡Usted es el Caballero Negro de Birgu! ¿Qué hace aquí en Gozo?') }),
      N('medium', 'cowboy', 'low', 'static', 'very pleased with himself', { score: 'comic', chars: [C('cavaliere', 0.2, 'happy', 0.5, { pose: 'hips', look: 'left' })],
        who: 'cavaliere', line: t('Adesso porto i turisti a visitare il forte. È molto più divertente che combattere!', 'Ich führe jetzt Touristen durch das Fort. Das macht viel mehr Spaß als Kämpfen!', 'Ahora les enseño el fuerte a los turistas. ¡Es mucho más divertido que luchar!') }),
      W('ws', 'high', 'static', 'corsairs at the gate', { score: 'mystery', chars: [C('corsaro2', 0.45, 'neutral', 0.3, { pose: 'crossed', look: 'left' }), C('corsaro3', 0.7, 'tired', 0.4, { look: 'left' }), R(-0.6, 'worried', 0.4, { look: 'right' })],
        who: 'rider', line: t('Devo attraversare il forte, ma all\'ingresso ci sono i Corsari. Mi può aiutare?', 'Ich muss durch das Fort, aber am Eingang stehen Korsaren. Können Sie mir helfen?', 'Tengo que atravesar el fuerte, pero en la entrada hay corsarios. ¿Puede ayudarme?') }),
      N('two', 'mws', 'eye', 'static', 'one more tourist', { chars: [C('cavaliere', 0.3, 'wink', 0.5, { pose: 'reach', look: 'rider' }), R(-0.3, 'happy', 0.3, { pose: 'hold', look: 'cavaliere' })], props: [{ id: 'flag', by: 'rider' }],
        who: 'cavaliere', line: t('Certo! Prenda questa bandierina e si metta in fila con gli altri.', 'Natürlich! Nehmen Sie dieses Fähnchen und stellen Sie sich einfach zu den anderen.', '¡Claro! Tome esta banderita y póngase en la fila con los demás.') }),
      W('ws', 'low', 'static', 'the corsair looks very closely', { score: 'silence', chars: [C('corsaro2', 0.3, 'doubt', 0.6, { pose: 'point', look: 'rider' }), R(-0.2, 'neutral', 0.3, { look: 'corsaro2' }), C('cavaliere', -0.55, 'proud', 0.4, { look: 'corsaro2' })],
        who: 'corsaro2', line: t('Un momento! Lui non l\'ho già visto da qualche parte?', 'Moment mal! Habe ich den nicht schon mal irgendwo gesehen?', '¡Un momento! ¿A ese no lo he visto ya en algún sitio?'), who2: 'cavaliere', line2: t('No, è un turista. Ci faccia passare, siamo già in ritardo.', 'Nein, das ist ein Tourist. Lassen Sie uns bitte durch, wir sind schon spät dran.', 'No, es un turista. Déjenos pasar, que ya llegamos tarde.') }),
      W('ews', 'aerial', 'crane', 'the road beyond the fort, red coast', { vista: 'dunes', set: 'desert', time: 'golden', weather: 'dust', score: 'triumph', chars: [], props: [bike(-0.6, -0.2)],
        voice: true, who: 'cavaliere', line: t('Vada alla spiaggia di Ramla! Lì hanno visto delle impronte enormi.', 'Fahren Sie zum Strand von Ramla! Dort hat jemand riesige Fußspuren gesehen.', '¡Vaya a la playa de Ramla! Allí han visto unas huellas enormes.') }),
      W('ws', 'eye', 'track', 'lamp of the bike in the dark tunnel', { set: 'cave', time: 'dark', chars: [], props: [bike(-0.7, 0)],
        voice: true, who: 'rider', line: t('Grazie mille! Forse mi portano dal Gran Corsaro.', 'Vielen Dank! Vielleicht führen die mich ja zum Großen Korsaren.', '¡Muchas gracias! Quizá me lleven hasta el Gran Corsario.') }),
      // ---- lesson
      { type: 'words', who: 'cavaliere' },
      { type: 'rule', who: 'cavaliere',
        rule: L(
          t('Per non ripetere una parola usi *lo*, *la*, *li*, *le*, prima del verbo: Il ponte? *Lo* vedo.', 'Damit du ein Wort nicht wiederholst, nimmst du *lo*, *la*, *li*, *le* vor dem Verb: Il ponte? *Lo* vedo.', 'Para no repetir una palabra usas *lo*, *la*, *li*, *le* antes del verbo: Il ponte? *Lo* vedo.'),
          t('Per non ripetere una parola usi *ihn*, *sie*, *es* dopo il verbo: Der Tunnel? Ich sehe *ihn*.', 'Damit du ein Wort nicht wiederholst, nimmst du *ihn*, *sie*, *es*: Der Tunnel? Ich sehe *ihn*.', 'Para no repetir una palabra usas *ihn*, *sie*, *es* después del verbo: Der Tunnel? Ich sehe *ihn*.'),
          t('Per non ripetere una parola usi *lo*, *la*, *los*, *las*, prima del verbo: ¿El puente? *Lo* veo.', 'Damit du ein Wort nicht wiederholst, nimmst du *lo*, *la*, *los*, *las* vor dem Verb: ¿El puente? *Lo* veo.', 'Para no repetir una palabra usas *lo*, *la*, *los*, *las* antes del verbo: ¿El puente? *Lo* veo.')),
        ex: [
          t('Il ponte è vecchio, ma *lo* attraversiamo lo stesso.', 'Die Brücke ist alt, aber wir überqueren *sie* trotzdem.', 'El puente es viejo, pero *lo* cruzamos igual.'),
          t('Dov\'è l\'uscita? Non *la* trovo.', 'Wo ist der Ausgang? Ich finde *ihn* nicht.', '¿Dónde está la salida? No *la* encuentro.'),
          t('Conosci la scorciatoia per la galleria? Sì, *la* conosco.', 'Kennst du die Abkürzung zum Tunnel? Ja, ich kenne *sie*.', '¿Conoces el atajo al túnel? Sí, *lo* conozco.')] },
      { type: 'check', who: 'cavaliere',
        line: t('Conosce già questa galleria?', 'Kennen Sie diesen Tunnel schon?', '¿Conoce ya este túnel?'),
        options: [
          { ok: true, t: t('Sì, la conosco bene.', 'Ja, ich kenne ihn gut.', 'Sí, lo conozco bien.'), re: good('Allora può andare avanti Lei!', 'Dann können Sie ja vorgehen!', '¡Entonces puede ir usted delante!') },
          { t: bad(t('Sì, la conosco bene.', 'Ja, ich kenne ihn gut.', 'Sí, lo conozco bien.'), 'Sì, lo conosco bene.', 'Ja, ich kenne er gut.', 'Sí, la conozco bien.'), re: fix('la conosco', 'ich kenne ihn', 'lo conozco') },
          { t: bad(t('Sì, la conosco bene.', 'Ja, ich kenne ihn gut.', 'Sí, lo conozco bien.'), 'Sì, conosco la bene.', 'Ja, ich kenne sie gut.', 'Sí, conozco lo bien.'), re: fix('la conosco', 'ich kenne ihn', 'lo conozco') }],
        why: L(
          t('*La galleria* è femminile, quindi *la*, e sta prima del verbo.', '*La galleria* ist weiblich, also *la*, und es steht vor dem Verb.', '*La galleria* es femenino, así que *la*, y va antes del verbo.'),
          t('*Der* Tunnel è maschile: *der* diventa *ihn*.', '*Der* Tunnel ist männlich: Aus *der* wird *ihn*.', '*Der* Tunnel es masculino: *der* pasa a *ihn*.'),
          t('*El túnel* è maschile, quindi *lo*, e sta prima del verbo.', '*El túnel* ist männlich, also *lo*, und es steht vor dem Verb.', '*El túnel* es masculino, así que *lo*, y va antes del verbo.')) }
    ]
  };

  // ================================================================= 24 Ramla: footprints in the red sand, a wall of sand on the horizon
  E.ramla = {
    title: t('Impronte nella sabbia rossa', 'Spuren im roten Sand', 'Huellas en la arena roja'),
    set: 'desert', time: 'dusk', tone: 'eerie',
    words: ["l'ora", 'il minuto', "l'anno", 'il tramonto', 'la tempesta'],
    pics: { "l'ora": 'clock', 'il minuto': 'watch', "l'anno": '📅', 'il tramonto': '🌅', 'la tempesta': '⛈️' },
    shots: [
      W('ews', 'low', 'static', 'black silhouette before a red sun', { d: 4.2, vista: 'dunes', sun: 1, sunX: 0.62, sil: 1, weather: 'dust', score: 'wonder', chars: [], props: [bike(-0.65, -0.35)] }),
      W('ws', 'high', 'static', 'a print as large as a pond', { sfx: 'radio', chars: [R(-0.5, 'shocked', 0.4, { look: 'down' })], props: [{ id: 'bike', x: -0.8 }],
        who: 'rider', line: t('Ġużè, ho trovato le impronte! Sono più grandi della mia bici!', 'Ġużè, ich habe die Fußspuren gefunden! Die sind größer als mein Fahrrad!', 'Ġużè, ¡he encontrado las huellas! ¡Son más grandes que mi bici!') }),
      N('split', 'mcu', 'eye', 'static', 'he knows whose they are', { otherTime: 'dusk', radio: true, sfx: 'radio', set: 'officina', otherSet: 'desert', other: 'rider', otherExpr: 'worried', expr: 'thinking', k: 0.5,
        who: 'guze', line: t('Così grandi? Allora è il Gigante di Ġgantija. Fa la guardia al vecchio tempio.', 'So groß? Dann ist das der Riese von Ġgantija. Der bewacht dort den alten Tempel.', '¿Tan grandes? Entonces es el Gigante de Ġgantija. Vigila el templo viejo.') }),
      W('ews', 'aerial', 'drone', 'a line of giant steps to the horizon', { vista: 'dunes', score: 'mystery', chars: [], props: [bike(-0.7, -0.45)],
        voice: true, who: 'rider', line: t('È più pericoloso dei Corsari?', 'Ist der gefährlicher als die Korsaren?', '¿Es más peligroso que los corsarios?'), who2: 'guze', line2: t('È più forte, ma anche più lento. Magari sa dov\'è il Gran Corsaro.', 'Er ist stärker, aber auch langsamer. Vielleicht weiß er, wo der Große Korsar ist.', 'Es más fuerte, pero también más lento. Quizá sepa dónde está el Gran Corsario.') }),
      W('ews', 'high', 'push', 'a dark line on the horizon, it grows', { vista: 'storm', set: 'desert', time: 'golden', sun: 0, weather: 'dust', hit: 'boom', score: 'dread', chars: [R(-0.7, 'scared', 0.4, { look: 'right', behind: true })],
        who: 'rider', line: t('Oh no, arriva una tempesta di sabbia! Il vento cancellerà le impronte!', 'Oh nein, da kommt ein Sandsturm! Der Wind verweht gleich alle Spuren!', '¡Oh, no, viene una tormenta de arena! ¡El viento va a borrar las huellas!') }),
      W('fs', 'ground', 'track', 'low beside him, sand flies', { d: 1.3, vista: 'storm', set: 'desert', time: 'golden', sil: 0.8, weather: 'dust', shake: 0.3, chars: [], ride: 1, score: 'chase' }),
      W('ws', 'ground', 'track', 'racing the storm', { vista: 'storm', set: 'desert', time: 'golden', weather: 'dust', fx: 'dust', sfx: 'radio', chars: [], props: [bike(-0.5, 0.1)],
        voice: true, who: 'guze', line: t('Allora sbrigati! Tra dieci minuti non si vede più niente.', 'Dann beeil dich! In zehn Minuten sieht man gar nichts mehr.', '¡Entonces date prisa! En diez minutos ya no se verá nada.') }),
      W('ews', 'low', 'pull', 'the wall of sand fills the horizon, he is tiny before it', { d: 3.8, vista: 'storm', set: 'desert', time: 'golden', weather: 'dust', sil: 1, score: 'silence', chars: [], ride: { x: -0.08, still: 1 }, out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'late_steps' } }),
      // ---- lesson
      { type: 'words', who: 'guze' },
      { type: 'rule', who: 'guze',
        rule: L(
          t('Quando confronti due cose, usi *più* … *di*: Gozo è *più* piccola *di* Malta.', 'Wenn du zwei Dinge vergleichst, nimmst du *più* … *di*: Gozo è *più* piccola *di* Malta.', 'Cuando comparas dos cosas, usas *più* … *di*: Gozo è *più* piccola *di* Malta.'),
          t('Quando confronti due cose, aggiungi *-er* e dici *als*: Gozo ist klein*er* *als* Malta.', 'Wenn du zwei Dinge vergleichst, hängst du *-er* an und sagst *als*: Gozo ist klein*er* *als* Malta.', 'Cuando comparas dos cosas, añades *-er* y dices *als*: Gozo ist klein*er* *als* Malta.'),
          t('Quando confronti due cose, usi *más* … *que*: Gozo es *más* pequeña *que* Malta.', 'Wenn du zwei Dinge vergleichst, nimmst du *más* … *que*: Gozo es *más* pequeña *que* Malta.', 'Cuando comparas dos cosas, usas *más* … *que*: Gozo es *más* pequeña *que* Malta.')),
        ex: [
          t('Un\'ora è *più* lunga *di* un minuto.', 'Eine Stunde ist *länger als* eine Minute.', 'Una hora es *más* larga *que* un minuto.'),
          t('Il tramonto di oggi è *più* bello *di* quello di ieri.', 'Der Sonnenuntergang heute ist *schöner als* der von gestern.', 'La puesta de sol de hoy es *más* bonita *que* la de ayer.'),
          t('Quest\'anno le tempeste sono *peggiori*.', 'Dieses Jahr sind die Stürme *schlimmer*.', 'Este año las tormentas son *peores*.')] },
      { type: 'check', who: 'guze',
        line: t('Ieri ha piovuto. Com\'è il tempo oggi?', 'Gestern hat es geregnet. Wie ist das Wetter heute?', 'Ayer llovió. ¿Qué tiempo hace hoy?'),
        options: [
          { ok: true, t: t('Oggi è migliore di ieri.', 'Heute ist es besser als gestern.', 'Hoy es mejor que ayer.'), re: good('Per fortuna! Ieri era terribile.', 'Zum Glück! Gestern war es furchtbar.', '¡Menos mal! Ayer fue terrible.') },
          { t: bad(t('Oggi è migliore di ieri.', 'Heute ist es besser als gestern.', 'Hoy es mejor que ayer.'), 'Oggi è più migliore di ieri.', 'Heute ist es mehr gut als gestern.', 'Hoy es más mejor que ayer.'), re: fix('migliore di ieri', 'besser als gestern', 'mejor que ayer') },
          { t: bad(t('Oggi è migliore di ieri.', 'Heute ist es besser als gestern.', 'Hoy es mejor que ayer.'), 'Oggi è migliore che ieri.', 'Heute ist es besser wie gestern.', 'Hoy es mejor de ayer.'), re: fix('migliore di ieri', 'besser als gestern', 'mejor que ayer') }],
        why: L(
          t('*Migliore* vuol già dire «più buono», quindi niente *più*, e dopo viene *di*.', '*Migliore* heißt schon „besser“, also kein *più*, und danach kommt *di*.', '*Migliore* ya significa «mejor», así que sin *più*, y después va *di*.'),
          t('*Gut* diventa *besser*, non «mehr gut». Poi viene *als*, non «wie».', 'Aus *gut* wird *besser*, nicht „mehr gut“. Danach kommt *als*, nicht „wie“.', '*Gut* es irregular: gut, *besser*. Después del comparativo va *als*.'),
          t('*Mejor* è già il comparativo di *bueno*, quindi niente *más*, e dopo viene *que*.', '*Mejor* ist schon der Komparativ von *bueno*, also kein *más*, und danach kommt *que*.', '*Mejor* ya es el comparativo de *bueno*, así que sin *más*, y después va *que*.')) }
    ]
  };
  // ================================================================= 25 Ggantija (boss: giant): he takes the rider for a stone thief
  E.ggantija = {
    title: t('Il guardiano del tempio', 'Der Wächter des Tempels', 'El guardián del templo'),
    set: 'temple', time: 'day', tone: 'funny',
    words: ['il gigante', 'il tempio', 'difendere', 'la leggenda', 'il megalite'],
    pics: { 'il gigante': '🧌', 'il tempio': '🏛️', difendere: '🛡️', 'la leggenda': 'book', 'il megalite': 'stone' },
    shots: [
      W('ews', 'high', 'crane', 'a temple alone in the desert', { d: 4, vista: 'temple', set: 'desert', time: 'dawn', weather: 'dust', score: 'mystery', 'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'late_steps' }, chars: [], props: [bike(-0.6, -0.2)] }),
      W('ews', 'low', 'tiltup', 'stones as tall as houses', { vista: 'temple', time: 'dawn', score: 'wonder', chars: [R(-0.6, 'shocked', 0.3, { look: 'up', behind: true })],
        who: 'rider', line: t('Che pietre enormi! Chissà chi le ha portate fin qui.', 'Sind diese Steine riesig! Wer hat die bloß hierhergebracht?', '¡Qué piedras tan enormes! ¿Quién las habrá traído hasta aquí?') }),
      W('ws', 'low', 'static', 'the giant steps out', { vista: 'place', hit: 'boom', shake: 0.5, score: 'dread', chars: [R(-0.65, 'scared', 0.5, { look: 'right' }), C('gigante', 0.35, 'angry', 0.6, { look: 'left', pose: 'point', s: 1.9 })],
        who: 'gigante', line: t('La mia famiglia! Giù le mani, ladro!', 'Meine Familie! Finger weg, du Dieb!', '¡Mi familia! ¡Quita las manos, ladrón!') }),
      N('medium', 'ms', 'high', 'static', 'very small, hands up', { chars: [R(-0.2, 'worried', 0.5, { pose: 'up', look: 'up' })],
        who: 'rider', line: t('Aspetta, non voglio rubare niente! Cerco solo il Gran Corsaro.', 'Warte, ich will gar nichts klauen! Ich suche nur den Großen Korsaren.', '¡Espera, no quiero robar nada! Solo busco al Gran Corsario.') }),
      N('medium', 'cowboy', 'low', 'static', 'he remembers', { score: 'grief', chars: [C('gigante', 0.2, 'sad', 0.5, { look: 'left' })],
        who: 'gigante', line: t('Dicevano tutti così. Poi, di notte, tornavano e portavano via le mie pietre.', 'Das haben sie früher alle gesagt. Nachts kamen sie dann wieder und haben meine Steine mitgenommen.', 'Eso decían todos. Luego, de noche, volvían y se llevaban mis piedras.') }),
      W('ws', 'eye', 'static', 'tiny rider, huge giant, between them light', { chars: [R(-0.55, 'warm', 0.4, { pose: 'heart', look: 'gigante' }), C('gigante', 0.4, 'doubt', 0.5, { look: 'rider', s: 1.5 })],
        who: 'rider', line: t('Mi dispiace molto. Ti prometto che non tocco nemmeno un sassolino.', 'Das tut mir sehr leid. Ich verspreche dir, dass ich nicht mal ein Steinchen anfasse.', 'Lo siento mucho. Te prometo que no toco ni una piedrecita.') }),
      N('medium', 'mcu', 'low', 'push', 'he shakes his head', { score: 'march', chars: [C('gigante', 0.15, 'determined', 0.5, { pose: 'crossed', look: 'left' })],
        who: 'gigante', line: t('Promettere è facile. Prima devi battermi, poi parliamo del Corsaro.', 'Versprechen kann das jeder. Erst musst du mich besiegen, dann reden wir über den Korsaren.', 'Prometer es fácil. Primero tienes que vencerme, luego hablamos del Corsario.') }),
      W('ws', 'high', 'static', 'a shadow falls over him', { score: 'silence', chars: [R(-0.12, 'worried', 0.5, { look: 'up' })],
        who: 'rider', line: t('Ma è proprio necessario?', 'Muss das wirklich sein?', '¿De verdad es necesario?'), out: J('look', 'who:rider', 0.44, 0.45, 0.4, 'still', null, 'chewing_stops', 'shadow') }),
      // ---- lesson
      { type: 'words', who: 'gigante' },
      { type: 'rule', who: 'gigante',
        rule: L(
          t('Per raccontare com\'era una volta, usi l\'imperfetto: parlo → *parlavo*, vivo → *vivevo*, è → *era*.', 'Wenn du erzählst, wie es früher war, nimmst du das Imperfekt: parlo → *parlavo*, vivo → *vivevo*, è → *era*.', 'Para contar cómo era antes, usas el imperfecto: parlo → *parlavo*, vivo → *vivevo*, è → *era*.'),
          t('Per raccontare com\'era una volta, usi il Präteritum: ich wohne → ich *wohnte*, ich bin → ich *war*.', 'Wenn du erzählst, wie es früher war, nimmst du das Präteritum: ich wohne → ich *wohnte*, ich bin → ich *war*.', 'Para contar cómo era antes, usas el Präteritum: ich wohne → ich *wohnte*, ich bin → ich *war*.'),
          t('Per raccontare com\'era una volta, usi l\'imperfetto: hablo → *hablaba*, vivo → *vivía*, es → *era*.', 'Wenn du erzählst, wie es früher war, nimmst du das Imperfekt: hablo → *hablaba*, vivo → *vivía*, es → *era*.', 'Para contar cómo era antes, usas el imperfecto: hablo → *hablaba*, vivo → *vivía*, es → *era*.')),
        ex: [
          t('Il gigante *viveva* vicino al tempio.', 'Der Riese *wohnte* neben dem Tempel.', 'El gigante *vivía* junto al templo.'),
          t('Mia nonna mi *raccontava* spesso una leggenda.', 'Meine Oma *erzählte* mir oft eine Legende.', 'Mi abuela me *contaba* a menudo una leyenda.'),
          t('I cavalieri *difendevano* l\'isola, e i megaliti *erano* già antichi.', 'Die Ritter *verteidigten* die Insel, und die Steinriesen *waren* schon damals uralt.', 'Los caballeros *defendían* la isla, y los megalitos ya *eran* antiguos.')] },
      { type: 'check', who: 'gigante',
        line: t('Dove abitavi da bambino?', 'Wo hast du als Kind gewohnt?', '¿Dónde vivías de niño?'),
        options: [
          { ok: true, t: t('Da bambino abitavo in un paese sul mare.', 'Als Kind wohnte ich in einem Dorf am Meer.', 'De niño vivía en un pueblo junto al mar.'), re: good('Che bello, anch\'io amo il mare!', 'Wie schön, ich mag das Meer auch!', '¡Qué bien, a mí también me gusta el mar!') },
          { t: bad(t('Da bambino abitavo in un paese sul mare.', 'Als Kind wohnte ich in einem Dorf am Meer.', 'De niño vivía en un pueblo junto al mar.'), 'Da bambino abito in un paese sul mare.', 'Als Kind wohne ich in einem Dorf am Meer.', 'De niño vivo en un pueblo junto al mar.'), re: fix('abitavo', 'ich wohnte', 'vivía') },
          { t: bad(t('Da bambino abitavo in un paese sul mare.', 'Als Kind wohnte ich in einem Dorf am Meer.', 'De niño vivía en un pueblo junto al mar.'), 'Da bambino abitava in un paese sul mare.', 'Als Kind wohntest ich in einem Dorf am Meer.', 'De niño vivías en un pueblo junto al mar.'), re: fix('abitavo', 'ich wohnte', 'vivía') }],
        why: L(
          t('Parli di te e del passato: *io abitavo*, con *-avo*.', 'Du sprichst über früher und über dich: *io abitavo*, mit *-avo*.', 'Hablas de antes y de ti: *io abitavo*, con *-avo*.'),
          t('Parli di una volta e di te: ich *wohnte*, con *-te*.', 'Du sprichst über früher und über dich: ich *wohnte*, mit *-te*.', 'Hablas de antes y de ti: ich *wohnte*, con *-te*.'),
          t('Parli di una volta e di te: *yo vivía*, con *-ía*.', 'Du sprichst über früher und über dich: *yo vivía*, mit *-ía*.', 'Hablas de antes y de ti: *yo vivía*, con *-ía*.')) }
    ]
  };

  // ================================================================= 26 Marsalforn: forty crates, and there is no gold in them
  E.marsalforn = {
    title: t('Quaranta casse', 'Vierzig Kisten', 'Cuarenta cajas'),
    set: 'coast', time: 'golden', tone: 'tense', cast: { corsaro2: CORSARO2 },
    words: ['il sale', 'il sugo', 'assaggiare', 'la ricetta', 'la porzione'],
    pics: { 'il sale': '🧂', 'il sugo': '🥫', assaggiare: 'spoon', 'la ricetta': 'letter', 'la porzione': '🍲' },
    shots: [
      W('ews', 'high', 'drone', 'riding between mirrors of salt water', { d: 4.2, score: 'wonder', chars: [], props: [bike(-0.8, -0.35, { y: 0 })], 'in': J('continue', 'prop:bike', 0.1, 0.8, 0.13, 'right', '#8fc7d8', 'loud_ciao') }),
      W('ws', 'eye', 'track', 'radio over the ride', { vista: 'cliffs', sfx: 'radio', chars: [], props: [bike(-0.5, -0.05)],
        voice: true, who: 'guze', line: t('Campione, a Marsalforn i Corsari hanno un magazzino. Magari il pezzo è lì!', 'Champion, die Korsaren haben in Marsalforn ein Lager. Vielleicht ist das Teil ja dort!', 'Campeón, los corsarios tienen un almacén en Marsalforn. ¡A lo mejor la pieza está allí!') }),
      W('ews', 'low', 'push', 'a rusty hall in the belly of a wreck', { d: 3.4, vista: 'wreck', weather: 'dust', score: 'mystery', chars: [R(-0.7, 'neutral', 0.3, { look: 'right', behind: true })] }),
      W('ws', 'high', 'static', 'rows of crates, one small light', { set: 'cave', time: 'dark', chars: [R(-0.45, 'shocked', 0.4, { look: 'right' })], props: [{ id: 'crate', x: 0.1, s: 1.4 }, { id: 'crate', x: 0.4, s: 1.4 }, { id: 'crate', x: 0.7, s: 1.4 }, { id: 'lantern', x: -0.2, y: 0 }],
        who: 'rider', line: t('Qui ci sono almeno quaranta casse! Secondo me è tutto oro.', 'Hier stehen mindestens vierzig Kisten! Da ist bestimmt Gold drin.', '¡Aquí hay por lo menos cuarenta cajas! Seguro que es oro.') }),
      N('insert', 'cu', 'top', 'static', 'books, nothing but books', { frame: 'insert', set: 'cave', time: 'dark', prop: 'book', score: 'silence',
        who: 'rider', line: t('Ma no, sono libri! Vengono tutti dalla biblioteca di Valletta.', 'Ach was, das sind ja Bücher! Die sind alle aus der Bibliothek von Valletta.', '¡Pero si son libros! Son todos de la biblioteca de La Valeta.') }),
      W('ws', 'low', 'static', 'a corsair in the doorway', { set: 'cave', time: 'dark', hit: 'metal', chars: [C('corsaro2', 0.45, 'angry', 0.5, { pose: 'point', look: 'rider' }), R(-0.45, 'shocked', 0.5, { pose: 'up', look: 'corsaro2' })], props: [{ id: 'crate', x: 0 }],
        who: 'corsaro2', line: t('Ehi, giù le mani dai libri!', 'He, Finger weg von den Büchern!', '¡Eh, no toques los libros!'), who2: 'rider', line2: t('Perché li avete rubati?', 'Warum habt ihr die denn gestohlen?', '¿Por qué los habéis robado?') }),
      N('medium', 'ms', 'eye', 'static', 'he is almost offended', { set: 'cave', time: 'dark', score: 'home', chars: [C('corsaro2', 0.2, 'sad', 0.3, { pose: 'hold', look: 'left' })], props: [{ id: 'book', by: 'corsaro2' }],
        who: 'corsaro2', line: t('Rubati? Il Gran Corsaro li ha salvati quando la biblioteca era piena d\'acqua!', 'Gestohlen? Der Große Korsar hat sie gerettet, als die Bibliothek unter Wasser stand!', '¿Robado? ¡El Gran Corsario los salvó cuando la biblioteca se llenó de agua!') }),
      W('ws', 'eye', 'static', 'he hands over one crate', { set: 'cave', time: 'dark', chars: [R(-0.35, 'thinking', 0.4, { look: 'corsaro2' }), C('corsaro2', 0.35, 'neutral', 0.3, { pose: 'reach', look: 'rider' })], props: [{ id: 'crate', x: 0 }],
        who: 'rider', line: t('Allora forse non è così cattivo come pensavo.', 'Dann ist er vielleicht gar nicht so böse, wie ich dachte.', 'Entonces quizá no sea tan malo como yo pensaba.'), who2: 'corsaro2', line2: t('Porta questa cassa a Melita, la bibliotecaria! La sta aspettando a Victoria.', 'Bring diese Kiste doch zu Melita, der Bibliothekarin! Sie wartet in Victoria darauf.', '¡Lleva esta caja a Melita, la bibliotecaria! La está esperando en Victoria.') }),
      W('ews', 'low', 'pull', 'the citadel on the horizon', { d: 3, vista: 'city', time: 'golden', weather: 'dust', score: 'wonder', chars: [], props: [bike(-0.1, 0.45)], out: J('continue', 'prop:bike', 0.72, 0.8, 0.13, 'right', '#c08a3e', 'chalk') }),
      // ---- lesson
      { type: 'words', who: 'nonna' },
      { type: 'rule', who: 'nonna',
        rule: L(
          t('Dopo *voglio che*, *spero che* e *è importante che* il verbo cambia: è → *sia*, piace → *piaccia*.', 'Nach *voglio che*, *spero che* und *è importante che* ändert sich das Verb: è → *sia*, piace → *piaccia*.', 'Después de *voglio che*, *spero che* y *è importante che* cambia el verbo: è → *sia*, piace → *piaccia*.'),
          t('Con *schmecken*, *helfen* e *geben* la persona va al dativo: *mir*, *dir*, *ihm*, *ihr*.', 'Bei *schmecken*, *helfen* und *geben* steht die Person im Dativ: *mir*, *dir*, *ihm*, *ihr*.', 'Con *schmecken*, *helfen* y *geben* la persona va en dativo: *mir*, *dir*, *ihm*, *ihr*.'),
          t('Dopo *quiero que*, *espero que* e *es importante que* il verbo cambia: es → *sea*, come → *coma*.', 'Nach *quiero que*, *espero que* und *es importante que* ändert sich das Verb: es → *sea*, come → *coma*.', 'Después de *quiero que*, *espero que* y *es importante que* el verbo cambia: es → *sea*, come → *coma*.')),
        ex: [
          L(t('Spero che la ricetta ti *piaccia*.', 'Ich hoffe, dass dir das Rezept gefällt.', 'Espero que te guste la receta.'), t('La ricetta mi piace.', 'Das Rezept gefällt *mir*.', 'La receta me gusta.'), t('Spero che la ricetta ti piaccia.', 'Ich hoffe, dass dir das Rezept gefällt.', 'Espero que te *guste* la receta.')),
          L(t('Voglio che tu *assaggi* il sugo.', 'Ich will, dass du die Soße probierst.', 'Quiero que pruebes la salsa.'), t('Il sugo gli piace, ma manca il sale.', 'Die Soße schmeckt *ihm*, aber es fehlt Salz.', 'La salsa le gusta, pero le falta sal.'), t('Voglio che tu assaggi il sugo.', 'Ich will, dass du die Soße probierst.', 'Quiero que *pruebes* la salsa.')),
          L(t('Penso che *manchi* il sale in questa porzione.', 'Ich glaube, in dieser Portion fehlt Salz.', 'Creo que a esta ración le falta sal.'), t('Le do una porzione grande.', 'Ich gebe *ihr* eine große Portion.', 'Le doy una ración grande.'), t('È importante che la porzione sia grande.', 'Es ist wichtig, dass die Portion groß ist.', 'Es importante que la ración *sea* grande.'))] },
      { type: 'check', who: 'nonna',
        line: L(t('Com\'è la pasta?', 'Wie ist die Pasta?', '¿Qué tal la pasta?'), t('Ti piace la pasta?', 'Schmeckt dir die Pasta?', '¿Te gusta la pasta?'), t('Che cosa vuoi che cucini oggi?', 'Was soll ich heute kochen?', '¿Qué quieres que cocine hoy?')),
        options: [
          { ok: true, t: L(t('Penso che sia buonissima.', 'Ich finde sie sehr lecker.', 'Creo que está buenísima.'), t('Sì, mi piace molto.', 'Ja, sie schmeckt mir sehr gut.', 'Sí, me gusta mucho.'), t('Voglio che tu faccia la pasta.', 'Ich möchte, dass du Pasta machst.', 'Quiero que hagas pasta.')), re: good('Che bello, mi fa molto piacere!', 'Das freut mich aber!', '¡Qué bien, me alegro mucho!') },
          { t: L(t('Penso che è buonissima.', 'Ich finde sie sehr lecker.', 'Creo que está buenísima.'), t('Sì, mi piace molto.', 'Ja, sie schmeckt mich sehr gut.', 'Sí, me gusta mucho.'), t('Voglio che tu faccia la pasta.', 'Ich möchte, dass du Pasta machst.', 'Quiero que haces pasta.')), re: fix('penso che sia', 'sie schmeckt mir', 'quiero que hagas') },
          { t: L(t('Penso che siano buonissima.', 'Ich finde sie sehr lecker.', 'Creo que está buenísima.'), t('Sì, mi piace molto.', 'Ja, sie schmeckt ich sehr gut.', 'Sí, me gusta mucho.'), t('Voglio che tu faccia la pasta.', 'Ich möchte, dass du Pasta machst.', 'Quiero que hacer pasta.')), re: fix('penso che sia', 'sie schmeckt mir', 'quiero que hagas') }],
        why: L(
          t('Dopo *penso che* si dice *sia* per una cosa sola e *siano* per più cose.', 'Nach *penso che* sagt man *sia* bei einer Sache und *siano* bei mehreren.', 'Después de *penso che* se dice *sia* para una cosa y *siano* para varias.'),
          t('Con *schmecken* si dice *mir*, non «mich»: Es schmeckt *mir*.', 'Bei *schmecken* sagst du *mir*, nicht „mich“: Es schmeckt *mir*.', 'Con *schmecken* siempre se dice *mir*: Es schmeckt *mir*.'),
          t('Dopo *quiero que* il verbo cambia: haces → *hagas*.', 'Nach *quiero que* ändert sich das Verb: haces → *hagas*.', 'Después de *quiero que* cambia el verbo: haces → *hagas*.')) }
    ]
  };

  // ================================================================= 27 Victoria: the list in the church book, number three hundred
  E.victoria = {
    title: t('Il numero trecento', 'Nummer dreihundert', 'El número trescientos'),
    set: 'chiesa', time: 'day', tone: 'warm',
    words: ['trecento', 'pagare', 'contare', 'ultimo', 'cento'],
    pics: { trecento: 'ticket', pagare: 'coin', contare: '🧮', ultimo: '🏁', cento: '💯' },
    shots: [
      W('ews', 'low', 'pan', 'the citadel above the desert', { d: 3.8, vista: 'city', set: 'desert', time: 'golden', weather: 'dust', score: 'wonder', chars: [], props: [bike(-0.75, -0.3)], 'in': J('continue', 'prop:bike', 0.12, 0.8, 0.13, 'right', '#c08a3e', 'chalk') }),
      W('ws', 'low', 'static', 'a very high church, two small people', { chars: [C('melita', 0.4, 'happy', 0.4, { look: 'rider' }), R(-0.4, 'happy', 0.3, { look: 'melita' })], props: [{ id: 'crate', x: 0 }],
        who: 'melita', line: t('Che bello rivederLa! Quella cassa viene dalla mia biblioteca, vero?', 'Schön, Sie wiederzusehen! Die Kiste ist doch aus meiner Bibliothek, oder?', '¡Qué alegría volver a verle! Esa caja es de mi biblioteca, ¿verdad?') }),
      W('ws', 'eye', 'static', 'over the open crate, high windows behind', { chars: [R(-0.32, 'happy', 0.4, { look: 'melita' }), C('melita', 0.32, 'care', 0.4, { pose: 'hold', look: 'rider' })], props: [{ id: 'book', by: 'melita' }],
        who: 'rider', line: t('Sì, il Gran Corsaro ha salvato tutti i libri. Non lo sapevo.', 'Ja, der Große Korsar hat alle Bücher gerettet. Das wusste ich gar nicht.', 'Sí, el Gran Corsario salvó todos los libros. Yo no lo sabía.'), who2: 'melita', line2: t('Ha salvato anche delle persone. Guardi questa lista!', 'Er hat auch Menschen gerettet. Schauen Sie sich mal diese Liste an!', 'También salvó a mucha gente. ¡Mire esta lista!') }),
      N('insert', 'cu', 'top', 'static', 'three hundred names', { frame: 'insert', prop: 'book', hand: 'melita', score: 'mystery',
        who: 'melita', line: t('La notte del blackout era capitano di un traghetto. A bordo c\'erano trecento passeggeri.', 'In der Nacht, als der Strom ausfiel, war er Kapitän auf einer Fähre. An Bord waren dreihundert Leute.', 'La noche del apagón era capitán de un ferry. A bordo iban trescientos pasajeros.') }),
      N('close', 'cu', 'eye', 'push', 'he finds his own name', { expr: 'shocked', k: 0.6, score: 'silence', chars: [R(-0.12, 'shocked', 0.6, { look: 'down' })],
        who: 'rider', line: t('L\'ultimo nome, il numero trecento… sono io!', 'Der letzte Name, Nummer dreihundert … das bin ja ich!', 'El último nombre, el número trescientos… ¡soy yo!') }),
      W('ews', 'high', 'drone', 'the ferry in the giant storm', { d: 3.6, set: 'mare', time: 'storm', weather: 'lightning', hit: 'boom', score: 'dread', chars: [], props: [{ id: 'ferry', x: -0.1, y: 0.2, s: 1.6, on: 1 }] }),
      W('ws', 'high', 'static', 'light falls through the high window', { score: 'home', chars: [R(-0.3, 'sad', 0.3, { look: 'melita' }), C('melita', 0.4, 'warm', 0.4, { look: 'rider' })],
        who: 'rider', line: t('Il capitano che mi ha salvato è il Gran Corsaro? E io non l\'ho nemmeno ringraziato!', 'Der Kapitän von damals ist der Große Korsar? Ich habe mich nie bei ihm bedankt!', '¿El capitán que me salvó es el Gran Corsario? ¡Y yo ni siquiera le di las gracias!') }),
      W('ews', 'eye', 'pull', 'the road to the sea at dusk', { vista: 'cliffs', set: 'desert', time: 'dusk', chars: [], props: [bike(-0.2, 0.2)],
        voice: true, who: 'melita', line: t('Vada a Xlendi, Ġużè La aspetta lì. Conosce bene il capitano.', 'Fahren Sie nach Xlendi, dort wartet Ġużè auf Sie. Er kennt den Kapitän gut.', 'Vaya a Xlendi, allí le espera Ġużè. Él conoce bien al capitán.') }),
      // ---- lesson
      { type: 'words', who: 'melita' },
      { type: 'rule', who: 'melita',
        rule: L(
          t('Quando chiedi con gentilezza dici *potrebbe* o *vorrei*, quando dai un consiglio dici *dovresti*.', 'Wenn du höflich fragst, sagst du *potrebbe* oder *vorrei*, wenn du einen Rat gibst, *dovresti*.', 'Cuando pides algo con amabilidad dices *potrebbe* o *vorrei*, cuando das un consejo, *dovresti*.'),
          t('Con *können*, *müssen* e *wollen* il secondo verbo va alla fine: Ich *muss* noch *bezahlen*.', 'Bei *können*, *müssen* und *wollen* steht das zweite Verb am Ende: Ich *muss* noch *bezahlen*.', 'Con *können*, *müssen* y *wollen* el segundo verbo va al final: Ich *muss* noch *bezahlen*.'),
          t('Con *me gusta* dici che cosa ti piace fare, con *me gustaría* che cosa vorresti fare adesso.', 'Mit *me gusta* sagst du, was du gern machst, mit *me gustaría*, was du jetzt gern machen würdest.', 'Con *me gusta* dices lo que te gusta hacer, con *me gustaría* lo que quieres hacer ahora.')),
        ex: [
          t('*Vorrei* pagare, per favore.', 'Ich *möchte* bitte *bezahlen*.', '*Me gustaría* pagar, por favor.'),
          L(t('*Potresti* contare fino a cento?', 'Könntest du bis hundert zählen?', '¿Podrías contar hasta cien?'), t('Sai contare fino a cento?', '*Kannst* du bis hundert *zählen*?', '¿Sabes contar hasta cien?'), t('Ti piace contare i soldi?', 'Zählst du gern Geld?', '¿*Te gusta* contar el dinero?')),
          L(t('Trecento euro? *Dovresti* prendere l\'ultimo treno, costa meno.', 'Dreihundert Euro? Du solltest den letzten Zug nehmen, der ist billiger.', '¿Trescientos euros? Deberías tomar el último tren, es más barato.'), t('Devo prendere l\'ultimo treno.', 'Ich *muss* den letzten Zug *nehmen*.', 'Tengo que tomar el último tren.'), t('Vorrei prendere l\'ultimo treno.', 'Ich würde gern den letzten Zug nehmen.', '*Me gustaría* tomar el último tren.'))] },
      { type: 'check', who: 'melita',
        line: L(t('Il ristorante sta per chiudere. Che cosa dice al cameriere?', 'Das Restaurant macht gleich zu. Was sagen Sie zum Kellner?', 'El restaurante va a cerrar. ¿Qué le dices al camarero?'), t('Il ristorante sta per chiudere. Che cosa dice al cameriere?', 'Das Restaurant macht gleich zu. Was sagen Sie zum Kellner?', 'El restaurante va a cerrar. ¿Qué le dices al camarero?'), t('Il ristorante sta per chiudere. Che cosa dice al cameriere?', 'Das Restaurant macht gleich zu. Was sagst du zum Kellner?', 'El restaurante va a cerrar. ¿Qué le dices al camarero?')),
        options: [
          { ok: true, t: t('Vorrei pagare il conto, per favore.', 'Ich möchte bitte die Rechnung bezahlen.', 'Me gustaría pagar la cuenta, por favor.'), re: good('Perfetto, molto gentile.', 'Perfekt, sehr höflich.', 'Perfecto, muy amable.') },
          { t: bad(t('Vorrei pagare il conto, per favore.', 'Ich möchte bitte die Rechnung bezahlen.', 'Me gustaría pagar la cuenta, por favor.'), 'Vorrei pago il conto, per favore.', 'Ich möchte bezahlen bitte die Rechnung.', 'Me gustaría pago la cuenta, por favor.'), re: fix('vorrei pagare', 'ich möchte … bezahlen', 'me gustaría pagar') },
          { t: bad(t('Vorrei pagare il conto, per favore.', 'Ich möchte bitte die Rechnung bezahlen.', 'Me gustaría pagar la cuenta, por favor.'), 'Vorrebbi pagare il conto, per favore.', 'Ich möchte bitte die Rechnung bezahle.', 'Me gustarías pagar la cuenta, por favor.'), re: fix('vorrei pagare', 'ich möchte … bezahlen', 'me gustaría pagar') }],
        why: L(
          t('Si dice *io vorrei*, e dopo viene l\'infinito: *pagare*.', 'Man sagt *io vorrei*, und danach kommt die Grundform: *pagare*.', 'Se dice *io vorrei*, y después va el infinitivo: *pagare*.'),
          t('Il secondo verbo va alla fine e resta all\'infinito: *bezahlen*.', 'Das zweite Verb steht am Ende, in der Grundform: *bezahlen*.', 'El segundo verbo va al final, en infinitivo: *bezahlen*.'),
          t('Si dice sempre *me gustaría* e poi l\'infinito: *pagar*.', 'Man sagt immer *me gustaría* und dann die Grundform: *pagar*.', 'Siempre se dice *me gustaría* y luego el infinitivo: *pagar*.')) }
    ]
  };
  // ================================================================= 28 Xlendi: Guze tells the truth
  E.xlendi = {
    title: t('Ġużè deve dirti una cosa', 'Ġużè muss dir etwas sagen', 'Ġużè tiene algo que decirte'),
    set: 'cliffs', time: 'dusk', tone: 'sad', cast: { guze: { base: 'guze', hat: 'none' } },
    words: ['la paura', 'la rabbia', 'triste', 'onesto', 'il coraggio'],
    pics: { 'la paura': '😨', 'la rabbia': '😡', triste: '😢', onesto: '🤝', 'il coraggio': '🦁' },
    shots: [
      W('ews', 'high', 'crane', 'tiny between two walls of rock', { d: 3, vista: 'cliffs', weather: 'dust', score: 'wonder', chars: [], props: [bike(-0.8, -0.45)] }),
      W('ws', 'low', 'static', 'Guze alone at the edge', { chars: [R(-0.55, 'happy', 0.3, { look: 'guze' }), C('guze', 0.4, 'worried', 0.5, { look: 'rider' })],
        who: 'rider', line: t('Ġużè! Che ci fai qui? Non eri in officina?', 'Ġużè! Was machst du denn hier? Bist du nicht in der Werkstatt?', '¡Ġużè! ¿Qué haces aquí? ¿No estabas en el taller?') }),
      N('medium', 'ms', 'eye', 'static', 'he starts to tell', { score: 'grief', chars: [C('guze', 0.25, 'guilt', 0.5, { look: 'left' })],
        who: 'guze', line: t('Devo dirti una cosa importante. Una volta ero il meccanico del Gran Corsaro.', 'Ich muss dir etwas Wichtiges sagen. Ich war früher der Mechaniker vom Großen Korsaren.', 'Tengo que decirte algo importante. Antes yo era el mecánico del Gran Corsario.') }),
      N('over', 'mcu', 'eye', 'static', 'a fair question', { frame: 'ots', over: 'guze', expr: 'shocked', k: 0.4,
        who: 'rider', line: t('Davvero? E perché non me l\'hai mai detto?', 'Echt? Warum hast du mir das denn nie erzählt?', '¿De verdad? ¿Por qué no me lo habías dicho nunca?') }),
      W('ews', 'high', 'drone', 'that night: one ship, huge storm', { voice: true, vista: 'sea', set: 'mare', time: 'storm', weather: 'lightning', hit: 'boom', score: 'dread', chars: [], props: [{ id: 'ferry', x: -0.2, y: 0.08, s: 2.4, on: 1 }],
        who: 'guze', line: t('Perché mi vergogno. Quella notte il suo traghetto si è rotto e mi ha chiesto aiuto via radio.', 'Weil ich mich schäme. Beim Stromausfall ging seine Fähre kaputt, und er bat mich über Funk um Hilfe.', 'Porque me da vergüenza. Aquella noche se rompió su ferry y me pidió ayuda por radio.') }),
      W('ws', 'eye', 'static', 'two silhouettes, setting sun', { sil: 1, score: 'silence', chars: [R(-0.35, 'worried', 0.4, { look: 'guze' }), C('guze', 0.3, 'sad', 0.6, { look: 'away' })],
        who: 'rider', line: t('E tu sei andato ad aiutarlo?', 'Bist du dann zu ihm gefahren?', '¿Y fuiste a ayudarlo?'), who2: 'guze', line2: t('No. Avevo così tanta paura della tempesta che ho spento la radio.', 'Nein. Ich hatte solche Angst vor dem Sturm, dass ich das Funkgerät ausgemacht habe.', 'No. Me daba tanto miedo la tormenta que apagué la radio.') }),
      N('two', 'mws', 'eye', 'static', 'a hand on his shoulder', { score: 'home', chars: [R(-0.28, 'warm', 0.4, { pose: 'reach', look: 'guze' }), C('guze', 0.28, 'sad', 0.4, { look: 'rider' })],
        who: 'rider', line: t('Avevi solo paura, può succedere a tutti. Però adesso dovresti chiedergli scusa.', 'Du hattest einfach Angst. Das kann doch jedem passieren. Du solltest dich aber bei ihm entschuldigen.', 'Solo tenías miedo, eso le puede pasar a cualquiera. Pero ahora deberías pedirle perdón.') }),
      W('ews', 'low', 'pan', 'a whole fleet on the horizon', { vista: 'convoy', convoy: { n: 5, from: 0.2, to: 0.6 }, weather: 'dust', score: 'march', hit: 'warhorn', chars: [R(-0.75, 'neutral', 0.3, { look: 'right', behind: true }), C('guze', -0.55, 'neutral', 0.3, { look: 'right', behind: true })],
        who: 'guze', line: t('Lo farò, te lo prometto. Ma guarda là: le sue navi vanno verso Dwejra!', 'Das mache ich, versprochen. Schau mal da drüben: Seine Schiffe fahren nach Dwejra!', 'Lo haré, te lo prometo. Pero mira allí: ¡sus barcos van hacia Dwejra!') }),
      W('ws', 'ground', 'track', 'off along the cliffs, lantern lit', { out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'only_water' }, vista: 'cliffs', set: 'strada', time: 'night', weather: 'dust', score: 'chase', chars: [], props: [bike(-0.7, -0.1)],
        voice: true, who: 'rider', line: t('Le seguo e vedo che cosa vogliono fare.', 'Ich fahre hinterher und schaue, was sie vorhaben.', 'Los sigo, a ver qué quieren hacer.') }),
      // ---- lesson
      { type: 'words', who: 'guze' },
      { type: 'rule', who: 'guze',
        rule: L(
          t('Per un desiderio dici *vorrei*, per un consiglio *dovresti*. Dopo viene l\'infinito.', 'Für einen Wunsch sagst du *vorrei*, für einen Rat *dovresti*. Danach kommt die Grundform.', 'Para un deseo dices *vorrei*, para un consejo *dovresti*. Después va el infinitivo.'),
          t('Per un desiderio dici *möchte*, per un consiglio *solltest*. L\'altro verbo va alla fine.', 'Für einen Wunsch sagst du *möchte*, für einen Rat *solltest*. Das andere Verb steht am Ende.', 'Para un deseo dices *möchte*, para un consejo *solltest*. El otro verbo va al final.'),
          t('Per un desiderio dici *me gustaría*, *te gustaría* o *le gustaría* e poi l\'infinito.', 'Für einen Wunsch sagst du *me gustaría*, *te gustaría* oder *le gustaría* und dann die Grundform.', 'Para un deseo dices *me gustaría*, *te gustaría* o *le gustaría* y luego el infinitivo.')),
        ex: [
          t('*Vorrei* avere più coraggio.', 'Ich *möchte* mehr Mut *haben*.', '*Me gustaría* tener más valor.'),
          L(t('*Dovresti* essere sincero e dirle che hai paura.', 'Du solltest ehrlich sein und ihr sagen, dass du Angst hast.', 'Deberías ser honesto y decirle que tienes miedo.'), t('Dovresti essere sincero con lei.', 'Du *solltest* ehrlich zu ihr *sein*.', 'Deberías ser honesto con ella.'), t('Le piacerebbe essere più onesta.', 'Sie wäre gern ehrlicher.', '*Le gustaría* ser más honesta.')),
          L(t('Sono triste, non arrabbiato. *Potresti* restare qui?', 'Ich bin traurig, nicht wütend. Könntest du hierbleiben?', 'Estoy triste, no enfadado. ¿Podrías quedarte aquí?'), t('Sono triste. Potresti restare qui?', 'Ich bin traurig. *Könntest* du *hierbleiben*?', 'Estoy triste. ¿Podrías quedarte aquí?'), t('Sono triste, ma la rabbia è passata. Ti piacerebbe restare qui?', 'Ich bin traurig. Würdest du gern hierbleiben?', 'Estoy triste. ¿*Te gustaría* quedarte aquí?'))] },
      { type: 'check', who: 'guze',
        line: t('Sei al bar e vuoi essere gentile. Che cosa dici?', 'Du bist im Café und möchtest höflich sein. Was sagst du?', 'Estás en un café y quieres ser amable. ¿Qué dices?'),
        options: [
          { ok: true, t: t('Vorrei bere un caffè, per favore.', 'Ich möchte bitte einen Kaffee trinken.', 'Me gustaría tomar un café, por favor.'), re: good('Giusto, così è gentile.', 'Richtig, so ist es höflich.', 'Correcto, así es amable.') },
          { t: bad(t('Vorrei bere un caffè, per favore.', 'Ich möchte bitte einen Kaffee trinken.', 'Me gustaría tomar un café, por favor.'), 'Volerei bere un caffè, per favore.', 'Ich möchte trinken bitte einen Kaffee.', 'Yo gustaría tomar un café, por favor.'), re: fix('vorrei bere', 'ich möchte … trinken', 'me gustaría tomar') },
          { t: t('Vorrebbe bere un caffè, per favore.', 'Er möchte bitte einen Kaffee trinken.', 'Le gustaría tomar un café, por favor.'), re: { expr: 'neutral', line: t('Così parli di un\'altra persona, ma il caffè lo vuoi tu.', 'So sprichst du über jemand anderen, aber du willst den Kaffee ja selbst.', 'Así hablas de otra persona, pero el café lo quieres tú.') } }],
        why: L(
          t('Io *vorrei*, tu *vorresti*, lui *vorrebbe*.', 'Ich möchte = *vorrei*, du möchtest = *vorresti*, er möchte = *vorrebbe*.', 'Yo = *vorrei*, tú = *vorresti*, él = *vorrebbe*.'),
          t('Ich *möchte* … *trinken*: il secondo verbo è sempre in fondo.', 'Ich *möchte* … *trinken*: Das zweite Verb steht immer am Ende.', 'Ich *möchte* … *trinken*: el segundo verbo siempre va al final.'),
          t('*Me gustaría* = vorrei, *te gustaría* = vorresti, *le gustaría* = vorrebbe.', '*Me gustaría* = ich möchte, *te gustaría* = du möchtest, *le gustaría* = er möchte.', '*Me gustaría* = yo, *te gustaría* = tú, *le gustaría* = él o ella.')) }
    ]
  };

  // ================================================================= 29 Dwejra: the fleet sails to Valletta, the fisherman waits with his boat
  E.dwejra = {
    title: t('La flotta dei Corsari', 'Die Flotte der Korsaren', 'La flota de los corsarios'),
    set: 'storm', time: 'night', tone: 'tense',
    words: ['la nave', "l'onda", 'la riva', "l'isola", 'affondare'],
    pics: { 'la nave': '🚢', "l'onda": '🌊', 'la riva': '🏖️', "l'isola": '🏝️', affondare: 'anchor' },
    shots: [
      W('ews', 'high', 'static', 'lights of a whole fleet on black water', { 'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'only_water' }, d: 4.2, set: 'mare', time: 'night', vista: 'sea', weather: 'rain', score: 'dread', chars: [], props: [{ id: 'ferry', x: -0.35, y: 0.16, s: 0.7, on: 1, flip: 1 }, { id: 'ferry', x: 0.62, y: 0.15, s: 0.9, on: 1 }, { id: 'ferry', x: -0.75, y: 0.09, s: 1.5, on: 1 }, { id: 'ferry', x: 0.92, y: 0.07, s: 1.8, on: 1, flip: 1 }, { id: 'ferry', x: 0.15, y: 0.03, s: 2.6, on: 1 }] }),
      W('ws', 'low', 'static', 'at the edge, radio in the hand', { weather: 'rain', chars: [R(-0.4, 'shocked', 0.5, { look: 'right' })], props: [{ id: 'bike', x: -0.7 }],
        who: 'rider', line: t('Ġużè, ci sono almeno venti navi! E tutte hanno i cannoni a bordo.', 'Ġużè, das sind mindestens zwanzig Schiffe, und auf jedem stehen Kanonen!', 'Ġużè, ¡son por lo menos veinte barcos! Todos llevan cañones a bordo.') }),
      N('split', 'mcu', 'eye', 'static', 'the worst guess', { otherTime: 'night', radio: true, sfx: 'radio', set: 'officina', otherSet: 'storm', other: 'rider', otherExpr: 'scared', expr: 'worried', k: 0.5,
        who: 'guze', line: t('Dove vanno?', 'Wo wollen die denn hin?', '¿Adónde van?'), who2: 'rider', line2: t('Verso Valletta! Credo che vogliano attaccare la città.', 'Richtung Valletta! Ich glaube, sie wollen die Stadt angreifen.', '¡Hacia La Valeta! Creo que quieren atacar la ciudad.') }),
      W('ews', 'low', 'tiltup', 'a cannon as big as a tower', { d: 3.2, colossus: 'cannon', weather: 'lightning', hit: 'boom', score: 'march', chars: [R(-0.75, 'scared', 0.3, { look: 'up', behind: true })] }),
      W('ws', 'high', 'static', 'alone in the rain', { voice: true, weather: 'rain', sfx: 'radio', chars: [R(-0.25, 'determined', 0.4, { look: 'right' })],
        who: 'guze', line: t('Devi arrivare prima di loro e avvisare tutti!', 'Du musst vor ihnen da sein und alle warnen!', '¡Tienes que llegar antes que ellos y avisar a todos!'), who2: 'rider', line2: t('E come faccio? Con la bici non posso attraversare il mare!', 'Wie soll ich das denn schaffen? Mit dem Fahrrad komme ich nicht übers Meer!', '¿Y cómo lo hago? ¡Con la bici no puedo cruzar el mar!') }),
      N('medium', 'ms', 'low', 'static', 'the fisherman calls', { set: 'mare', time: 'night', weather: 'rain', sfx: 'radio', score: 'home', chars: [C('pescatore', 0.2, 'determined', 0.5, { look: 'left' })],
        who: 'pescatore', line: t('Ti porto io! Ho riparato la barca. Ti aspetto dietro la galleria, sulla riva.', 'Ich bringe dich hin! Mein Boot ist repariert. Ich warte hinter dem Tunnel am Ufer auf dich.', '¡Te llevo yo! Mi barco está arreglado. Te espero detrás del túnel, en la orilla.') }),
      W('ews', 'low', 'pull', 'the storm rolls in behind him', { vista: 'storm', weather: 'dust', hit: 'boom', score: 'chase', chars: [], props: [bike(-0.1, 0.4)],
        voice: true, who: 'rider', line: t('Grande, arrivo! Devo solo essere più veloce della tempesta.', 'Super, ich komme! Ich muss nur schneller sein als der Sturm.', '¡Genial, ya voy! Solo tengo que ser más rápido que la tormenta.') }),
      W('fs', 'ground', 'track', 'low beside him, water sprays', { d: 1.4, vista: 'dunes', weather: 'rain', shake: 0.3, chars: [], ride: 1 }),
      W('ews', 'low', 'static', 'moonlight on a tiny waiting boat', { d: 3, set: 'mare', time: 'night', weather: 'rain', score: 'silence', chars: [], props: [{ id: 'boat', x: -0.3, y: 0, go: { x: -0.2 } }], out: { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'boom_feast' } }),
      // ---- lesson
      { type: 'words', who: 'pescatore' },
      { type: 'rule', who: 'pescatore',
        rule: L(
          t('*Lo*, *la*, *li*, *le* sostituiscono una cosa. *Ci* sostituisce un posto: Vai sull\'isola? Sì, *ci* vado.', '*Lo*, *la*, *li*, *le* ersetzen eine Sache. *Ci* ersetzt einen Ort: Vai sull\'isola? Sì, *ci* vado.', '*Lo*, *la*, *li*, *le* sustituyen una cosa. *Ci* sustituye un lugar: Vai sull\'isola? Sì, *ci* vado.'),
          t('Per non ripetere una parola usi *ihn*, *sie* o *es*: das Schiff → ich sehe *es*.', 'Statt ein Wort zu wiederholen, nimmst du *ihn*, *sie* oder *es*: das Schiff → ich sehe *es*.', 'En vez de la palabra usas *ihn*, *sie* o *es*: das Schiff → ich sehe *es*, die Welle → ich sehe *sie*.'),
          t('Al posto della parola usi *lo*, *la*, *los* o *las*: los barcos → *los* veo, la isla → *la* veo.', 'Statt des Wortes nimmst du *lo*, *la*, *los* oder *las*: los barcos → *los* veo, la isla → *la* veo.', 'En vez de la palabra usas *lo*, *la*, *los* o *las*: los barcos → *los* veo, la isla → *la* veo.')),
        ex: [
          t('Vedi la nave? Sì, *la* vedo, è vicino alla riva.', 'Siehst du das Schiff? Ja, ich sehe *es*, es ist nah am Ufer.', '¿Ves el barco? Sí, *lo* veo, está cerca de la orilla.'),
          L(t('Le onde sono alte, *le* senti?', 'Die Wellen sind hoch, hörst du sie?', 'Las olas son altas, ¿*las* ves?'), t('Le onde sono alte, le senti?', 'Die Wellen sind hoch, hörst du *sie*?', 'Las olas son altas, ¿*las* ves?'), t('Le onde sono alte, *le* senti?', 'Die Wellen sind hoch, siehst du sie?', 'Las olas son altas, ¿*las* ves?')),
          t('La barca affonda! Chi *la* salva? L\'isola è lontana!', 'Das Boot geht unter! Wer rettet *es*? Die Insel ist weit weg!', '¡El barco se hunde! ¿Quién *lo* salva? ¡La isla está lejos!')] },
      { type: 'check', who: 'pescatore',
        line: t('Vedi l\'isola laggiù?', 'Siehst du die Insel da hinten?', '¿Ves la isla allí al fondo?'),
        options: [
          { ok: true, t: t('Sì, la vedo benissimo.', 'Ja, ich sehe sie sehr gut.', 'Sí, la veo muy bien.'), re: good('Bene, allora siamo sulla rotta giusta.', 'Gut, dann sind wir auf dem richtigen Kurs.', 'Bien, entonces vamos por buen camino.') },
          { t: bad(t('Sì, la vedo benissimo.', 'Ja, ich sehe sie sehr gut.', 'Sí, la veo muy bien.'), 'Sì, le vedo benissimo.', 'Ja, ich sehe ihr sehr gut.', 'Sí, le veo muy bien.'), re: fix('la vedo', 'ich sehe sie', 'la veo') },
          { t: bad(t('Sì, la vedo benissimo.', 'Ja, ich sehe sie sehr gut.', 'Sí, la veo muy bien.'), 'Sì, lo vedo benissimo.', 'Ja, ich sehe ihn sehr gut.', 'Sí, lo veo muy bien.'), re: fix('la vedo', 'ich sehe sie', 'la veo') }],
        why: L(
          t('*L\'isola* è femminile e una sola, quindi *la*.', '*L\'isola* ist weiblich und nur eine, also *la*.', '*L\'isola* es femenino y es una sola, así que *la*.'),
          t('*Die* Insel è femminile: *die* diventa *sie*.', '*Die* Insel ist weiblich: Aus *die* wird *sie*.', '*Die* Insel es femenino: *die* pasa a *sie*.'),
          t('*La isla* è femminile e una sola, quindi *la*.', '*La isla* ist weiblich und nur eine, also *la*.', '*La isla* es femenino y es una sola, así que *la*.')) }
    ]
  };

  // ================================================================= 30 Grand Harbour (boss: the Great Corsair): the thank-you comes too late
  E.grand_harbour = {
    title: t('Grazie, Capitano', 'Danke, Kapitän', 'Gracias, capitán'),
    set: 'harbour', time: 'night', tone: 'triumph',
    words: ['aspettare', 'arrendersi', 'la sfida', 'il capo', 'vincere'],
    pics: { aspettare: 'hourglass', arrendersi: '🏳️', 'la sfida': 'glove', 'il capo': '👑', vincere: 'medal' },
    shots: [
      W('ews', 'low', 'tiltdown', 'fireworks and cannons over the harbour', { d: 4, vista: 'city', weather: 'rain', score: 'march', chars: [R(-0.62, 'determined', 0.4, { look: 'up', behind: true })], 'in': { kind: 'sound', shape: 'spot', own: true, x: 0.5, y: 0.5, s: 0.1, dir: 'still', sound: 'boom_feast' } }),
      W('ews', 'low', 'push', 'a ship on wheels fills the sky', { colossus: 'ship', hit: 'warhorn', score: 'dread', chars: [R(-0.7, 'worried', 0.4, { look: 'up', behind: true })],
        who: 'rider', line: t('Capitano, si fermi! Non spari, La prego, e ci dia il pezzo per il cavo!', 'Kapitän, halten Sie an! Schießen Sie nicht, und geben Sie uns bitte das Teil für das Kabel!', '¡Capitán, pare! ¡No dispare, por favor, y denos la pieza para el cable!') }),
      N('medium', 'cowboy', 'low', 'static', 'he turns around slowly', { chars: [C('corsaro_grande', 0.2, 'doubt', 0.4, { look: 'left' })],
        who: 'corsaro_grande', line: t('Capitano? Dal blackout nessuno mi chiama più così. Tu sei il ragazzo con la bici, vero?', 'Kapitän? So nennt mich seit dem Stromausfall keiner mehr. Du bist der Junge mit dem Fahrrad, oder?', '¿Capitán? Desde el apagón nadie me llama así. Tú eres el chico de la bici, ¿verdad?') }),
      W('ws', 'eye', 'static', 'two small figures, one long quay', { score: 'silence', chars: [R(-0.5, 'warm', 0.4, { look: 'corsaro_grande' }), C('corsaro_grande', 0.45, 'neutral', 0.3, { look: 'rider' })],
        who: 'rider', line: t('Ero sul Suo traghetto, la notte della tempesta. Lei mi ha salvato, e voglio ringraziarLa.', 'Ich war damals auf Ihrer Fähre. Sie haben mir das Leben gerettet, und dafür möchte ich Ihnen danken.', 'Yo iba en su ferry aquella noche. Usted me salvó la vida, y quiero darle las gracias.') }),
      N('close', 'cu', 'low', 'push', 'the hurt behind the anger', { score: 'grief', expr: 'sad', k: 0.5, chars: [C('corsaro_grande', 0.12, 'sad', 0.5, { look: 'left' })],
        who: 'corsaro_grande', line: t('Adesso? Ho salvato trecento persone, e in tutto questo tempo nessuno mi ha detto grazie.', 'Jetzt erst? Ich habe dreihundert Menschen gerettet, und die ganze Zeit hat keiner danke gesagt.', '¿Ahora? Salvé a trescientas personas, y en todo este tiempo nadie me dio las gracias.') }),
      W('ws', 'low', 'static', 'he points at the city', { hit: 'boom', score: 'march', chars: [C('corsaro_grande', 0.35, 'angry', 0.7, { pose: 'point', look: 'left' }), R(-0.55, 'worried', 0.4, { look: 'corsaro_grande' })],
        who: 'corsaro_grande', line: t('Ho chiesto aiuto e nessuno mi ha risposto. Stanotte tutta Malta mi deve sentire!', 'Ich habe um Hilfe gerufen, und niemand hat geantwortet. Heute Nacht soll ganz Malta mich hören!', 'Pedí ayuda y nadie me contestó. ¡Esta noche toda Malta me va a oír!') }),
      N('two', 'cowboy', 'knee', 'static', 'face to face', { chars: [R(-0.35, 'determined', 0.6, { look: 'corsaro_grande' }), C('corsaro_grande', 0.35, 'angry', 0.6, { look: 'rider' })],
        who: 'rider', line: t('La capisco, ma non posso lasciarLa sparare. Lì abita mia nonna!', 'Das verstehe ich, aber ich kann Sie nicht schießen lassen. Da wohnt meine Nonna!', 'Lo entiendo, pero no puedo dejar que dispare. ¡Ahí vive mi Nonna!'), who2: 'corsaro_grande', line2: t('Allora prova a fermarmi!', 'Dann versuch doch, mich aufzuhalten!', '¡Entonces intenta pararme!') }),
      W('ws', 'ground', 'track', 'out of the smoke', { d: 3, weather: 'rain', score: 'silence', chars: [], props: [bike(-1.3, -0.6)], out: Object.assign(J('continue', 'prop:bike', 0.2, 0.8, 0.12, 'right', '#d8622a', 'band_stops'), { whole: true }) }),
      // ---- lesson
      { type: 'words', who: 'guze' },
      { type: 'rule', who: 'guze',
        rule: L(
          t('Dopo *credo che*, *spero che* e *voglio che* il verbo cambia: può → *possa*, fa → *faccia*, vince → *vinca*.', 'Nach *credo che*, *spero che* und *voglio che* ändert sich das Verb: può → *possa*, fa → *faccia*, vince → *vinca*.', 'Después de *credo che*, *spero che* y *voglio che* cambia el verbo: può → *possa*, fa → *faccia*, vince → *vinca*.'),
          t('Con *danken*, *helfen* e *gehören* la persona va al dativo: Ich danke *dir*, ich helfe *dem* Mann.', 'Bei *danken*, *helfen* und *gehören* steht die Person im Dativ: Ich danke *dir*, ich helfe *dem* Mann.', 'Con *danken*, *helfen* y *gehören* la persona va en dativo: Ich danke *dir*, ich helfe *dem* Mann.'),
          t('Dopo *quiero que*, *espero que* e *no creo que* il verbo cambia: puede → *pueda*, gana → *gane*.', 'Nach *quiero que*, *espero que* und *no creo que* ändert sich das Verb: puede → *pueda*, gana → *gane*.', 'Después de *quiero que*, *espero que* y *no creo que* cambia el verbo: puede → *pueda*, gana → *gane*.')),
        ex: [
          L(t('Spero che tu *vinca* la sfida.', 'Ich hoffe, dass du das Duell gewinnst.', 'Espero que ganes el reto.'), t('Ti aiuto a vincere la sfida.', 'Ich helfe *dir*, das Duell zu gewinnen.', 'Te ayudo a ganar el reto.'), t('Spero che tu vinca la sfida.', 'Ich hoffe, dass du das Duell gewinnst.', 'Espero que *ganes* el reto.')),
          L(t('Il capo vuole che noi *aspettiamo*.', 'Der Chef will, dass wir warten.', 'El jefe quiere que esperemos.'), t('Aspetta, prima ringrazio il capo.', 'Warte, erst danke ich *dem* Chef.', 'Espera, primero le doy las gracias al jefe.'), t('Il capo vuole che noi aspettiamo.', 'Der Chef will, dass wir warten.', 'El jefe quiere que *esperemos*.')),
          L(t('Non credo che lui *voglia* arrendersi.', 'Ich glaube nicht, dass er aufgeben will.', 'No creo que quiera rendirse.'), t('Questa bici non è mia, è sua.', 'Dieses Fahrrad gehört nicht *mir*, es gehört *ihr*.', 'Esta bici no es mía, es de ella.'), t('Non credo che lui voglia arrendersi.', 'Ich glaube nicht, dass er aufgeben will.', 'No creo que *quiera* rendirse.'))] },
      { type: 'check', who: 'guze',
        line: L(t('La gara comincia. Che cosa dici alla tua amica?', 'Das Rennen fängt an. Was sagst du zu deiner Freundin?', 'Empieza la carrera. ¿Qué le dices a tu amiga?'), t('Un uomo ti ha aiutato. Che cosa gli dici?', 'Ein Mann hat dir geholfen. Was sagst du zu ihm?', 'Un hombre te ha ayudado. ¿Qué le dices?'), t('La gara comincia. Che cosa dici alla tua amica?', 'Das Rennen fängt an. Was sagst du zu deiner Freundin?', 'Empieza la carrera. ¿Qué le dices a tu amiga?')),
        options: [
          { ok: true, t: L(t('Spero che tu vinca!', 'Ich hoffe, dass du gewinnst!', '¡Espero que ganes!'), t('La ringrazio per l\'aiuto.', 'Ich danke Ihnen für die Hilfe.', 'Le agradezco la ayuda.'), t('Spero che tu vinca!', 'Ich hoffe, dass du gewinnst!', '¡Espero que ganes!')), re: good('Che gentile, così fa piacere a tutti.', 'Wie nett, darüber freut sich jeder.', 'Qué amable, eso le gusta a todo el mundo.') },
          { t: L(t('Spero che tu vinci!', 'Ich hoffe, dass du gewinnst!', '¡Espero que ganes!'), t('La ringrazio per l\'aiuto.', 'Ich danke Sie für die Hilfe.', 'Le agradezco la ayuda.'), t('Spero che tu vinca!', 'Ich hoffe, dass du gewinnst!', '¡Espero que ganas!')), re: fix('spero che tu vinca', 'ich danke Ihnen', 'espero que ganes') },
          { t: L(t('Spero che tu vincere!', 'Ich hoffe, dass du gewinnst!', '¡Espero que ganes!'), t('La ringrazio per l\'aiuto.', 'Ich danke Ihr für die Hilfe.', 'Le agradezco la ayuda.'), t('Spero che tu vinca!', 'Ich hoffe, dass du gewinnst!', '¡Espero que ganar!')), re: fix('spero che tu vinca', 'ich danke Ihnen', 'espero que ganes') }],
        why: L(
          t('Dopo *spero che* il verbo cambia: vinci → *vinca*.', 'Nach *spero che* ändert sich das Verb: vinci → *vinca*.', 'Después de *spero che* cambia el verbo: vinci → *vinca*.'),
          t('*Danken* vuole il dativo: Sie → *Ihnen*, du → *dir*.', 'Bei *danken* steht der Dativ: Sie → *Ihnen*, du → *dir*.', '*Danken* lleva dativo: Sie → *Ihnen*, du → *dir*.'),
          t('Dopo *espero que* il verbo cambia: ganas → *ganes*.', 'Nach *espero que* ändert sich das Verb: ganas → *ganes*.', 'Después de *espero que* cambia el verbo: ganas → *ganes*.')) }
    ]
  };
  // ================================================================= bonus Gzira: ordering the last piece of cake over the radio
  E.gzira = {
    title: t('L\'ultimo pezzo di torta', 'Das letzte Stück Torte', 'El último trozo de tarta'),
    set: 'coast', time: 'golden', tone: 'warm',
    cast: { cameriere: { base: 'ragazzo', name: t('Il cameriere', 'Der Kellner', 'El camarero'), outfit: 'apron', beard: 'moustache', hair: '#3a2a20', age: 0.45, tall: 1.05 }, pesc2: { base: 'pescatore', name: t('Un pescatore', 'Ein Fischer', 'Un pescador'), hat: 'cap', top: '#4d6b7a' } },
    words: ['il caffè', 'il dolce', 'ordinare', 'il conto', 'il cameriere'],
    pics: { 'il caffè': 'cup', 'il dolce': '🍰', ordinare: '🙋', 'il conto': '🧾', 'il cameriere': '🤵' },
    shots: [
      W('ews', 'low', 'pan', 'a long road along the evening sea', { d: 3.8, vista: 'place', score: 'home', chars: [], props: [bike(-0.8, -0.45)], 'in': J('match', 'sun', 0.6, 0.4, 0.3, 'still', '#ffcf6b') }),
      W('ws', 'eye', 'track', 'radio over the ride', { vista: 'place', sfx: 'radio', chars: [], props: [bike(-0.45, 0)],
        voice: true, who: 'rider', line: t('Pronto, parlo con il Nativos Coffee? Vorrei ordinare un caffè e un dolce.', 'Hallo, ist da das Nativos Coffee? Ich möchte einen Kaffee und ein Stück Kuchen bestellen.', 'Hola, ¿hablo con el Nativos Coffee? Quiero pedir un café y un pastel.') }),
      N('medium', 'ms', 'eye', 'static', 'the waiter at the counter', { set: 'cafe', time: 'dusk', chars: [C('cameriere', 0.2, 'happy', 0.4, { pose: 'phone', look: 'left' })], props: [{ id: '🍰', x: 0.55, y: 0.1 }],
        who: 'cameriere', line: t('Volentieri! È fortunato, è rimasto un solo pezzo di torta al cioccolato.', 'Sehr gern! Sie haben Glück, es ist noch genau ein Stück Schokoladentorte da.', '¡Con gusto! Tiene suerte, queda un solo trozo de tarta de chocolate.') }),
      W('ws', 'eye', 'static', 'a fisherman at the next table', { set: 'cafe', score: 'comic', chars: [C('pesc2', -0.3, 'sad', 0.5, { look: 'cameriere' }), C('cameriere', 0.4, 'worried', 0.4, { look: 'pesc2' })], props: [{ id: 'cup', x: -0.05, y: 0.1 }],
        who: 'pesc2', line: t('Oh no! Volevo ordinarla io. Oggi è il mio compleanno!', 'Oh nein, die wollte ich gerade bestellen! Ich habe doch heute Geburtstag.', '¡Oh, no, iba a pedirla yo! Hoy es mi cumpleaños.') }),
      W('ews', 'high', 'static', 'one bike under a golden sky', { vista: 'dunes', set: 'desert', time: 'golden', chars: [], props: [bike(-0.4, -0.1)],
        voice: true, who: 'rider', line: t('Allora la dividiamo! Tra dieci minuti sono lì.', 'Dann teilen wir sie uns einfach! Ich bin in zehn Minuten da.', '¡Entonces la compartimos! En diez minutos estoy ahí.') }),
      N('medium', 'mws', 'eye', 'static', 'the fisherman beams', { set: 'cafe', chars: [C('pesc2', -0.2, 'happy', 0.6, { look: 'right' })], props: [{ id: '🍰', x: 0.15, y: 0.1 }],
        who: 'pesc2', line: t('Che gentile! Il caffè lo pago io, e prendo un posto al sole.', 'Das ist aber nett! Dafür bezahle ich den Kaffee und halte uns einen Platz in der Sonne frei.', '¡Qué amable! El café lo pago yo, y te guardo un sitio al sol.') }),
      W('ws', 'low', 'static', 'the cafe, one lamp, two chairs', { time: 'dusk', set: 'cafe', chars: [C('cameriere', 0.35, 'happy', 0.5, { look: 'left' })], props: [{ id: 'lantern', x: -0.1, y: 0.1 }],
        who: 'cameriere', line: t('Perfetto, preparo due forchette. Vada piano, la torta non scappa!', 'Perfekt, ich lege zwei Gabeln hin. Fahren Sie vorsichtig, die Torte läuft nicht weg!', 'Perfecto, pongo dos tenedores. ¡Conduzca despacio, la tarta no se escapa!') }),
      W('ews', 'low', 'pull', 'towards the town in the evening sun', { d: 3, vista: 'city', chars: [], props: [bike(-0.1, 0.4)], out: J('match', 'sun', 0.6, 0.4, 0.3, 'still', '#ffcf6b') }),
      // ---- lesson
      { type: 'words', who: 'cameriere' },
      { type: 'rule', who: 'cameriere',
        rule: L(
          t('Quando parli di adesso o di ogni giorno, il verbo cambia con la persona: *ordino*, *ordini*, *ordina*.', 'Wenn du über jetzt oder jeden Tag sprichst, ändert sich das Verb mit der Person: *ordino*, *ordini*, *ordina*.', 'Cuando hablas de ahora o de cada día, el verbo cambia con la persona: *ordino*, *ordini*, *ordina*.'),
          t('Il verbo sta sempre al secondo posto: Ich *trinke* Kaffee. Heute *trinke* ich Kaffee.', 'Das Verb steht immer an zweiter Stelle: Ich *trinke* Kaffee. Heute *trinke* ich Kaffee.', 'El verbo va siempre en segundo lugar: Ich *trinke* Kaffee. Heute *trinke* ich Kaffee.'),
          t('Quando parli di adesso o di ogni giorno, il verbo cambia con la persona: *bebo*, *bebes*, *bebe*.', 'Wenn du über jetzt oder jeden Tag sprichst, ändert sich das Verb mit der Person: *bebo*, *bebes*, *bebe*.', 'Cuando hablas de ahora o de cada día, el verbo cambia con la persona: *bebo*, *bebes*, *bebe*.')),
        ex: [
          t('La mattina *bevo* sempre un caffè.', 'Morgens *trinke* ich immer einen Kaffee.', 'Por la mañana siempre *bebo* un café.'),
          t('Il cameriere *porta* il conto.', 'Der Kellner *bringt* die Rechnung.', 'El camarero *trae* la cuenta.'),
          t('Oggi *ordiniamo* anche un dolce.', 'Heute *bestellen* wir auch einen Nachtisch.', 'Hoy también *pedimos* un postre.')] },
      { type: 'check', who: 'cameriere',
        line: t('Che cosa beve di solito la mattina?', 'Was trinken Sie morgens normalerweise?', '¿Qué bebe normalmente por la mañana?'),
        options: [
          { ok: true, t: t('La mattina bevo un caffè.', 'Morgens trinke ich einen Kaffee.', 'Por la mañana bebo un café.'), re: good('Arriva subito!', 'Kommt sofort!', '¡Enseguida se lo traigo!') },
          { t: bad(t('La mattina bevo un caffè.', 'Morgens trinke ich einen Kaffee.', 'Por la mañana bebo un café.'), 'La mattina beve un caffè.', 'Morgens ich trinke einen Kaffee.', 'Por la mañana bebe un café.'), re: fix('bevo', 'morgens trinke ich', 'bebo') },
          { t: bad(t('La mattina bevo un caffè.', 'Morgens trinke ich einen Kaffee.', 'Por la mañana bebo un café.'), 'La mattina bero un caffè.', 'Morgens trinkt ich einen Kaffee.', 'Por la mañana beber un café.'), re: fix('bevo', 'morgens trinke ich', 'bebo') }],
        why: L(
          t('Parli di te, quindi il verbo finisce in *-o*: *bevo*.', 'Du sprichst über dich, also endet das Verb auf *-o*: *bevo*.', 'Hablas de ti, así que el verbo termina en *-o*: *bevo*.'),
          t('*Morgens* sta al primo posto, quindi subito dopo viene il verbo: *trinke ich*.', '*Morgens* steht an erster Stelle, also kommt gleich danach das Verb: *trinke ich*.', '*Morgens* va en primer lugar, así que después va el verbo: *trinke ich*.'),
          t('Parli di te, quindi il verbo finisce in *-o*: *bebo*.', 'Du sprichst über dich, also endet das Verb auf *-o*: *bebo*.', 'Hablas de ti, así que el verbo termina en *-o*: *bebo*.')) }
    ]
  };

  // ================================================================= bonus Driving school: today Aaron drives and you give the orders
  E.scuola_guida = {
    title: t('Oggi guida il maestro', 'Heute fährt der Fahrlehrer', 'Hoy conduce el profesor'),
    set: 'city', time: 'golden', tone: 'funny',
    words: ['a destra', 'il cartello', 'il semaforo', 'il parcheggio', "l'incrocio"],
    pics: { 'a destra': '➡️', 'il cartello': '🪧', 'il semaforo': '🚦', 'il parcheggio': '🅿️', "l'incrocio": '✖️' },
    shots: [
      W('ews', 'low', 'static', 'one traffic light in an empty desert', { d: 3.8, vista: 'dunes', set: 'desert', time: 'golden', weather: 'dust', score: 'comic', chars: [], props: [bike(-0.75, -0.4), { id: '🚦', x: 0.5 }], 'in': J('continue', 'prop:bike', 0.15, 0.75, 0.18, 'right', '#caa36a') }),
      W('ws', 'eye', 'static', 'the teacher beside his small car', { chars: [C('aaron', 0.25, 'proud', 0.5, { pose: 'hips', look: 'rider' }), R(-0.5, 'neutral', 0.3, { look: 'aaron' })], props: [{ id: '🚗', x: 0.65, s: 1.5 }],
        who: 'aaron', line: t('Benvenuto alla Scuola guida Aaron! Oggi guido io, e tu mi dici la strada.', 'Willkommen in der Fahrschule Aaron! Heute fahre ich, und du sagst mir den Weg.', '¡Bienvenido a la autoescuela Aaron! Hoy conduzco yo y tú me dices el camino.') }),
      W('ws', 'ground', 'track', 'off they go, dust behind', { voice: true, set: 'strada', time: 'golden', weather: 'dust', chars: [], props: [{ id: '🚗', x: -0.4, go: { x: 0.1 }, flip: true, s: 1.5 }],
        who: 'rider', line: t('Va bene. Vada dritto fino all\'incrocio e poi giri a destra!', 'Na gut. Fahren Sie geradeaus bis zur Kreuzung und dann rechts!', 'Vale. ¡Siga recto hasta el cruce y gire a la derecha!'), who2: 'aaron', line2: t('A destra, capito. Vedi come guido bene?', 'Rechts, alles klar. Siehst du, wie gut ich fahre?', 'A la derecha, entendido. ¿Ves qué bien conduzco?') }),
      N('close', 'cu', 'eye', 'zoom', 'he sees it first', { expr: 'shocked', k: 0.7, score: 'chase', chars: [R(-0.12, 'shocked', 0.7, { look: 'right' })],
        who: 'rider', line: t('Attento, un cartello di stop! Freni, freni!', 'Vorsicht, ein Stoppschild! Bremsen Sie!', '¡Cuidado, una señal de stop! ¡Frene, frene!') }),
      N('insert', 'cu', 'low', 'static', 'the sign, very close', { frame: 'insert', d: 1.4, prop: '🛑', shake: 0.7, hit: 'metal' }),
      W('ews', 'high', 'static', 'the car stands across an empty crossing', { vista: 'dunes', set: 'desert', time: 'golden', weather: 'dust', score: 'silence', chars: [], props: [{ id: '🚗', x: 0.05, rot: 0.1 }, { id: '🪧', x: 0.35 }],
        who: 'aaron', line: t('Mamma mia, per un pelo! Quel cartello non l\'avevo proprio visto.', 'Puh, das war knapp! Das Schild habe ich gar nicht gesehen.', '¡Madre mía, por poco! Esa señal no la había visto.') }),
      N('two', 'ms', 'eye', 'static', 'a peace offering', { score: 'comic', chars: [C('aaron', 0.3, 'sly', 0.4, { pose: 'reach', look: 'rider' }), R(-0.3, 'happy', 0.4, { look: 'aaron' })], props: [{ id: '🧀', by: 'aaron' }],
        who: 'aaron', line: t('Sei stato attento, bravo. Vuoi un pezzo del mio formaggio?', 'Du hast gut aufgepasst. Möchtest du ein Stück von meinem Käse?', 'Has estado muy atento. ¿Quieres un trozo de mi queso?'), who2: 'rider', line2: t('Volentieri, grazie!', 'Ja gern, danke!', '¡Sí, gracias!') }),
      W('ws', 'eye', 'track', 'now the rider drives', { vista: 'place', chars: [], props: [bike(-0.2, 0.76)],
        voice: true, who: 'aaron', line: t('Adesso tocca a te! E lascia stare il formaggio sulla strada, quello è mio.', 'Jetzt bist du dran! Den Käse auf der Straße lässt du aber liegen, der gehört mir.', '¡Ahora te toca a ti! Pero no toques el queso de la carretera, que es mío.'), out: J('continue', 'prop:bike', 0.88, 0.75, 0.18, 'right', '#caa36a') }),
      // ---- lesson
      { type: 'words', who: 'aaron' },
      { type: 'rule', who: 'aaron',
        rule: L(
          t('Quando spieghi la strada a un amico, usi l\'imperativo: *gira*, *prendi*, *vai*. Con il Lei: *giri*, *prenda*, *vada*.', 'Wenn du einem Freund den Weg erklärst: *gira*, *prendi*, *vai*. Wenn du jemanden siezt: *giri*, *prenda*, *vada*.', 'Cuando explicas el camino a un amigo: *gira*, *prendi*, *vai*. Con usted: *giri*, *prenda*, *vada*.'),
          t('Quando spieghi la strada a un amico, togli «du» e «-st»: *geh*, *fahr*. Con il Lei: *gehen Sie*, *fahren Sie*.', 'Wenn du einem Freund den Weg erklärst: *geh*, *fahr*. Wenn du jemanden siezt: *gehen Sie*, *fahren Sie*.', 'Cuando explicas el camino a un amigo: *geh*, *fahr*. Con usted: *gehen Sie*, *fahren Sie*.'),
          t('Quando spieghi la strada a un amico: *gira*, *toma*, *ve*. Con il Lei: *gire*, *tome*, *vaya*.', 'Wenn du einem Freund den Weg erklärst: *gira*, *toma*, *ve*. Wenn du jemanden siezt: *gire*, *tome*, *vaya*.', 'Cuando explicas el camino a un amigo: *gira*, *toma*, *ve*. Con usted: *gire*, *tome*, *vaya*.')),
        ex: [
          t('*Gira* a destra all\'incrocio!', '*Fahr* an der Kreuzung nach rechts!', '¡*Gira* a la derecha en el cruce!'),
          t('*Fermati* al semaforo e *leggi* il cartello!', '*Halt* an der Ampel an und *lies* das Schild!', '¡*Para* en el semáforo y *lee* la señal!'),
          t('*Lascia* la macchina nel parcheggio.', '*Lass* das Auto auf dem Parkplatz stehen.', '*Deja* el coche en el aparcamiento.')] },
      { type: 'check', who: 'aaron',
        line: t('Un amico cerca la stazione. Che cosa gli dici?', 'Ein Freund sucht den Bahnhof. Was sagst du zu ihm?', 'Un amigo busca la estación. ¿Qué le dices?'),
        options: [
          { ok: true, t: t('Prendi la prima strada a destra.', 'Nimm die erste Straße rechts.', 'Toma la primera calle a la derecha.'), re: good('Esatto, così arriva di sicuro.', 'Genau, so kommt er bestimmt an.', 'Exacto, así llega seguro.') },
          { t: bad(t('Prendi la prima strada a destra.', 'Nimm die erste Straße rechts.', 'Toma la primera calle a la derecha.'), 'Prendere la prima strada a destra.', 'Nehm die erste Straße rechts.', 'Tomar la primera calle a la derecha.'), re: fix('prendi', 'nimm', 'toma') },
          { t: bad(t('Prendi la prima strada a destra.', 'Nimm die erste Straße rechts.', 'Toma la primera calle a la derecha.'), 'Prende la prima strada a destra.', 'Nimmst die erste Straße rechts.', 'Tome la primera calle a la derecha.'), re: fix('prendi', 'nimm', 'toma') }],
        why: L(
          t('I verbi in *-ere* con «tu» finiscono in *-i*: *prendi!*', 'Verben auf *-ere* enden bei „tu“ auf *-i*: *prendi!*', 'Los verbos en *-ere* terminan con «tu» en *-i*: *prendi!*'),
          t('Du *nimmst* → *nimm!* La «i» resta, «-st» va via.', 'Du *nimmst* → *nimm!* Das „i“ bleibt, „-st“ fällt weg.', 'Du *nimmst* → *nimm!* La «i» se queda, «-st» desaparece.'),
          t('Tú *tomas* → *¡toma!* La «s» va via.', 'Tú *tomas* → *¡toma!* Das „s“ fällt weg.', 'Tú *tomas* → *¡toma!* La «s» desaparece.')) }
    ]
  };

  // ================================================================= bonus Il-Qaws: Guze's map, held upside down
  E.il_qaws = {
    title: t('La mappa al contrario', 'Die Karte steht auf dem Kopf', 'El mapa al revés'),
    set: 'cliffs', time: 'golden', tone: 'warm',
    words: ['il sentiero', 'a sinistra', 'la salita', 'la discesa', 'seguire'],
    pics: { 'il sentiero': '🥾', 'a sinistra': '⬅️', 'la salita': '📈', 'la discesa': '📉', seguire: '👣' },
    shots: [
      W('ews', 'high', 'pull', 'a tiny track in endless rock', { d: 3.8, vista: 'dunes', set: 'desert', time: 'golden', weather: 'dust', score: 'wonder', chars: [], props: [bike(-0.7, -0.4)], 'in': J('continue', 'prop:bike', 0.15, 0.75, 0.15, 'right', '#d8c49a') }),
      W('ws', 'low', 'static', 'radio over the ride', { vista: 'cliffs', sfx: 'radio', chars: [], props: [bike(-0.5, -0.1)],
        voice: true, who: 'guze', line: t('Campione, segui la mia mappa e arrivi a un arco di roccia bellissimo!', 'Champion, folge einfach meiner Karte, dann kommst du zu einem wunderschönen Felsbogen!', 'Campeón, sigue mi mapa y llegarás a un arco de roca precioso.') }),
      W('ews', 'high', 'static', 'the path ends in the air', { place: 0, score: 'comic', chars: [], props: [bike(-0.3, -0.25)],
        voice: true, who: 'rider', line: t('Seguo la mappa, ma qui a sinistra c\'è solo il mare!', 'Das mache ich ja, aber links von mir ist nur das Meer!', 'Lo sigo, pero aquí a la izquierda solo está el mar.') }),
      N('split', 'mcu', 'eye', 'static', 'Guze scratches his head', { otherTime: 'golden', radio: true, sfx: 'radio', set: 'officina', otherSet: 'cliffs', other: 'rider', otherExpr: 'confused', expr: 'confused', k: 0.5,
        who: 'guze', line: t('Strano, a sinistra c\'è la salita. Sei sicuro di tenere la mappa dritta?', 'Komisch, links müsste es bergauf gehen. Hältst du die Karte auch richtig herum?', 'Qué raro, a la izquierda está la subida. ¿Seguro que tienes el mapa del derecho?') }),
      N('insert', 'cu', 'top', 'static', 'the map is turned', { frame: 'insert', prop: 'map',
        who: 'rider', line: t('Un attimo… Oh, era al contrario!', 'Moment mal … Oh, die stand ja auf dem Kopf!', 'Un momento… ¡Oh, estaba al revés!') }),
      W('ews', 'low', 'crane', 'the arch rises behind the hill', { d: 4, vista: 'cliffs', score: 'wonder', chars: [], props: [bike(-0.6, -0.45)] }),
      W('ws', 'eye', 'static', 'a goat in the middle of the path', { score: 'comic', chars: [R(-0.5, 'happy', 0.4, { look: 'right' })], props: [{ id: '🐐', x: 0.35, s: 2.4 }],
        who: 'rider', line: t('Adesso lo vedo, è enorme! Però c\'è una capra in mezzo al sentiero.', 'Jetzt sehe ich den Felsbogen, der ist riesig! Aber mitten auf dem Weg steht eine Ziege.', '¡Ahora lo veo, es enorme! Pero hay una cabra en medio del camino.'), who2: 'guze', line2: t('Passa piano piano e non guardarla negli occhi!', 'Fahr ganz langsam vorbei und schau ihr nicht in die Augen!', '¡Pasa despacio y no la mires a los ojos!') }),
      W('ews', 'low', 'pull', 'down towards the arch', { vista: 'cliffs', time: 'dusk', chars: [], props: [bike(-0.1, 0.4)],
        voice: true, who: 'rider', line: t('Va bene. Prima la capra, poi la discesa!', 'Alles klar. Erst die Ziege, dann geht es bergab!', 'De acuerdo. ¡Primero la cabra y luego la bajada!'), out: J('continue', 'prop:bike', 0.7, 0.75, 0.15, 'right', '#d8c49a') }),
      // ---- lesson
      { type: 'words', who: 'guze' },
      { type: 'rule', who: 'guze',
        rule: L(
          t('Per dire a un amico dove andare: *segui*, *gira*, *vai*. Per dire di no: *non* e l\'infinito, *non girare*.', 'Wenn du einem Freund den Weg erklärst: *segui*, *gira*, *vai*. Beim Verbot nimmst du *non* und den Infinitiv: *non girare*.', 'Para decirle a un amigo adónde ir: *segui*, *gira*, *vai*. Para decir que no: *non girare*.'),
          t('Quando spieghi la strada a un amico: *geh*, *folg*, *nimm*. Quando non deve fare qualcosa: *geh nicht*.', 'Wenn du einem Freund den Weg erklärst: *geh*, *folg*, *nimm*. Wenn er etwas nicht tun soll: *geh nicht*.', 'Para decirle a un amigo adónde ir: *geh*, *folg*, *nimm*. Para decir que no: *geh nicht*.'),
          t('Per dire a un amico dove andare: *sigue*, *gira*, *ve*. Per dire di no: *no sigas*, *no gires*.', 'Wenn du einem Freund den Weg sagst: *sigue*, *gira*, *ve*. Wenn er etwas nicht tun soll: *no sigas*, *no gires*.', 'Para decirle a un amigo adónde ir: *sigue*, *gira*, *ve*. Para decir que no: *no sigas*, *no gires*.')),
        ex: [
          t('*Segui* il sentiero fino al mare.', '*Folg* dem Weg bis zum Meer.', '*Sigue* el camino hasta el mar.'),
          t('Dopo la salita *gira* a sinistra.', '*Geh* nach dem Anstieg nach links.', 'Después de la subida *gira* a la izquierda.'),
          t('*Non correre* in discesa!', '*Lauf* bergab nicht so schnell!', '¡*No corras* en la bajada!')] },
      { type: 'check', who: 'guze',
        line: t('Un\'amica cerca il mare. Che cosa le dici?', 'Eine Freundin sucht das Meer. Was sagst du zu ihr?', 'Una amiga busca el mar. ¿Qué le dices?'),
        options: [
          { ok: true, t: t('Vai sempre dritto e poi a sinistra.', 'Geh immer geradeaus und dann nach links.', 'Ve todo recto y luego a la izquierda.'), re: good('Benissimo, così lo trova subito.', 'Sehr gut, so findet sie es sofort.', 'Muy bien, así lo encuentra enseguida.') },
          { t: bad(t('Vai sempre dritto e poi a sinistra.', 'Geh immer geradeaus und dann nach links.', 'Ve todo recto y luego a la izquierda.'), 'Andare sempre dritto e poi a sinistra.', 'Gehst immer geradeaus und dann nach links.', 'Ir todo recto y luego a la izquierda.'), re: fix('vai', 'geh', 've') },
          { t: bad(t('Vai sempre dritto e poi a sinistra.', 'Geh immer geradeaus und dann nach links.', 'Ve todo recto y luego a la izquierda.'), 'Vada sempre dritto e poi a sinistra.', 'Gehe Sie immer geradeaus und dann nach links.', 'Vaya todo recto y luego a la izquierda.'), re: fix('vai', 'geh', 've') }],
        why: L(
          t('A un\'amica dici *vai*. *Vada* lo dici a una persona che non conosci.', 'Zu einer Freundin sagst du *vai*. *Vada* sagst du zu jemandem, den du siezt.', 'A una amiga le dices *vai*. *Vada* es para una persona que no conoces.'),
          t('Du *gehst* → *geh!* Senza «du» e senza «-st».', 'Du *gehst* → *geh!* Ohne „du“ und ohne „-st“.', 'Du *gehst* → *geh!* Sin «du» y sin «-st».'),
          t('A un\'amica dici *ve*. *Vaya* lo dici a una persona che non conosci.', 'Zu einer Freundin sagst du *ve*. *Vaya* sagst du zu jemandem, den du siezt.', 'A una amiga le dices *ve*. *Vaya* es para una persona que no conoces.')) }
    ]
  };

  // ================================================================= bonus Dingli rock: a race against the fastest goat of Malta
  E.dingli_rock = {
    title: t('La gara con la capra', 'Das Rennen gegen die Ziege', 'La carrera con la cabra'),
    set: 'cliffs', time: 'dawn', tone: 'triumph',
    words: ['salire', 'lento', 'veloce', 'cadere', 'provare'],
    pics: { salire: '🧗', lento: '🐌', veloce: '🐇', cadere: '🍂', provare: '🎯' },
    shots: [
      W('ews', 'low', 'tiltup', 'a wall of rock up to the clouds', { d: 4, vista: 'cliffs', weather: 'fog', score: 'wonder', chars: [], props: [bike(-0.75, -0.5)], 'in': J('continue', 'prop:bike', 0.13, 0.75, 0.13, 'right', '#8a9aa4') }),
      W('ws', 'low', 'static', 'very small before the wall', { sfx: 'radio', chars: [R(-0.45, 'shocked', 0.3, { look: 'up' })], props: [{ id: 'bike', x: -0.75 }],
        who: 'rider', line: t('Nonna, sono sotto le scogliere di Dingli. Qui la strada finisce, devo salire sulle rocce.', 'Nonna, ich stehe unter den Klippen von Dingli. Hier endet die Straße, ich muss die Felsen hoch.', 'Nonna, estoy bajo los acantilados de Dingli. Aquí acaba la carretera: tengo que subir por las rocas.') }),
      N('split', 'mcu', 'eye', 'static', 'she knows somebody there', { otherTime: 'dawn', radio: true, sfx: 'radio', set: 'cucina', otherSet: 'cliffs', other: 'rider', otherExpr: 'confused', expr: 'happy', k: 0.5,
        who: 'nonna', line: t('Allora stai attento: lì vive la capra più veloce di Malta!', 'Dann pass auf, da oben wohnt die schnellste Ziege von Malta!', '¡Pues ten cuidado: ahí vive la cabra más rápida de Malta!') }),
      W('ews', 'low', 'static', 'a goat as a silhouette on the rock', { voice: true, vista: 'cliffs', sun: 1, sil: 1, score: 'mystery', hit: 'warhorn', chars: [], props: [{ id: '🐐', x: 0.5, y: 0.52 }],
        who: 'rider', line: t('La vedo, è proprio sopra di me. Perché mi guarda così?', 'Die sehe ich, sie steht genau über mir. Warum schaut die mich denn so an?', 'La veo, está justo encima de mí. ¿Por qué me mira así?') }),
      W('ws', 'eye', 'static', 'goat and bike side by side', { voice: true, score: 'comic', sfx: 'radio', chars: [R(-0.45, 'confused', 0.4, { look: 'right' })], props: [{ id: '🐐', x: 0.3, s: 2.4 }],
        who: 'nonna', line: t('Vuole fare una gara con te. Lo fa con tutti, e finora ha sempre vinto lei.', 'Sie will ein Rennen gegen dich. Das macht sie mit jedem, und bis jetzt hat sie immer gewonnen.', 'Quiere hacer una carrera contigo. Lo hace con todos, y hasta ahora siempre ha ganado ella.') }),
      N('close', 'ecu', 'eye', 'static', 'eyes behind the goggles', { detail: 'eyes', d: 1.2, who: 'rider', expr: 'determined', k: 0.6, chars: [R(0, 'determined', 0.6, { goggles: 'eyes', look: 'right' })] }),
      W('ws', 'ground', 'static', 'start line, dust, silence', { weather: 'dust', score: 'silence', chars: [], props: [{ id: 'bike', x: -0.35, rider: true }, { id: '🐐', x: 0.15, s: 1.2, flip: true }],
        voice: true, who: 'rider', line: t('Va bene, capra, ci provo. Pronti, partenza, via!', 'Na gut, Ziege, ich versuche es. Auf die Plätze, fertig, los!', 'Vale, cabra, lo intento. Preparados, listos, ¡ya!'), who2: 'nonna', line2: t('Forza, tesoro, faccio il tifo per te!', 'Los, mein Schatz, ich drücke dir die Daumen!', '¡Vamos, cariño, yo te animo desde aquí!') }),
      W('ews', 'low', 'pan', 'two dots race up the rock', { d: 3, vista: 'cliffs', weather: 'dust', score: 'chase', hit: 'boom', chars: [], props: [{ id: '🐐', x: 0, go: { x: 0.6 }, flip: true }, bike(-0.2, 0.4)], out: J('continue', 'prop:bike', 0.7, 0.75, 0.13, 'right', '#8a9aa4') }),
      // ---- lesson
      { type: 'words', who: 'nonna' },
      { type: 'rule', who: 'nonna',
        rule: L(
          t('Quando parli di adesso o di ogni giorno, il verbo cambia con la persona: *salgo*, *sali*, *sale*.', 'Wenn du über jetzt oder jeden Tag sprichst, ändert sich das Verb mit der Person: *salgo*, *sali*, *sale*.', 'Cuando hablas de ahora o de cada día, el verbo cambia con la persona: *salgo*, *sali*, *sale*.'),
          t('Con alcuni verbi la *a* diventa *ä*: ich *falle*, du *fällst*, er *fällt*.', 'Bei manchen Verben wird aus *a* ein *ä*: ich *falle*, du *fällst*, er *fällt*.', 'En algunos verbos cambia también la vocal: ich *falle*, du *fällst*, er *fällt*.'),
          t('Quando parli di adesso o di ogni giorno, il verbo cambia con la persona: *subo*, *subes*, *sube*.', 'Wenn du über jetzt oder jeden Tag sprichst, ändert sich das Verb mit der Person: *subo*, *subes*, *sube*.', 'Cuando hablas de ahora o de cada día, el verbo cambia con la persona: *subo*, *subes*, *sube*.')),
        ex: [
          t('La capra *sale* veloce sulla roccia.', 'Die Ziege *läuft* schnell den Felsen hoch.', 'La cabra *sube* rápido por la roca.'),
          t('Io *sono* lento, ma non *cado* mai.', 'Ich *bin* langsam, aber ich *falle* nie hin.', 'Yo *soy* lento, pero nunca me *caigo*.'),
          t('Oggi *proviamo* una strada nuova.', 'Heute *probieren* wir einen neuen Weg aus.', 'Hoy *probamos* un camino nuevo.')] },
      { type: 'check', who: 'nonna',
        line: L(t('Come vai al lavoro ogni giorno?', 'Wie fährst du jeden Tag zur Arbeit?', '¿Cómo vas al trabajo cada día?'), t('Come corre la capra?', 'Wie läuft die Ziege?', '¿Cómo vas al trabajo cada día?'), t('Come vai al lavoro ogni giorno?', 'Wie fährst du jeden Tag zur Arbeit?', '¿Cómo vas al trabajo cada día?')),
        options: [
          { ok: true, t: L(t('Di solito vado in bici.', 'Meistens fahre ich mit dem Fahrrad.', 'Normalmente voy en bici.'), t('Corre molto veloce.', 'Sie läuft sehr schnell.', 'Corre muy rápido.'), t('Di solito vado in bici.', 'Meistens fahre ich mit dem Fahrrad.', 'Normalmente voy en bici.')), re: { expr: 'happy', line: L(t('Fai bene, tiene in forma!', 'Sehr gut, das hält fit!', '¡Haces bien, así estás en forma!'), t('Giusto, nessuno riesce a prenderla!', 'Richtig, niemand kann sie einholen!', '¡Correcto, nadie puede alcanzarla!'), t('Fai bene, tiene in forma!', 'Sehr gut, das hält fit!', '¡Haces bien, así estás en forma!')) } },
          { t: L(t('Di solito ando in bici.', 'Meistens fahre ich mit dem Fahrrad.', 'Normalmente voy en bici.'), t('Corre molto veloce.', 'Sie lauft sehr schnell.', 'Corre muy rápido.'), t('Di solito vado in bici.', 'Meistens fahre ich mit dem Fahrrad.', 'Normalmente ir en bici.')), re: { expr: 'neutral', line: L(t('Quasi! Qui si dice «vado».', 'Fast! Hier sagt man „vado“.', '¡Casi! Aquí se dice «vado».'), t('Quasi! Con «sie» la «a» diventa «ä»: «sie läuft».', 'Fast! Bei „sie“ wird aus „a“ ein „ä“: „sie läuft“.', '¡Casi! Con «sie» la «a» pasa a «ä»: «sie läuft».'), t('Quasi! Qui si dice «voy».', 'Fast! Hier sagt man „voy“.', '¡Casi! Aquí se dice «voy».')) } },
          { t: L(t('Di solito va in bici.', 'Meistens fahre ich mit dem Fahrrad.', 'Normalmente voy en bici.'), t('Corrono molto veloci.', 'Sie laufen sehr schnell.', 'Corre muy rápido.'), t('Di solito vado in bici.', 'Meistens fahre ich mit dem Fahrrad.', 'Normalmente va en bici.')), re: { expr: 'neutral', line: L(t('Quasi! Qui si dice «vado».', 'Fast! Hier sagt man „vado“.', '¡Casi! Aquí se dice «vado».'), t('Così parli di più capre. Qui è una sola: «sie läuft».', 'So sprichst du von mehreren Ziegen. Hier ist es nur eine: „sie läuft“.', 'Así hablas de varias cabras. Aquí es solo una: «sie läuft».'), t('Quasi! Qui si dice «voy».', 'Fast! Hier sagt man „voy“.', '¡Casi! Aquí se dice «voy».')) } }],
        why: L(
          t('*Andare* è irregolare: io *vado*, tu *vai*, lui *va*.', '*Andare* ist unregelmäßig: io *vado*, tu *vai*, lui *va*.', '*Andare* es irregular: io *vado*, tu *vai*, lui *va*.'),
          t('*Laufen* cambia vocale: ich *laufe*, du *läufst*, sie *läuft*.', '*Laufen* bekommt ein *ä*: ich *laufe*, du *läufst*, sie *läuft*.', '*Laufen* cambia de vocal: ich *laufe*, du *läufst*, sie *läuft*.'),
          t('*Ir* è irregolare: yo *voy*, tú *vas*, él *va*.', '*Ir* ist unregelmäßig: yo *voy*, tú *vas*, él *va*.', '*Ir* es irregular: yo *voy*, tú *vas*, él *va*.')) }
    ]
  };
  // ================================================================= bonus Wied Babu: a suitcase at the bottom of the gorge
  E.wied_babu = {
    title: t('La valigia nella gola', 'Der Koffer in der Schlucht', 'La maleta en el barranco'),
    set: 'cliffs', time: 'dusk', tone: 'sad',
    words: ['la valigia', 'la chiave', 'perdere', 'arrivare', 'il ritardo'],
    pics: { 'la valigia': '🧳', 'la chiave': 'key', perdere: '🕳️', arrivare: '🏁', 'il ritardo': 'clock' },
    shots: [
      W('ews', 'high', 'crane', 'a deep dark cut in the land', { d: 4, vista: 'cliffs', score: 'mystery', chars: [], props: [bike(-0.75, -0.45)], 'in': J('continue', 'prop:bike', 0.14, 0.75, 0.13, 'right', '#a8623a') }),
      W('ws', 'high', 'static', 'at the bottom, rock on both sides', { sfx: 'radio', chars: [R(-0.45, 'shocked', 0.3, { look: 'right' })], props: [{ id: '🧳', x: 0.3 }],
        who: 'rider', line: t('Ġużè, sono arrivato in fondo alla gola. Qui qualcuno ha perso una valigia!', 'Ġużè, ich bin unten in der Schlucht angekommen. Hier hat jemand einen Koffer verloren!', 'Ġużè, he llegado al fondo del barranco. ¡Aquí alguien ha perdido una maleta!') }),
      N('split', 'mcu', 'eye', 'static', 'curious, over the radio', { otherTime: 'dusk', radio: true, sfx: 'radio', set: 'officina', otherSet: 'cliffs', other: 'rider', otherExpr: 'thinking', expr: 'thinking', k: 0.4,
        who: 'guze', line: t('Una valigia? C\'è scritto un nome?', 'Einen Koffer? Steht denn ein Name drauf?', '¿Una maleta? ¿Pone algún nombre?'), who2: 'rider', line2: t('Sì: «Capitano, traghetto di Gozo». E la chiave è ancora dentro.', 'Ja: „Kapitän, Fähre nach Gozo“. Der Schlüssel steckt sogar noch.', 'Sí: «Capitán, ferry de Gozo». La llave todavía está puesta.') }),
      N('insert', 'cu', 'top', 'static', 'an old letter in the suitcase', { frame: 'insert', prop: 'letter', score: 'silence',
        who: 'rider', line: t('Ho trovato una lettera. Aspetta, te la leggo.', 'Da liegt ein Brief drin. Warte, ich lese ihn dir vor.', 'He encontrado una carta. Espera, te la leo.') }),
      W('ews', 'low', 'push', 'a ferry in the last light', { voice: true, set: 'mare', time: 'golden', score: 'grief', chars: [], props: [{ id: 'ferry', x: -0.2, y: 0.28, s: 2, on: 1, go: { x: 0 } }],
        who: 'rider', line: t('«Cari passeggeri, oggi è il mio ultimo viaggio. Grazie di tutto, siete stati la mia famiglia.»', '„Liebe Fahrgäste, heute ist meine letzte Fahrt. Danke für alles, ihr wart für mich wie eine Familie.“', '«Queridos pasajeros, hoy es mi último viaje. Gracias por todo, habéis sido mi familia».') }),
      W('ws', 'eye', 'static', 'small figure with the open suitcase', { voice: true, score: 'home', sfx: 'radio', chars: [R(-0.3, 'sad', 0.4, { look: 'right' })], props: [{ id: '🧳', x: 0.05 }],
        who: 'guze', line: t('Povero capitano! Voleva molto bene ai suoi passeggeri.', 'Der arme Kapitän! Er hat seine Fahrgäste wirklich gemocht.', '¡Pobre capitán! Quería mucho a sus pasajeros.'), who2: 'rider', line2: t('Porto la valigia con me. Quando lo incontro, gliela restituisco.', 'Ich nehme den Koffer mit. Wenn ich den Kapitän treffe, gebe ich ihm alles zurück.', 'Me llevo la maleta. Cuando lo encuentre, se la devuelvo.') }),
      N('insert', 'ecu', 'ground', 'static', 'stones fly from the wheel', { frame: 'insert', d: 1.1, prop: 'wheel', shake: 0.3 }),
      W('ews', 'low', 'pull', 'up out of the gorge, into the light', { d: 3.2, vista: 'cliffs', time: 'dusk', weather: 'dust', score: 'wonder', chars: [], props: [bike(-0.1, 0.35)], out: J('continue', 'prop:bike', 0.67, 0.75, 0.13, 'right', '#a8623a') }),
      // ---- lesson
      { type: 'words', who: 'guze' },
      { type: 'rule', who: 'guze',
        rule: L(
          t('Per raccontare che cosa è successo, usi *ho* o *sono* e il participio: *ho perso*, *sono arrivato*.', 'Wenn du erzählst, was passiert ist, nimmst du *ho* oder *sono* und das Partizip: *ho perso*, *sono arrivato*.', 'Para contar qué ha pasado, usas *ho* o *sono* y el participio: *ho perso*, *sono arrivato*.'),
          t('Per raccontare che cosa è successo, usi *haben* o *sein*. Il participio va alla fine: Ich *bin* gestern *angekommen*.', 'Wenn du erzählst, was passiert ist, nimmst du *haben* oder *sein*. Das Partizip steht am Ende: Ich *bin* gestern *angekommen*.', 'Para contar qué ha pasado, usas *haben* o *sein*. El participio va al final: Ich *bin* gestern *angekommen*.'),
          t('Per raccontare che cosa è successo, usi *he*, *has*, *ha* e il participio: *he perdido*, *he llegado*.', 'Wenn du erzählst, was passiert ist, nimmst du *he*, *has*, *ha* und das Partizip: *he perdido*, *he llegado*.', 'Para contar qué ha pasado, usas *he*, *has*, *ha* y el participio: *he perdido*, *he llegado*.')),
        ex: [
          t('*Ho perso* la chiave della valigia.', 'Ich *habe* den Kofferschlüssel *verloren*.', '*He perdido* la llave de la maleta.'),
          t('Il treno *è arrivato* con un\'ora di ritardo.', 'Der Zug *ist* mit einer Stunde Verspätung *angekommen*.', 'El tren *ha llegado* con una hora de retraso.'),
          t('Che cosa *hai fatto* oggi?', 'Was *hast* du heute *gemacht*?', '¿Qué *has hecho* hoy?')] },
      { type: 'check', who: 'guze',
        line: t('Come sei arrivato qui?', 'Wie bist du hierhergekommen?', '¿Cómo has llegado hasta aquí?'),
        options: [
          { ok: true, t: t('Sono venuto in traghetto.', 'Ich bin mit der Fähre gekommen.', 'He venido en ferry.'), re: good('Bene! Con il mare calmo è un bel viaggio.', 'Schön! Bei ruhigem Meer ist das eine tolle Fahrt.', '¡Qué bien! Con el mar en calma es un viaje bonito.') },
          { t: bad(t('Sono venuto in traghetto.', 'Ich bin mit der Fähre gekommen.', 'He venido en ferry.'), 'Ho venuto in traghetto.', 'Ich habe mit der Fähre gekommen.', 'He venir en ferry.'), re: fix('sono venuto', 'ich bin … gekommen', 'he venido') },
          { t: bad(t('Sono venuto in traghetto.', 'Ich bin mit der Fähre gekommen.', 'He venido en ferry.'), 'Sono venire in traghetto.', 'Ich bin mit der Fähre kommen.', 'Soy venido en ferry.'), re: fix('sono venuto', 'ich bin … gekommen', 'he venido') }],
        why: L(t('Con verbi come *venire* e *arrivare* usi *essere*.', 'Bei Verben wie *venire* und *arrivare* nimmst du *essere*.', 'En español usas siempre *haber*: *he*, *has*, *ha*. El participio de *venir* es *venido*.'), t('Con i verbi di movimento usi *sein*, e il participio va alla fine: *gekommen*.', 'Bei Verben der Bewegung nimmst du *sein*, und das Partizip steht am Ende: *gekommen*.', 'En español usas siempre *haber*: *he*, *has*, *ha*. El participio de *venir* es *venido*.'), t('Con verbi come *venire* e *arrivare* usi *essere*.', 'Im Spanischen nimmst du immer *haber*: *he*, *has*, *ha*. Das Partizip von *venir* ist *venido*.', 'En español usas siempre *haber*: *he*, *has*, *ha*. El participio de *venir* es *venido*.')) }
    ]
  };

  // ================================================================= bonus Francesco's school (boss): Guze's letter to Nonna is in the teacher's hands
  E.aula_francesco = {
    title: t('La lettera di Ġużè', 'Ġużès Brief', 'La carta de Ġużè'),
    set: 'city', time: 'dusk', tone: 'funny',
    cast: { custode: { base: 'pescivendola', name: t('La custode', 'Die Hausmeisterin', 'La conserje'), hat: 'headscarf', outfit: 'overalls', top: '#5a6b7a', glasses: 'none', age: 0.7 } },
    words: ['la scuola', 'la finestra', 'il portone', 'la gente', 'antico'],
    pics: { 'la scuola': '🏫', 'la finestra': '🪟', 'il portone': '🚪', 'la gente': '👥', antico: '🏺' },
    shots: [
      W('ews', 'low', 'push', 'an old school, one lit window', { d: 4, weather: 'dust', score: 'mystery', chars: [], props: [bike(-0.8, -0.5)], 'in': J('match', 'window', 0.63, 0.42, 0.1, 'still', '#ffe070') }),
      W('ws', 'eye', 'track', 'radio over the ride', { time: 'dusk', vista: 'dunes', set: 'strada', sfx: 'radio', chars: [], props: [bike(-0.45, 0)],
        voice: true, who: 'guze', line: t('Campione, ho bisogno di te! Ho dimenticato una lettera nella vecchia scuola.', 'Champion, ich brauche dich! Ich habe in der alten Schule einen Brief liegen lassen.', '¡Campeón, te necesito! Me he dejado una carta en la escuela vieja.') }),
      N('split', 'mcu', 'eye', 'static', 'he turns red', { otherTime: 'dusk', radio: true, sfx: 'radio', set: 'city', otherSet: 'officina', other: 'guze', otherExpr: 'worried', expr: 'thinking', k: 0.4,
        who: 'rider', line: t('Che lettera?', 'Was denn für einen Brief?', '¿Qué carta?'), who2: 'guze', line2: t('Una lettera per Carmela, e molto personale. Non voglio che il professor Francesco la legga!', 'Einen Brief an Carmela, und der ist sehr persönlich. Professor Francesco darf ihn auf keinen Fall lesen!', 'Una carta para Carmela, y muy personal. ¡No quiero que el profesor Francesco la lea!') }),
      W('ws', 'low', 'static', 'a huge old gate, a small caretaker', { score: 'comic', chars: [C('custode', 0.35, 'neutral', 0.3, { pose: 'hold', look: 'rider' }), R(-0.4, 'happy', 0.3, { look: 'custode' })], props: [{ id: 'key', by: 'custode' }],
        who: 'rider', line: t('Buonasera! Cerco una lettera che un mio amico ha dimenticato qui.', 'Guten Abend! Ich suche einen Brief, den ein Freund von mir hier vergessen hat.', '¡Buenas tardes! Busco una carta que un amigo mío ha olvidado aquí.') }),
      N('medium', 'ms', 'eye', 'static', 'she points up', { chars: [C('custode', 0.2, 'worried', 0.4, { pose: 'point', look: 'up' })],
        who: 'custode', line: t('Ce l\'ha il professore. È lassù e sta correggendo gli errori con la penna rossa.', 'Den hat der Professor. Er sitzt da oben und verbessert gerade die Fehler mit dem Rotstift.', 'La tiene el profesor. Está ahí arriba, corrigiendo los errores con el bolígrafo rojo.') }),
      W('ews', 'low', 'static', 'his shadow in the lit window', { time: 'night', hit: 'boom', score: 'dread', chars: [R(-0.6, 'shocked', 0.4, { look: 'up', behind: true })],
        who: 'rider', line: t('Oh no! Ġużè, il professore sta già leggendo la tua lettera!', 'Oh nein! Ġużè, der Professor liest deinen Brief schon!', '¡Oh, no! Ġużè, ¡el profesor ya está leyendo tu carta!') }),
      N('close', 'cu', 'eye', 'static', 'pure horror', { time: 'night', set: 'officina', sfx: 'radio', score: 'comic', expr: 'scared', k: 0.6, chars: [C('guze', 0.12, 'scared', 0.6, { look: 'left' })],
        who: 'guze', line: t('Allora vai a riprenderla, prima che la faccia vedere a Carmela!', 'Dann hol ihn zurück, bevor er ihn Carmela zeigt!', '¡Entonces recupérala antes de que se la enseñe a Carmela!') }),
      W('ews', 'low', 'push', 'a small rider before a big school', { time: 'night', score: 'march', chars: [R(-0.5, 'determined', 0.5, { look: 'up' })],
        who: 'rider', line: t('Tranquillo, ci penso io!', 'Keine Sorge, ich kümmere mich darum!', '¡Tranquilo, yo me encargo!'), out: J('match', 'window', 0.63, 0.42, 0.1, 'still', '#ffe070') }),
      // ---- lesson
      { type: 'words', who: 'custode' },
      { type: 'rule', who: 'custode',
        rule: L(
          t('Dopo *voglio che*, *spero che* e *penso che* il verbo cambia: legge → *legga*, è → *sia*, apre → *apra*.', 'Nach *voglio che*, *spero che* und *penso che* ändert sich das Verb: legge → *legga*, è → *sia*, apre → *apra*.', 'Después de *voglio che*, *spero che* y *penso che* cambia el verbo: legge → *legga*, è → *sia*, apre → *apra*.'),
          t('Alla domanda «dove?», dopo *in*, *an*, *auf*, *vor* e *neben* ci vuole il dativo: *in der* Schule.', 'Fragst du „wo?“, steht nach *in*, *an*, *auf*, *vor* und *neben* der Dativ: *in der* Schule.', 'Después de *in*, *an*, *auf*, *vor* y *neben* preguntas «¿dónde?»: entonces va el dativo, *in der* Schule.'),
          t('Dopo *quiero que*, *espero que* e *es importante que* il verbo cambia: lee → *lea*, abre → *abra*.', 'Nach *quiero que*, *espero que* und *es importante que* ändert sich das Verb: lee → *lea*, abre → *abra*.', 'Después de *quiero que*, *espero que* y *es importante que* cambia el verbo: lee → *lea*, abre → *abra*.')),
        ex: [
          L(t('Penso che la scuola *sia* molto antica.', 'Ich glaube, die Schule ist sehr alt.', 'Creo que la escuela es muy antigua.'), t('I bambini sono nella scuola antica.', 'Die Kinder sind *in der* alten Schule.', 'Los niños están en la escuela antigua.'), t('È importante che la scuola sia aperta.', 'Es ist wichtig, dass die Schule offen ist.', 'Es importante que la escuela *esté* abierta.')),
          L(t('Voglio che tu *chiuda* la finestra.', 'Ich will, dass du das Fenster zumachst.', 'Quiero que cierres la ventana.'), t('Il gatto è seduto alla finestra.', 'Die Katze sitzt *am* Fenster.', 'El gato está sentado en la ventana.'), t('Voglio che tu chiuda la finestra.', 'Ich will, dass du das Fenster zumachst.', 'Quiero que *cierres* la ventana.')),
          L(t('Spero che la gente *aspetti* davanti al portone.', 'Ich hoffe, dass die Leute vor dem Tor warten.', 'Espero que la gente llegue pronto.'), t('La gente aspetta davanti al portone.', 'Die Leute warten *vor dem* Tor.', 'La gente espera delante de la puerta.'), t('Spero che la gente arrivi presto.', 'Ich hoffe, dass die Leute bald kommen.', 'Espero que la gente *llegue* pronto.'))] },
      { type: 'check', who: 'custode',
        line: L(t('Dov\'è il professore a quest\'ora?', 'Wo ist der Professor um diese Zeit?', '¿Dónde está el profesor a esta hora?'), t('Dov\'è il professore?', 'Wo ist denn der Professor?', '¿Dónde está el profesor?'), t('Che cosa vuole il professore?', 'Was will der Professor?', '¿Qué quiere el profesor?')),
        options: [
          { ok: true, t: L(t('Penso che sia a scuola.', 'Ich glaube, er ist in der Schule.', 'Creo que está en la escuela.'), t('È a scuola.', 'Er ist in der Schule.', 'Está en la escuela.'), t('Vuole che leggiamo di più.', 'Er will, dass wir mehr lesen.', 'Quiere que leamos más.')), re: good('Eh sì, è sempre così!', 'Ja, so ist er eben!', '¡Sí, él es así!') },
          { t: L(t('Penso che è a scuola.', 'Ich glaube, er ist in der Schule.', 'Creo que está en la escuela.'), t('È a scuola.', 'Er ist in die Schule.', 'Está en la escuela.'), t('Vuole che leggiamo di più.', 'Er will, dass wir mehr lesen.', 'Quiere que leemos más.')), re: fix('penso che sia', 'in der Schule', 'quiere que leamos') },
          { t: L(t('Penso che essere a scuola.', 'Ich glaube, er ist in der Schule.', 'Creo que está en la escuela.'), t('È a scuola.', 'Er ist in dem Schule.', 'Está en la escuela.'), t('Vuole che leggiamo di più.', 'Er will, dass wir mehr lesen.', 'Quiere que leer más.')), re: fix('penso che sia', 'in der Schule', 'quiere que leamos') }],
        why: L(
          t('Dopo *penso che* non dici *è*, ma *sia*.', 'Nach *penso che* sagst du nicht *è*, sondern *sia*.', 'Después de *penso che* no dices *è*, sino *sia*.'),
          t('Alla domanda «dove?» *die* diventa *der*: in *der* Schule.', 'Auf die Frage „wo?“ wird *die* zu *der*: in *der* Schule.', 'A la pregunta «¿dónde?», *die* Schule pasa a *der* Schule.'),
          t('Dopo *quiere que* il verbo cambia: leemos → *leamos*.', 'Nach *quiere que* ändert sich das Verb: leemos → *leamos*.', 'Después de *quiere que* cambia el verbo: leemos → *leamos*.')) }
    ]
  };

  // ================================================================= bonus Ta' Cenc: the giant shows his grandfather's tracks, and is afraid of goats
  E.ta_cenc = {
    title: t('Le tracce del nonno', 'Die Spuren vom Großvater', 'Las huellas del abuelo'),
    set: 'desert', time: 'golden', tone: 'warm',
    words: ['il gigante', 'il megalite', 'preistorico', 'la storia', 'scoprire'],
    pics: { 'il gigante': '🧌', 'il megalite': 'stone', preistorico: '🦴', 'la storia': 'book', scoprire: '🔎' },
    shots: [
      W('ews', 'eye', 'pan', 'a stone plain, a giant on the horizon', { d: 4.2, vista: 'dunes', weather: 'dust', score: 'wonder', chars: [], props: [bike(-0.6, -0.3)], 'in': J('continue', 'prop:bike', 0.2, 0.8, 0.13, 'right', '#c08a3e') }),
      W('ws', 'low', 'static', 'huge friend, tiny friend', { vista: 'place', score: 'home', chars: [R(-0.6, 'happy', 0.5, { pose: 'wave', look: 'right' }), C('gigante', 0.32, 'happy', 0.4, { look: 'left', s: 1.9 })],
        who: 'gigante', line: t('Ciao, piccolo amico! Che bello, sei venuto a trovarmi!', 'Hallo, kleiner Freund! Schön, dass du mich besuchst!', '¡Hola, pequeño amigo! ¡Qué bien que vengas a verme!') }),
      W('ws', 'high', 'static', 'long ruts in the rock', { chars: [R(-0.4, 'thinking', 0.4, { pose: 'point', look: 'down' }), C('gigante', 0.4, 'happy', 0.4, { look: 'rider', s: 1.4 })],
        who: 'rider', line: t('Ciao, Pawlu! Che cosa sono queste tracce nella roccia?', 'Hallo, Pawlu! Was sind das denn für Spuren im Felsen?', '¡Hola, Pawlu! ¿Qué son estas huellas en la roca?') }),
      N('medium', 'cowboy', 'low', 'static', 'proud of his family', { chars: [C('gigante', 0.18, 'proud', 0.5, { pose: 'hips', look: 'left' })],
        who: 'gigante', line: t('Le ha fatte mio nonno! Ogni giorno passava di qui con il carro pieno di pietre.', 'Die sind von meinem Großvater! Er fuhr hier jeden Tag mit einem Wagen voller Steine entlang.', '¡Son de mi abuelo! Cada día pasaba por aquí con un carro lleno de piedras.') }),
      W('ews', 'low', 'push', 'the grandfather as a shadow in the dust', { d: 3.6, vista: 'temple', time: 'dusk', sil: 1, weather: 'dust', score: 'wonder', chars: [C('gigante', 0.3, 'neutral', 0.4, { look: 'left', s: 2.4 })] }),
      W('ws', 'eye', 'static', 'two friends look at the plain', { chars: [R(-0.35, 'shocked', 0.3, { look: 'gigante' }), C('gigante', 0.35, 'happy', 0.4, { look: 'away', s: 1.4 })],
        who: 'rider', line: t('Doveva essere fortissimo! Non aveva paura di niente?', 'Der muss ja unglaublich stark gewesen sein! Hatte er vor gar nichts Angst?', '¡Debía de ser fortísimo! ¿No tenía miedo de nada?'), who2: 'gigante', line2: t('Solo delle capre. E anch\'io, se devo essere sincero.', 'Nur vor Ziegen. Ich übrigens auch, wenn ich ehrlich bin.', 'Solo de las cabras. Yo también, si te soy sincero.') }),
      N('insert', 'cu', 'eye', 'static', 'a goat looks into the picture', { frame: 'insert', d: 2, prop: '🐐', score: 'comic', hit: 'boom' }),
      W('ews', 'eye', 'pull', 'the giant runs, the earth shakes', { vista: 'dunes', weather: 'dust', shake: 0.4, chars: [C('gigante', 0.2, 'scared', 0.6, { exit: 'right' })], props: [bike(-0.4, 0.3)],
        voice: true, who: 'rider', line: t('Pawlu, aspetta! La porto via io, è piccolissima!', 'Pawlu, bleib hier! Die Ziege da ist doch winzig, ich bringe sie weg.', '¡Pawlu, espera! ¡Yo me la llevo, si es pequeñísima!'), out: J('continue', 'prop:bike', 0.65, 0.8, 0.13, 'right', '#c08a3e') }),
      // ---- lesson
      { type: 'words', who: 'gigante' },
      { type: 'rule', who: 'gigante',
        rule: L(
          t('Per raccontare che cosa facevi sempre una volta, usi l\'imperfetto: *passavo*, *passavi*, *passava*.', 'Wenn du erzählst, was früher immer so war, nimmst du das Imperfekt: *passavo*, *passavi*, *passava*.', 'Para contar lo que hacías siempre antes, usas el imperfecto: *passavo*, *passavi*, *passava*.'),
          t('Per raccontare com\'era una volta, usi il Präteritum: ich habe → ich *hatte*, es gibt → es *gab*.', 'Wenn du erzählst, wie es früher war, nimmst du das Präteritum: ich habe → ich *hatte*, es gibt → es *gab*.', 'Para contar cómo era antes, usas el Präteritum: ich habe → ich *hatte*, es gibt → es *gab*.'),
          t('Per raccontare che cosa facevi sempre una volta, usi l\'imperfetto: *pasaba*, *tenía*, *iba*.', 'Wenn du erzählst, was früher immer so war, nimmst du das Imperfekt: *pasaba*, *tenía*, *iba*.', 'Para contar lo que hacías siempre antes, usas el imperfecto: *pasaba*, *tenía*, *iba*.')),
        ex: [
          L(t('Il gigante *portava* un megalite sulla testa.', 'Der Riese trug einen Megalithen auf dem Kopf.', 'El gigante *llevaba* un megalito en la cabeza.'), t('Il gigante portava una pietra pesante sulla testa.', 'Der Riese *trug* einen schweren Stein auf dem Kopf.', 'El gigante *llevaba* un megalito en la cabeza.'), t('Il gigante *portava* un megalite sulla testa.', 'Der Riese trug einen Megalithen auf dem Kopf.', 'El gigante *llevaba* un megalito en la cabeza.')),
          t('Mio nonno mi *raccontava* storie di animali preistorici.', 'Mein Opa *erzählte* mir Geschichten von Tieren aus der Urzeit.', 'Mi abuelo me *contaba* historias de animales prehistóricos.'),
          t('Da bambini *volevamo* scoprire tutto.', 'Als Kinder *wollten* wir alles entdecken.', 'De niños *queríamos* descubrirlo todo.')] },
      { type: 'check', who: 'gigante',
        line: t('Che cosa facevi d\'estate, da bambino?', 'Was hast du als Kind im Sommer immer gemacht?', '¿Qué hacías en verano, de niño?'),
        options: [
          { ok: true, t: t('Andavo ogni giorno al mare.', 'Ich ging jeden Tag ans Meer.', 'Iba todos los días al mar.'), re: good('Anch\'io, ma l\'acqua mi arrivava solo ai piedi!', 'Ich auch, aber mir ging das Wasser nur bis zu den Füßen!', '¡Yo también, pero el agua solo me llegaba a los pies!') },
          { t: bad(t('Andavo ogni giorno al mare.', 'Ich ging jeden Tag ans Meer.', 'Iba todos los días al mar.'), 'Andrò ogni giorno al mare.', 'Ich gehte jeden Tag ans Meer.', 'Voy todos los días al mar.'), re: fix('andavo', 'ich ging', 'iba') },
          { t: bad(t('Andavo ogni giorno al mare.', 'Ich ging jeden Tag ans Meer.', 'Iba todos los días al mar.'), 'Andavi ogni giorno al mare.', 'Ich gingst jeden Tag ans Meer.', 'Ía todos los días al mar.'), re: fix('andavo', 'ich ging', 'iba') }],
        why: L(
          t('Io → *andavo*, tu → *andavi*, lui → *andava*.', 'Io → *andavo*, tu → *andavi*, lui → *andava*.', 'Io → *andavo*, tu → *andavi*, lui → *andava*.'),
          t('*Gehen* è irregolare: ich *ging*, du *gingst*, er *ging*.', '*Gehen* ist unregelmäßig: ich *ging*, du *gingst*, er *ging*.', '*Gehen* es irregular: ich *ging*, du *gingst*, er *ging*.'),
          t('*Ir* è irregolare: yo *iba*, tú *ibas*, él *iba*.', '*Ir* ist unregelmäßig: yo *iba*, tú *ibas*, él *iba*.', '*Ir* es irregular: yo *iba*, tú *ibas*, él *iba*.')) }
    ]
  };
})();
