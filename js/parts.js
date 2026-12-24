/* parts.js — RB.parts: part catalogue (v2 "Massif"), loadout → physics Stats (with upgrades & wear),
 * compatibility, ratings, the Officina shop (buy / upgrade / repair, gated by RB.save.atOfficina) */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};

  // ------------------------------------------------------------------ slots
  var SLOTS = ['frame', 'motor', 'energy', 'tires', 'brakes', 'suspension', 'armor', 'weapon', 'extra'];
  var SLOT_INFO = {
    frame:      { id: 'frame',      name: { it: 'Telaio',      de: 'Rahmen',      es: 'Cuadro' } },
    motor:      { id: 'motor',      name: { it: 'Motore',      de: 'Motor',      es: 'Motor' } },
    energy:     { id: 'energy',     name: { it: 'Energia',     de: 'Energie',     es: 'Energía' } },
    tires:      { id: 'tires',      name: { it: 'Gomme',       de: 'Reifen',       es: 'Neumáticos' } },
    brakes:     { id: 'brakes',     name: { it: 'Freni',       de: 'Bremsen',       es: 'Frenos' } },
    suspension: { id: 'suspension', name: { it: 'Sospensioni', de: 'Federung', es: 'Suspensión' } },
    armor:      { id: 'armor',      name: { it: 'Corazza',     de: 'Panzerung',     es: 'Blindaje' } },
    weapon:     { id: 'weapon',     name: { it: 'Arma',        de: 'Waffe',        es: 'Arma' } },
    extra:      { id: 'extra',      name: { it: 'Extra',       de: 'Extra',       es: 'Extra' } }
  };

  var STARTER = {
    frame: 'frame_citybike', motor: 'motor_friction_dc', energy: 'energy_lead', tires: 'tires_old',
    brakes: 'brakes_left_only', suspension: 'susp_rigid', armor: 'armor_none', weapon: 'weapon_none', extra: 'extra_none'
  };

  var RIDER_MASS = 70;        // kg, rider + helmet + backpack full of pastizzi
  var MAX_UPGRADE = 20;       // v13 "Follia": levels 6..10 above the old maximum 5; v14 "Leggenda": 11..15; v16 "Eterno": 16..20
  var MAX_NORMAL = 5;
  var FOLLIA_FROM = 6;
  var FOLLIA_MAX = 10;
  var LEGGENDA_FROM = 11;
  var LEGGENDA_MAX = 15;
  var ETERNO_FROM = 16;
  var LEGG_HP = 8;            // every Leggenda / Eterno level also adds this much flat hp to a part that has hp
  var ETERNO_HP = 8, ETERNO_ARMOR_HP = 24;   // on top of LEGG_HP at levels 16..20 (armour gets the big share: its reduction is capped)
  var LEGG_SUSP_SOFT = 0.018; // … and to a suspension this much softer landings (0..1, physics)
  var LEGG_TIRE_SPEED = 0.12; // … and to a tyre this much top speed (m/s): it rolls faster, not only tougher
  // effect of an upgrade level: 1..5 as before, every Follia level counts double (10 → 15 normal steps),
  // every Leggenda and every Eterno level triple (15 → 30, 20 → 45 normal steps)
  function levelFactor(L) {
    L = L > 0 ? L : 0;
    if (L <= MAX_NORMAL) return L;
    if (L <= FOLLIA_MAX) return MAX_NORMAL + 2 * (L - MAX_NORMAL);
    return MAX_NORMAL + 2 * (FOLLIA_MAX - MAX_NORMAL) + 3 * (Math.min(L, MAX_UPGRADE) - FOLLIA_MAX);
  }
  function isFollia(L) { return L >= FOLLIA_FROM && L < LEGGENDA_FROM; }
  function isLeggenda(L) { return L >= LEGGENDA_FROM && L <= LEGGENDA_MAX; }
  function isEterno(L) { return L >= ETERNO_FROM; }
  var STEW_BASE = 5;          // Nonna cooks at most 5 stews (contract) — the stew pot adds room

  // Levels are referenced by their position (1..30) because levels.js orders them by geography;
  // `unlockLevel` (a level id, as in v1) is resolved lazily from RB.levels.list (see unlockLevelId).
  var V1_LEVEL_IDS = ['sliema', 'valletta', 'mdina', 'dingli', 'marsaxlokk', 'blue_grotto', 'hagar_qim', 'ta_qali',
    'golden_bay', 'mosta', 'anchor_bay', 'victoria', 'dwejra', 'comino', 'grand_harbour'];
  var LEVEL_COUNT = 30;
  var W2_COUNT = 15;          // positions 31..45 = world 2 ("Malta di Sotto")
  // positions 46..60 = world 3 ("Malta nel Cielo"); fallback ids while levels.js has no RB.levels.world3 yet
  var W3_LEVEL_IDS = ['bastioni_volanti', 'mdina_sospesa', 'finestra_azzurra', 'gru_del_porto', 'nido_gabbiere',
    'fronte_temporale', 'pioggia_ta_qali', 'occhio_ciclone', 'hal_far_cielo', 'cielo_1940',
    'arca_ponte', 'arca_torrette', 'arca_motori', 'arca_hangar', 'cuore_arca'];
  var W3_COUNT = 15;
  // positions 61..75 = world 4 ("Malta nel Tempo"); fallback ids while levels.js has no RB.levels.world4 yet
  var W4_LEVEL_IDS = ['sant_elmo_1565', 'accampamento_marsa', 'birgu_1565', 'catena_porto', 'torre_assedio',
    'sliema_3000', 'autostrada_magnetica', 'serra_robot', 'gozo_cupola', 'cucina_3000',
    'due_orologi', 'sala_ingranaggi', 'clessidra', 'ora_zero', 'cuore_tempo'];

  // `acc` = German accusative (for "Besiege …"); names match enemies.js / ui.js
  var BOSSES = {
    boss_pescatore: { level: 5,  name: { it: 'il Pescatore Pazzo',          de: 'der verrückte Fischer',          es: 'el Pescador Loco' },    acc: 'den verrückten Fischer' },
    boss_rottame:   { level: 10, name: { it: 'il Re dei Rottami',           de: 'der Schrottkönig',           es: 'el Rey de la Chatarra' },         acc: 'den Schrottkönig' },
    boss_cavaliere: { level: 15, name: { it: 'il Cavaliere Nero',           de: 'der Schwarze Ritter',           es: 'el Caballero Negro' },      acc: 'den Schwarzen Ritter' },
    boss_tempesta:  { level: 20, name: { it: 'la Strega della Tempesta',    de: 'die Sturmhexe',    es: 'la Bruja de la Tormenta' },            acc: 'die Sturmhexe' },
    boss_gigante:   { level: 25, name: { it: 'il Gigante di Ġgantija',      de: 'der Riese von Ġgantija',      es: 'el Gigante de Ġgantija' },   acc: 'den Riesen von Ġgantija' },
    boss_aaron:     { level: 4, bonus: 'scuola_guida', name: { it: 'Aaron, l\'istruttore di guida', de: 'Aaron, der Fahrlehrer', es: 'Aaron, el instructor de autoescuela' }, acc: 'Aaron, den Fahrlehrer' },
    boss_corsaro:   { level: 30, name: { it: 'il Gran Corsaro',             de: 'der Große Korsar', es: 'el Gran Corsario' },  acc: 'den Großen Korsaren' },
    // v13: world 2 ("Malta di Sotto") bosses — their trophies are world-2 parts
    boss_treno:     { level: 35, name: { it: 'il Treno Fantasma',           de: 'der Geisterzug', es: 'el Tren Fantasma' },     acc: 'den Geisterzug' },
    boss_elefante:  { level: 40, name: { it: 'l\'Elefante di Ferro',        de: 'der Eiserne Elefant', es: 'el Elefante de Hierro' }, acc: 'den Eisernen Elefanten' },
    boss_regina:    { level: 45, name: { it: 'la Regina della Ruggine',     de: 'die Rostkönigin', es: 'la Reina del Óxido' }, acc: 'die Rostkönigin' },
    // v14: world 3 ("Malta nel Cielo") bosses — their trophies are world-3 parts
    boss_gabbiere:   { level: 50, name: { it: 'il Gabbiere dell\'Arca',     de: 'der Ausguck der Arche', es: 'el Vigía del Arca' },    acc: 'den Ausguck der Arche' },
    boss_gladiatori: { level: 55, name: { it: 'Fede, Speranza e Carità',     de: 'Glaube, Hoffnung und Liebe', es: 'Fe, Esperanza y Caridad' }, acc: 'Glaube, Hoffnung und Liebe' },
    boss_ammiraglio: { level: 60, name: { it: 'l\'Ammiraglio dell\'Arca',   de: 'der Admiral der Arche', es: 'el Almirante del Arca' }, acc: 'den Admiral der Arche' },
    // v16: world 4 ("Malta nel Tempo") bosses — their trophies are world-4 parts
    boss_basilisco:  { level: 65, name: { it: 'il Basilisco d\'Assedio',    de: 'der Belagerungs-Basilisk', es: 'el Basilisco de Asedio' }, acc: 'den Belagerungs-Basilisken' },
    boss_nonna3000:  { level: 70, name: { it: 'Nonna 3000',                 de: 'Nonna 3000', es: 'Nonna 3000' }, acc: 'Nonna 3000' },
    boss_orologiaio: { level: 75, name: { it: 'l\'Orologiaio del Diavolo',  de: 'der Uhrmacher des Teufels', es: 'el Relojero del Diablo' }, acc: 'den Uhrmacher des Teufels' }
  };
  // Francesco teaches the language the player is learning, so his name is read at the moment of use, not at load
  var FRANCESCO = {
    it: { it: 'Francesco, il prof d\'italiano', de: 'Francesco, der Italienischlehrer', es: 'Francesco, el profesor de italiano' },
    de: { it: 'Francesco, il prof di tedesco', de: 'Francesco, der Deutschlehrer', es: 'Francesco, el profesor de alemán' },
    es: { it: 'Francesco, il prof di spagnolo', de: 'Francesco, der Spanischlehrer', es: 'Francesco, el profesor de español' }
  };
  function francescoName() {
    var l = RB.save && RB.save.settings && RB.save.settings.learn;
    return FRANCESCO[l === 'de' || l === 'es' ? l : 'it'];
  }
  BOSSES.boss_francesco = { level: 20, bonus: 'aula_francesco' };
  Object.defineProperty(BOSSES.boss_francesco, 'name', { enumerable: true, get: francescoName });
  Object.defineProperty(BOSSES.boss_francesco, 'acc', { enumerable: true, get: function () { return francescoName().de.replace(', der ', ', den '); } });

  /*
   * part fields: id, slot, tier 1..6, price, unlockAt (level position 1..30 or null), unlockBoss (boss type or
   *   undefined), name{it,de}, desc{it,de}, stats, visual{kind,color}; derived: unlockLevel (getter → level id),
   *   maxUpgrade (0..5).
   * part.stats keys (all optional):
   *   additive numbers   : mass, power, topSpeed, grip, brake, energyMax, hpMax, airControl, wheelRadius, armorReduce
   *   frame only         : powerMul (× total power), awd (true → "awdCapable" motors become 'awd')
   *   motor only         : energyUse (base units/s), fuel 'battery'|'petrol', drive 'front'|'rear', sound, awdCapable
   *   energy only        : energyType 'battery'|'petrol'|'hybrid', useMul (× energyUse)
   *   brakes only        : brakeFrontOnly
   *   suspension only    : suspStiffness, suspDamping, suspTravel (set, not added)
   *   weapon only        : weapon {kind, dmg, rate, range, energy}
   *   extra              : stewSlots (+stew capacity), stewHeal (× heal of a stew)
   *   any                : extras [..], boost {force,max,regen}
   */
  var LIST = [
    // =============================================================== FRAMES
    {
      id: 'frame_citybike', slot: 'frame', tier: 1, price: 0, unlockAt: null,
      name: { it: 'La bici da città verde oliva', de: 'Das olivgrüne Stadtrad', es: 'La bici de ciudad verde oliva' },
      desc: { it: 'La tua vecchia bici: verde oliva, un po\' arrugginita, con il portapacchi. Non è veloce, ma è tua.',
              de: 'Dein altes Rad: olivgrün, etwas rostig, mit Gepäckträger. Nicht schnell, aber deins.',
              es: 'Tu vieja bici: verde oliva, un poco oxidada, con portaequipajes. No es rápida, pero es tuya.' },
      stats: { mass: 16, hpMax: 70, airControl: 25, wheelRadius: 0.35, powerMul: 1.0 },
      visual: { kind: 'citybike_olive', color: '#6f7f4f' }
    },
    {
      id: 'frame_bmx', slot: 'frame', tier: 2, price: 50, unlockAt: 2,
      name: { it: 'La BMX arrugginita', de: 'Das rostige BMX', es: 'La BMX oxidada' },
      desc: { it: 'Leggera e agile, più robusta della bici da città. Per i primi salti va benissimo.',
              de: 'Leicht und wendig, robuster als das Stadtrad. Für die ersten Sprünge genau richtig.',
              es: 'Ligera y ágil, más robusta que la bici de ciudad. Para los primeros saltos va de maravilla.' },
      stats: { mass: 14, hpMax: 72, airControl: 27, wheelRadius: 0.35, topSpeed: 0.3, powerMul: 1.03 },
      visual: { kind: 'bmx_rust', color: '#a4532b' }
    },
    {
      id: 'frame_chopper', slot: 'frame', tier: 3, price: 110, unlockAt: 5,
      name: { it: 'Il chopper di rottami', de: 'Der Schrott-Chopper', es: 'La chopper de chatarra' },
      desc: { it: 'Saldato con tre lavatrici e un vecchio cancello. Lungo, robusto e con le borse per l\'energia.',
              de: 'Geschweißt aus drei Waschmaschinen und einem alten Tor. Lang, robust und mit Taschen für Energie.',
              es: 'Soldada con tres lavadoras y una verja vieja. Larga, robusta y con alforjas para la energía.' },
      stats: { mass: 22, hpMax: 95, airControl: 28, wheelRadius: 0.36, topSpeed: 1, energyMax: 10, powerMul: 1.08, armorReduce: 0.03 },
      visual: { kind: 'chopper_scrap', color: '#8c8f96' }
    },
    {
      id: 'frame_raider', slot: 'frame', tier: 3, price: 170, unlockAt: 9,
      name: { it: 'Il telaio da predone', de: 'Der Plünderer-Rahmen', es: 'El cuadro de saqueador' },
      desc: { it: 'Rubato a un predone che dormiva: tubi saldati, punte dappertutto e un teschio di capra sul manubrio. Fa paura anche a te.',
              de: 'Einem schlafenden Plünderer geklaut: geschweißte Rohre, überall Stacheln und ein Ziegenschädel am Lenker. Macht sogar dir Angst.',
              es: 'Robado a un saqueador que dormía: tubos soldados, pinchos por todas partes y una calavera de cabra en el manillar. Te da miedo hasta a ti.' },
      stats: { mass: 25, hpMax: 108, airControl: 34, wheelRadius: 0.37, topSpeed: 1.6, energyMax: 10, powerMul: 1.14, armorReduce: 0.04 },
      visual: { kind: 'raider_frame', color: '#7a3b22' }
    },
    {
      id: 'frame_moto', slot: 'frame', tier: 4, price: 190, unlockAt: 12,
      name: { it: 'Il telaio da moto', de: 'Der Motorradrahmen', es: 'El cuadro de moto' },
      desc: { it: 'Un vero telaio da motocross. Regge motori forti e atterraggi duri.',
              de: 'Ein echter Motocross-Rahmen. Hält starke Motoren und harte Landungen aus.',
              es: 'Un auténtico cuadro de motocross. Aguanta motores fuertes y aterrizajes duros.' },
      stats: { mass: 28, hpMax: 115, airControl: 38, wheelRadius: 0.38, topSpeed: 2, energyMax: 10, powerMul: 1.15, armorReduce: 0.04 },
      visual: { kind: 'moto_frame', color: '#c2402a' }
    },
    {
      id: 'frame_bmx_festa', slot: 'frame', tier: 4, price: 150, unlockAt: 14,
      name: { it: 'La BMX della festa', de: 'Das Dorffest-BMX', es: 'La BMX de la fiesta' },
      desc: { it: 'Dipinta con i colori della festa del paese e rinforzata con i tubi delle luminarie. Più forte del chopper e fatta per i salti mortali.',
              de: 'In den Farben des Dorffests bemalt und mit den Rohren der Festbeleuchtung verstärkt. Stärker als der Chopper und für Saltos gemacht.',
              es: 'Pintada con los colores de la fiesta del pueblo y reforzada con los tubos de las luces. Más fuerte que la chopper y hecha para los mortales.' },
      stats: { mass: 21, hpMax: 100, airControl: 31, wheelRadius: 0.36, topSpeed: 1.25, energyMax: 10, powerMul: 1.12, armorReduce: 0.03 },
      geo: 'festa_geo',
      visual: { kind: 'bmx_rust', color: '#e2368a' }
    },
    {
      id: 'frame_knight', slot: 'frame', tier: 5, price: 200, unlockAt: 15, unlockBoss: 'boss_cavaliere',
      name: { it: 'Il destriero del Cavaliere Nero', de: 'Das Ross des Schwarzen Ritters', es: 'El corcel del Caballero Negro' },
      desc: { it: 'Trofeo! Il telaio corazzato del Cavaliere Nero, con la croce di Malta sullo scudo. Ora è tuo: trattalo con rispetto.',
              de: 'Trophäe! Der gepanzerte Rahmen des Schwarzen Ritters, mit dem Malteserkreuz auf dem Schild. Jetzt gehört er dir: Behandle ihn mit Respekt.',
              es: '¡Trofeo! El cuadro blindado del Caballero Negro, con la cruz de Malta en el escudo. Ahora es tuyo: trátalo con respeto.' },
      stats: { mass: 30, hpMax: 138, airControl: 40, wheelRadius: 0.39, topSpeed: 2.1, energyMax: 15, powerMul: 1.2, armorReduce: 0.08 },
      visual: { kind: 'knight_frame', color: '#23232b' }
    },
    {
      id: 'frame_rally', slot: 'frame', tier: 5, price: 240, unlockAt: 18,
      name: { it: 'Il telaio da rally', de: 'Der Rallye-Rahmen', es: 'El cuadro de rally' },
      desc: { it: 'Un telaio da rally del deserto, saldato in un hangar di Ħal Far. Veloce, stabile e pieno di adesivi.',
              de: 'Ein Wüstenrallye-Rahmen, in einem Hangar in Ħal Far geschweißt. Schnell, stabil und voller Aufkleber.',
              es: 'Un cuadro de rally del desierto, soldado en un hangar de Ħal Far. Rápido, estable y lleno de pegatinas.' },
      stats: { mass: 30, hpMax: 142, airControl: 48, wheelRadius: 0.4, topSpeed: 2.5, energyMax: 20, powerMul: 1.22, armorReduce: 0.08 },
      geo: 'rally_geo',
      visual: { kind: 'moto_frame', color: '#e6c229' }
    },
    {
      id: 'frame_warrig', slot: 'frame', tier: 5, price: 290, unlockAt: 22,
      name: { it: 'Il Mostro del Deserto', de: 'Das Wüstenmonster', es: 'El Monstruo del Desierto' },
      desc: { it: 'Un carro da guerra su due ruote, con trazione integrale e un serbatoio in più. I Corsari hanno paura!',
              de: 'Ein Kriegswagen auf zwei Rädern, mit Allradantrieb und Extratank. Die Korsaren haben Angst!',
              es: 'Un carro de guerra sobre dos ruedas, con tracción total y un depósito extra. ¡Los Corsarios tienen miedo!' },
      stats: { mass: 34, hpMax: 150, airControl: 50, wheelRadius: 0.41, topSpeed: 3, energyMax: 30, grip: 0.05,
               powerMul: 1.3, awd: true, armorReduce: 0.08 },
      visual: { kind: 'warrig_frame', color: '#5b5248' }
    },
    {
      id: 'frame_corsaro', slot: 'frame', tier: 6, price: 380, unlockAt: 30, unlockBoss: 'boss_corsaro',
      name: { it: 'Il carro del Gran Corsaro', de: 'Der Kriegswagen des Großen Korsaren', es: 'El carro del Gran Corsario' },
      desc: { it: 'Trofeo finale! Un pezzo del convoglio del Gran Corsaro, ridotto a due ruote (più o meno). Enorme, corazzato, a trazione integrale. Adesso il re della strada sei tu.',
              de: 'Finale Trophäe! Ein Stück vom Konvoi des Großen Korsaren, auf zwei Räder geschrumpft (mehr oder weniger). Riesig, gepanzert, Allradantrieb. Jetzt bist du der König der Straße.',
              es: '¡Trofeo final! Un trozo del convoy del Gran Corsario, reducido a dos ruedas (más o menos). Enorme, blindado, con tracción total. Ahora el rey de la carretera eres tú.' },
      stats: { mass: 36, hpMax: 190, airControl: 56, wheelRadius: 0.43, topSpeed: 3.5, energyMax: 40, grip: 0.08,
               powerMul: 1.38, awd: true, armorReduce: 0.12 },
      visual: { kind: 'corsaro_rig', color: '#3b2a1e' }
    },

    // =============================================================== MOTORS
    {
      id: 'motor_friction_dc', slot: 'motor', tier: 1, price: 0, unlockAt: null,
      name: { it: 'Il motore a rullo', de: 'Der Reibrollenmotor', es: 'El motor de rodillo' },
      desc: { it: 'Un piccolo motore nero che spinge la gomma davanti. Fatto in casa, con tanto nastro adesivo.',
              de: 'Ein kleiner schwarzer Motor, der den Vorderreifen antreibt. Selbstgebaut, mit viel Klebeband.',
              es: 'Un pequeño motor negro que empuja la rueda delantera. Casero, con mucha cinta adhesiva.' },
      stats: { mass: 3, power: 28, topSpeed: 7, energyUse: 1.6, fuel: 'battery', drive: 'front', sound: 'electric_weak' },
      visual: { kind: 'friction_dc', color: '#1c1c1c' }
    },
    {
      id: 'motor_hub', slot: 'motor', tier: 1, price: 35, unlockAt: 1,
      name: { it: 'Il motore nel mozzo', de: 'Der Nabenmotor', es: 'El motor de buje' },
      desc: { it: 'Un motore elettrico dentro la ruota davanti. Niente più gomma che slitta!',
              de: 'Ein Elektromotor in der Vorderradnabe. Kein rutschender Reifen mehr!',
              es: 'Un motor eléctrico dentro de la rueda delantera. ¡Se acabó la goma que patina!' },
      stats: { mass: 5, power: 44, topSpeed: 10.5, energyUse: 1.45, fuel: 'battery', drive: 'front', sound: 'electric' },
      visual: { kind: 'hub_electric', color: '#2b2f36' }
    },
    {
      id: 'motor_gokart', slot: 'motor', tier: 2, price: 80, unlockAt: 3,
      name: { it: 'Il motore elettrico da go-kart', de: 'Der Elektro-Gokart-Motor', es: 'El motor eléctrico de kart' },
      desc: { it: 'Un blocco blu da go-kart con la catena alla ruota dietro. Finalmente la trazione posteriore!',
              de: 'Ein blauer Gokart-Motorblock mit Kette zum Hinterrad. Endlich Hinterradantrieb!',
              es: 'Un bloque azul de kart con la cadena en la rueda trasera. ¡Por fin tracción trasera!' },
      stats: { mass: 9, power: 72, topSpeed: 14.5, energyUse: 1.9, airControl: 2, fuel: 'battery', drive: 'rear', sound: 'electric' },
      visual: { kind: 'gokart_electric', color: '#1f6fd1' }
    },
    {
      id: 'motor_twostroke', slot: 'motor', tier: 3, price: 130, unlockAt: 5,
      name: { it: 'Il motore a due tempi', de: 'Der Zweitaktmotor', es: 'El motor de dos tiempos' },
      desc: { it: 'Fa un rumore terribile e puzza di benzina. Ma va forte! Ha bisogno di benzina.',
              de: 'Macht einen schrecklichen Lärm und stinkt nach Benzin. Aber er ist schnell! Braucht Benzin.',
              es: 'Hace un ruido terrible y apesta a gasolina. ¡Pero corre! Necesita gasolina.' },
      stats: { mass: 12, power: 100, topSpeed: 19, energyUse: 2.2, airControl: 4, fuel: 'petrol', drive: 'rear', sound: 'twostroke' },
      visual: { kind: 'twostroke', color: '#c9ced6' }
    },
    {
      id: 'motor_brushless', slot: 'motor', tier: 3, price: 125, unlockAt: 7,
      name: { it: 'Il motore del drone abbattuto', de: 'Der Motor der abgeschossenen Drohne', es: 'El motor del dron derribado' },
      desc: { it: 'Hai abbattuto un gabbiano meccanico e gli hai rubato il motore. Silenzioso, potente e a batteria.',
              de: 'Du hast eine mechanische Möwe abgeschossen und ihr den Motor geklaut. Leise, kräftig und mit Akku.',
              es: 'Has derribado una gaviota mecánica y le has robado el motor. Silencioso, potente y a batería.' },
      stats: { mass: 8, power: 96, topSpeed: 18.5, energyUse: 1.95, airControl: 4, fuel: 'battery', drive: 'rear', sound: 'electric' },
      visual: { kind: 'gokart_electric', color: '#2fd47a' }
    },
    {
      id: 'motor_twostroke_race', slot: 'motor', tier: 4, price: 160, unlockAt: 11,
      name: { it: 'Il due tempi da corsa', de: 'Der Renn-Zweitakter', es: 'El dos tiempos de carreras' },
      desc: { it: 'Marmitta a espansione, cilindro lucidato e un adesivo «NON TOCCARE». Urla come un gabbiano arrabbiato.',
              de: 'Resonanzauspuff, polierter Zylinder und ein Aufkleber „NICHT ANFASSEN“. Kreischt wie eine wütende Möwe.',
              es: 'Escape de competición, cilindro pulido y una pegatina de «NO TOCAR». Grita como una gaviota enfadada.' },
      stats: { mass: 13, power: 120, topSpeed: 21.5, energyUse: 2.4, airControl: 5, fuel: 'petrol', drive: 'rear', sound: 'twostroke' },
      visual: { kind: 'twostroke', color: '#e8b84a' }
    },
    {
      id: 'motor_vtwin', slot: 'motor', tier: 4, price: 200, unlockAt: 13,
      name: { it: 'Il bicilindrico a V', de: 'Der V2-Motor', es: 'El bicilíndrico en V' },
      desc: { it: 'Due cilindri cromati, rubati ai Corsari della Ruggine. Ruggisce come un leone.',
              de: 'Zwei verchromte Zylinder, den Rostkorsaren geklaut. Brüllt wie ein Löwe.',
              es: 'Dos cilindros cromados, robados a los Corsarios del Óxido. Ruge como un león.' },
      stats: { mass: 18, power: 138, topSpeed: 24.5, energyUse: 2.7, airControl: 6, fuel: 'petrol', drive: 'rear',
               sound: 'vtwin', awdCapable: true },
      visual: { kind: 'vtwin', color: '#d7dbe2' }
    },
    {
      id: 'motor_tram', slot: 'motor', tier: 5, price: 240, unlockAt: 17,
      name: { it: 'Il motore del vecchio tram', de: 'Der Motor der alten Straßenbahn', es: 'El motor del viejo tranvía' },
      desc: { it: 'Malta aveva un tram elettrico fino al 1929. Il suo motore dormiva in un vecchio deposito... finché non l\'hai trovato tu.',
              de: 'Malta hatte bis 1929 eine elektrische Straßenbahn. Ihr Motor schlief in einem alten Depot... bis du ihn gefunden hast.',
              es: 'Malta tuvo un tranvía eléctrico hasta 1929. Su motor dormía en una vieja cochera... hasta que lo encontraste tú.' },
      stats: { mass: 16, power: 150, topSpeed: 25, energyUse: 2.5, airControl: 7, fuel: 'battery', drive: 'rear',
               sound: 'electric', awdCapable: true },
      visual: { kind: 'gokart_electric', color: '#c9a227' }
    },
    {
      id: 'motor_jet', slot: 'motor', tier: 5, price: 260, unlockAt: 19,
      name: { it: 'La turbina a reazione', de: 'Die Düsenturbine', es: 'La turbina a reacción' },
      desc: { it: 'La turbina di un vecchio aereo, con il postbruciatore. È una pessima idea. Ti piacerà tantissimo.',
              de: 'Die Turbine eines alten Flugzeugs, mit Nachbrenner. Eine furchtbare Idee. Sie wird dir riesig gefallen.',
              es: 'La turbina de un avión viejo, con posquemador. Es una idea pésima. Te va a encantar.' },
      stats: { mass: 18, power: 170, topSpeed: 29, energyUse: 3.3, airControl: 22, fuel: 'petrol', drive: 'rear',
               sound: 'jet', awdCapable: true, boost: { force: 1250, max: 4, regen: 0.3 } },
      visual: { kind: 'jet', color: '#ff7a1a' }
    },
    {
      id: 'motor_rocket', slot: 'motor', tier: 6, price: 290, unlockAt: 20, unlockBoss: 'boss_tempesta',
      name: { it: 'Il razzo della Strega', de: 'Die Rakete der Hexe', es: 'El cohete de la Bruja' },
      desc: { it: 'Trofeo! Il motore a razzo della Strega della Tempesta. Non ha un freno. Non ha senso. È perfetto.',
              de: 'Trophäe! Der Raketenmotor der Sturmhexe. Er hat keine Bremse. Er hat keinen Sinn. Er ist perfekt.',
              es: '¡Trofeo! El motor cohete de la Bruja de la Tormenta. No tiene freno. No tiene sentido. Es perfecto.' },
      stats: { mass: 17, power: 180, topSpeed: 31, energyUse: 3.4, airControl: 26, fuel: 'petrol', drive: 'rear',
               sound: 'jet', awdCapable: true, boost: { force: 1500, max: 5, regen: 0.35 } },
      visual: { kind: 'rocket', color: '#9b4dff' }
    },
    {
      id: 'motor_v8', slot: 'motor', tier: 6, price: 330, unlockAt: 24,
      name: { it: 'Il V8 con il compressore', de: 'Der V8 mit Kompressor', es: 'El V8 con compresor' },
      desc: { it: 'Otto cilindri e un compressore che fischia sopra il motore: premi BOOST e il compressore urla. Beve come una nave e spinge come una tempesta.',
              de: 'Acht Zylinder und ein pfeifender Kompressor obendrauf: Drück BOOST und der Kompressor kreischt. Säuft wie ein Schiff und schiebt wie ein Sturm.',
              es: 'Ocho cilindros y un compresor que silba encima del motor: pulsa BOOST y el compresor chilla. Bebe como un barco y empuja como una tormenta.' },
      stats: { mass: 21, power: 198, topSpeed: 32, energyUse: 3.3, airControl: 28, fuel: 'petrol', drive: 'rear',
               sound: 'vtwin', awdCapable: true, boost: { force: 1550, max: 5.2, regen: 0.35, cap: 1 } },
      visual: { kind: 'supercharged_v8', color: '#b51f1f' }
    },

    // =============================================================== ENERGY
    {
      id: 'energy_lead', slot: 'energy', tier: 1, price: 0, unlockAt: null,
      name: { it: 'La batteria al piombo', de: 'Die Bleibatterie', es: 'La batería de plomo' },
      desc: { it: 'Vecchia, piccola e pesante. Finisce presto, come i pastizzi caldi al bar.',
              de: 'Alt, klein und schwer. Schnell leer, wie die warmen Pastizzi in der Bar.',
              es: 'Vieja, pequeña y pesada. Se acaba pronto, como los pastizzi calientes en el bar.' },
      stats: { mass: 6, energyMax: 45, energyType: 'battery', useMul: 1.0 },
      visual: { kind: 'lead_battery', color: '#1e1e1e' }
    },
    {
      id: 'energy_lithium', slot: 'energy', tier: 2, price: 40, unlockAt: 1,
      name: { it: 'La batteria al litio', de: 'Der Lithium-Akku', es: 'La batería de litio' },
      desc: { it: 'Leggera, blu e luminosa. Il doppio dell\'energia e meno peso.',
              de: 'Leicht, blau und leuchtend. Doppelte Energie und weniger Gewicht.',
              es: 'Ligera, azul y luminosa. El doble de energía y menos peso.' },
      stats: { mass: 4, energyMax: 95, energyType: 'battery', useMul: 0.92 },
      visual: { kind: 'lithium_pack', color: '#29b6ff' }
    },
    {
      id: 'energy_jerrycan', slot: 'energy', tier: 2, price: 25, unlockAt: 5,
      name: { it: 'La tanica di benzina', de: 'Der Benzinkanister', es: 'El bidón de gasolina' },
      desc: { it: 'Una tanica rossa sul portapacchi. Per i motori a benzina. Vietato fumare!',
              de: 'Ein roter Kanister auf dem Gepäckträger. Für Benzinmotoren. Rauchen verboten!',
              es: 'Un bidón rojo en el portaequipajes. Para los motores de gasolina. ¡Prohibido fumar!' },
      stats: { mass: 7, energyMax: 85, energyType: 'petrol', useMul: 1.0 },
      visual: { kind: 'jerrycan', color: '#d22b1f' }
    },
    {
      id: 'energy_tank_big', slot: 'energy', tier: 3, price: 90, unlockAt: 7,
      name: { it: 'Il serbatoio grande', de: 'Der große Tank', es: 'El depósito grande' },
      desc: { it: 'Un serbatoio enorme sul tubo del telaio. Puoi attraversare tutta Malta senza fermarti. Solo benzina!',
              de: 'Ein riesiger Tank auf dem Rahmenrohr. Du kannst ganz Malta ohne Pause durchqueren. Nur Benzin!',
              es: 'Un depósito enorme sobre el tubo del cuadro. Puedes cruzar toda Malta sin parar. ¡Solo gasolina!' },
      stats: { mass: 12, energyMax: 170, energyType: 'petrol', useMul: 0.97 },
      visual: { kind: 'fuel_tank_big', color: '#b8321f' }
    },
    {
      id: 'energy_lithium_xl', slot: 'energy', tier: 3, price: 70, unlockAt: 8,
      name: { it: 'Il pacco di batterie dei monopattini', de: 'Der E-Scooter-Akkupack', es: 'El paquete de baterías de patinete' },
      desc: { it: 'Venti batterie di monopattini abbandonati a Sliema, legate con il nastro adesivo. Tanta energia, poco peso.',
              de: 'Zwanzig Akkus von verlassenen E-Scootern aus Sliema, mit Klebeband zusammengebunden. Viel Energie, wenig Gewicht.',
              es: 'Veinte baterías de patinetes abandonados en Sliema, atadas con cinta adhesiva. Mucha energía, poco peso.' },
      stats: { mass: 6, energyMax: 140, energyType: 'battery', useMul: 0.9 },
      visual: { kind: 'lithium_pack', color: '#5b6bff' }
    },
    {
      id: 'energy_hybrid', slot: 'energy', tier: 4, price: 150, unlockAt: 14,
      name: { it: 'La cella ibrida', de: 'Die Hybridzelle', es: 'La celda híbrida' },
      desc: { it: 'Funziona con tutti i motori: elettrici, a benzina e anche con la turbina. E ti dà un piccolo turbo.',
              de: 'Funktioniert mit allen Motoren: elektrisch, Benzin und sogar mit der Turbine. Und gibt dir einen kleinen Turbo.',
              es: 'Funciona con todos los motores: eléctricos, de gasolina y hasta con la turbina. Y te da un pequeño turbo.' },
      stats: { mass: 10, energyMax: 150, energyType: 'hybrid', useMul: 0.85, boost: { force: 450, max: 2, regen: 0.2 } },
      visual: { kind: 'hybrid_cell', color: '#38e8a0' }
    },
    {
      id: 'energy_supercap', slot: 'energy', tier: 5, price: 190, unlockAt: 20,
      name: { it: 'Il supercondensatore del faro', de: 'Der Superkondensator vom Leuchtturm', es: 'El supercondensador del faro' },
      desc: { it: 'Viene dal vecchio faro di Gozo. Si carica in un lampo e ti regala anche un piccolo turbo.',
              de: 'Stammt vom alten Leuchtturm auf Gozo. Lädt blitzschnell und schenkt dir auch einen kleinen Turbo.',
              es: 'Viene del viejo faro de Gozo. Se carga en un instante y encima te regala un pequeño turbo.' },
      stats: { mass: 8, energyMax: 205, energyType: 'battery', useMul: 0.85, boost: { force: 520, max: 2, regen: 0.25 } },
      visual: { kind: 'lithium_pack', color: '#b06bff' }
    },
    {
      id: 'energy_war_tank', slot: 'energy', tier: 5, price: 200, unlockAt: 23,
      name: { it: 'Il serbatoio corazzato', de: 'Der gepanzerte Tank', es: 'El depósito blindado' },
      desc: { it: 'Un serbatoio gigante con piastre d\'acciaio intorno e una valvola per il turbo d\'emergenza. Se ti sparano, non esplode. Quasi mai.',
              de: 'Ein riesiger Tank mit Stahlplatten drumherum und einem Notfall-Turboventil. Wenn auf dich geschossen wird, explodiert er nicht. Fast nie.',
              es: 'Un depósito gigante con placas de acero alrededor y una válvula para el turbo de emergencia. Si te disparan, no explota. Casi nunca.' },
      stats: { mass: 15, energyMax: 225, energyType: 'petrol', useMul: 0.88, hpMax: 10, armorReduce: 0.03, boost: { force: 540, max: 2, regen: 0.22 } },
      visual: { kind: 'fuel_tank_big', color: '#3d3d3d' }
    },
    {
      id: 'energy_hybrid_fico', slot: 'energy', tier: 6, price: 260, unlockAt: 26,
      name: { it: 'La cella al fico d\'India', de: 'Die Kaktusfeigen-Zelle', es: 'La celda de higo chumbo' },
      desc: { it: 'Nonna dice che funziona con la marmellata di fichi d\'India. Nessuno ha il coraggio di chiederle come. Va bene per tutti i motori.',
              de: 'Nonna sagt, sie läuft mit Kaktusfeigenmarmelade. Niemand traut sich zu fragen, wie. Passt zu allen Motoren.',
              es: 'Nonna dice que funciona con mermelada de higos chumbos. Nadie se atreve a preguntarle cómo. Vale para todos los motores.' },
      stats: { mass: 9, energyMax: 215, energyType: 'hybrid', useMul: 0.8, hpMax: 12, armorReduce: 0.03, boost: { force: 620, max: 2.5, regen: 0.3 } },
      visual: { kind: 'hybrid_cell', color: '#e0399a' }
    },

    // =============================================================== TIRES
    {
      id: 'tires_old', slot: 'tires', tier: 1, price: 0, unlockAt: null,
      name: { it: 'Le gomme vecchie', de: 'Die alten Reifen', es: 'Los neumáticos viejos' },
      desc: { it: 'Sottili, lisce e un po\' sgonfie. Sulla sabbia scivolano.',
              de: 'Dünn, glatt und etwas platt. Auf Sand rutschen sie weg.',
              es: 'Finos, lisos y algo desinflados. En la arena resbalan.' },
      stats: { mass: 0, grip: 0.75, wheelRadius: 0 },
      visual: { kind: 'old_city', color: '#2a2a2a' }
    },
    {
      id: 'tires_knobby', slot: 'tires', tier: 1, price: 15, unlockAt: 1,
      name: { it: 'Le gomme tassellate', de: 'Die Stollenreifen', es: 'Los neumáticos de tacos' },
      desc: { it: 'Con i tasselli per la terra e la polvere. Tengono bene in salita.',
              de: 'Mit Stollen für Erde und Staub. Guter Halt bergauf.',
              es: 'Con tacos para la tierra y el polvo. Agarran bien cuesta arriba.' },
      stats: { mass: 1, grip: 0.93, wheelRadius: 0.01 },
      visual: { kind: 'knobby', color: '#262626' }
    },
    {
      id: 'tires_fat', slot: 'tires', tier: 2, price: 35, unlockAt: 4,
      name: { it: 'Le gomme larghe', de: 'Die Fatbike-Reifen', es: 'Los neumáticos anchos' },
      desc: { it: 'Larghissime! Galleggiano sulla sabbia e nel fango e atterrano morbide.',
              de: 'Superbreit! Sie schweben über Sand und Schlamm und landen weich.',
              es: '¡Anchísimos! Flotan en la arena y en el barro y aterrizan suave.' },
      stats: { mass: 1.5, grip: 1.1, wheelRadius: 0.03, hpMax: 5 },
      visual: { kind: 'fat', color: '#303030' }
    },
    {
      id: 'tires_cross', slot: 'tires', tier: 2, price: 55, unlockAt: 6,
      name: { it: 'Le gomme da cross', de: 'Die Crossreifen', es: 'Los neumáticos de cross' },
      desc: { it: 'Tasselli alti e mescola morbida. Più presa e più velocità sullo sterrato.',
              de: 'Hohe Stollen und weiche Gummimischung. Mehr Halt und mehr Tempo auf Schotter.',
              es: 'Tacos altos y goma blanda. Más agarre y más velocidad fuera del asfalto.' },
      stats: { traction: 0.05, mass: 1.5, grip: 1.12, wheelRadius: 0.03, topSpeed: 0.3, hpMax: 5, surf: { rock: 0.9, gravel: 0.99, mud: 0.96, sink: 0.33 } },
      visual: { kind: 'knobby', color: '#ff8c1a' }
    },
    {
      id: 'tires_spiked', slot: 'tires', tier: 3, price: 95, unlockAt: 9,
      name: { it: 'Le gomme chiodate', de: 'Die Spikereifen', es: 'Los neumáticos con clavos' },
      desc: { it: 'Con chiodi d\'acciaio: si attaccano alla roccia, e le trappole di chiodi non ti fanno niente.',
              de: 'Mit Stahlspikes: Sie krallen sich in den Fels, und Nagelfallen machen dir nichts.',
              es: 'Con clavos de acero: se pegan a la roca, y las trampas de clavos no te hacen nada.' },
      stats: { mass: 1.5, grip: 1.25, wheelRadius: 0.03, topSpeed: 0.3, hpMax: 5, extras: ['spikes'], surf: { rock: 1.0, gravel: 1.0, mud: 0.97, sink: 0.32 } },
      visual: { kind: 'spiked', color: '#3a3a3a' }
    },
    {
      id: 'tires_chain', slot: 'tires', tier: 4, price: 135, unlockAt: 15,
      name: { it: 'Le gomme con le catene', de: 'Die Reifen mit Schneeketten', es: 'Los neumáticos con cadenas' },
      desc: { it: 'Catene d\'acciaio intorno alle gomme (a Malta non nevica, ma a chi importa?). Mordono la roccia e niente le buca.',
              de: 'Stahlketten um die Reifen (auf Malta schneit es nie, aber egal). Sie beißen sich in den Fels, und nichts sticht sie kaputt.',
              es: 'Cadenas de acero alrededor de las ruedas (en Malta no nieva, pero ¿a quién le importa?). Muerden la roca y nada las pincha.' },
      stats: { traction: 0.075, mass: 2, grip: 1.32, wheelRadius: 0.04, topSpeed: 0.4, hpMax: 10, extras: ['spikes'], surf: { rock: 1.05, gravel: 1.02, mud: 0.98, sink: 0.3 } },
      visual: { kind: 'spiked', color: '#9aa3ad' }
    },
    {
      id: 'tires_tractor', slot: 'tires', tier: 5, price: 180, unlockAt: 21,
      name: { it: 'Le gomme del trattore di Gozo', de: 'Die Traktorreifen aus Gozo', es: 'Las ruedas del tractor de Gozo' },
      desc: { it: 'Prese da un trattore di Gozo che non ne aveva più bisogno (così dicono). Enormi, con i chiodi, attaccate al terreno anche nel fango.',
              de: 'Von einem Traktor auf Gozo, der sie nicht mehr brauchte (sagt man). Riesig, mit Spikes, und sie kleben sogar im Schlamm am Boden.',
              es: 'Sacadas de un tractor de Gozo que ya no las necesitaba (eso dicen). Enormes, con clavos, pegadas al suelo hasta en el barro.' },
      stats: { traction: 0.09, mass: 2.5, grip: 1.38, wheelRadius: 0.05, topSpeed: 0.5, hpMax: 20, extras: ['spikes'], surf: { rock: 1.08, gravel: 1.05, mud: 1.05, sink: 0.25 } },
      visual: { kind: 'fat', color: '#1d1d1d' }
    },
    {
      id: 'tires_war', slot: 'tires', tier: 6, price: 230, unlockAt: 25,
      name: { it: 'Le gomme da guerra', de: 'Die Kriegsreifen', es: 'Los neumáticos de guerra' },
      desc: { it: 'Gomme piene con chiodi d\'acciaio temperato. Non si bucano, non scivolano, non perdonano.',
              de: 'Vollgummireifen mit gehärteten Stahlspikes. Sie platzen nicht, rutschen nicht, verzeihen nichts.',
              es: 'Neumáticos macizos con clavos de acero templado. No se pinchan, no resbalan, no perdonan.' },
      stats: { traction: 0.105, mass: 2.5, grip: 1.44, wheelRadius: 0.05, topSpeed: 0.6, hpMax: 22, extras: ['spikes'], surf: { rock: 1.12, gravel: 1.08, mud: 1.06, sink: 0.22 } },
      visual: { kind: 'spiked', color: '#b0302a' }
    },
    {
      // v5 "Fuoristrada": tank tracks. Physics (stats.tracks): the belt couples both wheels (all-wheel drive),
      // road wheels along the bottom run carry the bike over boulders instead of the frame; heavy, slow, thirsty.
      id: 'tires_tracks', slot: 'tires', tier: 5, price: 300, unlockAt: 8,
      name: { it: 'I cingoli', de: 'Die Kettenraupen', es: 'Las orugas' },
      desc: { it: 'Cingoli d\'acciaio smontati da un vecchio escavatore di Ħal Far e rifatti da Ġużè. Salgono su qualsiasi masso, non scivolano mai e sull\'asfalto vanno veloci come le gomme da guerra. Bevono solo un po\' di più.',
              de: 'Stahlketten von einem alten Bagger aus Ħal Far, von Ġużè neu gebaut. Sie klettern über jeden Felsbrocken, rutschen nie und sind auf Asphalt so schnell wie die Kriegsreifen. Sie trinken nur etwas mehr.',
              es: 'Orugas de acero de una vieja excavadora de Ħal Far, rehechas por Ġużè. Suben por cualquier roca, nunca resbalan y en el asfalto van tan rápido como los neumáticos de guerra. Solo beben un poco más.' },
      stats: { traction: 0.06, mass: 8, grip: 1.48, wheelRadius: 0.02, topSpeed: 0.9, hpMax: 25, useMul: 1.08, tracks: true, extras: ['spikes'] },
      visual: { kind: 'tracks', color: '#7a5233' }
    },

    // =============================================================== BRAKES
    {
      id: 'brakes_left_only', slot: 'brakes', tier: 1, price: 0, unlockAt: null,
      name: { it: 'Solo freno sinistro', de: 'Nur die linke Bremse', es: 'Solo freno izquierdo' },
      desc: { it: 'La leva destra si è rotta. Freni solo davanti... e preghi.',
              de: 'Der rechte Hebel ist abgebrochen. Du bremst nur vorne... und betest.',
              es: 'La palanca derecha se rompió. Frenas solo delante... y rezas.' },
      stats: { mass: 0, brake: 18, brakeFrontOnly: true },
      visual: { kind: 'left_only', color: '#111111' }
    },
    {
      id: 'brakes_vbrake', slot: 'brakes', tier: 1, price: 15, unlockAt: null,
      name: { it: 'Leva del freno destro (nuova!)', de: 'Rechter Bremshebel (neu!)', es: 'Palanca del freno derecho (¡nueva!)' },
      desc: { it: 'Finalmente! Una leva nuova anche a destra: ora freni con tutte e due le ruote. Costa poco e cambia tutto.',
              de: 'Endlich! Ein neuer Hebel auch rechts: Jetzt bremst du mit beiden Rädern. Kostet wenig und ändert alles.',
              es: '¡Por fin! Una palanca nueva también a la derecha: ahora frenas con las dos ruedas. Cuesta poco y lo cambia todo.' },
      stats: { mass: 0.5, brake: 38, brakeFrontOnly: false },
      visual: { kind: 'vbrake', color: '#c0c4ca' }
    },
    {
      id: 'brakes_disc', slot: 'brakes', tier: 2, price: 55, unlockAt: 3,
      name: { it: 'I freni a disco', de: 'Die Scheibenbremsen', es: 'Los frenos de disco' },
      desc: { it: 'Due dischi d\'acciaio. Ti fermi prima del bordo della scogliera.',
              de: 'Zwei Stahlscheiben. Du hältst vor der Klippenkante an.',
              es: 'Dos discos de acero. Te paras antes del borde del acantilado.' },
      stats: { mass: 1.5, brake: 68, brakeFrontOnly: false },
      visual: { kind: 'disc', color: '#9aa1aa' }
    },
    {
      id: 'brakes_hydraulic', slot: 'brakes', tier: 3, price: 110, unlockAt: 10,
      name: { it: 'I freni idraulici', de: 'Die hydraulischen Bremsen', es: 'Los frenos hidráulicos' },
      desc: { it: 'Potenti e precisi. Basta un dito e la moto si ferma subito.',
              de: 'Stark und präzise. Ein Finger genügt, und die Maschine steht sofort.',
              es: 'Potentes y precisos. Basta un dedo y la moto se para en seco.' },
      stats: { mass: 2, brake: 112, brakeFrontOnly: false },
      visual: { kind: 'hydraulic', color: '#e0b23a' }
    },
    {
      id: 'brakes_ceramic', slot: 'brakes', tier: 4, price: 140, unlockAt: 16,
      name: { it: 'I freni in ceramica', de: 'Die Keramikbremsen', es: 'Los frenos cerámicos' },
      desc: { it: 'Dischi in ceramica che diventano rossi come il tramonto quando freni forte.',
              de: 'Keramikscheiben, die beim harten Bremsen rot glühen wie der Sonnenuntergang.',
              es: 'Discos de cerámica que se ponen rojos como el atardecer cuando frenas fuerte.' },
      stats: { mass: 1.5, brake: 126, brakeFrontOnly: false },
      visual: { kind: 'disc', color: '#ff6a3d' }
    },
    {
      id: 'brakes_crane', slot: 'brakes', tier: 5, price: 190, unlockAt: 24,
      name: { it: 'I freni della gru del porto', de: 'Die Bremsen vom Hafenkran', es: 'Los frenos de la grúa del puerto' },
      desc: { it: 'Pinze enormi prese da una gru del Porto Grande. Ti fermi così forte che il casco continua da solo.',
              de: 'Riesige Bremssättel von einem Kran im Grand Harbour. Du bremst so hart, dass der Helm allein weiterfährt.',
              es: 'Pinzas enormes sacadas de una grúa del Gran Puerto. Frenas tan fuerte que el casco sigue solo.' },
      stats: { mass: 3, brake: 140, brakeFrontOnly: false },
      visual: { kind: 'hydraulic', color: '#ffcf33' }
    },

    // =============================================================== SUSPENSION
    {
      id: 'susp_rigid', slot: 'suspension', tier: 1, price: 0, unlockAt: null,
      name: { it: 'La forcella rigida', de: 'Die Starrgabel', es: 'La horquilla rígida' },
      desc: { it: 'Nessuna sospensione. Senti ogni sasso nella schiena.',
              de: 'Keine Federung. Du spürst jeden Stein im Rücken.',
              es: 'Ninguna suspensión. Notas cada piedra en la espalda.' },
      stats: { mass: 0, suspStiffness: 0.95, suspDamping: 0.2, suspTravel: 0.03 },
      visual: { kind: 'rigid', color: '#6f7f4f' }
    },
    {
      id: 'susp_spring', slot: 'suspension', tier: 1, price: 30, unlockAt: 2,
      name: { it: 'La forcella a molla', de: 'Die Federgabel', es: 'La horquilla de muelle' },
      desc: { it: 'Una molla davanti. Gli scalini di Valletta fanno meno male.',
              de: 'Eine Feder vorne. Die Treppenstufen von Valletta tun weniger weh.',
              es: 'Un muelle delante. Los escalones de Valletta duelen menos.' },
      stats: { mass: 2, grip: 0.03, hpMax: 5, suspStiffness: 0.72, suspDamping: 0.45, suspTravel: 0.1 },
      visual: { kind: 'spring_fork', color: '#d9a441' }
    },
    {
      id: 'susp_dual', slot: 'suspension', tier: 2, price: 80, unlockAt: 5,
      name: { it: 'La sospensione doppia', de: 'Die Vollfederung', es: 'La doble suspensión' },
      desc: { it: 'Molle davanti e dietro. Atterri più morbido e le ruote restano a terra.',
              de: 'Federn vorne und hinten. Du landest weicher und die Räder bleiben am Boden.',
              es: 'Muelles delante y detrás. Aterrizas más suave y las ruedas siguen en el suelo.' },
      stats: { mass: 4, grip: 0.06, hpMax: 10, suspStiffness: 0.6, suspDamping: 0.6, suspTravel: 0.17 },
      visual: { kind: 'dual', color: '#e07a2a' }
    },
    {
      id: 'susp_air', slot: 'suspension', tier: 3, price: 120, unlockAt: 10,
      name: { it: 'La sospensione ad aria', de: 'Die Luftfederung', es: 'La suspensión neumática' },
      desc: { it: 'Ammortizzatori ad aria di un vecchio autobus maltese. Morbidi e un po\' rumorosi: pssst!',
              de: 'Luftdämpfer aus einem alten maltesischen Bus. Weich und ein bisschen laut: pssst!',
              es: 'Amortiguadores de aire de un viejo autobús maltés. Blandos y un poco ruidosos: ¡pssst!' },
      stats: { mass: 4, grip: 0.07, hpMax: 12, airControl: 2, suspStiffness: 0.56, suspDamping: 0.66, suspTravel: 0.21 },
      visual: { kind: 'dual', color: '#3fbfa8' }
    },
    {
      id: 'susp_long', slot: 'suspension', tier: 4, price: 150, unlockAt: 13,
      name: { it: 'La sospensione da deserto', de: 'Die Wüstenfederung', es: 'La suspensión de desierto' },
      desc: { it: 'Lunghissima, come nei rally del deserto. Salti altissimi, atterraggi morbidi.',
              de: 'Superlang, wie bei Wüstenrallyes. Riesige Sprünge, weiche Landungen.',
              es: 'Larguísima, como en los rallies del desierto. Saltos altísimos, aterrizajes suaves.' },
      stats: { mass: 5, grip: 0.08, hpMax: 15, airControl: 4, suspStiffness: 0.5, suspDamping: 0.75, suspTravel: 0.28 },
      visual: { kind: 'long_travel', color: '#ffb02e' }
    },
    {
      id: 'susp_rally', slot: 'suspension', tier: 5, price: 210, unlockAt: 22,
      name: { it: 'La sospensione da rally', de: 'Die Rallye-Federung', es: 'La suspensión de rally' },
      desc: { it: 'Lunga, regolabile e con i serbatoi separati. Atterri da dieci metri come su un cuscino.',
              de: 'Lang, einstellbar und mit Ausgleichsbehältern. Du landest aus zehn Metern wie auf einem Kissen.',
              es: 'Larga, regulable y con depósitos separados. Aterrizas desde diez metros como sobre un cojín.' },
      stats: { mass: 5, grip: 0.1, hpMax: 25, airControl: 8, suspStiffness: 0.48, suspDamping: 0.85, suspTravel: 0.28 },
      visual: { kind: 'long_travel', color: '#ff4f2e' }
    },

    // =============================================================== ARMOR
    {
      id: 'armor_none', slot: 'armor', tier: 1, price: 0, unlockAt: null,
      name: { it: 'Nessuna corazza', de: 'Keine Panzerung', es: 'Sin blindaje' },
      desc: { it: 'Solo tu, il casco e un po\' di fortuna.',
              de: 'Nur du, der Helm und ein bisschen Glück.',
              es: 'Solo tú, el casco y un poco de suerte.' },
      stats: { mass: 0 },
      visual: { kind: 'none' }
    },
    {
      id: 'armor_scrap', slot: 'armor', tier: 2, price: 40, unlockAt: 3,
      name: { it: 'Le piastre di rottami', de: 'Die Schrottplatten', es: 'Las placas de chatarra' },
      desc: { it: 'Pezzi di lamiera legati con il fil di ferro. Brutti ma utili.',
              de: 'Blechstücke, mit Draht festgebunden. Hässlich, aber nützlich.',
              es: 'Trozos de chapa atados con alambre. Feos pero útiles.' },
      stats: { mass: 7, hpMax: 30, armorReduce: 0.06 },
      visual: { kind: 'scrap_plates', color: '#8a6a4a' }
    },
    {
      id: 'armor_shutters', slot: 'armor', tier: 2, price: 80, unlockAt: 6,
      name: { it: 'Le persiane di Valletta', de: 'Die Fensterläden aus Valletta', es: 'Las persianas de Valletta' },
      desc: { it: 'Vecchie persiane di legno verde, inchiodate al telaio. Fermano i sassi e sono molto eleganti.',
              de: 'Alte grüne Holzfensterläden, an den Rahmen genagelt. Halten Steine ab und sehen sehr elegant aus.',
              es: 'Viejas persianas de madera verde, clavadas al cuadro. Paran las piedras y son muy elegantes.' },
      stats: { mass: 8, hpMax: 42, armorReduce: 0.09 },
      visual: { kind: 'scrap_plates', color: '#2f7d4a' }
    },
    {
      id: 'armor_cage', slot: 'armor', tier: 3, price: 120, unlockAt: 8,
      name: { it: 'La gabbia con le punte', de: 'Der Stachelkäfig', es: 'La jaula de pinchos' },
      desc: { it: 'Una gabbia di tubi con punte di ferro. Ora le trappole di chiodi non ti fanno niente.',
              de: 'Ein Rohrkäfig mit Eisenstacheln. Jetzt können dir Nagelfallen nichts mehr anhaben.',
              es: 'Una jaula de tubos con pinchos de hierro. Ahora las trampas de clavos no te hacen nada.' },
      stats: { mass: 11, hpMax: 55, armorReduce: 0.11, extras: ['spikes'] },
      visual: { kind: 'spiked_cage', color: '#6d6d6d' }
    },
    {
      id: 'armor_full', slot: 'armor', tier: 4, price: 170, unlockAt: 14,
      name: { it: 'La corazza completa', de: 'Die Vollpanzerung', es: 'El blindaje completo' },
      desc: { it: 'Acciaio dappertutto. Pesa tanto, ma i barili esplosivi ti fanno il solletico.',
              de: 'Überall Stahl. Sehr schwer, aber Sprengfässer kitzeln dich nur.',
              es: 'Acero por todas partes. Pesa mucho, pero los barriles explosivos te hacen cosquillas.' },
      stats: { mass: 16, hpMax: 100, armorReduce: 0.18, extras: ['spikes'] },
      visual: { kind: 'full_armor', color: '#4a4d52' }
    },
    {
      id: 'armor_knight', slot: 'armor', tier: 5, price: 220, unlockAt: 18,
      name: { it: 'Le piastre del Cavaliere', de: 'Die Ritterplatten', es: 'Las placas del Caballero' },
      desc: { it: 'L\'armatura dei Cavalieri di Malta, lucidata e rinforzata. È pesante, ma i colpi rimbalzano.',
              de: 'Die Rüstung der Malteserritter, poliert und verstärkt. Sie ist schwer, aber Treffer prallen ab.',
              es: 'La armadura de los Caballeros de Malta, pulida y reforzada. Es pesada, pero los golpes rebotan.' },
      stats: { mass: 14, hpMax: 110, armorReduce: 0.25, extras: ['spikes'] },
      visual: { kind: 'knight_plate', color: '#c9ccd2' }
    },
    {
      id: 'armor_luzzu', slot: 'armor', tier: 6, price: 290, unlockAt: 27,
      name: { it: 'La corazza del luzzu', de: 'Die Luzzu-Panzerung', es: 'El blindaje del luzzu' },
      desc: { it: 'Fatta con lo scafo di un luzzu, con l\'occhio dipinto davanti. Ti protegge... e ti guarda le spalle.',
              de: 'Aus dem Rumpf eines Luzzu gebaut, mit dem aufgemalten Auge vorne. Sie schützt dich... und hält dir den Rücken frei.',
              es: 'Hecho con el casco de un luzzu, con el ojo pintado delante. Te protege... y te guarda las espaldas.' },
      stats: { mass: 18, hpMax: 135, armorReduce: 0.3, extras: ['spikes'] },
      visual: { kind: 'full_armor', color: '#1f6fd1' }
    },

    // =============================================================== WEAPONS
    {
      id: 'weapon_none', slot: 'weapon', tier: 1, price: 0, unlockAt: null,
      name: { it: 'Nessuna arma', de: 'Keine Waffe', es: 'Sin arma' },
      desc: { it: 'Solo il campanello... che non hai. Scappa veloce!',
              de: 'Nur die Klingel... die du nicht hast. Flieh schnell!',
              es: 'Solo el timbre... que no tienes. ¡Escapa rápido!' },
      stats: { mass: 0 },
      visual: { kind: 'none' }
    },
    {
      id: 'weapon_ram', slot: 'weapon', tier: 1, price: 40, unlockAt: 2,
      name: { it: 'Il rostro di ferro', de: 'Der eiserne Rammsporn', es: 'El espolón de hierro' },
      desc: { it: 'Punte di ferro saldate davanti. Se tamponi un predone più veloce di lui, gli fai male. Tanto male.',
              de: 'Vorne angeschweißte Eisenspitzen. Wenn du einen Plünderer schneller rammst, als er fährt, tut ihm das weh. Sehr weh.',
              es: 'Pinchos de hierro soldados delante. Si embistes a un saqueador yendo más rápido que él, le haces daño. Mucho daño.' },
      stats: { mass: 3, weapon: { kind: 'ram', dmg: 18, rate: 2, range: 0.8, energy: 0 } },
      visual: { kind: 'ram_spikes', color: '#8d8f93' }
    },
    {
      id: 'weapon_pastizzi', slot: 'weapon', tier: 2, price: 90, unlockAt: 4,
      name: { it: 'Il cannone a pastizzi', de: 'Die Pastizzi-Kanone', es: 'El cañón de pastizzi' },
      desc: { it: 'Spara pastizzi bollenti alla ricotta. Esplodono come granate e profumano di forno. I Corsari piangono (di fame).',
              de: 'Schießt kochend heiße Ricotta-Pastizzi. Sie explodieren wie Granaten und duften nach Backofen. Die Korsaren weinen (vor Hunger).',
              es: 'Dispara pastizzi ardiendo de ricotta. Explotan como granadas y huelen a horno. Los Corsarios lloran (de hambre).' },
      stats: { mass: 5, weapon: { kind: 'pastizzi', dmg: 30, rate: 1, range: 14, energy: 0.8 } },
      visual: { kind: 'pastizzi_cannon', color: '#e8b04a' }
    },
    {
      id: 'weapon_scrap', slot: 'weapon', tier: 3, price: 130, unlockAt: 8,
      name: { it: 'La doppietta di rottami', de: 'Die Schrottflinte', es: 'La recortada de chatarra' },
      desc: { it: 'Spara bulloni, viti e tappi di bottiglia. Da vicino fa malissimo, da lontano fa solo rumore.',
              de: 'Schießt Bolzen, Schrauben und Kronkorken. Aus der Nähe tut das höllisch weh, von weitem macht es nur Lärm.',
              es: 'Dispara tuercas, tornillos y chapas de botella. De cerca duele muchísimo, de lejos solo hace ruido.' },
      stats: { mass: 5, weapon: { kind: 'scrap', dmg: 40, rate: 1.3, range: 9, energy: 0.6 } },
      visual: { kind: 'scrap_cannon', color: '#7b6a55' }
    },
    {
      id: 'weapon_ram_shield', slot: 'weapon', tier: 3, price: 60, unlockAt: 10,
      name: { it: 'Lo scudo con gli speroni', de: 'Der Schild mit Spornen', es: 'El escudo con espolones' },
      desc: { it: 'Uno scudo di lamiera con tre speroni enormi. Protegge il motore e travolge i predoni.',
              de: 'Ein Blechschild mit drei riesigen Spornen. Schützt den Motor und walzt Plünderer nieder.',
              es: 'Un escudo de chapa con tres espolones enormes. Protege el motor y arrolla a los saqueadores.' },
      stats: { mass: 6, hpMax: 10, armorReduce: 0.03, weapon: { kind: 'ram', dmg: 34, rate: 2, range: 1, energy: 0 } },
      visual: { kind: 'ram_spikes', color: '#b33a2a' }
    },
    {
      id: 'weapon_flamer', slot: 'weapon', tier: 3, price: 170, unlockAt: 12,
      name: { it: 'Il lanciafiamme da battaglia', de: 'Der Kampf-Flammenwerfer', es: 'El lanzallamas de combate' },
      desc: { it: 'Un cono di fuoco di quattro metri. Brucia predoni, gabbiani meccanici, barili e, per sbaglio, le sopracciglia.',
              de: 'Ein vier Meter langer Feuerkegel. Verbrennt Plünderer, mechanische Möwen, Fässer und aus Versehen die Augenbrauen.',
              es: 'Un cono de fuego de cuatro metros. Quema saqueadores, gaviotas mecánicas, barriles y, sin querer, las cejas.' },
      stats: { mass: 6, extras: ['flamer'], weapon: { kind: 'flamer', dmg: 5.3, rate: 10, range: 4, energy: 0.12 } },
      visual: { kind: 'flamer_gun', color: '#ff5a1f' }
    },
    {
      id: 'weapon_harpoon', slot: 'weapon', tier: 4, price: 210, unlockAt: 16,
      name: { it: 'L\'arpione del luzzu', de: 'Die Luzzu-Harpune', es: 'El arpón del luzzu' },
      desc: { it: 'Preso da un peschereccio di Marsaxlokk. Agganci il nemico, tiri forte e lui perde i pezzi.',
              de: 'Von einem Fischerboot aus Marsaxlokk. Du hakst den Gegner ein, ziehst kräftig, und er verliert seine Teile.',
              es: 'Sacado de un pesquero de Marsaxlokk. Enganchas al enemigo, tiras fuerte y va perdiendo piezas.' },
      stats: { mass: 6, weapon: { kind: 'harpoon', dmg: 55, rate: 0.6, range: 16, energy: 1.2 } },
      visual: { kind: 'harpoon', color: '#4a6a7a' }
    },
    {
      // trophy of the bonus boss "Francesco, the language teacher" (level aula_francesco): between harpoon and tesla
      id: 'weapon_penna_rossa', slot: 'weapon', tier: 4, price: 245, unlockAt: null, unlockBoss: 'boss_francesco',
      name: { it: 'La penna rossa', de: 'Der Rotstift', es: 'El bolígrafo rojo' },
      desc: { it: 'Trofeo di Francesco: una penna rossa lunga come un arpione. Vola dritta, tira a sé i nemici e corregge tutto quello che tocca.',
              de: 'Trophäe von Francesco: ein Rotstift, so lang wie eine Harpune. Er fliegt geradeaus, zieht Gegner heran und korrigiert alles, was er berührt.',
              es: 'Trofeo de Francesco: un bolígrafo rojo largo como un arpón. Vuela recto, atrae a los enemigos y corrige todo lo que toca.' },
      stats: { mass: 6, weapon: { kind: 'harpoon', dmg: 62, rate: 0.8, range: 17, energy: 1.2 } },
      visual: { kind: 'red_pen', color: '#d8242f' }
    },
    {
      id: 'weapon_tesla', slot: 'weapon', tier: 5, price: 280, unlockAt: 22,
      name: { it: 'La bobina di Tesla', de: 'Die Tesla-Spule', es: 'La bobina de Tesla' },
      desc: { it: 'Fulmini a catena da un nemico all\'altro. Consuma tanta energia, e sotto il casco ti si rizzano i capelli.',
              de: 'Kettenblitze von einem Gegner zum nächsten. Frisst viel Energie, und unter dem Helm stehen dir die Haare zu Berge.',
              es: 'Rayos en cadena de un enemigo a otro. Gasta mucha energía, y bajo el casco se te ponen los pelos de punta.' },
      stats: { mass: 7, weapon: { kind: 'tesla', dmg: 32, rate: 2, range: 10, energy: 1 } },
      visual: { kind: 'tesla_coil', color: '#7df9ff' }
    },
    {
      id: 'weapon_pastizzi_double', slot: 'weapon', tier: 6, price: 340, unlockAt: 26,
      name: { it: 'Il cannone a pastizzi doppio', de: 'Die doppelte Pastizzi-Kanone', es: 'El cañón doble de pastizzi' },
      desc: { it: 'Due canne: una alla ricotta, una ai piselli. Nonna dice che è uno spreco di pastizzi. Ha ragione.',
              de: 'Zwei Läufe: einer mit Ricotta, einer mit Erbsen. Nonna sagt, das ist Pastizzi-Verschwendung. Sie hat recht.',
              es: 'Dos cañones: uno de ricotta, otro de guisantes. Nonna dice que es desperdiciar pastizzi. Tiene razón.' },
      stats: { mass: 8, weapon: { kind: 'pastizzi', dmg: 57, rate: 1.5, range: 17, energy: 1 } },
      visual: { kind: 'pastizzi_cannon', color: '#ffcf5a' }
    },

    // =============================================================== EXTRA
    {
      id: 'extra_none', slot: 'extra', tier: 1, price: 0, unlockAt: null,
      name: { it: 'Niente', de: 'Nichts', es: 'Nada' },
      desc: { it: 'Nessun extra. Neanche il campanello: si è rotto insieme alla leva.',
              de: 'Kein Extra. Nicht mal die Klingel: Die ist mit dem Hebel kaputtgegangen.',
              es: 'Ningún extra. Ni siquiera el timbre: se rompió junto con la palanca.' },
      stats: { mass: 0 },
      visual: { kind: 'none' }
    },
    {
      id: 'extra_horn', slot: 'extra', tier: 1, price: 10, unlockAt: null,
      name: { it: 'La trombetta', de: 'Die Tröte', es: 'La bocina' },
      desc: { it: 'Una tromba che suona una melodia allegra a tutto volume. Non serve a niente. La vuoi.',
              de: 'Eine Tröte, die in voller Lautstärke eine fröhliche Melodie spielt. Völlig nutzlos. Du willst sie.',
              es: 'Una bocina que toca una melodía alegre a todo volumen. No sirve para nada. La quieres.' },
      stats: { mass: 1, extras: ['horn'] },
      visual: { kind: 'horn', color: '#ffcc33' }
    },
    {
      id: 'extra_magnet', slot: 'extra', tier: 2, price: 45, unlockAt: 2,
      name: { it: 'La calamita', de: 'Der Magnet', es: 'El imán' },
      desc: { it: 'Una grossa calamita da gru, montata accanto alla pentola di Nonna (e alla trombetta). Attira i rottami, le casse e i jackfruit da lontano.',
              de: 'Ein großer Kranmagnet, neben Nonnas Topf (und der Tröte) montiert. Zieht Schrott, Kisten und Jackfruits von weitem an.',
              es: 'Un gran imán de grúa, montado junto a la olla de Nonna (y a la bocina). Atrae la chatarra, las cajas y los jackfruits desde lejos.' },
      stats: { mass: 4, stewSlots: 3, stewHeal: 1.25, extras: ['horn', 'magnet'] },
      visual: { kind: 'magnet', color: '#d83a2e' }
    },
    {
      id: 'extra_nitro', slot: 'extra', tier: 2, price: 85, unlockAt: 4,
      name: { it: 'La bombola di nitro', de: 'Die Nitroflasche', es: 'La bombona de nitro' },
      desc: { it: 'Premi BOOST e voli! La bombola si ricarica piano piano. Ġużè l\'ha montata sul portapacchi insieme alla calamita e alla pentola di Nonna.',
              de: 'Drück BOOST und flieg! Die Flasche lädt sich langsam wieder auf. Ġużè hat sie mit dem Magneten und Nonnas Topf auf den Gepäckträger geschraubt.',
              es: '¡Pulsa BOOST y vuelas! La bombona se recarga poco a poco. Ġużè la ha montado en el portaequipajes junto al imán y la olla de Nonna.' },
      stats: { mass: 4, stewSlots: 3, stewHeal: 1.25, extras: ['horn', 'magnet', 'nitro'], boost: { force: 950, max: 3.5, regen: 0.15 } },
      visual: { kind: 'nitro_tank', color: '#3fd0ff' }
    },
    {
      id: 'extra_stewpot', slot: 'extra', tier: 2, price: 30, unlockAt: 6,
      name: { it: 'La pentola di Nonna', de: 'Nonnas Kochtopf', es: 'La olla de Nonna' },
      desc: { it: 'La pentola di terracotta di Nonna Carmela, legata al portapacchi. Tiene caldo lo stuffat di jackfruit (vegano, niente coniglio!): tre porzioni in più, e cura di più.',
              de: 'Nonna Carmelas Tontopf, auf den Gepäckträger geschnallt. Hält Nonnas Jackfruit-Eintopf warm (vegan, kein Kaninchen!): drei Portionen mehr, und er heilt stärker.',
              es: 'La olla de barro de Nonna Carmela, atada al portaequipajes. Mantiene caliente el stuffat de jackfruit (vegano, ¡nada de conejo!): tres raciones más, y cura más.' },
      stats: { mass: 3, stewSlots: 3, stewHeal: 1.25, extras: ['horn'] },
      visual: { kind: 'stew_pot', color: '#b5562b' }
    },
    {
      // trophy of the bonus boss "Aaron, the driving instructor" (level scuola_guida): between nitro and flamer
      id: 'extra_paletta', slot: 'extra', tier: 3, price: 98, unlockAt: null, unlockBoss: 'boss_aaron',
      name: { it: 'La paletta dell\'istruttore', de: 'Die Fahrlehrer-Kelle', es: 'La paleta del instructor' },
      desc: { it: 'Trofeo di Aaron: la sua paletta rossa e bianca, montata accanto a una bombola di nitro più grande. Sul manico ci sono segni di denti di topo.',
              de: 'Trophäe von Aaron: seine rot-weiße Kelle, montiert neben einer größeren Nitroflasche. Im Griff sind Bissspuren von einer Maus.',
              es: 'Trofeo de Aaron: su paleta roja y blanca, montada junto a una bombona de nitro más grande. En el mango hay marcas de dientes de ratón.' },
      stats: { mass: 5, stewSlots: 3, stewHeal: 1.28, extras: ['horn', 'magnet', 'nitro'], boost: { force: 970, max: 3.56, regen: 0.155 } },
      visual: { kind: 'instructor_paddle', color: '#e23b2e' }
    },
    {
      id: 'extra_flamer', slot: 'extra', tier: 3, price: 110, unlockAt: 10,
      name: { it: 'Il lanciafiamme', de: 'Der Flammenwerfer', es: 'El lanzallamas' },
      desc: { it: 'Bombola di nitro più lanciafiamme: brucia i barili davanti a te prima che esplodano. E scalda i pastizzi (e la pentola di Nonna).',
              de: 'Nitroflasche plus Flammenwerfer: Verbrennt die Fässer vor dir, bevor sie explodieren. Und wärmt die Pastizzi (und Nonnas Topf).',
              es: 'Bombona de nitro más lanzallamas: quema los barriles que tienes delante antes de que exploten. Y calienta los pastizzi (y la olla de Nonna).' },
      stats: { mass: 8, stewSlots: 3, stewHeal: 1.3, extras: ['horn', 'magnet', 'nitro', 'flamer'], boost: { force: 980, max: 3.6, regen: 0.16 } },
      visual: { kind: 'flamer', color: '#ff5a1f' }
    },
    {
      id: 'extra_wings', slot: 'extra', tier: 3, price: 140, unlockAt: 11,
      name: { it: 'Le ali di lamiera', de: 'Die Blechflügel', es: 'Las alas de chapa' },
      desc: { it: 'Due ali di un vecchio aereo sopra tutto il resto (nitro, fiamme, calamita, pentola). In aria, con il gas, cadi più piano.',
              de: 'Zwei Flügel von einem alten Flugzeug über allem anderen (Nitro, Flammen, Magnet, Topf). In der Luft fällst du mit Gas langsamer.',
              es: 'Dos alas de un avión viejo encima de todo lo demás (nitro, llamas, imán, olla). En el aire, con el gas, caes más despacio.' },
      stats: { mass: 10, airControl: 22, stewSlots: 3, stewHeal: 1.3, extras: ['horn', 'magnet', 'nitro', 'flamer', 'wings'], boost: { force: 1000, max: 3.8, regen: 0.17 } },
      visual: { kind: 'wings', color: '#b9a27a' }
    },
    {
      id: 'extra_nitro_twin', slot: 'extra', tier: 4, price: 180, unlockAt: 17,
      name: { it: 'Le bombole gemelle', de: 'Die Zwillingsflaschen', es: 'Las bombonas gemelas' },
      desc: { it: 'Due bombole di nitro collegate con un tubo da giardino. Più spinta, più durata, più paura.',
              de: 'Zwei Nitroflaschen, mit einem Gartenschlauch verbunden. Mehr Schub, länger, mehr Angst.',
              es: 'Dos bombonas de nitro unidas con una manguera de jardín. Más empuje, más duración, más miedo.' },
      stats: { mass: 11, airControl: 24, stewSlots: 3, stewHeal: 1.3, extras: ['horn', 'magnet', 'nitro', 'flamer', 'wings'], boost: { force: 1200, max: 4.5, regen: 0.22 } },
      visual: { kind: 'nitro_tank', color: '#ff3df0' }
    },
    {
      id: 'extra_wings_big', slot: 'extra', tier: 5, price: 230, unlockAt: 23,
      name: { it: 'Le ali dell\'idrovolante', de: 'Die Flügel des Wasserflugzeugs', es: 'Las alas del hidroavión' },
      desc: { it: 'Le ali di un vecchio idrovolante di Kalafrana. Con il vento delle scogliere voli davvero.',
              de: 'Die Flügel eines alten Wasserflugzeugs aus Kalafrana. Mit dem Klippenwind fliegst du wirklich.',
              es: 'Las alas de un viejo hidroavión de Kalafrana. Con el viento de los acantilados vuelas de verdad.' },
      stats: { mass: 12, airControl: 34, stewSlots: 4, stewHeal: 1.3, extras: ['horn', 'magnet', 'nitro', 'flamer', 'wings'], boost: { force: 1250, max: 4.6, regen: 0.24 } },
      visual: { kind: 'wings', color: '#d9c38a' }
    },
    // =============================================================== v13 "FOLLIA": crazy parts
    // (every one is better than every cheaper part of its slot — test/partrating.js checks it in the harness)
    {
      id: 'frame_luzzu', slot: 'frame', tier: 6, price: 420, unlockAt: 26,
      name: { it: 'Il Luzzu Volante', de: 'Das fliegende Luzzu', es: 'El Luzzu Volador' },
      desc: { it: 'Lo scafo di un luzzu di Marsaxlokk, con l\'occhio di Osiride sulla prua, su due ruote. Se vai abbastanza veloce, plani sull\'acqua invece di affondare!',
              de: 'Der Rumpf eines Luzzu aus Marsaxlokk, mit dem Auge des Osiris am Bug, auf zwei Rädern. Wenn du schnell genug bist, gleitest du übers Wasser statt zu versinken!',
              es: 'El casco de un luzzu de Marsaxlokk, con el ojo de Osiris en la proa, sobre dos ruedas. Si vas lo bastante rápido, planeas sobre el agua en vez de hundirte.' },
      stats: { mass: 36, hpMax: 200, airControl: 58, wheelRadius: 0.43, topSpeed: 3.7, energyMax: 45, grip: 0.08,
               powerMul: 1.41, awd: true, armorReduce: 0.13, waterSkim: true },
      visual: { kind: 'luzzu_boat', color: '#2b6cb0' }
    },
    {
      id: 'frame_cattedrale', slot: 'frame', tier: 6, price: 480, unlockAt: 28,
      name: { it: 'La Cattedrale', de: 'Die Kathedrale', es: 'La Catedral' },
      desc: { it: 'Una moto da festa con un campanile, le campane, le luci della festa e i tubi dei fuochi d\'artificio. Quando arrivi, tutto il paese lo sente.',
              de: 'Ein Festmotorrad mit Glockenturm, Glocken, Festbeleuchtung und Feuerwerksrohren. Wenn du kommst, hört es das ganze Dorf.',
              es: 'Una moto de fiesta con campanario, campanas, luces de fiesta y tubos de fuegos artificiales. Cuando llegas, todo el pueblo lo oye.' },
      stats: { mass: 37, hpMax: 215, airControl: 60, wheelRadius: 0.43, topSpeed: 3.9, energyMax: 50, grip: 0.09,
               powerMul: 1.44, awd: true, armorReduce: 0.14, extras: ['horn'] },
      visual: { kind: 'cattedrale_festa', color: '#e8c25a' }
    },
    {
      id: 'frame_drago', slot: 'frame', tier: 6, price: 560, unlockAt: 29,
      name: { it: 'Il Drago di Mdina', de: 'Der Drache von Mdina', es: 'El Dragón de Mdina' },
      desc: { it: 'Un chopper lunghissimo con una testa di drago di ferro davanti. Quando dai gas, il drago sputa fuoco e brucia i barili.',
              de: 'Ein superlanger Chopper mit einem eisernen Drachenkopf vorne. Wenn du Gas gibst, spuckt der Drache Feuer und verbrennt die Fässer.',
              es: 'Un chopper larguísimo con una cabeza de dragón de hierro delante. Cuando aceleras, el dragón escupe fuego y quema los barriles.' },
      stats: { mass: 37, hpMax: 225, airControl: 62, wheelRadius: 0.43, topSpeed: 4.2, energyMax: 55, grip: 0.1,
               powerMul: 1.48, awd: true, armorReduce: 0.15, extras: ['flamer'] },
      visual: { kind: 'drago_chopper', color: '#7a1f1f' }
    },
    {
      id: 'frame_veliero', slot: 'frame', tier: 6, price: 650, unlockAt: 32, world: 2,
      name: { it: 'Il Veliero delle Dune', de: 'Der Dünensegler', es: 'El Velero de las Dunas' },
      desc: { it: 'Un albero e una grande vela sopra la moto. MODALITÀ DUNA: la vela prende il vento da qualsiasi parte e lo trasforma in spinta. Più vento c\'è, più voli.',
              de: 'Ein Mast und ein großes Segel über dem Motorrad. DÜNENMODUS: Das Segel fängt den Wind von jeder Seite und macht daraus Schub. Je mehr Wind, desto schneller.',
              es: 'Un mástil y una gran vela sobre la moto. MODO DUNA: la vela atrapa el viento de cualquier lado y lo convierte en empuje. Cuanto más viento, más vuelas.' },
      stats: { mass: 36, hpMax: 235, airControl: 66, wheelRadius: 0.43, topSpeed: 4.4, energyMax: 60, grip: 0.1,
               powerMul: 1.54, awd: true, armorReduce: 0.15, sail: 1 },
      visual: { kind: 'veliero_sail', color: '#e9dcc0' }
    },
    {
      id: 'frame_talpa', slot: 'frame', tier: 6, price: 720, unlockAt: 33, world: 2,
      name: { it: 'La Talpa d\'Acciaio', de: 'Der Stahlmaulwurf', es: 'El Topo de Acero' },
      desc: { it: 'Una moto da miniera con una trivella che gira sul muso. Buca i nemici, non teme le rocce e sotto terra si sente a casa.',
              de: 'Ein Grubenmotorrad mit einem drehenden Bohrer an der Nase. Durchbohrt Gegner, fürchtet keine Felsen und fühlt sich unter der Erde zu Hause.',
              es: 'Una moto minera con un taladro que gira en el morro. Perfora enemigos, no teme a las rocas y bajo tierra está como en casa.' },
      stats: { mass: 38, hpMax: 250, airControl: 66, wheelRadius: 0.43, topSpeed: 4.6, energyMax: 65, grip: 0.11,
               powerMul: 1.56, awd: true, armorReduce: 0.17, extras: ['spikes', 'drill'] },
      visual: { kind: 'talpa_drill', color: '#8a8f96' }
    },
    {
      id: 'frame_draisina', slot: 'frame', tier: 6, price: 780, unlockAt: null, unlockBoss: 'boss_treno', world: 2,
      name: { it: 'La Draisina Fantasma', de: 'Die Geister-Draisine', es: 'La Draisina Fantasma' },
      desc: { it: 'Trofeo del Treno Fantasma: un carrello da binario che brilla di verde. Va dritto come un treno e non si ferma mai.',
              de: 'Trophäe des Geisterzugs: eine Schienendraisine, die grün leuchtet. Fährt geradeaus wie ein Zug und hält nie an.',
              es: 'Trofeo del Tren Fantasma: una draisina que brilla en verde. Va recta como un tren y nunca se para.' },
      stats: { mass: 37, hpMax: 255, airControl: 68, wheelRadius: 0.43, topSpeed: 4.8, energyMax: 70, grip: 0.11,
               powerMul: 1.59, awd: true, armorReduce: 0.17 },
      visual: { kind: 'draisina_ghost', color: '#7fffd4' }
    },
    {
      id: 'frame_monociclo', slot: 'frame', tier: 6, price: 860, unlockAt: 37, world: 2,
      name: { it: 'Il Monociclo Atomico', de: 'Das Atom-Einrad', es: 'El Monociclo Atómico' },
      desc: { it: 'Un enorme cerchio di ferro intorno a te, con un nucleo che brilla al centro. Nessuno sa come stia in piedi. Ġużè dice: «Non toccare il nucleo.»',
              de: 'Ein riesiger Eisenreifen um dich herum, mit einem leuchtenden Kern in der Mitte. Keiner weiß, wie er aufrecht bleibt. Ġużè sagt: „Fass den Kern nicht an.“',
              es: 'Un enorme aro de hierro a tu alrededor, con un núcleo que brilla en el centro. Nadie sabe cómo se mantiene. Ġużè dice: «No toques el núcleo.»' },
      stats: { mass: 36, hpMax: 265, airControl: 72, wheelRadius: 0.43, topSpeed: 5.1, energyMax: 75, grip: 0.12,
               powerMul: 1.68, awd: true, armorReduce: 0.18 },
      visual: { kind: 'monociclo', color: '#39ff88' }
    },
    {
      id: 'frame_elefante', slot: 'frame', tier: 6, price: 950, unlockAt: null, unlockBoss: 'boss_elefante', world: 2,
      name: { it: 'Lo Scheletro dell\'Elefante di Ferro', de: 'Das Skelett des Eisernen Elefanten', es: 'El Esqueleto del Elefante de Hierro' },
      desc: { it: 'Trofeo dell\'Elefante di Ferro: le sue costole e il suo cranio con le zanne diventano la tua corazza. Il telaio più forte di Malta.',
              de: 'Trophäe des Eisernen Elefanten: Seine Rippen und sein Schädel mit Stoßzähnen werden zu deinem Panzer. Der stärkste Rahmen Maltas.',
              es: 'Trofeo del Elefante de Hierro: sus costillas y su cráneo con colmillos se convierten en tu coraza. El chasis más fuerte de Malta.' },
      stats: { mass: 40, hpMax: 300, airControl: 74, wheelRadius: 0.43, topSpeed: 5.3, energyMax: 80, grip: 0.12,
               powerMul: 1.74, awd: true, armorReduce: 0.2, extras: ['spikes'] },
      visual: { kind: 'elefante_exo', color: '#6b6258' }
    },
    {
      id: 'motor_atomico', slot: 'motor', tier: 6, price: 620, unlockAt: 39, world: 2,
      name: { it: 'Il Motore Atomico di Delimara', de: 'Der Atommotor von Delimara', es: 'El Motor Atómico de Delimara' },
      desc: { it: 'Un motore verde che ronza come una centrale. Non si sa cosa bruci, ma spinge più del V8 e il boost non finisce mai.',
              de: 'Ein grüner Motor, der brummt wie ein Kraftwerk. Keiner weiß, was er verbrennt, aber er schiebt mehr als der V8 und der Boost hört nie auf.',
              es: 'Un motor verde que zumba como una central. Nadie sabe qué quema, pero empuja más que el V8 y el turbo no se acaba nunca.' },
      stats: { mass: 20, power: 220, topSpeed: 34, energyUse: 3.3, airControl: 30, fuel: 'petrol', drive: 'rear',
               sound: 'jet', awdCapable: true, boost: { force: 1700, max: 5.6, regen: 0.45 } },
      visual: { kind: 'supercharged_v8', color: '#39ff88' }
    },
    {
      id: 'motor_cuore', slot: 'motor', tier: 6, price: 900, unlockAt: null, unlockBoss: 'boss_regina', world: 2,
      name: { it: 'Il Cuore della Ruggine', de: 'Das Herz des Rosts', es: 'El Corazón del Óxido' },
      desc: { it: 'Trofeo della Regina della Ruggine: un cuore di ferro rosso che batte. Più dai gas, più batte forte. Il motore più potente del gioco.',
              de: 'Trophäe der Rostkönigin: ein rotes Eisenherz, das schlägt. Je mehr Gas, desto stärker schlägt es. Der stärkste Motor im Spiel.',
              es: 'Trofeo de la Reina del Óxido: un corazón de hierro rojo que late. Cuanto más aceleras, más fuerte late. El motor más potente del juego.' },
      stats: { mass: 20, power: 245, topSpeed: 36, energyUse: 3.3, airControl: 34, fuel: 'petrol', drive: 'rear',
               sound: 'vtwin', awdCapable: true, boost: { force: 1850, max: 6, regen: 0.5 } },
      visual: { kind: 'cuore_ruggine', color: '#b7410e' }
    },
    {
      id: 'energy_ipogeo', slot: 'energy', tier: 6, price: 480, unlockAt: 42, world: 2,
      name: { it: 'La pietra dell\'Ipogeo', de: 'Der Stein des Hypogäums', es: 'La piedra del Hipogeo' },
      desc: { it: 'Un blocco di pietra con le spirali dell\'Ipogeo che brilla d\'ocra. Va con tutto, non finisce quasi mai e ricarica il boost.',
              de: 'Ein Steinblock mit den Spiralen des Hypogäums, der ockerfarben leuchtet. Passt zu allem, ist fast nie leer und lädt den Boost.',
              es: 'Un bloque de piedra con las espirales del Hipogeo que brilla color ocre. Va con todo, casi nunca se acaba y recarga el turbo.' },
      stats: { mass: 9, energyMax: 300, energyType: 'hybrid', useMul: 0.72, hpMax: 18, armorReduce: 0.04, boost: { force: 700, max: 3, regen: 0.35 } },
      visual: { kind: 'hypogeum_cell', color: '#d9a441' }
    },
    {
      id: 'tires_cog', slot: 'tires', tier: 6, price: 380, unlockAt: 34, world: 2,
      name: { it: 'Le ruote dentate della miniera', de: 'Die Zahnräder aus dem Bergwerk', es: 'Las ruedas dentadas de la mina' },
      desc: { it: 'Ruote dentate di ottone da un vecchio montacarichi, legate da una catena da miniera. Si aggrappano a tutto, meglio dei cingoli, e sono anche più veloci.',
              de: 'Messing-Zahnräder aus einem alten Lastenaufzug, mit einer Grubenkette verbunden. Sie krallen sich an alles, besser als die Ketten, und sind sogar schneller.',
              es: 'Ruedas dentadas de latón de un viejo montacargas, unidas por una cadena de mina. Se agarran a todo, mejor que las orugas, y además son más rápidas.' },
      stats: { traction: 0.12, mass: 8, grip: 1.56, wheelRadius: 0.02, topSpeed: 1.2, hpMax: 30, useMul: 1.05, tracks: true, extras: ['spikes'],
               surf: { rock: 1.35, gravel: 1.28, mud: 1.22, sink: 0.12 } },
      visual: { kind: 'cog_wheels', color: '#b08d57' }
    },
    {
      id: 'brakes_ancora', slot: 'brakes', tier: 6, price: 260, unlockAt: 27,
      name: { it: 'L\'àncora', de: 'Der Anker', es: 'El ancla' },
      desc: { it: 'Pinze a forma di àncora e una vera àncora di un dgħajsa appesa dietro. Frenano più forte di tutto, anche in discesa a Dingli.',
              de: 'Ankerförmige Bremssättel und ein echter Anker einer Dgħajsa hinten dran. Bremsen stärker als alles andere, sogar bergab in Dingli.',
              es: 'Pinzas con forma de ancla y un ancla de verdad de una dgħajsa colgada detrás. Frenan más que nada, incluso cuesta abajo en Dingli.' },
      stats: { mass: 4, brake: 155 },
      visual: { kind: 'anchor', color: '#4a5560' }
    },
    {
      id: 'susp_balestre', slot: 'suspension', tier: 6, price: 320, unlockAt: 32, world: 2,
      name: { it: 'Le balestre del treno', de: 'Die Blattfedern vom Zug', es: 'Las ballestas del tren' },
      desc: { it: 'Molle a balestra di un vecchio vagone della ferrovia di Malta. Assorbono qualsiasi salto e tengono le ruote incollate a terra.',
              de: 'Blattfedern eines alten Waggons der maltesischen Eisenbahn. Schlucken jeden Sprung und halten die Räder am Boden.',
              es: 'Ballestas de un viejo vagón del ferrocarril de Malta. Absorben cualquier salto y mantienen las ruedas pegadas al suelo.' },
      stats: { mass: 6, grip: 0.12, hpMax: 34, airControl: 10, suspStiffness: 0.55, suspDamping: 0.85, suspTravel: 0.29 },
      visual: { kind: 'leaf_springs', color: '#5b5f66' }
    },
    {
      id: 'armor_catene', slot: 'armor', tier: 6, price: 360, unlockAt: 28,
      name: { it: 'La corazza di catene', de: 'Der Kettenpanzer', es: 'La coraza de cadenas' },
      desc: { it: 'Catene d\'ancora del porto e piastre con le punte. Fanno un rumore tremendo e i colpi rimbalzano.',
              de: 'Ankerketten aus dem Hafen und Platten mit Spitzen. Sie machen einen Höllenlärm und Treffer prallen ab.',
              es: 'Cadenas de ancla del puerto y placas con pinchos. Hacen un ruido tremendo y los golpes rebotan.' },
      stats: { mass: 18, hpMax: 150, armorReduce: 0.34, extras: ['spikes'] },
      visual: { kind: 'chain_armor', color: '#7d7f84' }
    },
    {
      id: 'armor_ossa', slot: 'armor', tier: 6, price: 460, unlockAt: 36, world: 2,
      name: { it: 'Le ossa di Għar Dalam', de: 'Die Knochen von Għar Dalam', es: 'Los huesos de Għar Dalam' },
      desc: { it: 'Ossa fossili di elefanti nani e ippopotami di Għar Dalam (copie! Ġużè giura). Leggere, durissime, e fanno paura a tutti.',
              de: 'Fossile Knochen von Zwergelefanten und Flusspferden aus Għar Dalam (Kopien! schwört Ġużè). Leicht, steinhart, und alle fürchten sich.',
              es: 'Huesos fósiles de elefantes enanos e hipopótamos de Għar Dalam (¡copias!, jura Ġużè). Ligeros, durísimos, y dan miedo a todos.' },
      stats: { mass: 16, hpMax: 175, armorReduce: 0.38, extras: ['spikes'] },
      visual: { kind: 'bone_armor', color: '#e6dcc4' }
    },
    {
      id: 'weapon_seghe', slot: 'weapon', tier: 6, price: 400, unlockAt: 27,
      name: { it: 'Le seghe circolari', de: 'Die Kreissägen', es: 'Las sierras circulares' },
      desc: { it: 'Due seghe circolari su due bracci che girano davanti alla moto. Tagliano tutto quello che ti si avvicina.',
              de: 'Zwei Kreissägen an zwei Armen, die sich vor dem Motorrad drehen. Sie schneiden alles, was dir zu nahe kommt.',
              es: 'Dos sierras circulares en dos brazos que giran delante de la moto. Cortan todo lo que se te acerca.' },
      stats: { mass: 7, weapon: { kind: 'saw', dmg: 24, rate: 4.5, range: 3, energy: 0.2 } },
      visual: { kind: 'saw_blades', color: '#c9ccd1' }
    },
    {
      id: 'weapon_gatling', slot: 'weapon', tier: 6, price: 480, unlockAt: 29,
      name: { it: 'La gatling dei pastizzi', de: 'Die Pastizzi-Gatling', es: 'La gatling de pastizzi' },
      desc: { it: 'Sei canne che girano e sparano pastizzi a raffica. Ġużè dice che sono quelli di ieri.',
              de: 'Sechs Läufe, die sich drehen und Pastizzi im Dauerfeuer schießen. Ġużè sagt, die sind von gestern.',
              es: 'Seis cañones que giran y disparan pastizzi a ráfagas. Ġużè dice que son los de ayer.' },
      stats: { mass: 8, weapon: { kind: 'gatling', dmg: 14, rate: 10, range: 15, energy: 0.12 } },
      visual: { kind: 'gatling_pastizzi', color: '#d4a017' }
    },
    {
      id: 'weapon_fuochi', slot: 'weapon', tier: 6, price: 560, unlockAt: null, unlockBoss: 'boss_corsaro',
      name: { it: 'Il lanciafuochi della festa', de: 'Der Festfeuerwerk-Werfer', es: 'El lanzafuegos de la fiesta' },
      desc: { it: 'Trofeo del Gran Corsaro: una rastrelliera di tubi da fuochi d\'artificio. Ogni razzo cerca un nemico ed esplode in mille colori.',
              de: 'Trophäe des Großen Korsaren: ein Gestell voller Feuerwerksrohre. Jede Rakete sucht sich einen Gegner und explodiert in tausend Farben.',
              es: 'Trofeo del Gran Corsario: un soporte lleno de tubos de fuegos artificiales. Cada cohete busca un enemigo y explota en mil colores.' },
      stats: { mass: 8, weapon: { kind: 'fuochi', dmg: 70, rate: 2, range: 18, energy: 1 } },
      visual: { kind: 'fuochi_launcher', color: '#ff3df0' }
    },
    {
      id: 'weapon_fulmine', slot: 'weapon', tier: 6, price: 720, unlockAt: 41, world: 2,
      name: { it: 'Il cannone fulmine', de: 'Die Blitzkanone', es: 'El cañón relámpago' },
      desc: { it: 'La bobina di Tesla, ma enorme: un fulmine che salta da un nemico all\'altro fino a cinque volte.',
              de: 'Die Tesla-Spule, aber riesig: ein Blitz, der bis zu fünfmal von Gegner zu Gegner springt.',
              es: 'La bobina de Tesla, pero enorme: un rayo que salta de un enemigo a otro hasta cinco veces.' },
      stats: { mass: 9, weapon: { kind: 'fulmine', dmg: 60, rate: 2.2, range: 13, energy: 1.2, chain: 5 } },
      visual: { kind: 'fulmine_cannon', color: '#8ad8ff' }
    },
    {
      id: 'extra_razzi', slot: 'extra', tier: 6, price: 300, unlockAt: 26,
      name: { it: 'Lo zaino di razzi della festa', de: 'Der Festraketen-Rucksack', es: 'La mochila de cohetes de la fiesta' },
      desc: { it: 'Un mazzo di razzi della festa legato dietro, sopra tutto il resto (ali, nitro, fiamme, calamita, pentola). Premi BOOST e parti come un fuoco d\'artificio.',
              de: 'Ein Bündel Festraketen hinten festgebunden, über allem anderen (Flügel, Nitro, Flammen, Magnet, Topf). Drück BOOST und du startest wie ein Feuerwerk.',
              es: 'Un manojo de cohetes de fiesta atado detrás, encima de todo lo demás (alas, nitro, llamas, imán, olla). Pulsa TURBO y sales como un fuego artificial.' },
      stats: { mass: 13, airControl: 36, stewSlots: 4, stewHeal: 1.32, extras: ['horn', 'magnet', 'nitro', 'flamer', 'wings'], boost: { force: 1500, max: 5, regen: 0.3 } },
      visual: { kind: 'rocket_pack', color: '#ff7a1a' }
    },
    {
      id: 'extra_lanterna', slot: 'extra', tier: 6, price: 420, unlockAt: 43, world: 2,
      name: { it: 'La lanterna dell\'Ipogeo', de: 'Die Laterne des Hypogäums', es: 'La linterna del Hipogeo' },
      desc: { it: 'Una lanterna antica che non si spegne mai, appesa a un palo sopra razzi, ali e pentola. Nel buio dell\'Ipogeo ti guida, e Nonna dice che porta fortuna.',
              de: 'Eine uralte Laterne, die nie ausgeht, an einer Stange über Raketen, Flügeln und Topf. Im Dunkel des Hypogäums führt sie dich, und Nonna sagt, sie bringt Glück.',
              es: 'Una linterna antigua que nunca se apaga, colgada de un palo sobre cohetes, alas y olla. En la oscuridad del Hipogeo te guía, y Nonna dice que trae suerte.' },
      stats: { mass: 13, airControl: 40, stewSlots: 5, stewHeal: 1.36, extras: ['horn', 'magnet', 'nitro', 'flamer', 'wings', 'lantern'], boost: { force: 1600, max: 5.6, regen: 0.34 } },
      visual: { kind: 'lantern', color: '#ffcf6b' }
    },
    // =============================================================== v14 "Malta nel Cielo": world-3 parts
    // (each one tops its slot: pricier than every older part and at least as good on every measure)
    {
      id: 'extra_aliante', slot: 'extra', tier: 6, price: 520, unlockAt: 46, world: 3,
      name: { it: 'L\'aliante rattoppato', de: 'Der geflickte Gleiter', es: 'El planeador remendado' },
      desc: { it: 'Due grandi ali di tela rattoppata sopra la tua testa, legate a razzi, lanterna e pentola. Tieni il gas in discesa e cadi piano piano, come una foglia sopra le nuvole.',
              de: 'Zwei große Flügel aus geflicktem Segeltuch über deinem Kopf, an Raketen, Laterne und Topf gebunden. Halt beim Fallen Gas und du sinkst ganz langsam, wie ein Blatt über den Wolken.',
              es: 'Dos grandes alas de lona remendada sobre tu cabeza, atadas a cohetes, linterna y olla. Mantén el gas al caer y bajas despacito, como una hoja sobre las nubes.' },
      stats: { mass: 13, airControl: 44, stewSlots: 5, stewHeal: 1.4, extras: ['horn', 'magnet', 'nitro', 'flamer', 'wings', 'lantern', 'glider'],
               boost: { force: 1700, max: 6, regen: 0.38 } },
      visual: { kind: 'glider', color: '#d8c9a3' }
    },
    {
      id: 'tires_cuscino', slot: 'tires', tier: 6, price: 460, unlockAt: 47, world: 3,
      name: { it: 'Le gomme a cuscino d\'aria', de: 'Die Luftkissenreifen', es: 'Los neumáticos de colchón de aire' },
      desc: { it: 'Anelli blu che soffiano aria sotto le ruote: la moto scivola su roccia, fango e catene come su un cuscino. Più veloci e più tenaci delle ruote dentate.',
              de: 'Blaue Ringe, die Luft unter die Räder blasen: Das Motorrad gleitet über Fels, Schlamm und Ketten wie auf einem Kissen. Schneller und zäher als die Zahnräder.',
              es: 'Anillos azules que soplan aire bajo las ruedas: la moto se desliza sobre roca, barro y cadenas como sobre un cojín. Más rápidos y tenaces que las ruedas dentadas.' },
      stats: { traction: 0.13, mass: 8, grip: 1.6, wheelRadius: 0.02, topSpeed: 1.4, hpMax: 34, useMul: 1.04, tracks: true, extras: ['spikes'],
               surf: { rock: 1.4, gravel: 1.33, mud: 1.27, sink: 0.1 } },
      visual: { kind: 'cushion_tires', color: '#4fb6ff' }
    },
    {
      id: 'frame_ala', slot: 'frame', tier: 6, price: 1050, unlockAt: 47, world: 3, geo: 'elefante_exo',
      name: { it: 'L\'Ala a reazione', de: 'Der Düsenflügel', es: 'El Ala a reacción' },
      desc: { it: 'Un telaio con due ali a freccia e due piccoli reattori. In aria la moto si tiene dritta come un aereo e scivola sopra i burroni.',
              de: 'Ein Rahmen mit zwei gepfeilten Flügeln und zwei kleinen Düsen. In der Luft bleibt das Motorrad gerade wie ein Flugzeug und gleitet über die Schluchten.',
              es: 'Un chasis con dos alas en flecha y dos pequeños reactores. En el aire la moto se mantiene recta como un avión y planea sobre los barrancos.' },
      stats: { mass: 39, hpMax: 315, airControl: 80, wheelRadius: 0.43, topSpeed: 5.5, energyMax: 85, grip: 0.13,
               powerMul: 1.8, awd: true, armorReduce: 0.21, extras: ['spikes', 'wings'] },
      visual: { kind: 'jet_wing', color: '#9aa7b4' }
    },
    {
      id: 'susp_giro', slot: 'suspension', tier: 6, price: 400, unlockAt: 48, world: 3,
      name: { it: 'Le sospensioni giroscopiche', de: 'Die Kreisel-Federung', es: 'La suspensión giroscópica' },
      desc: { it: 'Anelli di ottone che girano a tutta velocità su tutte e due le forcelle. La moto atterra sempre in piedi, anche dopo un volo lunghissimo.',
              de: 'Messingringe, die an beiden Gabeln mit voller Geschwindigkeit kreisen. Das Motorrad landet immer auf den Rädern, auch nach einem ewig langen Flug.',
              es: 'Anillos de latón que giran a toda velocidad en las dos horquillas. La moto aterriza siempre de pie, incluso después de un vuelo larguísimo.' },
      stats: { mass: 6, grip: 0.14, hpMax: 40, airControl: 12, suspStiffness: 0.55, suspDamping: 0.88, suspTravel: 0.31 },
      visual: { kind: 'gyro_susp', color: '#c8a24a' }
    },
    {
      id: 'motor_elica', slot: 'motor', tier: 6, price: 1000, unlockAt: 49, world: 3,
      name: { it: 'Il Motore a Elica', de: 'Der Propellermotor', es: 'El Motor de Hélice' },
      desc: { it: 'Una grande elica di legno e ruggine dietro la sella. Più dai gas, più gira, e la spinta continua anche in aria. Più forte del Cuore della Ruggine.',
              de: 'Ein großer Propeller aus Holz und Rost hinter dem Sattel. Je mehr Gas, desto schneller dreht er, und der Schub geht auch in der Luft weiter. Stärker als das Herz des Rosts.',
              es: 'Una gran hélice de madera y óxido detrás del asiento. Cuanto más aceleras, más gira, y el empuje sigue también en el aire. Más fuerte que el Corazón del Óxido.' },
      stats: { mass: 20, power: 262, topSpeed: 37, energyUse: 3.3, airControl: 38, fuel: 'petrol', drive: 'rear',
               sound: 'vtwin', awdCapable: true, boost: { force: 1950, max: 6.3, regen: 0.55 } },
      visual: { kind: 'propeller_motor', color: '#8b5a2b' }
    },
    {
      id: 'extra_rampino', slot: 'extra', tier: 6, price: 650, unlockAt: null, unlockBoss: 'boss_gabbiere', world: 3,
      name: { it: 'Il rampino del Gabbiere', de: 'Der Enterhaken des Ausgucks', es: 'El garfio del Vigía' },
      desc: { it: 'Trofeo del Gabbiere: un lanciarampini con una catena arrotolata, sopra l\'aliante. Se cadi nel vuoto, una volta per corsa il rampino ti tira sulla terra più vicina.',
              de: 'Trophäe des Ausgucks: ein Enterhakenwerfer mit aufgerollter Kette, über dem Gleiter. Fällst du ins Leere, zieht dich der Haken einmal pro Fahrt auf den nächsten Boden.',
              es: 'Trofeo del Vigía: un lanzagarfios con una cadena enrollada, sobre el planeador. Si caes al vacío, una vez por carrera el garfio te lleva a la tierra más cercana.' },
      stats: { mass: 14, airControl: 48, stewSlots: 6, stewHeal: 1.44, extras: ['horn', 'magnet', 'nitro', 'flamer', 'wings', 'lantern', 'glider', 'grapple'],
               boost: { force: 1800, max: 6.4, regen: 0.42 } },
      visual: { kind: 'grapple_hook', color: '#6e7378' }
    },
    {
      id: 'brakes_paracadute', slot: 'brakes', tier: 6, price: 330, unlockAt: 51, world: 3,
      name: { it: 'Il freno a paracadute', de: 'Die Fallschirmbremse', es: 'El freno de paracaídas' },
      desc: { it: 'Pinze enormi e uno zainetto con un paracadute: quando freni forte, il paracadute si apre dietro di te. Frena più dell\'àncora.',
              de: 'Riesige Bremssättel und ein Rucksack mit Fallschirm: Wenn du stark bremst, geht hinter dir der Schirm auf. Bremst stärker als der Anker.',
              es: 'Pinzas enormes y una mochila con paracaídas: cuando frenas fuerte, el paracaídas se abre detrás de ti. Frena más que el ancla.' },
      stats: { mass: 4, brake: 170 },
      visual: { kind: 'air_brake', color: '#e85d3a' }
    },
    {
      id: 'energy_tempesta', slot: 'energy', tier: 6, price: 620, unlockAt: 52, world: 3,
      name: { it: 'La batteria della tempesta', de: 'Die Sturmbatterie', es: 'La batería de la tormenta' },
      desc: { it: 'Un barattolo di vetro con dentro una piccola tempesta che lampeggia. Va con tutto, dura più della pietra dell\'Ipogeo e ricarica il boost con i fulmini.',
              de: 'Ein Glasgefäß mit einem kleinen, blitzenden Sturm darin. Passt zu allem, hält länger als der Stein des Hypogäums und lädt den Boost mit Blitzen.',
              es: 'Un tarro de cristal con una pequeña tormenta que relampaguea dentro. Va con todo, dura más que la piedra del Hipogeo y recarga el turbo con rayos.' },
      stats: { mass: 9, energyMax: 340, energyType: 'hybrid', useMul: 0.68, hpMax: 22, armorReduce: 0.05, boost: { force: 780, max: 3.4, regen: 0.4 } },
      visual: { kind: 'storm_battery', color: '#8fd3ff' }
    },
    {
      id: 'armor_fulmine', slot: 'armor', tier: 6, price: 560, unlockAt: 53, world: 3,
      name: { it: 'La corazza parafulmine', de: 'Der Blitzableiter-Panzer', es: 'La coraza pararrayos' },
      desc: { it: 'Piastre di rame e parafulmini che crepitano. I colpi si scaricano a terra come un fulmine. Più dura delle ossa di Għar Dalam.',
              de: 'Kupferplatten und knisternde Blitzableiter. Treffer werden wie ein Blitz in den Boden abgeleitet. Härter als die Knochen von Għar Dalam.',
              es: 'Placas de cobre y pararrayos que crepitan. Los golpes se descargan al suelo como un rayo. Más dura que los huesos de Għar Dalam.' },
      stats: { mass: 16, hpMax: 195, armorReduce: 0.42, extras: ['spikes'] },
      visual: { kind: 'lightning_armor', color: '#c8743a' }
    },
    {
      id: 'frame_biplano', slot: 'frame', tier: 6, price: 1200, unlockAt: null, unlockBoss: 'boss_gladiatori', world: 3, geo: 'elefante_exo',
      name: { it: 'Il Biplano Fantasma', de: 'Der Geister-Doppeldecker', es: 'El Biplano Fantasma' },
      desc: { it: 'Trofeo di Fede, Speranza e Carità: due ali con montanti e fili, che brillano di verde. I tre fantasmi liberi ti hanno lasciato il loro coraggio.',
              de: 'Trophäe von Glaube, Hoffnung und Liebe: zwei Flügel mit Streben und Drähten, die grün leuchten. Die drei befreiten Geister haben dir ihren Mut dagelassen.',
              es: 'Trofeo de Fe, Esperanza y Caridad: dos alas con montantes y cables que brillan en verde. Los tres fantasmas liberados te han dejado su valor.' },
      stats: { mass: 38, hpMax: 330, airControl: 86, wheelRadius: 0.43, topSpeed: 5.7, energyMax: 90, grip: 0.13,
               powerMul: 1.86, awd: true, armorReduce: 0.22, extras: ['spikes', 'wings'] },
      visual: { kind: 'biplane_frame', color: '#8fe3b0' }
    },
    {
      id: 'weapon_arpione_cielo', slot: 'weapon', tier: 6, price: 820, unlockAt: 56, world: 3,
      name: { it: 'L\'arpione del cielo', de: 'Die Himmelsharpune', es: 'El arpón del cielo' },
      desc: { it: 'Un arpione veloce che colpisce anche chi vola: zeppelin, aquiloni, paracadutisti. Li tira giù e li stordisce.',
              de: 'Eine schnelle Harpune, die auch Flieger trifft: Zeppeline, Drachen, Fallschirmjäger. Sie holt sie herunter und betäubt sie.',
              es: 'Un arpón rápido que alcanza también a los que vuelan: zepelines, cometas, paracaidistas. Los derriba y los aturde.' },
      stats: { mass: 9, weapon: { kind: 'skyharpoon', dmg: 70, rate: 2.4, range: 16, energy: 1.0 } },
      visual: { kind: 'sky_harpoon', color: '#a9b8c6' }
    },
    {
      id: 'weapon_tuono', slot: 'weapon', tier: 6, price: 950, unlockAt: 57, world: 3,
      name: { it: 'Il cannone del tuono', de: 'Die Donnerkanone', es: 'El cañón del trueno' },
      desc: { it: 'Una catena di fulmini dorati che salta da un nemico all\'altro fino a sei volte e li blocca per un attimo. Il tuono si sente fino a Gozo.',
              de: 'Eine Kette goldener Blitze, die bis zu sechsmal von Gegner zu Gegner springt und sie kurz lähmt. Den Donner hört man bis Gozo.',
              es: 'Una cadena de rayos dorados que salta de un enemigo a otro hasta seis veces y los paraliza un momento. El trueno se oye hasta Gozo.' },
      stats: { mass: 9, weapon: { kind: 'thunder', dmg: 72, rate: 2.4, range: 15, energy: 1.3, chain: 6 } },
      visual: { kind: 'thunder_cannon', color: '#ffd34d' }
    },
    {
      id: 'weapon_missili', slot: 'weapon', tier: 6, price: 1100, unlockAt: 58, world: 3,
      name: { it: 'I missili di ruggine', de: 'Die Rostraketen', es: 'Los misiles de óxido' },
      desc: { it: 'Una rastrelliera di razzi arrugginiti che cercano il nemico da soli, con una lunga scia di fumo, ed esplodono su tutto il gruppo.',
              de: 'Ein Gestell rostiger Raketen, die sich ihren Gegner selbst suchen, mit langer Rauchspur, und über der ganzen Gruppe explodieren.',
              es: 'Un soporte de cohetes oxidados que buscan solos al enemigo, con una larga estela de humo, y explotan sobre todo el grupo.' },
      stats: { mass: 10, weapon: { kind: 'missile', dmg: 120, rate: 2.4, range: 22, energy: 1.4 } },
      visual: { kind: 'rust_missiles', color: '#b7410e' }
    },
    {
      id: 'frame_antigrav', slot: 'frame', tier: 6, price: 1350, unlockAt: 59, world: 3, geo: 'elefante_exo',
      name: { it: 'Il Telaio Antigravità', de: 'Der Antigravitations-Rahmen', es: 'El Chasis Antigravedad' },
      desc: { it: 'Anelli luminosi sotto le ruote e pannelli che fluttuano. Atterra morbido anche dopo i salti più alti. Il telaio più forte del cielo.',
              de: 'Leuchtende Ringe unter den Rädern und schwebende Platten. Landet weich auch nach den höchsten Sprüngen. Der stärkste Rahmen am Himmel.',
              es: 'Anillos luminosos bajo las ruedas y paneles que flotan. Aterriza suave incluso tras los saltos más altos. El chasis más fuerte del cielo.' },
      stats: { mass: 37, hpMax: 345, airControl: 92, wheelRadius: 0.43, topSpeed: 5.9, energyMax: 95, grip: 0.14,
               powerMul: 1.92, awd: true, armorReduce: 0.23, softLanding: 0.6, extras: ['spikes'] },
      visual: { kind: 'hover_frame', color: '#7df9ff' }
    },
    {
      id: 'motor_arca', slot: 'motor', tier: 6, price: 1250, unlockAt: null, unlockBoss: 'boss_ammiraglio', world: 3,
      name: { it: 'Il Cuore dell\'Arca', de: 'Das Herz der Arche', es: 'El Corazón del Arca' },
      desc: { it: 'Trofeo dell\'Ammiraglio: il reattore rosso-arancio che teneva in cielo l\'Arca, chiuso in una gabbia di ruggine. Il motore più potente di tutti.',
              de: 'Trophäe des Admirals: der rot-orange Reaktor, der die Arche am Himmel hielt, in einem Rostkäfig. Der stärkste Motor von allen.',
              es: 'Trofeo del Almirante: el reactor rojo anaranjado que mantenía el Arca en el cielo, en una jaula de óxido. El motor más potente de todos.' },
      stats: { mass: 20, power: 285, topSpeed: 38.5, energyUse: 3.3, airControl: 42, fuel: 'petrol', drive: 'rear',
               sound: 'jet', awdCapable: true, boost: { force: 2100, max: 6.8, regen: 0.6 } },
      visual: { kind: 'arca_core', color: '#ff5a1f' }
    },
    // =============================================================== v16 "Malta nel Tempo": world-4 parts
    // (each one tops its slot: pricier than every older part and at least as good on every measure)
    {
      id: 'armor_cavaliere', slot: 'armor', tier: 6, price: 760, unlockAt: 61, world: 4,
      name: { it: 'La corazza del cavaliere', de: 'Die Ritterrüstung', es: 'La armadura del caballero' },
      desc: { it: 'Piastre d\'acciaio lucido con disegni incisi, fatte nel 1565 e ancora senza un graffio. Più dura della corazza parafulmine.',
              de: 'Polierte Stahlplatten mit eingravierten Mustern, 1565 geschmiedet und immer noch ohne Kratzer. Härter als der Blitzableiter-Panzer.',
              es: 'Placas de acero pulido con dibujos grabados, hechas en 1565 y todavía sin un rasguño. Más dura que la coraza pararrayos.' },
      stats: { mass: 17, hpMax: 240, armorReduce: 0.46, extras: ['spikes'] },
      visual: { kind: 'knight_armor', color: '#c9ccd2' }
    },
    {
      id: 'tires_ingranaggi', slot: 'tires', tier: 6, price: 620, unlockAt: 62, world: 4,
      name: { it: 'Le ruote a ingranaggi', de: 'Die Zahnradreifen aus Messing', es: 'Las ruedas de engranajes' },
      desc: { it: 'Grandi ingranaggi di ottone con denti di gomma. Mordono la strada, il fango e la roccia: tic, tac, tic, tac.',
              de: 'Große Messingzahnräder mit Zähnen aus Gummi. Sie beißen sich in Straße, Schlamm und Fels: tick, tack, tick, tack.',
              es: 'Grandes engranajes de latón con dientes de goma. Muerden la carretera, el barro y la roca: tic, tac, tic, tac.' },
      stats: { traction: 0.17, mass: 8, grip: 1.68, wheelRadius: 0.02, topSpeed: 1.8, hpMax: 44, useMul: 1.04, tracks: true, extras: ['spikes'],
               surf: { rock: 1.47, gravel: 1.4, mud: 1.34, sink: 0.08 } },
      visual: { kind: 'gear_tires', color: '#c79a3a' }
    },
    {
      id: 'brakes_catena', slot: 'brakes', tier: 6, price: 440, unlockAt: 63, world: 4,
      name: { it: 'Il freno a catena del porto', de: 'Die Hafenketten-Bremse', es: 'El freno de cadena del puerto' },
      desc: { it: 'Un pezzo della grande catena del porto, con una piccola àncora. Un tempo fermava le navi, oggi ferma te.',
              de: 'Ein Stück der großen Hafenkette mit einem kleinen Anker. Früher hielt sie Schiffe auf, heute hält sie dich auf.',
              es: 'Un trozo de la gran cadena del puerto, con una pequeña ancla. Antes paraba los barcos, hoy te para a ti.' },
      stats: { mass: 4, brake: 210 },
      visual: { kind: 'chain_brake', color: '#7b8088' }
    },
    {
      id: 'weapon_balestra', slot: 'weapon', tier: 6, price: 1300, unlockAt: 64, world: 4,
      name: { it: 'La balestra d\'assedio', de: 'Die Belagerungs-Armbrust', es: 'La ballesta de asedio' },
      desc: { it: 'Una balestra gigante: la sua freccia lunga come un remo attraversa tutti i nemici in fila.',
              de: 'Eine riesige Armbrust: Ihr Bolzen ist lang wie ein Ruder und geht durch alle Gegner in einer Reihe.',
              es: 'Una ballesta gigante: su flecha, larga como un remo, atraviesa a todos los enemigos en fila.' },
      stats: { mass: 10, weapon: { kind: 'ballista', dmg: 185, rate: 1.7, range: 24, energy: 1.4 } },
      visual: { kind: 'siege_ballista', color: '#8a5f36' }
    },
    {
      id: 'frame_destriero', slot: 'frame', tier: 6, price: 1650, unlockAt: null, unlockBoss: 'boss_basilisco', world: 4, geo: 'elefante_exo',
      name: { it: 'Il Destriero a Molla', de: 'Das Aufzieh-Schlachtross', es: 'El Corcel de Cuerda' },
      desc: { it: 'Trofeo del Basilisco: un cavallo meccanico di ottone. Più vai veloce, più le sue zampe galoppano. Ogni tanto bisogna girare la chiave.',
              de: 'Trophäe des Basilisken: ein mechanisches Pferd aus Messing. Je schneller du fährst, desto schneller galoppieren seine Beine. Ab und zu muss man den Schlüssel drehen.',
              es: 'Trofeo del Basilisco: un caballo mecánico de latón. Cuanto más rápido vas, más galopan sus patas. De vez en cuando hay que girar la llave.' },
      stats: { mass: 37, hpMax: 380, airControl: 98, wheelRadius: 0.43, topSpeed: 6.3, energyMax: 105, grip: 0.15,
               powerMul: 2.02, awd: true, armorReduce: 0.24, softLanding: 0.65, extras: ['spikes', 'wings'] },
      visual: { kind: 'clockwork_steed', color: '#b98a3c' }
    },
    {
      id: 'energy_fusione', slot: 'energy', tier: 6, price: 820, unlockAt: 66, world: 4,
      name: { it: 'La cella a fusione', de: 'Die Fusionszelle', es: 'La célula de fusión' },
      desc: { it: 'Una cella dell\'anno 3000, grande come una bottiglia. Va con tutti i motori e dura quasi per sempre. Quasi.',
              de: 'Eine Zelle aus dem Jahr 3000, so groß wie eine Flasche. Passt zu allen Motoren und hält fast ewig. Fast.',
              es: 'Una célula del año 3000, grande como una botella. Va con todos los motores y dura casi para siempre. Casi.' },
      stats: { mass: 8, energyMax: 410, energyType: 'hybrid', useMul: 0.64, hpMax: 30, armorReduce: 0.06, boost: { force: 860, max: 3.8, regen: 0.45 } },
      visual: { kind: 'fusion_cell', color: '#59f0c8' }
    },
    {
      id: 'susp_magnetica', slot: 'suspension', tier: 6, price: 540, unlockAt: 67, world: 4,
      name: { it: 'Le sospensioni magnetiche', de: 'Die Magnetfederung', es: 'La suspensión magnética' },
      desc: { it: 'Niente molle: solo magneti che si respingono. La moto galleggia sopra le ruote e i colpi non arrivano alla schiena.',
              de: 'Keine Federn mehr, nur Magnete, die sich abstoßen. Das Motorrad schwebt über den Rädern und dein Rücken spürt keine Stöße.',
              es: 'Sin muelles: solo imanes que se repelen. La moto flota sobre las ruedas y los golpes no llegan a la espalda.' },
      stats: { mass: 6, grip: 0.17, hpMax: 52, airControl: 15, suspStiffness: 0.55, suspDamping: 0.9, suspTravel: 0.33 },
      visual: { kind: 'maglev_susp', color: '#6f7dff' }
    },
    {
      id: 'motor_quantico', slot: 'motor', tier: 6, price: 1550, unlockAt: 68, world: 4,
      name: { it: 'Il Motore Quantico', de: 'Der Quantenmotor', es: 'El Motor Cuántico' },
      desc: { it: 'È acceso e spento nello stesso momento. Nessuno sa come funziona, nemmeno Ġużè. Ma funziona, e spinge più del Cuore dell\'Arca.',
              de: 'Er ist gleichzeitig an und aus. Niemand weiß, wie er funktioniert, nicht einmal Ġużè. Aber er funktioniert und schiebt stärker als das Herz der Arche.',
              es: 'Está encendido y apagado al mismo tiempo. Nadie sabe cómo funciona, ni siquiera Ġużè. Pero funciona, y empuja más que el Corazón del Arca.' },
      stats: { mass: 19, power: 315, topSpeed: 40, energyUse: 3.2, airControl: 46, fuel: 'battery', drive: 'rear',
               sound: 'electric', awdCapable: true, boost: { force: 2250, max: 7.3, regen: 0.65 } },
      visual: { kind: 'quantum_motor', color: '#b04dff' }
    },
    {
      id: 'weapon_laser', slot: 'weapon', tier: 6, price: 1500, unlockAt: 69, world: 4,
      name: { it: 'Il laser a prisma', de: 'Der Prismenlaser', es: 'El láser de prisma' },
      desc: { it: 'Un raggio di tutti i colori che esce da un prisma di vetro. Arriva lontanissimo e non fa rumore: solo «ziiip».',
              de: 'Ein Strahl in allen Farben, der aus einem Glasprisma kommt. Er reicht sehr weit und macht kein Geräusch, nur „ziiip“.',
              es: 'Un rayo de todos los colores que sale de un prisma de cristal. Llega lejísimos y no hace ruido: solo «ziiip».' },
      stats: { mass: 9, weapon: { kind: 'laser', dmg: 85, rate: 4, range: 27, energy: 1.0 } },
      visual: { kind: 'prism_laser', color: '#ff4fd8' }
    },
    {
      id: 'extra_nonnabot', slot: 'extra', tier: 6, price: 900, unlockAt: null, unlockBoss: 'boss_nonna3000', world: 4,
      name: { it: 'La piccola Nonna-Bot', de: 'Der kleine Nonna-Bot', es: 'La pequeña Nonna-Bot' },
      desc: { it: 'Trofeo di Nonna 3000: una piccola nonna robot sul portapacchi, accanto al rampino. Se stai male, una volta per corsa ti dà un cucchiaio di stuffat caldo.',
              de: 'Trophäe von Nonna 3000: eine kleine Roboter-Oma auf dem Gepäckträger, neben dem Enterhaken. Wenn es dir schlecht geht, gibt sie dir einmal pro Fahrt einen Löffel heißen Eintopf.',
              es: 'Trofeo de Nonna 3000: una pequeña abuela robot en el portaequipajes, junto al garfio. Si estás mal, una vez por carrera te da una cucharada de estofado caliente.' },
      stats: { mass: 14, airControl: 53, stewSlots: 7, stewHeal: 1.5, extras: ['horn', 'magnet', 'nitro', 'flamer', 'wings', 'lantern', 'glider', 'grapple', 'nonnabot'],
               boost: { force: 1900, max: 6.9, regen: 0.46 } },
      visual: { kind: 'nonna_bot', color: '#ff9ab0' }
    },
    {
      id: 'tires_ologramma', slot: 'tires', tier: 6, price: 800, unlockAt: 71, world: 4,
      name: { it: 'Le gomme a ologramma', de: 'Die Hologrammreifen', es: 'Los neumáticos de holograma' },
      desc: { it: 'Sono fatte di luce, ma tengono la strada meglio della gomma vera. Non si bucano mai, perché non esistono davvero.',
              de: 'Sie sind aus Licht gemacht, haften aber besser als echter Gummi. Sie bekommen nie einen Platten, denn es gibt sie eigentlich gar nicht.',
              es: 'Están hechos de luz, pero se agarran mejor que la goma de verdad. Nunca se pinchan, porque en realidad no existen.' },
      stats: { traction: 0.21, mass: 7, grip: 1.76, wheelRadius: 0.02, topSpeed: 2.2, hpMax: 55, useMul: 1.03, tracks: true, extras: ['spikes'],
               surf: { rock: 1.54, gravel: 1.47, mud: 1.41, sink: 0.06 } },
      visual: { kind: 'holo_tires', color: '#46e8ff' }
    },
    {
      id: 'frame_tempo', slot: 'frame', tier: 6, price: 2000, unlockAt: 72, world: 4, geo: 'elefante_exo',
      name: { it: 'La Macchina del Tempo', de: 'Die Zeitmaschine', es: 'La Máquina del Tiempo' },
      desc: { it: 'Un telaio di ottone e vetro con un grande quadrante e bobine che brillano. Quando atterri, il tempo rallenta un attimo e non senti il colpo.',
              de: 'Ein Rahmen aus Messing und Glas mit einem großen Zifferblatt und leuchtenden Spulen. Wenn du landest, wird die Zeit kurz langsamer und du spürst den Stoß nicht.',
              es: 'Un chasis de latón y cristal con una gran esfera y bobinas que brillan. Cuando aterrizas, el tiempo se ralentiza un momento y no notas el golpe.' },
      stats: { mass: 36, hpMax: 420, airControl: 106, wheelRadius: 0.43, topSpeed: 6.8, energyMax: 118, grip: 0.16,
               powerMul: 2.14, awd: true, armorReduce: 0.25, softLanding: 0.8, extras: ['spikes', 'wings'] },
      visual: { kind: 'time_frame', color: '#e2b85a' }
    },
    {
      id: 'extra_riavvolgi', slot: 'extra', tier: 6, price: 1200, unlockAt: 73, world: 4,
      name: { it: 'L\'orologio che riavvolge', de: 'Die Rückspul-Uhr', es: 'El reloj que rebobina' },
      desc: { it: 'Un enorme orologio da tasca, legato sopra tutto il resto. Quando la tua moto si distrugge, una volta per corsa il tempo torna indietro di qualche secondo.',
              de: 'Eine riesige Taschenuhr, über allem anderen festgebunden. Wenn dein Motorrad zerstört wird, läuft die Zeit einmal pro Fahrt ein paar Sekunden zurück.',
              es: 'Un enorme reloj de bolsillo, atado encima de todo lo demás. Cuando tu moto se destruye, una vez por carrera el tiempo retrocede unos segundos.' },
      stats: { mass: 14, airControl: 58, stewSlots: 8, stewHeal: 1.56,
               extras: ['horn', 'magnet', 'nitro', 'flamer', 'wings', 'lantern', 'glider', 'grapple', 'nonnabot', 'rewind'],
               boost: { force: 2000, max: 7.4, regen: 0.5 } },
      visual: { kind: 'rewind_watch', color: '#f0cf72' }
    },
    {
      id: 'weapon_lancette', slot: 'weapon', tier: 6, price: 1800, unlockAt: 74, world: 4,
      name: { it: 'Le lancette volanti', de: 'Die fliegenden Uhrzeiger', es: 'Las agujas voladoras' },
      desc: { it: 'Due lancette d\'orologio lunghe come spade: volano avanti, tornano indietro e colpiscono due volte. Chi viene colpito si muove più piano.',
              de: 'Zwei Uhrzeiger, lang wie Schwerter: Sie fliegen nach vorn, kommen zurück und treffen zweimal. Wer getroffen wird, bewegt sich langsamer.',
              es: 'Dos agujas de reloj largas como espadas: vuelan hacia delante, vuelven y golpean dos veces. Quien recibe el golpe se mueve más despacio.' },
      stats: { mass: 10, weapon: { kind: 'clockblade', dmg: 150, rate: 2.4, range: 24, energy: 1.4 } },
      visual: { kind: 'clock_hands', color: '#f5e1a4' }
    },
    {
      id: 'motor_eterno', slot: 'motor', tier: 6, price: 1900, unlockAt: null, unlockBoss: 'boss_orologiaio', world: 4,
      name: { it: 'Il Motore Eterno', de: 'Der ewige Motor', es: 'El Motor Eterno' },
      desc: { it: 'Trofeo dell\'Orologiaio del Diavolo: un piccolo sole d\'oro chiuso in una gabbia di anelli. Gira da sempre e non si fermerà mai.',
              de: 'Trophäe des Uhrmachers des Teufels: eine kleine goldene Sonne in einem Käfig aus Ringen. Er dreht sich schon immer und wird nie stehen bleiben.',
              es: 'Trofeo del Relojero del Diablo: un pequeño sol de oro encerrado en una jaula de anillos. Gira desde siempre y no se parará nunca.' },
      stats: { mass: 18, power: 350, topSpeed: 41.5, energyUse: 3.1, airControl: 50, fuel: 'battery', drive: 'rear',
               sound: 'jet', awdCapable: true, boost: { force: 2450, max: 7.9, regen: 0.7 } },
      visual: { kind: 'eternity_engine', color: '#ffd35a' }
    }
  ];

  // ------------------------------------------------------------------ helpers
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function round(v, d) { var m = Math.pow(10, d); return Math.round(v * m) / m; }
  function num(v) { return (typeof v === 'number' && isFinite(v)) ? v : 0; }
  function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  function saveObj() { return RB.save || null; }
  function persist() { try { if (RB.store && RB.store.save) RB.store.save(); } catch (e) { /* ignore */ } }

  function levelList() {
    try { var L = RB.levels && RB.levels.list; return (L && L.length) ? L : null; } catch (e) { return null; }
  }
  // level position (1..30) → level id; with fewer levels (v1 data) the 30 positions are spread proportionally
  function levelIdAt(n) {
    if (!n) return null;
    if (n > LEVEL_COUNT + W2_COUNT + W3_COUNT) { // v16: positions 61..75 = world 4 ("Malta nel Tempo")
      var W4 = null;
      try { W4 = RB.levels && RB.levels.world4; } catch (e) { W4 = null; }
      var k4 = clamp(n - LEVEL_COUNT - W2_COUNT - W3_COUNT, 1, W4_LEVEL_IDS.length);
      if (W4 && W4.length >= k4) return W4[k4 - 1].id;
      return W4_LEVEL_IDS[k4 - 1];
    }
    if (n > LEVEL_COUNT + W2_COUNT) {            // v14: positions 46..60 = world 3 ("Malta nel Cielo")
      var W3 = null;
      try { W3 = RB.levels && RB.levels.world3; } catch (e) { W3 = null; }
      var k3 = clamp(n - LEVEL_COUNT - W2_COUNT, 1, W3_LEVEL_IDS.length);
      if (W3 && W3.length >= k3) return W3[k3 - 1].id;
      return W3_LEVEL_IDS[k3 - 1];
    }
    if (n > LEVEL_COUNT) {                       // v13: positions 31..45 = world 2 ("Malta di Sotto")
      var W2 = null;
      try { W2 = RB.levels && RB.levels.world2; } catch (e) { W2 = null; }
      if (W2 && W2.length) return W2[clamp(n - LEVEL_COUNT, 1, W2.length) - 1].id;
      return null;
    }
    var L = levelList();
    var ids = L ? null : V1_LEVEL_IDS;
    var len = L ? L.length : ids.length;
    var idx = len >= LEVEL_COUNT ? Math.min(n, len) - 1 : Math.round((clamp(n, 1, LEVEL_COUNT) - 1) * (len - 1) / (LEVEL_COUNT - 1));
    idx = clamp(idx, 0, len - 1);
    return L ? L[idx].id : ids[idx];
  }
  function levelDone(id) {
    var s = saveObj();
    var lv = id && s && s.levels ? s.levels[id] : null;
    return !!(lv && lv.done);
  }
  function levelDef(id) {
    try { return (RB.levels && RB.levels.get) ? RB.levels.get(id) : null; } catch (e) { return null; }
  }
  function levelName(levelId) {
    var d = levelDef(levelId);
    if (d && d.name) return d.name;
    return { it: levelId, de: levelId };
  }

  // derived fields: unlockLevel (lazy getter so it follows levels.js order), maxUpgrade
  LIST.forEach(function (p) {
    Object.defineProperty(p, 'unlockLevel', {
      enumerable: true, configurable: true,
      get: function () { return p.unlockAt ? levelIdAt(p.unlockAt) : null; }
    });
  });

  var BY_ID = {};
  for (var i = 0; i < LIST.length; i++) BY_ID[LIST[i].id] = LIST[i];

  function get(id) { return (id && has(BY_ID, id)) ? BY_ID[id] : null; }

  function bySlot(slot) {
    var out = [];
    for (var k = 0; k < LIST.length; k++) if (LIST[k].slot === slot) out.push(LIST[k]);
    return out;
  }

  // resolve a loadout to part objects; invalid / missing / wrong-slot ids fall back to the starter part
  function resolve(loadout) {
    var lo = (loadout && typeof loadout === 'object') ? loadout : {};
    var parts = {};
    for (var k = 0; k < SLOTS.length; k++) {
      var slot = SLOTS[k];
      var p = get(lo[slot]);
      if (!p || p.slot !== slot) p = BY_ID[STARTER[slot]];
      parts[slot] = p;
    }
    return parts;
  }

  function fuelOk(motorFuel, energyType) {
    if (energyType === 'hybrid') return true;
    return motorFuel === energyType;
  }

  // ------------------------------------------------------------------ upgrades
  /*
   * Each upgrade level multiplies the part's own contribution to its main stats:
   *   frame      hpMax +10 %, airControl +8 %, armorReduce +10 %
   *   motor      power +10 %, topSpeed +4 %, airControl +8 %, afterburner force +6 %
   *   energy     energyMax +10 %, consumption −2 %, boost duration +8 %
   *   tires      grip +5 %, hpMax +10 %
   *   brakes     brake +10 %
   *   suspension hpMax +10 %, grip +10 %, airControl +10 %, damping +0.02, travel +3 %
   *   armor      hpMax +10 %, armorReduce +10 %
   *   weapon     damage +10 %, fire rate +5 %, range +3 % (and hp/armour of the shield +10 %)
   *   extra      airControl +10 %, boost force +8 % and duration +8 %, stew heal +5 %
   * Global clamps (power ≤ 240, topSpeed ≤ 34, grip ≤ 1.5 …) keep a maxed end-game bike sane.
   */
  var UPG = {
    frame:      { hpMax: 0.10, airControl: 0.08, armorReduce: 0.10 },
    motor:      { power: 0.10, topSpeed: 0.04, airControl: 0.08, boostForce: 0.06 },
    energy:     { energyMax: 0.10, useMul: -0.02, boostMax: 0.08, hpMax: 0.10, armorReduce: 0.10 },
    tires:      { grip: 0.05, hpMax: 0.10, traction: 0.02, surf: 0.04 },
    brakes:     { brake: 0.10 },
    suspension: { hpMax: 0.10, grip: 0.10, airControl: 0.10, suspDamping: 0.02, suspTravel: 0.03 },
    armor:      { hpMax: 0.10, armorReduce: 0.10 },
    weapon:     { dmg: 0.10, rate: 0.05, range: 0.03, hpMax: 0.10, armorReduce: 0.10 },
    extra:      { airControl: 0.10, boostForce: 0.08, boostMax: 0.08, stewHeal: 0.05 }
  };

  // can this part be upgraded at all? (parts with nothing to improve — "none", horn, magnet — cannot)
  function computeMaxUpgrade(p) {
    var u = UPG[p.slot] || {}, st = p.stats || {};
    if (p.price === 0 && p.visual && p.visual.kind === 'none') return 0;
    for (var k in u) {
      if (!has(u, k)) continue;
      if (k === 'boostForce' || k === 'boostMax') { if (st.boost) return MAX_UPGRADE; continue; }
      if (k === 'dmg' || k === 'rate' || k === 'range') { if (st.weapon) return MAX_UPGRADE; continue; }
      if (k === 'useMul') continue;                     // efficiency alone is not worth a pip
      if (k === 'suspDamping' || k === 'suspTravel') { if (p.slot === 'suspension' && p.id !== 'susp_rigid') return MAX_UPGRADE; continue; }
      if (num(st[k]) > 0) return MAX_UPGRADE;
    }
    return 0;
  }
  LIST.forEach(function (p) { p.maxUpgrade = computeMaxUpgrade(p); });

  // upgrade basis: the sticker price, but never below a tier floor (so the free starter parts are not dirt cheap)
  var TIER_BASIS = [0, 40, 60, 90, 130, 180, 240];
  var UPG_COST_MUL = [0, 0.25, 0.35, 0.5, 0.7, 0.95,   // sum 2.75 × basis to max a part (levels 1..5)
                      1.5, 2.2, 3.0, 4.0, 5.5,         // Follia 6..10: another 16.2 × basis — very expensive
                      8, 11, 15, 20, 27,               // Leggenda 11..15: another 81 × basis — legendary
                      36, 47, 60, 76, 95];             // Eterno 16..20: another 314 × basis — for all eternity
  function upgradeBasis(p) { return Math.max(num(p.price), TIER_BASIS[clamp(p.tier || 1, 1, 6)]); }
  function round5(v) { return Math.max(5, Math.round(v / 5) * 5); }

  function upgradesSrc(opt) {
    if (opt && typeof opt === 'object') return opt;
    var s = saveObj();
    return (s && s.upgrades && typeof s.upgrades === 'object') ? s.upgrades : {};
  }
  function levelOf(p, ups) {
    if (!p) return 0;
    var l = Math.floor(num(ups[p.id]));
    return clamp(l, 0, p.maxUpgrade || 0);
  }
  function upgradeLevel(id) { return levelOf(get(id), upgradesSrc(null)); }

  function upgradeCost(id, toLevel) {
    var p = get(id);
    if (!p || !p.maxUpgrade) return null;
    var to = (toLevel == null) ? upgradeLevel(id) + 1 : Math.floor(num(toLevel));
    if (to < 1 || to > p.maxUpgrade) return null;
    return round5(upgradeBasis(p) * UPG_COST_MUL[to]);
  }
  // total scrap to take a part from level `from` (default 0) to `to` (default max)
  function upgradeCostTotal(id, from, to) {
    var p = get(id); if (!p || !p.maxUpgrade) return 0;
    var a = from == null ? 0 : from, b = to == null ? p.maxUpgrade : to, t = 0;
    for (var l = a + 1; l <= b; l++) t += upgradeCost(id, l) || 0;
    return t;
  }

  // the part's stats with upgrade level L applied (fresh objects, original untouched)
  function upgradedStats(p, L) {
    var st = p.stats || {}, out = {}, k;
    for (k in st) if (has(st, k)) out[k] = st[k];
    if (!L) return out;
    var u = UPG[p.slot] || {}, legg = Math.max(0, Math.min(L, MAX_UPGRADE) - FOLLIA_MAX), ete = Math.max(0, Math.min(L, MAX_UPGRADE) - LEGGENDA_MAX);
    L = levelFactor(L);
    // tyre bite off-road and the traction bonus stop at the Follia peak (more of it only makes the bike rear up on rock);
    // from level 11 a tyre gets grippier on the road, faster, tougher, thriftier and sinks less into mud instead
    var Lt = p.slot === 'tires' ? Math.min(L, levelFactor(FOLLIA_MAX)) : L;
    if (has(u, 'surf')) out.surfUp = u.surf * Lt;                                  // tyres: better bite on rock / gravel / mud
    if (has(u, 'traction')) out.traction = num(st.traction) + u.traction * Lt;  // tyres bite harder: + power at the road
    ['hpMax', 'airControl', 'armorReduce', 'power', 'topSpeed', 'energyMax', 'grip', 'brake'].forEach(function (key) {
      if (has(u, key) && num(st[key]) > 0) out[key] = st[key] * (1 + u[key] * L);
    });
    if (legg && has(u, 'hpMax')) out.hpMax = num(out.hpMax) + LEGG_HP * legg + (p.slot === 'armor' ? ETERNO_ARMOR_HP : ETERNO_HP) * ete;     // Leggenda / Eterno: reinforced part
    if (legg && p.slot === 'suspension' && p.id !== 'susp_rigid') out.softLanding = LEGG_SUSP_SOFT * legg;
    if (legg && p.slot === 'tires') {
      out.topSpeed = num(out.topSpeed) + LEGG_TIRE_SPEED * legg;
      out.useMul = (num(st.useMul) || 1) * Math.pow(0.985, legg);
      out.sinkMul = Math.pow(0.93, legg);
    }
    if (legg && p.slot === 'motor') out.energyUse = num(st.energyUse) * Math.pow(0.97, legg);    // from level 11 the motor sips
    if (has(u, 'useMul') && has(st, 'useMul')) out.useMul = st.useMul * (1 + u.useMul * (L - 3 * ete)) * Math.pow(0.95, ete);
    if (has(u, 'suspDamping') && has(st, 'suspDamping')) out.suspDamping = st.suspDamping + u.suspDamping * L;
    if (has(u, 'suspTravel') && has(st, 'suspTravel')) out.suspTravel = st.suspTravel * (1 + u.suspTravel * L);
    if (has(u, 'stewHeal') && has(st, 'stewHeal')) out.stewHeal = st.stewHeal * (1 + u.stewHeal * L);
    if (st.boost) {
      out.boost = {
        force: num(st.boost.force) * (1 + num(u.boostForce) * L),
        max: num(st.boost.max) * (1 + num(u.boostMax) * L),
        regen: num(st.boost.regen)
      };
    }
    if (st.weapon) {
      out.weapon = {
        kind: st.weapon.kind,
        dmg: st.weapon.dmg * (1 + num(u.dmg) * L),
        rate: st.weapon.rate * (1 + num(u.rate) * L),
        range: st.weapon.range * (1 + num(u.range) * L),
        energy: st.weapon.energy,
        chain: st.weapon.chain || 0
      };
    }
    return out;
  }

  // ------------------------------------------------------------------ wear
  var WEAR_ZONES = ['motor', 'wheels', 'frame'];
  function wearSrc(opt) {
    var src = opt;
    if (src === undefined) { var s = saveObj(); src = s && s.wear; }
    var w = {};
    WEAR_ZONES.forEach(function (z) { w[z] = clamp(num(src && src[z]), 0, 1); });
    return w;
  }

  // ------------------------------------------------------------------ compatibility
  var MSG_OK = { it: 'Tutto compatibile. Si parte!', de: 'Alles passt zusammen. Los geht\'s!', es: 'Todo compatible. ¡En marcha!' };

  function compat(loadout) {
    var P = resolve(loadout);
    var fuel = P.motor.stats.fuel || 'battery';
    var et = P.energy.stats.energyType || 'battery';
    if (fuelOk(fuel, et)) return { ok: true, code: 'ok', msg: MSG_OK };
    if (fuel === 'petrol' && (P.motor.visual.kind === 'jet' || P.motor.visual.kind === 'rocket')) {
      return {
        ok: false, code: 'jet_on_battery',
        msg: { it: P.motor.visual.kind === 'rocket'
                 ? 'Il razzo vuole carburante, non una batteria! Monta una tanica, un serbatoio o una cella ibrida.'
                 : 'La turbina vuole carburante, non una batteria! Monta una tanica, un serbatoio o una cella ibrida.',
               de: P.motor.visual.kind === 'rocket'
                 ? 'Die Rakete will Treibstoff, keine Batterie! Bau einen Kanister, einen Tank oder eine Hybridzelle ein.'
                 : 'Die Turbine will Treibstoff, keine Batterie! Bau einen Kanister, einen Tank oder eine Hybridzelle ein.' }
      };
    }
    if (fuel === 'petrol') {
      return {
        ok: false, code: 'petrol_on_battery',
        msg: { it: 'Il motore a benzina non funziona con la batteria! Monta una tanica, un serbatoio o una cella ibrida.',
               de: 'Der Benzinmotor läuft nicht mit der Batterie! Bau einen Kanister, einen Tank oder eine Hybridzelle ein.',
               es: '¡El motor de gasolina no funciona con batería! Monta un bidón, un depósito o una celda híbrida.' }
      };
    }
    return {
      ok: false, code: 'electric_on_petrol',
      msg: { it: 'Il motore elettrico non va a benzina! Monta una batteria o una cella ibrida.',
             de: 'Der Elektromotor fährt nicht mit Benzin! Bau eine Batterie oder eine Hybridzelle ein.',
             es: '¡El motor eléctrico no va con gasolina! Monta una batería o una celda híbrida.' }
    };
  }

  // ------------------------------------------------------------------ stats
  // wrong fuel: the engine only coughs and sputters — always clearly worse than the stock bike
  var MISMATCH = { power: 0.2, powerCap: 18, topSpeed: 0.45, topSpeedCap: 6, energyUse: 1.8 };

  // v5 "Fuoristrada": grip multiplier per terrain surface (physics: surface zones 'rock' | 'gravel' | 'mud' and
  // boulder / rock solids) and how deep the tyre sinks into mud (1 = a thin city tyre, slows the bike most).
  // Parts may override with stats.surf; otherwise the tyre's visual kind decides.
  var SURF = {
    old_city: { rock: 0.45, gravel: 0.42, mud: 0.38, sink: 1 },
    knobby:   { rock: 0.86, gravel: 0.96, mud: 0.8, sink: 0.6 },
    fat:      { rock: 0.88, gravel: 0.98, mud: 0.95, sink: 0.35 },
    spiked:   { rock: 1.0, gravel: 0.88, mud: 0.74, sink: 0.55 },
    tracks:   { rock: 1.25, gravel: 1.2, mud: 1.15, sink: 0.15 }
  };
  function surfaceGrip(tirePart, tireStats, susp) {
    var base = (tireStats && tireStats.surf) || SURF[tirePart.visual && tirePart.visual.kind] || SURF.old_city;
    // a suspension that keeps the tyre on the ground helps on broken rock and scree (up to +8 %)
    var sb = 0.08 * clamp((num(susp && susp.suspTravel) - 0.03) / 0.25, 0, 1);
    var up = num(tireStats && tireStats.surfUp);                     // v13: tyre upgrades bite harder off-road
    return { rock: round(soft(base.rock * (1 + sb) * (1 + up), 0, 2, 0.6, 2.5), 3), gravel: round(soft(base.gravel * (1 + sb) * (1 + up), 0, 2, 0.6, 2.5), 3),
             mud: round(soft(base.mud * (1 + up), 0, 2, 0.6, 2.5), 3), sink: round(base.sink / (1 + up) * (num(tireStats && tireStats.sinkMul) || 1), 3) };
  }

  function combineBoosts(list) {
    if (!list.length) return null;
    var forces = list.map(function (b) { return num(b.force); }).sort(function (a, b) { return b - a; });
    var force = forces[0];
    for (var k = 1; k < forces.length; k++) force += forces[k] * 0.25;
    var max = 0, regen = 0;
    list.forEach(function (b) { max += num(b.max); regen += num(b.regen); });
    return {
      force: Math.round(soft(force, 300, 2600, 1000, 12000)),
      max: round(soft(max, 1.5, 9, 6, 45), 2),
      regen: round(soft(regen, 0.05, 1, 0.6, 2), 3)
    };
  }

  // v16 soft ceiling: up to `knee` a value counts in full, above it less and less, never reaching knee + room.
  // So a maxed bike stays rideable, but no upgrade level is ever wasted (a hard clamp swallowed them).
  // (power and top speed get little room: beyond ~620 / ~52 m/s the tyres only spin and the front wheel lifts)
  function soft(v, lo, knee, room, scale) {
    if (v <= knee) return Math.max(lo, v);
    var x = v - knee;
    return knee + room * x / (x + scale);
  }

  // opts: {upgrades:{partId:lvl}, wear:{motor,wheels,frame}} — default to RB.save.upgrades / RB.save.wear;
  // pass {upgrades:{}, wear:null} for the pristine catalogue numbers.
  function computeStats(loadout, opts) {
    opts = opts || {};
    var P = resolve(loadout);
    var ups = upgradesSrc(opts.upgrades);
    var wear = wearSrc(has(opts, 'wear') ? opts.wear : undefined);

    var S = {}, L = {};
    for (var q = 0; q < SLOTS.length; q++) {
      var sl = SLOTS[q];
      L[sl] = levelOf(P[sl], ups);
      S[sl] = upgradedStats(P[sl], L[sl]);
    }
    var frame = S.frame, motor = S.motor, energy = S.energy;

    var sum = { mass: RIDER_MASS, power: 0, topSpeed: 0, grip: 0, brake: 0, energyMax: 0, hpMax: 0, airControl: 0, wheelRadius: 0, armorReduce: 0 };
    var extras = [], boosts = [];
    var ok = fuelOk(motor.fuel || 'battery', energy.energyType || 'battery');
    var stewSlots = 0, stewHeal = 1;

    for (var k = 0; k < SLOTS.length; k++) {
      var st = S[SLOTS[k]];
      for (var key in sum) if (has(sum, key)) sum[key] += num(st[key]);
      if (st.extras) st.extras.forEach(function (e) { if (extras.indexOf(e) < 0) extras.push(e); });
      if (st.boost) {
        // an engine's afterburner does nothing when it is starved of the right fuel
        if (!(SLOTS[k] === 'motor' && !ok)) boosts.push(st.boost);
      }
      stewSlots += num(st.stewSlots);
      if (st.stewHeal) stewHeal *= st.stewHeal;
    }

    var power = sum.power * (frame.powerMul || 1) * (1 + num(S.tires.traction));   // v13: tyres put power down
    var topSpeed = sum.topSpeed;
    var energyUse = num(motor.energyUse) * (energy.useMul || 1) * (S.tires.useMul || 1);   // v5: tracks are thirsty
    if (!ok) {
      power = Math.min(power * MISMATCH.power, MISMATCH.powerCap);
      topSpeed = Math.min(topSpeed * MISMATCH.topSpeed, MISMATCH.topSpeedCap);
      energyUse *= MISMATCH.energyUse;
    }

    var drive = motor.drive || 'front';
    if (frame.awd && motor.awdCapable) drive = 'awd';

    // pristine (unworn) values, then persistent wear: motor → power, wheels → grip, frame → hpMax
    // (v14 / v16: the ceilings are soft, see soft())
    var powerU = soft(power, 6, 600, 60, 1500), gripU = soft(sum.grip, 0.6, 2, 0.5, 4), hpU = soft(sum.hpMax, 60, 2400, 4000, 4500);
    var powerW = Math.max(5, powerU * (1 - 0.5 * wear.motor));
    var gripW = Math.max(0.42, gripU * (1 - 0.3 * wear.wheels));
    var hpW = Math.max(39, hpU * (1 - 0.35 * wear.frame));

    var susp = S.suspension;
    var visual = {}, colors = {}, ids = {};
    for (var s = 0; s < SLOTS.length; s++) {
      var v = P[SLOTS[s]].visual || {};
      visual[SLOTS[s]] = v.kind || 'none';
      colors[SLOTS[s]] = v.color || null;
      ids[SLOTS[s]] = P[SLOTS[s]].id;
    }
    try { Object.defineProperty(visual, 'parts', { value: ids }); } catch (e) { /* the pictures of the kinds do */ }      // which part of the kind it is, for the painted parts (render.js); hidden, so that lists of the kinds stay as they are

    var weapon = null;
    if (S.weapon.weapon) {
      var w = S.weapon.weapon;
      weapon = { kind: w.kind, dmg: round(w.dmg, 1), rate: round(w.rate, 2), range: round(w.range, 2), energy: round(num(w.energy), 2),
                 level: L.weapon, chain: w.chain || 0 };
    }

    return {
      drive: drive,
      power: round(powerW, 1),
      topSpeed: round(soft(topSpeed, 4, 50, 2.5, 45), 2),
      mass: round(clamp(sum.mass, 75, 260), 1),
      wheelRadius: round(clamp(sum.wheelRadius, 0.34, 0.5), 3),
      grip: round(gripW, 3),
      suspStiffness: clamp(num(susp.suspStiffness), 0, 1),
      suspDamping: round(clamp(num(susp.suspDamping), 0, 1), 3),
      suspTravel: round(clamp(num(susp.suspTravel) || 0.03, 0.03, 0.4), 3),
      brake: round(soft(sum.brake, 10, 1000, 400, 800), 1),   // v14: room for Leggenda brakes
      brakeFrontOnly: !!P.brakes.stats.brakeFrontOnly,
      energyType: energy.energyType || 'battery',
      energyMax: Math.round(soft(sum.energyMax, 20, 2400, 2000, 3000)),
      energyUse: round(clamp(energyUse, 0.3, 6), 3),
      boost: combineBoosts(boosts),
      hpMax: Math.round(hpW),
      airControl: round(soft(sum.airControl, 20, 200, 80, 500), 1),
      extras: extras,
      sound: motor.sound || 'electric_weak',
      visual: visual,
      // --- v2 ---
      armorReduce: round(clamp(sum.armorReduce, 0, 0.75), 3),   // fraction of all damage absorbed
      weapon: weapon,                                          // null | {kind,dmg,rate,range,energy,level}
      stewMax: STEW_BASE + stewSlots,                          // stew capacity (stew pot adds room)
      stewHeal: round(stewHeal, 3),                            // × heal of one stew (45 hp, wear 0.25)
      upgrades: L,                                             // upgrade level per slot (render/ui pips)
      wear: wear,                                              // persistent wear applied here
      unworn: { power: round(powerU, 1), grip: round(gripU, 3), hpMax: Math.round(hpU) },  // before wear
      // --- extensions (v1) ---
      colors: colors,              // optional tint per slot (render may use)
      ids: ids,                    // resolved part ids per slot
      fuelOk: ok,                  // false → motor/energy mismatch (audio/render may sputter)
      motorFuel: motor.fuel || 'battery',
      // --- v5 "Fuoristrada" ---
      frameGeo: P.frame.geo || null,
      sail: num(frame.sail),                                   // v13: Il Veliero — wind → thrust (physics)
      waterSkim: !!frame.waterSkim,                            // v13: Il Luzzu Volante — skims over water (physics)
      softLanding: round(clamp(num(frame.softLanding) + num(susp.softLanding), 0, 1), 3),   // v14: Il Telaio Antigravità — softer landings (physics)
      tireLift: round(clamp(num(S.tires.wheelRadius), 0, 0.12), 3),   // v13: tyre height (physics keeps the frame low)                           // v13: physics geometry override (else the frame's visual kind)
      tracks: !!S.tires.tracks,                                // tank tracks: belt rollers + coupled wheels (physics)
      surfaceGrip: surfaceGrip(P.tires, S.tires, susp)         // {rock, gravel, mud, sink} grip × per surface
    };
  }

  // ------------------------------------------------------------------ ratings (0..10 for UI bars)
  // effective fire power of a weapon (dmg × rate × what the kind does on top: splash, chains, stun, contact only)
  var KIND_K = { ram: 0.5, flamer: 1.0, pastizzi: 1.3, scrap: 1.0, harpoon: 1.65, tesla: 1.5, saw: 1.2, gatling: 1.1, fuochi: 1.3, fulmine: 1.6,
                 skyharpoon: 1.7, thunder: 1.6, missile: 1.45,   // v14: hits flyers + stun / chain 6 + stun / homing splash
                 ballista: 1.55, laser: 1.55, clockblade: 1.75 };   // v16: pierces a whole line / long beam / dmg per pass, hits twice + slows
  function firePower(w) {
    if (!w) return 0;
    var k = KIND_K[w.kind] || 1, chain = (w.kind === 'tesla' || w.kind === 'fulmine' || w.kind === 'thunder') ? 1 + 0.15 * (num(w.chain) || 3) / 3 : 1;
    return num(w.dmg) * num(w.rate) * k * chain;
  }
  function lin(v, a, b) { return clamp((v - a) / (b - a) * 10, 0, 10); }
  function rating(stats) {
    var s = stats || computeStats(null);
    var pw = s.power / Math.max(1, s.mass);                 // power-to-weight (N·m per kg)
    var boostBonus = s.boost ? s.boost.force / 1600 * 1.0 : 0;
    var brakeScore = lin(s.brake, 0, 120) * (s.brakeFrontOnly ? 0.6 : 1);
    var gripScore = lin(s.grip, 0.6, 1.5) * 0.6 + brakeScore * 0.25 + lin(s.suspTravel, 0, 0.28) * 0.15;
    var rangeSec = s.energyMax / Math.max(0.1, s.energyUse);
    var effHp = s.hpMax / (1 - clamp(num(s.armorReduce), 0, 0.75));   // hp the bike can really soak
    var dps = firePower(s.weapon);
    return {
      speed: round(lin(s.topSpeed, 4, 40), 1),             // v13: scales leave room for the Follia parts
      accel: round(clamp(lin(pw, 0.15, 1.45) + boostBonus, 0, 10), 1),
      grip: round(clamp(gripScore, 0, 10), 1),
      armor: round(lin(effHp, 50, 380), 1),
      range: round(lin(rangeSec, 10, 85), 1),
      firepower: round(lin(dps, 0, 250), 1),
      air: round(lin(s.airControl, 20, 160), 1)
    };
  }

  // ------------------------------------------------------------------ unlocks
  function bossDefeated(type) {
    if (!type) return true;
    var s = saveObj();
    if (s && s.bosses && s.bosses[type]) return true;
    // finishing the boss level requires beating its boss (finishLocked), so a cleared boss level counts too
    var L = levelList();
    if (L) {
      try { L = L.concat((RB.levels && RB.levels.world2) || [], (RB.levels && RB.levels.world3) || [], (RB.levels && RB.levels.world4) || [], (RB.levels && RB.levels.bonus) || []); } catch (e) { /* keep world 1 */ }
      for (var k = 0; k < L.length; k++) {
        var d = L[k];
        if (d && d.boss && d.boss.type === type && levelDone(d.id)) return true;
      }
    }
    return false;
  }
  function bossName(type) { return (BOSSES[type] && BOSSES[type].name) || { it: type, de: type }; }

  function isOwned(id) {
    var s = saveObj();
    if (!s || !s.owned) return false;
    return s.owned.indexOf(id) >= 0;
  }

  function isUnlocked(idOrPart) {
    var p = typeof idOrPart === 'string' ? get(idOrPart) : idOrPart;
    if (!p) return false;
    if (p.unlockBoss) return bossDefeated(p.unlockBoss);
    if (!p.unlockAt) return true;
    return levelDone(p.unlockLevel);
  }

  // why is it locked? → {it,de} or null
  function lockReason(idOrPart) {
    var p = typeof idOrPart === 'string' ? get(idOrPart) : idOrPart;
    if (!p || isUnlocked(p)) return null;
    if (p.unlockBoss) {
      var b = bossName(p.unlockBoss);
      var acc = (BOSSES[p.unlockBoss] && BOSSES[p.unlockBoss].acc) || b.de;
      return { it: 'Trofeo: sconfiggi ' + b.it + '.', de: 'Trophäe: Besiege ' + acc + '.', es: ('Trofeo: derrota a ' + (b.es || b.it) + '.').replace('derrota a el ', 'derrota al ') };
    }
    var n = levelName(p.unlockLevel);
    if (p.unlockAt > LEVEL_COUNT + W2_COUNT + W3_COUNT) {    // world 4 ("Malta nel Tempo")
      return { it: 'Bloccato: Malta nel Tempo, finisci prima «' + n.it + '».', de: 'Gesperrt: Malta in der Zeit, schaffe zuerst „' + n.de + '“.',
               es: 'Bloqueado: Malta en el Tiempo, termina primero «' + (n.es || n.it) + '».' };
    }
    if (p.unlockAt > LEVEL_COUNT + W2_COUNT) {    // world 3 ("Malta nel Cielo")
      return { it: 'Bloccato: Malta nel Cielo, finisci prima «' + n.it + '».', de: 'Gesperrt: Malta im Himmel, schaffe zuerst „' + n.de + '“.',
               es: 'Bloqueado: Malta en el Cielo, termina primero «' + (n.es || n.it) + '».' };
    }
    if (p.unlockAt > LEVEL_COUNT) {               // world 2 ("Malta di Sotto")
      return { it: 'Bloccato: Malta di Sotto, finisci prima «' + n.it + '».', de: 'Gesperrt: Malta di Sotto, schaffe zuerst „' + n.de + '“.',
               es: 'Bloqueado: Malta di Sotto, termina primero «' + (n.es || n.it) + '».' };
    }
    return { it: 'Bloccato: finisci prima «' + n.it + '».', de: 'Gesperrt: Schaffe zuerst „' + n.de + '“.', es: 'Bloqueado: termina primero «' + (n.es || n.it) + '».' };
  }

  // ------------------------------------------------------------------ Follia (upgrade levels 6..10)
  var FOLLIA_LOCKED = {
    it: 'FOLLIA bloccata: Ġużè osa i livelli 6-10 solo dopo che hai sconfitto il Gran Corsaro.',
    de: 'FOLLIA gesperrt: Ġużè wagt die Stufen 6-10 erst, wenn du den Großen Korsaren besiegt hast.',
    es: 'FOLLIA bloqueada: Ġużè solo se atreve con los niveles 6-10 cuando hayas vencido al Gran Corsario.'
  };
  function folliaOpen() { return bossDefeated('boss_corsaro'); }
  // ------------------------------------------------------------------ v14 Leggenda (upgrade levels 11..15)
  var LEGGENDA_LOCKED = {
    it: 'LEGGENDA bloccata: Ġużè tocca i livelli 11-15 solo dopo che hai sconfitto la Regina della Ruggine.',
    de: 'LEGENDE gesperrt: Ġużè rührt die Stufen 11-15 erst an, wenn du die Rostkönigin besiegt hast.',
    es: 'LEYENDA bloqueada: Ġużè solo toca los niveles 11-15 cuando hayas vencido a la Reina del Óxido.'
  };
  function leggendaOpen() { return bossDefeated('boss_regina'); }
  // ------------------------------------------------------------------ v16 Eterno (upgrade levels 16..20)
  var ETERNO_LOCKED = {
    it: 'ETERNO bloccato: Ġużè capisce i livelli 16-20 solo dopo che hai sconfitto l\'Ammiraglio dell\'Arca.',
    de: 'EWIG gesperrt: Ġużè versteht die Stufen 16-20 erst, wenn du den Admiral der Arche besiegt hast.',
    es: 'ETERNO bloqueado: Ġużè solo entiende los niveles 16-20 cuando hayas vencido al Almirante del Arca.'
  };
  function eternoOpen() { return bossDefeated('boss_ammiraglio'); }

  // ------------------------------------------------------------------ the Officina gate
  var NEED_OFFICINA = {
    it: 'Qui puoi solo guardare. Per comprare, potenziare e riparare vai all\'Officina di Ġużè!',
    de: 'Hier kannst du nur schauen. Zum Kaufen, Aufrüsten und Reparieren fahr zu Ġużès Werkstatt!',
    es: 'Aquí solo puedes mirar. Para comprar, mejorar y reparar, ¡ve al taller de Ġużè!'
  };
  function atOfficina() { var s = saveObj(); return !!(s && s.atOfficina); }
  function fail(code, msg, extra) {
    var r = { ok: false, code: code, msg: msg, reason: msg };
    if (extra) for (var k in extra) if (has(extra, k)) r[k] = extra[k];
    return r;
  }
  function scrapOf() { var s = saveObj(); return s ? num(s.scrap) : 0; }
  function missingMsg(miss) {
    var have = scrapOf();
    if (have < 0) {        // Phase A: a debt (Tung Tung's punishment) must be paid off by riding first
      return { it: 'Sei in debito di ' + (-have) + ' rottami: ripagalo correndo!', de: 'Du hast ' + (-have) + ' Schrott Schulden: fahr sie zuerst ab!',
               es: 'Debes ' + (-have) + ' de chatarra: ¡págalo corriendo primero!' };
    }
    return { it: 'Ti mancano ' + miss + ' rottami.', de: 'Dir fehlen ' + miss + ' Schrottteile.', es: 'Te faltan ' + miss + ' de chatarra.' };
  }

  // → {ok, code:'ok'|'unknown'|'owned'|'locked'|'scrap'|'officina', msg:{it,de}, reason, price, affordable}
  // ('officina' is reported last, so a shop window still knows whether the part would be affordable)
  function canBuy(id) {
    var p = get(id);
    if (!p) return fail('unknown', { it: 'Pezzo sconosciuto.', de: 'Unbekanntes Teil.', es: 'Pieza desconocida.' });
    if (isOwned(id)) return fail('owned', { it: 'Ce l\'hai già!', de: 'Hast du schon!', es: '¡Ya la tienes!' });
    if (!isUnlocked(p)) return fail('locked', lockReason(p), { price: p.price });
    var have = scrapOf();
    if (have < p.price) return fail('scrap', missingMsg(p.price - have), { price: p.price, affordable: false });
    if (!atOfficina()) return fail('officina', NEED_OFFICINA, { price: p.price, affordable: true });
    return { ok: true, code: 'ok', msg: { it: 'Comprato!', de: 'Gekauft!', es: '¡Comprado!' }, price: p.price, affordable: true };
  }

  // deducts scrap, adds to owned, persists. Does not equip. Only at the Officina.
  function buy(id) {
    var r = canBuy(id);
    if (!r.ok) return r;
    var s = saveObj();
    s.scrap -= get(id).price;
    s.owned.push(id);
    persist();
    RB.bus && RB.bus.emit && RB.bus.emit('partBought', { id: id, price: get(id).price });
    return r;
  }

  // equips an owned part into the current save loadout (works anywhere); returns compat() of the new loadout
  function equip(id) {
    var p = get(id), s = saveObj();
    if (!p || !s) return { ok: false, code: 'unknown', msg: { it: 'Pezzo sconosciuto.', de: 'Unbekanntes Teil.', es: 'Pieza desconocida.' } };
    if (!isOwned(id) && p.price > 0) return { ok: false, code: 'not_owned', msg: { it: 'Prima devi comprarlo.', de: 'Du musst es zuerst kaufen.', es: 'Primero tienes que comprarla.' } };
    s.loadout = withPart(s.loadout || STARTER, null);
    s.loadout[p.slot] = id;
    persist();
    return compat(s.loadout);
  }

  // → {ok, code:'ok'|'unknown'|'not_owned'|'max'|'scrap'|'officina', msg, reason, cost, level, max}
  function canUpgrade(id) {
    var p = get(id);
    if (!p) return fail('unknown', { it: 'Pezzo sconosciuto.', de: 'Unbekanntes Teil.', es: 'Pieza desconocida.' });
    var lvl = upgradeLevel(id);
    var info = { level: lvl, max: p.maxUpgrade || 0 };
    if (!p.maxUpgrade) return fail('max', { it: 'Questo pezzo non si può potenziare.', de: 'Dieses Teil kann man nicht aufrüsten.', es: 'Esta pieza no se puede mejorar.' }, info);
    if (!isOwned(id) && p.price > 0) return fail('not_owned', { it: 'Prima devi comprarlo.', de: 'Du musst es zuerst kaufen.', es: 'Primero tienes que comprarla.' }, info);
    if (lvl >= p.maxUpgrade) return fail('max', { it: 'Livello massimo! Ġużè non può fare di più.', de: 'Höchststufe! Ġużè kann nicht mehr herausholen.', es: '¡Nivel máximo! Ġużè no puede hacer más.' }, info);
    var cost = upgradeCost(id, lvl + 1);
    info.cost = cost;
    info.follia = isFollia(lvl + 1);
    info.leggenda = isLeggenda(lvl + 1);
    info.eterno = isEterno(lvl + 1);
    if ((info.follia || info.leggenda || info.eterno) && !folliaOpen()) return fail('follia', FOLLIA_LOCKED, info);
    if ((info.leggenda || info.eterno) && !leggendaOpen()) return fail('leggenda', LEGGENDA_LOCKED, info);
    if (info.eterno && !eternoOpen()) return fail('eterno', ETERNO_LOCKED, info);
    var have = scrapOf();
    if (have < cost) return fail('scrap', missingMsg(cost - have), info);
    if (!atOfficina()) return fail('officina', NEED_OFFICINA, info);
    return { ok: true, code: 'ok', msg: info.eterno
               ? { it: 'ETERNO ' + (lvl + 1) + '! Ġużè ferma tutti gli orologi per guardare.', de: 'EWIG ' + (lvl + 1) + '! Ġużè hält alle Uhren an, um zuzuschauen.', es: '¡ETERNO ' + (lvl + 1) + '! Ġużè para todos los relojes para mirar.' }
               : info.leggenda
               ? { it: 'LEGGENDA ' + (lvl + 1) + '! Ġużè si toglie il cappello.', de: 'LEGENDE ' + (lvl + 1) + '! Ġużè zieht den Hut.', es: '¡LEYENDA ' + (lvl + 1) + '! Ġużè se quita el sombrero.' }
               : info.follia
               ? { it: 'FOLLIA ' + (lvl + 1) + '! Ġużè ride come un pazzo.', de: 'FOLLIA ' + (lvl + 1) + '! Ġużè lacht wie ein Verrückter.', es: '¡FOLLIA ' + (lvl + 1) + '! Ġużè se ríe como un loco.' }
               : { it: 'Potenziato al livello ' + (lvl + 1) + '!', de: 'Auf Stufe ' + (lvl + 1) + ' aufgerüstet!', es: '¡Mejorado al nivel ' + (lvl + 1) + '!' },
             cost: cost, level: lvl, max: p.maxUpgrade, follia: info.follia, leggenda: info.leggenda, eterno: info.eterno };
  }

  function upgrade(id) {
    var r = canUpgrade(id);
    if (!r.ok) return r;
    var s = saveObj();
    if (!s.upgrades || typeof s.upgrades !== 'object') s.upgrades = {};
    s.scrap -= r.cost;
    s.upgrades[id] = r.level + 1;
    r.level = r.level + 1;
    persist();
    RB.bus && RB.bus.emit && RB.bus.emit('partUpgraded', { id: id, level: r.level, cost: r.cost, follia: isFollia(r.level), leggenda: isLeggenda(r.level), eterno: isEterno(r.level) });
    return r;
  }

  // stat & rating differences of the next upgrade level of `id` (assumed equipped in `loadout`)
  function upgradeDelta(loadout, id) {
    var p = get(id); if (!p) return null;
    var lo = withPart(loadout || (saveObj() && saveObj().loadout) || STARTER, id);
    var ups = {}, src = upgradesSrc(null), k;
    for (k in src) if (has(src, k)) ups[k] = src[k];
    var cur = levelOf(p, ups);
    var a = computeStats(lo, { upgrades: ups, wear: null });
    ups[id] = Math.min(cur + 1, p.maxUpgrade || 0);
    var b = computeStats(lo, { upgrades: ups, wear: null });
    return diffStats(a, b);
  }

  // ------------------------------------------------------------------ repairs
  // scrap per zone for a fully wrecked zone; scales with the tier of the parts in that zone
  function repairBase(zone, P) {
    if (zone === 'motor') return 30 + 15 * (P.motor.tier || 1);
    if (zone === 'wheels') return 20 + 10 * (P.tires.tier || 1);
    return 25 + 15 * (P.frame.tier || 1);
  }
  // → {motor, wheels, frame, all} scrap ("all" = 10 % discount for a full service)
  function repairCost(wear, loadout) {
    var w = wearSrc(wear === undefined ? undefined : wear);
    var s = saveObj();
    var P = resolve(loadout || (s && s.loadout) || STARTER);
    var out = { motor: 0, wheels: 0, frame: 0, all: 0 };
    var n = 0, sum = 0, rm = 1;
    try { if (RB.difficulty && RB.difficulty.profile) rm = num(RB.difficulty.profile().repair) || 1; } catch (e) { rm = 1; }   // v13 difficulty
    if (RB.skills) rm *= RB.skills.val('repairMul');                                             // skill "Prezzo da amico"
    WEAR_ZONES.forEach(function (z) {
      var c = w[z] < 0.01 ? 0 : Math.max(2, Math.ceil(w[z] * repairBase(z, P) * rm));
      out[z] = c; sum += c; if (c) n++;
    });
    out.all = n > 1 ? Math.max(2, Math.floor(sum * 0.9)) : sum;
    return out;
  }

  function canRepair(zone) {
    var z = zone || 'all';
    if (z !== 'all' && WEAR_ZONES.indexOf(z) < 0) return fail('unknown', { it: 'Zona sconosciuta.', de: 'Unbekannter Bereich.', es: 'Zona desconocida.' });
    var cost = repairCost()[z];
    if (!cost) return fail('none', { it: 'Non c\'è niente da riparare!', de: 'Da gibt es nichts zu reparieren!', es: '¡No hay nada que reparar!' }, { cost: 0 });
    var have = scrapOf();
    if (have < cost) return fail('scrap', missingMsg(cost - have), { cost: cost });
    if (!atOfficina()) return fail('officina', NEED_OFFICINA, { cost: cost });
    return { ok: true, code: 'ok', cost: cost, zone: z,
             msg: { it: 'Riparato! Ġużè dice: «Come nuova!»', de: 'Repariert! Ġużè sagt: „Wie neu!“', es: '¡Reparado! Ġużè dice: «¡Como nueva!»' } };
  }

  // Phase A: no softlock. A badly worn bike (a zone at 55 % or worse) that its owner cannot afford to repair gets a
  // free emergency patch from Ġużè (anywhere): every zone back down to 35 % wear.
  var PATCH_FROM = 0.55, PATCH_TO = 0.35;
  function emergencyPatchAvailable() {
    var s = saveObj(); if (!s || !s.wear) return false;
    var worst = 0;
    WEAR_ZONES.forEach(function (z) { worst = Math.max(worst, num(s.wear[z])); });
    if (worst < PATCH_FROM) return false;
    return scrapOf() < repairCost().all;
  }
  function emergencyPatch() {
    if (!emergencyPatchAvailable()) {
      return { ok: false, code: 'none', msg: { it: 'Niente rattoppo: la bici regge ancora o puoi pagare la riparazione.', de: 'Kein Notflicken: Das Rad hält noch oder du kannst die Reparatur bezahlen.',
        es: 'Sin parche: la moto aún aguanta o puedes pagar la reparación.' } };
    }
    var s = saveObj();
    WEAR_ZONES.forEach(function (z) { s.wear[z] = Math.min(num(s.wear[z]), PATCH_TO); });
    persist();
    RB.bus && RB.bus.emit && RB.bus.emit('emergencyPatch', { wear: { motor: s.wear.motor, wheels: s.wear.wheels, frame: s.wear.frame } });
    return { ok: true, code: 'ok', msg: { it: 'Rattoppo d\'emergenza gratis: Ġużè ti rimette in strada!', de: 'Kostenloser Notflicken: Ġużè bringt dich wieder auf die Straße!',
      es: '¡Parche de emergencia gratis: Ġużè te devuelve a la carretera!' } };
  }

  function repair(zone) {
    var r = canRepair(zone);
    if (!r.ok) return r;
    var s = saveObj();
    if (!s.wear || typeof s.wear !== 'object') s.wear = { motor: 0, wheels: 0, frame: 0 };
    s.scrap -= r.cost;
    (r.zone === 'all' ? WEAR_ZONES : [r.zone]).forEach(function (z) { s.wear[z] = 0; });
    persist();
    RB.bus && RB.bus.emit && RB.bus.emit('repaired', { zone: r.zone, cost: r.cost });
    return r;
  }

  // ------------------------------------------------------------------ loadout helpers
  // copy of loadout with one part swapped in (id may be null → plain copy); fills missing slots (v1 saves: weapon)
  function withPart(loadout, id) {
    var out = {}, src = loadout || STARTER;
    for (var k = 0; k < SLOTS.length; k++) {
      var cur = get(src[SLOTS[k]]);
      out[SLOTS[k]] = (cur && cur.slot === SLOTS[k]) ? cur.id : STARTER[SLOTS[k]];
    }
    var p = get(id);
    if (p) out[p.slot] = p.id;
    return out;
  }

  var DELTA_KEYS = ['power', 'topSpeed', 'mass', 'grip', 'brake', 'energyMax', 'energyUse', 'hpMax', 'airControl', 'wheelRadius', 'suspTravel', 'armorReduce'];
  function diffStats(a, b) {
    var d = {};
    DELTA_KEYS.forEach(function (k) { d[k] = round(num(b[k]) - num(a[k]), 3); });
    var wa = a.weapon, wb = b.weapon;
    d.weaponDps = round((wb ? wb.dmg * wb.rate : 0) - (wa ? wa.dmg * wa.rate : 0), 1);
    var ra = rating(a), rb = rating(b), dr = {};
    for (var k in ra) if (has(ra, k)) dr[k] = round(rb[k] - ra[k], 1);
    return { stats: d, rating: dr, before: a, after: b };
  }
  // stat & rating differences if part `id` replaced the current part of its slot in `loadout`
  function delta(loadout, id) {
    var r = diffStats(computeStats(loadout), computeStats(withPart(loadout, id)));
    r.compat = compat(withPart(loadout, id));
    return r;
  }

  // ------------------------------------------------------------------ export
  RB.parts = {
    list: LIST,
    slots: SLOTS,
    slotInfo: SLOT_INFO,
    starterLoadout: STARTER,
    riderMass: RIDER_MASS,
    maxUpgrade: MAX_UPGRADE,
    maxNormal: MAX_NORMAL,
    FOLLIA_FROM: FOLLIA_FROM,
    FOLLIA_MAX: FOLLIA_MAX,
    isFollia: isFollia,
    folliaOpen: folliaOpen,
    folliaLockedMsg: FOLLIA_LOCKED,
    LEGGENDA_FROM: LEGGENDA_FROM,
    isLeggenda: isLeggenda,
    leggendaOpen: leggendaOpen,
    leggendaLockedMsg: LEGGENDA_LOCKED,
    LEGGENDA_MAX: LEGGENDA_MAX,
    ETERNO_FROM: ETERNO_FROM,
    isEterno: isEterno,
    eternoOpen: eternoOpen,
    eternoLockedMsg: ETERNO_LOCKED,
    levelFactor: levelFactor,
    partStats: function (id, L) { var p = get(id); return p ? upgradedStats(p, Math.max(0, Math.min(MAX_UPGRADE, Math.floor(num(L))))) : null; },
    firePower: firePower,
    stewBase: STEW_BASE,
    wearZones: WEAR_ZONES,
    bosses: BOSSES,
    get: get,
    bySlot: bySlot,
    computeStats: computeStats,
    rating: rating,
    compat: compat,
    // shop / Officina
    atOfficina: atOfficina,
    needOfficinaMsg: NEED_OFFICINA,
    isOwned: isOwned,
    isUnlocked: isUnlocked,
    lockReason: lockReason,
    bossDefeated: bossDefeated,
    bossName: bossName,
    canBuy: canBuy,
    buy: buy,
    equip: equip,
    upgradeLevel: upgradeLevel,
    upgradeCost: upgradeCost,
    upgradeCostTotal: upgradeCostTotal,
    canUpgrade: canUpgrade,
    upgrade: upgrade,
    upgradeDelta: upgradeDelta,
    repairCost: repairCost,
    canRepair: canRepair,
    repair: repair,
    emergencyPatchAvailable: emergencyPatchAvailable,
    emergencyPatch: emergencyPatch,
    // helpers
    levelIdAt: levelIdAt,
    withPart: withPart,
    delta: delta
  };
})();
