/* tricks.js — stunt / trick tracker: flips, wheelies, stoppies, big air, perfect landings,
   hands-free jumps, near misses, airborne kills and the combo system (v2 "MASSIF" update).
   Node-loadable: touches nothing but RB at load time. */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};

  var TWO_PI = Math.PI * 2;
  var WINDOW = 2.5;          // s — tricks inside this window chain into one combo
  var MAX_MULT = 5;
  var SCRAP_DIV = 120;       // banked points / SCRAP_DIV = scrap
  var FLIP_SLACK = 1.0;      // rad — |rotation| ≥ 2π·n − slack counts as n flips (v3: more forgiving)
  var MIN_JUMP = 0.45;       // s — shorter hops are not judged at all (rough ground)
  var BAD_LANDING = 0.4;     // quality below this loses the combo
  var PERFECT = 0.9;         // quality at/above this = "Atterraggio perfetto"
  var WHEELIE_MIN_SPEED = 1.5;
  var STOPPIE_MIN_SPEED = 2.0;
  var HOLD_GRACE = 0.18;     // s — a wheel tapping the ground briefly does not end a wheelie
  var NEAR_DIST = 1.0;       // m clearance for "Sfiorato!" (barrels)

  // ------------------------------------------------------------------ definitions
  // Spanish names and descriptions: id → [name, description]
  var ES = {
    backflip: ['Salto hacia atrás', 'No sueltes el gas en el aire: la bici gira hacia atrás. ¡Aterriza sobre las ruedas!'],
    backflip2: ['Doble salto hacia atrás', 'Dos vueltas completas hacia atrás en un solo salto.'],
    backflip3: ['Triple salto hacia atrás', '¡Tres vueltas hacia atrás! Solo para pilotos locos.'],
    frontflip: ['Salto hacia delante', 'Mantén el freno en el aire: la bici gira hacia delante. ¡Es más difícil!'],
    frontflip2: ['Doble salto hacia delante', 'Dos vueltas completas hacia delante en un solo salto.'],
    frontflip3: ['Triple salto hacia delante', 'Tres vueltas hacia delante. ¡Nonna no quiere mirar!'],
    impennata: ['Caballito', 'Ve solo sobre la rueda trasera: puntos por cada segundo.'],
    stoppie: ['Invertido', 'Frena fuerte y ve solo sobre la rueda delantera: puntos por cada segundo.'],
    gran_salto: ['Gran salto', 'Quédate en el aire más de un segundo.'],
    volo_angelo: ['Vuelo del ángel', 'Quédate en el aire al menos dos segundos. ¡Como una gaviota!'],
    atterraggio_perfetto: ['Aterrizaje perfecto', 'Aterriza con las dos ruedas, recto sobre el suelo.'],
    mani_libere: ['Sin manos', 'No toques nada durante un salto de al menos un segundo.'],
    sfiorato: ['¡Por los pelos!', 'Pasa a menos de un metro de un enemigo o de un barril.'],
    schivata: ['¡Esquiva perfecta!', 'Esquiva (tecla Q o el botón con la flecha) justo cuando te alcanza un ataque.'],
    abbattimento: ['Derribo en vuelo', 'Destruye a un enemigo en pleno vuelo.'],
    super_corsaro: ['Supercorsario', '¡Salto hacia atrás y enemigo derribado en el mismo salto!'],
    sahur: ['¡Sahur derrotado!', 'De noche, a veces, te persigue un tronco con bate. ¡Derríbalo!']
  };
  function T(id, it, de, dit, dde, base, extra) {
    var es = ES[id] || [it, dit], o = { id: id, name: { it: it, de: de, es: es[0] }, desc: { it: dit, de: dde, es: es[1] }, base: base };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }
  var LIST = [
    T('backflip', "Salto all'indietro", 'Rückwärtssalto',
      "Tieni il gas in aria: la bici gira all'indietro. Atterra sulle ruote!",
      'Bleib in der Luft auf dem Gas: Das Rad dreht sich nach hinten. Lande auf den Rädern!', 250, { flips: 1, dir: 'back' }),
    T('backflip2', "Doppio salto all'indietro", 'Doppelter Rückwärtssalto',
      'Due giri completi all\'indietro in un solo salto.',
      'Zwei volle Drehungen nach hinten in einem Sprung.', 650, { flips: 2, dir: 'back', big: true }),
    T('backflip3', "Triplo salto all'indietro", 'Dreifacher Rückwärtssalto',
      'Tre giri all\'indietro! Solo per piloti pazzi.',
      'Drei Drehungen nach hinten! Nur für verrückte Fahrer.', 1200, { flips: 3, dir: 'back', big: true }),
    T('frontflip', 'Salto in avanti', 'Vorwärtssalto',
      'Tieni il freno in aria: la bici gira in avanti. È più difficile!',
      'Halte in der Luft die Bremse gedrückt: Das Rad dreht sich nach vorne. Das ist schwieriger!', 300, { flips: 1, dir: 'front' }),
    T('frontflip2', 'Doppio salto in avanti', 'Doppelter Vorwärtssalto',
      'Due giri completi in avanti in un solo salto.',
      'Zwei volle Drehungen nach vorne in einem Sprung.', 750, { flips: 2, dir: 'front', big: true }),
    T('frontflip3', 'Triplo salto in avanti', 'Dreifacher Vorwärtssalto',
      'Tre giri in avanti. Nonna non vuole guardare!',
      'Drei Drehungen nach vorne. Nonna will nicht hinschauen!', 1400, { flips: 3, dir: 'front', big: true }),
    T('impennata', 'Impennata', 'Wheelie',
      'Vai solo sulla ruota dietro: punti per ogni secondo.',
      'Fahr nur auf dem Hinterrad: Punkte für jede Sekunde.', 30, { hold: true }),
    T('stoppie', 'Impennata davanti', 'Stoppie (Wheelie vorne)',
      'Frena forte e vai solo sulla ruota davanti: punti per ogni secondo.',
      'Bremse stark und fahr nur auf dem Vorderrad: Punkte für jede Sekunde.', 50, { hold: true }),
    T('gran_salto', 'Gran salto', 'Großer Sprung',
      'Resta in aria più di un secondo.',
      'Bleib länger als eine Sekunde in der Luft.', 50, { bonus: true }),
    T('volo_angelo', "Volo d'angelo", 'Engelsflug',
      'Resta in aria almeno due secondi. Come un gabbiano!',
      'Bleib mindestens zwei Sekunden in der Luft. Wie eine Möwe!', 200, { bonus: true }),
    T('atterraggio_perfetto', 'Atterraggio perfetto', 'Perfekte Landung',
      'Atterra con tutte e due le ruote, dritto sul terreno.',
      'Lande mit beiden Rädern, gerade auf dem Boden.', 100, { bonus: true }),
    T('mani_libere', 'Mani libere', 'Freihändig',
      'Non toccare niente durante un salto di almeno un secondo.',
      'Berühre nichts während eines Sprungs von mindestens einer Sekunde.', 150),
    T('sfiorato', 'Sfiorato!', 'Knapp vorbei!',
      'Passa a meno di un metro da un nemico o da un barile.',
      'Fahr weniger als einen Meter an einem Gegner oder Fass vorbei.', 75),
    T('schivata', 'Schivata perfetta!', 'Perfekt ausgewichen!',
      'Schiva (tasto Q o il pulsante con la freccia) proprio quando un attacco ti colpisce.',
      'Weiche aus (Taste Q oder die Pfeil-Taste), genau wenn dich ein Angriff trifft.', 120),
    T('abbattimento', 'Abbattimento in volo', 'Abschuss im Flug',
      'Distruggi un nemico mentre sei in aria.',
      'Zerstöre einen Gegner, während du in der Luft bist.', 200),
    T('super_corsaro', 'Super Corsaro', 'Super-Korsar',
      "Salto all'indietro e nemico abbattuto nello stesso salto!",
      'Rückwärtssalto und Abschuss im selben Sprung!', 500, { big: true }),
    // v11 easter egg (enemies.js 'tungtung', night levels): the living log with the bat
    T('sahur', 'Sahur sconfitto!', 'Sahur besiegt!',
      'Di notte, a volte, un tronco con la mazza ti insegue. Abbattilo!',
      'Nachts jagt dich manchmal ein Holzklotz mit Schläger. Hau ihn um!', 670, { big: true })
  ];
  var BY_ID = {};
  for (var li = 0; li < LIST.length; li++) BY_ID[LIST[li].id] = LIST[li];

  var TEXT = {
    combo: { it: 'Combo', de: 'Kombo', es: 'Combo' },
    banked: { it: 'Incassato!', de: 'Kassiert!', es: '¡A la saca!' },
    lost: { it: 'Combo persa!', de: 'Kombo verloren!', es: '¡Combo perdido!' },
    badLanding: { it: 'Atterraggio sbagliato!', de: 'Schlechte Landung!', es: '¡Mal aterrizaje!' },
    crash: { it: 'Che botta!', de: 'Was für ein Aufprall!', es: '¡Menudo golpe!' }
  };

  // ------------------------------------------------------------------ helpers
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function wrap(a) {
    while (a > Math.PI) a -= TWO_PI;
    while (a < -Math.PI) a += TWO_PI;
    return a;
  }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function flipsFor(rot) {
    var r = Math.abs(rot || 0);
    var n = 0;
    while (r >= TWO_PI * (n + 1) - FLIP_SLACK) n++;
    return n;
  }
  function multFor(count) { return clamp(Math.floor(count || 1), 1, MAX_MULT); }   // style tricks in the chain = ×1…×5
  function bus() { return RB.bus || null; }
  function emit(evt, data) { var b = bus(); if (b && b.emit) b.emit(evt, data); }

  var active = null;   // the live tracker (only one ride runs at a time)

  // ------------------------------------------------------------------ tracker
  function create(sim) {
    if (active && active.destroy) active.destroy();

    var tr = {
      sim: sim || null,
      window: WINDOW + (sim && sim.stats && +sim.stats.comboAdd > 0 ? Math.min(1, +sim.stats.comboAdd) : 0),   // skill "Filo del discorso"
      combo: { count: 0, mult: 1, points: 0, timer: 0, tricks: [] },
      total: 0,        // banked points this ride
      best: 0,         // best banked combo this ride
      scrap: 0,        // scrap earned from tricks this ride
      stats: { backflips: 0, frontflips: 0, tricks: 0, combos: 0, lost: 0, bestMult: 1 },
      air: { active: false, time: 0, rotation: 0, flips: 0, handsFree: true, kills: 0 },
      hold: { kind: null, time: 0, ticks: 0 },
      last: null, saves: sim && sim.stats && +sim.stats.comboSave > 0 ? Math.min(3, +sim.stats.comboSave) : 0,   // skill "Rete di sicurezza"
      committed: false,
      destroyed: false
    };

    var clock = 0;
    var jump = null;          // {t0, x0, angle, rot, ownRot, handsFree, kills, maxTime}
    var wasAir = false;
    var dead = false;         // crashed — nothing more until reset
    var ended = false;        // finished — combo banked, tracking stops
    var pendingLand = null;   // 'land' event captured during the sim step
    var nearCool = {};        // enemy id -> clock until next near miss allowed
    var nearAny = 0;
    var barrels = null;       // cached barrel objects
    var barrelNear = {};      // barrel id -> min clearance while close
    var holdGrace = 0;
    var comboUses = {};       // trick id -> times used in current combo
    var styleSeq = 0;         // increments on every style trick (flips, holds, kills, near misses…)
    var closing = false;      // last jump had no style trick: the chain clock no longer freezes in the air

    function st() { return tr.sim && tr.sim.state ? tr.sim.state : null; }

    function refreshComboView() {
      tr.combo.mult = multFor(Math.max(1, tr.combo.count));
      if (tr.combo.mult > tr.stats.bestMult) tr.stats.bestMult = tr.combo.mult;
    }

    function clearCombo() {
      tr.combo.count = 0; tr.combo.mult = 1; tr.combo.points = 0; tr.combo.timer = 0;
      tr.combo.tricks = [];
      comboUses = {};
      closing = false;
    }

    // award a trick into the combo. opts: {count:bool (default true), points:override, extra fields}
    function award(id, opts) {
      if (dead || tr.destroyed) return null;
      opts = opts || {};
      var def = BY_ID[id]; if (!def) return null;
      var pts = num(opts.points) ? opts.points : def.base;
      if (!def.hold) {
        var uses = comboUses[id] || 0;
        pts = Math.round(pts * Math.max(0.25, 1 - 0.25 * uses));   // repeating the same trick pays less
        comboUses[id] = uses + 1;
      }
      if (pts <= 0) return null;
      var lpS = st(); if (lpS && lpS.leap && lpS.leap.s === 1) pts *= 2;              // over the great leap every trick counts double
      // style tricks raise the multiplier and refresh the chain window; bonus tricks (big air,
      // perfect landing) only add points, so just flying far cannot keep a combo alive forever
      var counts = opts.count !== false && !def.bonus;
      var fresh = tr.combo.points <= 0;
      if (counts) tr.combo.count++;
      tr.combo.points += pts;
      if (counts || def.hold) { styleSeq++; closing = false; }
      if (counts || def.hold || fresh) tr.combo.timer = tr.window;
      else if (tr.combo.timer < 0.6) tr.combo.timer = 0.6;   // let the popup breathe before banking
      refreshComboView();
      tr.stats.tricks++;
      if (id === 'backflip' || id === 'backflip2' || id === 'backflip3') tr.stats.backflips += def.flips * (opts.flipsMul || 1);
      if (id === 'frontflip' || id === 'frontflip2' || id === 'frontflip3') tr.stats.frontflips += def.flips * (opts.flipsMul || 1);
      var s = st();
      var ev = {
        id: id, name: def.name, points: pts, combo: tr.combo.count, mult: tr.combo.mult,
        comboPoints: tr.combo.points, comboValue: Math.round(tr.combo.points * tr.combo.mult),
        big: !!(def.big || opts.big), x: s ? s.x : 0, y: s ? s.y : 0
      };
      for (var k in opts) if (k !== 'points' && k !== 'count' && k !== 'big' && k !== 'flipsMul') ev[k] = opts[k];
      tr.combo.tricks.push({ id: id, points: pts });
      tr.last = ev;
      emit('trick', ev);
      return ev;
    }

    function bank() {
      if (tr.combo.points <= 0) { clearCombo(); return null; }
      var mult = multFor(Math.max(1, tr.combo.count));
      var banked = Math.round(tr.combo.points * mult);
      var scrap = Math.floor(banked / SCRAP_DIV);
      tr.total += banked;
      if (banked > tr.best) tr.best = banked;
      tr.scrap += scrap;
      tr.stats.combos++;
      var ev = { points: banked, scrap: scrap, raw: tr.combo.points, mult: mult, count: tr.combo.count,
        tricks: tr.combo.tricks.slice(), name: TEXT.banked };
      clearCombo();
      emit('comboEnd', ev);
      return ev;
    }

    function lose(reason) {
      if (tr.saves > 0 && tr.combo.points * tr.combo.mult >= SCRAP_DIV) { tr.saves--; endHold(); bank(); emit('comboSaved', { reason: reason || 'crash', left: tr.saves }); return false; }
      var had = tr.combo.points > 0;
      var ev = { points: tr.combo.points, mult: multFor(Math.max(1, tr.combo.count)), reason: reason || 'crash',
        name: TEXT.lost };
      clearCombo();
      endHold();
      if (had) { tr.stats.lost++; emit('comboLost', ev); }
      return had;
    }

    function endHold() { tr.hold.kind = null; tr.hold.time = 0; tr.hold.ticks = 0; holdGrace = 0; }

    // ---------------------------------------------------------------- jump lifecycle
    function takeoff(s) {
      jump = { styleSeq: styleSeq, t0: clock, st0: num(s.t) ? s.t : clock, x0: s.x, angle: s.angle || 0, ownRot: 0,
        stateRot: null, handsFree: true, kills: 0, time: 0 };
      tr.air.active = true; tr.air.time = 0; tr.air.rotation = 0; tr.air.flips = 0;
      tr.air.handsFree = true; tr.air.kills = 0;
      endHold();
    }

    function slopeAt(x) {
      var sim = tr.sim;
      if (!sim || typeof sim.groundY !== 'function') return null;
      var a = sim.groundY(x - 0.6), b = sim.groundY(x + 0.6);
      if (!num(a) || !num(b)) return null;
      return Math.atan2(b - a, 1.2);
    }

    // landing quality when physics does not provide one (v1 physics)
    function fallbackQuality(s, hard) {
      if (s.crashed) return 0;
      var slope = slopeAt(s.x);
      if (slope === null) slope = 0;
      var err = Math.abs(wrap((s.angle || 0) - slope));
      var q = 1 - clamp((err - 0.08) / 0.9, 0, 1);
      var w = s.wheels;
      if (w && w.length === 2) {
        var both = w[0].onGround && w[1].onGround;
        if (!both) q *= 0.9;
      }
      if (hard) q *= 0.75;
      return clamp(q, 0, 1);
    }

    function land(s) {
      var j = jump; jump = null;
      tr.air.active = false;
      if (!j) return;
      var info = pendingLand; pendingLand = null;
      var airTime = j.time;
      var rot = null, quality = null, hard = false;
      if (info) {
        if (num(info.airTime)) airTime = Math.max(airTime, info.airTime);
        if (num(info.rotation)) rot = info.rotation;
        if (num(info.quality)) quality = info.quality;
        hard = !!info.hard;
      }
      var ll = s.lastLanding;
      if (ll && num(ll.t) && ll.t >= j.st0 - 1e-6) {
        if (rot === null && num(ll.rotation)) rot = ll.rotation;
        if (quality === null && num(ll.quality)) quality = ll.quality;
        if (num(ll.airTime)) airTime = Math.max(airTime, ll.airTime);
        if (!info) hard = !!ll.hard;
      }
      if (rot === null) rot = (j.stateRot !== null && Math.abs(j.stateRot) >= Math.abs(j.ownRot) - 0.3) ? j.stateRot : j.ownRot;
      var flips = flipsFor(rot);
      if (airTime < MIN_JUMP && flips === 0) { tr.air.rotation = 0; return; }
      if (quality === null) quality = fallbackQuality(s, hard);
      if (s.crashed) quality = 0;
      tr.air.rotation = rot; tr.air.flips = flips;

      if (quality < BAD_LANDING) {
        if (flips > 0 || airTime >= 1) emit('trickFail', { reason: 'landing', quality: quality, flips: flips,
          name: TEXT.badLanding });
        lose('landing');
        return;
      }

      var backflip = false;
      var seq0 = styleSeq, hadCombo = tr.combo.points > 0;
      if (flips > 0) {
        var back = rot > 0;
        var n = Math.min(flips, 3);
        var id = (back ? 'backflip' : 'frontflip') + (n > 1 ? String(n) : '');
        var base = BY_ID[id].base;
        var extraFlips = flips - n;                       // quadruple+ = triple plus a bonus per extra turn
        award(id, { points: base + extraFlips * Math.round(base / 3), flips: flips, rotation: rot,
          flipsMul: flips / n });
        backflip = back;
      }
      if (airTime >= 2) {
        award('volo_angelo', { points: BY_ID.volo_angelo.base + Math.min(6, Math.floor(airTime - 2)) * 50,
          airTime: airTime });
      } else if (airTime >= 1.2) {
        award('gran_salto', { airTime: airTime });
      }
      if (j.handsFree && airTime >= 1) award('mani_libere', { airTime: airTime });
      if (quality >= PERFECT && (airTime >= 0.6 || flips > 0)) award('atterraggio_perfetto', { quality: quality });
      if (backflip && j.kills > 0) award('super_corsaro', { kills: j.kills });
      // a jump with only big-air / landing bonuses does not extend a running chain
      if (styleSeq === seq0 && tr.combo.points > 0 && j.styleSeq === styleSeq) {
        closing = true;
        if (hadCombo) tr.combo.timer = Math.min(tr.combo.timer, 1.0);
      }
    }

    // ---------------------------------------------------------------- bus listeners
    var L = {
      land: function (d) { if (d && jump) pendingLand = d; },
      takeoff: function () { /* takeoff is detected from state; event kept for symmetry */ },
      enemyKilled: function (d) {
        if (dead || ended) return;
        var s = st();
        var inAir = !!(d && d.airborne) || !!(s && s.airborne) || !!jump;
        if (!inAir) return;
        if (jump) { jump.kills++; tr.air.kills = jump.kills; }
        var en = d && d.enemy;
        award('abbattimento', { enemy: en ? en.type : null, boss: !!(en && en.boss),
          points: BY_ID.abbattimento.base + (en && en.boss ? 300 : 0) });
      },
      nearMiss: function (d) {
        if (dead || ended) return;
        var en = d && d.enemy;
        var key = en && en.id !== undefined ? String(en.id) : '_';
        if ((nearCool[key] || 0) > clock || nearAny > clock) return;
        nearCool[key] = clock + 3; nearAny = clock + 0.5;
        award('sfiorato', { enemy: en ? en.type : null });
      },
      // v4: an attack passed through the dodge's i-frames (physics emits it once per dodge)
      dodgePerfect: function (d) {
        if (dead || ended) return;
        award('schivata', { source: d && d.source ? d.source : null });
      },
      sahurDefeated: function (d) {
        if (dead || ended) return;
        award('sahur', { airborne: !!(d && d.airborne) });
      },
      crash: function () { crashNow(); },
      finish: function () { finishNow(); }
    };
    function listen(on) {
      var b = bus(); if (!b) return;
      for (var k in L) { if (on) b.on(k, L[k]); else b.off(k, L[k]); }
    }

    function crashNow() {
      if (dead || tr.destroyed) return;
      dead = true;
      jump = null; tr.air.active = false; pendingLand = null;
      lose('crash');
    }
    function finishNow() {
      if (ended || dead || tr.destroyed) return;
      ended = true;
      var s = st();
      if (jump && s) {
        if (pendingLand || !s.airborne) land(s);
        else {
          // crossed the line mid-air: completed flips count if the bike is roughly upright, no landing bonuses
          var j = jump;
          var rot = j.stateRot !== null ? j.stateRot : j.ownRot;
          var flips = flipsFor(rot);
          var slope = slopeAt(s.x);
          var upright = Math.abs(wrap((s.angle || 0) - (slope === null ? 0 : slope))) < 0.8;
          if (flips > 0 && upright) {
            var n = Math.min(flips, 3);
            var id = (rot > 0 ? 'backflip' : 'frontflip') + (n > 1 ? String(n) : '');
            award(id, { points: BY_ID[id].base + (flips - n) * Math.round(BY_ID[id].base / 3), flips: flips,
              rotation: rot, flipsMul: flips / n });
          }
        }
      }
      jump = null; tr.air.active = false;
      endHold();
      bank();
    }

    // ---------------------------------------------------------------- per-frame checks
    function speedOf(s) {
      if (num(s.speed)) return Math.abs(s.speed);
      return Math.sqrt((s.vx || 0) * (s.vx || 0) + (s.vy || 0) * (s.vy || 0));
    }

    function updateHold(dt, s) {
      var kind = null;
      var w = s.wheels;
      var wheelie = num(s.wheelie) ? s.wheelie > 0 : !!(w && w[0] && w[1] && w[0].onGround && !w[1].onGround);
      var stoppie = num(s.stoppie) ? s.stoppie > 0 : !!(w && w[0] && w[1] && w[1].onGround && !w[0].onGround);
      var v = speedOf(s);
      if (wheelie && v >= WHEELIE_MIN_SPEED) kind = 'impennata';
      else if (stoppie && v >= STOPPIE_MIN_SPEED) kind = 'stoppie';

      if (kind && kind === tr.hold.kind) {
        holdGrace = 0;
      } else if (!kind && tr.hold.kind) {
        holdGrace += dt;
        if (holdGrace <= HOLD_GRACE) kind = tr.hold.kind;   // brief tap: keep holding
        else { endHold(); return; }
      } else if (kind && kind !== tr.hold.kind) {
        endHold(); tr.hold.kind = kind;
      }
      if (!kind) return;
      tr.hold.time += dt;
      if (tr.combo.points > 0) tr.combo.timer = tr.window;    // chain stays alive while balancing
      var need = tr.hold.ticks + 1;
      if (tr.hold.time >= need) {
        tr.hold.ticks = need;
        var def = BY_ID[kind];
        var cap = kind === 'stoppie' ? 120 : 90;
        var pts = Math.min(cap, def.base + 10 * (need - 1));
        award(kind, { points: pts, count: need === 1, secs: need, tick: true });
      }
    }

    function updateBarrels(s) {
      if (!barrels) {
        barrels = [];
        var objs = (tr.sim && tr.sim.objects) || [];
        for (var i = 0; i < objs.length; i++) if (objs[i] && objs[i].type === 'barrel') barrels.push(objs[i]);
      }
      if (!barrels.length) return;
      var pts = [[s.x, s.y]];
      if (s.wheels) for (var k = 0; k < s.wheels.length; k++) pts.push([s.wheels[k].x, s.wheels[k].y]);
      if (s.rider && s.rider.head) pts.push([s.rider.head.x, s.rider.head.y]);
      for (var b = 0; b < barrels.length; b++) {
        var o = barrels[b];
        var key = String(o.id);
        if (o.dead || o.exploded) { delete barrelNear[key]; continue; }
        var dx = s.x - o.x;
        if (dx < -3) continue;
        if (dx > 1.2) {
          if (barrelNear[key] !== undefined) {
            if (barrelNear[key] < NEAR_DIST && speedOf(s) > 3) {
              if (nearAny <= clock) { nearAny = clock + 0.5; award('sfiorato', { barrel: true }); }
            }
            delete barrelNear[key];
          }
          continue;
        }
        var r = num(o.r) ? o.r : 0.45;
        var m = Infinity;
        for (var p = 0; p < pts.length; p++) {
          var ddx = pts[p][0] - o.x, ddy = pts[p][1] - o.y;
          var d = Math.sqrt(ddx * ddx + ddy * ddy) - r;
          if (d < m) m = d;
        }
        if (barrelNear[key] === undefined || m < barrelNear[key]) barrelNear[key] = m;
      }
    }

    tr.update = function (dt, input) {
      if (tr.destroyed) return;
      var s = st();
      if (!s || !(dt > 0)) return;
      dt = Math.min(dt, 0.1);
      clock += dt;
      if (dead) return;
      if (s.crashed) { crashNow(); return; }
      if (ended) return;
      if (s.finished) { finishNow(); return; }
      input = input || {};

      var air = !!s.airborne;
      // physics may have bounced: land event this frame but airborne again already
      if (wasAir && jump && (!air || pendingLand)) {
        land(s);
        if (dead) return;
        wasAir = false;
      }
      if (air && !jump) takeoff(s);

      if (jump) {
        jump.time += dt;
        if (num(s.airTime) && s.airTime > jump.time) jump.time = s.airTime;
        var ang = s.angle || 0;
        jump.ownRot += wrap(ang - jump.angle);
        jump.angle = ang;
        if (num(s.airRotation)) jump.stateRot = s.airRotation;
        if ((input.gas || 0) > 0.05 || (input.brake || 0) > 0.05 || input.boost) jump.handsFree = false;
        tr.air.time = jump.time;
        tr.air.rotation = jump.stateRot !== null ? jump.stateRot : jump.ownRot;
        tr.air.flips = flipsFor(tr.air.rotation);
        tr.air.handsFree = jump.handsFree;
      } else {
        pendingLand = null;
        updateHold(dt, s);
      }
      wasAir = air;

      updateBarrels(s);

      // the chain clock runs on the ground and during the first 0.3 s of a hop; it freezes in real air
      if (tr.combo.points > 0 && !tr.hold.kind && (!jump || closing || jump.time < 0.3)) {
        tr.combo.timer -= dt;
        if (tr.combo.timer <= 0) bank();
      }
    };

    tr.reset = function () {
      clearCombo(); endHold();
      tr.total = 0; tr.best = 0; tr.scrap = 0; tr.last = null; tr.committed = false;
      tr.stats = { backflips: 0, frontflips: 0, tricks: 0, combos: 0, lost: 0, bestMult: 1 };
      tr.air = { active: false, time: 0, rotation: 0, flips: 0, handsFree: true, kills: 0 };
      clock = 0; jump = null; wasAir = false; styleSeq = 0; closing = false; dead = false; ended = false; pendingLand = null;
      nearCool = {}; nearAny = 0; barrels = null; barrelNear = {};
      if (!tr.destroyed) { listen(false); listen(true); }
    };

    tr.setSim = function (newSim) { tr.sim = newSim || null; tr.reset(); };

    // bank the running combo now (e.g. on quit); returns the comboEnd payload or null
    tr.bank = function () { if (tr.destroyed || dead) return null; jump = null; tr.air.active = false; endHold(); return bank(); };
    tr.award = function (id, opts) { return award(id, opts); };
    tr.lose = function (reason) { return lose(reason); };
    tr.isComboActive = function () { return tr.combo.points > 0; };
    tr.comboValue = function () { return Math.round(tr.combo.points * multFor(Math.max(1, tr.combo.count))); };

    tr.destroy = function () {
      if (tr.destroyed) return;
      listen(false);
      tr.destroyed = true;
      jump = null; tr.air.active = false;
      if (active === tr) active = null;
    };

    listen(true);
    active = tr;
    return tr;
  }

  // write a finished ride into RB.save.tricks / levels[id].trick (idempotent per tracker)
  function commit(tracker, levelId) {
    if (!tracker || tracker.committed) return false;
    var save = RB.save; if (!save) return false;
    tracker.committed = true;
    var t = save.tricks = save.tricks || { best: 0, total: 0, backflips: 0, frontflips: 0 };
    t.total = (t.total || 0) + (tracker.total || 0);
    t.best = Math.max(t.best || 0, tracker.best || 0);
    t.backflips = (t.backflips || 0) + Math.round(tracker.stats.backflips || 0);
    t.frontflips = (t.frontflips || 0) + Math.round(tracker.stats.frontflips || 0);
    if (levelId && save.levels) {
      var L = save.levels[levelId] = save.levels[levelId] || { done: false, stars: 0, best: null };
      L.trick = Math.max(L.trick || 0, tracker.total || 0);
    }
    return true;
  }

  RB.tricks = {
    list: LIST,
    get: function (id) { return BY_ID[id] || null; },
    text: TEXT,
    WINDOW: WINDOW,
    MAX_MULT: MAX_MULT,
    SCRAP_DIV: SCRAP_DIV,
    FLIP_SLACK: FLIP_SLACK,
    flipsFor: flipsFor,
    multFor: multFor,
    scrapFor: function (points) { return Math.floor((points || 0) / SCRAP_DIV); },
    create: create,
    commit: commit,
    active: function () { return active; }
  };
})();
