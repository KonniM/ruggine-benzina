/* stage-props.js — RB.stageProps: the painted things of the story scenes (instead of emoji). Pictures: art-src/stage/*.js, baked by
   art-src/bake.js into img/stage. Loads without a DOM, never throws.
   resolve(id, levelId, shot)   id of the scene (emoji or short name) → painted name 'sp_…' or null (then the stage draws its own).
                                'sp_none' = another picture of the shot already holds this thing: draw() paints nothing and returns true.
   Names that end in '!' (and all things of the second table, KEEP) keep size and place exactly as the scene gives them: place() → null.
   place(name, p, shot)         p = the prop entry of the scene → { s, y, flip }. No s in p = life size next to a person. A thing that
                                stands on the ground in a wide shot is never smaller than life (far: 1 in p switches that off). flip: it looks where it goes.
   draw(ctx, name, x, y, h, t, opts)  middle of the 100 box at x/y, h = height of that box; things on the ground end at +46, the seat
                                of the bench is at −4. → true, or false while the picture is not there. opts: { open: 0…1 eye of the
                                elephant, still | calm | frozen: true = nothing moves, insert: true = close-up }
   preload(names or ids, levelId) → Promise;  has(name), names(), size(name) = life size as s. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {};
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, floor = Math.floor, max = Math.max, min = Math.min;
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function hs(n) { n = sin(n * 127.1 + 311.7) * 43758.5453; return n - floor(n); }
  function twos(t) { return floor(t * 12 + 1e-6) / 12; }               // drawn animation: 12 pictures a second
  var K = /*K*/ { airship: 2.6, anchor: 2, backpack: 2, baguette: 2, barrel: 2.6, barrel_eyes: 4, barrier: 2, basil: 4, bat_body: 1.8, bat_wing: 1.8, battery: 4, bed: 3, bench: 3.6, bench_case: 3.4, bench_plinth: 2.6, biplane: 3, bolt: 4, bone: 4, book: 4, boot: 3, bottle: 2.6, bow: 2.4, brake: 4, bread: 4, bubble: 4, burst: 2, button: 4, cables: 4, cake: 2.4, candle: 4, cap: 3, capsule: 3, car: 2.6, carpet: 1.8, chair: 2.6, chair_arca: 1.8, chair_captain: 2.6, chair_garden: 2.6, chapel: 3, cheese: 2.6, chute: 2.2, clock: 4, coin: 4, crate: 4, crystal: 2.8, cube: 4, cup: 4, cup_straw: 2, donkey: 3.6, donkey_full: 3, door: 2.6, drone: 2.2, drop: 4, drop_red: 1.4, ele_body: 3.2, ele_leg: 3.2, ele_trunk: 3.2, elephant: 3.2, elephant_eye0: 3.2, elephant_eye1: 3.2, elephant_eye2: 3.2, engine: 2.6, ferry: 2.8, fire: 2, fish: 4, flag_red: 3, flake: 4, flame: 4, flower: 2.4, glove: 3, goat: 3, goat_head: 4, gull: 3.4, gull_body: 1.8, gull_salute: 2.4, gull_wing: 1.8, gull_wing_up: 1.8, ham: 4, harpoons: 2.4, hat: 2.6, hat_top: 1.8, hatch: 1.8, helmet: 4, helmet_pot: 2.8, hook: 2.4, hourglass: 3, hut: 2.6, jeep: 2.2, kettle: 2.6, kettle_hole: 3.2, key: 4, keyhole: 4, kite: 4, lantern: 4, letter: 4, lights: 2, map: 4, medal: 4, megalith: 3, megaphone: 2.6, mic: 4, milk: 2.8, mole: 3, moon: 4, moon_full: 4, net: 1.8, palm: 2.6, paws: 2.2, pen_red: 3, phone: 4, pick: 2, pill: 2, plant: 2.4, plate_free: 4, plate_stew: 2.6, pole: 3, pot_bell: 4, pump: 2.6, ring: 4, rope: 4, salt: 4, sand: 4, scales: 2.6, screen: 4, shell: 2.6, ship: 4.4, sign: 4, sock: 2, spider: 2.4, spiral: 2.6, spoon: 4, steps: 1.6, stone: 4, stop: 2, stump: 3, suitcase: 2.8, table_stone: 2.4, tag: 2, tea_falls: 4.2, tea_pour: 2.6, tea_still: 4.2, teapot: 2.4, telephone: 4, tent: 2.4, ticket: 4, toolbox: 2.4, tower: 3, train_car: 2.6, train_front: 3, train_loco: 2.6, train_wheel: 2.6, tree: 3, tree_radio: 3, trumpet: 2, tyre_stone: 4, umbrella: 2, uniform: 4, wall_film: 2.4, watch: 4, wave: 2, window: 2 } /*k*/;                                              // picture pixels per unit of the 100 box

  // ================================================================ names: [pictures, life size as s, g = stands on the ground, faces: 1 right, -1 left, 0 both, smallest s in a wide shot]
  // s 1 = 30 cm for the whole box; small things are drawn larger than life so that a hand-held thing can be read.
  var N = {
    bench: ['bench', 3, 1], bench_case: ['bench_case', 3, 1], bench_plinth: ['bench_plinth', 3, 1], hat: ['hat', 1.2], stump: ['stump', 2.8, 1],
    teapot: ['teapot', 1], tea_pour: ['tea_pour', 1.4], tea_still: ['tea_still', 1], tea_falls: ['tea_falls', 1],
    chair: ['chair', 3.1, 1], chair_captain: ['chair_captain', 3.4, 1], chair_arca: ['chair_arca', 3.8, 1], chair_garden: ['chair_garden', 3, 1],
    plate_free: ['plate_free', 1], plate_stew: ['plate_stew', 1], pot: ['kettle', 1.5, 1], pot_hole: ['kettle_hole', 1.5, 1], pot_helmet: ['helmet_pot', 1.5], mole: ['mole', 2, 1],
    telephone: ['telephone', 1.6], brake: ['brake', 0.8], watch: ['watch', 0.6], watch_still: ['watch', 0.6], glove: ['glove', 0.9], moon: ['moon', 0.8],
    drop: ['drop', 0.3], drop_red: ['drop_red', 0.3], drop_orange: ['drop', 0.3], flake: ['flake', 0.5], bubble: ['bubble', 1], flowerpot: ['pot_bell', 1.3], steps: ['steps', 1.4], paws: ['paws', 2],
    screen: ['screen', 3.6, 1], hatch: ['hatch', 3.4, 1], carpet: ['carpet', 4, 1],
    elephant: ['elephant', 4.4, 1, -1], spider: ['spider', 3.4, 0, 0, 3], bat: ['bat_body', 2.4, 0, 0, 3], gull: ['gull', 1.7, 1, -1], gull_salute: ['gull_salute', 1.7, 1, -1], gull_fly: ['gull_body', 1.6, 0, -1, 2.2],
    goat: ['goat', 3.4, 1, -1], goat_head: ['goat_head', 1.2], donkey: ['donkey', 3, 1, -1],
    ship: ['ship', 9, 0, -1], ferry: ['ferry', 9, 0, -1, 4], button: ['button', 0.4], airship: ['airship', 12, 0, -1], biplane: ['biplane', 6, 0, 1, 2.2], capsule: ['capsule', 5.6, 1], car: ['car', 4.8, 1, -1], jeep: ['jeep', 4.8, 1, -1], drone: ['drone', 2], chute: ['chute', 3],
    tree: ['tree', 7, 1], tree_radio: ['tree_radio', 7, 1], palm: ['palm', 8, 1], plant: ['plant', 3, 1], tower: ['tower', 9, 1], chapel: ['chapel', 9, 1], megalith: ['megalith', 7, 1], door: ['door', 6.4, 1], window: ['window', 3], wall_film: ['wall_film', 6, 1],
    cube: ['cube', 2.2, 1], table_stone: ['table_stone', 3.8, 1], bed: ['bed', 3.6, 1], keyhole: ['keyhole', 0.5], crystal: ['crystal', 2.4, 1], spiral: ['spiral', 2],
    uniform: ['uniform', 1.3], cap: ['cap', 1.1], suitcase: ['suitcase', 2, 1], barrel: ['barrel', 3, 1], barrel_eyes: ['barrel_eyes', 2], sign: ['sign', 4, 1], stop: ['stop', 2.2], barrier: ['barrier', 3.4, 1], lights: ['lights', 5, 1], megaphone: ['megaphone', 1.4], scales: ['scales', 5, 1],
    cheese: ['cheese', 0.9], cake: ['cake', 0.8], umbrella: ['umbrella', 2.8], harpoons: ['harpoons', 5, 1], tyre_stone: ['tyre_stone', 1.6], net: ['net', 3.4, 1], pick: ['pick', 2.8], backpack: ['backpack', 1.8, 1], baguette: ['baguette', 1.8], mic: ['mic', 1.2], hook: ['hook', 0.8], salt: ['salt', 0.7],
    pen: ['pen_red', 0.7], sock: ['sock', 1], milk: ['milk', 0.9], boot: ['boot', 1.2, 1], pill: ['pill', 0.5], hat_top: ['hat_top', 1.3, 0, 0, 1.3], trumpet: ['trumpet', 1.8], cup_straw: ['cup_straw', 0.8], fire: ['fire', 2.4], burst: ['burst', 4], wave: ['wave', 6],
    anchor: ['anchor', 3.4], tag: ['tag', 1],
    light_red: [null, 2], light: [null, 0.5], none: [null, 1]
  };
  // things that had a flat drawing before: same box, same size, same place as there (place() → null). name: [pictures …]
  var KEEP = {
    rope: 'rope', book: 'book', letter: 'letter', cup: 'cup', crate: 'crate', candle: ['candle', 'flame'], key: 'key', bone: 'bone', ham: 'ham', bolt: 'bolt', bread: 'bread', ticket: 'ticket', flower: 'flower', map: 'map', spoon: 'spoon', coin: 'coin', helmet: 'helmet', bottle: 'bottle', lantern: 'lantern', clock: 'clock',
    hourglass: 'hourglass', battery: 'battery', phone: 'phone', medal: 'medal', ring: 'ring', kite: 'kite', cables: 'cables', engine: 'engine', toolbox: 'toolbox', shell: 'shell', basil: 'basil', sand: 'sand', stone: 'stone', fish: 'fish', hut: 'hut', tent: 'tent', pump: 'pump', bow: 'bow', moon_full: 'moon_full', donkey_full: 'donkey_full',
    flag: ['flag_red', 'pole'],
    elephant_walk: ['ele_body', 'ele_leg', 'ele_trunk'], train: ['train_car', 'train_loco', 'train_wheel', 'sets/d_puff0', 'sets/d_puff1'], train_front: 'train_front', photo: 'close/photo', wheel: 'close/wheelf', boat: 'sets/hb_boat'
  };
  Object.keys(KEEP).forEach(function (k) { N[k] = [[].concat(KEEP[k])[0], 1]; });
  var MORE = { elephant: ['elephant_eye0', 'elephant_eye1', 'elephant_eye2'], bat: ['bat_wing'], gull_fly: ['gull_wing', 'gull_wing_up'] };
  Object.keys(KEEP).forEach(function (k) { if (typeof KEEP[k] !== 'string') MORE[k] = KEEP[k].slice(1); });
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function key(n) { n = String(n || ''); return n.slice(0, 3) === 'sp_' ? n.slice(3).replace('!', '') : ''; }
  function keeps(n) { return /!$/.test(String(n || '')) || has(KEEP, key(n)); }
  function def(n) { n = key(n); return n && Object.prototype.hasOwnProperty.call(N, n) ? N[n] : null; }

  // ================================================================ which picture where: first rule that fits. l = episodes, w = words in shot.why, i = only close-ups (insert), f = test of the shot, n = name
  function holds(sh, id) { return !!(sh && (sh.props || []).some(function (p) { return p && p.id === id; })); }
  var R = {
    '🪑': [{ l: 'sliema_3000', w: /what a bench is for|whole street/, n: 'bench_plinth' }, { l: 'sliema_3000', n: 'bench_case' }, { l: 'arca_hangar', n: 'bench' }, { l: 'occhio_ciclone', n: 'chair_garden' }, { l: 'cuore_arca', n: 'chair_arca' }, { l: 'sancta_sanctorum', n: 'chair_captain' }, { n: 'chair' }],
    '👒': [{ l: 'sliema_3000', f: function (sh) { return holds(sh, '🪑'); }, n: 'none' }, { n: 'hat' }],
    '🫖': [{ l: 'occhio_ciclone', f: function (sh) { return !holds(sh, 'cup') && holds(sh, '🪑'); }, n: 'tea_pour' }, { n: 'teapot' }],
    cup: [{ l: 'occhio_ciclone', i: 1, w: /tea hangs/, n: 'tea_still' }, { l: 'occhio_ciclone', i: 1, w: /tea falls/, n: 'tea_falls' }, { n: 'cup' }],
    coin: [{ l: 'cirkewwa rifugi_birgu', w: /brass/, n: 'button' }, { n: 'coin' }], phone: [{ l: 'lascaris', n: 'telephone' }, { n: 'phone' }],
    watch: [{ l: 'occhio_ciclone', w: /one minute/, n: 'watch_still' }, { n: 'watch' }], glove: [{ l: 'cuore_arca', n: 'glove' }, { l: 'clessidra', n: 'sand' }, { n: 'glove!' }], bike: [{ i: 1, w: /right brake/, n: 'brake' }],
    bench: [{ l: 'sliema_3000', n: 'bench_case' }, { n: 'bench' }], door: [{ n: 'door' }],
    crate: [{ l: 'ta_qali', i: 1, w: /scrap/, n: 'cube' }, { n: 'crate' }], tyre: [{ l: 'ggantija', i: 1, n: 'tyre_stone' }],
    pot: [{ l: 'buskett', w: /hole/, n: 'pot_hole' }, { l: 'rifugi_mosta', f: function (sh) { return (sh.props || []).some(function (p) { return p.id === 'pot' && p.front && (num(p.y, 0) > 0.2 || (p.go && p.go.y > 0.1)); }); }, n: 'pot_helmet' }, { n: 'pot' }],
    '🌳': [{ l: 'buskett', n: 'tree' }, { l: 'bastioni_volanti hal_far_cielo arca_torrette', n: 'tree_radio' }, { n: 'tree' }],
    '🐦': [{ l: 'mdina_sospesa', w: /salut/, n: 'gull_salute' }, { l: 'mdina_sospesa', n: 'gull' }, { n: 'gull_fly' }], '🕊️': [{ i: 1, n: 'gull' }, { n: 'gull_fly' }],
    '⛴️': [{ l: 'st_julians buskett', n: 'none' }, { l: 'cirkewwa', n: 'ferry' }, { n: 'ship' }], '🟡': [{ l: 'st_julians', n: 'button' }, { l: 'buskett', n: 'none' }, { n: 'light' }],
    '🔴': [{ l: 'ipogeo_superiore', n: 'drop_red' }, { n: 'light_red' }], '🟠': [{ n: 'drop_orange' }], '🪨': [{ l: 'hagar_qim', n: 'megalith' }, { n: 'table_stone' }], '🗿': [{ n: 'megalith' }],
    '🐐': [{ i: 1, n: 'goat_head' }, { n: 'goat' }], '🛢️': [{ i: 1, n: 'barrel_eyes' }, { n: 'barrel' }]
  };
  // short names of the films (side_… and st_… things are drawn by story-side.js and story.js)
  var W = { rope: 'rope', book: 'book', letter: 'letter', candle: 'candle', key: 'key', bone: 'bone', bolt: 'bolt', bread: 'bread', ticket: 'ticket', flower: 'flower', map: 'map', spoon: 'spoon', helmet: 'helmet', bottle: 'bottle', lantern: 'lantern', clock: 'clock', hourglass: 'hourglass', battery: 'battery', medal: 'medal', cables: 'cables', engine: 'engine', toolbox: 'toolbox', shell: 'shell', flowerpot: 'basil', stone: 'stone', fish: 'fish', hut: 'hut', moon: 'moon_full', donkey: 'donkey_full', flag: 'flag', photo: 'photo', wheel: 'wheel', boat: 'boat', elephant: 'elephant_walk',
    '⛺': 'tent', '⛽': 'pump', '🏹': 'bow', '💍': 'ring', '🍖': 'ham', '🪁': 'kite', rust: 'flake!', tree: 'tree!', fire: 'fire!', barrier: 'barrier!', plate: 'plate_free!', hat: 'hat!', suitcase: 'suitcase!', pawprints: 'paws!', teapot: 'teapot!', ship: 'ship!', ferry: 'ferry!', airship: 'airship!', sign: 'sign!', anchor: 'anchor!', net: 'net!', barrel: 'barrel!', plane: 'biplane!', salt: 'salt!', drop: 'drop!', chair: 'chair!', gull: 'gull_fly',
    train_people: 'train', train_front: 'train_front' };
  Object.keys(W).forEach(function (k) { if (!R[k]) R[k] = [{ n: W[k] }]; });
  var S = { '🪵': 'stump', '🐘': 'elephant', '🕷️': 'spider', '🎩': 'hat_top', '🦇': 'bat', '🐾': 'paws', '💎': 'crystal', '🟤': 'flake', '💧': 'drop', '🌀': 'spiral', '🌙': 'moon', '🫧': 'bubble', '🧢': 'cap', '🛩️': 'biplane', '🛸': 'capsule', '🎈': 'airship', '🪂': 'chute',
    '🟥': 'carpet', '🕳️': 'hatch', '🧦': 'sock', '🧳': 'suitcase', '🧥': 'uniform', '🖍️': 'pen', '🪧': 'sign', '🔱': 'harpoons', '☂️': 'umbrella', '🐴': 'donkey', '🧀': 'cheese', '🍰': 'cake', '🎙️': 'mic', '🪝': 'hook', '🧂': 'salt', '🚙': 'jeep', '🚗': 'car', '🚦': 'lights', '🚧': 'barrier', '🛑': 'stop',
    '🌊': 'wave', '🎆': 'burst', '💥': 'burst', '🔥': 'fire', '🚪': 'door', '🌿': 'plant', '🌴': 'palm', '🍲': 'plate_stew', '🍽️': 'plate_free', '🥖': 'baguette', '🪟': 'window', '🥅': 'net', '⛏️': 'pick', '🎒': 'backpack', '🏚️': 'wall_film', '📦': 'wall_film', '📣': 'megaphone', '⚖️': 'scales', '🏰': 'tower', '⛪': 'chapel', '🎺': 'trumpet', '🥤': 'cup_straw',
    '👣': 'steps', '🚀': 'drone', '🖥️': 'screen', '🪴': 'flowerpot', '💊': 'pill', '🥛': 'milk', '🥾': 'boot', '⚓': 'anchor', '🏷️': 'tag' };
  function strip(s) { return String(s).replace(/\uFE0F/g, ''); }
  (function () { Object.keys(S).forEach(function (k) { if (!R[k]) R[k] = [{ n: S[k] }]; }); Object.keys(R).forEach(function (k) { var b = strip(k); if (!R[b]) R[b] = R[k]; }); })();
  var hour = null;                                                      // the hour that the shot wants to see on a clock (shot.hour), read when the name is resolved
  function rules(id) { id = String(id || ''); return Object.prototype.hasOwnProperty.call(R, id) ? R[id] : (Object.prototype.hasOwnProperty.call(R, strip(id)) ? R[strip(id)] : null); }
  function atLevel(r, l) { return !r.l || (' ' + r.l + ' ').indexOf(' ' + l + ' ') >= 0; }
  function resolve(id, level, shot) {
    try {
      if (def(id)) return String(id); var L = rules(id), i, r; if (!L) return null; shot = shot || {};
      for (i = 0; i < L.length; i++) { r = L[i]; if (!atLevel(r, level)) continue; if (r.i && shot.type !== 'insert') continue; if (r.w && !r.w.test(String(shot.why || ''))) continue; if (r.f && !r.f(shot)) continue; hour = typeof shot.hour === 'number' ? shot.hour : null; return 'sp_' + r.n; }
    } catch (e) { /* the stage has its own drawing */ }
    return null;
  }
  function place(name, p, shot) {
    var d = def(name), wide = !!shot && (shot.type === 'wide' || shot.size === 'fs'), g, y, s, mv, f; p = p || {}; g = p.go || {};
    if (!d) return { s: num(p.s, 1), y: p.y, flip: !!p.flip }; if (keeps(name)) return null;
    s = num(p.s, d[1]); y = p.y; if (d[2] && wide) { if (typeof y !== 'number') y = 0; if (y < 0.25 && !p.far) s = max(s, d[1]); } else if (wide && d[4] && !p.far) s = max(s, d[4]);
    mv = typeof g.x === 'number' ? g.x - num(p.x, 0) : 0; f = num(d[3], 0); return { s: s, y: y, flip: f && Math.abs(mv) > 0.04 ? (mv > 0) !== (f > 0) : !!p.flip };
  }

  // ================================================================ drawing (in the units of the 100 box)
  function full(i) { return i.indexOf('/') < 0 ? 'stage/' + i : i; }
  function art(c, id, x, y, o) { var P = RB.paint, f = full(id); if (!P || !P.drawArt || (f !== id && !K[id])) return false; o = o || {}; o.scale = num(o.scale, 1) / (f === id ? 1 : K[id]); return P.drawArt(c, f, x, y, o) === true; }
  function there(ids) { var A = RB.artIndex || {}; return ids.every(function (i) { return !!A[full(i)]; }); }
  function flat(c, p, col) { c.fillStyle = col; c.beginPath(); p.forEach(function (e, i) { if (i) c.lineTo(e[0], e[1]); else c.moveTo(e[0], e[1]); }); c.closePath(); c.fill(); }
  function hand(c, a, l, w, col) { c.save(); c.translate(0, 8); c.rotate(a); flat(c, [[-w, 5], [-w * 0.9, -l * 0.55], [-w * 1.7, -l * 0.68], [0, -l], [w * 1.7, -l * 0.68], [w * 0.9, -l * 0.55], [w, 5]], col); c.restore(); }
  function glow(c, r, col, a) { var g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,190,90,0)'); c.save(); c.globalAlpha *= a; c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.restore(); }
  function steam(c, x, y, t, n) { for (var i = 0; i < n; i++) { var u = (t * 0.32 + i / n) % 1, a = sin(u * PI) * 0.34, q = x + (i - (n - 1) / 2) * 15 + sin(twos(t) * 1.6 + i * 2 + u * 3) * 4, w = 3 + u * 6, h = 11 + u * 9, Y = y - u * 34; c.save(); c.globalAlpha *= a; flat(c, [[q - w * 0.4, Y + h], [q - w, Y + h * 0.2], [q - w * 0.3, Y - h * 0.6], [q + w * 0.5, Y - h], [q + w * 0.3, Y - h * 0.2], [q + w, Y + h * 0.4]], '#fff3dc'); c.restore(); } }
  var LIVE = {
    none: function () { return true; },
    watch: function (c, t) { if (!art(c, 'watch', 0, 0)) return false; var s = floor(t), e = min(1, (t - s) * 7), k = s + e + (e < 1 ? sin(e * PI) * 0.35 : 0); hands(c, -k); return true; },
    watch_still: function (c) { if (!art(c, 'watch', 0, 0)) return false; hands(c, 0); return true; },
    elephant: function (c, t, o) {                                     // it breathes; the eye: 0 shut, 1 half, 2 open
      var b = 1 + sin(t * 0.9) * 0.008, u = num(o.open, o.open ? 1 : 0); c.save(); c.translate(0, 46); c.scale(1, b); c.translate(0, -46); var ok = art(c, 'elephant', 0, 0); if (ok) art(c, 'elephant_eye' + (u > 0.66 ? 2 : (u > 0.2 ? 1 : 0)), 0, 0); c.restore(); return ok;
    },
    spider: function (c, t) { c.save(); c.translate(0, -50); c.rotate(sin(t * 1.1) * 0.06); c.translate(0, 50 + sin(twos(t) * 2.2) * 1.2); var ok = art(c, 'spider', 0, 0); c.restore(); return ok; },
    bat: function (c, t, o) { var u = twos(t) * 11 + num(o.seed, 0), a = sin(u) * 0.62, Y = -cos(u) * 4; if (!there(['bat_body', 'bat_wing'])) return false; [-1, 1].forEach(function (d) { c.save(); c.translate(d * 5, Y); c.scale(-d, 1); c.rotate(a); art(c, 'bat_wing', 0, 0); c.restore(); }); return art(c, 'bat_body', 0, Y); },
    gull_fly: function (c, t) {                                        // three slow beats, then it sails
      var q = (t * 0.75) % 4, f = q < 2.4 ? sin(q * PI * 2 / 0.8 + 1.2) : 0.35, up = f > 0.1, ok, a = up ? (f - 0.5) * 0.5 : f * 0.5; c.save(); c.translate(0, -f * 3);
      function wing(x, d, al) { c.save(); c.translate(x, -4); c.scale(d, 1); c.rotate(a); c.globalAlpha *= al; art(c, up ? 'gull_wing_up' : 'gull_wing', 0, 0); c.restore(); }      // far wing behind the head, near wing over the back
      wing(-6, 0.86, 0.94); ok = art(c, 'gull_body', 0, 0); wing(-1, -1, 1); c.restore(); return ok;
    },
    goat_head: function (c, t) { var u = twos(t), chew = u % 5 < 3.4 ? sin(u * 8) : 0; c.save(); c.rotate(chew * 0.012); c.scale(1 - chew * 0.008, 1 + chew * 0.012); var ok = art(c, 'goat_head', 0, 0); c.restore(); return ok; },
    bubble: function (c, t) { var a = sin(t * 2.3) * 0.025; c.save(); c.rotate(sin(t * 0.7) * 0.12); c.scale(1 + a, 1 - a); var ok = art(c, 'bubble', 0, 0); c.restore(); return ok; },
    pot: function (c, t, o) { var ok = art(c, 'kettle', 0, 0); if (ok && !o.stop) steam(c, 0, -30, t, 3); return ok; },
    plate_stew: function (c, t, o) { var ok = art(c, 'plate_stew', 0, 0); if (ok && !o.stop) steam(c, 0, -16, t, 2); return ok; },
    teapot: function (c, t, o) { var ok = art(c, 'teapot', 0, 0); if (ok && !o.stop) steam(c, -40, -26, t, 1); return ok; },
    fire: function (c, t) { var u = floor(t * 12), a = (hs(u) - 0.5) * 0.16; if (!art(c, 'fire', 0, 0, { alpha: 0 })) return false; glow(c, 70, 'rgba(255,150,60,.8)', 0.4 + hs(u + 3) * 0.12); c.save(); c.translate(0, 46); c.scale((u >> 1) % 2 ? -1 : 1, 1 + a); c.transform(1, 0, a * 0.8, 1, 0, 0); var ok = art(c, 'fire', 0, -46); c.restore(); return ok; },
    drop_orange: function (c) { return art(c, 'drop', 0, 0, { tint: '#ee8c38', tintA: 0.8 }); },
    screen: function (c, t) { var ok = art(c, 'screen', 0, 0); if (ok && floor(t * 1.6) % 2) { c.fillStyle = 'rgba(255,212,90,.85)'; c.fillRect(-57, -5, 6, 6); } return ok; },
    capsule: function (c, t) { var ok = art(c, 'capsule', 0, 0); if (ok && floor(t * 2) % 2) { c.save(); c.translate(5, -53); glow(c, 9, '#ff9a70', 0.9); c.restore(); } return ok; },
    // ---- the second table: small movements only, the picture does the rest
    cup: function (c, t, o) { var ok = art(c, 'cup', 0, 0); if (ok && !o.stop) steam(c, 0, -34, t, 2); return ok; },
    candle: function (c, t) { if (!art(c, 'candle', 0, 0)) return false; flame(c, 0, -26, 0.86, t, 100, 0.55); return true; },
    lantern: function (c, t) { var f = 0.86 + sin(t * 13) * 0.07 + sin(t * 7.7) * 0.06; c.save(); c.translate(0, 4); glow(c, 118, 'rgba(255,184,74,.95)', 0.6 * f); c.restore(); if (!art(c, 'lantern', 0, 0)) return false; c.save(); c.translate(0, 6); c.globalCompositeOperation = 'lighter'; glow(c, 30, '#ffb84a', 0.34 * f); c.restore(); return true; },
    flower: function (c, t) { c.save(); c.translate(0, 50); c.rotate(sin(t * 1.3) * 0.035); var ok = art(c, 'flower', 0, -50); c.restore(); return ok; },
    fish: function (c, t) { c.save(); c.rotate(sin(twos(t) * 6) * 0.06 - 0.08); c.transform(1, sin(twos(t) * 6 + 0.8) * 0.05, 0, 1, 0, 0); var ok = art(c, 'fish', 0, 0); c.restore(); return ok; },
    coin: function (c, t) { var k = cos(t * 2.2), w = max(0.08, Math.abs(k)); c.save(); c.scale(w, 1); if (w < 0.97) art(c, 'coin', 5 * (1 - w) / w, 0, { tint: '#6b3a22', tintA: 0.75 }); var ok = art(c, 'coin', 0, 0); c.restore(); return ok; },
    engine: function (c, t, o) { var j = o.stop ? 0 : sin(floor(t * 24) * 2.4) * 0.5; return art(c, 'engine', 0, j); },
    clock: function (c, t) { if (!art(c, 'clock', 0, 0)) return false; var h = hour === null ? t * 0.143 + 7.6 : hour + (hour % 1 ? 0 : sin(t * 7) * 0.002), m = hour === null ? t * 0.9 : (hour % 1) * TAU + sin(t * 7) * 0.012; c.save(); c.translate(0, -8); face(c, h * PI / 6, m, 23, 34); c.restore(); return true; },
    hourglass: function (c, t, o) { var ok = art(c, 'hourglass', 0, 0), i, u; if (ok && !o.stop) for (i = 0; i < 7; i++) { u = (t * 1.6 + i / 7) % 1; c.fillStyle = i % 2 ? '#fff3b8' : '#d99a26'; c.fillRect(-0.8 + (hs(i) - 0.5) * (1 + u * 5), 1 + u * 25, 1.5, 2.6); } return ok; },
    sand: function (c, t) { c.save(); glow(c, 78, '#ffd36a', 0.5 + sin(t * 2.1) * 0.08); c.restore(); return art(c, 'sand', 0, 0); },
    flag: function (c, t) { return waving(c, 'flag_red', t, -36, -56, 112, 1.52); },
    elephant_walk: function (c, t) { return walker(c, t); },
    train: function (c, t, o) {
      var i, j, u, x, X, w, a = o.stop ? 0 : t; if (!there(['train_car', 'train_loco', 'train_wheel'])) return false;
      for (i = 0; i < 9; i++) { u = (a * 0.35 + i / 9) % 1; art(c, 'sets/d_puff' + (i % 2), 271 - u * 190, -78 - u * 46 - 8 * hs(i), { scale: 0.05 + u * 0.13, alpha: 0.75 * (1 - u), tint: '#f6e6c4', tintA: 0.5 }); }
      for (i = 0; i < 3; i++) { X = -326 + i * 178; if (!art(c, 'train_car', X, sin(a * 9 + i * 2) * 0.5)) return false; for (j = 0; j < 4; j += 2) { x = X - 74 + j * 39 + 13 + j + 8; w = sin(a * 7 + i * 2 + j) * 0.5; c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#43222a'; c.lineWidth = 4.6; c.beginPath(); c.moveTo(x, -2); c.lineTo(x + 7, -12); c.lineTo(x + 7 + sin(w) * 13, -12 - cos(w) * 14); c.stroke(); c.fillStyle = '#6d3a30'; c.beginPath(); c.arc(x + 7 + sin(w) * 15, -13 - cos(w) * 16, 3.6, 0, TAU); c.fill(); c.restore(); } }
      if (!art(c, 'train_loco', 226, sin(a * 9) * 0.6)) return false; [-380, -272, -202, -94, -24, 84, 146, 204, 248, 288].forEach(function (q, k) { var big = k > 5 ? 1.02 : 0.84; art(c, 'train_wheel', q, 46 - 16 * big, { scale: big, rot: a * 5 + k }); }); return true;
    },
    train_front: function (c, t) { var u = min(1, t / 3), k = 0.72 + 0.28 * u, f = 0.92 + 0.08 * sin(t * 17); c.translate(0, 46); c.scale(k, k); c.translate(0, -46); if (!art(c, 'train_front', 0, 0)) return false; c.translate(0, -12); glow(c, 95 * (0.6 + 0.4 * u), 'rgba(255,214,130,.95)', 0.75 * f); glow(c, 15, '#fffdf2', 1); return true; },
    photo: function (c) { return art(c, 'close/photo', 0, 0, { scale: 0.22 }); },
    wheel: function (c, t) { return art(c, 'close/wheelf', 0, 0, { scale: 0.115, rot: t * 0.4 }); },
    boat: function (c, t) { c.rotate(sin(t * 1.6) * 0.04); return art(c, 'sets/hb_boat', 0, 28, { scale: 0.4 }); },
    light: function (c, t) { glow(c, 50, '#ffd68a', 0.75 + sin(twos(t) * 3) * 0.06); glow(c, 17, '#fff8dc', 1); return true; },
    light_red: function (c) { glow(c, 50, '#ff5a3c', 0.7); glow(c, 15, '#ffe2d0', 1); var g = c.createLinearGradient(0, 0, 300, -15); g.addColorStop(0, 'rgba(255,106,72,.34)'); g.addColorStop(1, 'rgba(255,106,72,0)'); flat(c, [[0, -4], [300, -34], [300, 4], [0, 4]], g); return true; }
  };
  function flame(c, x, y, k, t, r, a) { var u = twos(t); c.save(); c.translate(x, y); if (r) { c.save(); c.translate(0, -8); glow(c, r, '#ffc24a', a); c.restore(); } c.scale(k, k * (1 + sin(u * 11) * 0.06)); c.transform(1, 0, sin(u * 7) * 0.09, 1, 0, 0); art(c, 'flame', 0, -4); c.restore(); }
  function face(c, h, m, l1, l2) { [[h, l1, 2.3], [m, l2, 1.5]].forEach(function (z) { c.save(); c.translate(1.2, 1.6); c.globalAlpha *= 0.3; hand(c, z[0], z[1], z[2], '#1a0f18'); c.restore(); hand(c, z[0], z[1], z[2], '#2b1a26'); }); c.fillStyle = '#7d4a26'; c.beginPath(); c.arc(0, 8, 3.4, 0, TAU); c.fill(); c.fillStyle = '#ffdd92'; c.beginPath(); c.arc(-0.6, 7.4, 1.8, 0, TAU); c.fill(); }
  function waving(c, id, t, x, y, h, k) {                                // the painted cloth in strips, each one a little later than the one before
    if (!there([id, 'pole'])) return false; var i, n = 9, w = 60 / n, T = twos(t), ok = true; art(c, 'pole', x, y, { scale: h / 124 });
    for (i = 0; i < n; i++) { var u = i / n, d = sin(T * 5 - u * 4.2) * 5 * u, e = sin(T * 5 - (u + 1 / n) * 4.2) * 5 * (u + 1 / n); c.save(); c.translate(x + 1, y + 3); c.scale(k, k); c.transform(1, (e - d) / w, 0, 1, 0, d - (e - d) / w * i * w); c.beginPath(); c.rect(i * w - (i ? 0 : 4), -12, w + (i ? 0.5 : 4.5), 64); c.clip(); ok = art(c, id, 0, 0) && ok; c.restore(); } return ok;
  }
  function walker(c, t) {                                              // an elephant takes a slow step: far legs, trunk, body, near legs
    if (!there(['ele_body', 'ele_leg', 'ele_trunk'])) return false; var u = twos(t) * 1.1; function leg(x, p, far) { c.save(); c.translate(x, 2 + max(0, cos(u * 2 + p)) * -1.2); c.rotate(sin(u * 2 + p) * 0.09); art(c, 'ele_leg', 0, 0, far ? { tint: '#33243a', tintA: 0.55 } : {}); c.restore(); }
    leg(-7, 0.4, 1); leg(39, 2.9, 1); c.save(); c.translate(-56, -8); c.rotate(sin(u) * 0.07); art(c, 'ele_trunk', 56, 8); c.restore(); leg(-23, 3.5); leg(26, 0); return art(c, 'ele_body', 0, sin(u * 2) * 0.5);
  }
  function hands(c, k) { hand(c, -0.42 + k / 720 * TAU / 12, 15, 1.5, '#2b1a26'); hand(c, -0.1 + k / 60 * TAU / 6, 22, 1, '#2b1a26'); hand(c, k / 60 * TAU, 25, 0.45, '#a8322a'); c.fillStyle = '#7d4a26'; c.beginPath(); c.arc(0, 8, 2.5, 0, TAU); c.fill(); c.fillStyle = '#ffdd92'; c.beginPath(); c.arc(-0.5, 7.5, 1.3, 0, TAU); c.fill(); }
  function draw(c, name, x, y, h, t, o) {
    var n = key(name), d = def(name), ok = false, z; if (!c || !d) return false; o = o || {}; z = !!(o.still || o.calm || o.frozen); c.save();
    try { x = num(x, 0); y = num(y, 0); h = num(h, 100) / 100; c.translate(x, y); if (h !== 1) c.scale(h, h); if (o.flip) c.scale(-1, 1); ok = LIVE[n] ? LIVE[n](c, z ? 0.3 : max(0, num(t, 0)), { open: o.open, seed: o.seed, stop: !!o.frozen }) : art(c, d[0], 0, 0); } catch (e) { ok = false; }
    c.restore(); return ok === true;
  }

  function files(name) { var n = key(name), d = def(name); return d && d[0] ? [d[0]].concat(MORE[n] || []).map(full) : []; }
  function preload(list, level) {
    var out = [], seen = {}; function add(n) { files(n).forEach(function (f) { if (!seen[f]) { seen[f] = 1; out.push(f); } }); }
    try {
      (Array.isArray(list) ? list : [list]).forEach(function (id) { if (def(id)) { add(id); return; } var L = rules(id), i, r; if (!L) return; for (i = 0; i < L.length; i++) { r = L[i]; if (!atLevel(r, level)) continue; add('sp_' + r.n); if (!r.i && !r.w && !r.f) break; } });
      if (out.length && RB.paint && RB.paint.preload) { var p = RB.paint.preload(out); if (p && p.then) return p; }
    } catch (e) { /* they come when they are drawn */ }
    return typeof Promise !== 'undefined' ? Promise.resolve({ ready: 0 }) : null;
  }
  RB.stageProps = { has: function (n) { return !!def(n); }, names: function () { return Object.keys(N).map(function (n) { return 'sp_' + n; }); }, size: function (n) { var d = def(n); return d ? d[1] : 1; }, files: files, resolve: resolve, place: place, draw: draw, preload: preload, table: function () { return R; } };
})();
