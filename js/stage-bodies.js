/* stage-bodies.js: RB.stageBodies = painted bodies on joints for the people of the story episodes (owner CASINO; pictures: art-src/body, img/body).
   - has(id, cast)                    true if there is a painted body for this person
   - draw(ctx, A, {kind, calm, back(c), head(c), held(c, shape)}) → true, or false = nothing drawn, the caller draws as before.
       ctx: origin between the feet, 1 unit = 1 stage unit. A = actor of the stage (only read; the springs of the body live in A._sb).
       kind: 'full' (whole figure) | 'medium' (from the hips) | 'close' (head as large as before). back / head: origin between the eyes, 1 unit = 1 head unit.
   - headUp(cast, id, kind)           height of the eyes above the feet in stage units, 0 = no body here
   - headK(cast, id, kind)            size of the head against the old rig (1 = the same)
   - preload(ids) → Promise, pieces(id, cast) → list of picture names
   Units inside: a head is 120 high, a grown-up 6 to 6.4 heads. Everybody is painted looking to the right and mirrored for the left,
   every piece exists with light from both sides (<name>, <name>_m) or is lit along one edge, so the light always comes from the upper left.
   Never throws, loads without a DOM, never keeps an entry of RB.paint.art() over a frame. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis, RB = root.RB = root.RB || {}, api = {};
  var PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, max = Math.max, min = Math.min, KIND = { full: 0.52, medium: 0.68, close: 1 };
  function cl(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }

  // ---- skeletons: T thigh, S shin, foot = height of the ankle, U upper arm, F forearm; hN / hF hip joints, sN / sF shoulders, neck (from the middle of the hips); eyes from the neck. N = near side, F = far side
  var MAN = { T: 172, S: 166, foot: 30, U: 130, F: 110, hN: [-30, -2], hF: [26, -4], sN: [-74, -188], sF: [60, -188], neck: [6, -226], eyes: [13, -90], wide: 1, nw: 20 };
  function sk(o) { var r = {}, k; for (k in MAN) r[k] = MAN[k]; for (k in o) r[k] = o[k]; return r; }
  var BODY = {
    rider: sk({ p: 'rider', T: 188, S: 178, tk: 0.96, hand: 'glove', tails: 1, scarf: 'rider_scarf', col: '#3a2038', rope: 'rider_scarftail' }),
    nonna: sk({ p: 'nonna', hand: 'nonna', skirt: 1, col: '#2c1640', T: 118, S: 128, foot: 26, U: 102, F: 92, sN: [-70, -164], sF: [54, -166], neck: [14, -196], eyes: [16, -68], hN: [-26, 0], hF: [28, -2], stoop: 0.05, nw: 18 }),
    guze: sk({ p: 'guze', col: '#5a4152', hand: 'guze', T: 160, S: 156, U: 126, F: 108, sN: [-92, -194], sF: [76, -194], neck: [4, -226], eyes: [18, -68], hN: [-38, -2], hF: [34, -4], wide: 1.12, nw: 34, nk: 1 })
  };
    // everybody else: one line per person, written by ../art-src/body-sync.js from art-src/body/_who.js
  var WHO = /*WHO*/{
    capitano: { h: 250, S: 1.2, W: 1.2, H: 1.1, T: 200, C: 190, hs: 1.08, tail: 1.1, hand: 'dk', top: '#27405e', sl: 'epaulette', k: 'uniform' },
    corsaro_grande: { h: 250, S: 1.24, W: 1.2, H: 1.1, T: 200, C: 190, hs: 1.08, tail: 1.45, hand: 'black', top: '#4a1c1e', plate: '#3a3038', sl: 'armour', k: 'armour' },
    corsaro: { h: 238, S: 1.14, W: 1.1, H: 1.06, T: 190, C: 182, hand: 'dk', top: '#6a4436', plate: '#6d625c', sl: 'armour', k: 'armour' },
    corsaro2: { h: 218, S: 1.2, W: 1.26, H: 1.16, T: 164, C: 158, hand: 'dk', top: '#8a3a30', sl: 'rolled', by: 'corsaro', k: 'stripes' },
    giovane: { h: 212, S: 0.84, W: 0.8, H: 0.84, T: 178, C: 170, hs: 0.92, hand: 'dk', top: '#a5623c', sl: 'rolled', by: 'corsaro', k: 'shirt' },
    rottame: { h: 250, S: 1.36, W: 1.42, H: 1.26, T: 176, C: 170, hs: 1.22, tail: 0.9, hand: 'black', top: '#7a4f2c', plate: '#9a5a34', sl: 'armour', k: 'armour' },
    cavaliere: { h: 248, S: 1.22, W: 1.04, H: 1.02, T: 204, C: 196, tail: 1.5, hand: 'iron', top: '#2c2a38', plate: '#343a4a', sl: 'armour', k: 'armour' },
    cavaliere_vecchio: { h: 226, S: 1.02, W: 1, H: 1, T: 178, C: 172, stoop: 0.04, hand: 'iron', top: '#7a5550', plate: '#9aa0a6', sl: 'armour', k: 'armour' },
    mila: { h: 206, S: 0.8, W: 0.78, H: 0.92, T: 184, C: 174, hs: 0.86, tail: 1.15, hand: 'tan', top: '#f2c230', sl: 'long', fem: 1, k: 'coat' },
    professore: { h: 220, S: 0.92, W: 0.98, H: 0.96, T: 170, C: 166, stoop: 0.06, tail: 1.05, hand: 'lt', top: '#927a54', sl: 'long', k: 'open' },
    francesco: { h: 226, S: 0.94, W: 0.88, H: 0.9, T: 188, C: 180, tail: 0.9, hand: 'tan', top: '#7a5534', sl: 'long', k: 'open' },
    orologiaio: { h: 238, S: 0.84, W: 0.76, H: 0.82, T: 216, C: 206, hs: 0.96, ey: 80, tail: 1.75, hand: 'white', top: '#48305a', sl: 'long', k: 'open' },
    strega: { h: 222, S: 0.8, W: 0.72, H: 0.88, T: 178, C: 172, hs: 0.86, skirt: 1.5, hand: 'pale', top: '#4a4076', sl: 'wide', fem: 1, k: 'robe' },
    ammiraglio: { h: 246, S: 1.2, W: 1.22, H: 1.12, T: 198, C: 190, tail: 1.6, hand: 'white', bare: 'lt', top: '#22314f', sl: 'epaulette', k: 'uniform' },
    regina: { h: 226, S: 0.84, W: 0.72, H: 0.96, T: 190, C: 182, hs: 0.88, skirt: 1.55, hand: 'black', top: '#8a3420', plate: '#a5532e', sl: 'armour', fem: 1, k: 'dress' },
    melita: { h: 214, S: 0.8, W: 0.74, H: 0.86, T: 184, C: 176, hs: 0.86, skirt: 1.12, hand: 'lt', top: '#4a6a59', sl: 'long', fem: 1, k: 'dress' },
    bambina: { h: 132, S: 0.6, W: 0.64, H: 0.66, T: 92, C: 88, f: 22, hs: 0.68, ey: 66, nw: 15, skirt: 0.62, hand: 'tan', top: '#e0a52e', sl: 'puff', fem: 1, k: 'dress' },
    ragazzo: { h: 178, S: 0.72, W: 0.72, H: 0.74, T: 146, C: 138, f: 26, hs: 0.8, ey: 71, nw: 17, hand: 'tan', top: '#4c8a4a', sl: 'rolled', k: 'shirt' },
    gan: { h: 136, S: 0.62, W: 0.66, H: 0.68, T: 96, C: 92, f: 23, hs: 0.68, ey: 66, nw: 15, hand: 'tan', top: '#9a8a66', sl: 'rolled', k: 'shirt' },
    piccolo: { h: 134, S: 0.64, W: 0.7, H: 0.7, T: 88, C: 86, f: 24, hs: 0.7, ey: 66, nw: 14, hand: 'bot', top: '#6a4aa0', sl: 'metal', by: 'ragazzo', k: 'overalls' },
    pescatore: { h: 222, S: 1.08, W: 1.14, H: 1.08, T: 168, C: 162, hand: 'tan', top: '#e4dcc4', sl: 'rolled', k: 'stripes' },
    frutt: { h: 222, S: 1.08, W: 1.16, H: 1.08, T: 168, C: 162, hand: 'tan', top: '#4f8a3c', sl: 'rolled', by: 'pescatore', k: 'apron' },
    pescivendola: { h: 206, S: 1.02, W: 1.12, H: 1.24, T: 152, C: 148, hs: 0.96, skirt: 1.02, hand: 'tan', top: '#2f7f8c', sl: 'rolled', fem: 1, k: 'apron' },
    madre: { h: 204, S: 0.86, W: 0.86, H: 1.04, T: 160, C: 154, hs: 0.88, skirt: 1.28, hand: 'tan', top: '#8a4432', sl: 'rolled', by: 'nonna', fem: 1, k: 'apron' },
    marinaia: { h: 208, S: 0.86, W: 0.82, H: 0.96, T: 180, C: 170, hs: 0.88, hand: 'dk', top: '#efe8d8', sl: 'rolled', fem: 1, k: 'stripes' },
    gabbiere: { h: 226, S: 0.86, W: 0.8, H: 0.84, T: 200, C: 192, hand: 'tan', top: '#e6e0d2', sl: 'long', k: 'stripes' },
    faro: { h: 226, S: 0.9, W: 0.88, H: 0.88, T: 196, C: 188, tail: 0.95, hand: 'tan', top: '#3f5266', sl: 'long', by: 'gabbiere', k: 'coat' },
    poliziotto: { h: 230, S: 1.02, W: 1, H: 1, T: 188, C: 180, tail: 0.8, hand: 'lt', top: '#28406e', sl: 'epaulette', k: 'uniform' },
    aaron: { h: 226, S: 1.04, W: 1.12, H: 1.04, T: 178, C: 170, hand: 'lt', top: '#e6d23a', sl: 'long', by: 'poliziotto', k: 'coat' },
    custode: { h: 226, S: 0.98, W: 1.02, H: 1, T: 180, C: 172, stoop: 0.03, tail: 1.45, hand: 'lt', top: '#50566c', sl: 'long', by: 'cavaliere_vecchio', k: 'coat' },
    pina: { h: 200, S: 0.92, W: 1, H: 1.12, T: 158, C: 150, hs: 0.9, skirt: 1.1, hand: 'lt', top: '#b5533c', sl: 'long', by: 'nonna', fem: 1, k: 'dress' },
    signora: { h: 206, S: 0.9, W: 0.94, H: 1.06, T: 164, C: 156, hs: 0.88, skirt: 1.24, hand: 'tan', top: '#b7a4c8', sl: 'long', by: 'pescivendola', fem: 1, k: 'dress' },
    cameriere: { h: 226, S: 0.92, W: 0.86, H: 0.88, T: 188, C: 180, hand: 'tan', top: '#e8dfca', sl: 'rolled', by: 'ragazzo', k: 'apron' },
    attesa: { h: 218, S: 1.02, W: 1.06, H: 1.02, T: 166, C: 160, stoop: 0.05, tail: 1.2, hand: 'tan', top: '#66644e', sl: 'long', by: 'pescatore', k: 'coat' },
    ospite: { h: 244, S: 1.18, W: 1.16, H: 1.06, T: 196, C: 186, tail: 1.45, hand: 'dk', top: '#5a4c40', sl: 'long', by: 'corsaro_grande', k: 'coat' },
    soldato: { h: 210, S: 0.92, W: 0.9, H: 0.9, T: 168, C: 160, tail: 0.75, hand: 'lt', top: '#b8322a', sl: 'long', by: 'cavaliere_vecchio', k: 'uniform' },
    sergente: { h: 234, S: 1.18, W: 1.26, H: 1.12, T: 172, C: 166, tail: 0.8, hand: 'lt', top: '#8f1f1a', sl: 'epaulette', by: 'cavaliere_vecchio', k: 'uniform' },
    guardia: { h: 236, S: 1.12, W: 1.08, H: 1.04, T: 190, C: 182, tail: 0.75, hand: 'dk', top: '#3a4660', sl: 'epaulette', by: 'corsaro', k: 'uniform' },
    treno: { h: 236, S: 1.02, W: 1.04, H: 1, T: 190, C: 182, tail: 1.1, hand: 'ghost', top: '#35565c', sl: 'epaulette', k: 'uniform' },
    gigante: { h: 306, S: 1.62, W: 1.5, H: 1.4, T: 214, C: 200, f: 44, hs: 1.75, ey: 88, nw: 40, skirt: 0.95, hand: 'stone', top: '#9a8866', sl: 'rolled', k: 'robe' },
    elefante: { h: 270, S: 1.5, W: 1.52, H: 1.4, T: 164, C: 158, f: 40, hs: 1.4, ey: 82, nw: 36, hand: 'stone', top: '#6a5b4e', plate: '#8d7c6c', sl: 'armour', k: 'armour' },
    guida: { h: 216, S: 0.86, W: 0.8, H: 0.84, T: 182, C: 174, hand: 'bot', top: '#4a4f94', sl: 'long', by: 'professore', k: 'uniform' },
    giardiniere: { h: 222, S: 0.92, W: 0.88, H: 0.9, T: 186, C: 176, hand: 'bot', top: '#5f7446', sl: 'metal', by: 'pescatore', k: 'overalls' },
    passante: { h: 212, S: 0.84, W: 0.8, H: 0.92, T: 184, C: 176, hs: 0.88, tail: 1.35, hand: 'tan', top: '#3f7f9a', sl: 'long', by: 'marinaia', fem: 1, k: 'coat' },
    passante2: { h: 226, S: 0.88, W: 0.84, H: 0.86, T: 196, C: 188, tail: 1.2, hand: 'tan', top: '#5a4a8a', sl: 'long', by: 'gabbiere', k: 'coat' }
  }/*END*/;
  var BY = { coat: 'ospite', uniform: 'poliziotto', armor: 'corsaro', robe: 'gigante', dress: 'pina', stripes: 'pescatore', shirt: 'ragazzo', overalls: 'giardiniere', apron: 'frutt' }, made = {};
  function near(a, b) { a = parseInt(String(a).slice(1), 16); b = parseInt(String(b).slice(1), 16); return abs((a >> 16 & 255) - (b >> 16 & 255)) + abs((a >> 8 & 255) - (b >> 8 & 255)) + abs((a & 255) - (b & 255)) < 90; }
  function build(id) {
    var w = WHO[id], h, S, H, o; if (made[id]) return made[id]; if (BODY[id]) return (made[id] = BODY[id]); if (!w) return null; h = w.h / 226; S = w.S; H = w.H;
    o = { p: id, hand: 'hand' + w.hand, bare: w.bare && 'hand' + w.bare, T: w.T, S: w.C, foot: w.f || 30, U: 0.575 * w.h, F: 0.487 * w.h, sN: [-74 * S, -188 * h], sF: [60 * S, -188 * h], neck: [6, -w.h], eyes: [14, -(w.ey || 72)], hN: [-30 * H, -2], hF: [26 * H, -4], wide: 0.7 + 0.3 * H, nw: w.nw || 20 * (0.6 + 0.4 * S), stoop: w.stoop, hs: w.hs || 1, tails: w.tail ? 1 : 0, tk: 1, skirt: w.skirt || w.k === 'apron' ? 1 : 0, top: w.top, pl: w.plate, by: w.by, skin: /rolled|puff|metal/.test(w.sl) ? 1 : 0, nk: w.nw > 30 ? 1 : 0 };
    o.apron = w.k === 'apron'; o.sb = o.apron && w.fem; o.long = !!(w.skirt && w.skirt >= 0.9 && w.k !== 'apron'); o.th = !w.skirt || w.skirt < 0.8 || w.k === 'robe'; return (made[id] = o);
  }
  BODY.rider.top = '#7a5a38'; BODY.nonna.top = '#6a4478'; BODY.guze.top = '#3f6f8f'; BODY.nonna.th = false; BODY.nonna.sb = 1;
  function spec(id, cast) {                                       // the person, or the one this person is made from, or somebody with the same kind of clothes
    var f = cast || {}, b = build(id); if (f.rig) return null; if (!b && f.base === 'ragazzo' && num(f.tall, 1) < 0.75) return build('gan'); if (!b && f.base === 'cavaliere_vecchio' && f.outfit === 'uniform') return build('soldato'); if (b && b.by && f.base && f.base !== b.by && f.base !== id && build(f.base)) b = build(f.base); if (!b && f.base) b = build(f.base); if (!b && f.outfit) b = build(f.fem && f.outfit === 'coat' ? 'mila' : (f.age === 0 ? (f.fem ? 'bambina' : 'gan') : (f.fem && f.outfit === 'apron' ? 'pescivendola' : BY[f.outfit]))); return b;
  }
  function colour(b, f, id) { return f && f.top && b.top && !(b.by && b.p === id) && !near(f.top, b.top) && !(b.pl && near(f.top, b.pl)) ? f.top : null; }

  // ---- poses, for a person who looks to the right. n / f = near and far arm: [x, y of the wrist from the shoulder, hand, layer 0 behind the body 1 in front 2 in front of the face, elbow side, angle of the hand (absolute) or null]
  // arm length counts as 240; w: which leg carries (n | f), tilt of the pelvis, chest = lean of the upper body, spread of the feet, head = tilt
  var REST_N = [-16, 222, 'rest', 1, 1, 1.45], REST_F = [20, 222, 'rest', 0, 1, 1.3];
  var P = {
    idle: { n: REST_N, f: REST_F },
    point: { n: [-22, 196, 'fist', 1, 1, 1.5], f: [226, -22, 'point', 1, 1, -0.06, 1], chest: 0.05, w: 'f' },
    reach: { n: [192, 46, 'open', 1, 1, -0.02], f: [196, 6, 'open', 0, 1, -0.22], chest: 0.13, w: 'f', step: 1 },
    hips: { n: [22, 142, 'fist', 1, 1, 0.9], f: [0, 144, 'fist', 0, -1, 2.2], chest: -0.03, w: 'n', wide: 1 },
    hold: { n: [164, 82, 'cup', 1, 1, -0.2], f: [112, 62, 'cup', 1, 1, -0.3, 1], chest: 0.02 },
    salute: { n: REST_N, f: [70, -118, 'open', 2, 1, -2.72], chest: -0.05, straight: 1 },
    strap: { n: [66, 20, 'fist', 1, 1, -0.9], f: REST_F, w: 'n' },
    heart: { n: [104, 44, 'open', 1, 1, -0.35], f: REST_F, chest: 0.03, head: 0.04 },
    behind: { n: [34, 150, 'none', 0, 1, 0.6], f: [-50, 152, 'none', 0, -1, 2.4], chest: -0.05, straight: 1 },
    spoon: { n: [20, 140, 'fist', 1, 1, 0.9], f: [104, -34, 'spoon', 1, 1, -0.9, 1], w: 'n' },
    letter: { n: [128, 86, 'paper', 1, 1, -0.4], f: [52, 98, 'cup', 1, 1, -0.6], chest: 0.05, head: 0.05 },
    phone: { n: [50, -76, 'phone', 2, 1, -1.35, 0, 0.55, [-32, 14]], f: [26, 204, 'rest', 0, 1, 1.2], head: -0.05 },
    up: { n: [-64, -212, 'open', 1, -1, -1.75], f: [74, -212, 'open', 1, 1, -1.35, 1], chest: -0.05, bounce: 1, wide: 1 },
    wave: { n: REST_N, f: [92, -134, 'open', 1, 1, -1.35, 1], wave: 1 },
    crossed: { n: [104, 78, 'rest', 1, 1, -0.25], f: [-92, 92, 'none', 1, -1, 2.9], chest: -0.05, w: 'n' },
    think: { n: [104, -40, 'fist', 2, 1, -0.95, 0, 0.86, [12, 82]], f: [-70, 118, 'rest', 1, -1, 2.95], chest: 0.05, head: 0.05 },
    facepalm: { n: REST_N, f: [30, -84, 'open', 2, 1, -2.5], chest: 0.08 },
    pray: { n: [118, 20, 'open', 1, 1, -1.1], f: [-8, 22, 'open', 1, 1, -1.35], chest: 0.05 },
    shrug: { n: [-62, 78, 'open', 1, 1, 2.75], f: [112, 78, 'open', 1, -1, 0.05, 1], sh: 1, wide: 1 },
    fist: { n: [-18, 196, 'fist', 1, 1, 1.4], f: [74, -70, 'fist', 1, 1, -1.2, 1], pump: 1, w: 'f', wide: 1 },
    wrench: { n: [-14, 200, 'fist', 1, 1, 1.4], f: [104, 28, 'wrench', 1, 1, -0.5, 1], w: 'f' },
    mug: { n: REST_N, f: [52, 46, 'mug', 1, 1, -0.3], work: 0.4 },
    stir: { n: [132, 114, 'bowl', 1, 1, -0.1], f: [46, 40, 'stick', 1, 1, 0.7], work: 1, chest: 0.04 },
    fix: { n: [128, 92, 'part', 1, 1, -0.2], f: [40, 66, 'wrench', 1, 1, 1.9], work: 0.8, chest: 0.09 },
    wipe: { n: [124, 78, 'goggles', 1, 1, -0.3], f: [30, 72, 'rag', 1, 1, 2.2], work: 1, chest: 0.05 },
    rag: { n: [120, 96, 'rag', 1, 1, -0.1], f: [70, 104, 'fist', 1, 1, 0.5], work: 0.8 },
    scared: { n: [70, 0, 'open', 2, 1, -1.1], f: [100, -46, 'open', 1, 1, -1.2, 1], chest: -0.1, crouch: 14, wide: 1, step: -1 },
    sit: { n: [104, 160, 'rest', 1, 1, 0.5], f: [34, 158, 'rest', 1, -1, 0.7], chest: 0.05, sit: 1 },
    lie: { n: [60, 170, 'rest', 1, 1, 0.9], f: [20, 210, 'rest', 0, 1, 1.4], lie: 1 }
  };
  var HOLDS = { spoon: 'fist', wrench: 'fist', phone: 'fist', paper: 'cup', mug: 'fist', bowl: 'cup', stick: 'fist', part: 'cup', goggles: 'cup', rag: 'fist' };

  var HELD = { spoon: [0.22, 1], paper: [-0.1, 1.15], phone: [-0.32, 1], mug: [0, 1.05], wrench: [0.3, 1] };                      // painted ones; the others come from the stage

  // ---- pictures
  var DYE = null, DYES = null;                                                 // a colour of the day (another coat in one episode)
  function pic(c, id, far) {
    if (DYE && DYES.test(id) && RB.paint.drawArt && RB.paint.drawArt(c, 'body/' + id, 0, 0, { scale: 1, up: false, tint: DYE, tintA: 0.62 })) return true;
    if (far && RB.paint && RB.paint.drawArt && RB.paint.drawArt(c, 'body/' + id, 0, 0, { scale: 1, up: false, tint: '#241038', tintA: 0.32 })) return true;                                  // the far side of the body lies in shadow
    var a = RB.paint && RB.paint.art && RB.paint.art('body/' + id); if (!a || !a.ready || !a.img) return false;
    c.drawImage(a.img, -a.px, -a.py, a.w, a.h); return true;
  }
  function ready(id) { var a = RB.paint && RB.paint.art && RB.paint.art('body/' + id); return !!(a && a.ready); }
  function pieces(b, all) {                                       // what the body needs; all: with its back, its hands and the things it may hold
    var p = b.p, o = [p + '_uarm', p + '_farm', p + '_shin', p + '_foot', p + '_foot_m', p + '_torso', p + '_torso_m'], h; if (b.th !== false) o.push(p + '_thigh'); if (b.skirt) o.push(p + '_skirt', p + '_skirt_m');
    if (b.tails) o.push(p + '_tailn', p + '_tailn_m', p + '_tailf', p + '_tailf_m', p + '_tailb', p + '_tailb_m'); if (b.scarf) o.push(b.scarf, b.scarf + '_m', b.rope); o.push(b.hand + '_rest', b.hand + '_fist');
    if (all) { ['open', 'point', 'cup'].forEach(function (k) { o.push(b.hand + '_' + k); }); if (b.bare) ['rest', 'fist', 'open', 'point', 'cup'].forEach(function (k) { o.push(b.bare + '_' + k); }); o.push(p + '_back', p + '_back_m'); if (b.sb) o.push(p + '_skirtb', p + '_skirtb_m'); for (h in HELD) o.push('held_' + h); } return o;
  }
  api.names = function () { var o = [], i; for (i in BODY) o.push(i); for (i in WHO) o.push(i); return o; };
  api.pieces = function (id, cast) { var b = spec(id, cast), k = b ? null : beastOf(id, cast); return b ? pieces(b, true).map(function (n) { return 'body/' + n; }) : (k ? beastPieces(k) : []); };
  api.has = function (id, cast) { return !!spec(id, cast); };
  api.preload = function (ids) { var l = []; [].concat(ids || []).forEach(function (i) { l = l.concat(api.pieces(i.id || i, i)); }); try { return l.length && RB.paint && RB.paint.preload ? RB.paint.preload(l) : Promise.resolve(); } catch (e) { return Promise.resolve(); } };
  function sitH(b) { return b.S + b.foot - 6; }
  function hipH(b) { return (b.T + b.S) * 0.994 + b.foot; }
  api.headUp = function (cast, id, kind) { var b = spec(id || (cast && cast.id), cast); return b ? (hipH(b) - b.neck[1] - b.eyes[1]) * (KIND[kind] || 1) : 0; };
  api.headK = function (cast, id, kind) { return spec(id || (cast && cast.id), cast) ? KIND[kind] || 1 : 1; };

  // ---- springs
  function aims(b, q, A) {                                        // everything that moves softly from pose to pose, as one list of numbers
    var K = (b.U + b.F) / 240, w = q.w || (A.id && A.id.length % 2 ? 'n' : 'f'), n = w === 'n' ? 1 : -1, st = q.straight, wd = (q.wide ? 1.5 : 1) * (b.wide || 1), sp = num(q.step, 0);
    return [q.n[0] * K, q.n[1] * K, q.f[0] * K, q.f[1] * K, num(q.n[5], 9), num(q.f[5], 9),
      (st ? 0 : -22 * n) + sp * 10, st ? 0 : 0.1 * n, num(q.chest, 0) + (b.stoop || 0) - (st ? 0 : 0.055 * n),                  // 6 hip to the carrying leg, 7 pelvis, 8 chest
      (-34 - (n < 0 && !st ? 20 : 0)) * wd + (sp < 0 ? -26 : 0) - (sp > 0 ? 34 : 0) + (st ? 10 : 0), 42 * wd + (sp > 0 ? 34 : 0) - (st ? 12 : 0) + (n > 0 && !st ? 30 : 0),                                    // 9 near foot, 10 far foot
      num(q.head, 0), num(q.crouch, 0) + (st ? 0 : 1) + abs(sp) * 8, q.sh ? 1 : 0, num(q.n[4], 1), num(q.f[4], 1)];
  }
  function step(A, b, q, calm) {
    var s = A._sb, g = aims(b, q, A), i, t = num(A.t, 0); if (!s || s.b !== b) { s = A._sb = { b: b, t: t, v: g.slice(), d: g.map(function () { return 0; }), side: num(A.bt, 0) < 0 ? -1 : 1, tl: 0, tv: 0, x: A.x, fl: {} }; s.k = s.side; return s; }
    var dt = cl(t - s.t, 0, 0.05), hard = t < s.t || (A.hlv && A.hrv && !A.hlv[0] && !A.hlv[1] && !A.hrv[0] && !A.hrv[1] && s.pose !== A.pose); s.t = t; s.pose = A.pose;
    if (A.frozen) return s;
    if (abs(num(A.bt, 0)) > 0.1) s.side = A.bt < 0 ? -1 : 1; if (hard) { s.v = g.slice(); s.d = g.map(function () { return 0; }); s.k = s.side; } else {
      var n = max(1, Math.ceil(dt / 0.017)), h = dt / n; for (var m = 0; m < n; m++) for (i = 0; i < g.length; i++) { var body = i > 5 && i !== 13, st = i > 13 ? 60 : (body ? 70 : 105), dm = i > 13 ? 15 : (body ? 14.5 : 15.5); s.d[i] += ((g[i] - s.v[i]) * st - s.d[i] * dm) * h; s.v[i] += s.d[i] * h; }
      s.k += cl(s.side - s.k, -dt * 9, dt * 9);
    }
    var vx = dt > 0 ? cl((num(A.x, 0) - num(s.x, 0)) / dt / max(0.2, num(A.s, 1)), -900, 900) : 0; s.x = A.x; if (!calm) { s.tv += ((-vx * 0.00042 * s.side - s.d[6] * 0.0016 - s.tl) * 60 - s.tv * 7) * dt; s.tl = cl(s.tl + s.tv * dt, -0.35, 0.35); } else s.tl = s.tv = 0;
    return s;
  }
  // elbow or knee from two lengths; e = side
  function joint(x0, y0, x1, y1, U, F, e) { var dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy) || 1, m = (U + F) * 0.998; if (d > m) { x1 = x0 + dx / d * m; y1 = y0 + dy / d * m; d = m; } if (d < abs(U - F) + 6) d = abs(U - F) + 6; var a = Math.atan2(dy, dx), q = Math.acos(cl((U * U + d * d - F * F) / (2 * U * d), -1, 1)) * e; return { x: x0 + cos(a + q) * U, y: y0 + sin(a + q) * U, x1: x1, y1: y1 }; }
  // a limb: painted along +x with its lit side at -y; mirrored so that this side looks to the light (with a little inertia at the border)
  function limb(c, s, key, id, x, y, a, d, k) { var l = -0.6 * d * sin(a) + 0.8 * cos(a), f = s.fl[key]; if (f == null || abs(l) > 0.12) f = s.fl[key] = l < 0 ? -1 : 1; c.save(); c.translate(x, y); c.rotate(a); c.scale(k || 1, f); pic(c, id, key.charAt(0) === 'f'); c.restore(); }

  /* resting parts as one picture. slot: 'lo' = below the hips, 'up' = the whole body without head and scarf; now: numbers in units, painted again when one of them has moved by half a pixel */
  function rest(slot, c, s, b, paint, now, key, still, hx, hy, sk) {
    if (!still || c === DRY || typeof document === 'undefined' || !c.getTransform || api.live) { s[slot] = null; return false; }
    var L = s[slot], T = c.getTransform(), z = Math.sqrt(abs(T.a * T.d - T.b * T.c)) * 1.15, i, a, g, G = s.g, x0 = -190, x1 = 190, y0 = hy - 60, y1 = 24, old = !L || L.key !== key || L.z / z > 1.3 || z / L.z > 1.12, vis = abs(T.b) < 1e-4 && T.d > 0 && c.canvas ? (c.canvas.height - T.f) / T.d : 1e9;
    if (!z || !isFinite(z)) return false; if (L && L.cut < 1e8 && vis > L.cut) old = true; if (!old) for (i = 0; i < now.length; i++) if (abs(L.now[i] - now[i]) > cl(0.5 / z, 0.3, 0.8)) { old = true; break; }
    if (old) {
      function box(x, y, r) { x0 = min(x0, x - r); x1 = max(x1, x + r); y0 = min(y0, y - r); y1 = max(y1, y + r); }
      function art(n, y, r) { a = RB.paint.art('body/' + b.p + n); if (a && a.ready) { box(hx - a.px, y - a.py, r); box(hx - a.px + a.w, y - a.py + a.h, r); } }
      if (sk) x1 = 420; if (b.tails) { art('_tailb', hy - 28, 20); art('_tailf', hy - 28, 20); art('_tailn', hy - 28, 20); } if (b.skirt) { art('_skirt', hy - 28, 20); if (b.sb) art('_skirtb', hy - 28, 20); }
      if (slot === 'up') { if (!G || !G.k || !G.ne || !G.fe) return false; art('_torso', hy, 34); art('_back', hy, 34); box(hx + b.sN[0], hy + b.sN[1], 84); box(hx + b.sF[0], hy + b.sF[1], 84); box(G.ne[0], G.ne[1], 74); box(G.fe[0], G.fe[1], 74); box(G.n[0], G.n[1], 120); box(G.f[0], G.f[1], 120); }
      var cut = 1e9; if (vis + 40 < y1) { cut = max(vis + 40, y0 + 60); y1 = cut; }          // nothing is painted below the edge of the picture
      var w = Math.ceil((x1 - x0) * z), h = Math.ceil((y1 - y0) * z); if (w > 1500 || h > 1500 || w * h > 1.4e6) { s[slot] = null; return false; }
      if (!L) L = s[slot] = { cv: document.createElement('canvas') }; if (L.cv.width < w || L.cv.height < h || L.cv.width > w * 1.5) { L.cv.width = w; L.cv.height = h; } g = L.cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, L.cv.width, L.cv.height); g.setTransform(z, 0, 0, z, -x0 * z, -y0 * z); paint(g);
      L.key = key; L.z = z; L.cut = cut; L.now = now; L.x = x0; L.y = y0; L.w = w; L.h = h; api.redone = (api.redone || 0) + 1;
    }
    c.drawImage(L.cv, 0, 0, L.w, L.h, L.x, L.y, L.w / L.z, L.h / L.z); return true;
  }
  api.draw = function (c, A, o) {
    var id = A && A.id, b = spec(id, A && A.c), q, s, k, d; o = o || {}; var bk = !!(A && (A.behind || (A.c && A.c.behind))); if (!b || !RB.paint) return false; if (!ready(b.p + '_torso')) { api.preload([{ id: id, base: A.c && A.c.base, outfit: A.c && A.c.outfit, fem: A.c && A.c.fem, age: A.c && A.c.age, tall: A.c && A.c.tall }]); return false; } if (bk && !(ready(b.p + '_back') && ready(b.p + '_back_m'))) return false; DYE = colour(b, A.c, id); DYES = b.p === 'rider' ? /^rider/ : (b.skin || b.p === 'nonna' || b.p === 'guze' ? /_(torso|back|uarm|tail.)(_m)?$/ : /_(torso|back|uarm|farm|tail.)(_m)?$/);
    var l = pieces(b), i; for (i = 0; i < l.length; i++) if (!ready(l[i])) return false;
    q = P[A.pose] || P.idle; k = KIND[o.kind] || KIND.full; if (q.lie) k = min(k, 332 * num(A.c && A.c.tall, 1) / (hipH(b) - b.neck[1] - b.eyes[1] + 60)); s = step(A, b, q, o.calm); d = s.side; var v = s.v, t = num(A.t, 0), p = A.p || {}, calm = o.calm || A.frozen, m = d < 0 ? '_m' : '', H = hipH(b);
    c.save(); try {
      c.scale(k, k); var tk = cl(abs(s.k), 0.35, 1); c.scale(d * tk, 1);
      var br = calm ? 0 : sin(t * 1.9), sway = calm ? 0 : sin(t * 0.83) * 1.6, laugh = A.expr === 'laugh' ? abs(sin(t * 11)) * 7 : (A.expr === 'cry' ? abs(sin(t * 7)) * 3 : 0), walk = num(A.walk, 0) > 0 ? sin(t * 9) : 0, wc = num(A.walk, 0) > 0 ? cos(t * 9) : 0;
      var hx = v[6] + sway, sk = q.lie ? 0 : num(A.sitK, q.sit ? 1 : 0), hy = -lerp(H, sitH(b), sk) + v[12] + br * 0.8 + laugh * 0.3 + (walk ? abs(walk) * 5 : 0), pt = v[7], ch = v[8] + num(p.hx, 0) * 0.004 * d * d + (A.talk > 0 && !calm ? sin(t * 3.1) * 0.008 : 0);
      function at(z) { var ca = cos(ch), sa = sin(ch); return [hx + z[0] * ca - z[1] * sa, hy + z[0] * sa + z[1] * ca]; }
      // ---- legs
      function leg(z, fx, near) {
        var pc = cos(pt), ps = sin(pt), jx = hx + z[0] * pc - z[1] * ps, jy = hy + z[0] * ps + z[1] * pc, lift = 0, w = near ? walk : -walk, wv = near ? wc : -wc; if (walk) { fx = (near ? -10 : 16) + w * 62; lift = max(0, wv) * 26; } else lift = min(16, abs(s.d[near ? 9 : 10]) * 0.05);
        if (b.skirt && !walk && (b.th === false || b.long)) fx = lerp(jx, fx, 0.4); else if (b.long) fx = lerp(jx, fx, 0.5); if (sk) fx += sk * b.T * (near ? 0.74 : 0.86); var ay = -b.foot - lift, e = joint(jx, jy, fx, ay, b.T, b.S, -1), a1 = Math.atan2(e.y - jy, e.x - jx), a2 = Math.atan2(e.y1 - e.y, e.x1 - e.x);
        limb(c, s, near ? 'n2' : 'f2', b.p + '_shin', e.x, e.y, a2, d); c.save(); c.translate(e.x1, e.y1); c.rotate((a2 - PI / 2) * 0.12 + (lift > 2 && walk ? 0.3 : 0)); c.scale(bk ? 0.6 : (near ? 0.8 : 1), 1); pic(c, b.p + '_foot' + m, !near); c.restore(); if (b.th !== false) limb(c, s, near ? 'n1' : 'f1', b.p + '_thigh', jx, jy, a1, d);
      }
      // ---- arms
      function arm(near, layer) {
        var z = near ? q.n : q.f, sj = at(near ? b.sN : b.sF), j = near ? 0 : 2, x, y, e, a1, a2, h, ha, fu, up = layer === -1; if (up ? !z[6] : z[3] !== layer) return; if (z[3] && z[0] > 60 && z[1] > 20) sj[1] += 10; sj[1] -= num(p.sh, 0) * 7 + v[13] * 14 + br * 1.4 + laugh * 0.5;
        x = sj[0] + v[j]; y = sj[1] + v[j + 1]; if (z[1] < -120 && o.kind && o.kind !== 'full') y += 46; if (z[8]) { var hq = headSpot(), hw = b.hs || 1; h = near ? v[4] : v[5]; x = hq[0] + z[8][0] - cos(h) * 34 * hw; y = hq[1] + z[8][1] - sin(h) * 34 * hw; } if (!calm) { if (q.wave && !near) { x += sin(t * 9) * 24; } if (q.bounce) y += sin(t * 9 + (near ? 0 : 1)) * 10; if (q.pump && !near) y += sin(t * 8) * 12; if (q.work && !near) { var wk = num(A.work, t) * 5.2; x += sin(wk) * 13 * q.work; y += cos(wk) * 8 * q.work; } else if (A.talk > 0) y += sin(t * 6.5 + (near ? 2 : 0)) * (near ? 4 : 9); if (walk && z[1] > 150) x += (near ? -1 : 1) * walk * 34; y += br * 1.5; }
        fu = z[7] || 1, e = joint(sj[0], sj[1], x, y, b.U * fu, b.F, v[near ? 14 : 15] > 0 ? 1 : -1); a1 = Math.atan2(e.y - sj[1], e.x - sj[0]); a2 = Math.atan2(e.y1 - e.y, e.x1 - e.x); ha = a2 + cl(turn(v[near ? 4 : 5] - a2), -1.1, 1.1) * 0.85; if (q.wave && !near && !calm) ha += sin(t * 9) * 0.25;
        if (up || !z[6]) limb(c, s, near ? 'na' : 'fa', b.p + '_uarm', sj[0], sj[1], a1, d, fu); (s.g = s.g || {})[near ? 'ne' : 'fe'] = [e.x, e.y]; s.g[near ? 'n' : 'f'] = [e.x1 + cos(ha) * 34 * (b.hs || 1), e.y1 + sin(ha) * 34 * (b.hs || 1)]; if (up) return; h = z[2];
        if (h !== 'none') { c.save(); c.translate(e.x1, e.y1); if (HELD[h] && ready('held_' + h)) { c.save(); c.translate(cos(ha) * 34, sin(ha) * 34); c.rotate(HELD[h][0]); if (d < 0 && h !== 'spoon' && h !== 'wrench') c.scale(-1, 1); c.scale(HELD[h][1], HELD[h][1]); pic(c, 'held_' + h); c.restore(); } else if (HOLDS[h] && o.held) { c.save(); c.translate(cos(ha) * 26, sin(ha) * 26); c.scale(d * 2.1 * 0.62, 2.1 * 0.62); try { o.held(c, h); } catch (er) { } c.restore(); } c.rotate(ha); var hk = b.hs || 1, hb = b.bare && A.c && A.c.bareHand && (A.c.bareHand === 'r') === (near === d > 0) ? b.bare : b.hand; c.scale(hk, cos(ha) < -0.2 ? -hk : hk); pic(c, hb + '_' + (HOLDS[h] || h), !near && layer === 0); c.restore(); }
        limb(c, s, near ? 'nb' : 'fb', b.p + '_farm', e.x, e.y, a2, d);
      }
      function turn(a) { while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; return a; }
      function tail(n, lag, x, y) { c.save(); c.translate(hx + (x || 0), hy - 28 + (y || 0)); c.rotate(pt * 0.8 + s.tl * lag + (calm ? 0 : sin(t * 1.7 + lag * 3) * 0.008)); if (b.tk) c.scale(1, b.tk); if (sk) { if (n.slice(0, 6) === '_skirt') c.transform(1, 0, 0.5 * sk, 1 - 0.3 * sk, 0, 0); else c.scale(1, 1 - 0.55 * sk); } pic(c, b.p + n + m); c.restore(); }
      function headSpot() { var n = at(b.neck), e = b.eyes; return [n[0] + e[0] + num(p.hx, 0) * 0.9 + ch * 40, n[1] + e[1] + num(p.hy, 0) * 1.1 + (A.talk > 0 && !calm ? sin(t * 8.5) * 1.6 : 0) + laugh * 0.8 - br * 1.2]; }
      function atHead(fn) { if (!fn) return; var h = headSpot(); c.save(); c.translate(h[0], h[1]); c.scale(d, 1); c.translate(0, 45); c.rotate(cl(v[11] + ch * 0.5, -0.06, 0.06) * d); c.translate(0, -45); try { fn(c); } catch (e) { } c.restore(); }
      atHead(o.back);
      // everything below the hips
      function below(c0) { var c1 = c; c = c0; try {
        if (b.tails) tail('_tailb', 1.3);
        leg(b.hF, v[10], false); leg(b.hN, v[9], true);
        if (b.skirt && !(bk && b.apron && !b.sb)) { tail(bk && b.sb && ready(b.p + '_skirtb' + m) ? '_skirtb' : '_skirt', 0.7); } if (b.tails) { tail('_tailf', 1); tail('_tailn', 0.8); }
      } finally { c = c1; } }
      // ---- the whole body under the head; near the end of a movement and while nobody speaks it is one picture
      var hs = headSpot(), nk = at(b.neck), F = A.fa && A.fa.F, nw = b.nk ? b.nw : 24 * num(F && F.neck, b.nw / 24), tx = hs[0] - 9; 
      function trunk(c0) { var c1 = c; c = c0; try {
        arm(true, 0); arm(false, 0); arm(false, -1); if (bk) { arm(false, 1); arm(true, 1); arm(false, 2); arm(true, 2); }
        if (whole || !rest('lo', c, s, b, below, now, key, low, hx, hy, sk)) below(c);
        if (b.col) pl(c, [nk[0] - 42, nk[1] + 4, nk[0] - 18, nk[1] - 14, nk[0] + 26, nk[1] - 14, nk[0] + 46, nk[1] + 4, nk[0] + 24, nk[1] + 24, nk[0] - 18, nk[1] + 24], b.col); neck(c, tx, hs[1] + 27, nk[0], nk[1] + 14, nw, (A.c && A.c.skin) || '#c98d63', d);
        c.save(); c.translate(hx, hy); c.rotate(ch); c.scale(1 + br * 0.004, 1 + br * 0.006 + num(p.sh, 0) * 0.006); pic(c, b.p + (bk ? '_back' : '_torso') + m); c.restore();
        if (!bk && !b.scarf) { arm(false, 1); arm(true, 1); }
      } finally { c = c1; } }
      var now = [hx, hy, pt * 220, v[9], v[10], calm ? 0 : sin(t * 1.7 + 3) * 2.4], key = m + (bk ? 'b' : '') + b.p + (DYE || '') + '|' + (o.kind || '') + '|' + A.pose, whole = false,
        low = !walk && tk === 1 && (sk === 0 || sk === 1) && abs(s.tl) < 0.004 && abs(s.tv) < 0.03 && abs(s.d[6]) + abs(s.d[9]) * 0.5 + abs(s.d[10]) * 0.5 + abs(s.d[12]) + abs(s.d[7]) * 90 < 9 && !laugh, up = low && !(A.talk > 0) && (calm || !(q.wave || q.bounce || q.pump || q.work)), sp = 0;
      if (up) { for (var si = 0; si < 6; si++) sp += abs(s.d[si]) * (si > 3 ? 40 : 1); up = sp + abs(s.d[8]) * 180 + abs(s.d[14]) * 90 + abs(s.d[15]) * 90 < 12; }
      whole = up; if (up) { s.lo = null; up = rest('up', c, s, b, trunk, now.concat([br * (b.scarf ? 0.9 : 2.6), ch * 200, v[0], v[1], v[2], v[3], v[13] * 14, num(p.sh, 0) * 7, num(p.hx, 0) * 0.9, num(p.hy, 0)]), key, true, hx, hy, sk); } else s.up = null;
      if (!up) { whole = false; trunk(c); }
      if (b.scarf) { if (A.rope) ribbon(c, b.rope, A.rope, nk[0] - 26, nk[1] + 6, d, calm); }
      if (!bk && b.scarf) { arm(false, 1); arm(true, 1); }
      if (b.scarf) { c.save(); c.translate(nk[0], nk[1] - 6); c.rotate(ch * 0.6); pic(c, b.scarf + m); c.restore(); }
      atHead(o.head); if (!bk) { arm(false, 2); arm(true, 2); } s.g.k = [k, d * tk]; s.hd = hs;
      c.restore(); return true;
    } catch (e) { api.lastError = e; c.restore(); return false; }
  };
  /* where the grip of a hand is: {x, y} in stage units from the feet, as draw() last put it. side 'n' near, 'f' far, nothing = the middle of both; null = no body here */
  var DRY = null; function none() { }
  function dry() { if (!DRY) { DRY = { canvas: { width: 1, height: 1 }, getTransform: function () { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; } }; ['save', 'restore', 'translate', 'rotate', 'scale', 'transform', 'setTransform', 'drawImage', 'beginPath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'closePath', 'fill', 'stroke', 'clip', 'rect', 'arc'].forEach(function (n) { DRY[n] = none; }); } return DRY; }
  api.hand = function (A, o) {
    o = o || {}; if (!A || !spec(A.id, A.c)) return null; var s = A._sb; if (!s || !s.g || !s.g.k) { if (!api.draw(dry(), A, { kind: o.kind, calm: true })) return null; s = A._sb; }
    var g = s.g, k = KIND[o.kind] || g.k[0], p = o.side === 'n' ? g.n : (o.side === 'f' ? g.f : (g.n && g.f ? [(g.n[0] + g.f[0]) / 2, (g.n[1] + g.f[1]) / 2] : g.n || g.f)); return p ? { x: p[0] * k * g.k[1], y: p[1] * k } : null;
  };
  /* height of the seat above the feet in stage units (bench, chair), 0 = no body here */
  api.seat = function (A, o) { var b = A && spec(A.id, A.c); return b ? (sitH(b) - 36) * (KIND[o && o.kind] || KIND.medium) : 0; };
  /* somebody close to the camera from behind: shoulders, arms, coat, scarf. Origin between the eyes, 1 unit = 1 head unit. o: {head(c) = the head from behind, side: 1 | -1 looks to the right | left, pose} → true or false */
  api.back = function (c, cast, id, o) {
    o = o || {}; id = id || (cast && cast.id); var A = { id: id, c: cast || {}, t: 0, pose: o.pose || 'idle', bt: o.side < 0 ? -1 : 1, behind: true, x: 0, s: 1, p: {}, rope: null }, q = { kind: 'close', calm: true, head: o.head }, ok; if (!api.draw(dry(), A, { kind: 'close', calm: true }) || !A._sb.hd) return false;
    c.save(); c.translate(-A._sb.hd[0] * A.bt, -A._sb.hd[1]); ok = api.draw(c, A, q); c.restore(); return ok;
  };
  function mixc(a, b, t) { function g(h) { var n = parseInt(String(h).slice(1, 7), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; } a = g(a); b = g(b); return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }).join(',') + ')'; }
  function pl(c, p, f) { c.fillStyle = f; c.beginPath(); for (var i = 0; i < p.length; i += 2) if (i) c.lineTo(p[i], p[i + 1]); else c.moveTo(p[i], p[i + 1]); c.closePath(); c.fill(); }
  function neck(c, x0, y0, x1, y1, w, skin, d) {                  // behind the jaw down into the collar: narrow in the middle, wide at the base; lit side, middle, the shadow under the jaw
    var L = d > 0 ? -1 : 1, W1 = w * 1.45 + 4, my, i; y0 -= 10; my = (y0 + y1) / 2 + 4; function X(u, v) { var a = 1 - v, wd = a * a * w + 2 * a * v * w * 0.86 + v * v * W1; return [x0 + (x1 - x0) * v + u * wd, y0 + (y1 + 8 - y0) * v]; }
    function strip(u0, u1, f, v0, v1) { var p = [], v; for (i = 0; i <= 6; i++) { v = v0 + (v1 - v0) * i / 6; p.push.apply(p, X(u0, v)); } for (i = 6; i >= 0; i--) { v = v0 + (v1 - v0) * i / 6; p.push.apply(p, X(u1, v)); } pl(c, p, f); }
    strip(-1, 1, mixc(skin, '#4a2036', 0.3), 0, 1); strip(L, L * 0.42, mixc(skin, '#4a2036', 0.1), 0.2, 1); strip(L * 0.92, L * 0.66, mixc(skin, '#ffdca0', 0.14), 0.42, 1); strip(-L * 0.18, -L, mixc(skin, '#2a1230', 0.52), 0, 1);
    var a = X(L, 0.34), b = X(L * 0.3, 0.5), e = X(-L * 0.4, 0.62), g = X(-L, 0.6), h = X(-L, 0), k = X(L, 0); pl(c, a.concat(b, e, g, h, k), mixc(skin, '#2a1230', 0.52)); a = X(L * 0.3, 0.44); b = X(L * 0.04, 1); e = X(-L * 0.12, 1); g = X(L * 0.12, 0.46); pl(c, a.concat(b, e, g), mixc(skin, '#2a1230', 0.4));
  }
  // the loose end of the scarf: one painted strip, cut into slices that follow the rope of the stage
  function ribbon(c, id, R, x, y, d) {
    var a = RB.paint.art('body/' + id), n = R.length, i, sc = 1.75, q = [], im, W; if (!a || !a.ready || n < 3) return; im = a.img; W = im.width || im.naturalWidth; var hh = im.height || im.naturalHeight;
    for (i = 0; i < n; i++) q.push([x + R[i][0] * d * sc, y + R[i][1] * sc]); var N = 12, pts = []; for (i = 0; i <= N; i++) { var u = i / N * (n - 1), j = min(n - 2, Math.floor(u)), f = u - j, A0 = q[max(0, j - 1)], B0 = q[j], C0 = q[j + 1], D0 = q[min(n - 1, j + 2)], g = []; for (var z = 0; z < 2; z++) g.push(0.5 * (2 * B0[z] + (C0[z] - A0[z]) * f + (2 * A0[z] - 5 * B0[z] + 4 * C0[z] - D0[z]) * f * f + (3 * B0[z] - A0[z] - 3 * C0[z] + D0[z]) * f * f * f)); pts.push(g); }
    for (i = 0; i < N; i++) { var p0 = pts[i], p1 = pts[i + 1], dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.sqrt(dx * dx + dy * dy) || 1, sw = W / N; c.save(); c.translate(p0[0], p0[1]); c.rotate(Math.atan2(dy, dx)); if (-0.6 * d * dy + 0.8 * dx < 0) c.scale(1, -1); c.drawImage(im, i * sw, 0, min(sw + 1, W - i * sw), hh, -0.6, -a.py, l + 1.8, a.h); c.restore(); }
  }
  // ================================================================== radio, cat, mouse, iron mole: painted parts, moved by the same face values as the old drawings
  /* beast(ctx, A, {calm}) → true, or false = the caller draws as before. ctx: origin between the feet, 1 unit = 1 stage unit (as in the old drawings, the head sits at the same height).
     Read from A: c (cast), p (face values), mo, gx, gy, bl, t, talk, turn, expr, frozen. */
  var RIG = { radio: ['body', 'body_m', 'ant', 'pupil', 'lid', 'lidb', 'brow', 'brow_m'], mole: ['body', 'body_m', 'head', 'head_m', 'eye', 'lid', 'brow', 'brow_m', 'jaw', 'jaw_m'] }, FUR = ['tail', 'tail_m', 'body', 'body_m', 'ear', 'ear_m', 'head', 'head_m', 'eye', 'lid', 'brow', 'jaw', 'jaw_m'];
  function beastOf(id, cast) { var r = cast && (cast.rig || (/^(radio|gatto|cat|mouse|topo|mole|talpa)$/.test(cast.base) ? cast.base : '')) || ''; if (!r && /^(radio|gatto|topo|talpa)$/.test(id)) r = id; if (id === 'talpa' || (cast && cast.metal && /cat|gatto/.test(r))) return 'mole'; return { radio: 'radio', cat: 'cat', gatto: 'cat', mouse: 'mouse', topo: 'mouse', mole: 'mole', talpa: 'mole' }[r] || null; }
  function beastPieces(k) { return (RIG[k] || FUR).map(function (n) { return 'body/' + k + '_' + n; }); }
  api.beastOf = beastOf; api.beastPieces = beastPieces;
  api.beast = function (c, A, o) {
    var k = A && beastOf(A.id, A.c), l, i, ok = true; if (!k || !RB.paint || !RB.paint.art) return false; l = beastPieces(k); for (i = 0; i < l.length; i++) if (!RB.paint.art(l[i]).ready) ok = false; if (!ok) return false;
    var tn = num(A.turn, 0), d = A._bd || 1; if (abs(tn) > 0.12) d = A._bd = tn < 0 ? -1 : 1; o = o || {};
    c.save(); try { DYE = null; if (k === 'radio') radio(c, A, d, o.calm || A.frozen); else animal(c, A, d, o.calm || A.frozen, k); c.restore(); return true; } catch (e) { api.lastError = e; c.restore(); return false; }
  };
  function put(c, id, x, y, r, sx, sy) { c.save(); c.translate(x, y); if (r) c.rotate(r); if (sx != null) c.scale(sx, sy == null ? sx : sy); pic(c, id); c.restore(); }
  function eyeOpen(A, p, right) { return A.bl > 0 ? 0 : cl(num(p.lid, 1) + (right ? num(p.lidR, 0) : 0), 0, 1.4); }
  // one eye behind two lids. e: x, y, rx, ry (the seat); the slope of the lids comes from the brows
  function eye(c, k, e, A, d, far, paint) {
    var p = A.p || {}, op = eyeOpen(A, p, far === (d > 0)), low = cl(num(p.low, 0), -0.2, 0.8), side = far ? 1 : -1, sl = cl(num(p.browIn, 0) * 0.018, -0.34, 0.34) * side, top = -e.ry + (1 - min(op, 1.12)) * e.ry * 1.22 + (op < 0.1 ? e.ry * 0.1 : 0), bot = e.ry - low * e.ry * 0.95 + (op > 1.2 ? 2 : 0), w = e.rx / 17;
    if (op < 0.1) bot = min(bot, top + 3);
    c.save(); c.translate(e.x, e.y); c.beginPath(); if (c.ellipse) c.ellipse(0, 0, e.rx, e.ry, 0, 0, PI * 2); else c.arc(0, 0, e.rx, 0, PI * 2); c.clip(); paint(op);
    if (op < 1.13 || sl) put(c, k + '_lid', 0, top, sl, w, 1.15); if (low > 0.02 || op < 0.1) put(c, k === 'radio' ? 'radio_lidb' : k + '_lid', 0, bot, -sl * 0.4, w, -1.1); c.restore();
  }
  function brow(c, k, e, A, d, far, y, m, s) { var p = A.p || {}, side = far ? 1 : -1, right = far === (d > 0); put(c, k + '_brow' + m, e.x, e.y + y - num(p.browY, 0) * 0.5 - num(p.browIn, 0) * 0.12 - (right ? num(p.browAs, 0) * 0.55 : 0), cl(num(p.browIn, 0) * 0.026, -0.42, 0.42) * side, s * side, s); }
  function drop(c, x, y, t, s, far) { var q = (t * 0.55 + (far ? 0.45 : 0)) % 1, l = q * q * s; c.save(); c.globalAlpha *= q < 0.85 ? 1 : (1 - q) / 0.15; pl(c, [x - 1.6, y, x + 1.4, y, x + 1, y + l, x - 1, y + l], 'rgba(214,238,244,.55)'); pl(c, [x, y + l - 6, x + 3.4, y + l + 1, x + 2.2, y + l + 5, x - 2.2, y + l + 5, x - 3.4, y + l + 1], '#a9d3dc'); pl(c, [x - 0.4, y + l - 3, x - 2.2, y + l + 1, x - 1, y + l + 3], '#ffffff'); c.restore(); }
  function mixa(h, a) { var n = parseInt(String(h).slice(1, 7), 16) || 0; return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + cl(a, 0, 1).toFixed(3) + ')'; }
  function glow(c, x, y, r, col, a) { if (!c.createRadialGradient) return; var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, mixa(col, a)); g.addColorStop(0.55, mixa(col, a * 0.55)); g.addColorStop(1, mixa(col, 0)); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore(); }
  function slat(c, q, w) { function strip(a, b, col) { var o = [], i; for (i = 0; i < q.length; i++) o.push(q[i][0], q[i][1] + a * w[i]); for (i = q.length - 1; i >= 0; i--) o.push(q[i][0], q[i][1] + b * w[i]); pl(c, o, col); } strip(-1.25, 1.7, '#1c0a18'); strip(-1, 1, '#a86a2a'); strip(-1, -0.1, '#e0aa4a'); strip(-0.95, -0.5, '#fff0b4'); strip(0.45, 1, '#6a3324'); }
  function warmer(h) { h = /^#[0-9a-f]{6}$/i.test(h || '') ? h : '#ffc24a'; var a = parseInt(h.slice(1), 16), o = '#', i; for (i = 16; i >= 0; i -= 8) o += ('0' + Math.round((a >> i & 255) * 0.55 + (0xffc24a >> i & 255) * 0.45).toString(16)).slice(-2); return o; }          // the lamp behind the glass: half the colour of the voice, half warm light
  var REYE = [{ x: -37, y: -92, rx: 19.6, ry: 19.6 }, { x: 25, y: -92, rx: 18.6, ry: 18.6 }];
  function radio(c, A, d, calm) {
    var p = A.p || {}, t = num(A.t, 0), v = cl(num(A.mo, 0), 0, 1), m = d < 0 ? '_m' : '', f = A.c || {}, i, j, sk = f.skin && f.skin !== '#8a4a2a' ? f.skin : null, col = f.glow || warmer(f.col), talk = A.talk > 0 && !calm, warm = 0.18 + v * 0.3 + num(p.blush, 0) * 0.35 - num(p.pale, 0) * 0.16;
    if (talk) c.translate(sin(t * 38) * 0.9, 0); c.scale(d, 1); c.translate(num(p.hx, 0) * 0.7, 0); c.rotate(num(p.tilt, 0) * 0.35 * d + (talk ? sin(t * 5.2) * 0.012 : 0)); c.scale(1 + num(p.sq, 0), 1 - num(p.sq, 0) - num(p.hy, 0) * 0.0022 + v * 0.012);
    var up = num(p.browY, 0) * 0.012 - max(0, num(p.browIn, 0)) * 0.02 - num(p.sh, 0) * 0.03; put(c, 'radio_ant', 50, -126, 0.5 - up * 1.1 + (calm ? 0 : sin(t * 2.3) * 0.02 + (talk ? sin(t * 31) * 0.03 * (0.4 + v) : 0)));
    if (!(sk && RB.paint.drawArt && RB.paint.drawArt(c, 'body/radio_body' + m, 0, 0, { scale: 1, up: false, tint: sk, tintA: 0.5 }))) pic(c, 'radio_body' + m);
    var nx = -8 + num(A.gx, 0) * d * 20 + (talk ? sin(t * 23) * 5 * v : 0); pl(c, [nx - 1, -64, nx + 1, -64, nx + 1.2, -55.4, nx - 1.2, -55.4], '#c0341f');                       // the needle of the stations trembles with the voice
    REYE.forEach(function (e, q) { eye(c, 'radio', e, A, d, q === 1, function () { glow(c, 0, 0, e.rx * 1.05, col, cl(warm, 0.05, 0.6)); put(c, 'radio_pupil', cl(num(A.gx, 0), -1, 1) * 7.4 * d, cl(num(A.gy, 0), -1, 1) * 6, 0, 0.92 * cl(num(p.pup, 1), 0.45, 1.35)); }); brow(c, 'radio', e, A, d, q === 1, -27, m, 1); });
    // the mouth: four slats of brass before the funnel; they part and bend
    var mc = num(p.mc, 0), mw = cl(num(p.mw, 1), 0.6, 1.3), op = cl(num(p.mo, 0) * 0.8 + v * 0.85, 0, 1), mx = num(p.mx, 0) * 5 * d; if (op > 0.05) glow(c, -8 + mx, -31, 34, col, 0.18 + op * 0.4);
    c.save(); c.beginPath(); c.rect(-54, -47, 92, 32); c.clip();
    for (i = 0; i < 4; i++) { var top = i < 2, y0 = -31 + (top ? -1 : 1) * ((top ? 1 - i : i - 2) * 6.6 + 3.4 + op * 5.5), P0 = [], P1 = []; for (j = 0; j <= 10; j++) { var u = j / 5 - 1, uu = 1 - Math.pow(abs(u), 2.2); P0.push([-8 + mx * uu + u * 45, y0 + mc * (0.42 - u * u) * 9.5 * (0.7 + 0.3 * mw) + (top ? -1 : 1) * op * 4.2 * (uu - 0.35) + (talk ? sin(j * 1.9 + t * 34 + i) * v * 1.5 * uu : 0) + (A.expr === 'cry' && !calm ? sin(j * 2.2 + t * 21) * 0.9 : 0)]); P1.push(2.5 * (0.75 + 0.25 * uu)); } slat(c, P0, P1); }
    c.restore(); if (num(p.tear, 0) > 0.3) { drop(c, -40, -74, t, 46); drop(c, 27, -74, t, 46, true); }
  }
  // h: head, el / er: ears, tl: tail, e: eye seats (near, far), m: mouth, jaw: chin at rest, wh: whiskers [x, y, length] near and far, by: brow above the eye, k: size
  var ZOO = {
    cat: { k: 1, h: [0, -110], ears: [[-26, -27, -0.16, 1], [30, -28, 0.24, 0.9]], tl: [-36, -8], e: [{ x: -11, y: -1, rx: 14, ry: 14.4 }, { x: 28, y: -1, rx: 10.4, ry: 13.4 }], m: [10.6, 17, 1], wh: [[-9, 23, -34], [28, 22, 30]], by: -20, slit: 1, wag: 1 },
    mouse: { k: 0.72, h: [4, -84], ears: [[-20, -22, -0.28, 1], [14, -28, 0.2, 0.86]], tl: [-26, -6], e: [{ x: -5, y: -1, rx: 12, ry: 12.6 }, { x: 22, y: -1, rx: 8.6, ry: 10.8 }], m: [30, 18.6, 0.66], jx: -6, wh: [[24, 16, -38], [38, 15, 26]], by: -16, bs: 0.8, wag: 0.6 },
    mole: { k: 1, h: [6, -100], ears: [], tl: null, e: [{ x: -3, y: -1, rx: 10.8, ry: 10.8 }, { x: 23, y: -2, rx: 8.4, ry: 8.4 }], m: [26, 17, 1], jx: -9, wh: [[36, 12, -30], [48, 11, 22]], by: -17, bs: 0.95, lamp: 1 }
  };
  function thorn(c, x, y, x1, y1, w, col) { var dx = x1 - x, dy = y1 - y, l = Math.sqrt(dx * dx + dy * dy) || 1; pl(c, [x - dy / l * w, y + dx / l * w, x1, y1, x + dy / l * w, y - dx / l * w], col); }
  function lip(c, x, y, sx, len, mc, w, col) { var i, a = [], b = []; for (i = 0; i <= 6; i++) { var u = i / 6, px = x + sx * len * u, py = y + sin(u * PI * 0.62) * 4.2 * (0.35 + max(0, mc) * 0.9) - u * u * mc * 5.4 + (mc < 0 ? -u * u * mc * 2 : 0), h = w * (1 - u * 0.75); a.push(px, py - h); b.unshift(px, py + h); } pl(c, a.concat(b), col); }
  function animal(c, A, d, calm, k) {
    var Z = ZOO[k], p = A.p || {}, t = num(A.t, 0), v = cl(num(A.mo, 0), 0, 1), m = d < 0 ? '_m' : '', f = A.c || {}, talk = A.talk > 0 && !calm, br = calm ? 0 : sin(t * 2), id = k + '_', fear = /^(shocked|scared|angry)$/.test(A.expr) ? 1 : 0, low = /^(sad|cry|tired|worried)$/.test(A.expr) ? 1 : 0, i, ink = k === 'mole' ? '#160a1e' : '#3a1a22';
    c.scale(d * Z.k, Z.k);
    if (Z.tl) { var wag = calm ? 0 : sin(t * (A.expr === 'angry' ? 7 : 2.2)) * 0.07 * Z.wag; put(c, id + 'tail' + m, Z.tl[0], Z.tl[1], wag - low * 0.5 * Z.wag, 1 + fear * 0.22, 1 + fear * 0.1); }
    c.save(); c.scale(1 - br * 0.004, 1 + br * 0.012); pic(c, id + 'body' + m); c.restore();
    c.save(); c.translate(Z.h[0] + num(p.hx, 0) * d, Z.h[1] - br * 1.3 + num(p.hy, 0) + (talk ? sin(t * 8.5) * 1.2 : 0)); c.rotate(num(p.tilt, 0) * d + (calm ? 0 : sin(t * 1.3) * 0.012)); c.scale(1 + num(p.sq, 0), 1 - num(p.sq, 0));
    var flat = p.browIn < -6 || p.browIn > 9 ? 1 : 0; A._ef = A._ef == null ? flat : A._ef + (flat - A._ef) * 0.18;
    Z.ears.forEach(function (e, j) { put(c, id + 'ear' + m, e[0], e[1] + A._ef * 5, e[2] + (j ? 1 : -1) * A._ef * 0.75 + (calm ? 0 : Math.pow(max(0, sin(t * 0.9 + j * 2)), 24) * 0.22), e[3], e[3] * (1 - A._ef * 0.15)); });
    pic(c, id + 'head' + m);
    // mouth: the chin drops, behind it the dark, a tongue and two teeth
    var op = cl(num(p.mo, 0) * 0.85 + v * 0.75, 0, 1), mc = cl(num(p.mc, 0), -1, 1), mx = Z.m[0], my = Z.m[1], ms = Z.m[2], w = 9 * ms * cl(num(p.mw, 1), 0.7, 1.3), hh = op * 13 * ms;
    if (op > 0.1) { put(c, id + 'jaw' + m, mx - 1 + (Z.jx || 0), my + 6 + hh * (Z.jx ? 0.7 : 1) - (Z.jx ? 4 : 0), 0, Z.jx ? 0.9 : ms, Z.jx ? 0.8 : ms); pl(c, [mx - w, my + 1 - mc * 2, mx - w * 0.4, my + 3, mx, my + 2, mx + w * 0.4, my + 3, mx + w, my + 1 - mc * 2, mx + w * 0.8, my + 3 + hh * 0.7, mx + w * 0.3, my + 4 + hh, mx - w * 0.35, my + 4 + hh, mx - w * 0.8, my + 3 + hh * 0.7], '#3a0f1c'); pl(c, [mx - w * 0.5, my + 3 + hh * 0.66, mx, my + 2 + hh * 0.5, mx + w * 0.5, my + 3 + hh * 0.66, mx + w * 0.28, my + 3.6 + hh, mx - w * 0.32, my + 3.6 + hh], '#cf6a68'); if (op > 0.25) { if (k === 'mouse') pl(c, [mx - 2.6, my + 2, mx + 3, my + 2, mx + 2.6, my + 7, mx - 2, my + 7], '#fff3da'); else if (k === 'cat') { thorn(c, mx - w * 0.55, my + 2, mx - w * 0.5, my + 7.5, 1.5, '#fff8ea'); thorn(c, mx + w * 0.55, my + 2, mx + w * 0.5, my + 7.5, 1.5, '#fff8ea'); } else for (i = -2; i < 3; i++) thorn(c, mx + i * 3.6, my + 2, mx + i * 3.6, my + 6, 1.7, '#d9c49a'); } }
    if (k === 'cat') pl(c, [mx - 0.9, my - 2, mx + 0.9, my - 2, mx + 0.7, my + 2.4, mx - 0.7, my + 2.4], ink); lip(c, mx, my + 2, -1, 14 * ms * (0.8 + 0.2 * num(p.mw, 1)), mc, 1.3, ink); lip(c, mx, my + 2, 1, 12 * ms * (0.8 + 0.2 * num(p.mw, 1)), mc, 1.3, ink);
    Z.wh.forEach(function (q, j) { for (i = 0; i < 3; i++) thorn(c, q[0], q[1] + i * 2.6 - 2, q[0] + q[2] * (1 - abs(i - 1) * 0.08), q[1] - 8 + i * 8 + A._ef * 5 + (calm ? 0 : sin(t * 4 + i + j) * 1.2), 0.75, k === 'mole' ? '#c9a05a' : '#fff6e4'); });
    Z.e.forEach(function (e, j) {
      eye(c, k, e, A, d, j === 1, function () {
        var gx = cl(num(A.gx, 0), -1, 1) * d, gy = cl(num(A.gy, 0), -1, 1), pu = Z.slit && /^(shocked|scared)$/.test(A.expr) ? 1.3 : cl(num(p.pup, 1), 0.4, 1.35), q = e.rx / 13; put(c, k + '_eye', gx * e.rx * (Z.slit ? 0.2 : 0.16), gy * e.ry * 0.14, 0, q * 1.06, e.ry / 13 * 1.06);
        var x = gx * e.rx * 0.34, y = gy * e.ry * 0.28, rx = (Z.slit ? cl(1.7 + 7.4 * (pu - 0.6), 1.4, 7) : (Z.lamp ? 3.6 * pu : 7 * pu)) * q, ry = (Z.slit ? 9.4 : (Z.lamp ? 3.6 * pu : 7 * pu)) * e.ry / 13;
        if (Z.lamp) glow(c, 0, 0, e.rx * 1.2, f.glow || '#ffcf6a', 0.3 + num(p.blush, 0) * 0.4); c.fillStyle = '#140a16'; c.beginPath(); c.moveTo(x, y - ry); c.quadraticCurveTo(x + rx * 1.9, y, x, y + ry); c.quadraticCurveTo(x - rx * 1.9, y, x, y - ry); c.fill();
        pl(c, [x - 5 * q, y - 6.4 * q, x - 1.4 * q, y - 7 * q, x - 1.2 * q, y - 3 * q, x - 4.6 * q, y - 2.6 * q], '#fffaf0'); pl(c, [x + 2.6 * q, y + 3.4 * q, x + 4.6 * q, y + 3 * q, x + 4 * q, y + 5 * q], 'rgba(255,240,210,.7)');
      });
      brow(c, k, e, A, d, j === 1, Z.by, k === 'mole' ? m : '', (Z.bs || 1) * (j ? 0.78 : 1));
    });
    if (num(p.tear, 0) > 0.3) { drop(c, Z.e[0].x - 4, Z.e[0].y + Z.e[0].ry - 1, t, 24); drop(c, Z.e[1].x + 2, Z.e[1].y + Z.e[1].ry - 1, t, 22, true); }
    if (Z.lamp) Z.e.forEach(function (e) { if (A.bl > 0) return; glow(c, e.x, e.y, e.rx * 2.4, f.glow || '#ffcf6a', 0.16); });
    c.restore();
  }
  api.poses = Object.keys(P); api.KIND = KIND; api._P = P; api._B = BODY; RB.stageBodies = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
