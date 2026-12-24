/* quests.js — RB.quests: side quests. Every quest is a small story of its own: a start scene, 2-4 stages, a twist with a
   decision, an ending that changes something, and a keepsake for the shelf in the quest log.

   State (core.js normalizes with RB.quests.normalize):
     save.quests = { on: {questId: {stage, n, m, t}}, done: {questId: 1}, track: questId|null }
       n = progress of the stage, m = bits of the things already found, t = finished rides that missed the goal (each one relaxes it)
     decisions live in save.story.flags as 'q_<questId>', friendships in save.story.bonds.
   API  open(done) log · talk(id, done) · markers(view 'sopra'|'sotto'|'cielo'|'tempo') → at most 3 per world [{id, x, y, state 'new'|'active', kind, icon, title, target, tracked}]
        film(id, {canvas…}) or film(id, done) a finished quest as a film · filmSeconds(id) · filmPrepare(id, canvas) · scene(id, 'start'|'talk'|'end', stage) the shots
        rideStart(session) · update(session, dt) · draw(ctx, v) · accept / drop / track(id) · state(id) · normalize(obj) · list
   A ride counts when it is FINISHED (bus 'screen' → results of a level). Bus out: 'quest' {id, stage, state 'start'|'stage'|'done'}.
   Loads in plain node. */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};
  var DOC = (typeof document !== 'undefined') ? document : null;
  var MAX_ON = 3, PI = Math.PI, TAU = PI * 2;
  var VIEW = { sopra: 1, sotto: 2, cielo: 3, tempo: 4 };

  function L3(it, de, es) { return { it: it, de: de, es: es }; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function int0(v) { return Math.max(0, Math.floor(num(v, 0))); }
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function log(e) { if (root.console && console.error) console.error('[quests]', e); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function T(o) {
    try { if (RB.italian && RB.italian.pair) { var p = RB.italian.pair(o); if (p && p.main) return p; } } catch (e) { }
    return { main: o.it, help: o.de, mainLang: 'it', helpLang: 'de' };
  }
  function M(o) { return T(o).main; }
  function pairHTML(o, tag) { var p = T(o); tag = tag || 'b'; return '<' + tag + '>' + esc(p.main) + '</' + tag + '>' + (p.help ? '<span class="qst-help">' + esc(p.help) + '</span>' : ''); }
  function fill(o, n) { function f(s) { return String(s).replace(/\{n\}/g, n); } return L3(f(o.it), f(o.de), f(o.es)); }
  function sfx(n) { try { if (RB.audio && RB.audio.sfx) RB.audio.sfx(n); } catch (e) { } }
  function persist() { try { if (RB.store && RB.store.save) RB.store.save(); } catch (e) { log(e); } }
  function emit(n, e) { try { if (RB.bus && RB.bus.emit) RB.bus.emit(n, e); } catch (er) { log(er); } }
  function say(o, slow) { try { if (RB.italian && RB.italian.speak) { var p = T(o); RB.italian.speak(p.main, slow ? 0.8 : null, { lang: p.mainLang }); } } catch (e) { } }
  function hush() { try { if (RB.italian && RB.italian.stopSpeak) RB.italian.stopSpeak(); } catch (e) { } }
  function toast(o, kind) { try { if (RB.ui && RB.ui.toast) RB.ui.toast(o.it, o.de, { kind: kind || 'info', es: o.es, speak: false, duration: 4 }); } catch (e) { } }

  var Q = [], BY = {}, CAST = {};
  // ================================================================== STORIES
  // People: kind (human | rider | cat | robot | toy | voice), skin, hair, hairStyle, beard, hat, glasses, outfit, top, accent, age, build
  CAST = {
    rider: { kind: 'rider', name: L3('Tu', 'Du', 'Tú') },
    nonna: { name: L3('Nonna Carmela', 'Nonna Carmela', 'Nonna Carmela'), skin: '#e2b08a', hair: '#e8e4dc', hairStyle: 'bun', glasses: 'round', outfit: 'apron', top: '#7d3a5c', accent: '#f3ead8', age: 1, build: 1.1 },
    guze: { name: L3('Ġużè', 'Ġużè', 'Ġużè'), skin: '#c98d63', hair: '#6d6a66', hairStyle: 'short', beard: 'moustache', hat: 'cap', outfit: 'overalls', top: '#3f6f8f', accent: '#e59a2f', age: 0.7, build: 1.15 },
    carmnu: { name: L3('Carmnu', 'Carmnu', 'Carmnu'), skin: '#c58a62', hair: '#f2efe8', hairStyle: 'bald', beard: 'full', hat: 'captain', outfit: 'uniform', top: '#d9882b', accent: '#fff1cf', age: 1, build: 1.2 },
    gorga: { name: L3('Ġorġa, la postina', 'Ġorġa, die Postbotin', 'Ġorġa, la cartera'), skin: '#b97a52', hair: '#3a2418', hairStyle: 'curly', hat: 'cap', outfit: 'uniform', top: '#2f4f8a', accent: '#f0c23a', age: 0.5 },
    nina: { name: L3('Nina', 'Nina', 'Nina'), skin: '#d79c70', hair: '#5a3018', hairStyle: 'ponytail', outfit: 'stripes', top: '#e2574c', accent: '#fff', age: 0, child: 1 },
    nannu: { name: L3('Il nonno di Nina', 'Ninas Opa', 'El abuelo de Nina'), skin: '#c08a66', hair: '#efece4', hairStyle: 'short', beard: 'stubble', glasses: 'dark', outfit: 'coat', top: '#5b4a3a', accent: '#c9b08a', age: 1 },
    salvu: { name: L3('Salvu', 'Salvu', 'Salvu'), skin: '#b77b52', hair: '#cfcac0', hairStyle: 'long', beard: 'goatee', hat: 'helmet', outfit: 'coat', top: '#4a2c1c', accent: '#d9b36a', age: 0.9 },
    bice: { name: L3('L\'ispettrice Bice', 'Inspektorin Bice', 'La inspectora Bice'), skin: '#e0ac86', hair: '#7a2a1c', hairStyle: 'bob', hat: 'tophat', glasses: 'monocle', outfit: 'coat', top: '#8a6a3c', accent: '#3c2a18', age: 0.4 },
    gatto: { kind: 'cat', name: L3('Il gatto', 'Der Kater', 'El gato'), top: '#e08a3a' },
    toni: { name: L3('Toni, il barista', 'Toni, der Barista', 'Toni, el barista'), skin: '#c58b62', hair: '#1f1612', hairStyle: 'spiky', beard: 'stubble', outfit: 'apron', top: '#262a30', accent: '#8a4f2c', age: 0.3, scar: 1 },
    rita: { name: L3('Rita, la pescivendola', 'Rita, die Fischhändlerin', 'Rita, la pescadera'), skin: '#bf8058', hair: '#241812', hairStyle: 'bun', hat: 'headscarf', outfit: 'apron', top: '#1f7f86', accent: '#fff', age: 0.5, build: 1.2 },
    marju: { name: L3('Marju, il guardiano del faro', 'Marju, der Leuchtturmwärter', 'Marju, el farero'), skin: '#b87850', hair: '#59504a', hairStyle: 'short', beard: 'full', hat: 'beanie', outfit: 'stripes', top: '#24456e', accent: '#fff', age: 0.6, build: 1.2 },
    censu: { name: L3('Ċensu, il minatore', 'Ċensu, der Bergmann', 'Ċensu, el minero'), skin: '#a97452', hair: '#d8d4cc', hairStyle: 'bald', beard: 'full', hat: 'miner', outfit: 'overalls', top: '#5a5148', accent: '#ffd45a', age: 1 },
    nottola: { name: L3('Il professor Nottola', 'Professor Nottola', 'El profesor Nottola'), skin: '#e3b590', hair: '#8c8378', hairStyle: 'spiky', glasses: 'round', outfit: 'coat', top: '#3c5a42', accent: '#cde4c0', age: 0.6, build: 0.85 },
    voce: { kind: 'voice', name: L3('L\'Eco', 'Das Echo', 'El Eco') },
    wistin: { name: L3('Wistin, il custode', 'Wistin, der Museumswärter', 'Wistin, el vigilante'), skin: '#cf9870', hair: '#4a3a2e', hairStyle: 'bald', beard: 'moustache', hat: 'captain', outfit: 'uniform', top: '#4d3f6b', accent: '#e8c45a', age: 0.7, build: 1.3 },
    pawlinu: { name: L3('Pawlinu', 'Pawlinu', 'Pawlinu'), skin: '#c98f66', hair: '#2b1b12', hairStyle: 'curly', outfit: 'shirt', top: '#3fa7c9', accent: '#fff', age: 0, child: 1 },
    leli: { name: L3('Leli, suo padre', 'Leli, sein Vater', 'Leli, su padre'), skin: '#bd8158', hair: '#2b1b12', hairStyle: 'curly', beard: 'stubble', outfit: 'shirt', top: '#7d8a94', accent: '#fff', age: 0.4 },
    speranza: { name: L3('Speranza, il meteo', 'Speranza, das Wetter', 'Speranza, el tiempo'), skin: '#e2ae88', hair: '#d9a441', hairStyle: 'long', outfit: 'dress', top: '#c23a6a', accent: '#ffd9e6', age: 0.4 },
    lola: { name: L3('Lola, la meccanica', 'Lola, die Mechanikerin', 'Lola, la mecánica'), skin: '#c99872', hair: '#f4f1ea', hairStyle: 'bob', hat: 'bandana', outfit: 'overalls', top: '#56683f', accent: '#c23a2a', age: 1, build: 0.85 },
    berto: { name: L3('Berto, marinaio dell\'Arca', 'Berto, Matrose der Arche', 'Berto, marinero del Arca'), skin: '#dba47c', hair: '#a5562a', hairStyle: 'short', outfit: 'stripes', top: '#6d2f2f', accent: '#f0e2c8', age: 0.2, build: 0.85 },
    sette: { kind: 'toy', name: L3('Numero 7', 'Nummer 7', 'Número 7'), top: '#b8412f' },
    b4: { kind: 'human', metal: 1, name: L3('B-4', 'B-4', 'B-4'), skin: '#86b8a4', hair: '#33584c', hairStyle: 'bald', outfit: 'coat', top: '#5fb08a', accent: '#ffd24a', iris: '#3fae9a', age: 0 },
    doppio: { kind: 'rider', ghost: 1, name: L3('Il tuo doppio', 'Dein Doppelgänger', 'Tu doble') },
    marija: { name: L3('Marija, l\'orologiaia', 'Marija, die Uhrmacherin', 'Marija, la relojera'), skin: '#d8a47e', hair: '#4b3a4f', hairStyle: 'braid', glasses: 'monocle', outfit: 'coat', top: '#3b3f63', accent: '#d9b45a', age: 0.5 }
  };

  // scene line: [who, expression, it, de, es, {to: who is spoken to, c: 1 close-up, p: 'prop' seen in the picture, lab: words on it}] · {done: questId, then: [lines]} only if that quest is finished
  // stage: {type: ride | collect | photo | count | quiz | clue | talk, level, cond, n, text, scene}. The stories run straight; {choice…} and {'if'…} still work in the code but no quest uses them
  Q.push({
    id: 'brodo', world: 1, giver: 'nonna', at: 'sliema', after: 'valletta', icon: '🍲', set: 'kitchen', tone: 'warm', scrap: 30, xp: 15, bond: { nonna: 1, carmnu: 1 },
    title: L3('Il sale di Carmnu', 'Carmnus Salz', 'La sal de Carmnu'),
    want: L3('Dopo trent\'anni Nonna vuole fare pace con Carmnu, un vecchio amico.', 'Nonna möchte sich nach dreißig Jahren mit ihrem alten Freund Carmnu versöhnen.', 'Después de treinta años, Nonna quiere hacer las paces con Carmnu, un viejo amigo.'),
    start: [
      ['nonna', 'happy', 'Tesoro, meno male che sei qui! Potresti portare questo stufato a Carmnu, a Valletta?', 'Schatz, gut, dass du da bist! Könntest du diesen Eintopf zu Carmnu nach Valletta bringen?', 'Cariño, ¡qué bien que estés aquí! ¿Podrías llevarle este estofado a Carmnu, a La Valeta?'],
      ['rider', 'neutral', 'Sì, volentieri. Ma chi è Carmnu?', 'Ja, gern. Wer ist denn Carmnu?', 'Sí, con mucho gusto. ¿Quién es Carmnu?'],
      ['nonna', 'sad', 'Un vecchio amico, guida l\'autobus. Non ci parliamo più da trent\'anni.', 'Ein alter Freund, er fährt dort den Bus. Wir haben seit dreißig Jahren nicht mehr miteinander geredet.', 'Un viejo amigo, conduce el autobús. No nos hablamos desde hace treinta años.'],
      ['rider', 'shocked', 'Trent\'anni? E perché avete litigato così tanto?', 'Dreißig Jahre? Worüber habt ihr euch denn so gestritten?', '¿Treinta años? ¿Y por qué os peleasteis tanto?'],
      ['nonna', 'worried', 'Ha detto che nel mio stufato mancava il sale, e io mi sono offesa da morire.', 'Er hat gesagt, dass in meinem Eintopf Salz fehlt, und ich war furchtbar beleidigt.', 'Dijo que a mi estofado le faltaba sal, y yo me ofendí muchísimo.'],
      ['nonna', 'happy', 'Oggi mi sembra una sciocchezza. Vai piano, mi raccomando, così non si rovescia niente!', 'Heute finde ich das selbst albern. Fahr bitte vorsichtig, damit nichts überschwappt!', 'Hoy me parece una tontería. ¡Ve con cuidado, por favor, para que no se derrame nada!']
    ],
    stages: [
      { type: 'ride', level: 'valletta', cond: { hard: 2 }, text: L3('Porta lo stufato a Valletta. Puoi fare al massimo {n} atterraggi duri.', 'Bring den Eintopf nach Valletta. Du darfst höchstens {n}-mal hart landen.', 'Lleva el estofado a La Valeta. Puedes hacer como máximo {n} aterrizajes duros.') },
      { type: 'talk', who: 'carmnu', at: 'valletta', set: 'city', text: L3('Dai la pentola a Carmnu.', 'Gib Carmnu den Topf.', 'Dale la olla a Carmnu.'), scene: [
        ['rider', 'happy', 'Buongiorno, Lei è Carmnu? Nonna Carmela Le manda questo stufato.', 'Guten Tag, sind Sie Carmnu? Nonna Carmela schickt Ihnen diesen Eintopf.', 'Buenos días, ¿es usted Carmnu? Nonna Carmela le manda este estofado.', { p: 'pot' }],
        ['carmnu', 'shocked', 'Carmela? Ma sono trent\'anni che non la sento!', 'Carmela? Von der habe ich ja seit dreißig Jahren nichts mehr gehört!', '¿Carmela? ¡Si hace treinta años que no sé nada de ella!', { c: 1 }],
        ['rider', 'happy', 'Vorrebbe fare pace con Lei. Lo assaggi!', 'Sie möchte sich wieder mit Ihnen vertragen. Probieren Sie doch mal!', 'Quiere hacer las paces con usted. ¡Pruébelo!'],
        ['carmnu', 'happy', 'Mmh, è buonissimo! Non so proprio perché mi sono lamentato, quella volta.', 'Mmh, der schmeckt ja wunderbar! Ich weiß gar nicht, warum ich damals gemeckert habe.', '¡Mmm, está buenísimo! No sé por qué me quejé aquella vez.'],
        ['carmnu', 'sad', 'Volevo chiederle scusa da tanto tempo, ma non ne ho mai avuto il coraggio.', 'Eigentlich wollte ich mich schon lange entschuldigen, aber ich habe mich nie getraut.', 'Hace mucho que quería pedirle perdón, pero nunca me atreví.'],
        ['rider', 'happy', 'Allora venga a pranzo domenica e glielo dica di persona!', 'Dann kommen Sie doch am Sonntag zum Essen und sagen Sie es ihr selbst!', '¡Pues venga a comer el domingo y dígaselo usted mismo!'],
        ['carmnu', 'happy', 'Va bene, vengo! Dille che il dolce lo porto io.', 'Das mache ich! Sag ihr, dass ich den Nachtisch mitbringe.', '¡De acuerdo, voy! Dile que el postre lo llevo yo.']
      ] },
      { type: 'ride', level: 'sliema', text: L3('Riporta la pentola vuota a Nonna, a Sliema.', 'Bring Nonna den leeren Topf nach Sliema zurück.', 'Devuélvele la olla vacía a Nonna, en Sliema.') }
    ],
    back: L3('Racconta a Nonna che cosa ha detto Carmnu.', 'Erzähl Nonna, was Carmnu gesagt hat.', 'Cuéntale a Nonna lo que ha dicho Carmnu.'),
    end: [
      ['nonna', 'worried', 'Eccoti, finalmente! Gli è piaciuto lo stufato?', 'Da bist du ja endlich! Hat ihm der Eintopf geschmeckt?', '¡Por fin has llegado! ¿Le ha gustado el estofado?'],
      ['rider', 'happy', 'Sì, guarda, si è mangiato tutta la pentola!', 'Ja, schau mal, er hat den ganzen Topf leer gegessen!', 'Sí, mira, ¡se ha comido la olla entera!', { p: 'pot' }],
      ['rider', 'happy', 'Domenica viene a pranzo e vuole chiederti scusa.', 'Am Sonntag kommt er zum Essen und möchte sich bei dir entschuldigen.', 'El domingo viene a comer y quiere pedirte perdón.'],
      ['nonna', 'shocked', 'Davvero? Allora devo pensare subito a che cosa cucinare!', 'Wirklich? Dann muss ich ja gleich überlegen, was ich koche!', '¿De verdad? ¡Entonces tengo que pensar ya qué voy a cocinar!', { c: 1 }],
      ['nonna', 'happy', 'Grazie, tesoro! Prendi questo sacchetto di sale per ricordo, è cominciato tutto da lì.', 'Danke, mein Schatz! Nimm dieses Säckchen Salz als Andenken mit, damit hat ja alles angefangen.', '¡Gracias, cariño! Llévate esta bolsita de sal de recuerdo, así empezó todo.', { p: 'salt' }]
    ],
    keep: { i: '🧂', name: L3('Un sacchetto di sale', 'Ein Säckchen Salz', 'Una bolsita de sal'), text: L3('Nonna e Carmnu sono di nuovo amici.', 'Nonna und Carmnu sind wieder Freunde.', 'Nonna y Carmnu vuelven a ser amigos.') }
  });

  Q.push({
    id: 'lettere', world: 1, giver: 'gorga', at: 'st_julians', after: 'st_pauls_bay', icon: '✉️', set: 'coast', tone: 'tender', scrap: 40, xp: 20, bond: { gorga: 1 },
    title: L3('Tre lettere perse', 'Drei verlorene Briefe', 'Tres cartas perdidas'),
    want: L3('Il vento ha portato via tre lettere dalla borsa della postina.', 'Der Wind hat der Postbotin drei Briefe aus der Tasche geweht.', 'El viento se ha llevado tres cartas de la bolsa de la cartera.'),
    start: [
      ['gorga', 'worried', 'Scusa, hai visto per caso delle lettere qui in giro?', 'Entschuldige, hast du hier vielleicht irgendwo Briefe herumliegen sehen?', 'Perdona, ¿has visto por casualidad unas cartas por aquí?'],
      ['rider', 'neutral', 'No, mi dispiace. Le hai perse tu?', 'Nein, leider nicht. Hast du welche verloren?', 'No, lo siento. ¿Las has perdido tú?'],
      ['gorga', 'sad', 'Sì, sono Ġorġa, la postina. Il vento mi ha portato via tre lettere dalla borsa.', 'Ja, ich bin Ġorġa, die Postbotin. Der Wind hat mir drei Briefe aus der Tasche geweht.', 'Sí, soy Ġorġa, la cartera. El viento se me ha llevado tres cartas de la bolsa.'],
      ['rider', 'neutral', 'Sai dove sono volate?', 'Weißt du, wohin sie geflogen sind?', '¿Sabes adónde han volado?'],
      ['gorga', 'worried', 'Lungo la strada, fino alla baia. A piedi ci metto tutto il giorno.', 'Die Straße entlang bis zur Bucht. Zu Fuß suche ich da den ganzen Tag.', 'Por la carretera, hasta la bahía. A pie tardo todo el día.'],
      ['rider', 'determined', 'In bici si fa molto prima. Aspetta qui, te le cerco io!', 'Mit dem Fahrrad geht das viel schneller. Warte hier, ich suche sie dir!', 'En bici se tarda mucho menos. Espera aquí, ¡yo te las busco!']
    ],
    stages: [
      { type: 'collect', level: 'st_julians', n: 3, icon: '✉️', text: L3('Raccogli {n} lettere sulla strada di San Ġiljan.', 'Sammle auf der Straße in San Ġiljan {n} Briefe ein.', 'Recoge {n} cartas en la carretera de San Ġiljan.') },
      { type: 'talk', who: 'gorga', at: 'st_julians', text: L3('Riporta le lettere a Ġorġa.', 'Bring Ġorġa die Briefe zurück.', 'Devuélvele las cartas a Ġorġa.'), scene: [
        ['rider', 'happy', 'Le ho trovate tutte e tre, ma purtroppo una si è bagnata.', 'Ich habe alle drei gefunden, aber eine davon ist leider nass geworden.', 'He encontrado las tres, pero por desgracia una se ha mojado.', { p: 'letter' }],
        ['gorga', 'worried', 'Oddio, il nome non si legge più. Chissà per chi è questa lettera.', 'Oje, den Namen kann man gar nicht mehr lesen. Für wen ist der Brief bloß?', 'Vaya, el nombre ya no se lee. ¿Para quién será esta carta?'],
        ['rider', 'neutral', 'Prova ad aprirla! Altrimenti non sapremo mai di chi è.', 'Mach ihn doch auf! Sonst erfahren wir nie, wem er gehört.', '¡Ábrela! Si no, nunca sabremos de quién es.'],
        ['gorga', 'neutral', 'Dice: «Cara nonna, arrivo oggi alle cinque a San Pawl con l\'autobus».', 'Hier steht: „Liebe Oma, ich komme heute um fünf mit dem Bus nach San Pawl.“', 'Dice: «Querida abuela, llego hoy a las cinco a San Pawl en autobús».', { p: 'letter' }],
        ['gorga', 'worried', '«Mi vieni a prendere? Il tuo Luca». Ma sono quasi le sei!', '„Holst du mich bitte ab? Dein Luca.“ Es ist ja schon fast sechs!', '«¿Vienes a buscarme? Tu Luca». ¡Pero si son casi las seis!', { c: 1 }],
        ['rider', 'shocked', 'Allora è da un\'ora che aspetta alla fermata, tutto solo!', 'Dann wartet er ja seit einer Stunde ganz allein an der Haltestelle!', '¡Entonces lleva una hora esperando en la parada, él solo!'],
        ['gorga', 'determined', 'Vai subito da lui, per favore. Io intanto cerco sua nonna.', 'Fahr bitte schnell hin, und ich suche in der Zwischenzeit seine Oma.', 'Ve rápido, por favor. Yo mientras tanto busco a su abuela.']
      ] },
      { type: 'photo', level: 'st_pauls_bay', n: 1, v: 6, icon: '🚏', text: L3('Cerca Luca alla fermata di San Pawl. Passa piano.', 'Such Luca an der Haltestelle in San Pawl. Fahr dort langsam vorbei.', 'Busca a Luca en la parada de San Pawl. Pasa despacio.') }
    ],
    back: L3('Di\' a Ġorġa se hai trovato Luca.', 'Erzähl Ġorġa, ob du Luca gefunden hast.', 'Dile a Ġorġa si has encontrado a Luca.'),
    end: [
      ['gorga', 'worried', 'Allora, il ragazzo era ancora lì?', 'Na, war der Junge noch da?', '¿Y bien? ¿El chico seguía allí?'],
      ['rider', 'happy', 'Sì, era seduto sulla valigia, ed era felicissimo di vedere qualcuno.', 'Ja, er saß auf seinem Koffer und hat sich riesig gefreut, dass jemand kommt.', 'Sí, estaba sentado en su maleta y se alegró muchísimo de ver a alguien.'],
      ['gorga', 'happy', 'Meno male! Ho trovato anche sua nonna, gli sta preparando le frittelle.', 'Zum Glück! Seine Oma habe ich auch gefunden, sie macht ihm gerade Pfannkuchen.', '¡Menos mal! También he encontrado a su abuela, le está haciendo tortitas.', { c: 1 }],
      ['rider', 'happy', 'Allora alla fine la lettera è arrivata.', 'Dann ist der Brief ja doch noch angekommen.', 'Entonces, al final, la carta ha llegado.'],
      ['gorga', 'happy', 'Tutto merito tuo! Tieni, il francobollo te lo regalo.', 'Das haben wir dir zu verdanken! Hier, die Briefmarke schenke ich dir.', '¡Todo gracias a ti! Toma, te regalo el sello.', { p: 'letter' }]
    ],
    keep: { i: '📮', name: L3('Un francobollo', 'Eine Briefmarke', 'Un sello'), text: L3('Era sulla lettera di Luca a sua nonna.', 'Sie klebte auf Lucas Brief an seine Oma.', 'Estaba en la carta de Luca a su abuela.') }
  });

  Q.push({
    id: 'foto', world: 1, giver: 'nina', at: 'mdina', after: 'golden_bay', icon: '📷', set: 'city', tone: 'tender', scrap: 45, xp: 20, bond: { nina: 1 },
    title: L3('Le foto per il nonno', 'Fotos für Opa', 'Fotos para el abuelo'),
    want: L3('Nina vuole mostrare a suo nonno delle foto di Mdina, perché lui non ci vede quasi più.', 'Nina möchte ihrem Opa Fotos von Mdina zeigen, weil er kaum noch sehen kann.', 'Nina quiere enseñarle a su abuelo fotos de Mdina, porque él ya casi no ve.'),
    start: [
      ['nina', 'happy', 'Ciao! Tu sei in bici, vero? Mi puoi dare una mano?', 'Hallo! Du bist doch mit dem Fahrrad unterwegs, oder? Kannst du mir vielleicht helfen?', '¡Hola! Vas en bici, ¿verdad? ¿Me puedes echar una mano?'],
      ['rider', 'happy', 'Certo, che cosa succede?', 'Klar, was ist denn los?', 'Claro, ¿qué pasa?'],
      ['nina', 'sad', 'Mio nonno vede sempre peggio e vorrebbe tanto rivedere i posti più belli di Mdina.', 'Mein Opa sieht immer schlechter und möchte so gern noch einmal die schönsten Plätze von Mdina sehen.', 'Mi abuelo ve cada vez peor y le gustaría mucho volver a ver los sitios más bonitos de Mdina.'],
      ['rider', 'neutral', 'Ma non può andarci con te?', 'Kann er denn nicht mit dir hingehen?', '¿Y no puede ir contigo?'],
      ['nina', 'neutral', 'No, non riesce più a camminare così tanto. Per questo vorrei fargli vedere delle foto.', 'Nein, so weit kann er nicht mehr laufen. Deshalb möchte ich ihm Fotos zeigen.', 'No, ya no puede andar tanto. Por eso quiero enseñarle fotos.'],
      ['rider', 'happy', 'Che bella idea! Dammi la macchina fotografica, così le foto ve le faccio io.', 'Das ist eine schöne Idee! Gib mir deine Kamera, dann mache ich die Fotos für euch.', '¡Qué buena idea! Dame tu cámara y yo os hago las fotos.', { p: 'photo' }]
    ],
    stages: [
      { type: 'photo', level: 'mdina', n: 3, v: 6, icon: '📷', text: L3('Fai {n} foto a Mdina per il nonno di Nina. Passa piano nei punti segnati.', 'Mach {n} Fotos in Mdina für Ninas Opa. Fahr langsam an den markierten Stellen vorbei.', 'Haz {n} fotos en Mdina para el abuelo de Nina. Pasa despacio por los puntos marcados.') },
      { type: 'talk', who: 'nannu', at: 'mdina', text: L3('Mostra le foto a Nina e a suo nonno.', 'Zeig Nina und ihrem Opa die Fotos.', 'Enséñales las fotos a Nina y a su abuelo.'), scene: [
        ['rider', 'happy', 'Ecco le foto! Spero che vi piacciano.', 'Hier sind die Fotos! Ich hoffe, sie gefallen euch.', '¡Aquí están las fotos! Espero que os gusten.', { to: 'nina', p: 'photo' }],
        ['nina', 'happy', 'Oh, che belle! Guarda, nonno, questa è la piazza davanti alla chiesa.', 'Oh, sind die schön! Schau mal, Opa, das ist der Platz vor der Kirche.', '¡Oh, qué bonitas! Mira, abuelo, esta es la plaza de delante de la iglesia.', { to: 'nannu' }],
        ['nannu', 'happy', 'La conosco bene! È lì che ho conosciuto tua nonna, cinquant\'anni fa.', 'Den kenne ich gut! Dort habe ich vor fünfzig Jahren deine Oma kennengelernt.', '¡La conozco bien! Allí conocí a tu abuela, hace cincuenta años.', { to: 'nina', c: 1 }],
        ['nina', 'shocked', 'Davvero? Non me l\'avevi mai raccontato!', 'Echt? Das hast du mir ja noch nie erzählt!', '¿En serio? ¡Eso no me lo habías contado nunca!', { to: 'nannu' }],
        ['nannu', 'happy', 'Poi andavamo spesso insieme a Golden Bay. Mi piacerebbe rivedere anche quella spiaggia.', 'Danach sind wir oft zusammen nach Golden Bay gefahren. Den Strand würde ich auch gern noch einmal sehen.', 'Después íbamos mucho juntos a Golden Bay. También me gustaría volver a ver esa playa.'],
        ['rider', 'determined', 'Allora stasera ci vado e Le fotografo il mare, quando tramonta il sole.', 'Dann fahre ich heute Abend hin und fotografiere für Sie das Meer, wenn die Sonne untergeht.', 'Entonces voy esta tarde y le hago una foto del mar, cuando se ponga el sol.', { to: 'nannu' }],
        ['nannu', 'happy', 'Sarebbe bellissimo! La sera è proprio il momento più bello.', 'Das wäre wunderbar! Am Abend ist es dort nämlich am schönsten.', '¡Sería maravilloso! Por la tarde es cuando está más bonito.']
      ] },
      { type: 'photo', level: 'golden_bay', n: 1, v: 6, icon: '📷', text: L3('Fai un\'altra foto a Golden Bay per il nonno di Nina. Passa piano nel punto segnato.', 'Mach in Golden Bay noch ein Foto für Ninas Opa. Fahr langsam an der markierten Stelle vorbei.', 'Haz otra foto en Golden Bay para el abuelo de Nina. Pasa despacio por el punto marcado.') },
      { type: 'clue', who: 'nannu', at: 'mdina', text: L3('Descrivi la foto al nonno di Nina.', 'Beschreib Ninas Opa das Foto.', 'Descríbele la foto al abuelo de Nina.'), 
        intro: ['nannu', 'neutral', 'Che bello rivederti! Purtroppo oggi ci vedo molto male. Mi descrivi la foto?', 'Schön, dass du wieder da bist! Heute sehe ich leider sehr schlecht. Kannst du mir das Foto beschreiben?', '¡Qué bien que hayas vuelto! Por desgracia, hoy veo muy mal. ¿Me describes la foto?'], 
        items: [
          { q: L3('Di che colore è il cielo nella foto?', 'Welche Farbe hat denn der Himmel auf dem Foto?', '¿De qué color es el cielo en la foto?'), o: [L3('È tutto rosso, perché il sole sta tramontando.', 'Er ist ganz rot, weil die Sonne gerade untergeht.', 'Está todo rojo, porque el sol se está poniendo.'), L3('È tutto rosso, perché il sole sta tramontare.', 'Er ist ganz rot, weil die Sonne geht gerade unter.', 'Está todo rojo, porque el sol se está poner.'), L3('È tutto rosso, perché il sole sta tramontato.', 'Er ist ganz rot, weil gerade geht die Sonne unter.', 'Está todo rojo, porque el sol se está puesto.')], re: ['nannu', 'neutral', 'Ti capisco, ma dopo «sta» si dice «tramontando».', 'Ich verstehe dich schon, aber nach „weil“ kommt das Verb ans Ende: „weil die Sonne untergeht“.', 'Te entiendo, pero después de «se está» se dice «poniendo».'] },
          { q: L3('Il mare è calmo o ci sono onde alte?', 'Ist das Meer ruhig, oder gibt es hohe Wellen?', '¿El mar está tranquilo o hay olas altas?'), o: [L3('È molto calmo, non si vedono quasi onde.', 'Es ist ganz ruhig, man sieht fast keine Wellen.', 'Está muy tranquilo, casi no se ven olas.'), L3('Sì, d\'estate vado spesso al mare.', 'Ja, ich fahre im Sommer oft ans Meer.', 'Sí, en verano voy mucho al mar.'), L3('Oggi in spiaggia c\'è molta gente.', 'Am Strand sind heute viele Leute.', 'Hoy en la playa hay mucha gente.')], re: ['nannu', 'neutral', 'Mi fa piacere, ma volevo sapere se in mare ci sono onde.', 'Das ist schön, aber ich wollte wissen, ob es auf dem Meer Wellen gibt.', 'Me alegro, pero yo quería saber si en el mar hay olas.'] }
        ] }
    ],
    back: L3('Siediti un momento con Nina e suo nonno.', 'Setz dich noch kurz zu Nina und ihrem Opa.', 'Siéntate un momento con Nina y su abuelo.'),
    end: [
      ['nannu', 'happy', 'Grazie mille! L\'hai descritta così bene che mi sembra di essere lì.', 'Vielen Dank! Du hast das so gut beschrieben, dass ich alles vor mir sehe.', '¡Muchas gracias! La has descrito tan bien que me parece estar allí.', { c: 1 }],
      ['nina', 'happy', 'Nonno, domenica andiamo in spiaggia con l\'autobus? Così senti anche il mare.', 'Opa, wollen wir am Sonntag mit dem Bus zum Strand fahren? Dann hörst du auch das Meer.', 'Abuelo, ¿vamos el domingo a la playa en autobús? Así también oyes el mar.', { to: 'nannu' }],
      ['nannu', 'happy', 'Molto volentieri, tesoro! Non vedo l\'ora.', 'Sehr gern, mein Schatz! Darauf freue ich mich jetzt schon.', '¡Con mucho gusto, cariño! Ya tengo ganas.', { to: 'nina' }],
      ['nina', 'happy', 'Grazie dell\'aiuto! Ho due copie della foto, una è per te.', 'Danke für deine Hilfe! Ich habe das Foto zweimal, eins davon ist für dich.', '¡Gracias por tu ayuda! Tengo dos copias de la foto, una es para ti.', { p: 'photo' }],
      ['rider', 'happy', 'Grazie, Nina! D\'ora in poi la porto con me in ogni viaggio.', 'Danke, Nina! Das nehme ich ab jetzt auf jeder Fahrt mit.', '¡Gracias, Nina! A partir de ahora la llevo conmigo en todos los viajes.', { to: 'nina' }]
    ],
    keep: { i: '🖼️', name: L3('Una foto di Golden Bay', 'Ein Foto von Golden Bay', 'Una foto de Golden Bay'), text: L3('È un regalo di Nina.', 'Das hat dir Nina geschenkt.', 'Es un regalo de Nina.') }
  });

  Q.push({
    id: 'record', world: 1, giver: 'guze', at: 'mosta', after: 'dingli', icon: '⏱️', set: 'workshop', tone: 'funny', scrap: 55, xp: 25, bond: { guze: 1 },
    title: L3('Il record di Ġużè', 'Ġużès Rekord', 'El récord de Ġużè'),
    want: L3('Ġużè dice che a Mosta nessuno è mai stato più veloce di lui.', 'Ġużè behauptet, dass in Mosta noch nie jemand schneller war als er.', 'Ġużè dice que en Mosta nadie ha sido nunca más rápido que él.'),
    start: [
      ['guze', 'happy', 'Vedi quel foglio alla parete, campione? È il record di Mosta, ha quarant\'anni!', 'Siehst du das Blatt an der Wand, Champion? Das ist der Rekord von Mosta, vierzig Jahre alt!', '¿Ves esa hoja en la pared, campeón? ¡Es el récord de Mosta, tiene cuarenta años!', { p: 'letter' }],
      ['rider', 'neutral', 'E di chi è?', 'Von wem ist der denn?', '¿Y de quién es?'],
      ['guze', 'happy', 'Mio, naturalmente! Lì nessuno è mai andato più veloce di me.', 'Na, von mir natürlich! Schneller als ich ist dort noch niemand gefahren.', '¡Mío, por supuesto! Allí nadie ha ido nunca más rápido que yo.'],
      ['rider', 'happy', 'Posso provarci anch\'io?', 'Darf ich es auch mal versuchen?', '¿Puedo intentarlo yo también?'],
      ['guze', 'happy', 'Prova pure! Se vai più veloce di me, scrivo il tuo nome lì sopra.', 'Versuch es ruhig! Wenn du schneller bist, schreibe ich deinen Namen darüber.', '¡Inténtalo! Si vas más rápido que yo, escribo tu nombre encima.'],
      ['rider', 'determined', 'Affare fatto! Allora comincia a cercare una penna.', 'Abgemacht! Dann hol schon mal einen Stift.', '¡Trato hecho! Pues ve buscando un bolígrafo.']
    ],
    stages: [
      { type: 'ride', level: 'mosta', cond: { time: 0.95 }, text: L3('Batti il vecchio record di Mosta. Devi fare {n} o meno.', 'Schlag den alten Rekord in Mosta. Deine Zeit: {n} oder weniger.', 'Bate el viejo récord de Mosta. Tienes que hacer {n} o menos.') },
      { type: 'talk', who: 'guze', at: 'mosta', set: 'workshop', text: L3('Mostra il tuo tempo a Ġużè.', 'Zeig Ġużè deine Zeit.', 'Enséñale tu tiempo a Ġużè.'), scene: [
        ['rider', 'happy', 'Ce l\'ho fatta, il mio tempo è migliore! Dammi il foglio, così ci scrivo il mio nome.', 'Geschafft, ich war schneller! Gib mir mal das Blatt, dann schreibe ich mich ein.', '¡Lo he conseguido, mi tiempo es mejor! Dame la hoja y escribo mi nombre.'],
        ['guze', 'worried', 'Ma dai, non c\'è fretta. Prima beviamoci un caffè!', 'Ach, das hat doch Zeit. Trink erst mal einen Kaffee mit mir!', 'Bah, no hay prisa. ¡Primero tómate un café conmigo!'],
        ['rider', 'shocked', 'Un momento, ma qui non c\'è il tuo nome! Chi è Salvu?', 'Moment mal, hier steht ja gar nicht dein Name! Wer ist denn Salvu?', 'Un momento, ¡aquí no pone tu nombre! ¿Quién es Salvu?', { p: 'letter', lab: L3('1° SALVU', '1. SALVU', '1.º SALVU') }],
        ['guze', 'sad', 'Va bene, lo ammetto: quella volta ha vinto Salvu, io sono arrivato secondo.', 'Na gut, ich gebe es zu: Salvu hat damals gewonnen, und ich bin nur Zweiter geworden.', 'Vale, lo admito: aquella vez ganó Salvu y yo quedé segundo.', { c: 1 }],
        ['rider', 'neutral', 'Allora perché racconti a tutti che il record è tuo?', 'Warum erzählst du dann überall, dass der Rekord von dir ist?', 'Entonces, ¿por qué le cuentas a todo el mundo que el récord es tuyo?'],
        ['guze', 'sad', 'Suonava così bene! Adesso però lui è tornato e si allena ogni giorno a Dingli.', 'Es klang einfach so schön. Jetzt ist er wieder da und trainiert jeden Tag in Dingli.', '¡Sonaba tan bien! Pero ahora ha vuelto y entrena todos los días en Dingli.'],
        ['rider', 'determined', 'Allora è meglio dirgli la verità. Io vado avanti e lo invito a una gara.', 'Dann sagst du ihm am besten die Wahrheit. Ich fahre schon mal vor und lade ihn zu einem Rennen ein.', 'Entonces es mejor decirle la verdad. Yo voy delante y lo invito a una carrera.']
      ] },
      { type: 'ride', level: 'dingli', cond: { time: 1 }, text: L3('Corri contro Salvu a Dingli. Devi fare {n} o meno.', 'Fahr in Dingli gegen Salvu. Deine Zeit: {n} oder weniger.', 'Corre contra Salvu en Dingli. Tienes que hacer {n} o menos.') }
    ],
    back: L3('Incontra Salvu e Ġużè al traguardo.', 'Triff Salvu und Ġużè am Ziel.', 'Reúnete con Salvu y Ġużè en la meta.'),
    end: [
      ['salvu', 'happy', 'Ma quanto vai veloce! Da chi hai imparato?', 'Du fährst ja unglaublich schnell! Von wem hast du das denn gelernt?', '¡Qué rápido vas! ¿De quién has aprendido?'],
      ['rider', 'happy', 'Da Ġużè. È qui anche lui e vuole dirti una cosa.', 'Von Ġużè. Er ist auch hier und möchte dir etwas sagen.', 'De Ġużè. También está aquí y quiere decirte algo.'],
      ['guze', 'sad', 'Salvu, ho raccontato a tutti che il vecchio record era mio. Mi dispiace.', 'Salvu, ich habe allen erzählt, dass der alte Rekord von mir ist. Das tut mir leid.', 'Salvu, le he contado a todo el mundo que el viejo récord era mío. Lo siento.', { to: 'salvu' }],
      ['salvu', 'laugh', 'Ma lo so da un pezzo, vecchio sbruffone! Mia sorella abita a Mosta.', 'Das weiß ich doch schon lange, du alter Angeber! Meine Schwester wohnt in Mosta.', '¡Si lo sé desde hace mucho, viejo fanfarrón! Mi hermana vive en Mosta.', { to: 'guze', c: 1 }],
      ['guze', 'happy', 'Tieni, campione, adesso il foglio è tuo. In cima c\'è il tuo nome!', 'Hier, Champion, das Blatt gehört jetzt dir. Ganz oben steht dein Name!', 'Toma, campeón, la hoja ahora es tuya. ¡Arriba del todo está tu nombre!', { p: 'letter' }]
    ],
    keep: { i: '📜', name: L3('Il foglio dei record', 'Das Rekordblatt', 'La hoja de récords'), text: L3('Il tuo nome è sopra quello di Salvu e di Ġużè.', 'Dein Name steht über dem von Salvu und Ġużè.', 'Tu nombre está encima del de Salvu y el de Ġużè.') }
  });

  Q.push({
    id: 'gatto', world: 1, giver: 'bice', at: 'rabat', after: 'buskett', icon: '🐾', set: 'night', tone: 'funny', scrap: 60, xp: 25, bond: { bice: 1 },
    title: L3('Tre gatti spariti', 'Drei verschwundene Kater', 'Tres gatos desaparecidos'),
    want: L3('A Rabat tre famiglie non trovano più il loro gatto.', 'In Rabat vermissen drei Familien ihren Kater.', 'En Rabat tres familias no encuentran a su gato.'),
    start: [
      ['bice', 'worried', 'Buonasera, sono l\'ispettrice Bice. Hai visto un gatto da qualche parte, per caso?', 'Guten Abend, ich bin Inspektorin Bice. Hast du zufällig irgendwo einen Kater gesehen?', 'Buenas noches, soy la inspectora Bice. ¿No habrás visto un gato por ahí?'],
      ['rider', 'neutral', 'No, oggi no. Ne hai perso uno?', 'Nein, heute noch nicht. Ist dir einer weggelaufen?', 'No, hoy no. ¿Se te ha escapado uno?'],
      ['bice', 'neutral', 'Io no, ma tre famiglie di Rabat non trovano il loro gatto da ieri.', 'Mir nicht, aber drei Familien in Rabat vermissen seit gestern ihren Kater.', 'A mí no, pero tres familias de Rabat no encuentran a su gato desde ayer.'],
      ['rider', 'shocked', 'Tre in un colpo solo? Che strano.', 'Gleich drei auf einmal? Das ist ja komisch.', '¿Tres de golpe? Qué raro.'],
      ['bice', 'worried', 'Infatti. È il mio primissimo caso, e da sola non ne vengo a capo.', 'Finde ich auch. Das ist mein allererster Fall, und ich komme allein nicht weiter.', 'Eso digo yo. Es mi primerísimo caso y sola no consigo resolverlo.', { c: 1 }],
      ['rider', 'happy', 'Allora ragioniamo insieme. Che cosa hanno raccontato le famiglie?', 'Dann lass uns zusammen überlegen. Was haben die Familien denn erzählt?', 'Pues pensemos juntos. ¿Qué han contado las familias?']
    ],
    stages: [
      { type: 'clue', who: 'bice', at: 'rabat', text: L3('Leggi con Bice che cosa hanno raccontato le famiglie.', 'Geh mit Bice durch, was die Familien erzählt haben.', 'Repasa con Bice lo que han contado las familias.'), 
        intro: ['bice', 'neutral', 'Ho scritto tutto nel quaderno. Aiutami a capirci qualcosa!', 'Ich habe alles in mein Heft geschrieben. Hilf mir mal, das zu verstehen!', 'Lo he escrito todo en el cuaderno. ¡Ayúdame a entenderlo!', { p: 'book' }], 
        items: [
          { q: L3('Tutte e tre le famiglie dicono: «È arancione e adora il pesce». Allora che gatti cerchiamo?', 'Alle drei Familien sagen: „Er ist orange und frisst am liebsten Fisch.“ Was für Kater suchen wir also?', 'Las tres familias dicen: «Es naranja y le encanta el pescado». Entonces, ¿qué gatos buscamos?'), o: [L3('Cerchiamo gatti con il pelo arancione.', 'Wir suchen Kater mit orangefarbenem Fell.', 'Buscamos gatos de pelo naranja.'), L3('Cerchiamo gatti con il pelo nero.', 'Wir suchen Kater mit schwarzem Fell.', 'Buscamos gatos de pelo negro.'), L3('Cerchiamo gatti con il pelo bianco.', 'Wir suchen Kater mit weißem Fell.', 'Buscamos gatos de pelo blanco.')], re: ['bice', 'neutral', 'No, il colore non è giusto. Le famiglie hanno detto tutte «arancione».', 'Nein, die Farbe stimmt nicht. Die Familien haben alle „orange“ gesagt.', 'No, el color no es ese. Todas las familias han dicho «naranja».'] },
          { q: L3('La signora Borg dice: «Quando fa caldo dorme nelle catacombe, perché lì fa fresco». Dove cerchiamo prima?', 'Frau Borg sagt: „Wenn es heiß ist, schläft er in den Katakomben, weil es dort kühl ist.“ Wo suchen wir zuerst?', 'La señora Borg dice: «Cuando hace calor, duerme en las catacumbas, porque allí hace fresco». ¿Dónde buscamos primero?'), o: [L3('Nelle catacombe, perché oggi fa molto caldo.', 'In den Katakomben, denn heute ist es sehr heiß.', 'En las catacumbas, porque hoy hace mucho calor.'), L3('Sul tetto, perché lì c\'è il sole.', 'Auf dem Dach, denn dort scheint die Sonne.', 'En el tejado, porque allí da el sol.'), L3('In spiaggia, perché lì fa un bel caldo.', 'Am Strand, denn dort ist es schön warm.', 'En la playa, porque allí hace calorcito.')], re: ['bice', 'neutral', 'Lì avrebbe troppo caldo. Lui cerca un posto fresco.', 'Dort wäre es ihm viel zu heiß. Er sucht doch einen kühlen Platz.', 'Allí tendría demasiado calor. Él busca un sitio fresco.'] }
        ] },
      { type: 'collect', level: 'rabat', n: 3, icon: '🐾', text: L3('Segui {n} impronte di gatto a Rabat.', 'Folge in Rabat {n} Katzenspuren.', 'Sigue {n} huellas de gato en Rabat.') },
      { type: 'talk', who: 'bice', at: 'rabat', set: 'cave', text: L3('Racconta a Bice che cosa hai trovato nelle catacombe.', 'Erzähl Bice, was du in den Katakomben gefunden hast.', 'Cuéntale a Bice qué has encontrado en las catacumbas.'), scene: [
        ['rider', 'happy', 'Vieni a vedere, Bice! Lì in fondo, sulla coperta, c\'è un gatto arancione.', 'Komm mal mit, Bice! Da hinten auf der Decke liegt ein orangefarbener Kater.', '¡Ven a ver, Bice! Ahí al fondo, en la manta, hay un gato naranja.'],
        ['gatto', 'happy', 'Miao!', 'Miau!', '¡Miau!', { c: 1 }],
        ['bice', 'worried', 'Uno l\'abbiamo trovato. E gli altri due dove sono?', 'Einen haben wir also. Wo sind denn die anderen zwei?', 'Uno ya lo tenemos. ¿Y dónde están los otros dos?'],
        ['rider', 'happy', 'Non ci sono altri gatti! Le tre famiglie hanno tutte lo stesso.', 'Es gibt keine anderen! Alle drei Familien haben denselben Kater.', '¡No hay más gatos! Las tres familias tienen el mismo.'],
        ['bice', 'shocked', 'Vuoi dire che ogni giorno cena tre volte e nessuno se n\'è accorto?', 'Du meinst, er bekommt jeden Tag dreimal Abendessen, und niemand hat es gemerkt?', '¿Quieres decir que cada día cena tres veces y nadie se ha dado cuenta?'],
        ['rider', 'laugh', 'Esatto! Ecco perché è così grasso.', 'Genau! Deshalb ist er auch so dick.', '¡Exacto! Por eso está tan gordo.'],
        ['bice', 'determined', 'Allora dico la verità alle famiglie. Magari lo possono tenere un po\' per uno.', 'Dann erzähle ich den Familien die Wahrheit. Vielleicht können sie ihn sich ja teilen.', 'Entonces les digo la verdad a las familias. Quizá puedan compartirlo.']
      ] }
    ],
    back: L3('Chiedi a Bice che cosa hanno detto le famiglie.', 'Frag Bice, was die Familien gesagt haben.', 'Pregúntale a Bice qué han dicho las familias.'),
    end: [
      ['rider', 'neutral', 'Come hanno reagito le famiglie?', 'Wie haben die Familien denn reagiert?', '¿Cómo han reaccionado las familias?'],
      ['bice', 'happy', 'Prima sono rimaste a bocca aperta, poi sono scoppiate tutte a ridere.', 'Erst haben sie gestaunt, und dann mussten sie alle furchtbar lachen.', 'Primero se quedaron con la boca abierta y luego se echaron todas a reír.'],
      ['bice', 'happy', 'Adesso vive un po\' da una e un po\' dall\'altra, e cena una volta sola.', 'Jetzt wohnt er abwechselnd bei allen dreien und bekommt nur noch ein Abendessen.', 'Ahora vive por turnos con las tres y solo cena una vez.'],
      ['gatto', 'sad', 'Miao…', 'Miau …', 'Miau…', { c: 1 }],
      ['bice', 'happy', 'Senza di te non avrei mai risolto il mio primo caso. Per questo ti regalo la mia lente!', 'Ohne dich hätte ich meinen ersten Fall nie gelöst. Deshalb schenke ich dir meine Lupe!', 'Sin ti nunca habría resuelto mi primer caso. ¡Por eso te regalo mi lupa!']
    ],
    keep: { i: '🔎', name: L3('La lente di Bice', 'Bices Lupe', 'La lupa de Bice'), text: L3('Con questa Bice ha risolto il suo primo caso.', 'Mit ihr hat Bice ihren ersten Fall gelöst.', 'Con ella Bice resolvió su primer caso.') }
  });

  Q.push({
    id: 'spettacolo', world: 1, giver: 'toni', at: 'golden_bay', after: 'ta_qali', icon: '🎪', set: 'cafe', tone: 'lively', scrap: 60, xp: 25, bond: { toni: 1 },
    title: L3('Uno spettacolo per Toni', 'Eine Show für Toni', 'Un espectáculo para Toni'),
    want: L3('Nel caffè di Toni, sulla spiaggia, non viene più nessuno.', 'In Tonis Strandcafé kommen keine Gäste mehr.', 'Al café de Toni, en la playa, ya no va nadie.'),
    start: [
      ['toni', 'sad', 'Siediti pure dove vuoi. Tanto è tutto libero.', 'Setz dich ruhig, wohin du willst. Es ist ja sowieso alles frei.', 'Siéntate donde quieras. Total, está todo libre.'],
      ['rider', 'neutral', 'C\'è sempre così poca gente da te?', 'Ist bei dir immer so wenig los?', '¿Siempre tienes tan poca gente?'],
      ['toni', 'sad', 'Da qualche settimana sì. Se continua così, presto devo chiudere.', 'Seit ein paar Wochen schon. Wenn das so bleibt, muss ich das Café bald schließen.', 'Desde hace unas semanas, sí. Si esto sigue así, pronto tendré que cerrar.'],
      ['rider', 'worried', 'Sarebbe un peccato, il tuo caffè è proprio buono! Non si può fare niente?', 'Das wäre schade, dein Kaffee ist nämlich richtig gut! Kann man da nichts machen?', '¡Sería una pena, tu café está muy bueno! ¿No se puede hacer nada?'],
      ['toni', 'happy', 'Forse sì! Potresti fare qualche acrobazia con la bici, qui sulla spiaggia.', 'Vielleicht doch! Du könntest hier am Strand ein paar Kunststücke mit dem Fahrrad zeigen.', '¡Quizá sí! Podrías hacer unas acrobacias con la bici aquí en la playa.'],
      ['rider', 'happy', 'Ho capito: la gente guarda e poi le viene sete!', 'Ach so, die Leute schauen zu und bekommen danach Durst!', 'Ya entiendo: ¡la gente mira y luego le entra sed!']
    ],
    stages: [
      { type: 'ride', level: 'golden_bay', cond: { trick: 900 }, text: L3('Fai qualche acrobazia a Golden Bay. Ti servono {n} punti acrobazia in un giro.', 'Zeig in Golden Bay ein paar Kunststücke. Du brauchst {n} Trickpunkte in einer Fahrt.', 'Haz unas acrobacias en Golden Bay. Necesitas {n} puntos de acrobacia en una carrera.') },
      { type: 'talk', who: 'toni', at: 'golden_bay', text: L3('Vai da Toni, al caffè.', 'Geh zu Toni ins Café.', 'Ve a ver a Toni, al café.'), scene: [
        ['toni', 'happy', 'Guardati intorno, i tavoli sono tutti occupati! Lo spettacolo è stato un successo.', 'Schau dich mal um, alle Tische sind besetzt! Deine Show war ein voller Erfolg.', 'Mira a tu alrededor, ¡todas las mesas están ocupadas! El espectáculo ha sido un éxito.'],
        ['rider', 'happy', 'Che bello! E ti è piaciuto il mio ultimo salto?', 'Das freut mich! Wie fandest du denn meinen letzten Sprung?', '¡Cuánto me alegro! ¿Y qué te ha parecido mi último salto?'],
        ['toni', 'worried', 'A dire la verità, non ho guardato.', 'Ehrlich gesagt habe ich gar nicht hingesehen.', 'La verdad es que no he mirado.'],
        ['toni', 'sad', 'Una volta saltavo anch\'io in questi spettacoli. Poi sono caduto male, e da allora ho paura.', 'Früher bin ich selbst bei solchen Shows gesprungen. Dann bin ich schwer gestürzt, und seitdem habe ich Angst.', 'Antes yo también saltaba en estos espectáculos. Luego me caí muy fuerte y desde entonces tengo miedo.', { c: 1 }],
        ['rider', 'neutral', 'Ti capisco. Stasera vuoi stare vicino a me, accanto alla rampa?', 'Das verstehe ich. Willst du heute Abend vielleicht neben mir an der Rampe stehen?', 'Te entiendo. ¿Quieres ponerte esta noche a mi lado, junto a la rampa?'],
        ['toni', 'determined', 'Va bene, ci provo. A proposito, i clienti ti chiedono due salti mortali!', 'Na gut, ich versuche es. Die Gäste wünschen sich übrigens zwei Saltos von dir!', 'Vale, lo intento. Por cierto, ¡los clientes te piden dos saltos mortales!']
      ] },
      { type: 'count', what: 'flips', n: 2, text: L3('Fai {n} salti mortali per i clienti e arriva al traguardo. Va bene qualsiasi percorso.', 'Zeig den Gästen {n} Saltos und komm ins Ziel. Das geht auf jeder Strecke.', 'Haz {n} saltos mortales para los clientes y llega a la meta. Vale cualquier recorrido.') }
    ],
    back: L3('Festeggia con Toni la bella serata.', 'Feier mit Toni den schönen Abend.', 'Celebra con Toni la buena noche.'),
    end: [
      ['rider', 'happy', 'Sono riusciti tutti e due i salti! I clienti sono contenti?', 'Beide Saltos haben geklappt! Sind die Gäste zufrieden?', '¡Los dos saltos han salido bien! ¿Están contentos los clientes?'],
      ['toni', 'happy', 'Contentissimi, domani vogliono tornare tutti!', 'Mehr als zufrieden, sie wollen morgen alle wiederkommen!', 'Contentísimos, ¡mañana quieren volver todos!'],
      ['toni', 'happy', 'Sai che ho guardato tutto? Al secondo salto non avevo già più paura.', 'Ich habe übrigens die ganze Zeit zugeschaut. Beim zweiten Salto hatte ich schon keine Angst mehr.', '¿Sabes que lo he visto todo? En el segundo salto ya no tenía miedo.', { c: 1 }],
      ['rider', 'happy', 'Grande, Toni! Allora la prossima volta salti anche tu.', 'Super, Toni! Dann springst du beim nächsten Mal mit.', '¡Genial, Toni! Entonces la próxima vez saltas tú también.'],
      ['toni', 'happy', 'Vedremo! Prendi questo biglietto, così da me il caffè è sempre gratis.', 'Mal sehen! Nimm diese Karte, damit bekommst du deinen Kaffee bei mir immer umsonst.', '¡Ya veremos! Toma esta entrada, con ella tu café aquí siempre es gratis.', { p: 'ticket' }]
    ],
    keep: { i: '🎟️', name: L3('Un biglietto per il caffè di Toni', 'Eine Karte für Tonis Café', 'Una entrada para el café de Toni'), text: L3('Con questo il caffè è gratis.', 'Damit bekommst du deinen Kaffee umsonst.', 'Con ella el café te sale gratis.') }
  });

  Q.push({
    id: 'faro', world: 1, giver: 'rita', at: 'marsaxlokk', after: 'delimara', icon: '💍', set: 'coast', tone: 'romantic', scrap: 70, xp: 30, bond: { rita: 1 },
    title: L3('L\'anello di Rita', 'Ritas Ring', 'El anillo de Rita'),
    want: L3('Stasera Rita vuole chiedere a Marju, il suo ragazzo, di sposarla.', 'Rita möchte ihrem Freund Marju heute Abend einen Heiratsantrag machen.', 'Esta noche Rita quiere pedirle a Marju, su novio, que se case con ella.'),
    start: [
      ['rita', 'worried', 'Senti, sono agitatissima! Stasera chiedo a Marju di sposarmi.', 'Du, ich bin furchtbar aufgeregt! Heute Abend mache ich Marju einen Heiratsantrag.', 'Oye, ¡estoy nerviosísima! Esta noche le pido a Marju que se case conmigo.'],
      ['rider', 'happy', 'Che bello! Marju è il tuo ragazzo?', 'Wie schön! Ist Marju dein Freund?', '¡Qué bonito! ¿Marju es tu novio?'],
      ['rita', 'happy', 'Sì, da cinque anni. Fa il guardiano del faro a Delimara.', 'Ja, seit fünf Jahren. Er arbeitet als Leuchtturmwärter in Delimara.', 'Sí, desde hace cinco años. Es el farero de Delimara.'],
      ['rider', 'neutral', 'E lui sa già qualcosa?', 'Weiß er schon etwas davon?', '¿Y él ya sabe algo?'],
      ['rita', 'happy', 'No, è una sorpresa! Gli preparo una bella cena e poi glielo chiedo.', 'Nein, das soll eine Überraschung werden! Ich koche ihm etwas Gutes, und dann frage ich ihn.', 'No, ¡es una sorpresa! Le preparo una buena cena y luego se lo pido.'],
      ['rita', 'worried', 'Devo ancora fare la spesa al mercato. Mi aiuti, così non dimentico niente?', 'Ich muss nur noch alles auf dem Markt einkaufen. Hilfst du mir, damit ich nichts vergesse?', 'Todavía tengo que comprarlo todo en el mercado. ¿Me ayudas, para que no se me olvide nada?']
    ],
    stages: [
      { type: 'quiz', topic: 'cibo', n: 2, need: 2, who: 'rita', at: 'marsaxlokk', text: L3('Fai la spesa con Rita per la cena. Ti servono {n} risposte giuste.', 'Kauf mit Rita fürs Abendessen ein. Du brauchst {n} richtige Antworten.', 'Haz la compra con Rita para la cena. Necesitas {n} respuestas correctas.') },
      { type: 'talk', who: 'rita', at: 'marsaxlokk', text: L3('Parla con Rita dopo la spesa.', 'Sprich nach dem Einkauf mit Rita.', 'Habla con Rita después de la compra.'), scene: [
        ['rider', 'happy', 'Bene, adesso abbiamo tutto. Mi fai vedere l\'anello?', 'So, jetzt haben wir alles. Zeigst du mir noch den Ring?', 'Bueno, ya lo tenemos todo. ¿Me enseñas el anillo?'],
        ['rita', 'happy', 'Certo, è qui nella mia borsa.', 'Natürlich, der ist hier in meiner Tasche.', 'Por supuesto, está aquí en mi bolso.'],
        ['rita', 'shocked', 'Oh no, non c\'è più! Stamattina a Delimara ce l\'avevo ancora.', 'Oh nein, er ist weg! Heute Morgen in Delimara hatte ich ihn noch.', '¡Oh, no, no está! Esta mañana en Delimara todavía lo tenía.', { c: 1 }],
        ['rider', 'neutral', 'E che cosa ci facevi lì?', 'Was hast du denn dort gemacht?', '¿Y qué hacías allí?'],
        ['rita', 'sad', 'Provavo il mio discorso al bordo della strada. Mi sarà caduto in quel momento.', 'Ich habe am Straßenrand geübt, was ich ihm sagen will. Dabei ist er mir bestimmt heruntergefallen.', 'Ensayaba mi discurso al borde de la carretera. Seguro que se me cayó entonces.'],
        ['rider', 'determined', 'Allora sarà ancora lì. Io vado a prenderlo e tu intanto prepara le candele!', 'Dann liegt er sicher noch da. Ich hole ihn, und du stellst schon mal die Kerzen auf!', 'Entonces seguro que sigue allí. Yo voy a por él y tú vas poniendo las velas.']
      ] },
      { type: 'collect', level: 'delimara', n: 1, icon: '💍', text: L3('Cerca l\'anello di Rita sulla strada di Delimara.', 'Such auf der Straße in Delimara nach Ritas Ring.', 'Busca el anillo de Rita en la carretera de Delimara.') }
    ],
    back: L3('Porta l\'anello a Rita prima che arrivi Marju.', 'Bring Rita den Ring, bevor Marju kommt.', 'Llévale el anillo a Rita antes de que llegue Marju.'),
    end: [
      ['rider', 'happy', 'Ecco l\'anello! Era proprio accanto alla strada.', 'Hier ist dein Ring! Er lag direkt neben der Straße.', '¡Aquí está tu anillo! Estaba justo al lado de la carretera.', { p: '💍' }],
      ['rita', 'happy', 'Mi hai salvato la vita! Presto, sta arrivando Marju.', 'Du hast mich gerettet! Schnell, da kommt Marju schon.', '¡Me has salvado! Rápido, ya viene Marju.'],
      ['rita', 'love', 'Marju, tutte queste candele sono per te. Mi vuoi sposare?', 'Marju, die vielen Kerzen sind alle für dich. Möchtest du mich heiraten?', 'Marju, todas estas velas son para ti. ¿Quieres casarte conmigo?', { to: 'marju', c: 1 }],
      ['marju', 'happy', 'Sì, certo che voglio! Domani volevo chiederti la stessa cosa.', 'Ja, natürlich will ich! Ich wollte dich morgen genau dasselbe fragen.', '¡Sí, claro que quiero! Mañana iba a preguntarte exactamente lo mismo.', { to: 'rita' }],
      ['rita', 'happy', 'Al matrimonio devi venire anche tu! Intanto prendi questa candela.', 'Zur Hochzeit bist du eingeladen! Nimm bis dahin diese Kerze mit.', '¡A la boda tienes que venir! Mientras tanto, llévate esta vela.', { to: 'rider', p: 'candle' }]
    ],
    keep: { i: '🕯️', name: L3('Una candela di Rita', 'Eine Kerze von Rita', 'Una vela de Rita'), text: L3('Rita e Marju si sposano!', 'Rita und Marju heiraten!', '¡Rita y Marju se casan!') }
  });


  // ---------------------------------------------------------------- world 2
  Q.push({
    id: 'lampada', world: 2, giver: 'censu', at: 'ferrovia_floriana', after: 'rifugi_mosta', icon: '🔦', set: 'cave', tone: 'sad', scrap: 80, xp: 30, bond: { censu: 1 },
    title: L3('La lampada del fratello', 'Die Lampe des Bruders', 'La lámpara del hermano'),
    want: L3('Ċensu crede che suo fratello sia morto nel tunnel quarant\'anni fa.', 'Ċensu glaubt, dass sein Bruder vor vierzig Jahren im Tunnel gestorben ist.', 'Ċensu cree que su hermano murió en el túnel hace cuarenta años.'),
    start: [
      ['censu', 'neutral', 'Vai piano, per favore. In questo tunnel una volta lavorava mio fratello Ġanni.', 'Fahr hier bitte langsam. In diesem Tunnel hat früher mein Bruder Ġanni gearbeitet.', 'Ve despacio, por favor. En este túnel trabajaba antes mi hermano Ġanni.'],
      ['rider', 'neutral', 'E adesso che cosa fa?', 'Was macht er denn heute?', '¿Y a qué se dedica ahora?'],
      ['censu', 'sad', 'Non c\'è più. Quarant\'anni fa il tunnel è crollato, e lui era ancora dentro.', 'Er lebt nicht mehr. Vor vierzig Jahren ist der Tunnel eingestürzt, und er war noch drin.', 'Ya no vive. Hace cuarenta años el túnel se derrumbó, y él todavía estaba dentro.', { c: 1 }],
      ['rider', 'sad', 'Mi dispiace molto. Vieni spesso qui?', 'Das tut mir sehr leid. Kommst du oft hierher?', 'Lo siento mucho. ¿Vienes aquí a menudo?'],
      ['censu', 'sad', 'È la prima volta da allora. Dopo la disgrazia sono andato in Australia e sono tornato solo adesso.', 'Zum ersten Mal seit damals. Ich bin nach dem Unglück nach Australien gezogen und erst jetzt zurückgekommen.', 'Es la primera vez desde entonces. Después del accidente me fui a Australia y he vuelto ahora.'],
      ['censu', 'worried', 'Laggiù ci sono dei pezzi della sua lampada, ma con le mie ginocchia non ci arrivo.', 'Dort hinten liegen Teile von seiner Lampe, aber mit meinen Knien komme ich nicht so weit.', 'Ahí al fondo hay piezas de su lámpara, pero con mis rodillas no llego.'],
      ['rider', 'determined', 'Riposati qui, te li porto io.', 'Ruh dich hier aus, ich bringe sie dir.', 'Descansa aquí, yo te las traigo.']
    ],
    stages: [
      { type: 'collect', level: 'ferrovia_floriana', n: 3, icon: '🔩', text: L3('Cerca nel tunnel di Floriana {n} pezzi della lampada di Ġanni.', 'Such im Tunnel von Floriana {n} Teile von Ġannis Lampe.', 'Busca en el túnel de Floriana {n} piezas de la lámpara de Ġanni.') },
      { type: 'talk', who: 'censu', at: 'ferrovia_floriana', text: L3('Porta a Ċensu i pezzi della lampada.', 'Bring Ċensu die Teile der Lampe.', 'Llévale a Ċensu las piezas de la lámpara.'), scene: [
        ['rider', 'neutral', 'Ho trovato tre pezzi. Si possono ancora rimontare?', 'Ich habe drei Teile gefunden. Kann man sie noch zusammensetzen?', 'He encontrado tres piezas. ¿Todavía se pueden montar?'],
        ['censu', 'happy', 'Sì, guarda, adesso è di nuovo come una volta!', 'Ja, schau mal, jetzt sieht sie wieder aus wie früher!', 'Sí, mira, ¡ahora está otra vez como antes!', { p: 'lantern' }],
        ['rider', 'shocked', 'Aspetta, qui dentro c\'è un biglietto!', 'Warte mal, da steckt ja ein Zettel drin!', 'Espera, ¡aquí dentro hay una nota!', { p: 'letter' }],
        ['censu', 'worried', 'Non ho con me gli occhiali. Me lo leggi, per favore?', 'Ich habe meine Brille nicht dabei. Kannst du ihn mir bitte vorlesen?', 'No llevo las gafas. ¿Me la lees, por favor?'],
        ['rider', 'happy', '«Caro Ċensu, sono vivo! Esco dall\'altra parte, verso Mosta. Il tuo Ġanni»', '„Lieber Ċensu, ich lebe! Ich gehe auf der anderen Seite hinaus, Richtung Mosta. Dein Ġanni“', '«Querido Ċensu, ¡estoy vivo! Salgo por el otro lado, hacia Mosta. Tu Ġanni»', { c: 1 }],
        ['censu', 'shocked', 'È vivo? Ero così lontano che nessuno ha potuto dirmelo!', 'Er lebt? Ich war so weit weg, dass mir das niemand sagen konnte!', '¿Está vivo? ¡Yo estaba tan lejos que nadie pudo decírmelo!'],
        ['rider', 'determined', 'Forse è rimasto a Mosta. Vado subito a vedere!', 'Vielleicht ist er in Mosta geblieben. Ich sehe gleich mal nach!', 'Quizá se quedó en Mosta. ¡Voy ahora mismo a ver!']
      ] },
      { type: 'photo', level: 'rifugi_mosta', n: 2, v: 6, icon: '🔦', text: L3('Cerca {n} tracce di Ġanni nei rifugi di Mosta. Passa piano.', 'Such in den Schutzräumen von Mosta {n} Spuren von Ġanni. Fahr dort langsam vorbei.', 'Busca {n} rastros de Ġanni en los refugios de Mosta. Pasa despacio.') }
    ],
    back: L3('Racconta a Ċensu che cosa hai trovato a Mosta.', 'Erzähl Ċensu, was du in Mosta gefunden hast.', 'Cuéntale a Ċensu lo que has encontrado en Mosta.'),
    end: [
      ['censu', 'worried', 'Hai trovato qualcosa? Mi tremano le gambe!', 'Hast du etwas gefunden? Ich bin ganz nervös!', '¿Has encontrado algo? ¡Estoy hecho un flan!'],
      ['rider', 'happy', 'Sì! Vicino all\'uscita c\'è un panificio, e sulla porta c\'è scritto «Ġanni e figli».', 'Ja! Beim Ausgang ist eine Bäckerei, und über der Tür steht „Ġanni und Söhne“.', '¡Sí! Junto a la salida hay una panadería, y sobre la puerta pone «Ġanni e hijos».'],
      ['censu', 'shocked', 'Mio fratello fa il panettiere? Ma se una volta bruciava perfino il pane tostato!', 'Mein Bruder ist Bäcker? Der hat doch früher sogar den Toast verbrannt!', '¿Mi hermano es panadero? ¡Si antes quemaba hasta las tostadas!'],
      ['rider', 'happy', 'Vieni, ti accompagno. Ha già preparato il caffè per noi.', 'Komm, ich bringe dich hin. Er hat schon Kaffee für uns gekocht.', 'Ven, te acompaño. Ya nos ha preparado café.'],
      ['censu', 'happy', 'Grazie! La lampada tienila tu, io ho di nuovo mio fratello.', 'Danke! Behalt du die Lampe, ich habe ja meinen Bruder wieder.', '¡Gracias! Quédate tú con la lámpara, yo vuelvo a tener a mi hermano.', { c: 1 }]
    ],
    keep: { i: '🏮', name: L3('La lampada di Ġanni', 'Ġannis Lampe', 'La lámpara de Ġanni'), text: L3('Dentro c\'era il biglietto per Ċensu.', 'In ihr steckte der Zettel für Ċensu.', 'Dentro estaba la nota para Ċensu.') }
  });

  Q.push({
    id: 'coro', world: 2, giver: 'nottola', at: 'ghar_dalam', after: 'grotta_blu', icon: '🦇', set: 'cave', tone: 'whimsical', scrap: 90, xp: 30, bond: { nottola: 1 },
    title: L3('Il coro dei pipistrelli', 'Der Chor der Fledermäuse', 'El coro de los murciélagos'),
    want: L3('Il professor Nottola vuole dimostrare che i pipistrelli sanno cantare.', 'Professor Nottola will beweisen, dass Fledermäuse singen können.', 'El profesor Nottola quiere demostrar que los murciélagos saben cantar.'),
    start: [
      ['nottola', 'neutral', 'Shh, parla piano, per favore! Lassù dormono i pipistrelli.', 'Psst, bitte nicht so laut! Da oben schlafen die Fledermäuse.', '¡Chist, no hables tan alto, por favor! Ahí arriba duermen los murciélagos.'],
      ['rider', 'neutral', 'Oh, mi scusi! Ma che cosa fa Lei qui al buio?', 'Oh, Entschuldigung! Was machen Sie denn hier im Dunkeln?', '¡Oh, perdone! ¿Y qué hace usted aquí a oscuras?'],
      ['nottola', 'happy', 'Sono il professor Nottola e studio i pipistrelli. Secondo me sanno cantare!', 'Ich bin Professor Nottola und erforsche Fledermäuse. Ich glaube nämlich, dass sie singen können!', 'Soy el profesor Nottola y estudio los murciélagos. ¡Creo que saben cantar!'],
      ['rider', 'shocked', 'Pipistrelli che cantano? Non ne ho mai sentito parlare.', 'Singende Fledermäuse? Davon habe ich ja noch nie gehört.', '¿Murciélagos que cantan? Nunca había oído hablar de eso.'],
      ['nottola', 'sad', 'Lo dicono tutti, e all\'università ridono di me.', 'Genau das sagen alle, und an der Universität lachen sie über mich.', 'Eso dicen todos, y en la universidad se ríen de mí.'],
      ['nottola', 'determined', 'Mi serve una registrazione come prova. Però nella grotta ci vuole silenzio.', 'Ich brauche eine Aufnahme als Beweis. Dafür muss es in der Höhle aber ruhig bleiben.', 'Necesito una grabación como prueba. Pero en la cueva tiene que haber silencio.'],
      ['rider', 'happy', 'Mi dia il registratore, passo senza fare rumore.', 'Geben Sie mir das Aufnahmegerät, ich fahre ganz leise durch.', 'Deme la grabadora, paso sin hacer ruido.', { p: 'radio' }]
    ],
    stages: [
      { type: 'ride', level: 'ghar_dalam', cond: { killsMax: 8 }, text: L3('Registra i pipistrelli a Għar Dalam. Batti al massimo {n} nemici, così resta tranquillo.', 'Nimm in Għar Dalam die Fledermäuse auf. Besiege höchstens {n} Gegner, damit es ruhig bleibt.', 'Graba a los murciélagos en Għar Dalam. Vence como máximo a {n} enemigos, para que haya silencio.') },
      { type: 'talk', who: 'nottola', at: 'ghar_dalam', text: L3('Ascolta la registrazione con il professore.', 'Hör dir mit dem Professor die Aufnahme an.', 'Escucha la grabación con el profesor.'), scene: [
        ['rider', 'happy', 'Ecco la registrazione. Credo che alla fine si senta davvero qualcosa!', 'Hier ist die Aufnahme. Ich glaube, am Ende hört man wirklich etwas!', 'Aquí está la grabación. ¡Creo que al final se oye algo de verdad!', { p: 'radio' }],
        ['nottola', 'shocked', 'È vero, è proprio una melodia! Cantano perfino tutti insieme, come un coro.', 'Tatsächlich, das ist eine richtige Melodie! Sie singen sogar alle zusammen, wie ein Chor.', '¡Es verdad, es una melodía! Incluso cantan todos juntos, como un coro.', { c: 1 }],
        ['rider', 'happy', 'Allora aveva ragione Lei!', 'Dann hatten Sie die ganze Zeit recht!', '¡Entonces tenía usted razón!'],
        ['nottola', 'worried', 'Sì, ma adesso sono preoccupato. Se si viene a sapere, qui arrivano centinaia di turisti.', 'Ja, nur mache ich mir jetzt Sorgen. Wenn das bekannt wird, kommen bestimmt Hunderte Touristen hierher.', 'Sí, pero ahora estoy preocupado. Si se sabe, vendrán cientos de turistas.'],
        ['rider', 'neutral', 'Allora pubblichi il canto, ma non dica dov\'è la grotta.', 'Dann veröffentlichen Sie das Lied, aber verraten Sie nicht, wo die Höhle ist.', 'Pues publique el canto, pero no diga dónde está la cueva.'],
        ['nottola', 'happy', 'Facciamo così! Ancora una curiosità: sai schivare gli ostacoli come un pipistrello?', 'So machen wir es! Eins wüsste ich noch gern: Kannst du so gut ausweichen wie eine Fledermaus?', '¡Eso haremos! Una curiosidad más: ¿sabes esquivar tan bien como un murciélago?']
      ] },
      { type: 'count', what: 'dodge', n: 3, text: L3('Fai {n} schivate perfette, come un pipistrello. Puoi farle anche in più giri.', 'Weich {n}-mal perfekt aus, so wie eine Fledermaus. Mehrere Fahrten zählen zusammen.', 'Haz {n} esquivas perfectas, como un murciélago. Puedes hacerlas en varias carreras.') }
    ],
    back: L3('Torna dal professore nella grotta.', 'Geh noch einmal zum Professor in die Höhle.', 'Vuelve con el profesor a la cueva.'),
    end: [
      ['nottola', 'happy', 'Un pipistrello non avrebbe saputo fare di meglio!', 'Eine Fledermaus hätte das nicht besser gemacht!', '¡Un murciélago no lo habría hecho mejor!'],
      ['rider', 'happy', 'Grazie mille! E la registrazione com\'è andata?', 'Vielen Dank! Was ist denn aus der Aufnahme geworden?', '¡Muchas gracias! ¿Y qué ha pasado con la grabación?'],
      ['nottola', 'happy', 'Ieri l\'hanno trasmessa alla radio, e all\'università hanno applaudito tutti.', 'Gestern lief sie im Radio, und an der Universität haben alle geklatscht.', 'Ayer la pusieron en la radio, y en la universidad aplaudieron todos.', { c: 1 }],
      ['nottola', 'happy', 'Dov\'è la grotta lo sappiamo solo noi due. Così gli animali continuano a dormire tranquilli.', 'Wo die Höhle ist, wissen nur wir zwei. Die Tiere schlafen also weiter in Ruhe.', 'Dónde está la cueva solo lo sabemos nosotros dos. Así los animales siguen durmiendo tranquilos.'],
      ['nottola', 'happy', 'Questa cassetta è per te. Ascoltala quando non riesci a dormire!', 'Diese Kassette ist für dich. Hör sie dir an, wenn du mal nicht einschlafen kannst!', 'Esta cinta es para ti. ¡Escúchala cuando no puedas dormir!']
    ],
    keep: { i: '📼', name: L3('La cassetta con il canto dei pipistrelli', 'Die Kassette mit dem Fledermauslied', 'La cinta con el canto de los murciélagos'), text: L3('Un coro intero dalla grotta di Għar Dalam.', 'Ein ganzer Chor aus der Höhle von Għar Dalam.', 'Un coro entero de la cueva de Għar Dalam.') }
  });

  Q.push({
    id: 'osso', world: 2, giver: 'wistin', at: 'ghar_dalam_fondo', after: 'ghar_dalam_fondo', icon: '🦴', set: 'cave', tone: 'slapstick', scrap: 100, xp: 30, bond: { wistin: 1 },
    title: L3('Un osso di troppo', 'Ein Knochen zu viel', 'Un hueso de más'),
    want: L3('Lo scheletro di elefante del museo ha all\'improvviso un osso di troppo.', 'Das Elefantenskelett im Museum hat plötzlich einen Knochen zu viel.', 'El esqueleto de elefante del museo tiene de repente un hueso de más.'),
    start: [
      ['wistin', 'worried', 'Arrivi al momento giusto! Sei capace di contare bene?', 'Du kommst genau richtig! Kannst du gut zählen?', '¡Llegas en el momento justo! ¿Se te da bien contar?'],
      ['rider', 'neutral', 'Penso di sì. Di che cosa si tratta?', 'Ich denke schon. Worum geht es denn?', 'Creo que sí. ¿De qué se trata?'],
      ['wistin', 'worried', 'Dello scheletro di elefante del nostro museo. All\'improvviso ha un osso di troppo!', 'Um das Elefantenskelett in unserem Museum. Es hat auf einmal einen Knochen zu viel!', 'Del esqueleto de elefante de nuestro museo. ¡De repente tiene un hueso de más!'],
      ['rider', 'shocked', 'Ma come fa uno scheletro ad avere un osso di troppo?', 'Wie kann ein Skelett denn einen Knochen zu viel haben?', '¿Pero cómo puede tener un esqueleto un hueso de más?'],
      ['wistin', 'scared', 'Me lo chiedo anch\'io! Domani viene il direttore, e lui ricontrolla sempre tutto.', 'Das frage ich mich auch! Morgen kommt der Direktor, und der zählt immer alles nach.', '¡Eso me pregunto yo! Mañana viene el director, y él siempre lo cuenta todo.'],
      ['wistin', 'neutral', 'Nella grotta ci sono ancora ossa vere. Se le posso confrontare, trovo quello falso.', 'In der Höhle liegen noch echte Knochen. Wenn ich sie vergleichen kann, finde ich den falschen.', 'En la cueva todavía hay huesos de verdad. Si puedo compararlos, encontraré el falso.'],
      ['rider', 'happy', 'Va bene, allora te ne porto qualcuno.', 'Gut, dann bringe ich dir ein paar davon mit.', 'Vale, pues te traigo unos cuantos.']
    ],
    stages: [
      { type: 'collect', level: 'ghar_dalam_fondo', n: 3, icon: '🦴', text: L3('Cerca {n} ossa vere nella grotta dell\'elefante.', 'Such in der Elefantenhöhle {n} echte Knochen.', 'Busca {n} huesos de verdad en la cueva del elefante.') },
      { type: 'talk', who: 'wistin', at: 'ghar_dalam_fondo', text: L3('Confronta le ossa con Wistin.', 'Vergleich mit Wistin die Knochen.', 'Compara los huesos con Wistin.'), scene: [
        ['wistin', 'neutral', 'Ti ringrazio! Dunque, le ossa vere sono tutte grigie e dure come la pietra.', 'Danke dir! Also, die echten Knochen sind alle grau und hart wie Stein.', '¡Te lo agradezco! A ver, los huesos de verdad son todos grises y duros como piedras.', { p: 'bone' }],
        ['rider', 'neutral', 'Questo però è marrone, e sa di aglio.', 'Der hier ist aber braun, und er riecht nach Knoblauch.', 'Pero este es marrón y huele a ajo.', { p: '🍖' }],
        ['wistin', 'shocked', 'Ma è la mia costoletta di martedì! L\'ho cercata dappertutto.', 'Das ist ja mein Kotelett vom Dienstag! Ich habe es überall gesucht.', '¡Pero si es mi chuleta del martes! La busqué por todas partes.', { c: 1 }],
        ['rider', 'laugh', 'Hai messo il tuo pranzo nello scheletro?', 'Du hast dein Mittagessen in das Skelett gelegt?', '¿Pusiste tu comida en el esqueleto?'],
        ['wistin', 'sad', 'Solo un attimo, perché un visitatore mi ha fatto una domanda. E adesso che cosa dico al direttore?', 'Nur ganz kurz, weil ein Besucher eine Frage hatte. Was sage ich bloß dem Direktor?', 'Solo un momento, porque un visitante me hizo una pregunta. ¿Y ahora qué le digo al director?'],
        ['rider', 'happy', 'Raccontagli semplicemente com\'è andata. Può succedere a tutti.', 'Erzähl ihm einfach, was passiert ist. Das kann doch jedem passieren.', 'Cuéntale simplemente lo que ha pasado. Le puede pasar a cualquiera.'],
        ['wistin', 'scared', 'Senti? L\'Elefante di Ferro si è svegliato e sta venendo dritto verso lo scheletro!', 'Hörst du das? Der Eiserne Elefant ist aufgewacht, und er läuft direkt auf das Skelett zu!', '¿Oyes eso? ¡El Elefante de Hierro se ha despertado y viene directo hacia el esqueleto!']
      ] },
      { type: 'ride', level: 'ghar_dalam_fondo', cond: { hp: 0.4 }, text: L3('Ferma l\'Elefante di Ferro. Arriva al traguardo con almeno il {n} % di integrità.', 'Halte den Eisernen Elefanten auf. Der Zustand deines Rads muss im Ziel mindestens {n} % betragen.', 'Detén al Elefante de Hierro. Llega a la meta con al menos un {n} % de integridad.') }
    ],
    back: L3('Chiedi a Wistin com\'è andata con il direttore.', 'Frag Wistin, wie es mit dem Direktor war.', 'Pregúntale a Wistin cómo ha ido con el director.'),
    end: [
      ['rider', 'happy', 'L\'elefante dorme di nuovo e lo scheletro è ancora in piedi. È già venuto il direttore?', 'Der Elefant schläft wieder, und das Skelett steht noch. War der Direktor schon da?', 'El elefante duerme otra vez y el esqueleto sigue en pie. ¿Ya ha venido el director?'],
      ['wistin', 'happy', 'Sì, e gli ho raccontato tutto. Ha riso così tanto che si è dovuto sedere!', 'Ja, und ich habe ihm alles erzählt. Er musste so lachen, dass er sich hinsetzen musste!', 'Sí, y se lo he contado todo. ¡Se rio tanto que tuvo que sentarse!'],
      ['rider', 'neutral', 'Quindi non è arrabbiato con te?', 'Also ist er dir nicht böse?', '¿Entonces no está enfadado contigo?'],
      ['wistin', 'laugh', 'Per niente! Mi ha perfino invitato a pranzo. C\'era la costoletta.', 'Überhaupt nicht! Er hat mich sogar zum Essen eingeladen. Es gab Kotelett.', '¡Para nada! Hasta me invitó a comer. Había chuletas.', { c: 1 }],
      ['wistin', 'happy', 'Questo cartello adesso è appeso accanto allo scheletro. Ne ho fatto uno anche per te!', 'Dieses Schild hängt jetzt neben dem Skelett. Ich habe dir auch eins gemacht!', 'Este cartel cuelga ahora junto al esqueleto. ¡He hecho otro para ti!']
    ],
    keep: { i: '🦴', name: L3('Un cartello del museo', 'Ein Museumsschild', 'Un cartel del museo'), text: L3('«Si prega di non lasciare cibo nello scheletro!»', '„Bitte kein Essen ins Skelett legen!“', '«¡No dejar comida en el esqueleto, por favor!»') }
  });

  Q.push({
    id: 'eco', world: 2, giver: 'voce', at: 'sala_oracolo', after: 'sancta_sanctorum', icon: '👁️', set: 'hypogeum', tone: 'eerie', scrap: 110, xp: 35, bond: { voce: 1 },
    title: L3('L\'eco solitaria', 'Das einsame Echo', 'El eco solitario'),
    want: L3('Sottoterra vive un\'eco che da tanto tempo non riceve visite.', 'Tief unter der Erde wohnt ein Echo, das schon lange keinen Besuch mehr hatte.', 'Bajo tierra vive un eco que hace mucho que no recibe visitas.'),
    start: [
      ['rider', 'scared', 'Ehi? C\'è qualcuno?', 'Hallo? Ist da jemand?', '¿Hola? ¿Hay alguien ahí?'],
      ['voce', 'happy', 'Sì, io! Non devi avere paura, sono solo l\'eco.', 'Ja, ich! Du brauchst keine Angst zu haben, ich bin nur das Echo.', '¡Sí, yo! No tengas miedo, solo soy el eco.'],
      ['rider', 'shocked', 'Da quando un\'eco sa rispondere?', 'Seit wann kann ein Echo denn antworten?', '¿Desde cuándo un eco sabe responder?'],
      ['voce', 'sad', 'Ho ascoltato la gente finché ho imparato. Purtroppo oggi non passa quasi più nessuno.', 'Ich habe den Leuten so lange zugehört, bis ich es konnte. Leider kommt heute kaum noch jemand vorbei.', 'Escuché a la gente hasta que aprendí. Por desgracia, hoy ya casi no pasa nadie.'],
      ['rider', 'sad', 'Allora quaggiù ti annoierai spesso.', 'Dann ist dir hier unten bestimmt oft langweilig.', 'Entonces aquí abajo te aburrirás a menudo.'],
      ['voce', 'happy', 'Sì, tanto! Una volta la gente giocava con me agli indovinelli. Ti va di farne un paio?', 'Ja, sehr! Früher haben die Leute mit mir Rätsel gespielt. Hast du Lust auf eine kleine Runde?', '¡Sí, mucho! Antes la gente jugaba conmigo a las adivinanzas. ¿Jugamos a un par?'],
      ['rider', 'happy', 'E va bene, comincia pure!', 'Na gut, dann leg mal los!', 'Venga, ¡empieza!']
    ],
    stages: [
      { type: 'clue', who: 'voce', at: 'sala_oracolo', text: L3('Risolvi i due indovinelli dell\'eco.', 'Löse die zwei Rätsel des Echos.', 'Resuelve las dos adivinanzas del eco.'), 
        intro: ['voce', 'happy', 'Comincio con un indovinello facile. Ascolta bene!', 'Ich fange mit einem leichten Rätsel an. Hör gut zu!', 'Empiezo con una adivinanza fácil. ¡Escucha bien!'], 
        items: [
          { q: L3('È tuo, ma gli altri lo usano più di te. Che cos\'è?', 'Es gehört dir, aber die anderen benutzen es öfter als du. Was ist das?', 'Es tuyo, pero los demás lo usan más que tú. ¿Qué es?'), o: [L3('È il mio nome.', 'Das ist mein Name.', 'Es mi nombre.'), L3('È la mia bici.', 'Das ist mein Fahrrad.', 'Es mi bici.'), L3('È il mio spazzolino da denti.', 'Das ist meine Zahnbürste.', 'Es mi cepillo de dientes.')], re: ['voce', 'neutral', 'Quello lo usi quasi sempre tu. Pensa a come ti chiamano gli altri!', 'Das benutzt du doch meistens selbst. Überleg mal, wie die anderen dich rufen!', 'Eso lo usas casi siempre tú. ¡Piensa en cómo te llaman los demás!'] },
          { q: L3('Più ne togli, più diventa grande. Che cos\'è?', 'Es wird immer größer, je mehr man davon wegnimmt. Was ist das?', 'Cuanto más le quitas, más grande se hace. ¿Qué es?'), o: [L3('È un buco.', 'Das ist ein Loch.', 'Es un agujero.'), L3('È una torta.', 'Das ist ein Kuchen.', 'Es una tarta.'), L3('È una montagna.', 'Das ist ein Berg.', 'Es una montaña.')], re: ['voce', 'neutral', 'Di quello ne resta sempre meno. Pensa a che cosa si forma quando scavi nella terra!', 'Davon bleibt immer weniger übrig. Überleg mal, was entsteht, wenn du in der Erde gräbst!', 'De eso queda cada vez menos. ¡Piensa en lo que se forma cuando cavas en la tierra!'] }
        ] },
      { type: 'collect', level: 'sala_oracolo', n: 3, icon: '🌀', text: L3('L\'eco ha perso {n} vecchi suoni. Cercali nella Sala dell\'Oracolo.', 'Das Echo vermisst {n} alte Klänge. Such sie im Orakelraum.', 'El eco ha perdido {n} viejos sonidos. Búscalos en la Sala del Oráculo.') },
      { type: 'talk', who: 'voce', at: 'sala_oracolo', text: L3('Riporta i suoni all\'eco.', 'Bring dem Echo seine Klänge zurück.', 'Devuélvele los sonidos al eco.'), scene: [
        ['rider', 'happy', 'Ho trovato una risata, una canzone e una campana. Sono tue?', 'Ich habe ein Lachen, ein Lied und eine Glocke gefunden. Gehören die dir?', 'He encontrado una risa, una canción y una campana. ¿Son tuyas?'],
        ['voce', 'happy', 'Sì! Me le hanno lasciate dei visitatori tanto tempo fa. Io conservo tutto quello che sento.', 'Ja! Die haben mir vor langer Zeit Besucher dagelassen. Ich hebe nämlich alles auf, was ich höre.', '¡Sí! Me las dejaron unos visitantes hace mucho tiempo. Yo guardo todo lo que oigo.'],
        ['rider', 'neutral', 'Allora ti ricordi anche quello che dico io?', 'Dann merkst du dir also auch, was ich sage?', '¿Entonces también recuerdas lo que digo yo?'],
        ['voce', 'happy', 'Certo! Prima di andare via, dimmi una parola che non ho ancora.', 'Natürlich! Sag mir doch zum Abschied ein Wort, das ich noch nicht habe.', '¡Claro! Antes de irte, dime una palabra que todavía no tenga.'],
        ['rider', 'happy', 'Allora ti regalo la parola «domani».', 'Dann schenke ich dir das Wort „morgen“.', 'Entonces te regalo la palabra «mañana».', { c: 1 }],
        ['voce', 'happy', 'Domani! Che bella parola, così si ha sempre qualcosa da aspettare.', 'Morgen! Das ist schön, damit kann man sich auf etwas freuen.', '¡Mañana! Qué bonita, con ella uno puede ilusionarse con algo.']
      ] }
    ],
    back: L3('Saluta l\'eco.', 'Verabschiede dich vom Echo.', 'Despídete del eco.'),
    end: [
      ['rider', 'neutral', 'Adesso purtroppo devo andare. Te la cavi senza di me?', 'Ich muss jetzt leider weiter. Kommst du allein zurecht?', 'Por desgracia, ahora tengo que irme. ¿Te las arreglas sin mí?'],
      ['voce', 'happy', 'Sì, adesso ho la tua parola. Torni a trovarmi, qualche volta?', 'Ja, ich habe doch jetzt dein Wort. Besuchst du mich denn mal wieder?', 'Sí, ahora tengo tu palabra. ¿Volverás a visitarme alguna vez?'],
      ['rider', 'happy', 'Promesso! La prossima volta porto io un indovinello per te.', 'Versprochen! Beim nächsten Mal bringe ich ein Rätsel für dich mit.', '¡Prometido! La próxima vez traigo yo una adivinanza para ti.', { c: 1 }],
      ['voce', 'happy', 'Ti aspetto! Prendi quella conchiglia, così mi senti anche in viaggio.', 'Darauf freue ich mich! Nimm die Muschel dort mit, dann hörst du mich auch unterwegs.', '¡Qué ilusión! Llévate esa caracola, así me oyes también de viaje.']
    ],
    keep: { i: '🐚', name: L3('La conchiglia dell\'eco', 'Die Muschel des Echos', 'La caracola del eco'), text: L3('Se la metti all\'orecchio, senti «domani».', 'Wenn du sie ans Ohr hältst, hörst du „morgen“.', 'Si te la pones en la oreja, oyes «mañana».') }
  });

  // ---------------------------------------------------------------- world 3
  Q.push({
    id: 'aquilone', world: 3, giver: 'pawlinu', at: 'mdina_sospesa', after: 'finestra_azzurra', icon: '🪁', set: 'sky', tone: 'poetic', scrap: 115, xp: 30, bond: { pawlinu: 1 },
    title: L3('Il filo dell\'aquilone', 'Die Drachenschnur', 'El hilo de la cometa'),
    want: L3('Pawlinu crede di tenere ferma la città sospesa con il suo filo.', 'Pawlinu glaubt, dass er die schwebende Stadt mit seiner Schnur festhält.', 'Pawlinu cree que sujeta la ciudad flotante con su hilo.'),
    start: [
      ['pawlinu', 'determined', 'Attenzione, non toccare il filo! Con questo tengo ferma la città.', 'Vorsicht, bitte nicht an die Schnur kommen! Ich halte damit die Stadt fest.', '¡Cuidado, no toques el hilo! Con él sujeto la ciudad.'],
      ['rider', 'shocked', 'Tieni ferma tutta Mdina con il filo di un aquilone?', 'Du hältst ganz Mdina mit einer Drachenschnur fest?', '¿Sujetas toda Mdina con el hilo de una cometa?'],
      ['pawlinu', 'worried', 'Sì, se no vola via! Da quando la grande nave volante ha sollevato Malta, siamo quassù.', 'Ja, sonst fliegt sie weg! Seit das große Luftschiff Malta hochgezogen hat, hängen wir doch hier oben.', 'Sí, ¡si no, se va volando! Desde que la gran nave voladora levantó Malta, estamos aquí arriba.'],
      ['rider', 'worried', 'Hai l\'aria stanca. Ma hai dormito almeno un po\'?', 'Du siehst müde aus. Hast du denn überhaupt geschlafen?', 'Pareces cansado. ¿Has dormido al menos un poco?'],
      ['pawlinu', 'sad', 'Quasi niente. Ogni mattina il filo è un po\' più corto, perciò faccio la guardia anche di notte.', 'Kaum. Jeden Morgen ist die Schnur ein Stück kürzer, deshalb passe ich auch nachts auf.', 'Casi nada. Cada mañana el hilo es un poco más corto, por eso vigilo también de noche.', { c: 1 }],
      ['pawlinu', 'worried', 'I pezzi sono giù, sulla strada. Me li vai a prendere?', 'Die Stücke liegen unten auf der Straße. Kannst du sie mir holen?', 'Los trozos están abajo, en la carretera. ¿Vas a buscármelos?'],
      ['rider', 'determined', 'Sì, ci penso io. Ma dov\'è tuo padre?', 'Ja, das mache ich. Wo ist denn eigentlich dein Vater?', 'Sí, yo me encargo. Por cierto, ¿dónde está tu padre?']
    ],
    stages: [
      { type: 'collect', level: 'mdina_sospesa', n: 4, icon: '🧵', text: L3('Cerca {n} pezzi del filo di Pawlinu nella Mdina sospesa.', 'Such im schwebenden Mdina {n} Stücke von Pawlinus Schnur.', 'Busca {n} trozos del hilo de Pawlinu en la Mdina suspendida.') },
      { type: 'talk', who: 'leli', at: 'mdina_sospesa', text: L3('Parla con Leli, il padre di Pawlinu.', 'Sprich mit Leli, dem Vater von Pawlinu.', 'Habla con Leli, el padre de Pawlinu.'), scene: [
        ['rider', 'neutral', 'Sei il padre di Pawlinu? Questo filo non si è rotto, qualcuno l\'ha tagliato.', 'Bist du der Vater von Pawlinu? Diese Schnur ist nicht gerissen, jemand hat sie abgeschnitten.', '¿Eres el padre de Pawlinu? Este hilo no se ha roto, alguien lo ha cortado.', { p: 'rope' }],
        ['leli', 'sad', 'Lo so, sono stato io. Ogni notte ne taglio un pezzo.', 'Ich weiß, das war ich. Jede Nacht schneide ich ein Stück davon ab.', 'Lo sé, he sido yo. Cada noche corto un trozo.', { c: 1 }],
        ['rider', 'shocked', 'Ma perché lo fai?', 'Warum machst du das denn?', '¿Pero por qué lo haces?'],
        ['leli', 'sad', 'Pensavo che con il filo troppo corto avrebbe smesso. Ha solo otto anni e deve dormire!', 'Ich dachte, dass er aufhört, wenn die Schnur zu kurz ist. Er ist doch erst acht und muss schlafen!', 'Pensaba que lo dejaría si el hilo era demasiado corto. ¡Solo tiene ocho años y tiene que dormir!'],
        ['rider', 'neutral', 'Stanotte il filo tienilo tu, così lui può dormire tranquillo.', 'Halt doch heute Nacht du die Schnur, dann kann er beruhigt schlafen.', 'Esta noche sujeta tú el hilo, así él puede dormir tranquilo.'],
        ['leli', 'happy', 'Come ho fatto a non pensarci! Glielo dico subito.', 'Dass ich darauf nicht selbst gekommen bin! Ich sage es ihm gleich.', '¡Cómo no se me había ocurrido! Se lo digo ahora mismo.'],
        ['leli', 'neutral', 'A proposito, il suo aquilone è finito tra le rocce. Me lo prendi? È solo di carta.', 'Sein Drachen ist übrigens bei den Felsen gelandet. Holst du ihn bitte? Er ist nur aus Papier.', 'Por cierto, su cometa ha caído entre las rocas. ¿La traes, por favor? Es solo de papel.']
      ] },
      { type: 'ride', level: 'finestra_azzurra', cond: { hard: 9 }, text: L3('Prendi l\'aquilone di carta tra le rocce di Dwejra. Puoi fare al massimo {n} atterraggi duri.', 'Hol den Papierdrachen bei den Felsen von Dwejra. Du darfst höchstens {n}-mal hart landen.', 'Recoge la cometa de papel entre las rocas de Dwejra. Puedes hacer como máximo {n} aterrizajes duros.') }
    ],
    back: L3('Porta l\'aquilone a Pawlinu.', 'Bring Pawlinu seinen Drachen.', 'Llévale la cometa a Pawlinu.'),
    end: [
      ['rider', 'happy', 'Guarda, Pawlinu, ecco il tuo aquilone, ed è ancora intero!', 'Schau mal, Pawlinu, hier ist dein Drachen, und er ist noch ganz heil!', 'Mira, Pawlinu, aquí está tu cometa, ¡y sigue entera!', { to: 'pawlinu', p: '🪁' }],
      ['pawlinu', 'happy', 'Grazie! Stanotte il filo l\'ha tenuto papà, e io ho dormito dieci ore.', 'Danke! Papa hat heute Nacht die Schnur gehalten, und ich habe zehn Stunden geschlafen.', '¡Gracias! Esta noche papá ha sujetado el hilo, y yo he dormido diez horas.', { to: 'rider' }],
      ['leli', 'happy', 'E la città è ancora qui, come vedi. Adesso puoi finalmente tornare a giocare!', 'Die Stadt ist auch noch da, wie du siehst. Jetzt darfst du endlich wieder spielen!', 'Y la ciudad sigue aquí, como ves. ¡Ahora por fin puedes volver a jugar!', { to: 'pawlinu' }],
      ['pawlinu', 'happy', 'Questo aquilone piccolo l\'ho fatto io. Te lo regalo!', 'Den kleinen Drachen hier habe ich selbst gebastelt. Den schenke ich dir!', 'Esta cometa pequeña la he hecho yo. ¡Te la regalo!', { to: 'rider', c: 1 }]
    ],
    keep: { i: '🪁', name: L3('Un piccolo aquilone', 'Ein kleiner Drachen', 'Una cometa pequeña'), text: L3('L\'ha fatto Pawlinu con le sue mani.', 'Pawlinu hat ihn selbst gebastelt.', 'La ha hecho Pawlinu con sus propias manos.') }
  });

  Q.push({
    id: 'meteo', world: 3, giver: 'speranza', at: 'fronte_temporale', after: 'pioggia_ta_qali', icon: '🌦️', set: 'sky', tone: 'funny', scrap: 125, xp: 35, bond: { speranza: 1 },
    title: L3('Anche oggi sole', 'Heute wieder Sonne', 'Hoy otra vez sol'),
    want: L3('Speranza alla radio annuncia sempre il sole, anche quando c\'è tempesta.', 'Speranza sagt im Radio immer Sonne an, auch wenn es stürmt.', 'Speranza siempre anuncia sol en la radio, aunque haya tormenta.'),
    start: [
      ['speranza', 'happy', 'Qui Radio Malta con il meteo: oggi splende il sole per tutto il giorno!', 'Hier ist Radio Malta mit dem Wetter: Heute scheint den ganzen Tag die Sonne!', 'Aquí Radio Malta con el tiempo: ¡hoy brilla el sol todo el día!'],
      ['rider', 'shocked', 'Ma fuori ci sono tuoni e fulmini! Ho le scarpe piene d\'acqua.', 'Draußen blitzt und donnert es doch! Meine Schuhe sind voll Wasser.', '¡Pero si fuera hay truenos y relámpagos! Tengo los zapatos llenos de agua.'],
      ['speranza', 'worried', 'Lo so che piove. Ma non posso dirlo alla gente.', 'Ich weiß doch, dass es regnet. Das kann ich den Leuten aber nicht sagen.', 'Ya sé que llueve. Pero no puedo decírselo a la gente.'],
      ['rider', 'neutral', 'Perché no?', 'Warum denn nicht?', '¿Por qué no?'],
      ['speranza', 'sad', 'Quando annuncio la pioggia, ricevo lettere cattive. Così da tre settimane annuncio solo il sole.', 'Wenn ich Regen ansage, bekomme ich böse Briefe. Deshalb sage ich seit drei Wochen nur noch Sonne an.', 'Cuando anuncio lluvia, recibo cartas desagradables. Por eso llevo tres semanas anunciando solo sol.', { c: 1 }],
      ['rider', 'worried', 'Se tutti escono senza ombrello, le lettere saranno ancora più cattive.', 'Wenn alle ohne Schirm losfahren, werden die Briefe bestimmt noch böser.', 'Si todos salen sin paraguas, las cartas serán todavía peores.'],
      ['speranza', 'worried', 'In effetti è vero. Ripassiamo le parole del meteo? Ne ho dimenticate metà!', 'Da ist was dran. Üben wir noch mal die Wetterwörter? Ich habe die Hälfte vergessen!', 'Algo de razón tienes. ¿Repasamos las palabras del tiempo? ¡He olvidado la mitad!']
    ],
    stages: [
      { type: 'quiz', topic: 'tempo', n: 2, need: 2, who: 'speranza', at: 'fronte_temporale', text: L3('Ripassa con Speranza le parole del tempo e delle ore. Ti servono {n} risposte giuste.', 'Üb mit Speranza die Wörter zu Wetter und Zeit. Du brauchst {n} richtige Antworten.', 'Repasa con Speranza las palabras del tiempo y las horas. Necesitas {n} respuestas correctas.') },
      { type: 'talk', who: 'speranza', at: 'fronte_temporale', text: L3('Aiuta Speranza con la prossima trasmissione.', 'Hilf Speranza bei der nächsten Sendung.', 'Ayuda a Speranza con el próximo programa.'), scene: [
        ['speranza', 'happy', 'Grazie, adesso le parole mi tornano in mente tutte! Tra dieci minuti sono in onda.', 'Danke, jetzt fallen mir alle Wörter wieder ein! In zehn Minuten bin ich auf Sendung.', '¡Gracias, ahora me acuerdo de todas las palabras! En diez minutos estoy en el aire.'],
        ['rider', 'neutral', 'Che cosa dice la cartina del meteo?', 'Was zeigt denn die Wetterkarte?', '¿Qué dice el mapa del tiempo?', { p: 'map' }],
        ['speranza', 'scared', 'Un forte temporale, e passa proprio sulla strada costiera!', 'Ein schweres Gewitter, und es zieht genau über die Küstenstraße!', 'Una tormenta fuerte, ¡y pasa justo por la carretera de la costa!'],
        ['rider', 'determined', 'La gente lo deve sapere assolutamente, prima di tornare a casa.', 'Das müssen die Leute unbedingt wissen, bevor sie nach Hause fahren.', 'La gente tiene que saberlo sí o sí antes de volver a casa.', { c: 1 }],
        ['speranza', 'determined', 'Va bene, dico la verità: «Arriva un temporale, restate ancora in ufficio!»', 'Gut, ich sage die Wahrheit: „Es kommt ein Gewitter, bleiben Sie bitte noch im Büro!“', 'Vale, digo la verdad: «Viene una tormenta, ¡quédense un rato más en la oficina!»'],
        ['speranza', 'neutral', 'Tu intanto puoi controllare se la strada è ancora libera?', 'Kannst du in der Zeit nachsehen, ob die Straße noch frei ist?', 'Mientras tanto, ¿puedes mirar si la carretera sigue libre?']
      ] },
      { type: 'ride', level: 'fronte_temporale', cond: { stars: 2 }, text: L3('Attraversa il temporale e controlla la strada. Ti servono almeno {n} stelle.', 'Fahr durch das Gewitter und prüf die Straße. Du brauchst mindestens {n} Sterne.', 'Cruza la tormenta y revisa la carretera. Necesitas al menos {n} estrellas.') }
    ],
    back: L3('Di\' a Speranza com\'è la strada.', 'Sag Speranza, wie die Straße aussieht.', 'Dile a Speranza cómo está la carretera.'),
    end: [
      ['rider', 'happy', 'Il temporale è passato e la strada è di nuovo libera.', 'Das Gewitter ist vorbei, und die Straße ist wieder frei.', 'La tormenta ha pasado y la carretera vuelve a estar libre.'],
      ['speranza', 'happy', 'Benissimo, lo annuncio subito!', 'Wunderbar, das sage ich gleich durch!', '¡Estupendo, lo anuncio enseguida!'],
      ['rider', 'neutral', 'Sono arrivate altre lettere cattive?', 'Gab es wieder böse Briefe?', '¿Han llegado más cartas desagradables?'],
      ['speranza', 'happy', 'No, stavolta mi hanno ringraziato tutti! Nessuno è finito sotto il temporale.', 'Nein, diesmal haben sich alle bedankt! Niemand ist in das Gewitter gekommen.', 'No, ¡esta vez todos me han dado las gracias! A nadie le ha pillado la tormenta.', { c: 1 }],
      ['speranza', 'happy', 'Solo tu hai di nuovo le scarpe piene d\'acqua. Tieni, questo ombrello è per te!', 'Nur du bist wieder ganz nass. Hier, dieser Schirm ist für dich!', 'Solo tú vuelves a tener los zapatos llenos de agua. Toma, ¡este paraguas es para ti!']
    ],
    keep: { i: '☂️', name: L3('L\'ombrello di Speranza', 'Speranzas Regenschirm', 'El paraguas de Speranza'), text: L3('Per tutti i giorni in cui annuncia la pioggia.', 'Für alle Tage, an denen sie Regen ansagt.', 'Para todos los días en que anuncia lluvia.') }
  });

  Q.push({
    id: 'medaglia', world: 3, giver: 'lola', at: 'hal_far_cielo', after: 'cielo_1940', icon: '🎖️', set: 'sky', tone: 'dignified', scrap: 140, xp: 40, bond: { lola: 2 },
    title: L3('Una medaglia per Lola', 'Eine Medaille für Lola', 'Una medalla para Lola'),
    want: L3('Lola ha riparato aerei per quarant\'anni, ma non ha mai ricevuto una medaglia.', 'Lola hat vierzig Jahre lang Flugzeuge repariert, aber nie eine Medaille bekommen.', 'Lola reparó aviones durante cuarenta años, pero nunca recibió una medalla.'),
    start: [
      ['rider', 'happy', 'Accidenti, quante medaglie! Sono tutte tue?', 'Wow, so viele Medaillen! Gehören die alle dir?', '¡Vaya, cuántas medallas! ¿Son todas tuyas?', { p: 'medal' }],
      ['lola', 'neutral', 'No, sono dei piloti. Io sono Lola e per quarant\'anni ho riparato i loro aerei.', 'Nein, die haben die Piloten bekommen. Ich bin Lola und habe vierzig Jahre lang ihre Flugzeuge repariert.', 'No, son de los pilotos. Yo soy Lola y durante cuarenta años reparé sus aviones.'],
      ['rider', 'neutral', 'E tu non ne hai mai ricevuta una?', 'Hast du selbst denn nie eine bekommen?', '¿Y a ti nunca te dieron ninguna?'],
      ['lola', 'sad', 'No, alla meccanica non ci ha pensato nessuno.', 'Nein, an die Mechanikerin hat damals keiner gedacht.', 'No, en la mecánica no pensó nadie.'],
      ['lola', 'happy', 'Pazienza, mi piace ancora lavorare. Questo vecchio aereo presto deve tornare a volare!', 'Ist nicht so schlimm, ich schraube ja immer noch gern. Dieses alte Flugzeug hier soll bald wieder fliegen!', 'No pasa nada, todavía me gusta trabajar. ¡Este viejo avión pronto volverá a volar!'],
      ['rider', 'happy', 'Fantastico! E che cosa ti manca ancora?', 'Toll! Was fehlt dir denn noch dafür?', '¡Qué bien! ¿Y qué te falta todavía?'],
      ['lola', 'neutral', 'Solo tre bulloni. Mi è caduta la scatola sulla pista.', 'Nur noch drei Schrauben. Mir ist die Schachtel auf der Startbahn heruntergefallen.', 'Solo tres tornillos. Se me ha caído la caja en la pista.']
    ],
    stages: [
      { type: 'collect', level: 'hal_far_cielo', n: 3, icon: '🔩', text: L3('Cerca {n} bulloni per Lola all\'aeroporto di Ħal Far.', 'Such auf dem Flugplatz Ħal Far {n} Schrauben für Lola.', 'Busca {n} tornillos para Lola en el aeródromo de Ħal Far.') },
      { type: 'talk', who: 'lola', at: 'hal_far_cielo', text: L3('Porta i bulloni a Lola.', 'Bring Lola die Schrauben.', 'Llévale los tornillos a Lola.'), scene: [
        ['rider', 'happy', 'Ecco i tuoi tre bulloni. Adesso l\'aereo vola di nuovo?', 'Hier sind deine drei Schrauben. Fliegt das Flugzeug jetzt wieder?', 'Aquí tienes los tres tornillos. ¿Ya vuela otra vez el avión?', { p: 'bolt' }],
        ['lola', 'happy', 'Sì, se li stringo bene. Una volta lo facevo spesso per tutta la notte.', 'Ja, wenn ich sie richtig festziehe. Früher habe ich das oft die ganze Nacht lang gemacht.', 'Sí, si los aprieto bien. Antes lo hacía a menudo durante toda la noche.'],
        ['rider', 'neutral', 'Almeno i piloti ti hanno ringraziata?', 'Haben sich die Piloten wenigstens bei dir bedankt?', '¿Al menos los pilotos te dieron las gracias?'],
        ['lola', 'sad', 'Non ne avevano il tempo. L\'importante è che siano tornati tutti a casa sani e salvi.', 'Dafür hatten sie keine Zeit. Hauptsache, sie sind alle heil nach Hause gekommen.', 'No tenían tiempo. Lo importante es que todos volvieron a casa sanos y salvos.', { c: 1 }],
        ['rider', 'determined', 'Ma è merito tuo! Secondo me lo deve sapere tutta l\'isola.', 'Das haben sie dir zu verdanken! Ich finde, das sollte die ganze Insel erfahren.', '¡Pero eso fue gracias a ti! Creo que lo tiene que saber toda la isla.'],
        ['lola', 'worried', 'Ma va\', a chi vuoi che interessi? Piuttosto attenzione, lassù girano tre aerei senza pilota!', 'Ach was, wen interessiert das schon? Pass lieber auf, da oben kreisen drei Flugzeuge ohne Pilot!', 'Anda ya, ¿a quién le va a interesar? Mejor ten cuidado, ¡ahí arriba vuelan tres aviones sin piloto!']
      ] },
      { type: 'ride', level: 'cielo_1940', cond: { hp: 0.35 }, text: L3('Ferma i tre aerei senza pilota. Arriva al traguardo con almeno il {n} % di integrità.', 'Stopp die drei Flugzeuge ohne Pilot. Der Zustand deines Rads muss im Ziel mindestens {n} % betragen.', 'Detén los tres aviones sin piloto. Llega a la meta con al menos un {n} % de integridad.') }
    ],
    back: L3('Vai da Lola, hai una sorpresa per lei.', 'Geh zu Lola, du hast eine Überraschung für sie.', 'Ve a ver a Lola, tienes una sorpresa para ella.'),
    end: [
      ['rider', 'happy', 'Vieni fuori, Lola! C\'è mezzo paese che ti aspetta.', 'Komm mal mit vor die Tür, Lola! Draußen steht das halbe Dorf und wartet auf dich.', '¡Sal un momento, Lola! Medio pueblo te está esperando.'],
      ['lola', 'shocked', 'Aspetta me? Ma io ho fatto solo il mio lavoro!', 'Auf mich? Ich habe doch nur meine Arbeit gemacht!', '¿A mí? ¡Si yo solo hice mi trabajo!'],
      ['rider', 'happy', 'Proprio per questo oggi ricevi una medaglia. L\'ho fatta io con un vecchio bullone.', 'Genau dafür bekommst du heute eine Medaille. Ich habe sie aus einer alten Schraube gemacht.', 'Precisamente por eso hoy recibes una medalla. La he hecho con un viejo tornillo.', { p: 'medal' }],
      ['lola', 'happy', 'È più bella di tutte quelle appese alla parete!', 'Die ist schöner als alle anderen da an der Wand!', '¡Es más bonita que todas las de la pared!', { c: 1 }],
      ['lola', 'happy', 'Aspetta, ne faccio una anche per te. Te la meriti quanto me!', 'Warte, ich mache dir auch eine. Du hast sie genauso verdient!', 'Espera, te hago una a ti también. ¡Te la mereces tanto como yo!']
    ],
    keep: { i: '🎖️', name: L3('Una medaglia fatta con un bullone', 'Eine Medaille aus einer Schraube', 'Una medalla hecha con un tornillo'), text: L3('Lola ne ha una uguale.', 'Lola hat die gleiche.', 'Lola tiene una igual.') }
  });

  Q.push({
    id: 'disertore', world: 3, giver: 'berto', at: 'arca_hangar', after: 'arca_hangar', icon: '🛟', set: 'arca', tone: 'tense', scrap: 150, xp: 40, bond: { berto: 1 },
    title: L3('Berto vuole tornare a casa', 'Berto will nach Hause', 'Berto quiere volver a casa'),
    want: L3('Un marinaio che soffre di vertigini vuole scendere dalla nave volante.', 'Ein Matrose mit Höhenangst will von dem fliegenden Schiff herunter.', 'Un marinero con miedo a las alturas quiere bajar de la nave voladora.'),
    start: [
      ['berto', 'scared', 'Ti prego, non dire a nessuno che sono qui! Mi nascondo dietro le casse.', 'Bitte verrat mich nicht! Ich verstecke mich hier hinter den Kisten.', 'Por favor, ¡no me delates! Me escondo aquí, detrás de las cajas.'],
      ['rider', 'neutral', 'Tranquillo, da me non lo saprà nessuno. Ma da chi ti nascondi?', 'Keine Sorge, von mir erfährt niemand etwas. Vor wem versteckst du dich denn?', 'Tranquilo, por mí no se enterará nadie. ¿Y de quién te escondes?'],
      ['berto', 'worried', 'Dall\'ammiraglio. Questa nave volante è sua, e io sono Berto, uno dei suoi marinai.', 'Vor dem Admiral. Ihm gehört dieses fliegende Schiff, und ich bin Berto, einer von seinen Matrosen.', 'Del almirante. Esta nave voladora es suya, y yo soy Berto, uno de sus marineros.'],
      ['rider', 'neutral', 'Non ti piace stare qui?', 'Gefällt es dir hier nicht?', '¿No te gusta estar aquí?'],
      ['berto', 'scared', 'No, soffro terribilmente di vertigini! Pensavo che un marinaio lavorasse sull\'acqua.', 'Nein, ich habe furchtbare Höhenangst! Ich dachte, als Matrose arbeitet man auf dem Wasser.', 'No, ¡tengo un miedo horrible a las alturas! Creía que un marinero trabajaba en el agua.', { c: 1 }],
      ['berto', 'worried', 'Vorrei tornare a casa, ma non so dove sono le scialuppe.', 'Ich möchte nach Hause, aber ich weiß nicht, wo die Rettungsboote hängen.', 'Quiero volver a casa, pero no sé dónde están los botes salvavidas.'],
      ['rider', 'determined', 'Resta nascosto, do un\'occhiata in giro!', 'Bleib in deinem Versteck, ich sehe mich mal um!', 'Quédate escondido, ¡voy a echar un vistazo!']
    ],
    stages: [
      { type: 'photo', level: 'arca_hangar', n: 2, v: 7, icon: '🛟', text: L3('Trova {n} scialuppe nell\'hangar dell\'Arca. Passa piano.', 'Finde im Hangar der Arche {n} Rettungsboote. Fahr langsam daran vorbei.', 'Encuentra {n} botes salvavidas en el hangar del Arca. Pasa despacio.') },
      { type: 'talk', who: 'berto', at: 'arca_hangar', text: L3('Prepara la fuga con Berto.', 'Plane mit Berto die Flucht.', 'Prepara la huida con Berto.'), scene: [
        ['rider', 'happy', 'Ho trovato due scialuppe! Sono in fondo, appese alla parete.', 'Ich habe zwei Rettungsboote gefunden! Sie hängen ganz hinten an der Wand.', '¡He encontrado dos botes salvavidas! Están al fondo, colgados en la pared.'],
        ['berto', 'happy', 'Due? Allora possono venire anche i miei amici!', 'Zwei? Dann können meine Freunde ja auch mitkommen!', '¿Dos? ¡Entonces también pueden venir mis amigos!'],
        ['rider', 'neutral', 'Quanti siete?', 'Wie viele seid ihr denn?', '¿Cuántos sois?'],
        ['berto', 'worried', 'Con me siamo in undici. Purtroppo per arrivare alle scialuppe bisogna passare davanti alle guardie.', 'Mit mir sind wir elf. Leider muss man an den Wachen auf dem Deck vorbei, um zu den Booten zu kommen.', 'Conmigo somos once. Por desgracia, para llegar a los botes hay que pasar por delante de los guardias.'],
        ['rider', 'determined', 'Allora io distraggo le guardie, e voi intanto correte alle scialuppe.', 'Dann lenke ich die Wachen ab, und ihr lauft in der Zeit zu den Booten.', 'Entonces yo distraigo a los guardias, y vosotros mientras tanto corréis a los botes.', { c: 1 }],
        ['berto', 'happy', 'Lo faresti davvero per noi? Allora ci vediamo giù, in spiaggia!', 'Das würdest du für uns tun? Dann sehen wir uns unten am Strand!', '¿Harías eso por nosotros? ¡Entonces nos vemos abajo, en la playa!']
      ] },
      { type: 'ride', level: 'arca_ponte', cond: { hp: 0.5 }, text: L3('Distrai le guardie sul ponte dell\'Arca. Arriva al traguardo con almeno il {n} % di integrità.', 'Lenk an Deck die Wachen ab. Der Zustand deines Rads muss im Ziel mindestens {n} % betragen.', 'Distrae a los guardias en la cubierta del Arca. Llega a la meta con al menos un {n} % de integridad.') }
    ],
    back: L3('Incontra Berto e i suoi amici giù in spiaggia.', 'Triff Berto und seine Freunde unten am Strand.', 'Reúnete con Berto y sus amigos abajo, en la playa.'),
    end: [
      ['rider', 'happy', 'Eccovi! Siete arrivati tutti bene?', 'Da seid ihr ja! Sind alle gut angekommen?', '¡Aquí estáis! ¿Habéis llegado todos bien?'],
      ['berto', 'happy', 'Sì, tutti e undici! Le guardie guardavano solo te e non si sono accorte di niente.', 'Ja, alle elf! Die Wachen haben nur auf dich geschaut und nichts gemerkt.', 'Sí, ¡los once! Los guardias solo te miraban a ti y no se dieron cuenta de nada.'],
      ['rider', 'neutral', 'E adesso che cosa volete fare?', 'Was wollt ihr jetzt machen?', '¿Y qué queréis hacer ahora?'],
      ['berto', 'happy', 'Apriamo un ristorante insieme, qui sulla spiaggia. Al piano terra, naturalmente!', 'Wir machen zusammen ein Restaurant auf, hier am Strand. Im Erdgeschoss natürlich!', 'Vamos a abrir juntos un restaurante, aquí en la playa. ¡En la planta baja, por supuesto!', { c: 1 }],
      ['berto', 'happy', 'Questo salvagente non mi serve più. Prendilo tu, come piccolo ringraziamento!', 'Diesen Rettungsring brauche ich nicht mehr. Nimm ihn bitte, als kleines Dankeschön!', 'Este salvavidas ya no me hace falta. Quédatelo, ¡como pequeño agradecimiento!']
    ],
    keep: { i: '🛟', name: L3('Il salvagente di Berto', 'Bertos Rettungsring', 'El salvavidas de Berto'), text: L3('Viene dalla nave volante.', 'Er kommt von dem fliegenden Schiff.', 'Viene de la nave voladora.') }
  });

  // ---------------------------------------------------------------- world 4
  Q.push({
    id: 'pane', world: 4, giver: 'sette', at: 'sant_elmo_1565', after: 'accampamento_marsa', icon: '🍞', set: 'siege', tone: 'poignant', scrap: 150, xp: 35, bond: { sette: 1 },
    title: L3('Pane invece di battaglie', 'Brot statt Kampf', 'Pan en vez de batallas'),
    want: L3('Un soldatino non vuole più combattere: vuole fare il pane.', 'Ein Spielzeugsoldat möchte nicht mehr kämpfen, sondern Brot backen.', 'Un soldadito de juguete ya no quiere luchar: quiere hacer pan.'),
    start: [
      ['sette', 'neutral', 'Alt, chi va là? Sono il soldato numero 7 e faccio la guardia a questa porta.', 'Halt, wer ist da? Ich bin Soldat Nummer 7 und bewache dieses Tor.', 'Alto, ¿quién va? Soy el soldado número 7 y vigilo esta puerta.'],
      ['rider', 'shocked', 'Ma tu sei un soldatino di latta!', 'Du bist ja ein Spielzeugsoldat aus Blech!', '¡Pero si eres un soldadito de hojalata!'],
      ['sette', 'sad', 'Sì, ci ha costruiti un orologiaio. Ogni mattina qualcuno ci carica, e noi dobbiamo combattere.', 'Ja, ein Uhrmacher hat uns gebaut. Jeden Morgen zieht uns jemand auf, damit wir kämpfen.', 'Sí, nos construyó un relojero. Cada mañana alguien nos da cuerda para que luchemos.'],
      ['rider', 'neutral', 'Ma tu vuoi combattere?', 'Willst du das denn überhaupt?', '¿Y tú quieres luchar?'],
      ['sette', 'sad', 'No! Vorrei tanto fare il pane, per noi e per i soldati dall\'altra parte.', 'Nein! Viel lieber würde ich Brot backen, für uns und für die Soldaten auf der anderen Seite.', '¡No! Preferiría hacer pan, para nosotros y para los soldados del otro lado.', { c: 1 }],
      ['rider', 'happy', 'Mi sembra molto meglio. Che cosa ti serve?', 'Das klingt viel besser. Was brauchst du dafür?', 'Eso suena mucho mejor. ¿Qué te hace falta?'],
      ['sette', 'worried', 'Solo la farina. I nostri tre sacchi sono caduti sulla strada nell\'ultima battaglia.', 'Nur Mehl. Unsere drei Säcke sind beim letzten Kampf auf die Straße gefallen.', 'Solo harina. Nuestros tres sacos se cayeron en la carretera en la última batalla.']
    ],
    stages: [
      { type: 'collect', level: 'sant_elmo_1565', n: 3, icon: '🌾', text: L3('Raccogli {n} sacchi di farina a Sant\'Elmo.', 'Sammle in Sant\'Elmo {n} Säcke Mehl ein.', 'Recoge {n} sacos de harina en San Telmo.') },
      { type: 'talk', who: 'sette', at: 'sant_elmo_1565', text: L3('Porta la farina al numero 7.', 'Bring Nummer 7 das Mehl.', 'Llévale la harina al número 7.'), scene: [
        ['rider', 'happy', 'Ecco i tre sacchi. Bastano?', 'Hier sind die drei Säcke. Reicht das?', 'Aquí están los tres sacos. ¿Es suficiente?'],
        ['sette', 'happy', 'Bastano anche per due pani! Uno è per il numero 8, che combatte nell\'altro esercito.', 'Das reicht sogar für zwei Brote! Eins davon ist für Nummer 8, er kämpft in der anderen Armee.', '¡Llega hasta para dos panes! Uno es para el número 8, que lucha en el otro ejército.', { p: 'bread' }],
        ['rider', 'shocked', 'Regali un pane al tuo nemico?', 'Du schenkst deinem Gegner ein Brot?', '¿Le regalas un pan a tu enemigo?'],
        ['sette', 'sad', 'In realtà siamo amici. Ma appena qualcuno ci carica con questa chiave, dobbiamo combattere.', 'Eigentlich sind wir Freunde. Sobald uns aber jemand mit diesem Schlüssel aufzieht, müssen wir kämpfen.', 'En realidad somos amigos. Pero en cuanto alguien nos da cuerda con esta llave, tenemos que luchar.'],
        ['rider', 'determined', 'E allora la chiave tienila tu! Così decidi tu che cosa fare.', 'Dann behalt den Schlüssel doch selbst! So entscheidest du, was du machst.', '¡Pues quédate tú con la llave! Así decides tú lo que haces.', { p: 'key', c: 1 }],
        ['sette', 'happy', 'Nessuno di noi ci aveva mai pensato! Porti il pane al numero 8, finché è caldo?', 'Darauf ist noch keiner von uns gekommen! Bringst du Nummer 8 das Brot, solange es warm ist?', '¡A ninguno se nos había ocurrido! ¿Le llevas el pan al número 8 mientras está caliente?']
      ] },
      { type: 'ride', level: 'accampamento_marsa', cond: { killsMax: 8 }, text: L3('Porta il pane al numero 8, nell\'accampamento di Marsa. Batti al massimo {n} nemici: vieni in pace.', 'Bring Nummer 8 das Brot ins Lager von Marsa. Besiege höchstens {n} Gegner, du kommst ja in Frieden.', 'Lleva el pan al número 8, al campamento de Marsa. Vence como máximo a {n} enemigos: vienes en son de paz.') }
    ],
    back: L3('Racconta al numero 7 com\'è andata all\'accampamento.', 'Erzähl Nummer 7, wie es im Lager war.', 'Cuéntale al número 7 cómo ha ido en el campamento.'),
    end: [
      ['sette', 'worried', 'È stato contento del pane il numero 8?', 'Hat Nummer 8 sich über das Brot gefreut?', '¿Se ha alegrado el número 8 con el pan?'],
      ['rider', 'happy', 'Contentissimo, e l\'ha diviso con tutto l\'accampamento!', 'Sehr sogar, und er hat es mit dem ganzen Lager geteilt!', 'Muchísimo, ¡y lo ha compartido con todo el campamento!'],
      ['rider', 'happy', 'Domani vogliono venire tutti a colazione, invece di combattere.', 'Morgen wollen sie alle zum Frühstück kommen, statt zu kämpfen.', 'Mañana quieren venir todos a desayunar en vez de luchar.'],
      ['sette', 'happy', 'Allora mi alzo prestissimo e faccio il pane per tutti e due gli eserciti!', 'Dann stehe ich ganz früh auf und backe für beide Armeen!', '¡Entonces me levanto tempranísimo y hago pan para los dos ejércitos!', { c: 1 }],
      ['sette', 'happy', 'Ecco la chiave della nostra porta. D\'ora in poi resta aperta, quindi tienila pure.', 'Hier ist der Schlüssel für unser Tor. Ab jetzt bleibt es offen, also behalt ihn ruhig.', 'Aquí está la llave de nuestra puerta. A partir de ahora queda abierta, así que quédatela.', { p: 'key' }]
    ],
    keep: { i: '🗝️', name: L3('La chiave della porta', 'Der Schlüssel zum Tor', 'La llave de la puerta'), text: L3('La porta di Sant\'Elmo adesso resta aperta.', 'Das Tor von Sant\'Elmo bleibt jetzt offen.', 'La puerta de San Telmo ahora queda abierta.') }
  });

  Q.push({
    id: 'basilico', world: 4, giver: 'b4', at: 'serra_robot', after: 'cucina_3000', icon: '🌿', set: 'neon', tone: 'sweet', scrap: 165, xp: 40, bond: { b4: 1, nonna: 1 },
    title: L3('L\'ultimo basilico', 'Das letzte Basilikum', 'La última albahaca'),
    want: L3('Nell\'anno 3000 un robot cura una pianta che nessuno conosce più.', 'Im Jahr 3000 pflegt ein Roboter eine Pflanze, die sonst niemand mehr kennt.', 'En el año 3000 un robot cuida una planta que ya nadie conoce.'),
    start: [
      ['b4', 'worried', 'Ferma la bici! Stai per passare sulla mia pianta!', 'Stopp! Du fährst gleich über meine Pflanze!', '¡Para la bici! ¡Vas a pasar por encima de mi planta!'],
      ['rider', 'shocked', 'Oh, non l\'avevo vista! Che pianta è?', 'Oh, die habe ich gar nicht gesehen! Was ist das denn für eine?', '¡Ay, no la había visto! ¿Qué planta es?'],
      ['b4', 'neutral', 'Purtroppo non lo so. Sono il robot B-4, e nel 3000 nessuno mangia più le piante.', 'Das weiß ich leider nicht. Ich bin der Roboter B-4, und im Jahr 3000 isst niemand mehr Pflanzen.', 'Por desgracia no lo sé. Soy el robot B-4, y en el año 3000 ya nadie come plantas.'],
      ['rider', 'happy', 'Questo è profumo di basilico! Nonna Carmela lo mette in tutti i sughi.', 'Das riecht nach Basilikum! Bei Nonna Carmela kommt das in jede Soße.', '¡Huele a albahaca! Nonna Carmela la pone en todas las salsas.', { c: 1 }],
      ['b4', 'happy', 'Basilico, che bella parola! Allora questo sarà l\'ultimo del mondo.', 'Basilikum, was für ein schönes Wort! Dann ist das hier wohl das letzte auf der Welt.', 'Albahaca, ¡qué palabra tan bonita! Entonces esta será la última del mundo.'],
      ['rider', 'neutral', 'Hai ancora qualche seme? Così potremmo far crescere altre piante.', 'Hast du vielleicht noch Samen? Daraus könnte man neue Pflanzen ziehen.', '¿Te queda alguna semilla? Así podríamos cultivar más plantas.'],
      ['b4', 'worried', 'Ce ne dovrebbero essere tre da qualche parte nella serra. Purtroppo i miei occhi non funzionano bene.', 'Drei müssten noch irgendwo im Gewächshaus liegen. Meine Augen sind dafür leider zu schlecht.', 'Debería haber tres en alguna parte del invernadero. Por desgracia, mis ojos no funcionan bien.']
    ],
    stages: [
      { type: 'collect', level: 'serra_robot', n: 3, icon: '🌱', text: L3('Cerca {n} semi di basilico nella serra.', 'Such im Gewächshaus {n} Basilikumsamen.', 'Busca {n} semillas de albahaca en el invernadero.') },
      { type: 'quiz', topic: 'cibo', n: 2, need: 2, who: 'b4', at: 'serra_robot', text: L3('Spiega a B-4 che cosa mangiano le persone. Ti servono {n} risposte giuste.', 'Erklär B-4, was Menschen essen. Du brauchst {n} richtige Antworten.', 'Explícale a B-4 qué comen las personas. Necesitas {n} respuestas correctas.') },
      { type: 'talk', who: 'b4', at: 'serra_robot', text: L3('Parla con B-4 delle sue piante.', 'Sprich mit B-4 über seine Pflanzen.', 'Habla con B-4 de sus plantas.'), scene: [
        ['b4', 'happy', 'I semi sono già nella terra, e io li annaffio ogni giorno.', 'Die Samen sind schon in der Erde, und ich gieße sie jeden Tag.', 'Las semillas ya están en la tierra, y las riego todos los días.', { p: 'flowerpot' }],
        ['rider', 'happy', 'Ottimo! Allora perché hai quella faccia triste?', 'Prima! Warum machst du dann so ein trauriges Gesicht?', '¡Muy bien! ¿Entonces por qué tienes esa cara triste?'],
        ['b4', 'sad', 'La cucina dei robot vuole tutte le piante per farne polvere. Un vaso l\'ha già preso.', 'Die Roboterküche will aus allen Pflanzen Pulver machen. Einen Blumentopf hat sie schon mitgenommen.', 'La cocina de los robots quiere todas las plantas para hacer polvo. Ya se ha llevado una maceta.'],
        ['rider', 'shocked', 'Ma non le hai detto che non vuoi?', 'Hast du ihr denn nicht gesagt, dass du das nicht willst?', '¿Pero no le has dicho que no quieres?'],
        ['b4', 'sad', 'Non ne sono capace. Non ho mai detto di no in vita mia.', 'Das kann ich nicht. Ich habe noch nie in meinem Leben Nein gesagt.', 'No soy capaz. Nunca en mi vida he dicho que no.', { c: 1 }],
        ['rider', 'determined', 'Si può imparare! Tu prova a dire di no, e io ti riporto il vaso.', 'Das kann man lernen! Üb du das Neinsagen, und ich hole dir den Topf zurück.', '¡Se puede aprender! Tú practica a decir que no, y yo te traigo la maceta.']
      ] },
      { type: 'ride', level: 'cucina_3000', cond: { hp: 0.3 }, text: L3('Riprendi il vaso dalla cucina dei robot. Arriva al traguardo con almeno il {n} % di integrità.', 'Hol den Blumentopf aus der Roboterküche zurück. Der Zustand deines Rads muss im Ziel mindestens {n} % betragen.', 'Recupera la maceta de la cocina de los robots. Llega a la meta con al menos un {n} % de integridad.') }
    ],
    back: L3('Riporta il vaso a B-4.', 'Bring B-4 den Topf zurück.', 'Devuélvele la maceta a B-4.'),
    end: [
      ['rider', 'happy', 'Ecco il tuo vaso! E con me c\'è anche Nonna Carmela.', 'Hier ist dein Topf! Ich habe dir auch Nonna Carmela mitgebracht.', '¡Aquí está tu maceta! Y también he traído a Nonna Carmela.', { to: 'b4', p: 'flowerpot' }],
      ['nonna', 'happy', 'Buongiorno, B-4! Qui c\'è lo stesso profumo di casa mia.', 'Guten Tag, B-4! Hier riecht es ja wie bei mir zu Hause.', '¡Buenos días, B-4! Aquí huele como en mi casa.', { to: 'b4' }],
      ['b4', 'happy', 'Oggi la cucina è tornata, e io ho detto di no!', 'Die Küche war heute wieder hier, und ich habe einfach Nein gesagt!', 'Hoy ha vuelto la cocina, ¡y yo le he dicho que no!', { to: 'nonna', c: 1 }],
      ['nonna', 'happy', 'Bravissimo! Allora adesso ti insegno a fare un sugo come si deve.', 'Sehr gut! Dann zeige ich dir jetzt, wie man daraus eine richtige Soße kocht.', '¡Muy bien! Pues ahora te enseño a hacer una salsa de verdad.', { to: 'b4' }],
      ['b4', 'happy', 'Un vaso è anche per te. Non dimenticare di annaffiarlo, per favore!', 'Für dich habe ich auch einen Topf. Vergiss bitte nicht, ihn zu gießen!', 'Una maceta es para ti. ¡No te olvides de regarla, por favor!', { to: 'rider' }]
    ],
    keep: { i: '🪴', name: L3('Un vaso di basilico', 'Ein Topf Basilikum', 'Una maceta de albahaca'), text: L3('Viene dall\'anno 3000 e va annaffiato.', 'Er kommt aus dem Jahr 3000 und muss gegossen werden.', 'Viene del año 3000 y hay que regarla.') }
  });

  Q.push({
    id: 'doppio', world: 4, giver: 'doppio', at: 'due_orologi', after: 'clessidra', icon: '🪞', set: 'clock', tone: 'absurd', scrap: 175, xp: 40, bond: {  },
    title: L3('Il tuo doppio', 'Dein Doppelgänger', 'Tu doble'),
    want: L3('Nella strada dei due orologi ci sono due persone come te.', 'In der Straße mit den zwei Uhren gibt es dich zweimal.', 'En la calle de los dos relojes hay dos personas como tú.'),
    start: [
      ['rider', 'shocked', 'Un attimo, ma hai la mia stessa faccia!', 'Moment mal, du siehst ja genauso aus wie ich!', 'Un momento, ¡pero si tienes mi misma cara!'],
      ['doppio', 'happy', 'Perché io sono te! Qui due orologi segnano ore diverse, perciò ci siamo due volte.', 'Ich bin ja auch du! Hier gehen zwei Uhren verschieden, deshalb gibt es uns zweimal.', '¡Porque yo soy tú! Aquí dos relojes marcan horas distintas, por eso existimos dos veces.'],
      ['rider', 'neutral', 'E che cosa fai mentre io sono in viaggio?', 'Was machst du denn, während ich unterwegs bin?', '¿Y qué haces mientras yo estoy de viaje?'],
      ['doppio', 'neutral', 'Scrivo il diario del tuo viaggio. È già diventato bello grosso!', 'Ich schreibe Tagebuch über deine Reise. Es ist schon ziemlich dick geworden!', 'Escribo el diario de tu viaje. ¡Ya es bastante gordo!', { p: 'book' }],
      ['rider', 'happy', 'Un diario su di me? Posso leggerlo?', 'Ein Tagebuch über mich? Darf ich es lesen?', '¿Un diario sobre mí? ¿Puedo leerlo?'],
      ['doppio', 'happy', 'Solo se mi batti in una gara!', 'Nur, wenn du mich in einem Rennen schlägst!', '¡Solo si me ganas en una carrera!']
    ],
    stages: [
      { type: 'ride', level: 'due_orologi', cond: { time: 0.95 }, text: L3('Corri contro il tuo doppio. Devi fare {n} o meno.', 'Fahr gegen deinen Doppelgänger. Deine Zeit: {n} oder weniger.', 'Corre contra tu doble. Tienes que hacer {n} o menos.') },
      { type: 'talk', who: 'doppio', at: 'due_orologi', text: L3('Leggi il diario del tuo doppio.', 'Lies das Tagebuch deines Doppelgängers.', 'Lee el diario de tu doble.'), scene: [
        ['doppio', 'neutral', 'D\'accordo, hai vinto. Ecco il diario.', 'Na schön, du hast gewonnen. Hier ist das Tagebuch.', 'De acuerdo, has ganado. Aquí está el diario.'],
        ['rider', 'neutral', 'Ma manca proprio la prima pagina! Che cosa c\'era scritto?', 'Da fehlt ja die allererste Seite! Was stand denn darauf?', '¡Pero si falta la primera página! ¿Qué ponía?', { p: 'book' }],
        ['doppio', 'worried', 'Che il primo giorno avevi una gran paura e volevi tornare indietro.', 'Dass du am ersten Tag große Angst hattest und wieder umkehren wolltest.', 'Que el primer día tenías mucho miedo y querías dar la vuelta.'],
        ['rider', 'neutral', 'È vero, me lo ricordo bene. E perché la pagina non c\'è più?', 'Das stimmt, daran erinnere ich mich noch gut. Warum ist die Seite weg?', 'Es verdad, me acuerdo muy bien. ¿Y por qué ya no está la página?'],
        ['doppio', 'sad', 'Pensavo che ti vergognassi. Così l\'ho buttata via nel deserto di sabbia.', 'Ich dachte, das ist dir peinlich. Deshalb habe ich sie in der Sandwüste weggeworfen.', 'Pensaba que te daría vergüenza. Por eso la tiré en el desierto de arena.', { c: 1 }],
        ['rider', 'determined', 'Allora la vado a riprendere. Fa parte della mia storia!', 'Dann hole ich sie zurück. Sie gehört doch zu meiner Geschichte!', 'Pues voy a recuperarla. ¡Es parte de mi historia!']
      ] },
      { type: 'collect', level: 'clessidra', n: 1, icon: '📄', text: L3('Cerca la pagina del diario nel deserto della clessidra.', 'Such in der Wüste der Sanduhr die Seite aus dem Tagebuch.', 'Busca la página del diario en el desierto del reloj de arena.') }
    ],
    back: L3('Porta la pagina al tuo doppio.', 'Bring die Seite zu deinem Doppelgänger.', 'Llévale la página a tu doble.'),
    end: [
      ['rider', 'happy', 'Ecco la pagina! Adesso la incolliamo di nuovo al suo posto.', 'Hier ist die Seite! Jetzt kleben wir sie wieder ein.', '¡Aquí está la página! Ahora la volvemos a pegar en su sitio.', { p: 'letter' }],
      ['doppio', 'happy', 'Avevi paura e sei andato avanti lo stesso. Così il diario è molto più bello.', 'Du hattest Angst und bist trotzdem weitergefahren. So liest es sich wirklich viel schöner.', 'Tenías miedo y aun así seguiste adelante. Así el diario es mucho más bonito.'],
      ['rider', 'happy', 'Lo penso anch\'io. Da oggi lo scrivo io!', 'Ja, so gefällt es mir auch. Ab heute schreibe ich selbst weiter!', 'Yo también lo creo. ¡A partir de hoy lo escribo yo!'],
      ['doppio', 'happy', 'Davvero? Allora posso finalmente andare in vacanza al mare!', 'Wirklich? Dann kann ich ja endlich Urlaub am Meer machen!', '¿De verdad? ¡Entonces por fin puedo irme de vacaciones a la playa!', { c: 1 }],
      ['doppio', 'laugh', 'Ecco già la mia cartolina. Da me è un\'ora più tardi!', 'Hier ist schon meine Postkarte. Bei mir ist es nämlich eine Stunde später!', 'Aquí tienes ya mi postal. ¡Es que para mí es una hora más tarde!']
    ],
    keep: { i: '🏖️', name: L3('Una cartolina dal mare', 'Eine Postkarte vom Meer', 'Una postal de la playa'), text: L3('«Il tempo è bello. Tanti saluti, il tuo doppio»', '„Das Wetter ist schön. Viele Grüße, dein Doppelgänger“', '«Hace buen tiempo. Muchos saludos, tu doble»') }
  });

  Q.push({
    id: 'minuto', world: 4, giver: 'marija', at: 'due_orologi', after: 'ora_zero', icon: '⏳', set: 'clock', tone: 'bittersweet', scrap: 190, xp: 40, bond: { marija: 2 },
    title: L3('Il minuto perso', 'Die verlorene Minute', 'El minuto perdido'),
    want: L3('Marija è arrivata un minuto troppo tardi per salutare sua madre.', 'Marija hat den Abschied von ihrer Mutter um eine Minute verpasst.', 'Marija llegó un minuto tarde y no pudo despedirse de su madre.'),
    start: [
      ['rider', 'worried', 'Hai l\'aria così triste. Posso fare qualcosa per te?', 'Du siehst so traurig aus. Kann ich etwas für dich tun?', 'Pareces muy triste. ¿Puedo hacer algo por ti?'],
      ['marija', 'sad', 'Oggi mia madre si è trasferita in Sicilia. Volevo salutarla alla fermata dell\'autobus per il porto.', 'Meine Mutter ist heute nach Sizilien gezogen. Ich wollte mich am Bus zum Hafen von ihr verabschieden.', 'Hoy mi madre se ha mudado a Sicilia. Quería despedirme en la parada del autobús al puerto.'],
      ['marija', 'sad', 'Poi all\'improvviso il tempo si è fermato. Quando è ripartito, l\'autobus era già via da un minuto.', 'Dann ist auf einmal die Zeit stehen geblieben. Als sie weiterlief, war der Bus seit einer Minute weg.', 'De repente el tiempo se paró. Cuando volvió a correr, hacía un minuto que el autobús se había ido.', { c: 1 }],
      ['rider', 'sad', 'Che rabbia, per un solo minuto! Non si può tornare indietro?', 'Wie gemein, nur eine einzige Minute! Kann man die nicht zurückdrehen?', '¡Qué rabia, por un solo minuto! ¿No se puede volver atrás?'],
      ['marija', 'determined', 'Forse sì! Io faccio l\'orologiaia, sai?', 'Doch, das könnte klappen! Ich bin nämlich Uhrmacherin.', '¡Quizá sí! Es que soy relojera.'],
      ['marija', 'neutral', 'In quel momento il mio orologio si è rotto in sei pezzi. Se li avessi, potrei ripararlo.', 'Meine Uhr ist in sechs Teile zerbrochen, als die Zeit stehen blieb. Wenn ich die Teile hätte, könnte ich sie reparieren.', 'Cuando se paró el tiempo, mi reloj se rompió en seis piezas. Si las tuviera, podría repararlo.'],
      ['rider', 'determined', 'Sei pezzi, ce la posso fare! Comincio subito da questa strada.', 'Sechs Teile, das schaffe ich! Ich fange gleich in dieser Straße an.', 'Seis piezas, ¡puedo conseguirlo! Empiezo ahora mismo por esta calle.']
    ],
    stages: [
      { type: 'collect', level: 'due_orologi', n: 2, icon: '⏳', text: L3('Cerca {n} pezzi dell\'orologio di Marija nella strada dei due orologi.', 'Such in der Straße mit den zwei Uhren {n} Teile von Marijas Uhr.', 'Busca {n} piezas del reloj de Marija en la calle de los dos relojes.') },
      { type: 'collect', level: 'sala_ingranaggi', n: 2, icon: '⏳', text: L3('Cerca altri {n} pezzi nella sala degli ingranaggi.', 'Such im Saal der Zahnräder {n} weitere Teile.', 'Busca otras {n} piezas en la sala de los engranajes.') },
      { type: 'collect', level: 'ora_zero', n: 2, icon: '⏳', text: L3('Cerca gli ultimi {n} pezzi nell\'ora che non esiste.', 'Such in der Stunde, die es nicht gibt, die letzten {n} Teile.', 'Busca las últimas {n} piezas en la hora que no existe.') },
      { type: 'talk', who: 'marija', at: 'due_orologi', text: L3('Porta i sei pezzi a Marija.', 'Bring Marija die sechs Teile.', 'Llévale las seis piezas a Marija.'), scene: [
        ['rider', 'happy', 'Ho trovato tutti e sei i pezzi! Adesso puoi riparare l\'orologio?', 'Ich habe alle sechs Teile gefunden! Kannst du die Uhr jetzt reparieren?', '¡He encontrado las seis piezas! ¿Ya puedes reparar el reloj?'],
        ['marija', 'happy', 'Sì, funziona di nuovo! Con questo posso tornare indietro di un minuto, ma una volta sola.', 'Ja, sie läuft schon wieder! Damit kann ich genau eine Minute zurückdrehen, aber nur ein einziges Mal.', 'Sí, ¡ya funciona! Con él puedo volver atrás un minuto, pero solo una vez.', { p: 'watch' }],
        ['rider', 'happy', 'Allora puoi ancora salutare tua madre!', 'Dann kannst du dich ja doch noch von deiner Mutter verabschieden!', '¡Entonces todavía puedes despedirte de tu madre!'],
        ['marija', 'worried', 'In teoria sì. Però poco fa è venuto Karm, il mio vicino: sua moglie oggi partorisce.', 'Eigentlich schon. Gerade war aber mein Nachbar Karm hier, und seine Frau bekommt heute ein Kind.', 'En teoría sí. Pero hace un momento ha venido Karm, mi vecino: su mujer va a dar a luz hoy.'],
        ['marija', 'sad', 'Ha perso l\'autobus per l\'ospedale, anche lui per un minuto.', 'Er hat den Bus zum Krankenhaus verpasst, auch nur um eine Minute.', 'Ha perdido el autobús al hospital, también por un minuto.'],
        ['rider', 'worried', 'Il minuto basta solo per uno di voi due, vero?', 'Die Minute reicht nur für einen von euch, oder?', 'El minuto solo alcanza para uno de los dos, ¿verdad?'],
        ['marija', 'happy', 'Sì, e lo regalo a Karm. Da mia madre posso andarci, ma un figlio nasce una volta sola.', 'Ja, und ich schenke sie Karm. Meine Mutter kann ich besuchen, aber ein Kind kommt nur einmal auf die Welt.', 'Sí, y se lo regalo a Karm. A mi madre puedo ir a verla, pero un hijo solo nace una vez.', { c: 1 }]
      ] }
    ],
    back: L3('Chiedi a Marija se Karm ce l\'ha fatta.', 'Frag Marija, ob Karm es geschafft hat.', 'Pregúntale a Marija si Karm ha llegado a tiempo.'),
    end: [
      ['rider', 'neutral', 'Karm è arrivato in tempo all\'ospedale?', 'Ist Karm noch rechtzeitig ins Krankenhaus gekommen?', '¿Ha llegado Karm a tiempo al hospital?'],
      ['marija', 'happy', 'Sì, era lì quando è nata! È una bambina, e si chiama Marija come me.', 'Ja, er war bei der Geburt dabei! Es ist ein Mädchen, und sie heißt Marija, genau wie ich.', 'Sí, ¡estaba allí cuando nació! Es una niña y se llama Marija, como yo.'],
      ['rider', 'happy', 'Hai fatto proprio una bella cosa. E tua madre?', 'Das hast du wirklich gut gemacht. Was ist mit deiner Mutter?', 'Has hecho algo muy bonito. ¿Y tu madre?'],
      ['marija', 'happy', 'Le ho scritto tutto, e la settimana prossima vado da lei in Sicilia.', 'Ich habe ihr alles geschrieben, und nächste Woche fahre ich zu ihr nach Sizilien.', 'Se lo he escrito todo, y la semana que viene voy a verla a Sicilia.', { c: 1 }],
      ['marija', 'happy', 'Questo orologio l\'ho fatto per te, così non perdi mai l\'autobus!', 'Diese Uhr habe ich für dich gebaut, damit du nie einen Bus verpasst!', 'Este reloj lo he hecho para ti, ¡así nunca perderás el autobús!']
    ],
    keep: { i: '⌚', name: L3('L\'orologio di Marija', 'Marijas Uhr', 'El reloj de Marija'), text: L3('Non sbaglia nemmeno di un minuto.', 'Sie geht auf die Minute genau.', 'No se equivoca ni un minuto.') }
  });

  // ---------------------------------------------------------------- the feast
  Q.push({
    id: 'tavola', world: 1, giver: 'nonna', at: 'sliema', after: 'sliema', quests: 10, hidden: true, icon: '🍽️', set: 'kitchen', tone: 'triumph', scrap: 150, xp: 40, bond: { nonna: 2 },
    title: L3('La grande cena', 'Das große Essen', 'La gran cena'),
    want: L3('Nonna invita a cena tutte le persone che hai aiutato.', 'Nonna lädt alle zum Essen ein, denen du geholfen hast.', 'Nonna invita a cenar a todas las personas a las que has ayudado.'),
    start: [
      ['nonna', 'happy', 'Ma lo sai quante persone hai aiutato durante il tuo viaggio?', 'Weißt du eigentlich, wie vielen Leuten du auf deiner Reise geholfen hast?', '¿Sabes a cuánta gente has ayudado durante tu viaje?'],
      ['rider', 'happy', 'A dire il vero, non le ho contate.', 'Ehrlich gesagt habe ich nicht mitgezählt.', 'La verdad es que no las he contado.'],
      ['nonna', 'happy', 'Io sì! Per questo stasera cucino per tutti, e tu sarai al centro della tavola.', 'Ich schon! Deshalb koche ich heute Abend für alle, und du sitzt mittendrin.', '¡Yo sí! Por eso esta noche cocino para todos, y tú te sientas en el centro.'],
      ['rider', 'shocked', 'Per tutti? Ma ci stanno nella tua cucina?', 'Für alle? Passen die denn in deine Küche?', '¿Para todos? ¿Pero caben en tu cocina?'],
      ['nonna', 'happy', 'Mettiamo i tavoli fuori, sul lungomare! Però ci servono ancora delle lanterne.', 'Wir stellen die Tische raus auf die Promenade! Dafür brauchen wir aber noch Laternen.', '¡Ponemos las mesas fuera, en el paseo marítimo! Pero todavía necesitamos farolillos.'],
      ['nonna', 'neutral', 'Prima controlliamo gli ingredienti, così non manca niente.', 'Lass uns zuerst die Zutaten durchgehen, damit beim Kochen nichts fehlt.', 'Primero repasemos los ingredientes, para que no falte nada.']
    ],
    stages: [
      { type: 'quiz', topic: 'cibo', n: 2, need: 2, who: 'nonna', at: 'sliema', text: L3('Controlla gli ingredienti con Nonna. Ti servono {n} risposte giuste.', 'Geh mit Nonna die Zutaten durch. Du brauchst {n} richtige Antworten.', 'Repasa los ingredientes con Nonna. Necesitas {n} respuestas correctas.') },
      { type: 'collect', level: 'sliema', n: 4, icon: '🏮', text: L3('Prendi {n} lanterne dal lungomare di Sliema.', 'Hol {n} Laternen von der Promenade in Sliema.', 'Recoge {n} farolillos del paseo marítimo de Sliema.') },
      { type: 'talk', who: 'nonna', at: 'sliema', text: L3('Apparecchia la tavola con Nonna.', 'Deck mit Nonna den Tisch.', 'Pon la mesa con Nonna.'), scene: [
        ['rider', 'happy', 'Le lanterne sono già appese! Quanti piatti ci servono?', 'Die Laternen hängen schon! Wie viele Teller brauchen wir?', '¡Los farolillos ya están colgados! ¿Cuántos platos necesitamos?', { p: 'lantern' }],
        ['nonna', 'neutral', 'Undici. Però ho dodici sedie, quindi ne avanza una.', 'Elf. Ich habe aber zwölf Stühle, einer bleibt also übrig.', 'Once. Pero tengo doce sillas, así que sobra una.'],
        ['rider', 'neutral', 'Ma hai contato anche te?', 'Hast du dich selbst denn auch mitgezählt?', '¿Pero te has contado también a ti?'],
        ['nonna', 'shocked', 'Io? Ma io non mi siedo mai, porto sempre i piatti!', 'Mich? Ich sitze doch nie, ich bringe immer das Essen!', '¿A mí? ¡Si yo nunca me siento, siempre sirvo la comida!', { c: 1 }],
        ['rider', 'determined', 'Stasera i piatti li porto io, e tu ti siedi con i tuoi ospiti.', 'Heute bringe ich das Essen, und du setzt dich zu deinen Gästen.', 'Esta noche la comida la sirvo yo, y tú te sientas con tus invitados.'],
        ['nonna', 'happy', 'Oh, tesoro, non me l\'aveva mai proposto nessuno!', 'Ach, mein Schatz, das hat mir noch nie jemand angeboten!', 'Ay, cariño, ¡eso no me lo había ofrecido nunca nadie!'],
        ['nonna', 'happy', 'Adesso manca solo la torta del panettiere. Portala qui intera, mi raccomando!', 'Jetzt fehlt nur noch der Kuchen vom Bäcker. Bring ihn bitte heil hierher!', 'Ahora solo falta la tarta del panadero. ¡Tráela entera, por favor!']
      ] },
      { type: 'ride', level: 'sliema', cond: { hard: 1 }, text: L3('Prendi la torta dal panettiere di Sliema. Atterraggi duri consentiti: {n}.', 'Hol den Kuchen vom Bäcker in Sliema. Du darfst höchstens {n}-mal hart landen.', 'Recoge la tarta del panadero en Sliema. Aterrizajes duros permitidos: {n}.') }
    ],
    back: L3('Siediti a tavola con gli altri.', 'Setz dich zu den anderen an den Tisch.', 'Siéntate a la mesa con los demás.'),
    end: [
      ['guze', 'happy', 'Ecco la torta! Adesso possiamo finalmente cominciare.', 'Da kommt ja der Kuchen! Jetzt können wir endlich anfangen.', '¡Ahí viene la tarta! Ahora por fin podemos empezar.'],
      { done: 'brodo', then: [['carmnu', 'happy', 'Carmela, il tuo stufato è squisito, e il sale è perfetto!', 'Carmela, dein Eintopf ist ausgezeichnet, und das Salz ist genau richtig!', 'Carmela, tu estofado está riquísimo, ¡y la sal está en su punto!', { to: 'nonna' }]] },
      { done: 'gatto', then: [['bice', 'laugh', 'Sotto il tavolo c\'è il gatto. Ha già svuotato di nuovo tre piatti!', 'Unter dem Tisch sitzt der Kater. Er hat schon wieder drei Teller leer gefressen!', 'Debajo de la mesa está el gato. ¡Ya ha vuelto a vaciar tres platos!']] },
      { done: 'coro', then: [['nottola', 'happy', 'Fate silenzio un attimo! Sentite come cantano i pipistrelli?', 'Seid mal kurz still! Hört ihr, wie die Fledermäuse singen?', '¡Callad un momento! ¿Oís cómo cantan los murciélagos?']] },
      { done: 'medaglia', then: [['lola', 'happy', 'Oggi porto la mia medaglia, perché è una serata speciale.', 'Ich trage heute meine Medaille, weil das ein besonderer Abend ist.', 'Hoy llevo mi medalla, porque es una noche especial.']] },
      { done: 'pane', then: [['sette', 'happy', 'Il pane l\'ho fatto io. Prendetelo, finché è ancora caldo!', 'Das Brot habe ich gebacken. Greift zu, solange es noch warm ist!', 'El pan lo he hecho yo. ¡Coged, que todavía está caliente!']] },
      ['nina', 'happy', 'Nonna Carmela, finalmente ti siedi anche tu! Ti piace?', 'Nonna Carmela sitzt ja auch mal! Schmeckt es dir?', '¡Nonna Carmela, por fin te sientas tú también! ¿Está bueno?', { to: 'nonna' }],
      ['nonna', 'happy', 'È molto più buono, se si mangia a tavola con gli altri! D\'ora in poi faccio sempre così.', 'Es schmeckt viel besser, wenn man dabei sitzt! Das mache ich jetzt immer.', '¡Está mucho más rico cuando una se sienta! A partir de ahora lo haré siempre.', { to: 'nina', c: 1 }],
      ['nonna', 'happy', 'Questo piatto è tuo. Alla mia tavola per te c\'è sempre posto.', 'Dieser Teller gehört dir. Für dich ist an meinem Tisch immer ein Platz frei.', 'Este plato es tuyo. En mi mesa siempre habrá un sitio para ti.', { to: 'rider', p: 'plate' }]
    ],
    keep: { i: '🍽️', name: L3('Il tuo piatto da Nonna', 'Dein Teller bei Nonna', 'Tu plato en casa de Nonna'), text: L3('Alla sua tavola per te c\'è sempre posto.', 'An ihrem Tisch ist immer ein Platz für dich frei.', 'En su mesa siempre hay un sitio para ti.') }
  });

  Q.forEach(function (q) { BY[q.id] = q; });

  // ================================================================== state
  var healed = null;                        // the save object whose quests were checked (new, imported and old saves)
  function qs() {
    if (!isObj(RB.save)) RB.save = {};
    if (!healed || healed !== RB.save.quests) { healed = RB.save.quests = normalize(RB.save.quests); for (var k in healed.on) settle(k); }
    return healed;
  }
  function normalize(o) {
    var r = { on: {}, done: {}, track: null }, k, n = 0;
    o = isObj(o) ? o : {};
    if (isObj(o.done)) for (k in o.done) if (BY[k] && o.done[k]) r.done[k] = 1;
    if (isObj(o.on)) for (k in o.on) {
      if (!BY[k] || r.done[k] || n >= MAX_ON) continue;
      var e = isObj(o.on[k]) ? o.on[k] : {}; n++;
      r.on[k] = { stage: Math.min(int0(e.stage), BY[k].stages.length), n: int0(e.n), m: int0(e.m), t: Math.min(99, int0(e.t)) };
    }
    if (r.on[o.track]) r.track = o.track;
    return r;
  }
  function flags() { if (!isObj(RB.save.story)) RB.save.story = { flags: {}, bonds: {} }; if (!isObj(RB.save.story.flags)) RB.save.story.flags = {}; if (!isObj(RB.save.story.bonds)) RB.save.story.bonds = {}; return RB.save.story.flags; }
  function flag(k) { return flags()['q_' + k]; }
  function setFlag(k, v) { flags()['q_' + k] = v; }
  function addBond(k, n) { flags(); var b = RB.save.story.bonds; b[k] = clamp(Math.round(num(b[k], 0)) + n, -5, 5); }
  function levelDone(id) { var l = RB.save && RB.save.levels && RB.save.levels[id]; return !!(l && l.done); }
  function level(id) { try { return RB.levels && RB.levels.get ? RB.levels.get(id) : null; } catch (e) { return null; } }
  function doneCount() { var n = 0, d = qs().done, k; for (k in d) if (BY[k]) n++; return n; }
  function onCount() { var n = 0, k, o = qs().on; for (k in o) if (BY[k]) n++; return n; }
  function levelsOf(q) { var a = [q.after]; q.stages.forEach(function (s) { if (s.level) a.push(s.level); }); return a; }
  function exists(q) { return levelsOf(q).every(function (id) { return !!level(id); }); }
  // 'done' | 'on' | 'new' | 'locked' (a hidden quest stays "???" and needs `quests` finished ones)
  function state(id) {
    var q = BY[id], s = qs(); if (!q || !exists(q)) return null;
    if (s.done[id]) return 'done';
    if (s.on[id]) return 'on';
    if (q.quests && doneCount() < q.quests) return 'locked';
    if (!levelsOf(q).every(levelDone)) return 'locked';
    return 'new';
  }
  function condOk(c) { if (!c) return true; for (var k in c) if (flag(k) !== c[k]) return false; return true; }
  function stageOf(id) { var o = qs().on[id], q = BY[id]; return o && q ? (q.stages[o.stage] || { type: 'end', text: q.back }) : null; }
  // stages of the other path are passed over
  function settle(id) { var o = qs().on[id], q = BY[id]; while (q.stages[o.stage] && !condOk(q.stages[o.stage]['if'])) o.stage++; }

  function accept(id) {
    if (state(id) !== 'new' || onCount() >= MAX_ON) return false;
    var s = qs(); s.on[id] = { stage: 0, n: 0, m: 0, t: 0 }; s.track = id; settle(id);
    persist(); emit('quest', { id: id, stage: 0, state: 'start' }); return true;
  }
  function drop(id) {
    var s = qs(); if (!s.on[id]) return false;
    delete s.on[id]; delete flags()['q_' + id];
    if (s.track === id) s.track = Object.keys(s.on)[0] || null;
    persist(); return true;
  }
  function track(id) { var s = qs(); s.track = id && s.on[id] ? id : null; persist(); return s.track; }
  function advance(id, quiet) {
    var o = qs().on[id], q = BY[id]; if (!o) return;
    o.stage++; o.n = 0; o.m = 0; o.t = 0; settle(id); persist();
    emit('quest', { id: id, stage: o.stage, state: 'stage' });
    if (!quiet) { sfx('correct'); var st = stageOf(id); toast(L3(q.title.it + ': ' + goalText(id, st).it, q.title.de + ': ' + goalText(id, st).de, q.title.es + ': ' + goalText(id, st).es), 'info'); }
  }
  function complete(id) {
    var s = qs(), q = BY[id]; if (!s.on[id] || s.done[id]) return null;
    delete s.on[id]; s.done[id] = 1; if (s.track === id) s.track = Object.keys(s.on)[0] || null;
    RB.save.scrap = Math.floor(num(RB.save.scrap, 0)) + q.scrap;
    for (var k in q.bond || {}) addBond(k, q.bond[k]);
    if (q.bondIf) q.bondIf.forEach(function (b) { if (condOk(b['if'])) for (var j in b.bond) addBond(j, b.bond[j]); });
    var xp = 0; try { if (RB.game && RB.game.xp) xp = RB.game.xp(q.xp, 'quest') || q.xp; } catch (e) { log(e); }
    persist(); sfx('unlock'); emit('quest', { id: id, stage: q.stages.length, state: 'done', scrap: q.scrap, xp: xp });
    return { scrap: q.scrap, xp: q.xp, keep: q.keep };
  }

  // ================================================================== goals
  // Every goal gets easier with each finished ride that missed it (t), so no quest can stay stuck on a weak bike or a hard mode.
  function limit(c, k, t) {
    var v = c[k];
    if (k === 'hard') return v + 2 * t;
    if (k === 'killsMax') return v + 3 * t;
    if (k === 'time') return v * (1 + 0.1 * t);
    if (k === 'hp') return Math.max(0, v - 0.1 * t);
    if (k === 'trick') return t > 7 ? 0 : Math.round(v * (1 - 0.12 * t) / 50) * 50;
    if (k === 'stars') return Math.max(1, v - Math.floor(t / 2));
    return Math.max(0, v - t);
  }
  function goalN(st, t) {
    var c = st.cond || {};
    if (st.type === 'quiz') return quizNeed(st, t);
    if (st.type === 'collect' || st.type === 'photo' || st.type === 'count') return st.n;
    if (c.hard != null) return limit(c, 'hard', t);
    if (c.killsMax != null) return limit(c, 'killsMax', t);
    if (c.time != null) { var d = level(st.level); return fmt((d ? d.parTime : 60) * limit(c, 'time', t)); }
    if (c.hp != null) return Math.round(limit(c, 'hp', t) * 100);
    if (c.trick != null) return limit(c, 'trick', t);
    if (c.stars != null) return limit(c, 'stars', t);
    return st.need || st.n || '';
  }
  function fmt(s) { return Math.floor(s / 60) + ':' + ('0' + Math.floor(s % 60)).slice(-2); }
  function goalText(id, st) {
    var o = qs().on[id] || { n: 0, t: 0 }, q = BY[id];
    if (!st || !st.text) return q.back;
    var g = fill(st.text, goalN(st, o.t));
    if (st.n > 1 && o.n > 0 && st.type !== 'quiz') { var p = ' (' + o.n + '/' + st.n + ')'; g = L3(g.it + p, g.de + p, g.es + p); }
    return g;
  }
  function isRide(st) { return !!st && (st.type === 'ride' || st.type === 'collect' || st.type === 'photo' || st.type === 'count'); }

  // ================================================================== the ride
  var R = null;        // {s: session, tally, list: [{id, st, o, items}], done}
  function safeSpots(s, n, seed) {
    var sim = s.sim, lv = s.level, d = s.def, F = lv.features || [], O = lv.objects || [], out = [], good = [], x;
    var x0 = num(lv.startX, 0) + 45, x1 = num(lv.finishX, 400) - 30;
    function bad(x) {
      var i, a, b, f, o, g = sim.groundY(x);
      if (g === null || !isFinite(g)) return true;
      for (i = -4; i <= 4; i += 2) { var h = sim.groundY(x + i); if (h === null || !isFinite(h) || Math.abs(h - g) > 0.35 * Math.abs(i) + 0.05) return true; }
      for (i = 0; i < F.length; i++) {
        f = F[i]; a = num(f.runupX, f.x0); b = num(f.landX, f.x1);
        if (f.type === 'gap' || f.type === 'cliff' || f.type === 'wreck' || f.type === 'teeth' || f.type === 'quarry' || f.type === 'pit' || f.type === 'arena' || f.type === 'bastion' || f.type === 'hammers' || f.type === 'trick' || f.type === 'megaramp') { if (x > Math.min(a, f.x0) - 8 && x < Math.max(b, f.x1) + 10) return true; }
      }
      if (d.boss && x > num(d.boss.x0, 1e9) - 25 && x < num(d.boss.x1, -1e9) + 8) return true;
      if (lv.waterY != null && g < lv.waterY + 0.4) return true;
      for (i = 0; i < O.length; i++) { o = O[i]; if ((o.type === 'quiz' || o.type === 'finish') && Math.abs(o.x - x) < 9) return true; if ((o.type === 'spikes' || o.type === 'rockfall' || o.type === 'trickramp' || o.type === 'oil') && Math.abs(o.x - x) < num(o.w, 3) / 2 + 5) return true; }
      return false;
    }
    for (x = x0; x < x1; x += 2) if (!bad(x)) good.push(x);
    for (var k = 0; k < n && good.length; k++) {
      var want = x0 + (x1 - x0) * ((k + 0.5 + 0.24 * Math.sin(seed * 1.7 + k * 2.3)) / n), best = 0;
      for (var j = 1; j < good.length; j++) if (Math.abs(good[j] - want) < Math.abs(good[best] - want)) best = j;
      x = good[best]; out.push({ x: x, y: sim.groundY(x) });
      good = good.filter(function (g) { return Math.abs(g - x) > 14; });
    }
    return out;
  }
  function hash(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h; }
  function rideStart(s) {
    R = null; hideTrack();
    if (!s || !s.def || !s.sim || s.kind === 'trip') return false;
    var on = qs().on, list = [], id;
    for (id in on) {
      if (!BY[id]) continue;
      var st = stageOf(id); if (!isRide(st) || (st.level && st.level !== s.def.id)) continue;
      var e = { id: id, st: st, o: on[id], items: null, gone: on[id].m };
      if (st.type === 'collect' || st.type === 'photo') {
        try { e.items = safeSpots(s, st.n, hash(id + st.level)).map(function (p, i) { return { i: i, x: p.x, y: p.y, got: !!(on[id].m >> i & 1), hold: 0, a: 0 }; }); } catch (er) { log(er); e.items = []; }
        // a level without enough safe ground can never block the quest: what has no place counts as found
        for (var k = e.items.length; k < st.n; k++) e.gone |= 1 << k;
      }
      list.push(e);
    }
    if (!list.length) return false;
    list.sort(function (a, b) { return (b.id === qs().track) - (a.id === qs().track); });
    R = { s: s, list: list, hard: 0, dodge: 0, flips: 0, warn: 0, msg: null, msgT: 0, committed: false };
    return true;
  }
  function bits(m) { var n = 0; while (m) { n += m & 1; m >>= 1; } return n; }
  function update(s, dt) {
    if (!R || !s || R.s !== s) return;
    var st = s.sim.state, i, j, e, it;
    if (dt > 0 && !st.crashed && !st.finished) for (i = 0; i < R.list.length; i++) {
      e = R.list[i]; if (!e.items) continue;
      e.near = null;
      for (j = 0; j < e.items.length; j++) {
        it = e.items[j]; if (it.got) { it.a = Math.min(1, it.a + dt * 2); continue; }
        var dx = it.x - st.x;
        if (e.st.type === 'collect') {
          if (Math.abs(dx) < 1.7 && st.y - it.y < 3.6 + 3 * e.o.t && st.y - it.y > -1.5) { it.got = true; e.gone |= 1 << it.i; note(e, L3('Trovato!', 'Gefunden!', '¡Encontrado!')); sfx('pickup'); }
        } else {
          if (dx < 42 && dx > -6 && (!e.near || dx < e.near.x - st.x)) e.near = it;
          if (Math.abs(dx) < 5.5 && Math.abs(st.speed) < e.st.v + 2 * e.o.t) { it.hold += dt; if (it.hold > 0.3) { it.got = true; e.gone |= 1 << it.i; e.near = null; R.flash = 1; note(e, L3('Clic! Bella foto.', 'Klick! Schönes Foto.', '¡Clic! Buena foto.')); sfx('click'); } }
          else it.hold = 0;
        }
      }
    }
    if (R.flash > 0) R.flash = Math.max(0, R.flash - dt * 4);
    if (R.msgT > 0) R.msgT -= dt;
    showTrack(s, dt);
  }
  function note(e, t) { R.msg = t; R.msgT = 1.8; R.msgId = e.id; }
  function passes(c, r, t) {
    if (!c) return true;
    var st = R.s.sim.state, def = R.s.def;
    if (c.hard != null && R.hard > limit(c, 'hard', t)) return false;
    if (c.killsMax != null && int0(r.kills) > limit(c, 'killsMax', t)) return false;
    if (c.time != null && num(r.time, 1e9) > def.parTime * limit(c, 'time', t)) return false;
    if (c.hp != null && num(st.hp, 0) / Math.max(1, num(st.hpMax, 1)) < limit(c, 'hp', t)) return false;
    if (c.trick != null && int0(r.trickPoints) < limit(c, 'trick', t)) return false;
    if (c.stars != null && int0(r.stars) < limit(c, 'stars', t)) return false;
    return true;
  }
  // a finished ride (its result card): book the progress once
  function commit(r) {
    if (!R || R.committed || !r || r.kind !== 'level' || r.levelId !== R.s.def.id) return;
    R.committed = true;
    R.list.forEach(function (e) {
      var o = qs().on[e.id]; if (!o || o !== e.o || stageOf(e.id) !== e.st) return;
      var st = e.st, ok = false;
      if (e.items) { o.m = e.gone; o.n = Math.min(st.n, bits(o.m)); ok = o.n >= st.n && passes(st.cond, r, o.t); }
      else if (st.type === 'count') { var had = o.n; o.n = Math.min(st.n, o.n + (st.what === 'dodge' ? R.dodge : (st.what === 'flips' ? R.flips : int0(r.kills)))); if (o.n === had && o.t++ >= 2) o.n++; ok = o.n >= st.n; }
      else ok = passes(st.cond, r, o.t);
      if (ok) { advance(e.id); return; }
      if (!st.what) o.t++;
      persist();
      toast(L3('Non ancora! ' + goalText(e.id, st).it, 'Noch nicht! ' + goalText(e.id, st).de, '¡Todavía no! ' + goalText(e.id, st).es), 'info');
    });
    hideTrack(); R = null;
  }
  function wire() {
    if (!RB.bus || !RB.bus.on) return;
    RB.bus.on('land', function (e) { if (R && e && e.hard) R.hard++; });
    RB.bus.on('dodgePerfect', function () { if (R) R.dodge++; });
    RB.bus.on('flip', function () { if (R) R.flips++; });
    RB.bus.on('screen', function (e) {
      if (!e) return;
      if (e.id === 'results') commit(e.params);
      if (e.id !== 'play' && e.id !== 'results') { R = null; hideTrack(); }
      if (e.id !== 'map' && ui.open) close();
    });
  }

  // ================================================================== portraits (all drawn here)
  // numbers per expression: bl/br = brow angle, by = brow height, eo = eye opening, ey = 0 round, 1 happy arc, 2 heart, 3 shut; pu = pupil, px/py = gaze,
  // mc = mouth curve, mo = mouth opening, mw = mouth width, bk = blush, tl = head tilt
  function X(ba, by, eo, ey, pu, px, py, mc, mo, mw, bk, tl, ll) { return { ll: ll || 0, ba: ba, by: by, eo: eo, ey: ey, pu: pu, px: px, py: py, mc: mc, mo: mo, mw: mw, bk: bk, tl: tl }; }
  var EXP = {
    neutral: X(0, 0, 1, 0, 1, 0, 0, 0.15, 0, 0.8, 0.2, 0), happy: X(-0.1, 0.1, 0.95, 0, 1.1, 0, 0, 0.8, 0.15, 1, 0.15, 0.03, 0.4), laugh: X(-0.15, 0.25, 0.5, 0, 1, 0, 0, 1, 0.9, 1.15, 0.2, -0.09, 0.6),
    worried: X(-0.45, 0.2, 1, 0, 0.9, 0, 0.1, -0.45, 0.05, 0.7, 0, 0.05), shocked: X(-0.12, 0.55, 1.45, 0, 0.5, 0, 0, -0.1, 1, 0.55, 0, 0), angry: X(0.55, -0.25, 0.75, 0, 0.85, 0, 0, -0.75, 0.2, 0.95, 0.4, -0.02),
    sad: X(-0.5, 0.05, 0.7, 0, 1.1, 0, 0.35, -0.6, 0, 0.65, 0, 0.09), cry: X(-0.72, 0.16, 0.78, 0, 1.25, 0, -0.05, -0.95, 0.26, 1.05, 0.7, 0.07), sly: X(0.25, 0, 0.6, 0, 1, 0.35, 0, 0.6, 0, 0.9, 0.2, -0.07),
    tired: X(-0.2, -0.1, 0.4, 0, 0.9, 0, 0.3, -0.2, 0, 0.7, 0, 0.12), determined: X(0.35, -0.12, 0.85, 0, 1, 0, 0, 0.2, 0, 0.75, 0.2, 0), love: X(-0.3, 0.12, 0.8, 0, 1.35, 0.1, 0.05, 0.6, 0, 0.8, 0.15, 0.08, 0.5),
    thinking: X(0.1, 0.15, 0.85, 0, 0.9, 0.35, -0.45, -0.1, 0, 0.5, 0.1, 0.08), proud: X(-0.05, 0.25, 0.7, 0, 1, 0, 0.1, 0.6, 0, 0.9, 0.1, -0.1, 0.35), disgust: X(0.3, -0.05, 0.55, 0, 0.8, -0.4, 0.1, -0.7, 0.1, 0.8, 0, -0.1),
    deadpan: X(0, -0.18, 0.55, 0, 0.9, 0, 0, 0, 0, 0.8, 0, 0), confused: X(-0.1, 0.25, 1.05, 0, 0.8, 0.2, -0.1, -0.25, 0.08, 0.55, 0, 0.14), scared: X(-0.55, 0.45, 1.35, 0, 0.45, 0, 0, -0.65, 0.5, 1, 0, 0), wink: X(-0.1, 0.12, 1, 4, 1.1, 0, 0, 0.75, 0, 0.9, 0.5, 0.08)
  };
  // The painted look: every form is a base tone with a ragged shadow plane, a light plane, brush strokes, a thin rim light and a broken
  // coloured contour. Light comes from the upper left of the picture (LX = +1), or from the right in a mirrored figure.
  var INK = '#1a0f08', LX = 1, RIM = '#7fe6e0';
  function rgb(h) { var m = /^rgb\((\d+),(\d+),(\d+)\)/.exec(h); if (m) return [+m[1], +m[2], +m[3]]; h = h.replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  var MIX = {}, nMix = 0;
  function mixC(a, b, k) { var id = a + b + k.toFixed(2), r = MIX[id]; if (r) return r; if (nMix++ > 4000) { MIX = {}; nMix = 0; } var x = rgb(a), y = rgb(b); return (MIX[id] = 'rgb(' + x.map(function (v, i) { return Math.round(v + (y[i] - v) * k); }).join(',') + ')'); }
  function dark(b, k) { return mixC(b, '#2c1636', k); }          // shadows go to plum, never to black
  function lit(b, k) { return mixC(b, '#ffe6b4', k); }
  function rnd(s) { s = Math.abs(Math.floor(s)) % 99991 + 7; return function () { s = (s * 16807) % 2147483647; return (s % 10000) / 10000; }; }
  function stroke2(c, x, y, a, l, w, col) { var dx = Math.cos(a), dy = Math.sin(a); c.fillStyle = col; c.beginPath(); c.moveTo(x - dx * l, y - dy * l); c.quadraticCurveTo(x - dy * w, y + dx * w, x + dx * l, y + dy * l); c.quadraticCurveTo(x + dy * w * 0.35, y - dx * w * 0.35, x - dx * l, y - dy * l); c.fill(); }
  function paintPath(c, P, base, x0, y0, x1, y1, o) {
    o = o || {}; var w = x1 - x0, h = y1 - y0, big = Math.min(w, h), r = rnd(x0 * 913 + y0 * 377 + w * 531 + h * 71 + 50), i, n = big > 0.5 ? 6 : 4, R = LX > 0, sx, y;
    function X(k) { return R ? x0 + w * k : x1 - w * k; }
    c.save(); c.fillStyle = base; c.fill(P); c.clip(P);
    if (big > 0.12) {
      if (big > 0.3) { c.fillStyle = lit(base, 0.24); c.beginPath(); c.moveTo(X(-0.1), y0 - 0.1); c.lineTo(X(0.5), y0 - 0.1); for (i = 0; i <= n; i++) c.lineTo(X(0.4 - i * 0.055 + (r() - 0.5) * 0.12), y0 + h * (i / n) * 0.72); c.lineTo(X(-0.1), y0 + h * 0.8); c.fill(); }
      [[o.sh || 0.62, 0.34], [(o.sh || 0.62) + 0.2, 0.58]].forEach(function (p, q) { if (q && big < 0.25) return; c.fillStyle = dark(base, p[1]); c.beginPath(); c.moveTo(X(1.1), y0 - 0.1); c.lineTo(X(p[0] + 0.1), y0 - 0.1); for (i = 0; i <= n; i++) { sx = p[0] + 0.08 - i / n * 0.16 + (r() - 0.5) * 0.11; y = y0 + h * i / n; c.lineTo(X(sx), y); if (i < n) c.lineTo(X(sx + (r() - 0.5) * 0.08), y + h / n * 0.4); } c.lineTo(X(1.1), y1 + 0.1); c.fill(); });
      if (big > 0.3) { var a = o.dir == null ? 1.35 : o.dir, m = o.n || Math.min(26, 5 + w * h * 7 | 0); c.globalAlpha = 0.5; for (i = 0; i < m; i++) { var k = r(), yy = y0 + h * r(), bx = X(k), t = k > 0.66 ? dark(base, 0.2 + r() * 0.5) : (k < 0.42 ? lit(base, 0.1 + r() * 0.36) : (r() < 0.5 ? dark(base, 0.16) : lit(base, 0.12))); stroke2(c, bx, yy, a + (r() - 0.5) * 0.7, big * (0.1 + r() * 0.2), big * (0.02 + r() * 0.045), t); } c.globalAlpha = 1; }
      if (big > 0.2 && o.rim !== false) { c.save(); var Q = new Path2D(); Q.rect(x0 - 3, y0 - 3, w + 6, h + 6); var mt = new DOMMatrix(); mt.translateSelf(-0.045 * LX, 0.012); Q.addPath(P, mt); c.clip(Q, 'evenodd'); c.globalAlpha = 0.85; c.fillStyle = mixC(RIM, base, 0.25); c.fillRect(R ? x0 + w * 0.5 : x0 - 1, y0 - 1, w * 0.5 + 1, h + 2); c.restore(); }
    }
    c.restore();
    c.save(); c.strokeStyle = dark(mixC(base, '#1a0a10', 0.62), 0.3); c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = Math.min(0.026, 0.012 + big * 0.03); c.stroke(P); if (big > 0.3) { c.setLineDash([0.32, 0.2, 0.12, 0.34, 0.5, 0.27]); c.lineDashOffset = r() * 2; c.lineWidth = 0.05; c.stroke(P); } c.restore();
  }
  function solid(st) { return st === INK; }
  function el(c, x, y, a, b, f, rot, st) { a = Math.max(0.001, a); b = Math.max(0.001, b); if (solid(st) && f && f.charAt) { var P = new Path2D(); P.ellipse(x, y, a, b, rot || 0, 0, TAU); paintPath(c, P, f, x - a, y - b, x + a, y + b); return; } c.beginPath(); c.ellipse(x, y, a, b, rot || 0, 0, TAU); if (f) { c.fillStyle = f; c.fill(); } if (st) { c.strokeStyle = st; c.stroke(); } }
  function trace(p, pts) { for (var i = 0; i < pts.length; i++) { var q = pts[i]; if (!i) p.moveTo(q[0], q[1]); else if (q.length === 4) p.quadraticCurveTo(q[0], q[1], q[2], q[3]); else p.lineTo(q[0], q[1]); } p.closePath(); }
  function poly(c, pts, f, st, o) {
    if (solid(st) && f && f.charAt) { var P = new Path2D(), x0 = 99, y0 = 99, x1 = -99, y1 = -99; trace(P, pts); pts.forEach(function (q) { var x = q[q.length - 2], y = q[q.length - 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (q.length === 4) { y0 = Math.min(y0, (q[1] + y) / 2); y1 = Math.max(y1, (q[1] + y) / 2); } }); paintPath(c, P, f, x0, y0, x1, y1, o); return; }
    c.beginPath(); trace(c, pts); if (f) { c.fillStyle = f; c.fill(); } if (st) { c.strokeStyle = st; c.stroke(); }
  }
  function box(c, x, y, w, h, r, f, st) { var p = [[x + r, y], [x + w - r, y], [x + w, y, x + w, y + r], [x + w, y + h - r], [x + w, y + h, x + w - r, y + h], [x + r, y + h], [x, y + h, x, y + h - r], [x, y + r], [x, y, x + r, y]]; poly(c, p, f, st); }
  function lin(c, y0, y1, a, b) { var g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  function mid(c, y0, y1, a, b) { return mixC(a, b, 0.45); }

  function eyes(c, e, o) {
    var gap = o.gap || 0.36, y = o.y || 0, r = o.r || 0.14, iris = o.iris || '#7a4a22', s, blink = o.blink, sk = o.skin;
    for (s = -1; s <= 1; s += 2) {
      c.save(); c.translate(s * gap, y);
      if (sk) { poly(c, [[-r * 1.55 * s * -1, -r * 1.25], [s * r * 1.5, -r * 1.5], [s * r * 1.75, r * 0.2], [s * r * 0.9, r * 1.35], [-s * r * 1.2, r * 1.1]], dark(sk, s === LX ? 0.36 : 0.2)); c.globalAlpha = 0.5; poly(c, [[-s * r * 1.05, r * 0.95], [0, r * 1.55, s * r * 1.35, r * 0.75], [s * r * 0.4, r * 2, -s * r * 1.05, r * 0.95]], '#5b6a86'); c.globalAlpha = 1; }
      var shape = 0, wink = e.ey === 4 && s > 0 ? 0.06 : 1, ink = '#25101c';
      if (shape === 1) { c.fillStyle = ink; c.beginPath(); c.moveTo(-r * 1.2, r * 0.35); c.quadraticCurveTo(0, -r * 1.35, r * 1.2, r * 0.35); c.quadraticCurveTo(0, -r * 0.55, -r * 1.2, r * 0.35); c.fill(); }
      else {
        var h = r * 1.02 * clamp(e.eo * (1 - blink) * wink, 0.03, 1.5), a = r * 1.22, P = new Path2D();
        P.moveTo(-s * a, h * 0.25); P.quadraticCurveTo(-s * a * 0.5, -h * 1.15, s * a * 0.25, -h * 0.98); P.quadraticCurveTo(s * a * 0.85, -h * 0.75, s * a * 1.02, -h * 0.05); P.quadraticCurveTo(s * a * 0.45, h * 1.05, -s * a * 0.25, h * 0.85); P.closePath();
        c.save(); c.fillStyle = '#f2e6d6'; c.fill(P); c.clip(P);
        var ir = r * 0.7 * Math.sqrt(e.pu), ix = e.px * r * 0.7, iy = e.py * r * 0.5; el(c, ix, iy, ir, ir, mixC(iris, '#160812', 0.62)); el(c, ix, iy + ir * 0.08, ir * 0.82, ir * 0.82, iris); poly(c, [[ix - ir * 0.7, iy + ir * 0.2], [ix, iy + ir * 1.05, ix + ir * 0.7, iy + ir * 0.2], [ix, iy + ir * 0.5, ix - ir * 0.7, iy + ir * 0.2]], lit(iris, 0.55)); el(c, ix, iy, ir * 0.45, ir * 0.45, '#12060e');
        if (sk && e.ll > 0.02) poly(c, [[-r * 1.5, h * 1.3], [-r * 1.5, h * (0.95 - e.ll * 0.8)], [0, h * (0.75 - e.ll * 1.2), r * 1.5, h * (0.95 - e.ll * 0.8)], [r * 1.5, h * 1.3]], dark(sk, 0.1));
        c.fillStyle = 'rgba(66,34,72,.42)'; c.fillRect(-r * 1.4, -h * 1.2, r * 2.8, h * 0.75); poly(c, [[ix - LX * ir * 0.62, iy - ir * 0.62], [ix - LX * ir * 0.12, iy - ir * 0.6], [ix - LX * ir * 0.18, iy - ir * 0.18], [ix - LX * ir * 0.6, iy - ir * 0.24]], '#fffdf4'); c.restore();
        c.fillStyle = ink; c.beginPath(); c.moveTo(-s * a * 1.02, h * 0.3); c.quadraticCurveTo(-s * a * 0.5, -h * 1.3 - r * 0.16, s * a * 0.25, -h * 1.05 - r * 0.2); c.quadraticCurveTo(s * a * 0.95, -h * 0.85 - r * 0.14, s * a * (o.lash ? 1.45 : 1.14), -h * (o.lash ? 0.6 : 0.05)); c.quadraticCurveTo(s * a * 0.8, -h * 0.62, s * a * 0.25, -h * 0.92); c.quadraticCurveTo(-s * a * 0.45, -h * 1.0, -s * a * 1.02, h * 0.3); c.fill();
        c.strokeStyle = 'rgba(90,30,34,.7)'; c.lineWidth = 0.016; c.beginPath(); c.moveTo(-s * a * 0.4, h * 0.95); c.quadraticCurveTo(s * a * 0.45, h * 1.1, s * a, h * 0.02); c.stroke();
        if (e.eo < 1.2 && sk) { c.strokeStyle = dark(sk, 0.6); c.lineWidth = 0.02; c.beginPath(); c.moveTo(-s * a * 0.8, -h * 0.85 - r * 0.3); c.quadraticCurveTo(0, -h * 1.35 - r * 0.35, s * a, -h * 0.8 - r * 0.2); c.stroke(); }
      }
      if (o.brow !== false) {
        var bw = (o.browW || 0.07) * 0.9, bc = o.browC || INK; c.translate(0, -r * 1.75 - e.by * 0.17); c.rotate(-s * e.ba * 0.75); c.fillStyle = bc; c.beginPath(); c.moveTo(-s * r * 1.15, bw * 0.75); c.lineTo(-s * r * 1.05, -bw * 0.5); c.lineTo(s * r * 0.35, -bw * 1.35); c.lineTo(s * r * 1.5, bw * 0.3); c.lineTo(s * r * 0.4, -bw * 0.1); c.closePath(); c.fill();
        for (var i = 0; i < 4; i++) stroke2(c, s * r * (-0.8 + i * 0.5), -bw * 0.55, s > 0 ? -0.5 : PI + 0.5, r * 0.34, bw * 0.35, i % 2 ? lit(bc, 0.2) : bc);
      }
      c.restore();
    }
  }
  function mouth(c, e, y, w, talk, sk) {
    var W = 0.25 * e.mw * (w || 1), k = e.mc * 0.13, op = clamp(e.mo * 0.25 + talk * 0.11, 0, 0.32), lip = sk ? mixC(sk, '#8e2f3a', 0.5) : '#9a4a3c', L = '#3a1020';
    if (op < 0.03) {
      if (sk) { poly(c, [[-W * 0.62, y + 0.02 + k * 0.4], [0, y + 0.1 + k * 1.9, W * 0.62, y + 0.02 + k * 0.4], [0, y + 0.03 + k * 1.1, -W * 0.62, y + 0.02 + k * 0.4]], lip); c.globalAlpha = 0.55; poly(c, [[-W * 0.45, y + 0.15 + k], [0, y + 0.2 + k * 1.2, W * 0.5, y + 0.14 + k], [0, y + 0.27 + k, -W * 0.45, y + 0.15 + k]], dark(sk, 0.4)); c.globalAlpha = 1; }
      poly(c, [[-W, y - k * 0.6], [0, y + k * 1.15 - 0.02, W, y - k * 0.6 - 0.012], [0, y + k * 1.4 + 0.035, -W, y - k * 0.6]], L); stroke2(c, W * 0.98, y - k * 0.6, -0.9 - e.mc, 0.035, 0.012, L); stroke2(c, -W * 0.98, y - k * 0.6, 0.9 + e.mc + PI, 0.035, 0.012, L); return;
    }
    if (sk) poly(c, [[-W * 1.05, y - k * 0.7], [0, y - op * 0.5 + k * 0.4 - 0.05, W * 1.05, y - k * 0.7], [W * 0.8, y + op + k * 0.9 + 0.05, 0, y + op + k + 0.06], [-W * 0.8, y + op + k * 0.9 + 0.05, -W * 1.05, y - k * 0.7]], lip);
    var P = new Path2D(); trace(P, [[-W, y - k * 0.7], [0, y - op * 0.35 + k * 0.4, W, y - k * 0.7], [W * 0.75, y + op + k * 0.9, 0, y + op + k], [-W * 0.75, y + op + k * 0.9, -W, y - k * 0.7]]);
    c.save(); c.fillStyle = '#3d0f1c'; c.fill(P); c.clip(P); el(c, 0, y + op + k + 0.03, W * 0.6, op * 0.55, '#b8505a'); c.fillStyle = '#f4e8d4'; c.fillRect(-W, y - 0.4, W * 2, 0.4 + op * 0.1 + (k > 0 ? k * 0.1 : -0.02)); c.fillStyle = 'rgba(66,34,72,.35)'; c.fillRect(LX > 0 ? W * 0.25 : -W, y - 0.4, W * 0.75, 1); c.restore();
  }
  function outfit(c, p, sk) {
    var w = 1.28 * (p.build || 1) * (p.child ? 0.8 : 1), top = mixC(p.top || '#7a5a3a', '#6a4a3a', 0.22), ac = mixC(p.accent || '#fff', '#c99a62', 0.28), i;
    c.lineWidth = 0.05; c.lineJoin = 'round';
    poly(c, [[-0.34, 0.7], [0.34, 0.7], [0.4, 1.35], [-0.4, 1.35]], mixC(sk, '#5a2410', 0.28), INK);
    var body = [[-0.36, 1.05], [-w * 0.72, 1.14], [-w, 1.5], [-w * 1.12, 3], [w * 1.12, 3], [w, 1.5], [w * 0.72, 1.14], [0.36, 1.05], [0, 1.42, -0.36, 1.05]], o = p.outfit; poly(c, body, top, INK, { n: 30 }); c.beginPath(); trace(c, body); c.save(); c.clip();
    if (o === 'stripes') { c.fillStyle = ac; for (i = 0; i < 7; i++) { c.beginPath(); c.ellipse(0, 1.2 + i * 0.32, w * 1.3, 0.24, 0, 0, PI); c.ellipse(0, 1.05 + i * 0.32, w * 1.3, 0.24, 0, PI, 0, true); c.fill('evenodd'); } c.fillStyle = 'rgba(44,22,54,.4)'; c.fillRect(LX > 0 ? w * 0.3 : -w * 1.3, 1, w, 2); }
    if (o === 'apron') { c.fillStyle = ac; c.strokeStyle = INK; poly(c, [[-0.55, 1.75], [0.55, 1.75], [0.8, 3], [-0.8, 3]], mid(c, 1.7, 2.8, ac, mixC(ac, '#5a3010', 0.35)), INK); c.lineWidth = 0.11; c.strokeStyle = mixC(ac, '#5a3010', 0.25); c.beginPath(); c.moveTo(-0.5, 1.78); c.lineTo(-0.32, 1.1); c.moveTo(0.5, 1.78); c.lineTo(0.32, 1.1); c.stroke(); }
    if (o === 'overalls') { poly(c, [[-0.6, 1.8], [0.6, 1.8], [0.85, 3], [-0.85, 3]], mixC(top, '#0a1420', 0.45), INK); c.lineWidth = 0.17; c.strokeStyle = mixC(top, '#0a1420', 0.45); c.beginPath(); c.moveTo(-0.52, 1.85); c.lineTo(-0.62, 1.1); c.moveTo(0.52, 1.85); c.lineTo(0.62, 1.1); c.stroke(); el(c, -0.52, 1.86, 0.08, 0.08, ac, 0, INK); el(c, 0.52, 1.86, 0.08, 0.08, ac, 0, INK); }
    if (o === 'uniform') { c.lineWidth = 0.05; c.strokeStyle = INK; c.beginPath(); c.moveTo(0, 1.35); c.lineTo(0, 3); c.stroke(); for (i = 0; i < 4; i++) el(c, 0.14, 1.65 + i * 0.35, 0.065, 0.065, ac, 0, INK); poly(c, [[-0.4, 1.02], [0, 1.45], [-0.32, 1.72], [-0.66, 1.15]], mixC(top, '#000000', 0.2), INK); poly(c, [[0.4, 1.02], [0, 1.45], [0.32, 1.72], [0.66, 1.15]], mixC(top, '#000000', 0.2), INK); box(c, -0.86, 1.72, 0.36, 0.2, 0.04, ac, INK); }
    if (o === 'coat') { poly(c, [[-0.36, 1.05], [0, 1.95], [0.36, 1.05], [0.16, 1.3], [0, 1.36], [-0.16, 1.3]], ac, INK); poly(c, [[-0.42, 0.98], [-0.02, 2], [-0.4, 2.1], [-0.82, 1.2]], mixC(top, '#ffffff', 0.1), INK); poly(c, [[0.42, 0.98], [0.02, 2], [0.4, 2.1], [0.82, 1.2]], mixC(top, '#000000', 0.12), INK); c.strokeStyle = INK; c.beginPath(); c.moveTo(0, 2); c.lineTo(0, 3); c.stroke(); }
    if (o === 'dress') { poly(c, [[-0.5, 1], [0, 1.7], [0.5, 1], [0.32, 1.1], [0, 1.36], [-0.32, 1.1]], ac, INK); for (i = 0; i < 9; i++) el(c, -0.28 + (i % 5) * 0.14, 1.32 + Math.abs(i % 5 - 2) * -0.06 + 0.04, 0.05, 0.05, '#fff6e0', 0, INK); }
    if (o === 'shirt') { poly(c, [[-0.38, 1.02], [0, 1.4], [-0.24, 1.66], [-0.52, 1.12]], ac, INK); poly(c, [[0.38, 1.02], [0, 1.4], [0.24, 1.66], [0.52, 1.12]], ac, INK); }
    poly(c, [[-0.7 * LX, 1.0], [0.1 * LX, 1.62], [0.9 * LX, 1.32], [0.75 * LX, 0.9]], 'rgba(44,22,54,.42)'); for (i = 0; i < 9; i++) stroke2(c, -w + i * w * 0.27, 1.7 + (i * 7 % 5) * 0.16, 0.4 + i, 0.05, 0.02, 'rgba(226,186,128,.5)'); c.restore();
  }
  function hairBack(c, p) {
    var h = p.hair, s = p.hairStyle, d = mixC(h, '#000000', 0.25); c.lineWidth = 0.05;
    if (s === 'long') poly(c, [[-0.92, -0.3], [-1.1, 0.7, -0.9, 1.45], [0.9, 1.45], [1.1, 0.7, 0.92, -0.3], [0, -1.3, -0.92, -0.3]], d, INK);
    if (s === 'bob') poly(c, [[-0.95, -0.3], [-1.12, 0.4, -0.92, 0.82], [0.92, 0.82], [1.12, 0.4, 0.95, -0.3], [0, -1.3, -0.95, -0.3]], d, INK);
    if (s === 'bun') { el(c, 0.1, -1.18, 0.4, 0.34, d, 0, INK); }
    if (s === 'ponytail') poly(c, [[0.55, -0.7], [1.5, -0.7, 1.32, 0.55], [1.05, 0.1, 0.7, -0.1]], d, INK);
    if (s === 'braid') for (var i = 0; i < 5; i++) el(c, 0.86 + i * 0.03, 0.25 + i * 0.25, 0.19 - i * 0.015, 0.17, i % 2 ? d : h, 0.4, INK);
    if (s === 'curly') for (var j = 0; j < 9; j++) { var a = PI * (0.92 + j * 0.145); el(c, Math.cos(a) * 0.92, Math.sin(a) * 0.95 + (j === 0 || j === 8 ? 0.25 : 0), 0.3, 0.3, d, 0, INK); }
  }
  function strands(c, h, pts) { pts.forEach(function (q, i) { stroke2(c, q[0], q[1], q[2], q[3], q[4] || 0.03, i % 3 === 0 ? lit(h, 0.4) : (i % 3 === 1 ? dark(h, 0.5) : h)); }); }
  function hairFront(c, p) {
    var h = p.hair, s = p.hairStyle, i; c.lineWidth = 0.045; var g = h;
    if (s === 'bald') { el(c, -0.86, -0.02, 0.13, 0.26, h, 0.1, INK); el(c, 0.86, -0.02, 0.13, 0.26, h, -0.1, INK); return; }
    if (s !== 'spiky') poly(c, [[-0.88, -0.36], [-1.0, -1.26, 0, -1.27], [1.0, -1.26, 0.88, -0.36], [0, -0.8, -0.88, -0.36]], mixC(h, '#000000', 0.12), INK);
    if (s === 'spiky') { poly(c, [[-0.9, -0.15], [-1.12, -0.62], [-0.78, -0.62], [-0.82, -1.12], [-0.42, -0.88], [-0.22, -1.36], [0.05, -0.96], [0.42, -1.3], [0.45, -0.86], [0.92, -1], [0.8, -0.58], [1.1, -0.45], [0.9, -0.15], [0.6, -0.55], [0.1, -0.5], [-0.5, -0.58]], g, INK); strands(c, h, [[-0.6, -0.8, -1.9, 0.22], [-0.3, -0.95, -1.7, 0.25], [0.05, -0.8, -1.5, 0.2], [0.35, -0.95, -1.3, 0.25], [0.65, -0.75, -1, 0.2], [0.98, -0.95, -0.9, 0.16]]); return; }
    if (s === 'curly') { for (i = 0; i < 6; i++) el(c, -0.68 + i * 0.27, -0.78 + Math.abs(i - 2.5) * 0.09, 0.23, 0.21, i % 2 ? g : mixC(h, '#ffffff', 0.1), 0, INK); return; }
    if (s === 'short') { poly(c, [[-0.9, 0.02], [-0.98, -0.75, -0.35, -1.04], [0.6, -1.1, 0.9, 0.02], [0.78, -0.4, 0.45, -0.55], [-0.1, -0.42, -0.6, -0.55], [-0.8, -0.35, -0.9, 0.02]], g, INK); strands(c, h, [[-0.6, -0.75, -0.7, 0.25], [-0.3, -0.85, -0.4, 0.28], [0.1, -0.8, 0.1, 0.28], [0.45, -0.75, 0.5, 0.24], [0.72, -0.5, 1, 0.2], [0.1, -1.06, -0.5, 0.16], [-0.2, -0.62, 0.5, 0.14]]); return; }
    poly(c, [[-0.92, 0.18], [-1.02, -0.85, -0.1, -1.08], [0.95, -1.05, 0.92, 0.18], [0.8, -0.42, 0.25, -0.62], [-0.2, -0.35, -0.62, -0.42], [-0.86, -0.25, -0.92, 0.18]], g, INK);
    strands(c, h, [[-0.6, -0.6, -1.1, 0.3], [-0.42, -0.75, -0.8, 0.28], [-0.1, -0.82, -0.2, 0.3], [0.25, -0.8, 0.3, 0.3], [0.55, -0.68, 0.7, 0.28], [0.8, -0.3, 1.3, 0.3, 0.025], [-0.86, -0.1, 1.7, 0.26, 0.025], [0.98, -0.5, 0.9, 0.2, 0.012]]);
  }
  function halo(c, x, y, r, col, a) { var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  function hat(c, p) {
    var h = p.hat, a = p.accent || '#e8c45a', t = p.top || '#555', i; if (!h) return; c.lineWidth = 0.055; c.lineJoin = 'round';
    if (h === 'cap' || h === 'captain') {
      var cc = h === 'captain' ? '#2b3350' : t; poly(c, [[-0.98, -0.42], [-1.12, -1.2, 0, -1.28], [1.12, -1.2, 0.98, -0.42], [0, -0.68, -0.98, -0.42]], mid(c, -1.3, -0.4, mixC(cc === t && t[0] !== '#' ? '#555555' : cc, '#ffffff', 0.2), cc), INK);
      if (h === 'captain') { poly(c, [[-0.99, -0.4], [0, -0.7, 0.99, -0.4], [0.96, -0.6], [0, -0.9, -0.96, -0.6]], a, INK); el(c, 0, -0.98, 0.15, 0.15, a, 0, INK); }
      else el(c, 0, -1.26, 0.08, 0.05, a, 0, INK);
      poly(c, [[-0.8, -0.46], [0, -0.68, 0.8, -0.46], [0.7, -0.2, 0, -0.26], [-0.7, -0.2, -0.8, -0.46]], h === 'captain' ? '#14182a' : mixC(cc, '#000000', 0.35), INK);
    }
    if (h === 'beanie') { poly(c, [[-0.95, -0.35], [-1.02, -1.3, 0, -1.34], [1.02, -1.3, 0.95, -0.35], [0, -0.6, -0.95, -0.35]], '#b3392c', INK); poly(c, [[-0.98, -0.28], [0, -0.55, 0.98, -0.28], [0.98, -0.56], [0, -0.82, -0.98, -0.56]], '#d85a45', INK); el(c, 0, -1.36, 0.17, 0.15, '#fff3dc', 0, INK); }
    if (h === 'headscarf') { poly(c, [[-0.97, 0.02], [-1.08, -1.2, 0, -1.2], [1.08, -1.2, 0.97, 0.02], [0.8, -0.5, 0, -0.6], [-0.8, -0.5, -0.97, 0.02]], '#e2504a', INK); for (i = 0; i < 6; i++) el(c, -0.6 + i * 0.24, -0.86 - (i % 2) * 0.14, 0.06, 0.06, '#fff3dc'); }
    if (h === 'bandana') { poly(c, [[-0.95, -0.3], [-0.9, -1, 0, -1.05], [0.9, -1, 0.95, -0.3], [0, -0.68, -0.95, -0.3]], '#c23a2a', INK); poly(c, [[0.88, -0.5], [1.3, -0.72], [1.22, -0.4], [1.35, -0.18], [0.92, -0.32]], '#c23a2a', INK); for (i = 0; i < 5; i++) el(c, -0.55 + i * 0.27, -0.78, 0.045, 0.045, '#fff'); }
    if (h === 'miner') { poly(c, [[-0.95, -0.42], [-0.98, -1.26, 0, -1.28], [0.98, -1.26, 0.95, -0.42]], mid(c, -1.3, -0.4, '#ffe07a', '#c98a1c'), INK); poly(c, [[-1.1, -0.36], [0, -0.62, 1.1, -0.36], [1.02, -0.5], [0, -0.76, -1.02, -0.5]], '#c98a1c', INK); el(c, 0, -0.95, 0.21, 0.21, '#4a4a4a', 0, INK); el(c, 0, -0.95, 0.14, 0.14, '#fff7c2'); halo(c, 0, -0.95, 0.7, '255,236,150', 0.6); }
    if (h === 'tophat') { poly(c, [[-0.92, -0.45], [-0.9, -1.12, -0.3, -1.12], [0, -1, 0.3, -1.12], [0.9, -1.12, 0.92, -0.45]], mid(c, -1.2, -0.4, '#a5814c', '#7a5a2c'), INK); poly(c, [[-0.93, -0.45], [0.93, -0.45], [0.92, -0.62], [-0.92, -0.62]], a, INK); el(c, 0, -0.42, 1.2, 0.13, '#8a6a3c', 0, INK); }
    if (h === 'helmet') { poly(c, [[-0.98, 0.1], [-1.12, -1.28, 0, -1.28], [1.12, -1.28, 0.98, 0.1], [0.8, -0.5, 0, -0.56], [-0.8, -0.5, -0.98, 0.1]], mid(c, -1.3, 0, '#7a4a2c', '#3a1e10'), INK); el(c, -0.36, -0.76, 0.3, 0.2, '#9fd8e4', 0, INK); el(c, 0.36, -0.76, 0.3, 0.2, '#9fd8e4', 0, INK); }
  }
  function beard(c, p) {
    var b = p.beard, h = p.hair; if (!b) return; c.lineWidth = 0.04;
    if (b === 'full') poly(c, [[-0.86, 0.1], [-0.92, 0.95, -0.3, 1.12], [0, 1.3, 0.3, 1.12], [0.92, 0.95, 0.86, 0.1], [0.62, 0.36, 0.42, 0.3], [0, 0.2, -0.42, 0.3], [-0.62, 0.36, -0.86, 0.1]], mid(c, 0.1, 1.2, h, mixC(h, '#3a2010', 0.25)), INK);
    if (b === 'goatee') poly(c, [[-0.26, 0.72], [0, 0.66, 0.26, 0.72], [0.22, 1.16, 0, 1.22], [-0.22, 1.16, -0.26, 0.72]], h, INK);
    if (b === 'stubble') { c.fillStyle = mixC(h, '#5a4030', 0.4); c.globalAlpha = 0.28; c.beginPath(); c.ellipse(0, 0.58, 0.68, 0.42, 0, 0, TAU); c.fill(); c.globalAlpha = 1; }
  }
  function moustache(c, p) { if (p.beard !== 'moustache' && p.beard !== 'full') return; c.lineWidth = 0.035; var h = mixC(p.hair, '#ffffff', 0.08); poly(c, [[0, 0.32], [-0.2, 0.26, -0.5, 0.42], [-0.6, 0.36, -0.62, 0.28], [-0.62, 0.58, -0.3, 0.52], [-0.1, 0.5, 0, 0.4], [0.1, 0.5, 0.3, 0.52], [0.62, 0.58, 0.62, 0.28], [0.6, 0.36, 0.5, 0.42], [0.2, 0.26, 0, 0.32]], h, INK); }
  function glasses(c, p) {
    var g = p.glasses; if (!g) return; c.strokeStyle = '#2a1a10'; c.lineWidth = 0.05;
    if (g === 'monocle') { el(c, 0.36, 0, 0.25, 0.25, 'rgba(200,240,255,.22)', 0, '#c99a3c'); c.lineWidth = 0.02; c.strokeStyle = '#c99a3c'; c.beginPath(); c.moveTo(0.58, 0.1); c.quadraticCurveTo(0.85, 0.7, 0.6, 1.3); c.stroke(); return; }
    var f = g === 'dark' ? '#20242c' : 'rgba(205,240,255,.2)'; el(c, -0.36, 0.01, 0.27, 0.25, f, 0, '#2a1a10'); el(c, 0.36, 0.01, 0.27, 0.25, f, 0, '#2a1a10');
    c.beginPath(); c.moveTo(-0.1, 0); c.quadraticCurveTo(0, -0.07, 0.1, 0); c.moveTo(-0.62, -0.02); c.lineTo(-0.85, -0.06); c.moveTo(0.62, -0.02); c.lineTo(0.85, -0.06); c.stroke();
    if (g === 'dark') { c.strokeStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(-0.5, -0.06); c.lineTo(-0.36, -0.14); c.moveTo(0.22, -0.06); c.lineTo(0.36, -0.14); c.stroke(); }
  }
  // face planes: brow, cheekbone and jaw as painted shapes on the light and on the shadow side
  function planes(c, sk, e, child, age) {
    var s = -LX, hi = lit(sk, 0.42), k = child ? 0.6 : 1;
    c.globalAlpha = 0.75; poly(c, [[s * 0.58, -0.52], [s * 0.1, -0.66], [-s * 0.12, -0.46], [s * 0.2, -0.36], [s * 0.62, -0.34]], hi);
    poly(c, [[s * 0.72, 0.16], [s * 0.36, 0.3], [s * 0.3, 0.44], [s * 0.62, 0.42]], hi); poly(c, [[s * 0.18, 0.86], [0, 0.98, -s * 0.12, 0.84], [0, 0.78]], hi);
    c.globalAlpha = 0.7 * k; poly(c, [[s * 0.8, 0.34], [s * 0.42, 0.52], [s * 0.36, 0.78], [s * 0.62, 0.74]], dark(sk, 0.26)); poly(c, [[-s * 0.84, 0.2], [-s * 0.34, 0.42], [-s * 0.3, 0.88], [-s * 0.72, 0.66]], dark(sk, 0.5)); poly(c, [[-s * 0.72, 0.1], [-s * 0.4, 0.24], [-s * 0.34, 0.36], [-s * 0.66, 0.24]], mixC(sk, '#c77a6a', 0.35));
    c.globalAlpha = 0.55; stroke2(c, s * 0.5, 0.62, 0.5, 0.09, 0.03, '#8a6a4a'); stroke2(c, s * 0.42, 0.68, 0.7, 0.05, 0.02, '#6a4a3a'); stroke2(c, -s * 0.2, -0.6, 0.2, 0.08, 0.02, '#e8c896'); c.globalAlpha = 1;
  }
  function nose(c, sk, child) {
    var s = -LX, k = child ? 0.72 : 1; c.save(); c.translate(0, child ? 0.06 : 0); c.scale(k, k);
    poly(c, [[-s * 0.05, -0.2], [-s * 0.1, 0.1], [-s * 0.2, 0.34], [-s * 0.02, 0.38], [s * 0.02, 0.1]], dark(sk, 0.36)); poly(c, [[s * 0.05, -0.14], [-s * 0.02, -0.14], [-s * 0.03, 0.26], [s * 0.08, 0.3], [s * 0.09, 0.1]], lit(sk, 0.5)); poly(c, [[-s * 0.2, 0.33], [0, 0.45, s * 0.16, 0.34], [0, 0.39, -s * 0.2, 0.33]], dark(sk, 0.68)); c.restore();
  }
  // crying: RB.tears draws water on the skin (see tears.js); o.cry = {t, k} comes from the actor
  function cryOf(_, p, e, o, gap, r, sk, jaw) {
    if (!o.cry || !RB.tears || o.cry.k < 0.02) return null;
    var h = r * 1.02 * clamp(e.eo * (1 - o.blink), 0.03, 1.5);
    return { t: o.cry.t, k: o.cry.k, skin: sk, lx: -LX, seed: o.cry.seed, hw: 0.84, cx: 0, jaw: jaw, beard: p.beard === 'full' ? 0.3 : null, still: o.still,
      eyes: [-1, 1].map(function (s) { return { x: s * gap, y: 0, w: r * 1.22, h: h * 0.9, s: s }; }) };
  }
  function human(c, p, e, o) {
    var sk = p.skin, child = p.child, i;
    outfit(c, p, sk);
    c.save(); c.translate(0, 0.9); c.rotate(e.tl); c.translate(0, -0.9 + o.nod); c.scale(1 + o.sq, 1 - o.sq);
    if (!p.hat || p.hat !== 'headscarf') hairBack(c, p);
    c.lineWidth = 0.05; el(c, -0.88, 0.1, 0.16, 0.21, mixC(sk, '#8a3a1c', 0.12), 0, INK); el(c, 0.88, 0.1, 0.16, 0.21, mixC(sk, '#8a3a1c', 0.2), 0, INK);
    var H = child ? [[-0.86, -0.25], [-0.88, -1.12, 0, -1.14], [0.88, -1.12, 0.86, -0.25], [0.93, 0.42, 0.5, 0.82], [0.2, 1, 0, 1], [-0.2, 1, -0.5, 0.82], [-0.93, 0.42, -0.86, -0.25]] : [[-0.84, -0.3], [-0.88, -1.12, 0, -1.14], [0.88, -1.12, 0.84, -0.3], [0.85, 0.18], [0.74, 0.62], [0.42, 0.95], [0.2, 1.05, 0, 1.05], [-0.2, 1.05, -0.42, 0.95], [-0.74, 0.62], [-0.85, 0.18]];
    poly(c, H, sk, INK, { sh: 0.6, n: 20 }); planes(c, sk, e, child, p.age);
    if (p.metal) { poly(c, [[0.14, -1.09], [0.72, -0.98], [0.86, -0.3], [0.85, 0.18], [0.74, 0.62], [0.42, 0.95], [0.1, 1.04], [0.18, 0.4], [0.1, 0.1], [0.12, -0.4]], '#7c6a5c'); for (i = 0; i < 5; i++) el(c, 0.62 + (i % 2) * 0.12, -0.62 + i * 0.3, 0.035, 0.035, '#c9a98a', 0, INK); }   // the welded half
    if (p.age > 0.45) { c.strokeStyle = dark(sk, 0.55); c.globalAlpha = Math.min(1, p.age) * 0.7; c.lineWidth = 0.024; for (i = -1; i <= 1; i += 2) { c.beginPath(); c.moveTo(i * 0.3, 0.3); c.quadraticCurveTo(i * 0.45, 0.42, i * 0.4, 0.6); c.moveTo(i * 0.6, 0.06); c.lineTo(i * 0.72, 0.01); c.moveTo(i * 0.6, 0.12); c.lineTo(i * 0.73, 0.13); c.moveTo(i * 0.24, 0.2); c.quadraticCurveTo(i * 0.38, 0.26, i * 0.52, 0.18); c.stroke(); } if (p.hairStyle === 'bald') { c.beginPath(); c.moveTo(-0.3, -0.52); c.quadraticCurveTo(0, -0.58, 0.3, -0.52); c.moveTo(-0.24, -0.64); c.quadraticCurveTo(0, -0.7, 0.24, -0.64); c.stroke(); } c.globalAlpha = 1; }
    if (child) for (i = 0; i < 6; i++) el(c, (i < 3 ? -0.5 : 0.36) + (i % 3) * 0.08, 0.24 + (i % 2) * 0.06, 0.018, 0.018, mixC(sk, '#7a2c10', 0.6));
    beard(c, p);
    mouth(c, e, p.beard === 'full' ? 0.64 : 0.6, child ? 0.85 : 1, o.talk, sk);
    var TR = cryOf(this, p, e, o, 0.36, child ? 0.175 : 0.142, sk, 0.98); if (TR) { RB.tears.under(c, TR); }
    eyes(c, e, { gap: 0.36, r: child ? 0.175 : 0.142, iris: p.iris || (p.age > 0.75 ? '#5f7f88' : '#8a5426'), skin: sk, blink: o.blink, browC: mixC(p.hair, '#1a0a02', 0.35), browW: p.beard ? 0.11 : 0.07, lash: !p.beard && p.age < 0.8 && p.hairStyle !== 'short' && p.hairStyle !== 'spiky' && !(child && p.hairStyle === 'curly') });
    if (p.metal) { c.globalAlpha = 0.5; c.strokeStyle = '#2a1c18'; c.lineWidth = 0.035; c.beginPath(); c.moveTo(0.14, -1.0); c.lineTo(0.1, -0.35); c.moveTo(0.16, 0.42); c.lineTo(0.1, 1.0); c.stroke(); c.globalAlpha = 1; }
    nose(c, sk, child); if (TR) RB.tears.over(c, TR);
    moustache(c, p); glasses(c, p); hairFront(c, p); hat(c, p);
    if (p.scar) { c.strokeStyle = '#8a3a2a'; c.lineWidth = 0.035; c.beginPath(); c.moveTo(0.5, 0.18); c.lineTo(0.66, 0.44); c.moveTo(0.52, 0.32); c.lineTo(0.63, 0.27); c.stroke(); }
    c.restore();
  }
  function coatOf(c, p) {
    var q = { build: 1, top: p.ghost ? '#4a6a86' : '#7a4a30', accent: '#d8b07a', outfit: 'coat' }, sk = '#c98f66';
    outfit(c, q, sk); poly(c, [[-0.55, 0.95], [0, 1.3, 0.55, 0.95], [0.62, 1.3], [0, 1.7, -0.62, 1.3]], p.ghost ? '#6ab0d0' : '#b03a2c', INK);
  }
  function rider(c, p, e, o) {
    var sk = '#c98f66'; coatOf(c, p);
    c.save(); c.translate(0, 0.9); c.rotate(e.tl); c.translate(0, -0.9 + o.nod); c.scale(1 + o.sq, 1 - o.sq);
    poly(c, [[-0.8, -0.6], [0.8, -0.6], [0.8, 0.3], [0.68, 0.66], [0.38, 0.98], [0, 1.08, -0.38, 0.98], [-0.68, 0.66], [-0.8, 0.3]], sk, INK, { sh: 0.6, n: 16 }); planes(c, sk, e);
    mouth(c, e, 0.6, 0.9, o.talk, sk); eyes(c, e, { gap: 0.33, r: 0.145, blink: o.blink, browC: '#3a1c18', iris: '#4f8a6a', skin: sk }); nose(c, sk);
    var hc = p.ghost ? '#4f9fc0' : '#c8622a', HP = new Path2D(); HP.moveTo(-1.0, 0.55); HP.bezierCurveTo(-1.32, -1.5, 1.32, -1.5, 1.0, 0.55); HP.lineTo(0.92, 0.84); HP.lineTo(0.68, 0.94); HP.bezierCurveTo(0.82, 0.3, 0.84, -0.1, 0.72, -0.36); HP.quadraticCurveTo(0, -0.62, -0.72, -0.36); HP.bezierCurveTo(-0.84, -0.1, -0.82, 0.3, -0.68, 0.94); HP.lineTo(-0.92, 0.84); HP.closePath(); paintPath(c, HP, hc, -1.05, -1.05, 1.05, 0.94, { n: 26, sh: 0.66 });
    c.save(); c.clip(HP); poly(c, [[-0.17, -1.4], [0.13, -1.4], [0.15, -0.95], [0.12, -0.45], [-0.15, -0.45], [-0.13, -0.8]], lit('#e6d2a8', 0.3)); stroke2(c, 0.02, -0.98, 1.4, 0.12, 0.03, '#b98a5a'); stroke2(c, -LX * 0.72, -0.62, 1, 0.12, 0.02, '#5a2414'); stroke2(c, -LX * 0.62, -0.5, 1.2, 0.09, 0.015, '#f2c89a'); c.restore();
    c.lineWidth = 0.05; box(c, -0.72, -0.86, 1.44, 0.42, 0.18, '#2c1a10', INK); el(c, -0.35, -0.65, 0.29, 0.17, '#5fa8b4', 0, INK); el(c, 0.35, -0.65, 0.29, 0.17, '#5fa8b4', 0, INK); poly(c, [[-0.52, -0.62], [-0.38, -0.77], [-0.28, -0.76], [-0.46, -0.58]], '#e4fbf6'); poly(c, [[0.18, -0.62], [0.32, -0.77], [0.42, -0.76], [0.24, -0.58]], '#e4fbf6');
    c.restore();
  }
  function cat(c, p, e, o) {
    var f = p.top, d = mixC(f, '#5a2408', 0.45), s, i; c.lineWidth = 0.05; c.lineJoin = 'round';
    poly(c, [[-0.55, 0.75], [-1.05, 1.5, -1.05, 3], [1.05, 3], [1.05, 1.5, 0.55, 0.75]], mid(c, 0.8, 2.8, f, d), INK); el(c, 0, 2.1, 0.5, 0.9, '#fff0d4');
    c.save(); c.translate(0, 0.9); c.rotate(e.tl); c.translate(0, -0.9 + o.nod); c.scale(1 + o.sq, 1 - o.sq);
    for (s = -1; s <= 1; s += 2) { poly(c, [[s * 0.94, -0.3], [s * 1.02, -1.4 + (e.by < 0 ? 0.35 : 0)], [s * 0.3, -0.85]], f, INK); poly(c, [[s * 0.82, -0.5], [s * 0.88, -1.12 + (e.by < 0 ? 0.3 : 0)], [s * 0.5, -0.82]], '#f3a48c'); }
    el(c, 0, 0.02, 1.08, 0.92, mid(c, -0.9, 0.95, mixC(f, '#ffffff', 0.15), f), 0, INK);
    c.strokeStyle = d; c.lineWidth = 0.09; c.lineCap = 'round'; for (i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * 0.2, -0.86); c.lineTo(i * 0.16, -0.56); c.stroke(); } for (s = -1; s <= 1; s += 2) { c.beginPath(); c.moveTo(s * 1.02, 0.02); c.lineTo(s * 0.76, 0.06); c.moveTo(s * 0.98, 0.26); c.lineTo(s * 0.74, 0.24); c.stroke(); }
    el(c, -0.17, 0.46, 0.26, 0.21, '#fff0d4'); el(c, 0.17, 0.46, 0.26, 0.21, '#fff0d4');
    eyes(c, e, { gap: 0.42, y: -0.06, r: 0.22, iris: '#8fbf2a', blink: o.blink, browC: d, browW: 0.07 });
    poly(c, [[-0.1, 0.27], [0.1, 0.27], [0, 0.38]], '#c2503c', INK);
    c.save(); c.translate(0, 0.02); mouth(c, e, 0.5, 0.62, o.talk); c.restore();
    c.strokeStyle = 'rgba(255,250,235,.95)'; c.lineWidth = 0.022; for (s = -1; s <= 1; s += 2) for (i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(s * 0.4, 0.42 + i * 0.07); c.lineTo(s * 1.35, 0.4 + i * 0.17); c.stroke(); }
    c.restore();
  }
  function toy(c, p, e, o) {
    var f = p.top, s, i; c.lineWidth = 0.055; c.lineJoin = 'round';
    c.save(); c.translate(1.22, 1.75); c.rotate(o.t * 0.7); c.strokeStyle = '#b98a2c'; c.lineWidth = 0.12; el(c, 0, -0.24, 0.17, 0.17, null, 0, '#d9a83c'); el(c, 0, 0.24, 0.17, 0.17, null, 0, '#d9a83c'); c.restore(); c.lineWidth = 0.055;
    poly(c, [[-0.9, 1.15], [0.9, 1.15], [1.05, 3], [-1.05, 3]], mid(c, 1.1, 2.9, mixC(f, '#ffffff', 0.18), mixC(f, '#200804', 0.4)), INK);
    c.strokeStyle = '#fff3dc'; c.lineWidth = 0.13; c.beginPath(); c.moveTo(-0.85, 1.25); c.lineTo(0.75, 2.8); c.moveTo(0.85, 1.25); c.lineTo(-0.75, 2.8); c.stroke(); c.lineWidth = 0.05; for (i = 0; i < 3; i++) { el(c, -0.42, 1.35 + i * 0.36, 0.07, 0.07, '#f2c33c', 0, INK); el(c, 0.42, 1.35 + i * 0.36, 0.07, 0.07, '#f2c33c', 0, INK); } for (s = -1; s <= 1; s += 2) el(c, s * 0.92, 1.24, 0.32, 0.15, '#f2c33c', 0, INK);
    c.save(); c.translate(0, 0.9); c.rotate(e.tl * 0.6); c.translate(0, -0.9 + o.nod); c.scale(1 + o.sq, 1 - o.sq);
    box(c, -0.3, 0.75, 0.6, 0.45, 0.06, '#e5c29a', INK); el(c, 0, 0.08, 0.84, 0.86, mid(c, -0.8, 1, '#ffe6c4', '#d9a473'), 0, INK);
    c.globalAlpha = 0.75; el(c, -0.5, 0.36, 0.17, 0.17, '#e8604a'); el(c, 0.5, 0.36, 0.17, 0.17, '#e8604a'); c.globalAlpha = 1;
    mouth(c, e, 0.56, 0.75, o.talk); eyes(c, e, { gap: 0.31, y: 0.08, r: 0.15, iris: '#1c3a6a', blink: o.blink, browC: '#2a1408' });
    el(c, 0, 0.32, 0.06, 0.05, '#c97a50'); poly(c, [[0, 0.42], [-0.15, 0.36, -0.42, 0.5], [-0.3, 0.32, 0, 0.38], [0.3, 0.32, 0.42, 0.5], [0.15, 0.36, 0, 0.42]], '#2a1408');
    poly(c, [[-0.78, -0.3], [-0.7, -1.62], [0.7, -1.62], [0.78, -0.3], [0, -0.52, -0.78, -0.3]], mid(c, -1.6, -0.3, '#343c52', '#141826'), INK); el(c, 0, -1.62, 0.7, 0.13, '#3c455e', 0, INK); poly(c, [[0, -1.25], [0.2, -0.98], [0, -0.7], [-0.2, -0.98]], '#f2c33c', INK); poly(c, [[-0.8, -0.28], [0, -0.52, 0.8, -0.28], [0, -0.12, -0.8, -0.28]], '#0f121c', INK); poly(c, [[0.45, -1.62], [0.4, -2.05, 0.62, -2.1], [0.85, -2, 0.62, -1.6]], '#fff3dc', INK);
    c.fillStyle = 'rgba(80,60,40,.35)'; el(c, 0.62, -0.08, 0.05, 0.09, 'rgba(90,60,40,.5)', 0.4); el(c, -0.3, 0.8, 0.09, 0.04, 'rgba(90,60,40,.5)');
    c.restore();
  }
  function voiceFace(c, p, e, o) {
    var i, k = 0.75 + 0.25 * Math.sin(o.t * 1.6) + o.talk * 0.3; c.save(); c.translate(0, 0.15 + o.nod); c.rotate(e.tl * 0.5);
    poly(c, [[-1.05, -0.5], [-0.9, -1.35, 0, -1.4], [0.9, -1.35, 1.05, -0.5], [1.15, 0.5, 0.55, 1.2], [0, 1.6, -0.55, 1.2], [-1.15, 0.5, -1.05, -0.5]], mid(c, -1.4, 1.5, '#b08a5c', '#4a2c18'), INK);
    halo(c, 0, -0.05, 1.7, '255,140,50', 0.34 * k);
    c.strokeStyle = 'rgba(190,70,30,.85)'; c.lineWidth = 0.06; function spiral(x, y, r, dir) { c.beginPath(); for (var j = 0; j <= 40; j++) { var a = dir * j * 0.32 + o.t * 0.12 * dir, q = r * j / 40; if (j) c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else c.moveTo(x, y); } c.stroke(); } spiral(0, -0.92, 0.32, 1); spiral(-0.72, 0.5, 0.22, -1); spiral(0.72, 0.5, 0.22, 1);
    for (i = -1; i <= 1; i += 2) { el(c, i * 0.38, -0.12, 0.27, 0.19, '#150802', 0, INK); if (e.ey === 1) { c.strokeStyle = '#ffd98a'; c.lineWidth = 0.07; c.beginPath(); c.arc(i * 0.38, -0.02, 0.16, PI * 1.1, PI * 1.9); c.stroke(); } else { c.save(); c.shadowColor = '#ffb84a'; c.shadowBlur = 14; el(c, i * 0.38 + e.px * 0.08, -0.12 + e.py * 0.05, 0.12, 0.13 * clamp(e.eo * (1 - o.blink), 0.08, 1.3), '#ffd98a'); c.restore(); } }
    c.strokeStyle = '#2a1206'; c.lineWidth = 0.08; c.beginPath(); c.moveTo(0, 0.02); c.lineTo(-0.1, 0.38); c.lineTo(0.1, 0.38); c.stroke();
    var op = 0.05 + e.mo * 0.14 + o.talk * 0.15; c.save(); c.shadowColor = '#ff9a3c'; c.shadowBlur = 16 * k; el(c, 0, 0.78 , 0.3 * e.mw, op, '#1a0802', 0, '#ff9a3c'); c.restore();
    c.restore();
  }
  var KIND = { human: human, rider: rider, cat: cat, toy: toy, voice: voiceFace };
  // one living actor: blends between expressions, blinks, breathes, squashes a little when the feeling changes
  // one look per person in the whole game: RB.face.CAST (js/face.js) wins, the table of this file is the reserve; names stay here
  function person(id) {
    var own = CAST[id] || CAST.rider, all = RB.face && RB.face.CAST && RB.face.CAST[id], r = {}, k; for (k in own) r[k] = own[k]; for (k in all || {}) if (k !== 'name' && k !== 'kind' && all[k] !== undefined) r[k] = all[k]; r.id = id; return r;
  }
  function Actor(id) { this.id = id; this.p = person(id); this.name = 'neutral'; this.e = {}; for (var k in EXP.neutral) this.e[k] = EXP.neutral[k]; this.age = 9; this.nextBlink = 1 + Math.random() * 3; this.seed = hash(id) % 7;
    this.f = null; if (RB.face && RB.face.make && this.p.kind !== 'voice') try { var me = { id: id }; for (k in this.p) me[k] = this.p[k]; this.f = this.p.kind === 'rider' && !this.p.ghost ? RB.face.make('rider') : RB.face.make(me); } catch (e) { log(e); this.f = null; }   // the shared painted heads (js/face.js); the heads above are only the reserve
  }
  Actor.prototype.set = function (n) { if (!EXP[n]) n = 'neutral'; if (n !== this.name) { this.name = n; this.age = 0; if (this.f) this.f.set(n, { k: n === 'cry' ? 0.9 : 0.75 }); } };
  Actor.prototype.step = function (dt, t) {
    if (this.f) { this.f.look(0.45, 0.05); this.f.step(dt); return; }
    var to = EXP[this.name], k = 1 - Math.pow(0.0004, dt / 0.32), n; this.age += dt;
    for (n in to) this.e[n] = n === 'ey' ? (this.age > 0.05 ? to.ey : this.e.ey) : this.e[n] + (to[n] - this.e[n]) * k;
    this.nextBlink -= dt; if (this.nextBlink < -0.16) this.nextBlink = 1.4 + Math.random() * 3.4;
  };
  Actor.prototype.draw = function (c, x, y, s, flip, talking, t, calmMode) {
    if (this.f) {                                                                    // three-quarter, never into the lens; shoulders in our own paint below
      var ok = false; c.save(); if (this.p.child) s *= 0.88; if ((this.p.kind || 'human') === 'human' || this.p.kind === 'rider') { c.save(); c.translate(x - s * 0.12, y + s * 0.3); c.scale(s * 1.25, s * 1.25); c.lineCap = 'round'; if (this.p.kind === 'rider') coatOf(c, this.p); else outfit(c, this.p, this.p.skin); c.restore(); }
      try { ok = this.f.draw(c, x, y, s, { turn: 0.5, light: -1, rim: RIM, still: !!calmMode, neckTo: 1.75 }); } catch (e) { log(e); } c.restore(); if (ok !== false) return;
      this.f = null;
    }
    var b = this.nextBlink < 0 ? Math.sin(clamp(-this.nextBlink / 0.16, 0, 1) * PI) : 0, sq = this.age < 0.45 && !calmMode ? Math.sin(this.age / 0.45 * PI * 2) * 0.07 * (1 - this.age / 0.45) : 0;
    var o = { blink: b, sq: -sq, nod: calmMode ? 0 : Math.sin(t * 1.7 + this.seed) * 0.018 + (talking ? Math.abs(Math.sin(t * 7)) * -0.025 : 0), talk: talking ? 0.35 + 0.65 * Math.abs(Math.sin(t * 11 + Math.sin(t * 5) * 2)) : 0, t: t };
    var E = this.e;
    LX = flip ? -1 : 1; c.save(); c.translate(x, y); c.scale(flip ? -s : s, s); if (this.name === 'laugh' && !calmMode) c.translate(0, Math.abs(Math.sin(t * 9)) * -0.04); if (this.name === 'scared' && !calmMode) c.translate(Math.sin(t * 46) * 0.018, 0);
    if (this.p.child) { c.translate(0, 0.35); c.scale(0.86, 0.86); }
    if (this.p.ghost) c.globalAlpha *= 0.86;
    c.lineCap = 'round'; KIND[this.p.kind || 'human'](c, this.p, E, o); c.restore();
    LX = 1;
  };

  // ================================================================== backdrops (painted once per size)
  function mk(w, h) { var c = DOC.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
  function paintSet(id, W, H) {
    var cv = mk(W, H), c = cv.getContext && cv.getContext('2d'); if (!c) return cv;
    var u = Math.min(H / 10, W / 8), i, j, x, y, r = seedRnd(hash(id));
    function sky(a, b, m) { var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); if (m) g.addColorStop(0.55, m); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    function glow(x, y, rad, col, a) { var g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a == null ? 1 : a; c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); c.restore(); }
    // Maltese houses: flat roofs and wooden balconies
    function town(base, hMax, col, win, dome) {
      for (x = -u; x < W + u;) {
        var w = u * (1.2 + r() * 1.6), h = hMax * (0.55 + r() * 0.45), top = base - h; c.fillStyle = col; c.fillRect(x, top, w + 1, H - top); c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x + w * 0.8, top, w * 0.2, H - top);
        for (j = 0; j < h / (u * 1.1) - 0.6; j++) for (i = 0; i < 2; i++) { c.fillStyle = r() < 0.45 ? win : 'rgba(30,14,6,.45)'; c.fillRect(x + w * (0.16 + i * 0.36), top + u * (0.4 + j * 1.1), w * 0.17, u * 0.5); }
        if (r() < 0.45) { c.fillStyle = ['#2f6f57', '#8a2f24', '#2c5a86'][(r() * 3) | 0]; c.fillRect(x + w * 0.18, top + u * 0.55, w * 0.5, u * 0.75); c.fillStyle = 'rgba(255,240,200,.4)'; for (i = 0; i < 3; i++) c.fillRect(x + w * (0.22 + i * 0.16), top + u * 0.66, w * 0.1, u * 0.34); }
        x += w;
      }
      if (dome) { c.fillStyle = col; c.beginPath(); c.arc(W * dome, base - hMax * 0.9, u * 1.7, PI, 0); c.fill(); c.fillRect(W * dome - u * 0.18, base - hMax * 0.9 - u * 2.4, u * 0.36, u); c.fillRect(W * dome - u * 1.8, base - hMax * 0.9, u * 3.6, hMax); }
    }
    function sea(y0, a, b) { c.fillStyle = lin(c, y0, H, a, b); c.fillRect(0, y0, W, H - y0); c.fillStyle = 'rgba(255,240,200,.35)'; for (i = 0; i < 60; i++) { y = y0 + r() * (H - y0); c.fillRect(r() * W, y, u * (0.2 + r() * 1.2), Math.max(1, u * 0.03)); } }
    function planks(a, b) { for (i = 0; i * u * 1.3 < W; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(i * u * 1.3, 0, u * 1.3, H); c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(i * u * 1.3, 0, 2, H); } }
    function shelf(x, y, w, fn) { c.fillStyle = '#3a1e0e'; c.fillRect(x, y, w, u * 0.22); for (var q = x + u * 0.4; q < x + w - u * 0.4; q += u * 0.75) fn(q, y); }
    function stones(a, b) { for (y = 0, j = 0; y < H; y += u * 0.95, j++) for (x = (j % 2) * -u * 0.9; x < W; x += u * 1.8) { c.fillStyle = mixC(a, b, r()); c.fillRect(x, y, u * 1.8, u * 0.95); c.fillStyle = 'rgba(40,16,4,.22)'; c.fillRect(x, y + u * 0.9, u * 1.8, u * 0.06); c.fillRect(x + u * 1.75, y, u * 0.06, u * 0.95); } }
    function cave(a, b, tips) { sky(a, b); for (i = 0; i < 26; i++) { x = r() * W; y = r() * H; el(c, x, y, u * (0.8 + r() * 2), u * (0.5 + r()), 'rgba(0,0,0,.13)', r()); } c.fillStyle = tips; for (x = 0; x < W; x += u * 0.9) { var h1 = u * (0.8 + r() * 2.4); c.beginPath(); c.moveTo(x - u * 0.6, -1); c.lineTo(x + u * 0.1, h1); c.lineTo(x + u * 0.8, -1); c.fill(); c.beginPath(); c.moveTo(x - u * 0.6, H + 1); c.lineTo(x + u * 0.2, H - h1 * 0.6); c.lineTo(x + u * 0.8, H + 1); c.fill(); } }
    function clouds(col, n) { c.fillStyle = col; for (i = 0; i < n; i++) { x = r() * W; y = H * (0.15 + r() * 0.75); for (j = 0; j < 6; j++) el(c, x + (j - 3) * u * 0.7, y + Math.sin(j * 2) * u * 0.2, u * (0.6 + r() * 0.6), u * 0.45, col); } }
    function gear(x, y, rad, n, col) { c.save(); c.translate(x, y); c.fillStyle = col; for (var q = 0; q < n; q++) { c.rotate(TAU / n); c.fillRect(-rad * 0.12, -rad * 1.15, rad * 0.24, rad * 0.35); } el(c, 0, 0, rad, rad, col); c.globalCompositeOperation = 'destination-out'; el(c, 0, 0, rad * 0.62, rad * 0.62, '#000'); c.globalCompositeOperation = 'source-over'; c.fillStyle = col; for (q = 0; q < 5; q++) { c.rotate(TAU / 5); c.fillRect(-rad * 0.08, 0, rad * 0.16, rad * 0.7); } el(c, 0, 0, rad * 0.2, rad * 0.2, col); c.restore(); }
    if (id === 'kitchen') {
      sky('#c98a4a', '#8a4a22'); for (y = 0; y < H * 0.62; y += u * 0.8) for (x = 0; x < W; x += u * 0.8) { c.fillStyle = ((x + y) / (u * 0.8) | 0) % 2 ? '#e2b06a' : '#d6a057'; c.fillRect(x + 1, y + 1, u * 0.8 - 2, u * 0.8 - 2); if (((x / u + y / u) | 0) % 3 === 0) el(c, x + u * 0.4, y + u * 0.4, u * 0.17, u * 0.17, '#2f7f9a'); }
      c.fillStyle = '#8fd6ea'; c.fillRect(W * 0.38, u * 0.8, W * 0.24, u * 3.6); c.fillStyle = '#f6e7bd'; c.fillRect(W * 0.38, u * 3, W * 0.24, u * 1.4); c.strokeStyle = '#4a2410'; c.lineWidth = u * 0.22; c.strokeRect(W * 0.38, u * 0.8, W * 0.24, u * 3.6); c.beginPath(); c.moveTo(W * 0.5, u * 0.8); c.lineTo(W * 0.5, u * 4.4); c.stroke(); glow(W * 0.5, u * 2.6, u * 5, '#ffe2a0', 0.45);
      shelf(W * 0.03, u * 2.6, W * 0.27, function (a, b) { el(c, a, b - u * 0.4, u * 0.3, u * 0.4, ['#a8402a', '#e0a83c', '#4f8a5a'][(a / u | 0) % 3]); c.fillStyle = '#3a1e0e'; c.fillRect(a - u * 0.2, b - u * 0.9, u * 0.4, u * 0.16); }); shelf(W * 0.7, u * 2.6, W * 0.27, function (a, b) { c.fillStyle = '#c8783a'; c.beginPath(); c.arc(a, b - u * 0.45, u * 0.34, 0, PI); c.fill(); c.fillRect(a - u * 0.4, b - u * 0.52, u * 0.8, u * 0.12); });
      for (i = 0; i < 7; i++) { x = W * (0.06 + i * 0.145); c.strokeStyle = '#4a2410'; c.lineWidth = u * 0.05; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, u * 0.7); c.stroke(); for (j = 0; j < 5; j++) el(c, x + Math.sin(j * 3) * u * 0.14, u * (0.5 + j * 0.17), u * 0.14, u * 0.12, i % 2 ? '#c6321e' : '#f0e2c4'); }
      c.fillStyle = '#5a2a12'; c.fillRect(0, H * 0.62, W, H); c.fillStyle = '#7a3e1c'; c.fillRect(0, H * 0.62, W, u * 0.35);
    } else if (id === 'city') { sky('#3f7fb8', '#ffd9a0', '#f6b46a'); glow(W * 0.74, u * 3.4, u * 6, '#ffe6a8', 0.8); town(H * 0.72, u * 5.2, '#d9a765', '#ffe9b0', 0.3); town(H * 0.95, u * 4, '#b87a40', '#fff0c0'); }
    else if (id === 'coast') { sky('#2f8fc4', '#ffe3b0', '#bfe4e6'); glow(W * 0.28, u * 2.4, u * 6, '#fff0c0', 0.8); town(H * 0.6, u * 1.7, '#dcb277', '#fff0c0', 0.72); sea(H * 0.58, '#2aa3b8', '#0d4f6e'); var bc = ['#2f6fc0', '#d8432c', '#f2b63c']; for (i = 0; i < 4; i++) { x = W * (0.1 + i * 0.27); y = H * (0.68 + (i % 2) * 0.08); c.fillStyle = bc[i % 3]; c.beginPath(); c.moveTo(x - u * 1.1, y - u * 0.35); c.quadraticCurveTo(x, y + u * 0.65, x + u * 1.2, y - u * 0.5); c.lineTo(x + u * 0.9, y); c.quadraticCurveTo(x, y + u * 0.9, x - u * 0.8, y + u * 0.1); c.fill(); c.fillStyle = '#ffd24a'; c.fillRect(x - u * 0.9, y - u * 0.12, u * 1.8, u * 0.13); el(c, x + u * 0.85, y - u * 0.1, u * 0.1, u * 0.07, '#fff'); } }
    else if (id === 'workshop') { planks('#5a3a22', '#4c2f1a'); glow(W * 0.5, 0, u * 7, '#ffbf6a', 0.65); for (i = 0; i < 12; i++) { x = W * (0.05 + i * 0.08); c.strokeStyle = '#b9a58a'; c.lineWidth = u * 0.15; c.beginPath(); c.moveTo(x, u * 1.7); c.lineTo(x + u * 0.1, u * (2.7 + r())); c.stroke(); el(c, x, u * 1.6, u * 0.24, u * 0.24, null, 0, '#b9a58a'); } for (i = 0; i < 4; i++) { x = W * (0.12 + i * 0.27); c.lineWidth = u * 0.42; el(c, x, H * 0.66, u * 1.1, u * 1.1, null, 0, '#1c130d'); c.lineWidth = u * 0.06; el(c, x, H * 0.66, u * 0.8, u * 0.8, null, 0, '#a09080'); for (j = 0; j < 8; j++) { c.beginPath(); c.moveTo(x, H * 0.66); c.lineTo(x + Math.cos(j * PI / 4) * u * 0.8, H * 0.66 + Math.sin(j * PI / 4) * u * 0.8); c.stroke(); } } c.fillStyle = '#2c1a0e'; c.fillRect(0, H * 0.78, W, H); }
    else if (id === 'cafe') { sky('#f6ead0', '#cfe0c4'); c.fillStyle = '#a9c9a0'; c.fillRect(0, H * 0.5, W, H); shelf(W * 0.05, u * 3, W * 0.9, function (a, b) { el(c, a, b - u * 0.35, u * 0.24, u * 0.28, '#fffaf0'); c.lineWidth = u * 0.06; el(c, a + u * 0.27, b - u * 0.36, u * 0.12, u * 0.12, null, 0, '#fffaf0'); }); for (i = 0; i < 4; i++) { x = W * (0.14 + i * 0.24); c.strokeStyle = '#6a4326'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, u); c.stroke(); el(c, x, u * 1.3, u * 0.9, u * 0.45, '#c98f4e'); glow(x, u * 1.8, u * 2.4, '#ffe6a0', 0.6); } for (i = 0; i < 14; i++) el(c, W * r(), H * (0.42 + r() * 0.16), u * 0.7, u * 0.22, ['#4f8a4a', '#77b060', '#3a6f3e'][i % 3], r() * 3); c.fillStyle = '#8a5a34'; c.fillRect(0, H * 0.66, W, H); c.fillStyle = '#b98050'; c.fillRect(0, H * 0.66, W, u * 0.3); }
    else if (id === 'night') { sky('#0c1230', '#3a2a5a', '#1f2550'); c.fillStyle = '#fff6d8'; for (i = 0; i < 90; i++) c.fillRect(r() * W, r() * H * 0.55, 1 + r() * 2, 1 + r() * 2); el(c, W * 0.78, u * 2, u * 0.9, u * 0.9, '#fff3c8'); glow(W * 0.78, u * 2, u * 4, '#a8b8ff', 0.5); town(H * 0.75, u * 4.6, '#2c2750', '#ffd36a', 0.24); town(H * 0.96, u * 3.4, '#1a1738', '#ffc04a'); for (i = 0; i < 3; i++) { x = W * (0.16 + i * 0.34); c.fillStyle = '#0d0b20'; c.fillRect(x, H * 0.45, u * 0.12, H); glow(x, H * 0.45, u * 2.6, '#ffb84a', 0.8); el(c, x + 2, H * 0.45, u * 0.2, u * 0.2, '#ffe9a8'); } }
    else if (id === 'cave') { cave('#4a3626', '#150d08', '#241710'); glow(W * 0.2, H * 0.4, u * 4.5, '#ff9a3c', 0.55); glow(W * 0.82, H * 0.3, u * 4, '#3fb4c8', 0.4); }
    else if (id === 'hypogeum') { cave('#6a3a1c', '#1c0a04', '#3a1c0c'); glow(W * 0.5, H * 0.45, u * 6, '#ff8a2c', 0.5); c.strokeStyle = 'rgba(170,48,20,.75)'; c.lineWidth = u * 0.13; for (i = 0; i < 9; i++) { x = W * (0.07 + (i % 5) * 0.22); y = H * (0.2 + (i % 3) * 0.24); c.beginPath(); for (j = 0; j < 34; j++) { var a = j * 0.36, q = u * 0.03 * j; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.stroke(); } }
    else if (id === 'sky') { sky('#2f6fb0', '#ffd9b0', '#8fd0ea'); glow(W * 0.3, u * 2.4, u * 6, '#fff0c0', 0.8); clouds('rgba(255,255,255,.55)', 9); for (i = 0; i < 3; i++) { x = W * (0.16 + i * 0.36); y = H * (0.42 + (i % 2) * 0.16); c.fillStyle = '#a8743c'; c.beginPath(); c.moveTo(x - u * 1.9, y); c.lineTo(x + u * 1.9, y); c.quadraticCurveTo(x + u * 0.7, y + u * 1.4, x, y + u * 2.2); c.quadraticCurveTo(x - u * 0.9, y + u * 1.2, x - u * 1.9, y); c.fill(); c.fillStyle = '#e0b878'; for (j = 0; j < 5; j++) c.fillRect(x - u * 1.4 + j * u * 0.58, y - u * (0.5 + r()), u * 0.5, u * 1.6); } clouds('rgba(255,255,255,.75)', 4); }
    else if (id === 'arca') { sky('#5a2418', '#14080a', '#30131a'); for (i = 0; i < 7; i++) { x = W * i / 6; c.fillStyle = '#0f0a10'; c.beginPath(); c.moveTo(x - u * 0.3, H); c.lineTo(x - u * 0.18, 0); c.lineTo(x + u * 0.18, 0); c.lineTo(x + u * 0.3, H); c.fill(); } c.strokeStyle = '#2a1820'; c.lineWidth = u * 0.35; for (i = 0; i < 3; i++) { c.beginPath(); c.moveTo(0, u * (1.4 + i * 1.5)); c.lineTo(W, u * (1 + i * 1.6)); c.stroke(); } for (i = 0; i < 5; i++) { x = W * (0.1 + i * 0.2); el(c, x, u * 2.3, u * 0.24, u * 0.24, '#ff5a3c'); glow(x, u * 2.3, u * 2.4, '#ff3a1c', 0.7); } for (i = 0; i < 40; i++) el(c, r() * W, u * (0.6 + r() * 8), u * 0.06, u * 0.06, 'rgba(255,190,150,.3)'); c.fillStyle = '#1a0f14'; c.fillRect(0, H * 0.8, W, H); for (i = 0; i * u < W; i++) { c.fillStyle = i % 2 ? '#d8a02c' : '#1a0f14'; c.beginPath(); c.moveTo(i * u, H * 0.8); c.lineTo(i * u + u, H * 0.8); c.lineTo(i * u + u * 0.6, H * 0.8 + u * 0.3); c.lineTo(i * u - u * 0.4, H * 0.8 + u * 0.3); c.fill(); } }
    else if (id === 'siege') { sky('#d8642c', '#f9d08a', '#f09a4a'); glow(W * 0.6, H * 0.42, u * 6, '#ffe6a0', 0.8); stonesWall(); }
    else if (id === 'neon') { sky('#0c2030', '#1a5a50', '#123a48'); for (i = 0; i < 10; i++) { x = W * i / 9; c.strokeStyle = 'rgba(120,255,210,.28)'; c.lineWidth = u * 0.1; c.beginPath(); c.moveTo(W / 2 + (x - W / 2) * 0.35, 0); c.lineTo(x, H); c.stroke(); } for (j = 0; j < 3; j++) { y = u * (2.2 + j * 2); c.fillStyle = '#0a1a20'; c.fillRect(0, y, W, u * 0.25); for (x = u * 0.4; x < W; x += u * 0.9) { c.strokeStyle = '#4fbf6a'; c.lineWidth = u * 0.07; for (i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + i * u * 0.1, y - u * 0.4, x + i * u * 0.3, y - u * (0.5 + r() * 0.3)); c.stroke(); } } glow(W * (0.2 + j * 0.3), y - u * 0.4, u * 3, j % 2 ? '#ff4fd0' : '#4affd0', 0.4); } }
    else { sky('#1c1a3a', '#6a4a2c', '#3a2c48'); glow(W * 0.5, H * 0.4, u * 6, '#ffcf7a', 0.5); gear(W * 0.14, H * 0.32, u * 2, 14, '#8a6430'); gear(W * 0.86, H * 0.26, u * 1.6, 12, '#a57a3a'); gear(W * 0.72, H * 0.62, u * 1.1, 10, '#6a4a24'); el(c, W * 0.46, H * 0.36, u * 2.3, u * 2.3, '#f3e4c0'); c.lineWidth = u * 0.24; el(c, W * 0.46, H * 0.36, u * 2.3, u * 2.3, null, 0, '#7a5624'); c.strokeStyle = INK; c.lineWidth = u * 0.12; for (i = 0; i < 12; i++) { var an = i * PI / 6; c.beginPath(); c.moveTo(W * 0.46 + Math.cos(an) * u * 1.8, H * 0.36 + Math.sin(an) * u * 1.8); c.lineTo(W * 0.46 + Math.cos(an) * u * 2.05, H * 0.36 + Math.sin(an) * u * 2.05); c.stroke(); } c.beginPath(); c.moveTo(W * 0.46, H * 0.36); c.lineTo(W * 0.46 + u * 0.9, H * 0.36 + u * 0.8); c.moveTo(W * 0.46, H * 0.36); c.lineTo(W * 0.46 - u * 1.5, H * 0.36 + u * 0.4); c.stroke(); }
    function stonesWall() { var y0 = H * 0.5; c.save(); c.beginPath(); c.moveTo(0, y0); for (x = 0; x < W; x += u * 1.6) { c.lineTo(x, y0 - u * 0.8); c.lineTo(x + u * 0.9, y0 - u * 0.8); c.lineTo(x + u * 0.9, y0); c.lineTo(x + u * 1.6, y0); } c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.clip(); stones('#c98f52', '#b07a40'); c.restore(); for (i = 0; i < 4; i++) { x = W * (0.12 + i * 0.27); c.fillStyle = '#3a1a0c'; c.fillRect(x, y0 - u * 3.4, u * 0.1, u * 2.8); c.fillStyle = i % 2 ? '#b8412f' : '#f0dfb8'; c.beginPath(); c.moveTo(x, y0 - u * 3.4); c.quadraticCurveTo(x + u * 0.8, y0 - u * 3.7, x + u * 1.5, y0 - u * 3.1); c.lineTo(x + u * 1.5, y0 - u * 2.3); c.quadraticCurveTo(x + u * 0.7, y0 - u * 2.8, x, y0 - u * 2.4); c.fill(); } }
    brush(cv, r, u); frameIt(c, W, H, u, r); return cv;
  }
  // repaint a picture with its own colours: large strokes first, then small ones; edges become ragged, planes get a hand
  function brush(cv, r, u, atop) {
    var c = cv.getContext('2d'), W = cv.width, H = cv.height, s = mk(Math.min(240, W), Math.min(160, H)), sc2 = s.getContext('2d'), d, i, k; sc2.drawImage(cv, 0, 0, s.width, s.height);
    try { d = sc2.getImageData(0, 0, s.width, s.height).data; } catch (e) { return; }
    if (atop) c.globalCompositeOperation = 'source-atop';
    [[atop ? 40 : 1500, 0.55, 0.6], [atop ? 110 : 4200, 0.24, 0.75]].forEach(function (p) { for (i = 0; i < p[0]; i++) {
      var x = r() * W, y = r() * H, o = ((y / H * s.height | 0) * s.width + (x / W * s.width | 0)) * 4; if (d[o + 3] < 90) continue; k = (r() - 0.5) * 34; var warm = k > 0 ? 6 : -9;
      c.globalAlpha = p[2]; stroke2(c, x, y, -0.25 + (r() - 0.5) * 0.7 + (r() < 0.3 ? 1.5 : 0), u * p[1] * (0.4 + r()), u * p[1] * (0.25 + r() * 0.4), 'rgb(' + clamp(d[o] + k + warm, 0, 255).toFixed(0) + ',' + clamp(d[o + 1] + k, 0, 255).toFixed(0) + ',' + clamp(d[o + 2] + k - warm, 0, 255).toFixed(0) + ')');
    } }); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  // dark brushed foreground at both sides and low dust in the light
  function frameIt(c, W, H, u, r) {
    var i, s; for (i = 0; i < 26; i++) { c.globalAlpha = 0.1; stroke2(c, r() * W, H * (0.35 + r() * 0.5), -0.08, u * (2 + r() * 4), u * (0.12 + r() * 0.3), '#f3cf94'); } c.globalAlpha = 1;
    for (s = 0; s < 2; s++) { c.fillStyle = '#21101c'; c.beginPath(); c.moveTo(s ? W + 9 : -9, -9); for (i = 0; i <= 12; i++) { var w = u * (0.35 + r() * 0.7 + (i > 9 ? (i - 9) * 0.5 : 0) + (i < 2 ? 0.8 - i * 0.4 : 0)); c.lineTo(s ? W - w : w, H * i / 12); } c.lineTo(s ? W + 9 : -9, H + 9); c.fill(); for (i = 0; i < 24; i++) { c.globalAlpha = 0.7; stroke2(c, s ? W - r() * u * 0.9 : r() * u * 0.9, r() * H, 1.5 + (r() - 0.5) * 0.4, u * (0.5 + r()), u * 0.07, r() < 0.4 ? '#4a2430' : '#160812'); } c.globalAlpha = 1; }
  }
  function seedRnd(s) { s = s || 1; return function () { s = (s * 16807) % 2147483647; return (s % 100000) / 100000; }; }

  // ================================================================== overlay
  var ui = { el: null, open: false, view: '', raf: 0, tok: 0, scene: false, t: 0, last: 0, done: null, sets: {}, guard: null, focus: null };
  var sc = null;      // the person beside a card: {who, right, mode: 'still', act}
  var ACC = { 1: '#6fe0d8', 2: '#8dffa0', 3: '#cfeaff', 4: '#c79bff' };   // rim light = the accent of the world
  function calm() { try { return !!(RB.save && RB.save.settings && RB.save.settings.reducedMotion) || !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function $(s) { return ui.el.querySelector(s); }
  function build() {
    if (ui.el || !DOC || !DOC.body) return ui.el;
    var e = DOC.createElement('div'); e.id = 'qst-layer'; e.className = 'qst'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true');
    e.innerHTML = '<div class="qst-log"></div><div class="qst-talk"><canvas class="qst-cv"></canvas><div class="qst-bar"><span class="qst-tt"></span></div><canvas class="qst-pt" width="224" height="224"></canvas><div class="qst-box"></div></div>';
    DOC.body.appendChild(e); ui.el = e; ui.cv = $('.qst-cv'); ui.ctx = ui.cv && ui.cv.getContext ? ui.cv.getContext('2d') : null;
    e.addEventListener('click', function (ev) { if (ev.stopPropagation) ev.stopPropagation(); var b = ev.target && ev.target.closest ? ev.target.closest('[data-qst]') : null; if (b && !b.disabled) act(b.getAttribute('data-qst'), b); });
    ['pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'wheel'].forEach(function (n) { e.addEventListener(n, function (ev) { if (ev.stopPropagation) ev.stopPropagation(); }, { passive: true }); });
    return e;
  }
  // ui.js leaves the keys alone while RB.story.playing() says so; so the script order does not matter
  function keyGuard(on) {
    var S = RB.story;
    if (on && S && !ui.guard) { var own = Object.prototype.hasOwnProperty.call(S, 'playing'), old = S.playing; ui.guard = { S: S, own: own, old: old, fn: function () { return ui.open ? 'quests' : (typeof old === 'function' ? old.apply(S, arguments) : null); } }; S.playing = ui.guard.fn; }
    else if (!on && ui.guard) { var g = ui.guard; if (g.S.playing === g.fn) { if (g.own) g.S.playing = g.old; else delete g.S.playing; } ui.guard = null; }
  }
  function show(view) {
    if (!build()) return false;
    if (!ui.open) { ui.open = true; ui.focus = DOC.activeElement || null; keyGuard(true); }
    ui.view = view; ui.el.className = 'qst on v-' + view; return true;
  }
  function close(then) {
    if (!ui.open) { if (then) then(); return; }
    ui.open = false; sc = null; ui.tok++; if (ui.scene) { ui.scene = false; try { RB.storyLevels.skip(); } catch (e0) { log(e0); } } hush(); keyGuard(false); ui.el.className = 'qst'; $('.qst-box').innerHTML = ''; $('.qst-log').innerHTML = ''; ui.sets = {};
    if (ui.raf && root.cancelAnimationFrame) root.cancelAnimationFrame(ui.raf); ui.raf = 0;
    var d = ui.done; ui.done = null; ui.from = null;
    try { if (ui.focus && ui.focus.focus) ui.focus.focus({ preventScroll: true }); } catch (e) { }
    if (d) { try { d(); } catch (e2) { log(e2); } }
    if (then) then();
  }
  function focusOn(s) { try { var b = $(s); if (b) b.focus({ preventScroll: true }); } catch (e) { } }

  // ------------------------------------------------------------------ scenes run on the shared stage; this file only directs them (sceneOf)
  function expand(lines) {
    var out = []; (lines || []).forEach(function (l) { if (Array.isArray(l) || l.choice) out.push(l); else if (l.then && (!l['if'] || condOk(l['if'])) && (!l.done || qs().done[l.done])) out = out.concat(expand(l.then)); }); return out;
  }
  // spec {q, lines, set, part}; done() runs once. A skipped scene still asks for its decision.
  function play(spec, done) {
    var L = expand(spec.lines), open = L.filter(function (l) { return l.choice; });
    if (!DOC) {                                                      // no page (tests): decisions come from RB.quests.pick
      while (L.length) { var h = L.shift(); if (h.choice) { var n = API.pick ? API.pick(h) : 0, op = h.o[n] || h.o[0]; setFlag(h.choice, op.v); L = expand(op.then).concat(L); } }
      done(); return;
    }
    open.forEach(function (l) { delete flags()['q_' + l.choice]; });
    onStage(sceneOf(spec.q, spec.part || 'bit', L, spec.set), function () {
      (function ask() { var l = open.filter(function (x) { return flag(x.choice) === undefined; })[0]; if (l) askCard(spec.q, l, ask); else done(); })();
    });
  }
  function onStage(scene, done) {
    if (!show('talk')) { done(); return; }
    var tok = ++ui.tok, ok = false; sc = null; ui.scene = true; ui.el.className = 'qst'; if (ui.raf && root.cancelAnimationFrame) root.cancelAnimationFrame(ui.raf); ui.raf = 0;
    try { ok = !!(RB.storyLevels && RB.storyLevels.playScene && RB.storyLevels.playScene(scene, function () { if (tok !== ui.tok || !ui.open) return; ui.scene = false; done(); })); } catch (e) { log(e); }
    if (!ok && tok === ui.tok) { ui.scene = false; done(); }         // story switched off: the cards alone carry the quest
  }
  function actor(id) { return sc.act[id] || (sc.act[id] = new Actor(id)); }
  function askCard(q, l, then) {
    still(q, l.who, 'worried'); sc.ch = l; sc.then = then;
    panel('<div class="qst-name">' + esc(M(CAST[l.who].name)) + '</div><div class="qst-line">' + pairHTML(l.q, 'p') + '</div><div class="qst-opts">' + l.o.map(function (o, i) { return '<button class="btn btn-cyan qst-opt" data-qst="opt" data-i="' + i + '">' + pairHTML(o.t, 'span') + '</button>'; }).join('') + '</div>', 'ask'); say(l.q); focusOn('.qst-opt');
  }
  function choose(i) { var l = sc.ch, o = l.o[i], t = sc.then; if (!o) return; setFlag(l.choice, o.v); sc.ch = null; persist(); sfx('pickup'); t(); }

  // ------------------------------------------------------------------ behind the cards: the empty painted place, and one small portrait
  function size() {
    var w = root.innerWidth || 800, h = root.innerHeight || 400, d = Math.min(2, root.devicePixelRatio || 1);
    if (ui.W === w && ui.H === h && ui.D === d) return false; ui.W = w; ui.H = h; ui.D = d; ui.cv.width = w * d; ui.cv.height = h * d; ui.sets = {}; return true;
  }
  function loop() { if (ui.raf || !root.requestAnimationFrame) return; ui.last = 0; ui.raf = root.requestAnimationFrame(frame); }
  function frame(now) {
    ui.raf = 0; if (!ui.open || ui.scene || ui.view !== 'talk' || !sc) return;
    var dt = ui.last ? Math.min(0.05, (now - ui.last) / 1000) : 0.016; ui.last = now; ui.t += dt;
    try { if (size() || !sc.painted) { backdrop(); lift(); } portrait(dt); } catch (e) { log(e); }
    ui.raf = root.requestAnimationFrame(frame);
  }
  function lift() { ui.el.style.setProperty('--qh', ($('.qst-box').offsetHeight || 0) + 'px'); }      // the portrait sits on the edge of the card
  function backdrop() {
    var c = ui.ctx, W = ui.W, H = ui.H, set = sc.q.set; if (!c) return; sc.painted = true;
    var bg = ui.sets[set] || (ui.sets[set] = paintSet(set, Math.min(1600, W), Math.min(1100, H))); c.setTransform(ui.D, 0, 0, ui.D, 0, 0); c.drawImage(bg, 0, 0, W, H); c.fillStyle = 'rgba(38,16,40,.3)'; c.fillRect(0, 0, W, H);
    if (RB.paint && RB.paint.grade) RB.paint.grade(c, c.canvas.width, c.canvas.height, { world: sc.q.world || 1, night: set === 'night', strength: 0.8 });
  }
  function tallHat(a) { return a.p.hat === 'tophat' || a.p.kind === 'toy'; }
  function headY(a, n) { return n * (tallHat(a) ? 0.62 : a.p.kind === 'cat' ? 0.52 : (a.f ? 0.47 : 0.53)); }
  function headS(a, n) { return n * (tallHat(a) ? 0.21 : a.p.kind === 'cat' ? 0.34 : (a.f ? 0.25 : 0.32)); }
  function portrait(dt) {
    var cv = $('.qst-pt'), c = cv && cv.getContext('2d'), a = actor(sc.right); if (!c) return; RIM = ACC[sc.q.world] || ACC[1];
    if (!sc.back) { var b = sc.back = mk(224, 224), x = b.getContext('2d'), r = seedRnd(hash(sc.right)), i; x.fillStyle = '#8a5a34'; x.fillRect(0, 0, 224, 224); for (i = 0; i < 90; i++) stroke2(x, r() * 224, r() * 224, -0.5, 26 + r() * 40, 4 + r() * 9, ['#a8743c', '#74452a', '#c08a4a', '#5c3426'][i % 4]); }
    a.step(dt, ui.t); c.drawImage(sc.back, 0, 0); a.draw(c, 112, headY(a, 224), headS(a, 224), false, false, ui.t, calm());
  }
  // ================================================================== directing: the lines of a scene become shots for the shared stage (RB.storyLevels)
  // Rules (w4/STORY-SIMPLE.md): every scene opens and closes with a wide picture of the place, the rider small in it; at most two closer shots in a row,
  // then the talk goes on over a wide picture; nobody looks into the lens; one expression per shot and no shot only for a face.
  var PLACE = { kitchen: ['cucina', 'golden'], city: ['city', 'golden'], coast: ['coast', 'golden'], workshop: ['officina', 'golden'], cafe: ['cafe', 'dusk'], night: ['night', 'night'], cave: ['cave', 'dark'], hypogeum: ['hypogeum', 'dark'], sky: ['isole', 'day'], arca: ['arca', 'dark'], siege: ['assedio', 'dusk'], neon: ['futuro', 'night'], clock: ['orologio', 'dusk'] };
  var INDOOR = { cucina: 1, officina: 1, cafe: 1, hypogeum: 1, arca: 1, orologio: 1, cave: 1 };
  var MOOD = { warm: 'warm', tender: 'warm', sweet: 'warm', romantic: 'warm', poetic: 'warm', dignified: 'warm', sad: 'sad', poignant: 'sad', bittersweet: 'sad', eerie: 'eerie', tense: 'tense', triumph: 'triumph' };
  // what everybody does with the hands: pose at work, the thing beside them
  var WORK = {
    nonna: ['spoon', 'pot'], guze: ['wrench', 'engine'], carmnu: ['crossed', 'bottle'], gorga: ['hold', 'letter'], nina: ['point', 'photo'], nannu: ['behind', 'photo'], salvu: ['crossed', 'helmet'], bice: ['think', 'book'], gatto: ['idle', 'fish'],
    toni: ['hold', 'cup'], rita: ['hips', 'fish'], marju: ['behind', 'lantern'], censu: ['hold', 'lantern'], nottola: ['phone', 'radio'], wistin: ['point', 'bone'], pawlinu: ['reach', 'rope'], leli: ['behind', 'rope'], speranza: ['phone', 'radio'],
    lola: ['wrench', 'bolt'], berto: ['scared', 'rope'], sette: ['salute', 'key'], b4: ['hold', 'flower'], doppio: ['think', 'book'], marija: ['hold', 'watch'], rider: ['idle', 'helmet'], voce: ['idle', 'shell']
  };
  var HANDY = { letter: 1, photo: 1, book: 1, cup: 1, lantern: 1, bone: 1, rope: 1, bolt: 1, key: 1, flower: 1, watch: 1 }, GROUND = { crate: 1, shell: 1 };      // what fits into a hand; what stands on the ground
  var TALKPOSE = { angry: 'fist', scared: 'scared', shocked: 'up', laugh: 'hips', proud: 'hips', sad: 'behind', cry: 'heart', love: 'heart', worried: 'pray', thinking: 'think', determined: 'fist', confused: 'shrug', sly: 'crossed', deadpan: 'crossed', happy: 'hips', tired: 'behind', wink: 'point' };
  // the listener: one calm answer of the face to what the speaker shows
  var LISTEN = { sad: 'worried', angry: 'worried', scared: 'worried', worried: 'worried', happy: 'happy', laugh: 'happy', love: 'happy' };

  // the people of the quests on the stage; Nonna, Ġużè, the cat and the rider are the ones of the main story
  function hex6(c) { return '#' + rgb(c).map(function (v) { return ('0' + Math.round(clamp(v, 0, 255)).toString(16)).slice(-2); }).join(''); }
  function folk() {
    var r = {}, FEM = { gorga: 1, nina: 1, bice: 1, rita: 1, speranza: 1, lola: 1, marija: 1 }, HAT = { tophat: 'cap', beanie: 'bandana' }, k;
    for (k in CAST) {
      if (k === 'nonna' || k === 'guze' || k === 'gatto' || k === 'rider') continue; var p = person(k), o;
      if (p.metal) o = { base: 'poliziotto', skin: '#86b8a4', hairStyle: 'bald', hat: 'none', beard: 'none', glasses: 'none', outfit: 'armor', top: p.top, bottom: '#33584c', accent: '#ffd24a', metal: 1, glow: '#7dffcf', tall: 0.72, build: 1.05, age: 0 };
      else if (p.kind === 'toy') o = { base: 'poliziotto', skin: '#f0d3b8', hair: '#2a1408', hairStyle: 'short', beard: 'moustache', hat: 'tophat', glasses: 'none', outfit: 'uniform', top: p.top, bottom: '#26345a', accent: '#f0c23a', tall: 0.7, build: 0.85, age: 0 };
      else if (p.kind === 'voice') o = { base: 'radio' };
      else if (p.kind === 'rider') o = { base: 'rider', top: '#4a4470', accent: '#8a6ad8', skin: '#cdb6c4' };
      else o = { base: 'ragazzo', skin: p.skin, hair: p.hair, hairStyle: p.hairStyle, beard: p.beard || 'none', hat: p.hat ? (HAT[p.hat] || p.hat) : 'none', glasses: p.glasses === 'dark' ? 'round' : (p.glasses || 'none'), outfit: p.outfit, top: p.top, bottom: hex6(dark(p.top, 0.45)), accent: p.accent === '#fff' ? '#f4ecda' : p.accent, age: p.age, build: p.child ? 0.86 : (p.build || 1), tall: p.child ? 0.68 : (FEM[k] ? 0.95 : 1.02), scar: p.scar || 0, scarf: 0, fem: FEM[k] || 0, lash: FEM[k] || 0 };
      o.name = p.name; o.col = hex6(lit(p.accent && p.accent !== '#fff' ? p.accent : (p.top || '#b08a5c'), 0.35)); ['hatCol', 'iris', 'bigMoustache', 'ear'].forEach(function (f) { if (p[f] !== undefined) o[f] = p[f]; }); r[k] = o;
    }
    return r;
  }

  // ---- the big pictures, by hand: first (the place, very wide), mid (coming back with what was asked for), last (what is different now); set / talk / end = [set, time] of a part
  function ex(a, b) { for (var k in b || {}) a[k] = b[k]; return a; }
  function W(why, chars, props, o) { return ex({ type: 'wide', size: 'ws', move: 'static', d: 2.6, why: why, chars: chars, props: props || [] }, o); }
  function V(why, set, time, o) { return ex({ type: 'wide', size: 'ews', move: 'pan', d: 3.4, set: set, time: time, why: why, chars: [], props: [B(-0.75, -0.2)] }, o); }
  function B(x, to, o) { return ex({ id: 'bike', x: x, y: 0, go: { x: to }, rider: true }, o); }
  function P(id, x, look, pose, expr, o) { return ex({ id: id, x: x, look: look, pose: pose || 'idle', expr: expr || 'neutral' }, o); }
  function O(id, x, o) { return ex({ id: id, x: x, y: 0 }, o); }
  function H(id, by, o) { return ex(/^(photo|letter|rope)$/.test(id) ? { id: id, by: by, s: 0.76 } : { id: id, by: by }, o); }                      // somebody holds it
  var PICTURES = {
    brodo: { first: V('the road to Sliema', 'strada', 'golden'), mid: V('into Valletta with the stew', 'city', 'golden', { angle: 'high', move: 'crane' }), last: W('soup for one more', [P('rider', -0.45, 'nonna', 'hold', 'happy'), P('nonna', 0.35, 'rider', 'spoon', 'happy')], [O('pot', 0, { y: 0.16 }), O('cup', -0.12, { y: 0.16 }), O('cup', 0.11, { y: 0.16 })]) },
    lettere: { first: V('letters in the wind over the bay', 'coast', 'golden', { angle: 'low', props: [B(-0.75, -0.3), O('letter', 0.1, { y: 0.3, s: 0.6, go: { x: 0.6, y: 0.5 } }), O('letter', 0.3, { y: 0.14, s: 0.5, go: { x: 0.8, y: 0.3 } })] }), mid: V('back along the cliffs', 'cliffs', 'golden', { move: 'static' }), last: W('somebody came for him', [P('gorga', -0.05, 'ragazzo', 'letter', 'happy'), P('ragazzo', 0.4, 'gorga', 'wave', 'happy'), P('rider', -0.55, 'right', 'idle', 'happy')], [O('suitcase', 0.6)], { time: 'dusk' }) },
    foto: { first: V('Mdina on its hill', 'desert', 'golden', { move: 'push' }), mid: V('through the silent city', 'city', 'golden', { angle: 'low', move: 'static' }), last: W('he hears the sea', [P('nina', 0.02, 'right', 'point', 'happy'), P('nannu', 0.3, 'right', 'behind', 'happy'), P('rider', -0.6, 'right', 'idle', 'happy')], [O('bench', 0.5)], { set: 'coast', time: 'golden', move: 'pull', d: 3.2 }) },
    record: { first: V('the fast road to Mosta', 'strada', 'golden', { angle: 'ground', move: 'track', weather: 'dust', props: [B(-0.85, 0.5)], d: 3 }), mid: V('faster than the old record', 'desert', 'golden', { angle: 'low', move: 'static', weather: 'dust', props: [B(-0.8, 0.6)] }), end: ['cliffs', 'golden'], last: W('three riders over the sea', [P('rider', -0.5, 'right', 'hips', 'happy'), P('guze', 0.05, 'salvu', 'idle', 'happy'), P('salvu', 0.4, 'guze', 'hips', 'happy')], [O('bike', -0.75)], { move: 'pull' }) },
    gatto: { first: V('Rabat at night', 'night', 'night', { props: [B(-0.8, -0.35, { light: true })] }), mid: V('one lamp in the catacombs', 'cave', 'dark', { chars: [P('rider', -0.2, 'right', 'hold')], props: [H('lantern', 'rider'), O('pawprints', 0.1), O('pawprints', 0.35)], move: 'push' }), last: W('he walks home', [P('rider', -0.6, 'gatto', 'idle', 'happy'), { id: 'gatto', x: -0.05, look: 'right', expr: 'happy' }, P('bice', 0.42, 'gatto', 'hips', 'happy')], [O('fish', 0.15)]) },
    spettacolo: { first: V('an empty beach', 'coast', 'golden'), mid: V('the jump in front of the sun', 'coast', 'golden', { angle: 'low', move: 'static', props: [B(0, 0.6, { y: 0.2, go: { x: 0.6, y: 0.4 } })], d: 3 }), last: W('a full terrace by the sea', [P('rider', -0.4, 'toni', 'hold', 'happy'), P('toni', 0.25, 'rider', 'hold', 'happy'), P('rita', 0.62, 'left', 'idle', 'happy')], [O('bench', -0.08), H('cup', 'rider'), H('cup', 'toni')], { set: 'coast', time: 'dusk', move: 'pull' }) },
    faro: { first: V('the harbour of Marsaxlokk', 'harbour', 'golden', { move: 'crane', angle: 'high' }), last: W('forty lights by the sea', [P('rita', 0.1, 'marju', 'heart', 'happy'), P('marju', 0.38, 'rita', 'heart', 'happy'), P('rider', -0.62, 'right', 'behind', 'happy')], [O('candle', -0.35), O('candle', -0.15), O('candle', 0.24), O('candle', 0.6), O('candle', 0.75)], { time: 'night', move: 'pull', d: 3.2 }) },
    lampada: { set: ['mine', 'dark'], first: V('a man in front of the old tunnel', 'mine', 'golden', { size: 'ws', chars: [P('censu', 0.36, 'left', 'hold', 'sad'), P('rider', -0.5, 'censu', 'idle', 'neutral', { enter: 'left' })], props: [H('lantern', 'censu')], move: 'push' }), last: W('out into the light', [P('rider', -0.35, 'right', 'point', 'happy'), P('censu', 0.05, 'right', 'idle', 'happy')], [O('hut', 0.62), O('bread', 0.42, { y: 0.14 })], { set: 'strada', time: 'dawn', move: 'pull', d: 3.2 }) },
    coro: { first: V('a cave as high as a church', 'cave', 'dark', { chars: [P('nottola', 0.3, 'up', 'hold', 'happy')], props: [B(-0.8, -0.35, { light: true })], angle: 'low', move: 'tiltup' }), last: W('the roof sings', [P('rider', -0.3, 'up', 'behind', 'happy'), P('nottola', 0.25, 'up', 'behind', 'happy')], [O('radio', 0, { y: 0.1 })], { size: 'ews', move: 'pull', d: 3.2 }) },
    osso: { first: V('the hall of the elephant', 'cave', 'golden', { land: 'ghar_dalam', chars: [P('wistin', 0.02, 'right', 'point', 'worried')], props: [B(-0.85, -0.45, { light: true })], move: 'push' }), last: W('the right number of bones', [P('rider', -0.5, 'wistin', 'hips', 'happy'), P('wistin', -0.05, 'right', 'point', 'happy')], [O('sign', 0.24)], { land: 'ghar_dalam', time: 'golden' }) },
    eco: { first: V('very small under the earth', 'hypogeum', 'dark', { chars: [P('rider', -0.3, 'right', 'hold', 'scared')], props: [H('lantern', 'rider')], angle: 'low', move: 'push' }), mid: V('back in the painted hall', 'hypogeum', 'dark', { chars: [P('rider', -0.45, 'right', 'hold', 'neutral')], props: [H('lantern', 'rider')], move: 'static' }), last: V('the hall keeps a word', 'hypogeum', 'dark', { chars: [P('rider', -0.55, 'right', 'wave', 'happy')], props: [O('shell', 0.15)], move: 'pull' }) },
    aquilone: { first: V('a city in the sky on a string', 'isole', 'day', { chars: [P('pawlinu', 0.3, 'up', 'reach', 'determined')], props: [B(-0.8, -0.3)], move: 'crane', angle: 'low' }), last: W('time to play again', [P('rider', -0.45, 'pawlinu', 'idle', 'happy'), P('pawlinu', 0.05, 'up', 'reach', 'happy'), P('leli', 0.42, 'pawlinu', 'behind', 'happy')], [], { move: 'pull', d: 3 }) },
    meteo: { set: ['storm', 'storm'], end: ['coast', 'golden'], first: V('a wall of rain', 'storm', 'storm', { weather: 'rain', props: [B(-0.85, -0.1, { light: true })], move: 'push' }), last: W('after the storm', [P('rider', -0.35, 'speranza', 'idle', 'happy'), P('speranza', 0.25, 'rider', 'wave', 'happy')], [O('bike', -0.65)], { set: 'coast', time: 'golden', move: 'pull' }) },
    medaglia: { set: ['desert', 'dusk'], first: V('an old plane on the empty runway', 'desert', 'dusk', { weather: 'dust', chars: [P('lola', 0.12, 'right', 'wrench')], props: [B(-0.85, -0.35), O('plane', 0.4, { s: 6 })] }), last: W('half the village claps', [P('rider', -0.55, 'lola', 'salute', 'happy'), P('lola', -0.1, 'right', 'heart', 'happy'), P('nina', 0.3, 'lola', 'up', 'happy'), P('toni', 0.5, 'lola', 'up', 'happy'), P('rita', 0.72, 'lola', 'up', 'happy')], [], { set: 'desert', time: 'golden', move: 'pull', d: 3.2 }) },
    disertore: { first: V('the ship above the clouds', 'cielo', 'day', { vista: 'ark', props: [], chars: [P('rider', -0.6, 'up', 'idle')], angle: 'low', move: 'push' }), end: ['coast', 'dawn'], last: W('solid ground', [P('rider', -0.5, 'berto', 'idle', 'happy'), P('berto', 0.05, 'right', 'up', 'happy')], [O('anchor', 0.6, { s: 1.8 })], { move: 'pull', d: 3 }) },
    pane: { first: V('1565, the fort in the evening', 'assedio', 'dusk', { chars: [P('sette', 0.3, 'left', 'salute')], move: 'push' }), last: W('breakfast for two armies', [P('rider', -0.5, 'sette', 'hold', 'happy'), P('sette', 0.15, 'rider', 'hold', 'happy')], [H('bread', 'rider'), H('bread', 'sette')], { time: 'dawn', move: 'pull' }) },
    basilico: { set: ['serra', 'night'], first: V('the year 3000', 'futuro', 'night', { props: [B(-0.85, 0, { light: true })], move: 'pan' }), last: W('green again', [P('rider', -0.55, 'b4', 'idle', 'happy'), P('nonna', -0.12, 'b4', 'spoon', 'happy'), P('b4', 0.3, 'nonna', 'hold', 'happy')], [O('flowerpot', 0.1), O('flowerpot', 0.52), O('flowerpot', 0.7)]) },
    doppio: { set: ['city', 'dusk'], first: V('a clock that stands still, and two of you', 'city', 'golden', { vista: 'clock', titleAt: 'left', move: 'push' }), last: W('one of you goes to the sea', [P('rider', -0.45, 'doppio', 'wave', 'happy'), P('doppio', 0.35, 'rider', 'wave', 'happy')], [O('suitcase', 0.55)], { set: 'coast', time: 'golden', move: 'pull', d: 3 }) },
    minuto: { set: ['city', 'dusk'], first: V('nobody at the bus stop', 'city', 'dusk', { chars: [P('marija', 0.35, 'right', 'behind', 'sad')], props: [B(-0.85, -0.3), O('bench', 0.5)], move: 'pull' }), mid: V('six pieces under the great clock', 'city', 'dusk', { colossus: 'clock', move: 'static' }), last: W('right on time', [P('rider', -0.45, 'marija', 'idle', 'happy'), P('marija', 0.2, 'rider', 'hold', 'happy')], [O('clock', -0.1, { y: 0.4 }), O('bench', 0.55)], { time: 'dawn', move: 'pull' }) },
    tavola: { first: V('Sliema in the evening', 'coast', 'golden', { move: 'crane', angle: 'high' }), talk: ['coast', 'dusk'], end: ['coast', 'night'], last: W('the longest table', [P('rider', -0.6, 'nonna', 'hold', 'happy'), P('guze', -0.3, 'nonna', 'up', 'happy'), P('nonna', 0.02, 'nina', 'hold', 'happy'), P('nina', 0.3, 'nonna', 'wave', 'happy'), P('carmnu', 0.58, 'nonna', 'hips', 'happy')], [O('pot', -0.14, { y: 0.16 }), O('bread', 0.16, { y: 0.16 }), O('candle', -0.45, { y: 0.16 }), O('candle', 0.44, { y: 0.16 }), O('lantern', -0.2, { y: 0.5 }), O('lantern', 0.2, { y: 0.52 })], { move: 'pull', d: 3.6 }) }
  };

  function moodOf(q) { return MOOD[q.tone] || 'funny'; }
  function placeOf(q, part, set) { var p = PICTURES[q.id] || {}, a = p[part === 'start' ? '' : part] || (set && set !== q.set ? null : p.set) || PLACE[set || q.set] || ['coast', 'golden']; return { set: a[0], time: a[1] }; }
  function answerLine(l, o) { return ['rider', o.e || 'neutral', o.t.it, o.t.de, o.t.es]; }                    // (a chosen answer, if a quest ever asks again)

  // lines → shots. part: 'start' | 'talk' | 'end' | 'bit' (one line before a riddle)
  function direct(q, part, lines, set) {
    var pl = placeOf(q, part, set), pic = PICTURES[q.id] || {}, out = [], last = '', prev = '', n = 0, near = 0, cast = [], room = INDOOR[pl.set] || pl.set === 'mine' || pl.set === 'serra', at = q.stages.map(function (s) { return !!s.scene && s.scene[0] === lines[0]; }).indexOf(true), next = q.stages[part === 'start' ? 0 : at + 1];
    (function walk(ls) { ls.forEach(function (l) { if (Array.isArray(l)) { if (l[0] !== 'rider' && cast.indexOf(l[0]) < 0) cast.push(l[0]); } else if (l.o) l.o.forEach(function (o) { walk(o.then || []); }); }); })(lines);
    var main = cast[0] || q.giver;
    function side(id) { return id === 'rider' ? -1 : (cast.indexOf(id) > 0 && cast.length > 1 ? 1 : 0.6); }
    function toward(a, b) { return side(a) < side(b) ? 1 : -1; }                      // +1: looks to the right
    function work(id) { return WORK[id] || ['idle', 'crate']; }
    // the thing somebody works with is in the hands of its owner, or it lies on a table or a wall: never between two people in the air
    function thing(id, cs, x, far) {
      var t = work(id)[1], who = cs.filter(function (p) { return p.id === id; })[0]; if (!HANDY[t]) return [O(t, x, far ? { y: GROUND[t] ? 0 : 0.16 } : { front: 1 })];
      if (!who) return []; who.pose = 'hold'; return [H(t, id)];
    }
    function add(list, s) { s.set = s.set || pl.set; s.time = s.time || pl.time; list.push(s); last = s.type; near = s.type === 'wide' ? 0 : near + 1; }
    function shots(ls, list) {
      ls.forEach(function (l) {
        if (l.choice) {
          add(list, { type: 'choice', id: 'q_' + l.choice, who: l.who, expr: 'worried', line: l.q, why: 'the rider decides', options: l.o.map(function (o) { var t = [], keep = last, kp = prev, s = {}; s['q_' + l.choice] = o.v; prev = l.who; last = 'two'; near = 0; shots([answerLine(l, o)].concat(o.then || []), t); last = keep; prev = kp; return { t: o.t, set: s, silent: true, then: t }; }) });
          prev = 'rider'; return;
        }
        var who = l[0], e = l[1], o = l[5] || {}, line = L3(l[2], l[3], l[4]), mine = who === 'rider', other = o.to || (mine ? (prev && prev !== 'rider' ? prev : main) : 'rider'), dir = toward(who, other), hear = LISTEN[e] || 'neutral', s, type;
        if (who === 'voce') type = n % 4 === 3 && near < 2 ? 'thing' : 'hall';
        else if (other === 'voce' && near >= 2) type = 'hall';                          // (the echo has no body)
        else if (near >= 2) type = 'far';                                              // after two closer shots the place comes back, the talk goes on
        else if (o.p) type = 'insert';
        else if (o.c || (other === 'voce' && last !== 'close')) type = 'close';
        else if (other === 'voce') type = 'medium';
        else type = last === 'two' ? (n % 2 && work(who)[0] !== 'idle' ? 'medium' : 'over') : 'two';
        if (type === 'hall') s = { type: 'wide', size: 'ews', angle: n % 2 ? 'low' : 'high', move: n % 2 ? 'push' : 'static', chars: [P('rider', [-0.5, -0.15, -0.35][n % 3], 'right', 'hold', mine ? e : hear)], props: [H('lantern', 'rider')], why: 'a voice fills the hall' };
        else if (type === 'thing') s = { type: 'wide', size: 'ws', vista: 'cathedral', time: 'day', move: 'push', chars: [], props: [O('shell', 0, { s: 2.6 })], why: 'the echo lives in here: a shell in the only light' };
        else if (type === 'insert') s = { type: 'insert', size: 'ecu', frame: 'insert', move: 'static', prop: o.p, hand: who === 'gatto' ? null : who, label: o.lab, why: 'the thing they talk about' };
        else if (type === 'close') s = { type: 'close', size: 'cu', move: 'push', chars: [{ id: who, x: -0.2 * dir, look: dir > 0 ? 'right' : 'left', expr: e, pose: 'idle' }], why: 'the sentence that counts' };
        else if (type === 'over') s = { type: 'over', size: 'mcu', frame: 'ots', move: 'static', over: other, pose: TALKPOSE[e], why: 'past the listener' };
        else if (type === 'medium') s = { type: 'medium', size: 'ms', frame: 'single', move: 'static', chars: [{ id: who, x: -0.36 * dir, look: dir > 0 ? 'right' : 'left', pose: work(who)[0], expr: e }], why: 'hands at work' }, s.props = mine ? [] : thing(who, s.chars, 0.06 * dir);
        else {
          var far = type === 'far', gap = far ? 0.24 : 0.46, a = P(who, -gap * dir, other, TALKPOSE[e] || (n % 2 ? 'idle' : work(who)[0]), e), b = P(other, gap * dir, who, other === 'rider' ? 'idle' : work(other)[0], hear), t3 = !mine && other !== 'rider', cs = dir > 0 ? [a, b] : [b, a];
          if (t3) { a.x = who === main ? 0.02 : 0.62; b.x = 0.62; if (who !== main) { a.x = other === main ? 0.62 : 0.02; b.x = other === main ? 0.02 : 0.62; } cs = [P('rider', -0.62, who, 'behind', hear)].concat(a.x < b.x ? [a, b] : [b, a]); }
          s = far ? { type: 'wide', size: 'ws', move: n % 2 ? 'push' : 'static', angle: n % 3 ? 'eye' : 'low', chars: cs, props: thing(main, cs, t3 ? 0.34 : 0.5, 1).concat(room ? [] : [O('bike', t3 ? -0.85 : -0.6)]), why: 'two small people in a big place' }
            : { type: t3 ? 'medium' : 'two', size: t3 ? 'ms' : 'mcu', frame: t3 ? 'three' : 'two', move: 'static', chars: cs, props: t3 || n % 2 ? [] : thing(main, cs, 0), why: 'face to face' };
          if (!far && !t3 && s.props[0] && s.props[0].by) s.size = 'ms';               // hands and the thing in them stay in the picture
        }
        s.who = who; s.expr = e; s.line = line; add(list, s); n++; prev = who;
      });
    }
    if (part === 'start') add(out, ex({}, pic.first)); else if (part !== 'bit') add(out, part === 'talk' && pic.mid ? ex({}, pic.mid) : arrive());
    shots(lines, out);
    if (part === 'end') add(out, ex({}, pic.last)); else if (part !== 'bit') add(out, leave());
    return out;
    function people(x) { return cast.filter(function (id) { return id !== 'voce'; }).slice(0, 2).map(function (id, i) { return P(id, x + i * 0.3, 'left', work(id)[0]); }); }
    function arrive() {
      if (main === 'voce') return ex({}, pic.mid);
      var cs = people(0.3); return W('the rider comes back', cs.concat(room ? [P('rider', -0.6, 'right', 'idle', 'neutral', { enter: 'left' })] : []), thing(main, cs, 0.1, 1).concat(room ? [] : [B(-0.9, -0.45)]), { size: room ? 'ws' : 'ews', d: 2.8 });
    }
    function leave() {                                                               // onto the road (always to the right), or the next step together
      if (isRide(next)) return V('the road ahead', room ? (pic.first || {}).set || 'strada' : pl.set, room ? (pic.first || {}).time || 'golden' : pl.time, { chars: room ? [] : people(-0.75), props: [B(-0.3, 0.9, pl.time === 'dark' || pl.time === 'night' ? { light: true } : null)], move: 'static', d: 2.8 });
      var cs = people(0.3); return W('they go on together', main === 'voce' ? [P('rider', -0.4, 'right', 'hold')] : cs.concat([P('rider', -0.35, main, 'idle')]), main === 'voce' ? [H('lantern', 'rider')] : thing(main, cs, 0, 1), { d: 2.2 });
    }
  }
  function sceneOf(q, part, lines, set) { var pl = placeOf(q, part, set); return { id: 'quest_' + q.id, title: part === 'start' ? q.title : null, set: pl.set, time: pl.time, tone: moodOf(q), cast: folk(), shots: direct(q, part, lines, set) }; }

  // ================================================================== talking on the map
  var fin = null;     // what happens when the talk is over (back to the log or close)
  function leave() { var f = ui.from; if (f === 'log') { ui.from = null; showLog(); } else close(); }
  function talk(id, done) {
    var q = BY[id], st = state(id); if (!q || st === 'done' || st === null || st === 'locked') return false;
    if (typeof done === 'function') ui.done = done;
    if (st === 'new') {
      if (onCount() >= MAX_ON) { toast(L3('Hai già tre missioni. Finiscine una!', 'Du hast schon drei Quests. Bring erst eine zu Ende!', 'Ya tienes tres misiones. ¡Termina una!')); if (!ui.open) ui.done = null; return false; }
      play({ q: q, lines: q.start, part: 'start' }, function () { offer(q); }); return true;
    }
    go(id); return true;
  }
  function go(id) {
    var q = BY[id], o = qs().on[id], st = stageOf(id); if (!o) { leave(); return; }
    if (st.type === 'end') { play({ q: q, lines: q.end, part: 'end' }, function () { reward(q, complete(id)); }); return; }
    if (st.type === 'talk') { play({ q: q, lines: st.scene, set: st.set, part: 'talk' }, function () { advance(id, true); step(id); }); return; }
    if (st.type === 'quiz' || st.type === 'clue') { game(id, st); return; }
    card(id);
  }
  // after a stage on foot: the next one starts at once if it is on foot too
  function step(id) { var st = stageOf(id); if (st && isRide(st)) card(id); else go(id); }

  function panel(html, cls) { if (!DOC || !show('talk')) return false; $('.qst-box').className = 'qst-box card full ' + (cls || ''); $('.qst-box').innerHTML = html; drawEmo(); lift(); return true; }
  function still(q, who, expr) {   // the place without people, the person as a small portrait at the card
    if (!DOC || !show('talk')) return; sc = { q: q, act: {}, right: who, mode: 'still' };
    actor(who).set(expr || 'neutral'); $('.qst-tt').innerHTML = '<i>' + ico(q.icon) + '</i>' + esc(M(q.title)); ui.el.setAttribute('aria-label', M(q.title)); loop();
  }
  function btn(a, t, cls, id) { return '<button class="btn btn-sm ' + (cls || 'btn-metal') + '" data-qst="' + a + '"' + (id ? ' data-id="' + id + '"' : '') + '>' + pairHTML(t, 'span') + '</button>'; }
  function offer(q) {
    if (!DOC) { API.accept(q.id); return; }
    still(q, q.giver, 'happy'); var st = null, i; for (i = 0; i < q.stages.length && !st; i++) if (!q.stages[i]['if']) st = q.stages[i];
    panel('<div class="qst-name">' + esc(M(L3('Nuova missione', 'Neue Quest', 'Nueva misión'))) + '</div><div class="qst-line">' + pairHTML(fill(st.text, goalN(st, 0)), 'p') + '</div><div class="qst-row">' + btn('later', L3('Più tardi', 'Später', 'Más tarde'), 'btn-metal') + btn('accept', L3('Va bene, ci sto!', 'Gut, bin dabei!', '¡Vale, me apunto!'), 'btn-fire', q.id) + '</div>'); focusOn('[data-qst="accept"]');
  }
  function card(id) {
    if (!DOC) return; var q = BY[id], st = stageOf(id), d = st.level && level(st.level); still(q, st.who || q.giver, 'determined');
    panel('<div class="qst-name">' + esc(M(L3('Adesso', 'Jetzt', 'Ahora'))) + '</div><div class="qst-line">' + pairHTML(goalText(id, st), 'p') + '</div><div class="qst-row">' + btn('leave', L3('Alla mappa', 'Zur Karte', 'Al mapa'), 'btn-metal') + (d ? btn('ride', L3('In sella!', 'Aufsitzen!', '¡En marcha!'), 'btn-fire', id) : '') + '</div>'); focusOn(d ? '[data-qst="ride"]' : '[data-qst="leave"]');
  }
  function reward(q, r) {
    if (!DOC || !r) return; still(q, q.giver, 'love'); sfx('win');
    panel('<div class="qst-name">' + esc(M(L3('Storia finita', 'Geschichte zu Ende', 'Historia terminada'))) + '</div><div class="qst-keep">' + emo(r.keep.i) + '<div>' + pairHTML(r.keep.name, 'b') + '<p>' + esc(M(r.keep.text)) + '</p></div></div><div class="qst-win"><span>⚙ +' + r.scrap + '</span><span>+' + r.xp + ' XP</span></div><div class="qst-row">' + btn('leave', L3('Grazie!', 'Danke!', '¡Gracias!'), 'btn-fire') + '</div>', 'win'); focusOn('[data-qst="leave"]');
  }

  // ------------------------------------------------------------------ questions on foot
  function quizNeed(st, t) { return Math.max(0, st.need - Math.floor(t / 2)); }
  function shuffled(n) { var a = [], i, j, x; for (i = 0; i < n; i++) a.push(i); for (i = n - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function question(topic) { for (var i = 0; i < 40; i++) { var q = null; try { q = RB.italian.nextQuestion({ topic: i < 25 ? topic : undefined }); } catch (e) { log(e); } if (q && q.opts && q.opts.length > 1 && q.a >= 0) return q; } return null; }
  var G = null;
  function game(id, st) {
    G = { id: id, st: st, i: 0, ok: 0, q: null, locked: false };
    if (!DOC) {
      if (st.type === 'clue') { advance(id, true); step(id); return; }
      G.ok = API.quiz ? API.quiz(st) : st.n; endQuiz(); return;
    }
    if (st.type === 'clue' && st.intro) play({ q: BY[id], lines: [st.intro] }, begin); else begin();
    function begin() { still(BY[id], st.who || BY[id].giver, 'thinking'); st.type === 'clue' ? clue() : quiz(); }
  }
  function clue() {
    var it = G.st.items[G.i]; if (!it) { sfx('win'); advance(G.id, true); step(G.id); return; }
    G.locked = false; G.order = shuffled(it.o.length); actor(sc.right).set('thinking'); var p = T(it.q);
    panel('<div class="qst-name">' + esc(M(L3('Indizio', 'Hinweis', 'Pista'))) + ' ' + (G.i + 1) + '/' + G.st.items.length + '</div><div class="qst-line"><p>' + esc(p.main) + '</p>' + (p.help ? '<p class="qst-help hid">' + esc(p.help) + '</p>' : '') + '</div><div class="qst-opts">' + G.order.map(function (k) { var o = T(it.o[k]); return '<button class="btn btn-metal qst-opt" data-qst="ans" data-i="' + k + '"><span>' + esc(o.main) + '</span>' + (o.help ? '<span class="qst-help hid">' + esc(o.help) + '</span>' : '') + '</button>'; }).join('') + '</div><div class="qst-row">' + btn('help', L3('Aiuto', 'Hilfe', 'Ayuda'), 'btn-metal') + '</div>', 'ask'); say(it.q); focusOn('.qst-opt');
  }
  function quiz() {
    if (G.i >= G.st.n) { endQuiz(); return; }
    G.q = question(G.st.topic); G.locked = false; if (!G.q) { G.ok = G.st.n; endQuiz(); return; }
    actor(sc.right).set('thinking'); var q = G.q;
    panel('<div class="qst-name">' + (G.i + 1) + '/' + G.st.n + ' · ✔ ' + G.ok + '</div><div class="qst-line">' + (q.prompt ? '<p>' + esc(q.prompt) + '</p>' : '') + '<p class="' + (q.prompt ? 'qst-ask' : '') + '">' + esc(q.ask || '') + '</p><p class="qst-help">' + esc(q.sub || '') + '</p></div><div class="qst-opts two">' + q.opts.map(function (o, k) { return '<button class="btn btn-metal qst-opt" data-qst="ans" data-i="' + k + '"><span>' + esc(typeof o === 'object' ? (o.main || o.it) : o) + '</span></button>'; }).join('') + '</div>', 'ask'); if (q.speak) try { RB.italian.speak(q.speak, null, { lang: q.speakLang }); } catch (e) { } focusOn('.qst-opt');
  }
  function answer(k, b) {
    if (!G || G.locked) return; var a = actor(sc.right), g = G;
    if (G.st.type === 'clue') {
      var it = G.st.items[G.i]; if (k === 0) { G.locked = true; b.classList.add('ok'); a.set('happy'); sfx('correct'); setTimeout(function () { if (G === g && ui.open) { g.i++; clue(); } }, 900); }
      else { b.classList.add('no'); b.disabled = true; a.set(it.re[1]); sfx('wrong'); var l = $('.qst-line'); l.innerHTML = '<p>' + esc(M(it.q)) + '</p><p class="qst-re">' + esc(M(CAST[it.re[0]].name)) + ': ' + esc(M(L3(it.re[2], it.re[3], it.re[4]))) + '</p>'; lift(); }
      return;
    }
    G.locked = true; var ok = k === G.q.a, os = ui.el.querySelectorAll('.qst-opt'); if (os[G.q.a]) os[G.q.a].classList.add('ok'); if (!ok) b.classList.add('no'); if (ok) G.ok++; a.set(ok ? 'happy' : 'worried'); sfx(ok ? 'correct' : 'wrong');
    try { RB.italian.answer(G.q, ok); } catch (e) { log(e); }
    setTimeout(function () { if (G === g && ui.open) { g.i++; quiz(); } }, ok ? 900 : 1900);
  }
  function endQuiz() {
    var id = G.id, o = qs().on[id], need = quizNeed(G.st, o.t), ok = G.ok >= need; if (ok) { sfx('win'); advance(id, true); step(id); return; }
    o.t++; persist(); if (!DOC) return; actor(sc.right).set('sad');
    panel('<div class="qst-name">' + G.ok + '/' + G.st.n + '</div><div class="qst-line">' + pairHTML(L3('Quasi! Ne servono ' + quizNeed(G.st, o.t) + '. Riproviamo?', 'Fast! Du brauchst ' + quizNeed(G.st, o.t) + '. Noch mal?', '¡Casi! Hacen falta ' + quizNeed(G.st, o.t) + '. ¿Otra vez?'), 'p') + '</div><div class="qst-row">' + btn('leave', L3('Più tardi', 'Später', 'Más tarde')) + btn('again', L3('Riprova', 'Noch mal', 'Otra vez'), 'btn-fire') + '</div>'); focusOn('[data-qst="again"]');
  }

  // ================================================================== the log
  var tab = 'on';
  function face(id) { return '<canvas class="qst-face" width="112" height="112" data-who="' + id + '"></canvas>'; }
  var kept = {};      // one painted head per person for the log; making one costs far more than drawing it
  function drawFaces() {
    Array.prototype.forEach.call(ui.el.querySelectorAll('canvas.qst-face'), function (cv) {
      try {
        var c = cv.getContext('2d'), id = cv.getAttribute('data-who'), a, i, r2 = seedRnd(hash(id)); if (!c) return;
        a = kept[id]; if (!a) { a = kept[id] = new Actor(id); a.set('happy'); for (i = 0; i < 24; i++) a.step(0.05, i * 0.05); a.nextBlink = 1; }
        c.fillStyle = '#c98846'; c.fillRect(0, 0, 112, 112); for (i = 0; i < 60; i++) stroke2(c, r2() * 112, r2() * 112, -0.5, 14 + r2() * 20, 2 + r2() * 5, ['#e0a45c', '#a8643a', '#f0c07a', '#7a4038'][i % 4]);
        a.draw(c, 56, headY(a, 112), headS(a, 112), false, false, 0, true);
      } catch (e) { log(e); }
    });
  }
  function lists() { var r = { on: [], fresh: [], locked: [], done: [] }; Q.forEach(function (q) { var s = state(q.id); if (s === 'on') r.on.push(q); else if (s === 'new') r.fresh.push(q); else if (s === 'done') r.done.push(q); else if (s === 'locked') r.locked.push(q); }); return r; }
  function placeName(id) { var d = level(id); return d ? (d.name || L3(id, id, id)) : L3('', '', ''); }
  function row(q, kind) {
    var s = qs(), h = '<article class="qst-q ' + kind + '">' + face(q.giver) + '<div class="qst-b"><h3>' + ico(q.icon) + ' ' + esc(M(q.title)) + '</h3>' + (T(q.title).help ? '<span class="qst-help">' + esc(T(q.title).help) + '</span>' : '');
    if (kind === 'new') return h + '<p class="qst-w">' + esc(M(q.want)) + '</p><span class="qst-help">' + esc(T(q.want).help) + '</span><div class="qst-row">' + btn('talk', L3('Ascolta', 'Anhören', 'Escuchar'), 'btn-fire', q.id) + '</div></div></article>';
    if (kind === 'done') return h + '<div class="qst-keep">' + emo(q.keep.i) + '<div>' + pairHTML(q.keep.name, 'b') + '<p>' + esc(M(q.keep.text)) + '</p></div></div></div></article>';
    var o = s.on[q.id], st = stageOf(q.id); h += '<ol>';
    q.stages.forEach(function (x, i) { if (i < o.stage && condOk(x['if'])) h += '<li class="ok">' + esc(M(fill(x.text, goalN(x, 0)))) + '</li>'; });
    h += '<li class="now">' + pairHTML(goalText(q.id, st), 'b') + (o.t && isRide(st) && !st.n ? '<em>' + esc(M(L3('Più facile dopo ogni tentativo', 'Wird mit jedem Versuch leichter', 'Más fácil con cada intento'))) + '</em>' : '') + '</li></ol><div class="qst-row">';
    h += (isRide(st) ? (st.level ? btn('ride', L3('In sella!', 'Aufsitzen!', '¡En marcha!'), 'btn-fire', q.id) : '') : btn('talk', L3('Parla', 'Reden', 'Hablar'), 'btn-fire', q.id)) + btn('track', s.track === q.id ? L3('Seguita ✔', 'Verfolgt ✔', 'Seguida ✔') : L3('Segui', 'Verfolgen', 'Seguir'), 'btn-cyan', q.id);
    return h + (ui.ask === q.id ? btn('drop!', L3('Davvero?', 'Wirklich?', '¿Seguro?'), 'btn-danger', q.id) : btn('drop', L3('Lascia', 'Aufgeben', 'Dejar'), 'btn-metal qst-min', q.id)) + '</div></div></article>';
  }
  function showLog() {
    if (!show('log')) return false; sc = null; G = null; hush(); if (ui.raf && root.cancelAnimationFrame) { root.cancelAnimationFrame(ui.raf); ui.raf = 0; }
    var r = lists(), T3 = [['on', L3('Attive', 'Aktiv', 'Activas'), r.on.length + '/' + MAX_ON], ['new', L3('Nuove', 'Neu', 'Nuevas'), r.fresh.length], ['done', L3('Ricordi', 'Andenken', 'Recuerdos'), r.done.length + '/' + (Q.filter(exists).length)]], b = '';
    if (tab === 'on') b = r.on.map(function (q) { return row(q, 'on'); }).join('') || '<div class="qst-none">' + pairHTML(r.fresh.length ? L3('Nessuna missione attiva. Qualcuno ti aspetta!', 'Keine aktive Quest. Jemand wartet auf dich!', 'Ninguna misión activa. ¡Alguien te espera!') : L3('Guida ancora un po\': poi qualcuno ti chiamerà.', 'Fahr noch ein Stück: Dann ruft dich jemand.', 'Conduce un poco más: luego te llamará alguien.'), 'p') + (r.fresh.length ? btn('tab', L3('Guarda le nuove', 'Neue ansehen', 'Ver las nuevas'), 'btn-fire', 'new') : '') + '</div>';
    if (tab === 'new') b = r.fresh.map(function (q) { return row(q, 'new'); }).join('') + r.locked.slice(0, 3).map(function (q) { return '<article class="qst-q locked"><div class="qst-face q">?</div><div class="qst-b"><h3>???</h3><p class="qst-w">' + esc(M(q.hidden ? L3('Aiuta ancora un po\' di gente.', 'Hilf noch ein paar Leuten.', 'Ayuda a más gente.') : L3('Continua il viaggio.', 'Fahr weiter.', 'Sigue el viaje.'))) + '</p></div></article>'; }).join('');
    if (tab === 'done') b = r.done.map(function (q) { return row(q, 'done'); }).join('') || '<div class="qst-none">' + pairHTML(L3('Qui arrivano i ricordi delle storie finite.', 'Hier landen die Andenken beendeter Geschichten.', 'Aquí llegan los recuerdos de las historias terminadas.'), 'p') + '</div>';
    ui.el.setAttribute('aria-label', M(L3('Missioni', 'Quests', 'Misiones')));
    $('.qst-log').innerHTML = '<header><button class="btn btn-metal qst-x" data-qst="close" aria-label="' + esc(M(L3('Chiudi', 'Schließen', 'Cerrar'))) + '">✕</button><div>' + pairHTML(L3('Storie di Malta', 'Geschichten aus Malta', 'Historias de Malta'), 'h2') + '</div></header><nav>' + T3.map(function (x) { return '<button class="qst-tab' + (tab === x[0] ? ' on' : '') + '" data-qst="tab" data-id="' + x[0] + '"' + (tab === x[0] ? ' aria-current="true"' : '') + '>' + esc(M(x[1])) + ' <i>' + x[2] + '</i></button>'; }).join('') + '</nav><div class="qst-list">' + b + '</div>';
    drawFaces(); drawEmo(); return true;
  }
  function open(done) {
    if (!build() || ui.open) return false; ui.done = typeof done === 'function' ? done : null; ui.ask = null; var r = lists(); tab = r.on.length || !r.fresh.length ? 'on' : 'new'; sfx('cardflip'); showLog(); focusOn('.qst-tab.on'); return true;
  }
  function act(a, b) {
    var id = b && b.getAttribute('data-id'), i = b ? +b.getAttribute('data-i') : 0;
    if (a !== 'drop' && a !== 'drop!') ui.ask = null;
    if (a === 'opt') { if (sc && sc.ch) choose(i); }
    else if (a === 'ans') answer(i, b);
    else if (a === 'help') { ui.el.classList.toggle('helped'); }
    else if (a === 'again') { sfx('click'); game(G.id, G.st); }
    else if (a === 'accept') { sfx('pickup'); if (API.accept(id)) step(id); else leave(); }
    else if (a === 'later' || a === 'leave') { sfx('click'); leave(); }
    else if (a === 'ride') { var st = stageOf(id), lv = st && st.level; track(id); sfx('click'); close(function () { if (lv && RB.game && RB.game.go) RB.game.go('briefing', { levelId: lv }); }); }
    else if (a === 'close') { sfx('click'); close(); }
    else if (a === 'tab') { tab = id; sfx('click'); showLog(); focusOn('.qst-tab.on'); }
    else if (a === 'talk') { ui.from = 'log'; if (!talk(id)) { ui.from = null; showLog(); } }
    else if (a === 'track') { track(qs().track === id ? null : id); sfx('click'); showLog(); focusOn('[data-qst="track"][data-id="' + id + '"]'); }
    else if (a === 'drop') { ui.ask = id; showLog(); focusOn('[data-qst="drop!"]'); }
    else if (a === 'drop!') { drop(id); ui.ask = null; showLog(); }
  }
  if (root.addEventListener) root.addEventListener('keydown', function (e) {
    if (!ui.open || ui.scene) return;   // during a scene the keys belong to the stage
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    e._rbUI = true; if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else if (e.stopPropagation) e.stopPropagation();
    var c = e.code, prevent = function () { if (e.preventDefault) e.preventDefault(); };
    if (c === 'Escape') { prevent(); if (ui.view === 'log') close(); else if (sc && !sc.ch && !(G && G.locked)) leave(); return; }
    var bs = Array.prototype.filter.call(ui.el.querySelectorAll(ui.view === 'log' ? '.qst-log button' : '.qst-box button'), function (x) { return !x.disabled; }), k = bs.indexOf(DOC.activeElement), dg = /^(?:Digit|Numpad)([1-9])$/.exec(c);
    if (dg && ui.view === 'talk') { var os = ui.el.querySelectorAll('.qst-opt'); if (os[dg[1] - 1] && !os[dg[1] - 1].disabled && !e.repeat) { prevent(); os[dg[1] - 1].click(); } return; }
    if (c === 'Enter' || c === 'Space' || c === 'NumpadEnter') { prevent(); if (k >= 0 && !e.repeat) bs[k].click(); return; }
    if ((c === 'Tab' || /^Arrow/.test(c)) && bs.length) { prevent(); k = (k + ((c === 'Tab' ? e.shiftKey : (c === 'ArrowLeft' || c === 'ArrowUp')) ? -1 : 1) + bs.length) % bs.length; bs[k].focus(); if (bs[k].scrollIntoView) bs[k].scrollIntoView({ block: 'nearest' }); }
  }, true);

  // ================================================================== a finished quest as a film (cinema)
  // the scenes with the decisions the player made, as plain spoken lines; reads the save, never writes it
  function filmParts(id) {
    var q = BY[id], out = []; if (!q) return out;
    function told(lines) {
      var r = []; expand(lines).forEach(function (l) {
        if (!l.choice) { r.push(l); return; }
        var o = l.o.filter(function (x) { return x.v === flag(l.choice); })[0] || l.o[0]; var m = r.filter(function (x) { return x[0] === l.who; }).pop(); r.push([l.who, 'worried', l.q.it, l.q.de, l.q.es], answerLine({ e: l.e || (m && m[1]) }, o)); r = r.concat(told(o.then));
      }); return r;
    }
    out.push({ set: q.set, part: 'start', lines: told(q.start) }); q.stages.forEach(function (s) { if (s.type === 'talk' && condOk(s['if'])) out.push({ set: s.set || q.set, part: 'talk', lines: told(s.scene) }); }); out.push({ set: q.set, part: 'end', lines: told(q.end) });
    return out.filter(function (p) { return p.lines.length; });
  }
  // one scene out of the whole quest: every part keeps its place and light
  function filmScene(id) {
    var q = BY[id], r = null; if (!q) return null;
    filmParts(id).forEach(function (p) { var s = sceneOf(q, p.part, p.lines, p.set); if (!r) r = s; else r.shots = r.shots.concat(s.shots); }); return r;
  }
  // film(id, {canvas, onLine, silent, keepScore}) → the session of RB.storyLevels.film (cinema screen); film(id, done) → full screen, done() at the end
  function film(id, o) {
    var S = RB.storyLevels, sn; if (!DOC || !S || state(id) !== 'done' || !(sn = filmScene(id))) return o && o.canvas ? null : false;
    if (o && o.canvas) return S.film ? S.film(sn, o) : null;
    return !ui.open && !!(S.playScene && S.playScene(sn, function () { if (typeof o === 'function') o(); }, { replay: true }));
  }
  function filmSeconds(id) { var S = RB.storyLevels; return S && S.filmSeconds ? S.filmSeconds(filmScene(id)) : 0; }
  function filmPrepare(id, cv) { var S = RB.storyLevels; return !!(S && S.filmPrepare && S.filmPrepare(filmScene(id), cv)); }

  // ================================================================== map markers
  var MAX_MARK = 3;
  function markers(view) {
    // at most three per world and one per place: the tracked quest, then running ones, then new ones; the log lists the rest
    var w = VIEW[view] || +view || 0, out = [], s = qs(), at = {}, per = {}, max = onCount() >= MAX_ON;
    function rank(q) { return s.track === q.id ? 0 : (state(q.id) === 'on' ? 1 : 2); }
    Q.map(function (q, i) { return { q: q, r: rank(q) * 100 + i }; }).sort(function (a, b) { return a.r - b.r; }).map(function (e) { return e.q; }).forEach(function (q) {
      var k = state(q.id), st, lv; if (k !== 'new' && k !== 'on') return; if (k === 'new' && max) return;
      if (k === 'on') { st = stageOf(q.id); if (isRide(st) && !st.level) return; lv = st.level || st.at || q.at; } else lv = q.at;
      var d = level(lv); if (!d || !d.mapPos || (w && (d.world || 1) !== w)) return;
      var dw = d.world || 1; if (at[lv] || (per[dw] || 0) >= MAX_MARK) return; at[lv] = 1; per[dw] = (per[dw] || 0) + 1; out.push({ id: q.id, x: clamp(d.mapPos.x + 3, 2, 98), y: clamp(d.mapPos.y - 5, 3, 97), state: k === 'new' ? 'new' : 'active', kind: k === 'new' ? 'new' : (isRide(st) ? 'ride' : 'talk'), icon: q.icon, title: q.title, target: lv, tracked: s.track === q.id });
    });
    return out;
  }

  // ================================================================== the line in the ride
  var tr = { el: null, t: 0, txt: '' };
  function hideTrack() { if (tr.el) { tr.el.style.display = 'none'; tr.txt = ''; } }
  function status(e, s) {
    var st = e.st, c = st.cond || {}, t = e.o.t, sm = s.sim.state, r;
    if (R.msgT > 0 && R.msgId === e.id) return R.msg;
    if (e.items) { var b = bits(e.gone) + '/' + st.n; if (e.near && Math.abs(sm.speed) > e.st.v) return L3('Piano! Frena! ' + b, 'Langsam! Bremsen! ' + b, '¡Despacio! ¡Frena! ' + b); if (e.near) return L3('Ferma qui… ' + b, 'Bleib hier … ' + b, 'Quieto aquí… ' + b); return L3('Trovati: ' + b, 'Gefunden: ' + b, 'Encontrados: ' + b); }
    if (st.type === 'count') { r = Math.min(st.n, e.o.n + (st.what === 'dodge' ? R.dodge : R.flips)) + '/' + st.n; return st.what === 'dodge' ? L3('Schivate perfette: ' + r, 'Perfekt ausgewichen: ' + r, 'Esquivas perfectas: ' + r) : L3('Salti mortali: ' + r, 'Saltos: ' + r, 'Mortales: ' + r); }
    if (c.hard != null) { r = R.hard + '/' + limit(c, 'hard', t); return L3('Atterraggi duri: ' + r, 'Harte Landungen: ' + r, 'Aterrizajes duros: ' + r); }
    if (c.killsMax != null) { r = int0(s.kills != null ? s.kills : (s.result && s.result.kills)) + '/' + limit(c, 'killsMax', t); return L3('Nemici: ' + r, 'Gegner: ' + r, 'Enemigos: ' + r); }
    if (c.time != null) { r = fmt(s.def.parTime * limit(c, 'time', t)); return L3('Tempo massimo: ' + r, 'Zeitlimit: ' + r, 'Tiempo máximo: ' + r); }
    if (c.hp != null) { r = Math.round(limit(c, 'hp', t) * 100); return L3('Integrità: almeno ' + r + ' %', 'Zustand: mindestens ' + r + ' %', 'Integridad: al menos ' + r + ' %'); }
    if (c.trick != null) { r = limit(c, 'trick', t); return L3('Punti acrobazia: ' + r, 'Trickpunkte: ' + r, 'Puntos de acrobacia: ' + r); }
    if (c.stars != null) { r = limit(c, 'stars', t); return L3('Stelle: ' + r, 'Sterne: ' + r, 'Estrellas: ' + r); }
    return L3('Arriva al traguardo', 'Fahr ins Ziel', 'Llega a la meta');
  }
  function showTrack(s, dt) {
    if (!DOC) return; tr.t -= dt || 0.016; if (tr.t > 0 && dt > 0) return; tr.t = 0.15;
    var host = DOC.getElementById('ui'); if (!host) return;
    if (!tr.el) { tr.el = DOC.createElement('div'); tr.el.className = 'qst-track'; }
    if (tr.el.parentNode !== host) host.appendChild(tr.el);
    var hud = host.querySelector('.hud-left'), bb = host.querySelector('.boss-bar'), busy = !hud || s.quiz || s.over || !s.level || (bb && root.getComputedStyle && root.getComputedStyle(bb).display !== 'none' && bb.classList.contains('on')) || (s.enemies && s.enemies.dodgeCue);
    if (busy) { tr.el.style.display = 'none'; tr.txt = ''; return; }
    var e = R.list[0], i; for (i = 0; i < R.list.length; i++) if (R.list[i].near || (R.msgT > 0 && R.msgId === R.list[i].id)) e = R.list[i];
    var p = T(status(e, s)), txt = '<i>' + ico(e.st.icon || BY[e.id].icon) + '</i><b>' + esc(p.main) + '</b>' + (p.help ? '<small>' + esc(p.help) + '</small>' : '');
    if (txt !== tr.txt) { tr.txt = txt; tr.el.innerHTML = txt; tr.el.className = 'qst-track' + (e.near ? ' near' : ''); var h = host.getBoundingClientRect(), r = hud.getBoundingClientRect(), mid2 = h.height > h.width && host.querySelector('.hud-center'); if (mid2) r = { left: r.left, bottom: Math.max(r.bottom, mid2.getBoundingClientRect().bottom) + 66 }; tr.el.style.left = Math.round(r.left - h.left) + 'px'; tr.el.style.top = Math.round(r.bottom - h.top + 4) + 'px'; }
    tr.el.style.display = '';
  }

  // ------------------------------------------------------------------ on the road: RB.quests.draw(ctx, v)
  var sprites = {};
  // the painting for a sign: own small ones (art-src/icon) and those of the story scenes (art-src/stage)
  var QPIC = { '📷': 'icon/camera', '🛟': 'icon/ring_buoy', '🔦': 'icon/torch', '🚏': 'icon/busstop', '📮': 'icon/stamp', '⏱️': 'icon/stopwatch', '📜': 'icon/scroll', '🔎': 'icon/lens', '🎪': 'icon/tent', '📼': 'icon/cassette', '👁️': 'icon/eye', '🧵': 'icon/thread', '🌦️': 'icon/weather', '🌾': 'icon/wheat', '🌿': 'icon/herb', '🪞': 'icon/mirror', '📄': 'icon/sheet', '🏖️': 'icon/postcard', '🏮': 'icon/festa', '🦇': 'icon/bat',
    '⏳': 'stage/hourglass', '✉️': 'stage/letter', '💍': 'stage/ring', '🦴': 'stage/bone', '🪁': 'stage/kite', '🐾': 'stage/paws', '🔩': 'stage/bolt', '🎖️': 'stage/medal', '🍽️': 'stage/plate_stew', '🍲': 'stage/kettle', '🧂': 'stage/salt', '🖼️': 'close/photo', '🎟️': 'stage/ticket', '🕯️': 'stage/candle', '🍖': 'stage/ham', '🌀': 'stage/spiral', '🐚': 'stage/shell', '☂️': 'stage/umbrella', '🍞': 'stage/bread', '🗝️': 'stage/key', '🌱': 'special/sprout', '🪴': 'stage/basil', '⌚': 'stage/watch' };
  function picId(ch) { var i = QPIC[ch]; return i && RB.artIndex && RB.artIndex[i] && RB.paint && RB.paint.art ? i : ''; }
  // 1 = painted, 0 = still on its way, -1 = there is none (then the sign is written)
  function putPic(c, ch, x, y, s) { var i = picId(ch), e, k; if (!i) return -1; e = RB.paint.art(i); if (e.failed) return -1; if (!e.ready) return 0; k = s / Math.max(e.w, e.h); c.imageSmoothingQuality = 'high'; c.drawImage(e.img, x - e.w * k / 2, y - e.h * k / 2, e.w * k, e.h * k); return 1; }
  function ico(ch) { var i = picId(ch); return i ? '<img class="qst-ic" alt="" src="' + RB.paint.artBase + RB.artIndex[i][0] + '?v=' + RB.artIndex[i][5] + '">' : ch; }
  // the pictures on the road of this level, for the list of the ride (RB.render.preload)
  function ridePics(id) { var on = qs().on, l = [], k, st; for (k in on) if (BY[k]) { st = stageOf(k); if (isRide(st) && (!st.level || st.level === id) && picId(st.icon)) l.push(picId(st.icon)); } return l; }
  function sprite(ch) { if (sprites[ch]) return sprites[ch]; var cv = mk(96, 96), c = cv.getContext('2d'), r = c ? putPic(c, ch, 48, 48, 90) : -1; if (r === 0) return null; if (r === 1) return (sprites[ch] = cv); if (c) { c.font = '68px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(ch, 48, 53); brush(cv, seedRnd(hash(ch) + 3), 10, true); } return (sprites[ch] = cv); }
  // things in scenes, on the shelf and on the road are painted over too
  function emo(ch) { return '<canvas class="qst-emo" width="192" height="192" data-e="' + esc(ch) + '"></canvas>'; }
  function drawEmo() { Array.prototype.forEach.call(ui.el.querySelectorAll('.qst-emo'), function (cv) { var c = cv.getContext('2d'); if (!c || cv._d) return; var ch = cv.getAttribute('data-e'), r = putPic(c, ch, 96, 96, 184); if (r === 0) { RB.paint.preload([picId(ch)], { max: 6, done: function (z) { if (z.ready || z.failed) drawEmo(); } }); return; } cv._d = 1; if (r === 1) return; c.font = '138px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 96, 106); brush(cv, seedRnd(hash(ch) + 5), 17, true); }); }
  // painted once: a wooden sign with the picture of the task, or a found thing on a dark disc with a light edge
  function road(kind, ch, on) {
    var k = kind + ch + (on ? 1 : 0); if (sprites[k]) return sprites[k]; var th = sprite(ch); if (!th) return null; var sg = kind === 'sign', cv = mk(sg ? 144 : 160, sg ? 240 : 160), c = cv.getContext('2d'); if (!c) return (sprites[k] = cv);
    c.save(); if (sg) { c.scale(60, 60); LX = 1; RIM = '#6fe0d8'; poly(c, [[1.08, 1.5], [1.34, 1.5], [1.38, 4], [1.04, 4]], '#6a4028', INK); poly(c, [[0.14, 0.2], [2.26, 0.1], [2.3, 1.84], [0.1, 1.78]], on ? '#a8d888' : '#e6c890', INK, { n: 26, dir: 0.05 }); }
    else { c.translate(80, 80); c.scale(75, 75); LX = 1; RIM = '#8ff4ff'; el(c, 0, 0, 0.96, 0.96, '#2f6f80', 0, INK); c.lineWidth = 0.07; el(c, 0, 0, 0.88, 0.88, null, 0, '#8ff4ff'); if (picId(ch)) { el(c, 0, 0, 0.8, 0.8, 'rgba(214,236,214,.34)'); el(c, -0.06, -0.08, 0.62, 0.62, 'rgba(255,246,214,.4)'); } }
    c.restore(); c.drawImage(th, sg ? 24 : 32, sg ? 13 : 32, 96, 96); return (sprites[k] = cv);
  }
  function draw(c, v) {
    if (!R || !v || !DOC) return; var i, j, e, it, t = v.clock || 0, p = v.ppm;
    for (i = 0; i < R.list.length; i++) {
      e = R.list[i]; if (!e.items) continue;
      for (j = 0; j < e.items.length; j++) {
        it = e.items[j]; var x = v.sx(it.x), y = v.sy(it.y), ph = e.st.type === 'photo'; if (x < -p * 7 || x > v.W + p * 7 || (it.got && it.a >= 1)) continue;
        c.save(); c.globalAlpha = it.got ? 1 - it.a : 1;
        if (ph) {
          var on = it.hold > 0; c.save(); c.translate(x, y - p * 0.06); c.scale(1, 0.13); c.lineWidth = p * 0.12; c.setLineDash([p * 0.5, p * 0.35]); c.lineDashOffset = -t * p * 0.6; c.strokeStyle = on ? '#9dff7a' : '#ffe48a'; c.beginPath(); c.arc(0, 0, p * 5.5, 0, TAU); c.stroke(); c.restore();
          var sn = road('sign', e.st.icon, on); if (sn) c.drawImage(sn, x - p * 0.96, y - p * 3.15, p * 1.92, p * 3.2);
          if (it.hold > 0 && !it.got) { c.strokeStyle = '#4fbf3a'; c.lineWidth = p * 0.12; c.beginPath(); c.arc(x, y - p * 2.45, p * 1.05, -PI / 2, -PI / 2 + TAU * Math.min(1, it.hold / 0.3)); c.stroke(); }
        } else {
          var yy = y - p * (1.35 + 0.16 * Math.sin(t * 2.6 + j) + (it.got ? it.a * 2 : 0)), r = p * 0.95, g = c.createRadialGradient(x, yy, r * 0.2, x, yy, r * 1.5); g.addColorStop(0, 'rgba(120,240,255,.75)'); g.addColorStop(1, 'rgba(120,240,255,0)'); c.fillStyle = g; c.fillRect(x - r * 1.5, yy - r * 1.5, r * 3, r * 3);
          el(c, x, y - p * 0.03, p * 0.55, p * 0.09, 'rgba(0,0,0,.28)'); var cn = road('coin', e.st.icon); if (cn) c.drawImage(cn, x - p * 0.8, yy - p * 0.8, p * 1.6, p * 1.6);
        }
        c.restore();
      }
    }
    if (R.flash > 0) { c.save(); c.globalAlpha = R.flash * 0.6; c.fillStyle = '#fff'; c.fillRect(0, 0, v.W, v.H); c.restore(); }
  }

  // ================================================================== API
  var API = RB.quests = {
    open: open, talk: talk, markers: markers, film: film, filmSeconds: filmSeconds, filmPrepare: filmPrepare, filmParts: filmParts, scene: function (id, part, i) { var q = BY[id], st = q && q.stages[i]; if (!q) return null; return part === 'talk' ? (st && st.scene ? sceneOf(q, 'talk', expand(st.scene), st.set) : null) : sceneOf(q, part || 'start', expand(q[part || 'start'])); }, rideStart: rideStart, ridePics: ridePics, update: update, draw: draw, accept: accept, drop: drop, track: track, normalize: normalize, list: Q, cast: CAST,
    state: state, stage: function (id) { var o = qs().on[id]; return o ? { stage: o.stage, n: o.n, t: o.t, def: stageOf(id), text: goalText(id, stageOf(id)) } : null; },
    doneCount: doneCount, playing: function () { return ui.open; }, close: function () { close(); },
    pick: null, quiz: null, _expr: Object.keys(EXP), _ride: function () { return R; }, _spots: safeSpots, _ui: ui, _sc: function () { return sc; }, _Actor: Actor, _set: paintSet
  };
  wire();
})();
