/* lesson.js — RB.lesson: the short lesson after the story film and before the ride (about 30-40 s, three cards):
   1 the words of the level (tap = hear it), 2 one rule with three examples, 3 two questions like the ones at the gates (no penalty).
   open(levelId, data, done, opts) → true when it took over; done() is then called exactly once (finished, skipped or Esc).
     data = { words, rule, check } as written in the episode, each may be missing; the rest comes from RB.italian.lessonPack(levelId).
     opts.review = true: opened again from the briefing (the last button says "Fertig" and the second one goes back).
   Loads before ui.js, so that its keys come first. Loads without a DOM, never throws. Styles: end of css/ui-ride.css (.lz). */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {}, doc = root.document;
  var run = null;

  // ================================================================ small helpers
  function log(e) { if (root.console && root.console.error) root.console.error('[lesson]', e); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function mark(s) { return esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/_{2,}/g, '<i class="lz-gap"></i>'); }
  function plain(s) { return String(s || '').replace(/\*/g, ''); }
  function ico(n) { return '<svg class="ico" aria-hidden="true" focusable="false"><use href="#i-' + n + '"></use></svg>'; }
  function sfx(n) { try { if (RB.audio && RB.audio.sfx) RB.audio.sfx(n); } catch (e) { /* silent */ } }
  function learn() { try { return RB.italian.learn(); } catch (e) { return 'it'; } }
  // text of a pair → { main, help, lang }; also takes l() texts with an own version per learned language and {main, help}
  function T(o) {
    var l = learn(); if (!o) return { main: '', help: '', lang: l };
    if (typeof o === 'string') return { main: o, help: '', lang: l };
    if (o.L && o.L[l]) o = o.L[l];
    if (o.main != null) return { main: o.main, help: o.help || '', lang: l };
    if (l === 'de') return { main: o.de || o.it || '', help: o.it || '', lang: 'de' };
    if (l === 'es') return { main: o.es || o.it || '', help: o.de || '', lang: 'es' };
    return { main: o.it || o.de || '', help: o.de || '', lang: 'it' };
  }
  function L3(it, de, es) { return { it: it, de: de, es: es }; }
  function lab(o) { var p = T(o); return '<b>' + esc(p.main) + '</b><small>' + esc(p.help) + '</small>'; }
  function say(text, force) {
    try {
      if (!text || !RB.italian || !RB.italian.speak) return false; var s = (RB.save && RB.save.settings) || {}, old = s.tts, r;
      if (!force && old === false) return false; if (force) s.tts = true;
      try { r = RB.italian.speak(plain(text), 0.9, { lang: learn(), prio: RB.italian.PRIO ? RB.italian.PRIO.high : 3 }); } finally { if (force) s.tts = old; }
      return r !== false;
    } catch (e) { return false; }
  }
  function hush() { try { RB.italian.stopSpeak(); } catch (e) { /* silent */ } }
  function canHear() { try { return RB.italian.canSpeak() !== false; } catch (e) { return false; } }
  function bare(s) { return String(s || '').replace(/^\s*¡?(quasi|fast|casi)\s*[!:,.]\s*/i, ''); }      // the card says "Fast!" itself
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  var UI = {
    words: L3('Le parole', 'Wörter', 'Palabras'), rule: L3('La regola', 'Regel', 'La regla'), quiz: L3('Prova tu', 'Kurz ausprobieren', 'Prueba tú'),
    hear: L3('Tocca una parola per ascoltarla.', 'Tippe auf ein Wort, um es zu hören.', 'Toca una palabra para escucharla.'),
    free: L3('Qui puoi sbagliare senza problemi.', 'Hier darfst du ruhig Fehler machen.', 'Aquí puedes equivocarte sin problema.'),
    next: L3('Avanti', 'Weiter', 'Seguir'), ride: L3('Parti!', 'Los geht\'s!', '¡Vamos!'), done: L3('Fatto', 'Fertig', 'Listo'),
    skip: L3('Parti subito', 'Direkt losfahren', 'Salir ya'), back: L3('Indietro', 'Zurück', 'Volver'),
    yes: L3('Giusto!', 'Richtig!', '¡Muy bien!'), no: L3('Quasi!', 'Fast!', '¡Casi!'), isit: L3('Si dice:', 'Richtig ist:', 'Se dice:')
  };

  // ================================================================ pictures of the words: id → sign (numbers → digits)
  var PIC = {};
  [
    'ciao 👋|buongiorno 🌅|buonasera 🌇|buonanotte 🌙|arrivederci 🚶|a_presto 🔜|grazie 🙏|prego 😊|per_favore 🙏|scusa 😅|mi_scusi 🙇|come_stai ❓|sto_bene 👍|piacere 🤝|benvenuto 🤗|d_accordo 👌|complimenti 👏|auguri 🥳|in_bocca_al_lupo 🍀|due_chiacchiere 💬|magari 🤔|nome 📛|cognome 📛|amico 👬|amica 👭|vicino_di_casa 🏘️|nonna 👵|famiglia 👪|fratello 👦|sorella 👧|genitori 👫|messaggio ✉️|festa 🎉|collega 🧑‍💼|presentare 🤝|chiamarsi 📛|abitare 🏠|lavorare 💼|parlare 🗣️|capire 💡|ripetere 🔁|conoscere 🤝|salutare 👋|tedesco 🇩🇪|maltese 🇲🇹|gentile 😊|dare_del_tu 👉|dai 💪|mi_raccomando ☝️',
    'a_destra ➡️|a_sinistra ⬅️|dritto ⬆️|girare ↪️|incrocio ✖️|semaforo 🚦|rotonda 🔄|uscita 🚪|strada 🛣️|vicolo 🏘️|vicolo_cieco ⛔|sentiero 🥾|mappa 🗺️|nord ⬆️|sud ⬇️|est ➡️|ovest ⬅️|vicino 📍|lontano 🔭|davanti_a 🔜|dietro 🔙|accanto_a 👫|di_fronte_a 👥|in_fondo_a 🔚|fino_a 🏁|sotto ⬇️|sopra ⬆️|tra ↔️|in_cima_a 🏔️|attraversare 🚶|seguire 👣|tornare_indietro ↩️|perdersi 😵|indicare 👉|proseguire ⏩|cartello 🪧|salita 📈|discesa 📉|curva ↪️|ponte 🌉|galleria 🚇|marciapiede 🚶|parcheggio 🅿️|angolo 📐|direzione 🧭|indirizzo 📮|dove ❓|quanto_dista 📏|a_piedi 🚶|scorciatoia ⏩|rampa 📐|burrone 🏞️|precipizio ⛰️',
    'freno 🛑|leva_del_freno ✋|catena ⛓️|manubrio 🚲|gomma ⭕|camera_d_aria ⭕|motore ⚙️|batteria 🔋|serbatoio 🛢️|benzina ⛽|cavo 🔌|sella 💺|pedale 🦶|parafango 🛡️|portapacchi 📦|ruota ☸️|raggio ☸️|telaio 🚲|bicicletta 🚲|moto 🏍️|motorino 🛵|casco ⛑️|officina 🛠️|meccanico 👨‍🔧|attrezzo 🧰|chiave_inglese 🔧|cacciavite 🪛|vite 🔩|nastro_adesivo 🩹|olio 🛢️|pompa 💨|luce 💡|campanello 🔔|marcia ⚙️|velocita 💨|distributore ⛽|ruggine 🟤|clacson 📢|guasto ⚠️|pezzo_di_ricambio 🧩|forare 📌|gonfiare 🎈|riparare 🔧|accelerare 🚀|frenare 🛑|guidare 🚗|pedalare 🚴|caricare 🔌|spingere 👐|parcheggiare 🅿️|fare_il_pieno ⛽|montare 🔩|scarico 🔋|rotto 💔|arrugginito 🟤|gomma_bucata 📌|rottame 🗑️|garage 🏠|marmitta 💨|acceleratore 🚀|scintilla ✨|preventivo 🧾|ammortizzatore 🌀|corazza 🛡️|potenziare 💪|saldare 🔥|ammaccatura 🔨|usura ⏳|consumato ⏳|surriscaldarsi 🌡️|pistone ⚙️|frizione ⚙️|bullone 🔩|lanciafiamme 🔥|ruota_di_scorta ⭕|cerchione ☸️',
    'pane 🍞|formaggio 🧀|acqua 💧|vino 🍷|birra 🍺|caffe ☕|pesce 🐟|carne 🥩|coniglio 🐇|frutta 🍎|verdura 🥦|pomodoro 🍅|cipolla 🧅|aglio 🧄|oliva 🫒|fico_d_india 🌵|arancia 🍊|limone 🍋|mela 🍎|uovo 🥚|latte 🥛|zucchero 🍬|sale 🧂|miele 🍯|dolce 🍰|gelato 🍦|colazione 🥐|pranzo 🍝|cena 🍽️|spuntino 🥪|mercato 🧺|sacchetto 🛍️|bottiglia 🍾|conto 🧾|cameriere 🤵|piatto 🍽️|bicchiere 🥛|forchetta 🍴|coltello 🔪|cucchiaio 🥄|ricetta 📖|cucinare 👩‍🍳|assaggiare 😋|bere 🥤|mangiare 😋|ordinare 🙋|avere_fame 🍽️|avere_sete 🥤|buono 😋|piccante 🌶️|fresco ❄️|jackfruit 🍈|stufato 🍲|vegano 🌱|pentola 🍲|fornello 🔥|mescolare 🥄|tagliare 🔪|sugo 🥫|brodo 🍜|patata 🥔|piselli 🟢|carota 🥕|porzione 🍛|profumo 👃|delizioso 😋|buon_appetito 🍽️|alloro 🌿|bollire ♨️|saporito 😋|a_fuoco_lento 🔥|avanzi 🥡',
    'mare 🌊|spiaggia 🏖️|sabbia 🏜️|onda 🌊|costa 🏝️|scogliera ⛰️|scoglio 🪨|porto ⚓|barca ⛵|nave 🚢|pescatore 🎣|isola 🏝️|baia 🏝️|grotta 🕳️|laguna 🏞️|faro 🗼|riva 🏖️|molo 🚢|vela ⛵|rete 🥅|ancora ⚓|relitto 🚢|medusa 🎐|polpo 🐙|conchiglia 🐚|gabbiano 🐦|asciugamano 🧺|costume 🩱|crema_solare 🧴|ombrellone ⛱️|occhiali_da_sole 🕶️|bagnino 🏊|orizzonte 🌅|marea 🌊|nuotare 🏊|fare_il_bagno 🛁|tuffarsi 🤿|abbronzarsi 🌞|remare 🚣|affondare ⬇️|profondo ⬇️|salato 🧂|bagnato 💦|tuffo 💦|zattera 🛶',
    'citta 🏙️|paese 🏘️|piazza ⛲|chiesa ⛪|cupola 🕌|campanile 🔔|balcone 🏠|casa 🏠|palazzo 🏛️|edificio 🏢|torre 🗼|muro 🧱|pietra 🪨|porta 🚪|finestra 🪟|tetto 🛖|scale 🪜|negozio 🏪|supermercato 🛒|farmacia 💊|ospedale 🏥|banca 🏦|posta 📮|scuola 🏫|bar ☕|ristorante 🍽️|museo 🏛️|giardino 🌷|parco 🌳|quartiere 🏘️|centro 🎯|traffico 🚗|gente 👥|municipio 🏛️|polizia 👮|cinema 🎬|teatro 🎭|bastione 🏰|cantiere 🚧|lampione 💡|appartamento 🏢|costruire 🏗️|rumoroso 🔊|tranquillo 🤫|affollato 👥|antico 🏺|moderno 🏙️|discarica 🗑️|magazzino 📦|portone 🚪|baracca 🛖',
    'ora 🕐|minuto ⏱️|secondo ⏱️|giorno 📆|settimana 📅|mese 🗓️|anno 📆|mattina 🌅|pomeriggio 🌤️|sera 🌇|notte 🌃|mezzogiorno 🕛|oggi 📅|domani ➡️|ieri ⬅️|presto 🐓|tardi 🌙|in_ritardo 🏃|orologio ⌚|tempo ⛅|sole ☀️|pioggia 🌧️|piovere 🌧️|vento 💨|nuvola ☁️|tempesta ⛈️|caldo 🥵|freddo 🥶|fulmine ⚡|tuono 🌩️|cielo 🌤️|tramonto 🌇|alba 🌅|stagione 🍂|primavera 🌸|estate ☀️|autunno 🍂|inverno ❄️|stella ⭐|luna 🌙|albero 🌳|fiore 🌼|collina ⛰️|polvere 💨|previsioni 📺|secco 🏜️|nuvoloso ☁️|umido 💧|raffica 💨|tira_vento 🌬️|vento_contrario ⬅️|vento_a_favore ➡️|tempesta_di_sabbia 🌪️|soffiare 🌬️|ventoso 🌬️|nebbia 🌫️|ombra 🌴|maestrale 🧭|ponente 🧭|scirocco 🧭|grecale 🧭|tramontana 🧭|turbine 🌪️|afoso 🥵',
    'storia 📜|tempio 🏛️|cavaliere 🏇|assedio 🏰|guerra ⚔️|pace 🕊️|re 🤴|regina 👸|castello 🏰|fortezza 🏯|mura 🧱|torre_di_guardia 🏰|nemico 👿|soldato 💂|battaglia ⚔️|spada 🗡️|scudo 🛡️|tesoro 💰|statua 🗿|dea 🌟|secolo ⏳|epoca ⏳|passato ⏪|futuro ⏩|rovina 🏚️|archeologo 🔍|croce ✝️|bandiera 🚩|popolo 👥|leggenda 📖|gigante 🗿|catacomba 🕯️|santo 😇|naufragio 🚢|pirata 🏴‍☠️|corona 👑|scoprire 🔍|nascondere 🙈|difendere 🛡️|conquistare 🚩|ricordare 💭|famoso 🌟|vecchio 👴|preistorico 🦴|cannone 💣|lancia 🔱|armatura 🛡️|trofeo 🏆|corsaro 🏴‍☠️|saccheggio 💰|megalite 🪨',
    'viaggio 🌍|aeroporto 🛫|aereo ✈️|traghetto ⛴️|autobus 🚌|fermata 🚏|biglietto 🎫|valigia 🧳|zaino 🎒|bagaglio 🧳|passaporto 🛂|carta_d_identita 📇|albergo 🏨|camera 🛋️|chiave 🔑|letto 🛏️|doccia 🚿|ascensore 🛗|ostello 🏨|campeggio 🏕️|tenda ⛺|prenotazione 📅|turista 📸|vacanza 🏖️|gita 🥾|guida 📖|orario 🕐|ritardo ⏰|arrivo 🛬|partenza 🛫|cartolina 🖼️|ricordo 🎁|straniero 🌍|dogana 🛃|viaggiare 🌍|partire 🚗|arrivare 🏁|visitare 📸|prenotare 📅|perdere 😟|noleggiare 🔑|fare_la_valigia 🧳|libero ✅|occupato ⛔|rischio ⚠️|rischioso ⚠️|tragitto 🗺️|pedaggio 💶',
    'felice 😄|triste 😢|arrabbiato 😠|stanco 😴|contento 😊|nervoso 😬|calmo 😌|preoccupato 😟|coraggioso 🦁|simpatico 😃|antipatico 😒|pigro 🦥|curioso 🧐|timido 😳|allegro 😁|innamorato 😍|forte 💪|debole 🥀|bravo 👏|generoso 🎁|testardo 🐐|onesto 🤝|geloso 😒|orgoglioso 😤|deluso 😞|emozionato 🤩|annoiato 🥱|stupito 😮|amore ❤️|sorpresa 🎁|paura 😱|gioia 🥳|rabbia 😡|pazienza 🧘|umore 🎭|avere_paura 😨|avere_voglia 🤤|mi_piace 👍|essere_fortunato 🍀|divertirsi 🎉|arrabbiarsi 😡|piangere 😭|ridere 😂|sorridere 🙂|sperare 🤞|odiare 💔|coraggio 🦁|spericolato 🤪|spavaldo 😎|sollevato 😌|disperato 😩|avido 🤑|esausto 🥵|vendetta 😈|codardo 🐔',
    'correre 🏃|saltare 🤸|cadere 🍂|volare 🕊️|tirare 🪢|fermarsi 🛑|scappare 🏃|inseguire 🐕|raggiungere 🏁|colpire 👊|esplodere 💥|bruciare 🔥|rompere 🔨|lanciare 🤾|prendere 🤏|lasciare 👐|tenere ✊|salire ⬆️|scendere ⬇️|entrare 🚪|uscire ↗️|aspettare ⏳|cercare 🔍|trovare 💡|raccogliere 🧺|vincere 🏆|provare 🎯|riuscire ✅|evitare ↪️|schivare ↪️|sorpassare 🏎️|rallentare 🐌|arrampicarsi 🧗|camminare 🚶|muoversi 💃|sbrigarsi ⏰|atterrare 🛬|ribaltarsi 🙃|attaccare ⚔️|salto 🤸|corsa 🏃|gara 🏁|incidente 🚑|pericolo ⚠️|veloce 🐇|lento 🐢|attento 👀|forza 💪|salto_mortale 🤸|impennata 🏍️|atterraggio 🛬|trucco 🎩|ruotare 🔄|in_volo ✈️|rubare 🦹|bottino 💰|fiamma 🔥|mirare 🎯|sparare 🔫|colpo 💥|trappola 🪤|duello 🤺|capo 👑|banda 👥|sfida ⚔️|capovolgersi 🙃|decollare 🛫|acrobazia 🎪|sfiorare 🪶|derubare 🦹|predone 🏴‍☠️|arpione 🔱|agguato 🐍|speronare 🐏|abbattere 🔨|arrendersi 🏳️|minacciare 👿|sconfiggere 🏆',
    'quattordici 14|diciassette 17|diciotto 18|ventuno 21|trenta 30|quaranta 40|cinquanta 50|sessanta 60|settanta 70|novanta 90|cento 100|trecento 300|mille 1000|un_milione 🤑|primo 🥇|terzo 🥉|ultimo 🏁|mezzo ½|quarto ¼|meta 🌗|doppio ×2|dozzina 12|paio 🧦|numero 🔢|prezzo 🏷️|euro 💶|centesimo 🟤|soldi 💵|moneta 🪙|banconota 💶|resto 🪙|sconto 🏷️|scontrino 🧾|carta_di_credito 💳|bancomat 🏧|portafoglio 👛|chilo ⚖️|metro 📏|chilometro 🛣️|litro 🧴|record 🏆|punteggio 💯|costare 🏷️|pagare 💳|contare 🧮|risparmiare 🐷|spendere 💸|caro 💎|economico 👍|gratis 🎁|abbastanza ✋|quanti_anni 🎂|ricompensa 🎁|punto ⭐|triplo ×3|per_cento %|duecento 200|cinquecento 500|taglia 👕|moltiplicatore ×',
    'buio 🌑|lampada 💡|pipistrello 🦇|talpa 🐀|ragno 🕷️|osso 🦴|scheletro 💀|goccia 💧|roccia 🪨|binario 🛤️|treno 🚆|locomotiva 🚂|vagone 🚃|carbone ⚫|vapore ♨️|eco 📢|minatore 👷|torcia 🔦|caverna 🕳️|stalattite 🧊|fossile 🐚|elefante_nano 🐘|cristallo 💎|fungo 🍄|rifugio 🛖|tomba ⚰️|spirale 🌀|pozzo 🪣|scavare ⛏️|crollare 🧱|gocciolare 🚰|strisciare 🐍|accendere 🔛|spegnere 📴|sotterraneo 🚇|oscuro 🌚|stretto 🤏|nascosto 🙈|in_fondo ⬇️|ho_paura_del_buio 😨',
    'ala 🕊️|alto ⬆️|basso ⬇️|pilota 👨‍✈️|elica 🚁|grandine 🧊|arcobaleno 🌈|uragano 🌀|temporale ⛈️|aquila 🦅|piuma 🪶|nido 🐣|gancio 🪝|bussola 🧭|volo ✈️|altezza 📏|vuoto 🕳️|leggero 🍃|pesante 🏋️|sospeso 🎐|azzurro 🔵|galleggiare 🦆|sollevare 🏋️|oscillare 🎐|planare 🪂|precipitare ☄️|sorvolare 🛩️|mongolfiera 🎈|dirigibile 🎈|aquilone 🪁|paracadute 🪂|biplano 🛩️|hangar 🏚️|pista_decollo 🛫|cintura_sicurezza 💺|lassu ☝️|quaggiu 👇|tieniti_forte ✊|corrente_ascensionale 🌬️|vertigine 😵|parafulmine ⚡|antenna 📡|cannocchiale 🔭|ammiraglio 👨‍✈️|gravita 🍎|quota 📈',
    'lancetta 🕐|quadrante 🕛|ingranaggio ⚙️|pendolo 🕰️|molla 🌀|clessidra ⏳|sveglia ⏰|orologiaio 👨‍🔧|campana 🔔|mezzanotte 🕛|mezzora 🕧|attimo ⚡|calendario 📅|data 🗓️|dopodomani ⏩|altro_ieri ⏪|durante 🔄|nel_frattempo 🔁|all_improvviso ❗|una_volta 1×|per_sempre ♾️|durare ⏱️|succedere 🎬|ricominciare 🔄|costruttore 👷|fossato 🏞️|ponte_levatoio 🏰|freccia 🎯|arco 🏹|tamburo 🥁|accampamento 🏕️|antenato 🖼️|giocattolo 🧸|macchina_tempo 🕰️|robot 🤖|schermo 🖥️|tastiera ⌨️|intelligenza_artificiale 🧠|invenzione 💡|inventare 🧪|scienziato 👩‍🔬|astronave 🚀|pannello_solare 🔆|serra 🌱|nuovo ✨|eterno ♾️|medievale 🏰|diavolo 😈|fantasma 👻|che_ore_sono 🕒'
  ].join('|').split('|').forEach(function (x) { x = x.split(' '); PIC[x[0]] = x[1]; });
  // these signs exist as paintings of the story (stage-props.js); they fit the game better than the signs of the phone
  var PAINTED = {}; '🪑 🐘 🕷️ 🦇 💎 🧢 🛩️ 🎈 🪂 🧳 🪧 ⚓ 🥖 🧀 🍰 🎒 🪝 🧂 🚗 🚧 🔥 🚪 🌴 🍲 🏰 ⛪ 🎺 🌳'.split(' ').forEach(function (k) { PAINTED[k] = 1; });
  function picOf(w) {
    var id = String(w.id || '').replace(/^[a-z]_/, '');
    return Object.prototype.hasOwnProperty.call(PIC, id) ? PIC[id] : (/[^\x00-\x7f]/.test(w.pic || '') ? w.pic : (run && /[^\x00-\x7f]/.test(run.pics[w.it] || '') ? run.pics[w.it] : ''));
  }
  function paintPics(host) {
    var S = RB.stageProps, list = host.querySelectorAll('canvas[data-pic]'); if (!S || !list.length) return;
    function all() { Array.prototype.forEach.call(list, function (cv) {
      try { var c = cv.getContext('2d'), n = S.resolve(cv.getAttribute('data-pic'), null, null); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 144, 144); if (n && S.draw(c, n, 72, 74, 118, 0.3, { still: true, frozen: true })) cv.parentNode.classList.add('painted'); } catch (e) { /* the sign stays */ }
    }); }
    try { var p = S.preload(Array.prototype.map.call(list, function (cv) { return cv.getAttribute('data-pic'); })); if (p && p.then) p.then(function () { if (run) all(); }, function () {}); else all(); } catch (e) { log(e); }
  }

  // ================================================================ what the lesson shows
  // a meaning of the word list as people say it: "hallo; tschüss" and brackets belong into a dictionary
  var BOTH = { 'hallo; tschüss': 'hallo / tschüss', 'hola; chao': 'hola / chao', 'el pueblo; el país': 'el pueblo / el país' };      // here one half alone would be wrong
  function short(s) { s = String(s == null ? '' : s).trim(); return BOTH[s] || s.split(';')[0].replace(/\s*\([^)]*\)/g, '').trim() || s; }
  // all answers of one question; the bracket or the second meaning stays only where two answers would look the same
  function labels(list) {
    var a = (list || []).map(short); function twice(k) { return a.filter(function (x) { return x.toLowerCase() === a[k].toLowerCase(); }).length > 1; }
    var d = a.map(function (x, i) { return twice(i); }); a = a.map(function (x, i) { return d[i] ? String(list[i]).split(';')[0].trim() : x; });
    d = a.map(function (x, i) { return twice(i); }); return a.map(function (x, i) { return d[i] ? String(list[i]) : x; });
  }
  function isVocab(q) { return !!q && q.itemType === 'word' && q.kind !== 'order'; }
  function wordOf(w, topic) {
    if (w && typeof w === 'object') return w; var all = (RB.data && RB.data.words) || [], hit = null, i;
    for (i = 0; i < all.length; i++) if ((all[i].id === w || all[i].it === w) && (!hit || all[i].topic === topic)) hit = all[i];
    return hit;
  }
  function gateQ(q) {                                // a gate question → card question; only the kinds with answers to choose
    if (!q || !q.opts || q.opts.length < 2 || !(q.a >= 0) || (q.kind === 'listen' && !canHear())) return null;
    var heard = q.kind === 'listen' || q.kind === 'spell';
    if (heard && !canHear()) return null;
    var voc = isVocab(q);
    return { ask: q.ask, sub: q.sub, prompt: heard ? '' : (voc ? short(q.prompt) : q.prompt || ''), hear: heard ? q.speak : '', opts: (voc ? labels(q.opts) : q.opts).map(function (o, i) { return { main: o, ok: i === q.a }; }), why: q.meaning && q.meaning.main ? { main: '*' + short(q.meaning.main) + '* = ' + short(q.meaning.help), help: '' } : T(q.explain), say: q.say || '' };
  }
  function checkQ(c) {                               // the question of the episode; every wrong answer has its own explanation
    if (!c || !c.options || c.options.length < 2 || !c.line) return null; var p = T(c.line);
    var o = c.options.map(function (x) { return { main: plain(T(x.t).main), ok: !!x.ok, why: !x.ok && x.re && x.re.line ? T(x.re.line) : null }; });
    if (o.filter(function (x) { return x.ok; }).length !== 1) return null;
    return { prompt: p.main, sub: p.help, opts: shuffle(o), why: c.why ? T(c.why) : null, say: o.filter(function (x) { return x.ok; })[0].main, talk: true };
  }
  function build(id, data) {
    data = data || {}; var def = null, pack = null, I = RB.italian || {}, words = [], seen = {}, rule = null, qs = [], i;
    try { def = RB.levels.get(id); } catch (e) { /* none */ } def = def || {};
    try { if (I.lessonPack) pack = I.lessonPack(id); } catch (e) { log(e); } pack = pack || {};
    function add(w) { w = wordOf(w, def.topic); if (!w || words.length >= 10) return; var m = short(T(w).main); if (!m || seen[m]) return; seen[m] = 1; words.push(w); }
    (pack.words || []).forEach(add);
    if (words.length < 8) (data.words || []).forEach(add);
    if (words.length < 8) try { (I.briefing(def).words || []).forEach(add); } catch (e) { /* enough */ }
    if (words.length < 8) try { (I.words(def.topic) || []).slice(0, 10).forEach(function (w) { if (words.length < 8) add(w); }); } catch (e) { /* enough */ }
    var pr = pack.rule, er = data.rule;             // the pack's rule covers exactly what the gates ask, so it comes first
    if (pr && pr.when) rule = { when: pr.when, how: pr.how || null, ex: (pr.ex || []).slice(0, 3) };
    else if (er && er.rule) rule = { when: er.rule, how: null, ex: (er.ex || []).slice(0, 3) };
    if (!rule) try { var ls = I.lesson(def.grammar); if (ls && ls.intro) rule = { when: ls.intro.main && ls.intro.help && ls.intro.main !== ls.intro.help ? ls.intro : { main: ls.intro.help || ls.intro.main || T(ls.intro).main }, how: null, ex: (ls.examples || []).slice(0, 3) }; } catch (e) { /* no rule card */ }
    (pack.quiz || []).forEach(function (q) { q = gateQ(q); if (q && qs.length < 2) qs.push(q); });
    if (!qs.length) for (i = 0; i < 4 && !qs.length && words.length && I.wordQuestion; i++) try { var g = gateQ(I.wordQuestion(words[(i * 3) % words.length].id, 'recog')); if (g) qs.push(g); } catch (e) { /* next word */ }
    var ck = checkQ(data.check); if (ck) qs[qs.length > 1 ? 1 : qs.length] = ck;
    return { words: words, rule: rule, qs: qs.slice(0, 2) };
  }

  // ================================================================ the three cards
  function wordCard(w) {
    var p = T(w), m = short(p.main), h = short(p.help), g = picOf(w), long = m.length, one = m.split(/\s+/).reduce(function (a, b) { return Math.max(a, b.length); }, 0), key = g && PAINTED[g] ? g : '';
    var size = one > 13 || long > 22 ? ' xs' : (one > 10 || long > 15 ? ' sm' : '');
    return '<button type="button" class="lz-word' + size + '" data-say="' + esc(m) + '"><span class="lz-pic' + (/^[\d.,½¼%×+€]+$/.test(g) ? ' num' : '') + '" aria-hidden="true">' + (key ? '<canvas width="144" height="144" data-pic="' + esc(g) + '"></canvas>' : '') + '<i>' + esc(g || '✦') + '</i></span>' +
      '<span class="lz-wt"><b>' + esc(m) + '</b><small>' + esc(h) + '</small></span></button>';
  }
  function cardWords() { return { t: UI.words, sub: canHear() ? UI.hear : null, h: '<div class="lz-words n' + run.d.words.length + '">' + run.d.words.map(wordCard).join('') + '</div>' }; }
  function cardRule() {
    var r = run.d.rule, w = T(r.when), h = r.how ? T(r.how) : null;
    return { t: UI.rule, h: '<div class="lz-rule"><div class="lz-when"><p>' + mark(w.main) + '</p><small>' + mark(w.help) + '</small>' + (h && h.main ? '<div class="lz-how"><p>' + mark(h.main) + '</p><small>' + mark(h.help) + '</small></div>' : '') + '</div>' +
      '<div class="lz-exs">' + r.ex.map(function (e) { var p = T(e); return '<button type="button" class="lz-ex" data-say="' + esc(plain(p.main)) + '">' + ico('speaker') + '<span><b>' + mark(p.main) + '</b><small>' + mark(p.help) + '</small></span></button>'; }).join('') + '</div></div>' };
  }
  function cardQuiz(q) {
    var long = q.opts.some(function (o) { return o.main.length > 30; });
    return { t: UI.quiz, sub: UI.free, h: '<div class="lz-quiz' + (long ? ' long' : '') + '"><div class="lz-q">' + (q.ask && q.prompt !== q.ask ? '<span class="lz-ask">' + esc(q.ask) + '</span>' : '') +
      (q.hear ? '<button type="button" class="lz-hear" data-say="' + esc(q.hear) + '">' + ico('speaker') + '</button>' : '<p>' + mark(q.prompt) + '</p>') + (q.sub ? '<small>' + esc(plain(q.sub)) + '</small>' : '') + '</div>' +
      '<div class="lz-opts n' + q.opts.length + '">' + q.opts.map(function (o, i) { return '<button type="button" class="lz-opt" data-opt="' + i + '"><i>' + 'ABCD'.charAt(i) + '</i><span>' + esc(o.main) + '</span></button>'; }).join('') + '</div><div class="lz-fb" aria-live="polite"></div></div>' };
  }
  function pages(d) {
    var out = []; if (d.words.length >= 3) out.push({ c: cardWords, dot: 0 }); if (d.rule) out.push({ c: cardRule, dot: 1 });
    d.qs.forEach(function (q) { out.push({ c: function () { return cardQuiz(q); }, q: q, dot: 2 }); }); return out;
  }
  function show(i) {
    hush(); run.i = i; var p = run.pages[i], c = p.c(), t = T(c.t), last = i === run.pages.length - 1, el = run.el, s = c.sub ? T(c.sub) : null, seen = {}, dots = '';
    run.pages.forEach(function (q) { if (!seen[q.dot]) { seen[q.dot] = 1; dots += '<i class="' + (q.dot === p.dot ? 'on' : (q.dot < p.dot ? 'ok' : '')) + '"></i>'; } });
    run.left = p.q ? 1 : 0; el.className = 'lz k' + p.dot + (run.calm ? ' calm' : '');
    el.innerHTML = '<header class="lz-head"><h2>' + esc(t.main) + '<small>' + esc(t.help) + '</small></h2>' + (s ? '<p>' + esc(s.main) + '<small>' + esc(s.help) + '</small></p>' : '<p></p>') + '<div class="lz-dots" aria-hidden="true">' + dots + '</div></header>' +
      '<div class="lz-body">' + c.h + '</div>' +
      '<footer class="lz-foot"><button type="button" class="btn btn-metal lz-skip">' + lab(run.o.review ? UI.back : UI.skip) + '</button><button type="button" class="btn btn-big btn-fire lz-next"' + (p.q ? ' disabled' : '') + '>' + lab(last ? (run.o.review ? UI.done : UI.ride) : UI.next) + '</button></footer>';
    paintPics(el); el.scrollTop = 0;
    if (p.q && p.q.hear) say(p.q.hear, false);
    try { (p.q ? el : el.querySelector('.lz-next')).focus({ preventScroll: true }); } catch (e) { /* no focus */ }
  }
  function answer(k) {
    var p = run.pages[run.i], q = p && p.q; if (!q || !run.left || !q.opts[k]) return; run.left = 0;
    var ok = q.opts[k].ok, el = run.el, good = q.opts.filter(function (o) { return o.ok; })[0], why = (!ok && q.opts[k].why) || q.why, h;
    Array.prototype.forEach.call(el.querySelectorAll('.lz-opt'), function (b, i) { b.disabled = true; if (q.opts[i].ok) b.classList.add('good'); else b.classList.add(i === k ? 'bad' : 'rest'); });
    sfx(ok ? 'pickup' : 'click'); h = T(ok ? UI.yes : UI.no);
    var fb = el.querySelector('.lz-fb'); fb.className = 'lz-fb on ' + (ok ? 'yes' : 'no');
    fb.innerHTML = '<b class="lz-fbh">' + esc(h.main) + '</b><span>' + (why && why.main ? mark(bare(why.main)) + (why.help ? '<small>' + mark(bare(why.help)) + '</small>' : '') : (ok ? '' : esc(T(UI.isit).main) + ' <em>' + esc(good.main) + '</em>')) + '</span>';
    var n = el.querySelector('.lz-next'); n.disabled = false; say(q.say || good.main, false);
    try { n.focus({ preventScroll: true }); if (fb.scrollIntoView) fb.scrollIntoView({ block: 'nearest', behavior: run.calm ? 'auto' : 'smooth' }); } catch (e) { /* old browser */ }
  }
  function next() { if (!run || run.left) return; sfx('click'); if (run.i >= run.pages.length - 1) close(); else show(run.i + 1); }
  function hearIt(b) { say(b.getAttribute('data-say'), true); b.classList.remove('said'); void b.offsetWidth; b.classList.add('said'); }
  function onClick(e) {
    if (!run) return; var b = e.target && e.target.closest ? e.target.closest('button') : null; e.stopPropagation(); if (!b || b.disabled) return;
    if (b.classList.contains('lz-next')) next(); else if (b.classList.contains('lz-skip')) { sfx('click'); close(); }
    else if (b.hasAttribute('data-opt')) answer(+b.getAttribute('data-opt')); else if (b.hasAttribute('data-say')) hearIt(b);
  }
  // Enter / Space = the focused button or "Weiter", arrows = from button to button, 1-4 or A-D = answer, 1-9 = hear the word, Esc = off you go
  function onKey(e) {
    if (!run || !e || e.ctrlKey || e.metaKey || e.altKey) return;
    var c = e.code || '', d = /^(?:Digit|Numpad)([1-9])$/.exec(c), a = /^Key([ABCD])$/.exec(c), f = doc.activeElement, list, i;
    if (f && !run.el.contains(f)) f = null; if (f === run.el) f = null;
    if (c === 'Escape') { if (!e.repeat) close(); }
    else if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') { if (!e.repeat) { if (f && f.click) f.click(); else next(); } }
    else if ((d || a) && !e.repeat) { i = d ? +d[1] - 1 : 'ABCD'.indexOf(a[1]); if (run.pages[run.i].q) answer(i); else if (d) { list = run.el.querySelectorAll('.lz-body [data-say]'); if (list[i]) { list[i].focus(); hearIt(list[i]); } } }
    else if (c === 'Tab' || /^Arrow/.test(c)) {
      list = Array.prototype.filter.call(run.el.querySelectorAll('button'), function (b) { return !b.disabled; }); i = list.indexOf(f);
      var back = c === 'ArrowLeft' || c === 'ArrowUp' || (c === 'Tab' && e.shiftKey); i = i < 0 ? (back ? list.length - 1 : 0) : (i + (back ? -1 : 1) + list.length) % list.length; if (list[i]) list[i].focus(); run.el.classList.add('keys');
    } else if (c === 'KeyM' || c === '') return;
    e._rbUI = true; if (e.preventDefault) e.preventDefault(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else if (e.stopPropagation) e.stopPropagation();
  }
  function close() {
    if (!run) return; var r = run; run = null; hush();
    try { if (r.el.parentNode) r.el.parentNode.removeChild(r.el); if (r.ui) r.ui.removeAttribute('inert'); } catch (e) { log(e); }
    if (typeof r.done === 'function') r.done();
  }
  function open(id, data, done, o) {
    if (!doc || !doc.body || run) return false;
    try { if (!RB.levels.get(id) && !(data && (data.words || data.rule || data.check))) return false; } catch (e) { return false; }
    try {
      var calm = false; try { calm = !!((RB.save && RB.save.settings && RB.save.settings.reducedMotion) || (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches)); } catch (e) { /* moves */ }
      run = { id: id, done: done, o: o || {}, calm: calm, i: 0, left: 0, pics: ((RB.storyEpisodes || {})[id] || {}).pics || {}, d: null };
      run.d = build(id, data); run.pages = pages(run.d); if (!run.pages.length) { run = null; return false; }
      var el = run.el = doc.createElement('div'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.tabIndex = -1; el.addEventListener('click', onClick); doc.body.appendChild(el);
      run.ui = doc.getElementById('ui'); if (run.ui) run.ui.setAttribute('inert', '');
      if (RB.input && RB.input.clear) RB.input.clear(); show(0); return true;
    } catch (e) { log(e); try { if (run && run.el && run.el.parentNode) run.el.parentNode.removeChild(run.el); if (run && run.ui) run.ui.removeAttribute('inert'); } catch (x) { /* gone */ } run = null; return false; }
  }
  if (doc && root.addEventListener) root.addEventListener('keydown', onKey, true);

  RB.lesson = { open: open, close: close, playing: function () { return run ? run.id : null; }, build: build, short: short, labels: labels, isVocab: isVocab, picOf: function (w) { return picOf(wordOf(w) || {}); }, _dbg: { show: function (i) { if (run) show(i); }, answer: answer, run: function () { return run; } } };
})();
