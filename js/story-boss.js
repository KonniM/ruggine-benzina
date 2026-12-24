/* story-boss.js — the scenes before and after the boss fights as painted pictures. The words stay those of story.js; this file only says
   what is seen: the painted place of the level (land), the painted boss of the ride (shot field `boss`, js/story-levels.js drawBossIn), painted people.
   Loads after story.js and story-side.js. Without story-levels.js nothing changes. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {}, St = RB.story, SC = St && St.scenes; if (!SC || !St.paintScene) return;
  function put(a, o) { for (var k in o || {}) a[k] = o[k]; return a; }
  function p(id, x, expr, pose, look, o) { return put({ id: id, x: x, expr: expr || 'neutral', pose: pose || 'idle', look: look || null }, o); }
  function o(id, x, s, q) { return put({ id: id, x: x, s: s || 1, y: 0 }, q); }
  // level (painted place), set (sound, light of close shots), hour, pixels per metre when the boss fills the picture, metres above the ground, half width of the shadow
  var B = {
    pescatore: { land: 'st_pauls_bay', set: 'coast', time: 'dawn', m: 84, foot: 4 }, rottame: { land: 'ta_qali', set: 'desert', time: 'golden', m: 52, foot: 5.5 }, cavaliere: { land: 'birgu', set: 'night', time: 'night', m: 96, foot: 3.4 },
    tempesta: { land: 'hal_far', set: 'storm', time: 'storm', m: 66, up: 2.7 }, gigante: { land: 'ggantija', set: 'temple', time: 'dusk', m: 50, foot: 2.6 }, corsaro: { land: 'grand_harbour', set: 'harbour', time: 'dusk', m: 50, foot: 8, big: 1 },
    treno: { land: 'galleria_mdina', set: 'mine', time: 'dark', m: 60, foot: 6.5, big: 1 }, elefante: { land: 'ghar_dalam_fondo', set: 'cave', time: 'dark', m: 72, foot: 4 }, regina: { land: 'ruggine_madre', set: 'cave', time: 'dark', m: 92, up: 2.3, big: 1 },
    gabbiere: { land: 'nido_gabbiere', set: 'cielo', time: 'golden', m: 54, foot: 3.4 }, gladiatori: { land: 'cielo_1940', set: 'cielo', time: 'storm', m: 88, up: 3, big: 1 }, ammiraglio: { land: 'cuore_arca', set: 'arca', time: 'dark', m: 43, foot: 4, big: 1 },
    basilisco: { land: 'torre_assedio', set: 'assedio', time: 'golden', m: 72, foot: 5.5 }, nonna3000: { land: 'cucina_3000', set: 'futuro', time: 'night', m: 52, foot: 3.4, big: 1 }, orologiaio: { land: 'cuore_tempo', set: 'orologio', time: 'dark', m: 45, foot: 3, big: 1 }
  };
  function bossOf(id, k, x, q) { var b = B[id]; return put({ type: 'boss_' + id, m: b.m * k, x: x, up: b.up, foot: b.foot }, q); }
  function wide(id, size, chars, q) { var b = B[id]; return put({ type: 'wide', set: b.set, time: b.time, land: b.land, size: size, move: 'static', chars: chars || [], props: [] }, q); }
  function face(id, who, expr, q) { var b = B[id]; return put({ type: 'close', size: 'cu', set: b.set, time: b.time, who: who, expr: expr, move: 'push' }, q); }
  function home(who, expr, pose, prop, q) { return put({ type: 'medium', size: 'ms', set: who === 'guze' ? 'officina' : 'cucina', time: 'golden', move: 'push', say: 1, who: who, expr: expr, chars: [p(who, -0.1, expr, pose, 'right')], props: prop ? [o(prop, 0.42, 1.5, { y: 0.1 })] : [] }, q); }
  function text(s) { return !!(s && s.line && (typeof s.line === 'object' ? s.line.it || s.line.L : s.line)); }
  // the shots of the old scene that speak, without their old pictures. More: what is different in the new shot
  function word(s, q) { var n = {}, k; for (k in s) n[k] = s[k]; ['cine', 'pic', 'impact', 'cam', 'move', 'angle', 'frame', 'focus', 'fd', 'amt', 'at0', 'cue'].forEach(function (z) { delete n[z]; }); return put(n, q); }
  function mute(s, d, q) { return word(s, put({ line: '', who: null, card: null, d: d, at: null, hit: null, sfx: null, shake: 0, flash: 0, score: null }, q)); }

  Object.keys(B).forEach(function (id) {
    if (id === 'orologiaio') return; var b = B[id], a = SC['boss_' + id + '_intro'], z = SC['boss_' + id + '_defeat'], L, card, D, li;
    if (a) {
      card = a.shots.filter(function (s) { return s.card && s.who === 'boss'; })[0]; L = a.shots.filter(function (s) { return text(s) && s !== card; });
      if (card && L.length === 3) {
        a.shots = [word(L[0], { d: 4.2, size: 'ews', at: null }), word(L[1], { d: 3.6, size: 'ws', at: null }), word(L[2], { d: 3.6, size: 'ws', at: null, hit: null }), mute(L[2], 1.6, { size: 'cu', hit: 'heartbeat', at: [{ t: 1.1, rise: b.big ? 8 : 4 }] }), word(card, { d: 4.6, size: 'fs', flash: 0.3, shake: 0.6 })];
        St.paintScene('boss_' + id + '_intro', {}, {
          0: wide(id, 'ews', [], { ride: { from: -0.72, to: -0.4 }, move: 'push', boss: bossOf(id, 0.4, 0.46, { sil: 0.5 }) }),
          1: wide(id, 'ws', [], { move: 'push', boss: bossOf(id, 0.74, 0.3, { to: 0.12, sil: 0.12 }) }),
          2: wide(id, 'ws', [], { ride: { x: -0.62, still: 1 }, boss: bossOf(id, 0.62, 0.42, { to: 0.34 }) }),
          3: face(id, 'rider', 'determined'),
          4: wide(id, 'ws', [], { angle: 'low', move: 'push', boss: bossOf(id, 1, 0.16, { grow: 1.08 }) })
        });
      }
    }
    if (z) {
      D = z.shots; L = D.filter(text); li = L[2]; if (L.length < 3) return;
      var last = li && li.who, now = [mute(L[0], 0.1)], pic = {}, n = 0, add = function (s, q) { now[n] = s; pic[n++] = q; };
      add(word(L[0], { d: 3.6, size: 'ws', flash: 0.4, shake: 0.8, hit: b.big ? 'braam' : 'boom' }), wide(id, 'ws', [], { boss: bossOf(id, 0.86, 0.2, { down: true, up: b.up ? b.up * 0.4 : 0, grow: 1 }), move: 'push', smoke: 1 }));
      add(word(L[1], { d: 3.8, size: 'ws' }), wide(id, 'ws', [p('rider', -0.66, 'worried', 'idle', 'right')], { boss: bossOf(id, id === 'corsaro' || id === 'treno' ? 0.9 : 1.05, 0.3, { down: true, up: b.up ? b.up * 0.34 : 0, grow: 1.04 }) }));
      if (last === 'nonna') add(word(li, { d: 4.2, size: 'ms' }), home('nonna', 'happy', 'stir', 'pot'));
      else if (last === 'guze') add(word(li, { d: 4.2, size: 'ms' }), home('guze', 'happy', 'point', 'radio'));
      else add(word(li, { d: 4.2, size: 'ws' }), wide(id, 'ws', [p('rider', -0.66, 'surprised', 'reach', 'right')], { boss: bossOf(id, 0.9, 0.34, { down: true, grow: 1 }), move: 'push' }));
      if (id === 'elefante' && L[3]) add(word(L[3], { d: 3.4, size: 'ews' }), wide(id, 'ews', [], { boss: bossOf(id, 0.5, 0.1, { down: true, sil: 0.3 }), move: 'pull' }));
      if (id === 'rottame') {      // the way home is free, but there is only one place in the boat
        var H = function (chars, props, q) { return put({ type: 'wide', set: 'harbour', time: 'dusk', size: 'ws', move: 'static', chars: chars, props: props }, q); };
        L.slice(3).forEach(function (s, i) { add(word(s, { d: 3.8 }), [H([p('rider', -0.42, 'happy', 'idle', 'right')], [o('st_ferry', 0.14, 2.6, { y: 0.33, air: 1 })], { move: 'push' }), H([p('rider', -0.4, 'worried', 'idle', 'bambina'), p('bambina', -0.12, 'sad', 'reach', 'rider')], [o('st_ferry', 0.14, 2.6, { y: 0.33, air: 1 })]), { type: 'close', size: 'cu', set: 'harbour', time: 'dusk', who: 'rider', expr: 'warm', move: 'push', say: 1 }, H([p('rider', -0.42, 'sad', 'wave', 'right')], [o('st_ferry', 0.14, 2.6, { y: 0.33, air: 1, go: { x: 0.34 } })], { move: 'pull' })][i]); });
      } else if (id !== 'cavaliere') add(mute(li, 2.2, { size: 'ews' }), wide(id, 'ews', [], { ride: { from: -0.3, to: 0.2 }, move: 'pull' }));
      z.shots = now; St.paintScene('boss_' + id + '_defeat', {}, pic);
    }
  });
  // the fight for the lost hour: the rider brings the proof, the clockmaker does not want to see it
  (function () {
    var id = 'orologiaio', a = SC.boss_orologiaio_intro, z = SC.boss_orologiaio_defeat, S, card, l; if (!a || !z) return;
    S = a.shots.filter(text); card = a.shots.filter(function (s) { return s.card; })[0]; l = S.filter(function (s) { return s !== card; });
    if (card && l.length === 5) {
      a.shots = [word(l[0], { d: 4.2, size: 'ews' }), word(l[1], { d: 4, size: 'ws' }), word(l[2], { d: 3.6, size: 'ws' }), word(l[3], { d: 3.8, size: 'ms' }), word(l[4], { d: 3.8, size: 'ws' }), word(card, { d: 4.6, size: 'fs', flash: 0.3, shake: 0.6 })];
      St.paintScene('boss_orologiaio_intro', {}, {
        0: wide(id, 'ews', [], { ride: { from: -0.74, to: -0.42 }, move: 'push' }),
        1: wide(id, 'ws', [], { move: 'push', boss: bossOf(id, 0.8, 0.34, { to: 0.26, sil: 0.4 }) }),
        2: wide(id, 'ws', [p('rider', -0.56, 'worried', 'idle', 'right')], { boss: bossOf(id, 1, 0.3), angle: 'low' }),
        3: { type: 'insert', size: 'cu', set: 'orologio', time: 'dark', move: 'push', say: 1, who: 'rider', prop: 'letter', hand: 'rider' },
        4: wide(id, 'ws', [p('rider', -0.56, 'determined', 'reach', 'right')], { move: 'push', boss: bossOf(id, 1.1, 0.3, { to: 0.22 }) }),
        5: wide(id, 'ws', [], { angle: 'low', move: 'push', boss: bossOf(id, 1, 0.1, { grow: 1.08 }) })
      });
    }
    S = z.shots.filter(text); if (S.length !== 3) return;
    z.shots = [word(S[0], { d: 3.8, size: 'ws', flash: 0.5, shake: 0.8, hit: 'braam' }), word(S[1], { d: 4.2, size: 'ws', hit: null, flash: 0, shake: 0 }), word(S[2], { d: 4.2, size: 'ws' }), mute(S[2], 2.4, { size: 'ews' })];
    St.paintScene('boss_orologiaio_defeat', {}, {
      0: wide(id, 'ws', [], { move: 'push', boss: bossOf(id, 0.86, 0.2, { down: true, grow: 1 }) }),
      1: wide(id, 'ws', [p('rider', -0.6, 'warm', 'reach', 'right')], { move: 'push', boss: bossOf(id, 1, 0.24, { down: true }) }),
      2: wide(id, 'ws', [p('rider', -0.6, 'happy', 'idle', 'right')], { time: 'golden', move: 'static', boss: bossOf(id, 1, 0.24, { down: true, grow: 1 }) }),
      3: wide(id, 'ews', [], { time: 'golden', ride: { from: -0.3, to: 0.2 }, move: 'pull' })
    });
  })();
  // ---- the two teachers: Aaron (driving school) and Francesco (language school), their fights and their evenings in the café
  (function () {
    var HAND = '"Bradley Hand", "Segoe Script", "Comic Sans MS", cursive', PI = Math.PI;
    var photo = null, INK = {
      it: { dear: 'Cara Carmela,', a: 'il tuo stuffat è', b: ['la ', 'mio', ' vita.'], fix: 'mia', love: 'Il tuo Ġużè', nice: 'Bellissima.', mark: '10 e lode', menu: ['2 ', 'caffès', ''], mfix: 'caffè', item: 'torta', M: 'Menù' },
      de: { dear: 'Liebe Carmela,', a: 'dein Eintopf ist', b: ['', 'meine', ' Leben.'], fix: 'mein', love: 'Dein Ġużè', nice: 'Wunderschön.', mark: '1 *', menu: ['', 'das', ' Kuchen'], mfix: 'der', item: 'Tee', M: 'Karte' },
      es: { dear: 'Querida Carmela,', a: 'me gusta tu estofado.', b: ['Tú ', 'es', ' mi vida.'], fix: 'eres', love: 'Tu Ġużè', nice: 'Preciosa.', mark: '10  M. H.', menu: ['2 ', 'café', ''], mfix: 'cafés', item: 'tarta', M: 'Menú' }
    };
    function ink() { var l = RB.save && RB.save.settings && RB.save.settings.learn; return INK[l] || INK.it; }
    function art(c, id, x, y, q) { return !!(RB.paint && RB.paint.drawArt && RB.paint.drawArt(c, id, x, y, q || {})); }
    function write(c, s, x, y, px, col, al, max) { c.font = '700 ' + px + 'px ' + HAND; c.textAlign = al || 'left'; c.fillStyle = col || '#33406a'; if (max) c.fillText(s, x, y, max); else c.fillText(s, x, y); }
    function red(c, pts, w) { c.strokeStyle = '#c22a1e'; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke(); }
    // a word that was wrong: struck through, the right one above it
    function fixed(c, q, fix, x, y, px) { c.font = '700 ' + px + 'px ' + HAND; var a = c.measureText(q[0]).width, b = c.measureText(q[1]).width; write(c, q.join(''), x, y, px); red(c, [[x + a - 6, y - px * 0.22], [x + a + b * 0.5, y - px * 0.3], [x + a + b + 6, y - px * 0.36]], px * 0.09); write(c, fix, x + a + 2, y - px * 0.86, px * 1.02, '#c22a1e'); }
    function pen(c, x, y, rot, s) { c.save(); c.translate(x, y); c.rotate(rot); c.save(); c.translate(7, 12); c.globalAlpha *= 0.4; art(c, 'stage/pen_red', 0, 0, { scale: s, tint: '#140808', tintA: 1 }); c.restore(); art(c, 'stage/pen_red', 0, 0, { scale: s }); c.restore(); }
    // a sheet on the table under the lamp, seen from above. draw = what is written, box units of 720 px height
    function onTable(id, rot, draw, q) {
      q = q || {};
      return function (c, W, t) {
        var k = Math.min(1, W / 900), z = 1.02 + Math.min(t, 6) * 0.008, g = c.createRadialGradient(W * 0.46, 300, 120, W * 0.5, 360, Math.max(W, 900) * 0.62); c.save(); c.translate(W / 2, 360); c.scale(z, z);
        c.save(); var f = Math.max(1, W / 1340); c.scale(f, f); art(c, 'paper/table', 0, 0); c.restore(); c.scale(k, k); c.rotate(rot); art(c, id, 0, q.y || 0, { scale: q.s || 1 }); c.save(); c.translate(0, q.y || 0); draw(c, t); c.restore(); c.restore();
        g.addColorStop(0, 'rgba(255,196,110,.16)'); g.addColorStop(0.5, 'rgba(60,20,20,.10)'); g.addColorStop(1, 'rgba(14,4,10,.72)'); c.fillStyle = g; c.fillRect(0, 0, W, 720);
      };
    }
    function letter(nice) { return onTable('paper/letter', -0.045, function (c, t) { var q = ink(), u = nice ? Math.max(0, Math.min(1, (t - 1) / 1.6)) : 0; write(c, q.dear, -286, -134, 46); write(c, q.a, -286, -66, 46); fixed(c, q.b, q.fix, -286, 44, 50); write(c, q.love, 286, 130, 42, null, 'right'); if (u > 0) { c.save(); c.beginPath(); c.rect(-300, 130, 420 * u, 110); c.clip(); write(c, q.nice, -270, 206, 58, '#c22a1e'); c.restore(); } pen(c, 372, 196, 0.35, 1); }, { s: 1.04 }); }
    var exam = onTable('paper/sheet', -0.06, function (c) { var i; c.strokeStyle = 'rgba(86,104,140,.28)'; c.lineWidth = 2; for (i = 0; i < 10; i++) { c.beginPath(); c.moveTo(-214, -200 + i * 54); c.lineTo(214, -198 + i * 54); c.stroke(); } write(c, ink().mark, 0, 26, 92, '#c22a1e', 'center', 390); c.strokeStyle = '#c22a1e'; c.lineWidth = 7; c.beginPath(); c.ellipse(0, -4, 216, 92, -0.05, -2.6, -2.6 + PI * 2.06); c.stroke(); pen(c, 330, 150, 0.3, 1); }, { y: 60 });
    var menu = onTable('paper/sheet', 0.04, function (c) { var q = ink(); write(c, q.M, 0, -250, 64, '#5a3426', 'center'); red(c, [[-120, -226], [0, -222], [120, -228]], 4); write(c, 'Cortado', -200, -140, 42); write(c, '2', 196, -140, 42, null, 'right'); fixed(c, q.menu, q.mfix, -200, 10, 54); write(c, '3', 196, 10, 42, null, 'right'); write(c, q.item, -200, 104, 42); write(c, '4', 196, 104, 42, null, 'right'); pen(c, 334, 90, 0.3, 1); }, { y: 40 });
    var card = onTable('paper/licence', -0.05, function (c) { write(c, 'Aaron', -290, -134, 46, '#fff0d8'); c.save(); c.beginPath(); c.rect(-307, -98, 173, 220); c.clip(); try { if (!photo) { photo = RB.face.make('rider'); photo.set('happy', { k: 0.5, hard: 1 }); photo.step(0.02); } photo.draw(c, -224, 14, 66, { turn: 0.35, still: true }); } catch (e) { /* the card stays without its photo */ } c.restore(); write(c, 'OK', 222, 126, 54, '#b83226', 'center'); }, { s: 1.12 });
    // pages in the wind
    function pages(n, y0, fade) { return function (c, W, t) { for (var i = 0; i < n; i++) { var h = function (k) { var v = Math.sin((i + 1) * k) * 43758.5453; return v - Math.floor(v); }, u = (h(12.98) + t * (0.1 + 0.08 * h(7.7))) % 1, x = (1.08 - u * 1.2) * W, y = y0 + h(3.3) * 400 + Math.sin(u * 9 + i) * 46, s = 0.34 + 0.5 * h(5.1); c.save(); c.translate(x, y); c.rotate(t * (0.6 + h(2.2)) + i); c.scale(s * (0.35 + 0.65 * Math.abs(Math.cos(t * 1.7 + i))), s); c.globalAlpha = fade || 0.95; art(c, 'paper/bit', 0, 0); c.restore(); } }; }
    function w(set, time, size, chars, props, q) { return put({ type: 'wide', set: set, time: time, size: size, move: 'static', chars: chars || [], props: props || [] }, q); }
    function m(set, time, who, expr, pose, look, props, q) { return put({ type: 'medium', size: 'ms', set: set, time: time, move: 'push', say: 1, who: who, expr: expr, chars: [p(who, props ? -0.16 : 0, expr, pose, look || 'right')], props: props || [] }, q); }
    function two(set, time, who, a, b, q) { return put({ type: 'two', size: 'ms', set: set, time: time, move: 'static', say: 1, who: who, expr: who === a.id ? a.expr : b.expr, chars: [a, b] }, q); }
    function f(who, expr, set, time) { return { type: 'close', size: 'cu', set: set, time: time, who: who, expr: expr, say: 1, move: 'push' }; }
    function paper(draw, set) { return { type: 'black', set: set, time: 'dusk', over: draw }; }
    function boss(id, k, x, q) { return put({ type: 'boss_' + id, m: 110 * k, x: x, foot: 3 }, q); }
    function street(q) { return put({ land: 'mdina' }, q); }
    function school(q) { return put({ land: 'birgu' }, q); }
    function noOld(id, l) { l.forEach(function (n) { var s = SC[id] && SC[id].shots[n]; if (s) s.cine = null; }); }
    if (SC.boss_aaron_intro) St.paintScene('boss_aaron_intro', {}, {
      0: w('city', 'day', 'ws', [p('nonna', -0.72, 'worried', 'idle', 'right'), p('guze', -0.52, 'worried', 'idle', 'right'), p('pescatore', -0.32, 'neutral', 'idle', 'right')], [], street({ boss: boss('aaron', 0.62, 0.36, { to: 0.3 }), move: 'push' })),
      1: w('city', 'day', 'fs', [p('nonna', -0.6, 'sad', 'idle', 'right'), p('guze', -0.22, 'sad', 'idle', 'right')], [o('🐐', 0.4, 3.2)], street({ move: 'push' })),
      2: m('city', 'day', 'aaron', 'angry', 'point', 'right'),
      3: m('city', 'day', 'aaron', 'sly', 'idle', 'right', [o('🧀', 0.4, 2.4, { y: 0.08 })]),
      4: f('aaron', 'determined', 'city', 'golden'),
      5: w('city', 'golden', 'ws', [], [], street({ boss: boss('aaron', 1.3, 0.12, { grow: 1.08 }), angle: 'low', move: 'push' })),
      6: w('city', 'golden', 'ews', [], [], street({ ride: { from: -0.5, to: -0.1 }, boss: boss('aaron', 0.42, -0.62, { to: -0.4, flip: 1 }), move: 'pan' }))
    });
    if (SC.boss_aaron_defeat) St.paintScene('boss_aaron_defeat', {}, {
      0: w('city', 'dusk', 'ws', [], [], street({ boss: boss('aaron', 0.9, 0.16, { form: 'maus', down: true, foot: 3 }), move: 'push', smoke: 1 })),
      1: w('city', 'dusk', 'fs', [p('aaron', -0.36, 'tired', 'idle', 'right')], [o('🧀', 0.36, 4.6)], street({ move: 'push' })),
      2: paper(card, 'city'),
      3: m('city', 'dusk', 'aaron', 'happy', 'heart', 'right', [o('🧀', 0.42, 2.4, { y: 0.08 })])
    });
    if (SC.aaron_cafe) {
      St.paintScene('aaron_cafe', {}, {
        1: w('cafe', 'night', 'fs', [p('guze', -0.46, 'surprised', 'point', 'right'), p('aaron', 0.4, 'deadpan', 'hips', 'left')], []),
        2: m('cafe', 'night', 'aaron', 'angry', 'idle', 'right', [o('cup', 0.36, 1.7, { y: 0.1 })]),
        3: two('cafe', 'night', 'guze', p('guze', -0.34, 'worried', 'idle', 'aaron'), p('aaron', 0.34, 'deadpan', 'crossed', 'guze')),
        4: f('aaron', 'happy', 'cafe', 'night'),
        5: { type: 'insert', size: 'cu', set: 'cafe', time: 'night', prop: '🍰', move: 'push' },
        6: two('cafe', 'night', 'nonna', p('nonna', -0.34, 'suspicious', 'hips', 'aaron'), p('aaron', 0.34, 'embarrassed', 'idle', 'away'))
      });
    }
    if (SC.boss_francesco_intro) St.paintScene('boss_francesco_intro', {}, {
      0: w('city', 'night', 'ews', [], [], school({ ride: { from: -0.6, to: -0.34 }, move: 'push', over: pages(9, 120) })),
      1: paper(letter(0), 'biblioteca'),
      2: w('city', 'night', 'ws', [], [], school({ boss: boss('francesco', 0.86, 0.1, { grow: 1.06 }), move: 'push' })),
      3: m('officina', 'night', 'guze', 'worried', 'idle', 'right', [o('radio', 0.42, 1.5, { y: 0.1 })]),
      4: w('city', 'dusk', 'ws', [], [], school({ boss: boss('francesco', 0.86, 0.14, { grow: 1.06 }), angle: 'low', move: 'push', over: pages(16, 90) })),
      5: w('city', 'dusk', 'ews', [], [], school({ ride: { from: -0.6, to: -0.3 }, boss: boss('francesco', 0.42, 0.46, { sil: 0.2 }), over: pages(10, 120) }))
    });
    if (SC.boss_francesco_defeat) St.paintScene('boss_francesco_defeat', {}, {
      0: w('city', 'dusk', 'ws', [], [], school({ boss: boss('francesco', 0.95, 0.16, { down: true }), move: 'push', over: pages(22, 80) })),
      1: w('city', 'golden', 'fs', [p('rider', -0.4, 'surprised', 'idle', 'right'), p('francesco', 0.3, 'tired', 'mug', 'left')], [], school({ over: pages(20, 60) })),
      2: paper(exam, 'biblioteca'),
      3: m('city', 'golden', 'francesco', 'sad', 'idle', 'left', null, { land: 'birgu' }),
      4: paper(letter(1), 'biblioteca')
    });
    if (SC.francesco_cafe) St.paintScene('francesco_cafe', {}, {
      0: w('cafe', 'night', 'fs', [p('cameriere', -0.36, 'happy', 'idle', 'francesco'), p('francesco', 0.34, 'neutral', 'idle', 'cameriere')], []),
      1: m('cafe', 'night', 'francesco', 'happy', 'idle', 'left'),
      2: paper(menu, 'cafe'),
      3: f('cameriere', 'deadpan', 'cafe', 'night'),
      4: f('francesco', 'happy', 'cafe', 'night'),
      5: two('cafe', 'night', 'cameriere', p('cameriere', -0.34, 'sly', 'crossed', 'francesco'), p('francesco', 0.34, 'embarrassed', 'idle', 'cameriere'))
    });
    function cup() { return { type: 'insert', size: 'cu', set: 'cafe', time: 'golden', prop: 'cup', move: 'push' }; }
    if (SC.cafe_arrive) St.paintScene('cafe_arrive', {}, { 2: cup(), 3: m('cucina', 'golden', 'nonna', 'happy', 'heart', 'right') });
    if (SC.cafe_intro) St.paintScene('cafe_intro', {}, { 3: cup() });
    // in front of the café in the evening
    if (SC.aaron_cafe && SC.cafe_intro && SC.cafe_intro.shots[0].cine) { SC.aaron_cafe.shots[0].cine = SC.cafe_intro.shots[0].cine; SC.aaron_cafe.shots[0].pic = null; }
  })();
})();
