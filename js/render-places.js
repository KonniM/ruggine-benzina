/* render-places.js: RB.renderPlaces, a painted place of its own behind the road for the levels of worlds 1 to 3. Pictures: art-src/sets/ride_*.js and the
   pictures of the story sets, baked by art-src/bake.js. js/render.js asks once, when it builds the background of a level (buildScene): the three strips are
   painted then and only moved afterwards, so a frame costs the same as before. Without this file, or while a picture is missing, render.js paints its old strips.
   pictures(def) → ids for the preload     ready(def) → every picture is there     build(def, V) → null | { layers, ceil, ease, … }     has(id)
   Units: 720 = height of the screen; strips are 2040 wide and have no seam; y 540 of a wall strip is its floor line. Loads without a DOM, keeps no picture. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {}, max = Math.max, min = Math.min, round = Math.round, WD = 2040, PL = {};
  function art(id) { var P = RB.paint, A = RB.artIndex, e; if (!P || !P.art || !A || !A[id]) return null; try { e = P.art(id); } catch (x) { return null; } return e && e.ready && e.img ? e : null; }
  function full(id) { return id.indexOf('/') < 0 ? 'sets/' + id : id; }

  // a place: { ids: all pictures, tone: colour of the light, foot: how dark the floor gets, far / mid / near: function (k), ceil: 'id' | null, ease: 0..1 less darkness above the horizon, fires: [[x, y, size], …] in the far strip }
  function wall(id, o) { o = o || {}; o.ids = [id].concat(o.more || []); o.far = o.far || function (k) { k.strip(id); }; return o; }
  // world 1, open land: much sky, a far horizon (strip y 479), one huge shape, sand over everything. ids: pictures; far / mid as above; lit: painted after the night
  function open(ids, o) { o.ids = ids; o.open = true; return o; }
  function sea(k, y) { k.loop('ou_sea', y || 479); }
  function dunes(k, y, al) { k.strip('w_dunes', (y || 470) + 222, al == null ? null : { al: al }); }                     // y = line of the far crests
  function sand(k) { k.strip('w_sand', 512); }                                                                          // waves of sand in front, crests near y 500
  function shore(k) { k.loop('ou_shore', 512); }
  function cape(k, x, y, s) { k.put('cl_far', x - 760 * s, y, s); k.put('cl_far', x + 758 * s * 1.3, y, s, { flip: 1, sx: 1.3 }); }     // a whole headland out of two halves
  function mount(k, x, y, s) { k.put('cl_near', x, y, s); k.put('cl_near', x + 1, y, s, { flip: 1, sx: 1.34 }); }
  PL.sliema = open(['ou_sea', 'w_dome', 'w_sand', 'cl_far'], { far: function (k) { cape(k, 260, 484, 0.3); sea(k); k.put('w_dome', 1230, 522, 1); }, mid: sand });
  function end(k, x, y, s, side) { k.put('deco/fort_end', x + side * 597 * s, y, s, { flip: side < 0 }); }      // sloping corner tower where the wall of w_fort (at x, y, s) stops: side 1 right, -1 left
  function fire(k, x, y, s) { k.put('deco/fire_pan', x, y, s); }                                               // iron basket on a wall, under a fire of the list `fires`
  PL.valletta = open(['w_dunes', 'w_fort', 'w_dome', 'deco/fort_end', 'w_sand'], { far: function (k) { k.put('w_dome', 1120, 330, 0.72); k.put('w_fort', 520, 500, 0.8, { flip: 1 }); end(k, 520, 500, 0.8, -1); k.put('w_fort', 1200, 516, 1.06); end(k, 1200, 516, 1.06, 1); dunes(k, 494); }, mid: sand });
  PL.st_julians = open(['ou_sea', 'w_towers', 'w_towers_lit', 'w_sand'], { far: function (k) { k.put('w_towers', 280, 490, 0.5, { flip: 1 }); sea(k); k.put('w_towers', 1200, 520, 1); }, lit: function (k) { k.put('w_towers_lit', 280, 490, 0.5, { flip: 1 }); k.put('w_towers_lit', 1200, 520, 1); }, mid: sand });
  PL.mdina = open(['w_dunes', 'w_hilltown', 'w_sand'], { far: function (k) { dunes(k, 440, 0.6); k.put('w_hilltown', 1150, 506, 0.94); dunes(k, 496); }, mid: sand });
  PL.st_pauls_bay = open(['ou_sea', 'cl_far', 'cl_stack', 'hb_boat', 'ou_shore'], { far: function (k) { cape(k, 700, 484, 0.42); sea(k); k.put('cl_stack', 1500, 498, 0.62, { sy: 0.44 }); k.put('cl_stack', 1640, 500, 0.8, { flip: 1, sy: 0.6 }); }, mid: function (k) { shore(k); k.put('hb_boat', 1240, 536, 0.72, { flip: 1 }); k.put('hb_boat', 330, 530, 0.5); } });
  PL.mosta = open(['w_dunes', 'w_rotunda', 'w_sand'], { far: function (k) { dunes(k, 440, 0.7); k.put('w_rotunda', 1180, 520, 0.74); dunes(k, 500); }, mid: sand, fires: [[1172, 470, 2.4]] });
  PL.golden_bay = open(['ou_sea', 'cl_near', 'cl_far', 'ou_shore'], { far: function (k) { cape(k, 760, 486, 0.36); sea(k); mount(k, 1640, 506, 0.62); }, mid: shore });
  PL.mellieha = open(['ou_sea', 'cl_far', 'w_watch', 'w_sand'], { far: function (k) { sea(k); k.put('w_watch', 1230, 262, 0.42); cape(k, 1260, 508, 0.86); }, mid: sand });
  PL.anchor_bay = open(['ou_sea', 'w_huts', 'cl_near', 'ou_shore'], { far: function (k) { sea(k); mount(k, 330, 504, 0.7); k.put('w_huts', 1290, 514, 0.92); }, mid: shore });
  PL.ta_qali = open(['w_dunes', 'w_hangars', 'w_mast', 'w_sand'], { far: function (k) { dunes(k, 440, 0.7); k.put('w_mast', 560, 500, 0.66); k.put('w_hangars', 1250, 520, 1.1); dunes(k, 508); }, mid: sand });
  PL.rabat = open(['w_dunes', 'w_aqua', 'w_sand'], { far: function (k) { dunes(k, 440, 0.7); k.put('w_aqua', 1080, 520, 1.06); dunes(k, 506); }, mid: sand });
  PL.buskett = open(['w_dunes', 'w_wood', 'ou_garrigue'], { far: function (k) { dunes(k, 380, 0.8); k.strip('w_wood', 566); }, mid: function (k) { k.loop('ou_garrigue', 520); }, haze: [0.3, 0.1] });
  PL.dingli = open(['ou_sea', 'w_edge', 'ou_garrigue'], { far: function (k) { sea(k); k.strip('w_edge', 612); }, mid: function (k) { k.loop('ou_garrigue', 526); }, haze: [0.52, 0.1], calm: 0.95 });
  PL.hagar_qim = open(['w_dunes', 'w_temple', 'w_sand'], { far: function (k) { dunes(k, 440, 0.7); k.put('w_temple', 1230, 522, 0.94); dunes(k, 510); }, mid: sand });
  PL.birgu = open(['ou_sea', 'w_fort', 'deco/fort_end', 'hb_boat', 'w_sand'], { far: function (k) { sea(k); k.put('w_fort', 1240, 510, 1.02, { flip: 1 }); end(k, 1240, 510, 1.02, 1); end(k, 1240, 510, 1.02, -1); k.put('hb_boat', 380, 516, 0.5); }, mid: sand });
  PL.marsa = open(['w_dunes', 'w_ship', 'hb_crane', 'w_sand'], { far: function (k) { dunes(k, 440, 0.7); k.put('hb_crane', 260, 500, 0.7); k.put('hb_crane', 1900, 500, 0.6, { flip: 1 }); k.put('w_ship', 1130, 526, 0.98); dunes(k, 512); }, mid: sand });
  PL.blue_grotto = open(['ou_sea', 'w_arch', 'cl_stack', 'w_sand'], { far: function (k) { k.put('cl_stack', 160, 486, 0.5); sea(k); k.put('cl_stack', 470, 500, 0.84); k.put('w_arch', 1240, 510, 1.02); }, mid: sand, haze: [0.5, 0.12], calm: 0.86 });
  PL.marsaxlokk = open(['ou_sea', 'w_watch', 'hb_boat', 'ou_shore'], { far: function (k) { sea(k); k.put('w_watch', 1500, 500, 0.6, { flip: 1 }); }, mid: function (k) { shore(k); k.put('hb_boat', 480, 532, 0.62, { flip: 1 }); k.put('hb_boat', 1080, 548, 0.98); k.put('hb_boat', 1640, 534, 0.7, { flip: 1 }); } });
  PL.delimara = open(['ou_sea', 'w_plant', 'cl_far', 'w_sand'], { far: function (k) { cape(k, 420, 486, 0.34); sea(k); k.put('w_plant', 1270, 508, 0.88); }, mid: sand, calm: 0.9 });
  PL.hal_far = open(['w_dunes', 'w_wreck', 'w_mast', 'w_sand'], { far: function (k) { dunes(k, 440, 0.7); k.put('w_mast', 420, 500, 0.5); k.put('w_wreck', 1250, 526, 1.12); dunes(k, 512); }, mid: sand });
  PL.cirkewwa = open(['ou_sea', 'w_ship', 'cl_far', 'ou_shore'], { far: function (k) { cape(k, 1640, 486, 0.34); sea(k); k.put('w_ship', 980, 500, 0.5, { flip: 1 }); }, mid: shore });
  PL.comino = open(['ou_sea', 'w_watch', 'cl_stack', 'ou_shore'], { far: function (k) { sea(k); k.put('cl_stack', 760, 494, 0.5, { flip: 1, sy: 0.4 }); k.put('w_watch', 1290, 506, 0.94); }, mid: shore });
  PL.chambray = open(['ou_sea', 'cl_near', 'w_fort', 'w_sand'], { far: function (k) { sea(k); k.put('w_fort', 1250, 262, 0.5); mount(k, 1250, 508, 0.62); }, mid: sand });
  PL.ramla = open(['ou_sea', 'w_dunes', 'cl_near', 'w_sand'], { far: function (k) { sea(k); mount(k, 1700, 500, 0.4); k.strip('w_dunes', 560); }, mid: sand, tones: ['#ffb890', '#ff9e74'] });
  PL.ggantija = open(['w_dunes', 'w_temple', 'w_sand'], { far: function (k) { k.strip('w_dunes', 590); k.put('w_temple', 760, 420, 0.62, { flip: 1 }); dunes(k, 420); }, mid: sand });
  PL.marsalforn = open(['ou_sea', 'cl_far', 'w_pans'], { far: function (k) { cape(k, 1200, 488, 0.5); sea(k); }, mid: function (k) { k.strip('w_pans', 494); } });
  PL.victoria = open(['w_dunes', 'w_citadel', 'w_sand'], { far: function (k) { dunes(k, 440, 0.7); k.put('w_citadel', 1220, 516, 1); dunes(k, 502); }, mid: sand });
  PL.xlendi = open(['ou_sea', 'cl_near', 'w_watch', 'ou_shore'], { far: function (k) { k.put('w_watch', 1130, 484, 0.26); sea(k); mount(k, 330, 512, 0.9); mount(k, 1720, 512, 0.8); }, mid: shore, haze: [0.52, 0.14], calm: 1 });
  PL.dwejra = open(['ou_sea', 'cl_stack', 'cl_near', 'w_sand'], { far: function (k) { var g = k.c.createLinearGradient(0, 150, 0, 500); g.addColorStop(0, 'rgba(255,214,150,0)'); g.addColorStop(0.55, 'rgba(255,206,136,0.42)'); g.addColorStop(1, 'rgba(255,226,170,0.88)'); k.c.fillStyle = g; k.c.fillRect(0, 150, WD, 350); sea(k); mount(k, 200, 504, 0.5); k.put('cl_stack', 1040, 510, 1.42); k.put('cl_stack', 1500, 510, 1.3, { flip: 1 }); k.put('cl_stack', 1270, 508, 0.5, { sy: 0.34 }); }, mid: sand, tone: '#e2cfae', haze: [0.14, 0.08] });
  PL.grand_harbour = open(['ou_sea', 'w_fort', 'deco/fort_end', 'deco/fire_pan', 'hb_crane', 'w_ship', 'w_sand'], { far: function (k) { k.put('w_ship', 420, 494, 0.44); sea(k); k.put('w_fort', 1140, 508, 0.94); end(k, 1140, 508, 0.94, 1); end(k, 1140, 508, 0.94, -1); k.put('hb_crane', 1760, 506, 0.9); }, lit: function (k) { fire(k, 1130, 330, 0.72); fire(k, 700, 360, 0.62); fire(k, 1600, 360, 0.62); }, mid: sand, fires: [[1130, 330, 1.4], [700, 360, 1.2], [1600, 360, 1.2]] });

  // the rides beside the story: rock bow over the bay, upper edge of the cliffs, gorge with steep walls, stony plateau; the way to the workshop leads past Żebbuġ (dust) or an old watch tower (storm)
  PL.il_qaws = open(['ou_sea', 'w_arch', 'cl_stack', 'ou_garrigue'], { far: function (k) { sea(k); k.put('w_arch', 330, 512, 0.9, { flip: 1 }); k.put('cl_stack', 1010, 500, 0.6); k.put('cl_stack', 1200, 504, 0.36, { flip: 1 }); k.put('w_arch', 1640, 500, 0.52); }, mid: function (k) { k.loop('ou_garrigue', 524); }, haze: [0.44, 0.1] });
  PL.dingli_rock = open(['ou_sea', 'w_edge', 'ou_garrigue'], { far: function (k) { sea(k); k.strip('w_edge', 660); }, mid: function (k) { k.loop('ou_garrigue', 532); }, haze: [0.5, 0.1], calm: 0.95 });
  PL.wied_babu = open(['ou_sea', 'cl_near', 'cl_far', 'cl_stack', 'ou_garrigue'], { far: function (k) { sea(k); cape(k, 1060, 488, 0.34); mount(k, 330, 524, 0.96); k.put('cl_stack', 330, 526, 1.16, { sy: 1.5 }); mount(k, 1800, 524, 0.84); k.put('cl_stack', 1810, 526, 1.1, { flip: 1, sy: 1.26 }); }, mid: function (k) { k.loop('ou_garrigue', 528); }, haze: [0.42, 0.1] });
  PL.ta_cenc = open(['w_dunes', 'cl_far', 'w_watch', 'ou_garrigue'], { far: function (k) { dunes(k, 420, 0.7); k.put('w_watch', 1330, 296, 0.34); cape(k, 1200, 520, 0.7); cape(k, 180, 512, 0.44); dunes(k, 512); }, mid: function (k) { k.loop('ou_garrigue', 528); } });
  PL.trip = open(['w_dunes', 'w_hilltown', 'w_sand'], { far: function (k) { dunes(k, 430, 0.6); k.put('w_hilltown', 1300, 500, 0.56, { flip: 1 }); dunes(k, 496); }, mid: sand });
  PL.trip_storm = open(['w_dunes', 'w_watch', 'w_sand'], { far: function (k) { dunes(k, 430, 0.6); k.put('w_watch', 1180, 506, 0.72); dunes(k, 500); }, mid: sand });

  // world 2, tunnels and shelters
  PL.lascaris = wall('r_war', { tone: '#f4e0c8', ease: 0.82, fires: [[520, 178, 1.3], [400, 176, 1.1], [640, 176, 1.1], [1433, 184, 1.1], [1567, 184, 1.1], [1010, 208, 1.1]] });
  PL.ferrovia_floriana = wall('r_station', { tone: '#f6e4cc', ease: 0.82, top: 0.3, fires: [[340, 176, 1.1], [700, 176, 1.1], [1340, 176, 1.1], [1700, 176, 1.1]] });
  PL.rifugi_mosta = wall('r_shelter', { tone: '#ffe6cc', ease: 0.86, fires: [[300, 196, 1.2], [820, 198, 1.1], [1810, 198, 1.2], [590, 184, 1], [1580, 188, 1]] });
  PL.rifugi_birgu = wall('r_shaft', { tone: '#dce6ea', ease: 0.76, top: 0.52, deep: '#0c0e1c' });
  PL.galleria_mdina = wall('r_tunnel', { tone: '#f2dcd0', ease: 0.8, top: 0.3 });
  // world 2, caves
  PL.ghar_dalam = wall('r_bones', { tone: '#f0ecdc', ease: 0.84, fires: [[660, 202, 1], [1080, 196, 1], [1440, 202, 1], [380, 182, 1]] });
  PL.grotta_blu = wall('r_grotto', { tone: '#cfe4ea', ease: 0.72, foot: 0.62, deep: '#0a1a34', below: '#0b2440' });
  PL.catacombe_rabat = wall('r_cata', { tone: '#f4e2d0', ease: 0.8, fires: [[128, 316, 1], [524, 200, 1], [1398, 316, 1], [1539, 200, 1]] });
  PL.ghar_hasan = wall('r_windows', { tone: '#e6cbc6', ease: 0.7, top: 0.4, foot: 0.62, deep: '#140a20' });
  PL.ghar_dalam_fondo = wall('r_lake', { tone: '#e6e6f4', ease: 0.84, deep: '#0a0d1e', below: '#0a0d1e' });
  // world 2, the temple in the rock
  PL.tarxien = wall('r_meg', { tone: '#f2dcc8', ease: 0.78, foot: 0.6, fires: [[330, 392, 1.8], [1625, 392, 1.8]] });
  PL.ipogeo_superiore = wall('r_doors', { tone: '#ecd2bc', ease: 0.76, foot: 0.6, top: 0.38, deep: '#140a18', fires: [[640, 486, 1.5], [1480, 486, 1.5], [1090, 356, 1.5]] });
  PL.sala_oracolo = wall('r_oracle', { tone: '#d8bcb8', ease: 0.68, top: 0.62, foot: 0.62, deep: '#10081a', fires: [[742, 293, 1.6]] });
  PL.sancta_sanctorum = wall('r_sancta', { tone: '#d8b8b2', ease: 0.7, top: 0.4, foot: 0.7, fires: [[625, 476, 1.5], [1420, 476, 1.5], [360, 490, 1.5], [1690, 490, 1.5]] });
  PL.ruggine_madre = wall('r_mother', { tone: '#e2c2ba', ease: 0.72, top: 0.36, foot: 0.62, fires: [[1000, 322, 3.4]] });

  // world 3, over the clouds: islands, storms, the great ship and its decks
  var STORM = '#7886a8';
  function clouds(k, y, al) { k.strip('s_clouds', y, al == null ? null : { al: al }); }
  function rock(k, x, y, s, w) { k.put('s_stone', x, y, s, { sx: w || 1 }); }
  function sky(ids, o) { ids = ids.concat(['s_clouds']); o = open(ids, o); o.sky = true; o.mid = o.mid || function (k) { clouds(k, 520); }; return o; }
  function deck(k) { k.strip('a_deck', 508); }
  PL.bastioni_volanti = sky(['s_bastion', 's_stone'], { far: function (k) { rock(k, 700, 380, 0.4); rock(k, 1900, 330, 0.5, 1.4); k.put('s_bastion', 1270, 330, 0.86); clouds(k, 470, 0.9); } });
  PL.mdina_sospesa = sky(['s_town', 's_stone'], { far: function (k) { rock(k, 420, 350, 0.6, 1.5); rock(k, 700, 260, 0.34); k.put('s_town', 1260, 366, 0.84); clouds(k, 474, 0.9); } });
  PL.finestra_azzurra = sky(['s_window', 's_stone'], { far: function (k) { rock(k, 560, 330, 0.7); rock(k, 1860, 260, 0.42, 1.3); k.put('s_window', 1240, 420, 0.82); clouds(k, 482, 0.9); } });
  PL.gru_del_porto = sky(['s_crane', 's_stone'], { far: function (k) { k.put('s_crane', 420, 380, 0.4, { flip: 1 }); rock(k, 1840, 330, 0.5, 1.4); k.put('s_crane', 1220, 440, 0.7); clouds(k, 474, 0.9); } });
  PL.nido_gabbiere = sky(['s_needle'], { far: function (k) { k.put('s_needle', 1860, 200, 0.36, { flip: 1 }); k.put('s_needle', 1330, 110, 0.6); clouds(k, 470, 0.9); } });
  PL.fronte_temporale = sky(['s_anvils', 's_stone'], { far: function (k) { k.strip('s_anvils', 512); rock(k, 620, 330, 0.6, 1.4); rock(k, 1360, 300, 0.4); }, ease: 0.75, tones: ['#dbe2f0', STORM], haze: [0.12, 0.1] });
  PL.pioggia_ta_qali = sky(['w_hangars', 'w_mast', 's_stone'], { far: function (k) { k.put('w_mast', 1000, 344, 0.42); rock(k, 1300, 340, 1, 2.3); k.put('w_hangars', 1310, 346, 0.84); rock(k, 520, 300, 0.5, 1.6); clouds(k, 480, 0.9); }, ease: 0.6, tone: '#8c98b8', haze: [0.26, 0.1] });
  PL.occhio_ciclone = sky(['s_eye'], { far: function (k) { k.strip('s_eye', 512); }, ease: 0.75, tones: ['#eef0f4', STORM], haze: [0.08, 0.1], calm: 1 });
  PL.hal_far_cielo = sky(['w_wreck', 's_stone', 'w_mast'], { far: function (k) { rock(k, 1260, 350, 0.9, 2.3); k.put('w_wreck', 1270, 356, 0.84); rock(k, 420, 340, 0.6); k.put('w_mast', 420, 342, 0.36); clouds(k, 480, 0.9); }, ease: 0.6, tone: '#a0aac0', haze: [0.24, 0.1] });
  PL.cielo_1940 = sky(['s_ark'], { ship: true, ease: 0.6, far: function (k) { k.put('s_ark', 1120, 420, 0.98); clouds(k, 486, 0.9); }, tone: STORM, haze: [0.2, 0.1] });
  PL.arca_ponte = sky(['a_bridge', 'a_deck', 'a_stacks'], { far: function (k) { k.put('a_stacks', 300, 512, 0.56); clouds(k, 474, 0.8); k.put('a_bridge', 1270, 528, 0.92); }, mid: deck });
  PL.arca_torrette = sky(['a_turrets', 'a_deck'], { far: function (k) { clouds(k, 474, 0.8); k.put('a_turrets', 1080, 520, 1.04); }, mid: deck });
  PL.arca_motori = sky(['a_engines', 'a_deck', 'a_stacks'], { far: function (k) { clouds(k, 474, 0.8); k.put('a_stacks', 220, 520, 0.7); k.put('a_engines', 1240, 526, 0.9); }, mid: deck, fires: [[709, 490, 2.4], [916, 490, 2.4], [1123, 490, 2.4]] });
  PL.arca_hangar = sky(['a_hall', 'a_deck'], { far: function (k) { k.strip('a_hall'); }, mid: deck, full: true, haze: [0.12, 0.1], calm: 1 });
  PL.cuore_arca = sky(['a_heart', 'a_deck', 'a_stacks'], { far: function (k) { clouds(k, 474, 0.8); k.put('a_stacks', 280, 520, 0.66); k.put('a_heart', 1240, 528, 0.86); }, mid: deck, haze: [0.24, 0.1], fires: [[1240, 276, 4.4]] });

  function place(def) { if (def && def.id === 'trip') return def.theme === 'desert' ? PL.trip : def.theme === 'storm' ? PL.trip_storm : null; return def && !(def.world > 3) && Object.prototype.hasOwnProperty.call(PL, def.id) ? PL[def.id] : null; }
  function chased(def) { return !!(def.chase && def.chase.type === 'storm'); }
  function ids(p, def) { return p.ids.map(full).concat(p.ceil ? [full(p.ceil)] : [], chased(def) ? DUST.concat(def.stormIn ? HUGE : []) : [], def.arca > 0 && p.sky ? ['sets/s_ark'] : []); }

  // the brush of one strip: u = pixels per unit
  function Kit(c, u, V) {
    var k = { c: c, u: u, H: V.H };
    k.pic = function (id) { var e = art(full(id)); if (!e) throw new Error('picture not there: ' + id); return e; };
    // a seamless strip, its pivot line on y (default: the floor line)
    k.strip = function (id, y, q) { var e = k.pic(id); c.save(); if (q && q.al != null) c.globalAlpha = q.al; c.drawImage(e.img, 0, (y == null ? 540 : y) - e.py, WD, e.h); c.restore(); };
    // the same for a picture of the story sets, whose two ends do not meet: near the right end it turns into its own mirrored beginning
    k.loop = function (id, y) {
      var e = k.pic(id), b = 300, t = V.mk(WD * u, e.h * u), x = V.c2d(t), m = V.mk(b * u, e.h * u), q = V.c2d(m), g; if (!x || !q) return k.strip(id, y);
      function fade(z, a, x0, w) { g = z.createLinearGradient(x0, 0, x0 + w, 0); g.addColorStop(0, a ? 'rgba(0,0,0,1)' : 'rgba(0,0,0,0)'); g.addColorStop(1, a ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)'); z.globalCompositeOperation = 'destination-in'; z.fillStyle = g; z.fillRect(0, 0, t.width, t.height); z.globalCompositeOperation = 'source-over'; }
      x.drawImage(e.img, 0, 0, t.width, t.height); q.save(); q.translate(m.width, 0); q.scale(-1, 1); q.drawImage(e.img, 0, 0, t.width, t.height); q.restore(); fade(x, 1, t.width - m.width, m.width); fade(q, 0, 0, m.width);
      x.globalCompositeOperation = 'lighter'; x.drawImage(m, t.width - m.width, 0); c.drawImage(t, 0, (y == null ? 540 : y) - e.py, WD, e.h); V.free(t); V.free(m);
    };
    // one piece at its pivot; what leaves the strip on one side comes back on the other
    k.put = function (id, x, y, s, q) { var e = k.pic(id), w, i; q = q || {}; s = s || 1; w = e.w * s; for (i = -1; i <= 1; i++) { if (x + i * WD + w < 0 || x + i * WD - w > WD) continue; c.save(); if (q.al != null) c.globalAlpha = q.al; c.translate(x + i * WD, y); c.scale((q.flip ? -s : s) * (q.sx || 1), q.sy || s); c.drawImage(e.img, -e.px, -e.py, e.w, e.h); c.restore(); } };
    return k;
  }
  // light of the place over a finished strip: colour, darker towards the floor, haze of the distance. Only where something is painted
  function light(cv, c, u, V, p, i, fy) {
    var g, w = cv.width, h = cv.height, foot = p.foot == null ? 0.5 : p.foot; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop';
    if (V.under) { g = c.createLinearGradient(0, (fy - 130) * u, 0, (fy + 30) * u); g.addColorStop(0, V.rgba(p.deep || '#120a14', 0)); g.addColorStop(1, V.rgba(p.deep || '#120a14', foot)); c.fillStyle = g; c.fillRect(0, 0, w, h); }
    if (p.top && i === 0) { g = c.createLinearGradient(0, 60 * u, 0, 440 * u); g.addColorStop(0, V.rgba(p.deep || '#120a14', p.top)); g.addColorStop(0.55, V.rgba(p.deep || '#120a14', p.top * 0.86)); g.addColorStop(1, V.rgba(p.deep || '#120a14', 0)); c.fillStyle = g; c.fillRect(0, 0, w, h); }      // flying enemies stay visible
    if (p.haze && p.haze[i]) { c.globalAlpha = p.haze[i]; c.fillStyle = p.hazeCol || V.P.skyBottom; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
    c.restore();
  }
  function multiply(cv, c, col, V) { if (!col || col === '#ffffff') return; var t = V.mk(cv.width, cv.height), x = V.c2d(t); if (!x) return; x.drawImage(cv, 0, 0); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.fillStyle = col; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'destination-in'; c.drawImage(t, 0, 0); c.restore(); V.free(t); }

  // open land: the far shapes sink into the lower sky, most of all near the horizon
  function air(cv, c, u, V, p, i) { var h = p.haze || [V.storm ? 0.42 : V.night ? 0.34 : 0.46, V.storm ? 0.22 : 0.14, 0], a = h[i] || 0, g; if (!a) return; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; g = c.createLinearGradient(0, 150 * u, 0, (i ? 560 : 500) * u); g.addColorStop(0, V.rgba(p.hazeCol || V.P.skyBottom, a * (i ? 1 : p.calm || 0.5))); g.addColorStop(1, V.rgba(p.hazeCol || V.P.skyBottom, i ? a * 0.4 : a)); c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
    if (i === 1 && !p.sky) { g = c.createLinearGradient(0, 500 * u, 0, 600 * u); g.addColorStop(0, V.rgba(deep(V), 0)); g.addColorStop(1, V.rgba(deep(V), 1)); c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height); } c.restore(); }      // the sand runs into the dark under the bridges
  function deep(V) { return V.mix(V.P.ground, '#3a2030', V.night ? 0.75 : 0.55); }
  function sun(V) { return V.night ? '#5c5a9a' : V.storm ? V.mix(V.mix(V.P.sun, V.P.skyBottom, 0.7), '#ffffff', 0.16) : V.mix(V.mix(V.P.sun, V.P.skyBottom, 0.6), '#ffffff', 0.5); }

  // V: { W, H, hz, band, P, under, night, storm, mk, c2d, free, rgba, mix, shade }
  function build(def, V) {
    var p = place(def), out, u, D, i; if (!p || !ready(def)) return null;
    u = max(V.H / 720, (V.hz + 0.13 * V.H) / 540 * 0.94); if (p.open && !p.full) u = V.H / 720 * (V.H > V.W ? 0.62 : 1); while (WD * u < V.W) u *= 1.1; if (WD * u > 4096) u = 4096 / WD;
    out = { layers: [], ease: p.ease || 0, id: def.id };
    D = [[p.far, p.fFar || 0.07, 0.65, 540, 610], [p.mid, 0.13, 0.8, 540, 610], [p.near, 0.25, 1.12, 180, 200]];
    for (i = 0; i < 3; i++) {
      if (!D[i][0]) continue; var cv = V.mk(WD * u, D[i][4] * u), c = V.c2d(cv), z = cv.width / WD; if (!c) return null;
      c.setTransform(z, 0, 0, z, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; D[i][0](Kit(c, z, V)); multiply(cv, c, p.tones && p.tones[i] || p.tone || (p.open ? sun(V) : null), V);
      if (p.open) { air(cv, c, z, V, p, i); if (i === 0 && p.lit) p.lit(Kit(c, z, V)); } else light(cv, c, z, V, p, i, D[i][3]);
      out.layers.push({ cv: cv, w: cv.width, h: cv.height, f: D[i][1], off: D[i][2], byPx: p.open ? [479, 465, 0][i] * z + D[i][2] * V.band : D[i][3] * z, below: p.open ? (i === 1 ? (p.sky ? V.mix(V.P.skyBottom, p.tone || V.P.ground, 0.4) : deep(V)) : null) : i === 0 ? (p.below || (V.under ? '#120a14' : null)) : null, fires: i === 0 && p.fires ? p.fires.map(function (f) { return [f[0] * z, f[1] * z, f[2] * z * 2.2]; }) : null });
    }
    if (chased(def)) out.dust = dust(def, V);
    // places in the sky: the sea of clouds goes on below its strip, row in front of row, when the camera flies high (more: one row, tinted like the strip)
    if (p.sky && !p.near && out.layers[1] && (i = art('sets/s_clouds'))) { cv = V.mk(WD * u, i.h * u); c = V.c2d(cv); if (c) { c.imageSmoothingQuality = 'high'; c.drawImage(i.img, 0, 0, cv.width, cv.height); multiply(cv, c, p.tones && p.tones[1] || p.tone || sun(V), V); out.layers[1].more = cv; out.layers[1].step = 92 * u; } }
    if (V.under) { out.ceil = null; if (p.ceil) { var e = art(full(p.ceil)), s = 0.62, a = V.mk(e.w * 2 * s * u, e.h * s * u), x = V.c2d(a); if (x) { x.save(); x.scale(s * u, s * u); x.drawImage(e.img, 0, 0, e.w, e.h); x.translate(e.w * 2, 0); x.scale(-1, 1); x.drawImage(e.img, 0, 0, e.w, e.h); x.restore(); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.62; x.fillStyle = p.deep || '#120a14'; x.fillRect(0, 0, a.width, a.height); out.ceil = a; } } }
    return out;
  }
  // the great ship far away in the sky: the nearer (ak 0..1), the larger and clearer. false = render.js draws its flat outline
  function ship(c, def, x, y, w, ak, V) {
    var p = place(def), e = p && art('sets/s_ark'), t, q, g; if (!e) return false; if (p.ship) return true;
    t = V.mk(w, w * e.h / e.w); q = V.c2d(t); if (!q) return false; q.imageSmoothingQuality = 'high'; q.drawImage(e.img, 0, 0, t.width, t.height); multiply(t, q, sun(V), V);
    q.globalCompositeOperation = 'source-atop'; g = q.createLinearGradient(0, 0, 0, t.height); g.addColorStop(0, V.rgba(V.P.skyBottom, 0.5 - ak * 0.3)); g.addColorStop(1, V.rgba(V.P.skyBottom, 0.72 - ak * 0.34)); q.fillStyle = g; q.fillRect(0, 0, t.width, t.height);
    c.drawImage(t, x - w / 2, y - t.height * 0.62); V.free(t); return true;
  }
  // ---- the sandstorm. dust() tints the billows once per scene (4 depths: pale and thin in front, dark red inside), storm() moves and draws them
  var DUST = ['sets/d_puff0', 'sets/d_puff1', 'sets/d_puff2', 'sets/d_run0', 'sets/d_run1'], HUGE = ['sets/h_hulk', 'sets/h_watch', 'sets/h_giant'];
  function hv(n) { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }
  function sst(a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function dust(def, V) {
    var D = { p: [], run: [], col: [], all: [] }, i, d, e, n = Math.round(Math.min(440, 0.62 * Math.min(V.H, V.W * 1.2))), S2 = V.mix(sun(V), '#ffffff', 0.45);
    function pic(id, w, h, mul, air, k) { var c = V.mk(w, h), q = V.c2d(c); e = art('sets/' + id); if (!q || !e) return null; q.imageSmoothingQuality = 'high'; q.drawImage(e.img, 0, 0, w, h); multiply(c, q, mul, V); if (k) { q.globalCompositeOperation = 'source-atop'; q.fillStyle = V.rgba(air, k); q.fillRect(0, 0, w, h); } D.all.push(c); return c; }
    var MUL = [S2, S2, V.mix(S2, '#b0583c', 0.6), '#7c3a30'], AIR = [V.mix(V.P.skyBottom, '#e0a868', 0.6), '#c8783a', '#7a3018', '#2c1014'], K = [0.42, 0.1, 0.16, 0.4];
    for (d = 0; d < 4; d++) { D.p[d] = []; for (i = 0; i < 3; i++) D.p[d].push(pic('d_puff' + i, n, n, MUL[d], AIR[d], K[d])); }
    for (i = 0; i < 2; i++) D.run.push(pic('d_run' + i, Math.round(n * 2), Math.round(n * 0.45), S2, '#ffffff', 0));
    D.huge = def.stormIn ? HUGE.map(function (id) { var e = art(id), h = Math.round(Math.min(V.H, V.W) * 0.98), c, q; if (!e) return null; c = V.mk(h * e.w / e.h, h); q = V.c2d(c); q.imageSmoothingQuality = 'high'; q.drawImage(e.img, 0, 0, c.width, c.height); q.globalCompositeOperation = 'source-atop'; var g = q.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(120,40,16,0.5)'); g.addColorStop(1, 'rgba(206,104,44,0.86)'); q.fillStyle = g; q.fillRect(0, 0, c.width, h); D.all.push(c); return c; }) : [];
    D.haze = V.mix(V.P.skyBottom, '#d08a4c', 0.65); D.mid = '#8a4420'; D.dark = '#260e12'; D.rgba = V.rgba;
    D.free = function () { D.all.forEach(V.free); D.all = []; D.p = null; };
    return D;
  }
  // o: X front edge on the screen, gy ground height there, p pixels per metre, W, H, t, calm (little motion), low (slow device), in: {k, flash, shape} or null
  // o.part 'far': before the road is drawn (inside the wall: orange air and the huge shape of the flash) | 'back': behind the rider | 'front': in front of the rider
  function storm(c, D, o) {
    if (!D || !D.p || !D.p[0][0]) return false;
    if (o.part === 'far') return inFar(c, D, o);
    var front = o.part === 'front';
    var X = o.X, p = o.p, W = o.W, H = o.H, t = o.t * (o.calm ? 0.5 : 1), S = 0.62 * Math.min(H, W * 1.2), g, d, i, k, q = o.in ? Math.max(0, Math.min(1, o.in.k || 0)) : 0, out = 1 - q, bk = out * (1 - sst(0, 0.45, q)), hz = D.rgba;      // bk: the back rows go first when the rider is swallowed, so that wall and inside are never both drawn in full
    if (out > 0.01 && X > -9 * p) {
      // the air in front of the wall and the dark inside it
      var x0 = X - 6 * p, x1 = X + 10 * p; g = c.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, hz(D.dark, 1)); g.addColorStop(0.2, hz('#4a1c16', 0.97)); g.addColorStop(0.36, hz(D.mid, 0.72)); g.addColorStop(0.5, hz(D.haze, 0.42)); g.addColorStop(0.72, hz(D.haze, 0.16)); g.addColorStop(1, hz(D.haze, 0));
      if (!front) { c.globalAlpha = out * (1 - 0.55 * sst(0, 5 * p, X - (o.bx == null ? X : o.bx))); c.fillStyle = g; c.fillRect(0, 0, Math.min(W, Math.max(0, x1)), H); }      // caught by the wall: the road stays readable
      var OFF = [1.5, 0.3, -1.5, -3.6], SZ = [1.0, 0.94, 0.88, 0.8], AL = [0.5, 0.84, 0.94, 0.95], RT = [0.07, 0.1, 0.135, 0.17], fl = 0, sl = Math.floor(o.t / 2.7), lt = o.t - sl * 2.7;
      if (hv(sl + 5) > 0.45) fl = Math.exp(-lt * 5) * (0.6 + 0.4 * Math.sin(lt * 40)) + (lt > 0.35 ? 0.7 * Math.exp(-(lt - 0.35) * 6) : 0);
      for (d = front ? 2 : 0; d < (front ? 4 : bk > 0.01 ? 2 : 0); d++) {
        var s = S * SZ[d], step = s * (d > 1 ? 0.36 : 0.44), n = Math.ceil(H / step) + 2, cols = o.low || d === 3 || d === 0 ? 1 : 2, ou = d < 2 ? bk : d === 3 ? out * (1 - sst(0.2, 0.55, q)) : out * (1 - sst(0.4, 0.85, q)), e = X + OFF[d] * p - s * 0.32;
        if (d === 2 && fl > 0.03) { var fx = X - 3.4 * p, fy = H * (0.2 + 0.5 * hv(sl + 9)), fr = S * 0.95; g = c.createRadialGradient(fx, fy, 0, fx, fy, fr); g.addColorStop(0, 'rgba(255,190,110,0.75)'); g.addColorStop(0.4, 'rgba(230,110,50,0.36)'); g.addColorStop(1, 'rgba(180,60,30,0)'); c.globalAlpha = out * Math.min(1, fl) * (o.calm ? 0.4 : 0.9); c.fillStyle = g; c.fillRect(fx - fr, fy - fr, fr * 2, fr * 2); }
        for (k = cols - 1; k >= 0; k--) for (i = 0; i < n; i++) {
          if (ou < 0.02) break; var a = hv(i * 7.3 + d * 31 + k * 57), ph = (t * RT[d] + a) % 1, life = Math.floor(t * RT[d] + a), b = hv(i * 3.1 + d * 17 + k * 11 + life * 5.7), z = s * (0.62 + 0.5 * ph + 0.42 * b),
            y = H + step * 0.4 - i * step - (ph - 0.5) * s * 0.9, x = e - k * s * 0.42 + (b - 0.5) * s * 0.34 + Math.sin(ph * 3.14) * 1.5 * p + Math.sin(y / H * 5 + t * 0.5 + d) * 0.7 * p, al = AL[d] * sst(0, 0.24, ph) * sst(1, 0.72, ph) * (d < 2 ? 1 - 0.75 * sst(0, 3 * p, y - o.gy) : 1);
          if (x + z * 0.6 < 0 || x - z * 0.6 > W || y + z * 0.6 < 0 || y - z * 0.6 > H || al < 0.02) continue;
          c.save(); c.translate(x, y); c.rotate((ph - 0.5) * 0.9 + (b - 0.5) * 0.5); c.scale(1, 0.84 + 0.2 * a); c.globalAlpha = ou * al; c.drawImage(D.p[d][(i + k + life) % 3], -z / 2, -z / 2, z, z); c.restore();
        }
      }
      // small billows that roll ahead on the ground
      if (!front && bk > 0.01) for (i = 0; i < (o.low ? 4 : 8); i++) { a = hv(i + 20); ph = (t * (0.2 + 0.08 * a) + a) % 1; z = (0.8 + 1.1 * a) * p * (0.5 + 0.8 * ph); c.save(); c.translate(X + (-0.6 + 3.8 * ph + a) * p, o.gy + 0.25 * p - z * 0.3); c.rotate(ph * 1.6 - 0.8); c.globalAlpha = bk * 0.66 * sst(0, 0.15, ph) * sst(1, 0.55, ph); c.drawImage(D.p[1][i % 3], -z / 2, -z / 2, z, z); c.restore(); }
      // sand that runs ahead over the ground, and torn veils higher up
      for (i = front ? 0 : 2; i < 7; i += front ? 6 : 1) { a = hv(i + 40); ph = (t * (0.32 + 0.2 * a) + a) % 1; z = (i < 4 ? 8 : 11) * p; y = i < 4 ? o.gy + 0.3 * p - i * 0.16 * p : o.gy - (2.5 + (i - 4) * 3.2 + a) * p; c.globalAlpha = out * Math.sin(ph * 3.14) * (i < 4 ? 0.95 : 0.7); c.drawImage(D.run[i % 2], X - 5 * p + ph * 8 * p, y - z * 0.22, z, z * 0.22); }
      if (front) grains(c, D, o, X - 1.5 * p, X + 11 * p, out);
    }
    if (q > 0.01 && front) inFront(c, D, o, q);
    return true;
  }
  // inside the wall: all one orange; the flash shows for a moment what stands there
  function inFar(c, D, o) {
    var i = o.in, q = i ? Math.max(0, Math.min(1, i.k || 0)) : 0, f, W = o.W, H = o.H, g, s, z, x; if (q < 0.01) return true; f = Math.max(0, Math.min(1, i.flash || 0));
    g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#8e3a16'); g.addColorStop(0.6, '#cf6a2a'); g.addColorStop(1, '#a84c1e'); c.globalAlpha = q; c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (f > 0.02) { x = W * 0.68; g = c.createRadialGradient(x, H * 0.36, 0, x, H * 0.36, Math.max(W, H) * 0.62); g.addColorStop(0, 'rgba(255,226,160,0.95)'); g.addColorStop(0.45, 'rgba(255,170,86,0.6)'); g.addColorStop(1, 'rgba(230,110,40,0)'); c.globalAlpha = q * f * (o.calm ? 0.6 : 1); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    s = D.huge && D.huge[(i.shape | 0) % 3];
    if (s) { x = (o.gx == null ? o.gy : o.gx) + 0.8 * o.p; z = Math.max(0.8 * H, x - 0.04 * H) / s.height; c.globalAlpha = q * Math.min(1, 0.1 + 0.9 * f); c.drawImage(s, W * 0.68 - s.width * z / 2 - (i.shape === 2 ? Math.sin(o.t * 0.7) * 0.4 * o.p : 0), x - s.height * z, s.width * z, s.height * z); }
    veils(c, D, o, q, f, false); return true;
  }
  // passing billows and veils: most of them behind the road; in front of it only high above the rider and deep below the road, so that the way ahead stays free
  function veils(c, D, o, q, f, front) {
    q = sst(0.5, 1, q); if (q < 0.02) return;
    var W = o.W, H = o.H, t = o.t * (o.calm ? 0.5 : 1), i, a, ph, z, y, hi = o.by - 4.2 * o.p, lo = o.gy + 3.2 * o.p;
    if (!front) for (i = 0; i < 4; i++) { a = hv(i + 60); ph = (t * (0.24 + 0.1 * a) + a) % 1; z = H * (0.9 + 0.5 * a); c.globalAlpha = q * 0.5 * Math.sin(ph * 3.14) * (1 - 0.6 * f); c.drawImage(D.p[1 + i % 2][i % 3], -z + ph * (W + z), H * (0.1 + 0.8 * hv(i + 71)) - z / 2, z, z); }
    for (i = 0; i < (front ? 6 : 8); i++) { a = hv(i + (front ? 90 : 130)); ph = (t * (0.7 + 0.5 * a) + a) % 1; z = W * (0.6 + 0.5 * a); y = front ? (i < 3 ? hi - z * 0.12 - hv(i + 93) * H * 0.3 : lo + z * 0.12 + hv(i + 93) * H * 0.3) : H * (0.08 + 0.8 * hv(i + 143)); c.globalAlpha = q * (front ? 0.6 : 0.8) * Math.sin(ph * 3.14); c.drawImage(D.run[i % 2], -z + ph * (W + z), y - z * 0.11, z, z * 0.22); }
    c.globalAlpha = 1;
  }
  function inFront(c, D, o, q) {
    var f = Math.max(0, Math.min(1, o.in.flash || 0)), W = o.W, H = o.H, t = o.t * (o.calm ? 0.5 : 1), g, i, a, ph, z, y, r = Math.max(W, H);
    c.globalCompositeOperation = 'multiply'; c.globalAlpha = q * (1 - 0.35 * f); c.fillStyle = '#e07a3c'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
    g = c.createRadialGradient(o.bx + 4 * o.p, o.by, 3 * o.p, o.bx + 4 * o.p, o.by, Math.max(13 * o.p, r * 0.5)); g.addColorStop(0, 'rgba(190,88,36,0)'); g.addColorStop(0.4, 'rgba(180,82,34,0.16)'); g.addColorStop(0.62, 'rgba(168,74,30,0.62)'); g.addColorStop(1, 'rgba(140,56,24,0.93)'); c.globalAlpha = q * (1 - 0.8 * f); c.fillStyle = g; c.fillRect(0, 0, W, H);
    veils(c, D, o, q, f, true);
    grains(c, D, { t: o.t, p: o.p, gy: o.gy + 3 * o.p, low: o.low }, 0, W, q);
  }
  // single grains as short streaks and a few sheets of paper, carried ahead of the wall
  function grains(c, D, o, x0, x1, al) {
    var i, n = o.low ? 26 : 56, w = x1 - x0, p = o.p, a, b, u, x, y, l; c.lineWidth = Math.max(1, 0.028 * p); c.strokeStyle = '#f0b878'; c.globalAlpha = al * 0.6; c.beginPath();
    for (i = 0; i < n; i++) { a = hv(i + 80); b = hv(i + 180); u = (o.t * (0.55 + 0.7 * a) + b) % 1; if (u > 0.35 + 0.65 * a) continue; x = x0 + u * w; y = o.gy + 0.2 * p - (0.1 + b * b * 9) * p * (0.7 + 0.5 * u) + Math.sin(o.t * 6 + i) * 0.12 * p; l = (0.16 + 0.4 * a) * p; c.moveTo(x, y); c.lineTo(x + l, y - 0.06 * p); }
    c.stroke(); c.globalAlpha = al * 0.85;      // two creased scraps of paper, brown with sand
    for (i = 0; i < 2; i++) { a = hv(i + 300); u = (o.t * (0.2 + 0.07 * a) + a) % 1; x = x0 + u * w * 1.3; y = o.gy - (1.8 + 5 * a + Math.sin(u * 14 + i) * 0.7) * p; l = 0.12 * p; b = o.t * (4 + 3 * a) + i; var cx = Math.cos(b) * l, sy = Math.sin(b * 1.3) * l * 0.6, tx = Math.sin(b) * l * 0.8;
      c.fillStyle = '#d8b07a'; c.beginPath(); c.moveTo(x + cx, y + sy); c.lineTo(x + tx + l * 0.2, y - l * 0.7); c.lineTo(x - cx * 0.9, y - sy); c.lineTo(x + l * 0.1, y + l * 0.12); c.fill(); c.fillStyle = '#a87848'; c.beginPath(); c.moveTo(x + cx, y + sy); c.lineTo(x + l * 0.1, y + l * 0.12); c.lineTo(x - cx * 0.9, y - sy); c.lineTo(x - tx, y + l * 0.6); c.fill(); }
    c.globalAlpha = 1;
  }
  // ---- the great leap at the end of serra_robot: behind the glass wall everything is one deep orange. o.leap = level.leap {glassX, x0, y0, x1, y1, seaY, ledgeY, broken} in metres
  // o: part 'sky' (instead of the background) | 'face' (after the road: cliffs, glass wall) | 'front' (splinters, orange light), sx, sy (world → screen), gy (x → ground height or null), p, W, H, t, calm
  var LEAP = ['l_sky', 'l_sun', 'l_sea', 'l_gozo', 'l_malta', 'l_west', 'l_glass0', 'l_glass1', 'h_watch', 'h_head'].map(full);
  function leap(c, o) {
    var Q = o.leap, W = o.W, H = o.H, p = o.p, gx = o.sx(Q.glassX + (Q.broken ? -4.2 : 4.2)), i, e, s, a, r;      // the change of the picture hides behind a post of the arch and jumps in the flash of the burst
    if (o.part === 'sky') {
      if (gx > W + 16 * p) return false; for (i = 0; i < LEAP.length; i++) if (!art(LEAP[i])) return false;
      if (gx > 0) { r = c.createLinearGradient(gx - 16 * p, 0, gx, 0); r.addColorStop(0, 'rgba(226,120,52,0)'); r.addColorStop(0.6, 'rgba(226,120,52,0.42)'); r.addColorStop(1, 'rgba(214,104,44,0.9)'); c.fillStyle = r; c.fillRect(max(0, gx - 16 * p), 0, min(W, gx) - max(0, gx - 16 * p), H); if (gx > W) return true; }      // the glow of the other side already falls through the glass
      var up = H > W, hz = H * (up ? 0.475 : 0.535), d = 0.56 * min(H, W * 1.02), mid = (Q.x0 + Q.x1) / 2, sX = W * 0.55 + (o.sx(mid) - W / 2) * 0.04, sY = hz - 0.3 * d, g;
      c.save(); if (gx > 0) { c.beginPath(); c.rect(gx, 0, W - gx, H); c.clip(); }
      e = art('sets/l_sky'); s = max(W / 1400, hz / 430, (H - hz) / 290); c.drawImage(e.img, W / 2 - 700 * s, hz - 430 * s, 1400 * s, 720 * s);
      g = c.createRadialGradient(sX, sY, d * 0.3, sX, sY, d * 1.5); g.addColorStop(0, 'rgba(255,224,150,0.85)'); g.addColorStop(0.35, 'rgba(255,186,92,0.4)'); g.addColorStop(1, 'rgba(255,150,60,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      e = art('sets/l_sun'); c.drawImage(e.img, sX - d / 2, sY - d / 2, d, d);
      e = art('sets/l_gozo'); s = (up ? 0.44 : 0.24) * W / 1000; a = sX + (up ? 0.24 : 0.2) * W + (o.sx(mid) - W / 2) * 0.012; c.globalAlpha = 0.72; c.drawImage(e.img, a - 500 * s, hz + 3 - 182 * s, 1000 * s, 190 * s); c.globalAlpha = 1;
      e = art('sets/l_sea'); s = max(W / 1000, (H - hz) / 460); c.drawImage(e.img, sX - 800 * s, hz - 1, 1600 * s, max(460 * s, H - hz));
      // old stone figures stand in the water left and right of the way to the sun, half lost in the haze
      stone('sets/h_watch', sX - (up ? 0.36 : 0.25) * W, hz + 0.1 * H, (up ? 0.44 : 0.62) * H, 0.7, 1); stone('sets/h_watch', sX + (up ? 0.37 : 0.27) * W, hz + 0.05 * H, (up ? 0.29 : 0.43) * H, 0.48, -1); stone('sets/h_head', sX - (up ? 0.12 : 0.1) * W, hz + 0.045 * H, (up ? 0.07 : 0.14) * H, 0.5, 1);
      g = c.createLinearGradient(0, hz - 0.1 * H, 0, hz + 0.2 * H); g.addColorStop(0, 'rgba(244,156,70,0)'); g.addColorStop(0.4, 'rgba(244,156,70,0.5)'); g.addColorStop(1, 'rgba(200,96,40,0)'); c.fillStyle = g; c.fillRect(0, hz - 0.1 * H, W, 0.3 * H);
      c.restore(); return true;
    }
    if (gx > W + 9 * p || !art(LEAP[0])) return false;
    if (o.part === 'face') {
      under(Q.glassX - 4.2, Q.x0, 0); under(Q.x1, (Q.end || Q.x1 + 90) + 90, 1); if (Q.ledgeY != null) ledge(); cliff('sets/l_malta', Q.x0, Q.y0, -1, 730); cliff('sets/l_west', Q.x1, Q.y1, 1, 170);
      a = o.sy(Q.seaY); if (a < H + 22 * p) {      // the foot of the cliffs: haze over the water, foam, black sea
        r = c.createLinearGradient(0, a - 24 * p, 0, a); r.addColorStop(0, 'rgba(190,92,38,0)'); r.addColorStop(1, 'rgba(190,92,38,0.62)'); c.fillStyle = r; c.fillRect(max(0, gx), a - 24 * p, W, 24 * p);
        if (a < H) { c.fillStyle = '#1e0c10'; c.fillRect(max(0, gx), a, W, H - a); c.fillStyle = '#e8a050'; for (i = 0; i < 26; i++) { s = (hv(i + 7) * 1.1 - 0.05) * W; c.globalAlpha = 0.25 + 0.4 * hv(i + 17); c.fillRect(s + Math.sin(o.t * 0.8 + i) * 0.3 * p, a + (i % 4) * 0.7 * p + hv(i) * 0.5 * p, (1.5 + 4 * hv(i + 27)) * p, max(1, 0.12 * p)); } c.globalAlpha = 1; }
      }
      e = art(Q.broken ? 'sets/l_glass1' : 'sets/l_glass0'); a = o.gy(Q.glassX); r = o.sx(Q.glassX); if (e && a != null && r > -6 * p) { s = p / 66; c.fillStyle = '#1a2222'; c.fillRect(r - 4.5 * p, o.sy(a - 0.3), 0.6 * p, H); c.fillStyle = '#7a8a68'; c.fillRect(r - 3.98 * p, o.sy(a - 0.3), max(1, 0.06 * p), H); c.drawImage(e.img, r - 320 * s, o.sy(a) - 736 * s, 640 * s, 760 * s); }
      return true;
    }
    if (o.part === 'front') {
      if (Q.broken && Q.t0 == null) Q.t0 = o.t; if (!Q.broken) Q.t0 = null; r = Q.broken ? o.t - Q.t0 : 99; if (r < 0) { Q.t0 = o.t; r = 0; }
      c.save(); c.globalCompositeOperation = 'multiply'; if (gx > 0) { a = c.createLinearGradient(gx - 14 * p, 0, gx, 0); a.addColorStop(0, '#ffffff'); a.addColorStop(1, '#ffbe86'); c.fillStyle = a; } else c.fillStyle = '#ffbe86'; c.fillRect(max(0, gx - 14 * p), 0, W, H); c.restore();
      if (r < 3) {
        a = o.gy(Q.glassX); if (a == null) a = Q.y0 - 2.6; var C = ['#fff0c0', '#ffc870', '#b8dcb0'], x, y, z, q, b;
        for (i = 0; i < 64; i++) { b = hv(i + 500); q = hv(i + 600); z = hv(i + 700); x = Q.glassX + (2 + 15 * b) * r * (1 - r * 0.12); y = a + 0.5 + 8 * q + (1 + 6 * z) * r - 4.9 * r * r; var lies = y < a + 0.05; if (lies) y = a + 0.05; x = o.sx(x); y = o.sy(y); if (x < -20 || x > W + 20) continue; s = (0.1 + 0.42 * z * z) * p; b = (lies ? 0.3 : r * (3 + 8 * b)) + i; c.globalAlpha = min(1, (3 - r) * 1.2) * 0.9; c.fillStyle = C[i % 3]; c.beginPath(); c.moveTo(x + Math.cos(b) * s, y + Math.sin(b) * s); c.lineTo(x + Math.cos(b + 2.1) * s * 0.6, y + Math.sin(b + 2.1) * s * 0.6); c.lineTo(x + Math.cos(b + 3.6) * s * 0.8, y + Math.sin(b + 3.6) * s * 0.8); c.fill(); }
        if (r < 0.9 && !o.calm) { c.globalAlpha = 0.6 * Math.exp(-r * 4); c.fillStyle = '#ffdca0'; c.fillRect(0, 0, W, H); } c.globalAlpha = 1;
      }
      return true;
    }
    return false;
    function stone(id, x, foot, h, al, f) { var e = art(id), w = h * e.w / e.h; c.save(); c.translate(x, foot - h); c.scale(f, 1); c.globalAlpha = al; c.drawImage(e.img, -w / 2, 0, w, h); c.restore(); }
    // bare rock under the whole road of this place: the inside of the wall picture, piece by piece, every second one mirrored
    function under(x, x2, side) {
      var e = art(side ? 'sets/l_west' : 'sets/l_malta'), q = p / 34, w = 13, a = max(x, x - o.sx(x) / p - 1), b = min(x2, x + (W - o.sx(x)) / p + 1), wx, g, k, X, any = false, iw, sx0; if (!e || b <= a) return; iw = e.img.width / 900; sx0 = (side ? 254 : 200) * iw;
      c.save(); c.beginPath(); c.moveTo(o.sx(a), H + 9); for (wx = a; ; wx = min(b, Math.floor(wx) + 1)) { g = o.gy(wx); if (g != null) { any = true; c.lineTo(o.sx(wx), o.sy(g - 0.42 - 0.3 * hv(Math.round(wx)))); } if (wx >= b) break; } c.lineTo(o.sx(b), H + 9); c.closePath(); c.clip();
      if (any) for (k = Math.floor((a - x) / w); x + k * w < b; k++) { X = o.sx(x + k * w); g = o.gy(max(a, min(b, x + (k + 0.5) * w))); if (g == null) g = side ? Q.y1 : Q.y0; g = Math.round(g / 6) * 6 + 5; c.save(); c.translate(X, o.sy(g)); if (k & 1) { c.translate(w * p, 0); c.scale(-1, 1); } c.drawImage(e.img, sx0, 0, 442 * iw, e.img.height, 0, 0, w * p + 1, 2000 * q); c.restore(); }
      g = o.gy((a + b) / 2); if (!side && g != null) { g = o.sy(g); X = c.createLinearGradient(0, g, 0, g + 4.5 * p); X.addColorStop(0, 'rgba(214,112,48,0.72)'); X.addColorStop(0.5, 'rgba(176,80,34,0.36)'); X.addColorStop(1, 'rgba(150,60,28,0)'); c.fillStyle = X; c.fillRect(o.sx(a), g - p, (b - a) * p, 6 * p); if (H > g + 4 * p) { X = c.createLinearGradient(0, g + 3 * p, 0, g + 13 * p); X.addColorStop(0, 'rgba(58,20,16,0)'); X.addColorStop(1, 'rgba(58,20,16,0.88)'); c.fillStyle = X; c.fillRect(o.sx(a), g + 3 * p, (b - a) * p, H - g); } }
      c.restore();
    }
    // the painted wall hangs under the road (0.5 m of the road's own edge stays) and may stand out over the gap a little further down
    function cliff(id, x, y, dir, px) {
      var e = art(id), q = p / 34, X = o.sx(x), n = 22, i, wx, g, last = y, yb = o.sy(y) + 2000 * q; if (!e || X - 900 * q > W || X + 900 * q < 0 || o.sy(y - 0.5) > H) return;
      c.save(); c.beginPath(); c.moveTo(o.sx(x - dir * 6), o.sy(y - 0.55)); for (i = 0; i <= n; i++) { wx = x + dir * i * 26 / n; g = o.gy(wx); if (g != null) last = g; c.lineTo(o.sx(wx), o.sy(last - 0.55)); } c.lineTo(o.sx(x + dir * 26), yb); c.lineTo(o.sx(x - dir * 9), yb); c.lineTo(o.sx(x - dir * 9), o.sy(y - 3)); c.closePath(); c.clip(); c.drawImage(e.img, X - px * q, o.sy(y), 900 * q, 2000 * q); c.restore();
    }
    // the ledge below the edge that catches a rider who falls short: a broken shelf out of the same wall
    function ledge() {
      var e = art('sets/l_malta'), q = p / 34, x = Q.x0, y = Q.ledgeY, L = [-3, 0, 2, 0.02, 4.6, -0.03, 6.9, 0.03, 8.5, -0.02, 8.9, -0.6, 7.2, -1.3, 6.4, -2.2, 4.6, -2.7, 3.6, -4, 1.8, -5, 0.4, -7.2, -3, -9.6], i; if (!e || o.sx(x) > W + p || o.sy(y) > H + p) return;
      c.save(); c.beginPath(); for (i = 0; i < L.length; i += 2) c.lineTo(o.sx(x + L[i]), o.sy(y + L[i + 1])); c.closePath(); c.save(); c.clip(); c.drawImage(e.img, 0, 0, e.img.width, e.img.height * 0.3, o.sx(x + 9) - 640 * q, o.sy(y + 2), 900 * q, 600 * q); c.restore();
      c.fillStyle = '#ffc878'; c.beginPath(); for (i = 0; i < 10; i += 2) c.lineTo(o.sx(x + L[i]), o.sy(y + L[i + 1])); c.lineTo(o.sx(x + 8), o.sy(y - 0.2)); c.lineTo(o.sx(x + 5), o.sy(y - 0.13)); c.lineTo(o.sx(x + 2), o.sy(y - 0.22)); c.lineTo(o.sx(x - 3), o.sy(y - 0.12)); c.fill(); c.restore();
    }
  }
  // ---- the night motorway of the year 3000: one thick orange haze instead of the city, in it colossal half buried heads, broken flyovers and figures of light as tall as towers
  // o: {W, H, X (camera in px of the ground), hz, vs, t, calm}; hazeLight: the same orange over the whole picture at the end
  var HAZE = ['n_sky', 'n_pier', 'n_fig0', 'n_fig1', 'n_dune', 'h_head'].map(full), hazeG = null;
  // 0..1 while the rider flies over the gap: the whole haze lights up
  function flying() { var g = RB.game && RB.game.session, q = g && g.setpiece; return q && q.id === 'leap' && q.phase === 'takeoff' ? sst(0, 0.22, q.k) * sst(1, 0.78, q.k) : 0; }
  var hazeM = null;      // one band of mist, painted once
  function haze(c, o) {
    var lit = flying();
    var i, W = o.W, H = o.H, hz = o.hz, t = o.calm ? 0 : o.t, e, s, k, x, a, h, m = min(H, W * 1.25), g, vs = o.vs || 0; for (i = 0; i < HAZE.length; i++) if (!art(HAZE[i])) return false;
    if (!hazeG) { hazeG = document.createElement('canvas'); hazeG.width = hazeG.height = 128; g = hazeG.getContext('2d'); s = g.createRadialGradient(64, 64, 0, 64, 64, 64); s.addColorStop(0, 'rgba(255,196,112,0.75)'); s.addColorStop(0.35, 'rgba(250,150,66,0.32)'); s.addColorStop(1, 'rgba(230,110,40,0)'); g.fillStyle = s; g.fillRect(0, 0, 128, 128); }
    c.save(); c.globalAlpha = 1; e = art('sets/n_sky'); s = max(W / 1400, hz / 430, (H - hz) / 290); c.drawImage(e.img, W / 2 - 700 * s, hz - 430 * s, 1400 * s, 720 * s);
    if (lit > 0.01) {      // light swells up from behind the horizon
      a = 1.15 * max(W, H); c.globalAlpha = lit; c.drawImage(hazeG, W * 0.52 - a, hz - 0.1 * H - a * 0.8, 2 * a, 1.6 * a); a *= 0.42; c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.75 * lit; c.drawImage(hazeG, W * 0.52 - a, hz - 0.12 * H - a * 0.8, 2 * a, 1.6 * a); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
    var ft = hz + 0.05 * H + 0.1 * m;      // the line where everything stands: just behind the crest of the sand
    // far row: flyovers and one head, nearly lost; then the figures of light; then the great heads
    row(0.04, 0.95, 1, function (k, x) { a = hv(k * 7 + 3); if (k % 4 === 1) put('sets/h_head', x, ft + vs * 0.04, 0.36 * m, 0.42, a > 0.5); else put('sets/n_pier', x, ft + vs * 0.04, (0.34 + 0.12 * a) * m, 0.66, a > 0.5); });
    mist(-0.2, 0.36);
    row(0.075, 1.5, 2, function (k, x) { a = hv(k * 5 + 11); h = (0.78 + 0.12 * a) * m; var fl = t ? 0.84 + 0.1 * Math.sin(t * 0.9 + k * 2) + (hv(Math.floor(t * 11) + k * 31) > 0.95 ? -0.3 : 0) : 0.86, y = ft - 0.03 * m + vs * 0.075;
      c.globalAlpha = 0.9 * fl; c.drawImage(hazeG, x - h * 0.75, y - h * 1.25, h * 1.5, h * 1.5); if (lit > 0.01) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.6 * lit; c.drawImage(hazeG, x - h * 0.7, y - h * 1.2, h * 1.4, h * 1.4); c.globalCompositeOperation = 'source-over'; } put(k & 1 ? 'sets/n_fig1' : 'sets/n_fig0', x + (t ? Math.sin(t * 0.12 + k) * 0.012 * m : 0), y, h, min(1, 0.88 * fl + 0.3 * lit), a > 0.5);
      c.globalAlpha = 0.5 * fl; c.drawImage(hazeG, x - h * 0.5, y - h * 0.12, h, h * 0.24); });
    mist(-0.12, 0.42);
    row(0.14, 1.75, 3, function (k, x) { a = hv(k * 9 + 5); put('sets/h_head', x, ft + vs * 0.14, (0.5 + 0.16 * a) * m, 0.82, k & 1); });
    mist(-0.02, 0.5);
    // a slow beam of light passes through the haze
    if (t) { k = (t * 0.035) % 1; x = (k * 1.8 - 0.4) * W; c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.045 * Math.sin(k * 3.14); g = c.createLinearGradient(0, 0, 0, hz + 0.1 * H); g.addColorStop(0, '#ffa858'); g.addColorStop(1, 'rgba(255,150,70,0)'); c.fillStyle = g; for (i = 0; i < 6; i++) { a = i * 0.026 * m; c.beginPath(); c.moveTo(x + a * 0.2, -10); c.lineTo(x + 0.07 * m - a * 0.2, -10); c.lineTo(x + 0.6 * m - a, hz + 0.1 * H); c.lineTo(x + 0.2 * m + a, hz + 0.1 * H); c.fill(); } c.globalCompositeOperation = 'source-over'; }
    e = art('sets/n_dune'); s = 0.62 * m / 390; h = 1600 * s; k = Math.floor(o.X * 0.26 / h); x = k * h - o.X * 0.26; a = hz + 0.05 * H + vs * 0.26; c.globalAlpha = 1; for (; x < W; x += h, k++) { c.save(); c.translate(x, 0); if (k & 1) { c.translate(h, 0); c.scale(-1, 1); } c.drawImage(e.img, 0, a, h + 1, 260 * s); c.restore(); } a += 260 * s - 1; if (a < H) { c.fillStyle = '#3c1512'; c.fillRect(0, a, W, H - a); }
    c.restore(); return true;
    function row(f, d, sd, fn) { var D = d * m, q = o.X * f, k = Math.floor((q - m) / D), x; for (; k * D - q < W + m; k++) { x = k * D - q + (hv(k * 13 + sd) - 0.5) * 0.36 * D; fn(((k % 97) + 97) % 97, x + 0.4 * W); } }
    function put(id, x, y, h, al, flip) { var e = art(id), w = h * e.w / e.h; if (x + w < 0 || x - w > W) return; c.save(); c.translate(x, y); if (flip) c.scale(-1, 1); c.globalAlpha = al; c.drawImage(e.img, -w / 2, -h * (id === 'sets/h_head' ? 0.88 : 0.98), w, h); c.restore(); }
    function mist(d, al) { var y = hz + d * H, g, x; if (!hazeM) { hazeM = document.createElement('canvas'); hazeM.width = 4; hazeM.height = 256; x = hazeM.getContext('2d'); g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(226,122,52,0)'); g.addColorStop(0.62, 'rgba(226,122,52,1)'); g.addColorStop(1, 'rgba(226,122,52,0)'); x.fillStyle = g; x.fillRect(0, 0, 4, 256); } c.globalAlpha = al; c.drawImage(hazeM, 1, 0, 2, 256, 0, y, W, 0.3 * H); c.globalAlpha = 1; }
  }
  function hazeLight(c, W, H) { if (!art(HAZE[0])) return false; var k = flying(), q = function (v) { return Math.round(v + (255 - v) * 0.7 * k); }; c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = 'rgb(255,' + q(210) + ',' + q(166) + ')'; c.fillRect(0, 0, W, H); c.restore(); return true; }
  // ---- under the road of the flying islands (world 3): torn rock with teeth, roots and falling stones; under the ark's deck its riveted hull with chains
  // o: {id, arca, chunks, wx0, wx1, sx, sy, p, H, depth (x, a, b), interp (pts, x), tone, t, calm, mk, c2d, free}; drawn over the road tiles from 2.4 m below the surface on. false = pictures not there yet
  var HANG = { r: ['u_rock', 'u_tooth0', 'u_tooth1', 'u_tooth2', 'u_root0', 'u_root1'].map(full), h: ['u_hull', 'u_gear'].map(full), dr: ['u_rock', 'u_find0', 'u_find1', 'u_find2', 'u_find3'].map(full), dh: ['u_hull', 'u_find3'].map(full) }, hangC = { key: '', cv: [] };
  function hangKind(def) { return def.sky ? (def.theme === 'arca' ? 'h' : 'r') : def.theme === 'futuro' || def.theme === 'orologio' ? 'dh' : 'dr'; }
  function hangReady(kind) { return HANG[kind].every(function (i) { return !!art(i); }); }
  function hang(c, o) {
    // kind: 'r' rock island, 'h' hull of the ark, 'dr' / 'dh' the deep ground below an ordinary road (rock with buried things / old machine walls): dim, sinks into o.deep
    var ids = HANG[o.kind], deep = o.kind.length > 1, TOP = deep ? 3.4 : o.arca ? 3.2 : 1.1, key = o.id + o.tone, i, e, q, k, n, a, b, xa, xb, x, gy, d, p = o.p, m, z, h, ST = 4, U = 50, P0, any, g0, g1, w, T = [], B = [], v, v2, ph;
    function soft(x) { var j, s = 0, k = 0, y; for (j = -2; j < 3; j++) { y = o.interp(P0, max(a, min(b, x + j * 4))); if (y != null) { s += y; k++; } } return k ? s / k : null; }
    if (!hangReady(o.kind)) return false;
    if (hangC.key !== key) { hangC.cv.forEach(function (v) { o.free(v); }); hangC = { key: key, cv: ids.map(function (id, j) { e = art(id); var s = j ? 0.6 : 0.7, cv = o.mk(e.w * s, e.h * s), y = o.c2d(cv); if (y) { y.imageSmoothingQuality = 'high'; y.fillStyle = o.kind === 'h' || o.kind === 'dh' ? '#45302e' : '#4a3636'; y.fillRect(0, 0, cv.width, cv.height); y.drawImage(e.img, 0, 0, cv.width, cv.height); y.globalCompositeOperation = 'multiply'; y.fillStyle = id === 'sets/u_gear' ? '#ffffff' : o.tone; y.fillRect(0, 0, cv.width, cv.height); if (deep) { y.globalCompositeOperation = 'source-over'; if (j) y.fillStyle = o.deep0; else { v = y.createLinearGradient(0, 0, 0, cv.height); v.addColorStop(0, o.deep0); v.addColorStop(0.25, o.deep0); v.addColorStop(0.62, o.deep1); v.addColorStop(1, o.deep); y.fillStyle = v; } y.fillRect(0, 0, cv.width, cv.height); } y.globalCompositeOperation = 'destination-in'; y.drawImage(e.img, 0, 0, cv.width, cv.height); } cv.uw = e.w; cv.uh = e.h; return cv; }) }; }
    var tex = hangC.cv[0], tw = tex.width / 1200, th = tex.height; if (!th) { hangC.key = ''; return false; }
    if (o.back) {      // a gap between two pieces of road: the far wall of the crevice instead of plain brown (before the tiles)
      if (deep) for (k = 0; k + 1 < o.chunks.length; k++) {
        T = o.chunks[k] && o.chunks[k].pts; B = o.chunks[k + 1] && o.chunks[k + 1].pts; if (!T || !B || !T.length || !B.length) continue; a = T[T.length - 1][0]; b = B[0][0]; if (b - a < 1 || o.sea && b - a > 9 || b < o.wx0 || a > o.wx1) continue;      // a wide gap over water stays open: sea and boats
        gy = o.sy(min(T[T.length - 1][1], B[0][1]) - 1.2); if (gy > o.H) continue; xa = max(o.sx(a) - 0.6 * p, -2); xb = o.sx(b) + 0.6 * p; w = 1200 / U * p * 0.8; h = 900 / U * p * 0.8; x = -((o.wx0 * 0.7 * p) % w + w) % w;
        c.save(); c.beginPath(); c.rect(xa, gy, xb - xa, o.H - gy + 2); c.clip(); for (; x < xb; x += w) if (x + w > xa) c.drawImage(tex, x, gy, w + 1, h); if (gy + h < o.H) { c.fillStyle = o.deep; c.fillRect(xa, gy + h - 1, xb - xa, o.H - gy - h + 3); }
        c.globalAlpha = 0.58; g0 = c.createLinearGradient(0, gy, 0, gy + 5 * p); g0.addColorStop(0, o.clear); g0.addColorStop(1, o.deep); c.fillStyle = g0; c.fillRect(xa, gy, xb - xa, o.H - gy + 2); c.restore();
      }
      return true;
    }
    for (k = 0; k < o.chunks.length; k++) {
      P0 = o.chunks[k] && o.chunks[k].pts; if (!P0 || P0.length < 2) continue; a = P0[0][0]; b = P0[P0.length - 1][0]; if (b < o.wx0 || a > o.wx1) continue; xa = max(a, o.wx0); xb = min(b, o.wx1); n = 0; any = false; T.length = B.length = 0;
      for (x = xa; ; x += 0.6) { if (x > xb) x = xb; gy = o.interp(P0, x); if (gy != null) { d = deep ? 60 : o.depth(x, a, b); T.push(o.sx(x), o.sy(gy - min(TOP, d * 0.5))); B.push(o.sx(x), o.sy(gy - d)); if (T[2 * n + 1] < o.H) any = true; n++; } if (x >= xb) break; }
      if (n < 2 || !any) continue;
      if (deep) {      // torn sides where the ground ends
        gy = o.interp(P0, a); g1 = o.interp(P0, b); if (gy == null || g1 == null) continue; h = Math.ceil(26 / 0.7);
        c.save(); c.beginPath(); c.moveTo(T[0], T[1]); for (i = 1; i < n; i++) c.lineTo(T[2 * i], T[2 * i + 1]); if (xb >= b) for (i = 1; i < h; i++) c.lineTo(o.sx(b + 0.05 + 0.5 * hv(i * 3 + 7) * min(1, i / 3)), o.sy(g1 - TOP - i * 0.7)); c.lineTo(T[2 * n - 2], o.H + 9); c.lineTo(T[0], o.H + 9); if (xa <= a) for (i = h - 1; i > 0; i--) c.lineTo(o.sx(a - 0.05 - 0.5 * hv(i * 3 + 9) * min(1, i / 3)), o.sy(gy - TOP - i * 0.7)); c.closePath(); c.clip(); c.fillStyle = o.deep;
        if (xa <= a || xb >= b) c.fillRect(o.sx(xa) - p, min(T[1], T[2 * n - 1]) + 2.2 * p, (xb - xa + 2) * p, o.H);
        for (m = Math.floor(xa / ST) - 1; m * ST < xb + 1; m++) {
          x = m * ST; g0 = soft(x); g1 = soft(x + ST); if (g0 == null || g1 == null) continue; w = ST * p; i = ((m % 6) + 6) % 6;
          c.save(); c.transform(1, (g0 - g1) / ST, 0, 1, o.sx(x), o.sy(g0 - TOP)); c.drawImage(tex, i * 200 * tw, 0, min(200 * tw + 1, tex.width - i * 200 * tw), th, 0, 0, w + 1, 900 / U * p); c.fillStyle = o.deep; c.fillRect(0, 900 / U * p - 1, w + 1, o.H); c.restore();
        }
        for (m = Math.ceil((xa - 3) / 6.5); m * 6.5 < xb + 3; m++) { v2 = hv(m * 11 + 3); x = m * 6.5 + hv(m) * 3; if (v2 > 0.8 || x < a + 3 || x > b - 3) continue; gy = soft(x); if (gy == null) continue; e = o.sy(gy - TOP - 3 - 6 * hv(m * 5 + 1)); if (e > o.H + 3 * p) continue; q = hangC.cv[1 + Math.floor(hv(m * 7 + 4) * (ids.length - 1.01))]; z = 0.0085 * p * (0.8 + 0.6 * hv(m + 2)); c.save(); c.translate(o.sx(x), e); c.rotate((hv(m + 6) - 0.5) * 1.6); c.globalAlpha = 0.62; c.drawImage(q, -q.uw / 2 * z, -q.uh / 2 * z, q.uw * z, q.uh * z); c.restore(); }
        c.restore(); continue;
      }
      // teeth, roots and chains hang behind the rim
      for (m = Math.ceil((xa - 2) / 2.1); m * 2.1 < xb + 2; m++) {
        x = m * 2.1 + hv(m + 5) * 1.2; if (x < a + 1 || x > b - 1) continue; gy = o.interp(P0, x); if (gy == null) continue; d = o.depth(x, a, b); if (o.sy(gy - d) > o.H + p) continue; v = hv(m * 3 + 1);
        if (o.arca) { if (v > 0.24 || d < 4) continue; q = hangC.cv[1]; z = 0.0125 * p * (0.8 + 0.5 * hv(m + 9)); c.save(); c.translate(o.sx(x), o.sy(gy - d + 0.3)); c.rotate(o.calm ? 0 : Math.sin(o.t * 0.9 + m) * 0.035); c.drawImage(q, -100 * z, 0, 200 * z, 460 * z); c.restore(); continue; }
        if (d < 2.2) continue; if (v < 0.3) { q = hangC.cv[4 + (m & 1)]; z = 0.011 * p * (0.7 + 0.6 * hv(m + 9)); c.save(); c.translate(o.sx(x), o.sy(gy - d + 0.5)); c.transform(1, 0, o.calm ? 0 : Math.sin(o.t * 0.8 + m) * 0.05, 1, 0, 0); c.drawImage(q, -q.uw / 2 * z, 0, q.uw * z, q.uh * z); c.restore(); }
        else { q = hangC.cv[1 + Math.floor(hv(m * 5 + 2) * 2.99)]; z = 0.0105 * p * (0.55 + 0.6 * hv(m + 9)) * min(1, d / 6); c.save(); c.translate(o.sx(x), o.sy(gy - d + 0.9)); if (m & 1) c.scale(-1, 1); c.drawImage(q, -q.uw / 2 * z, 0, q.uw * z, q.uh * z); c.restore(); }
      }
      c.save(); c.beginPath(); c.moveTo(T[0], T[1]); for (i = 1; i < n; i++) c.lineTo(T[2 * i], T[2 * i + 1]); for (i = n - 1; i >= 0; i--) c.lineTo(B[2 * i], B[2 * i + 1]); c.closePath(); c.clip();
      // the wall picture follows the road: strips 4 m wide, sheared from one support to the next
      for (m = Math.floor(xa / ST); m * ST < xb; m++) {
        x = m * ST; g0 = o.interp(P0, max(a, min(b, x))); g1 = o.interp(P0, max(a, min(b, x + ST))); if (g0 == null || g1 == null) continue; w = ST * p; i = ((m % 6) + 6) % 6;
        c.save(); c.transform(1, (g0 - g1) / ST, 0, 1, o.sx(x), o.sy(g0 - TOP)); c.drawImage(tex, i * 200 * tw, 0, min(200 * tw + 1, tex.width - i * 200 * tw), th, 0, 0, w + 1, 900 / U * p); c.fillStyle = o.deep; c.fillRect(0, 900 / U * p - 1, w + 1, 9 * p); c.restore();
      }
      c.restore();
      if (o.arca) for (i = 0; i < 3; i++) { c.lineJoin = 'round'; c.lineWidth = [0.95, 0.6, 0.13][i] * p; c.strokeStyle = ['#1c1114', '#4a2f26', '#b27a50'][i]; z = [0, -0.05, -0.2][i] * p; c.beginPath(); for (m = 0; m < n; m++) c.lineTo(B[2 * m], B[2 * m + 1] + z); c.stroke(); }
      // now and then a stone breaks off
      if (!o.arca && !o.calm) for (m = Math.ceil(xa / 7); m * 7 < xb; m++) { v = hv(m + 31); x = m * 7 + v * 5; if (x < a + 2 || x > b - 2) continue; ph = (o.t / (4 + 4 * v) + v) % 1 * (4 + 4 * v); if (ph > 2.4) continue; gy = o.interp(P0, x); if (gy == null) continue; d = o.depth(x, a, b); for (i = 0; i < 3; i++) { z = (0.09 + 0.16 * hv(m * 7 + i)) * p; h = max(0, ph - i * 0.13); q = o.sy(gy - d - 4.2 * h * h); if (q > o.H + p || h <= 0) continue; e = o.sx(x + (i - 1) * 0.4); v = h * (2 + i) + i; c.globalAlpha = min(1, (2.4 - ph) * 2); c.fillStyle = o.stone; c.beginPath(); for (var u = 0; u < 5; u++) c.lineTo(e + Math.cos(v + u * 1.26) * z * (0.8 + 0.4 * hv(u + i)), q + Math.sin(v + u * 1.26) * z); c.fill(); } c.globalAlpha = 1; }
    }
    return true;
  }
  function ready(def) { var p = place(def), l, i, ok = true; if (!p) return false; l = ids(p, def); for (i = 0; i < l.length; i++) if (!art(l[i])) ok = false; return ok; }
  RB.renderPlaces = { build: build, ready: ready, ship: ship, storm: storm, hang: hang, hangKind: hangKind, hangReady: hangReady, leap: leap, haze: haze, hazeLight: hazeLight, LEAP_DEEP: '#451a12', pictures: function (def) { if (def && def.id === 'serra_robot') return LEAP.concat(HANG.dh); if (def && def.id === 'autostrada_magnetica') return HAZE.concat(HANG.dh); var p = place(def), l = p ? ids(p, def) : []; return def && def.id ? l.concat(HANG[hangKind(def)]) : l; }, has: function (id) { return Object.prototype.hasOwnProperty.call(PL, id); } };
})();
