/* boss-art.js — RB.bossArt: the painted bosses of all four worlds.
   draw(ctx, e, v) → true when this module drew the boss (the caller keeps its old drawing as a fallback).
   Frame: ctx already sits at the boss' ground point (flyers: centre), y up, 1 unit = 1 metre, rotated with the ground.
   v = { t, ppm, dpr, px, py (bike), wu (wind-up 0..1), na (next / current attack id), cue (dodge moment 0..1), counter, planes, planeAt(b,i), gdrop(x,up,down) }
   How it works: every rigid part is painted once into an off-screen sprite the way w4/STYLE.md asks for: 4-5 brushed tone
   planes with ragged borders, warm light against plum / teal shadow, one key light, a broken rim, sand on every ledge.
   Afterwards it is only blitted. Cloth, eyes, wheels are live; fire, smoke, steam, sparks are flat drawn shapes on twos.
   Hit boxes, anchors (weak points, muzzles, hooks) are exactly those of enemies.js. No simulation in here. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : this, RB = root.RB = root.RB || {};
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max, floor = Math.floor, ceil = Math.ceil, sqrt = Math.sqrt, atan2 = Math.atan2;
  var g = null, GA = 1, SC = 96, T = 0, MIR = 1;             // current context, base alpha, sprite pixels per metre, clock, mirrored?
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function al(a) { g.globalAlpha = GA * a; }

  // ---------------------------------------------------------------- colour
  var CC = {};
  function sh(c, k) {                                       // painterly shade: lights go warm, darks go cool
    var key = c + k, r, gg, b, n;
    if (CC[key]) return CC[key];
    if (typeof c !== 'string' || c.charAt(0) !== '#' || c.length !== 7) return c;
    n = parseInt(c.slice(1), 16); r = (n >> 16) & 255; gg = (n >> 8) & 255; b = n & 255;
    if (k > 0) { r = lerp(r, 255, k); gg = lerp(gg, 224, k); b = lerp(b, 158, k); } else if (r > b + 26) { r = lerp(r, 40, -k); gg = lerp(gg, 14, -k); b = lerp(b, 36, -k); } else { r = lerp(r, 14, -k); gg = lerp(gg, 30, -k); b = lerp(b, 44, -k); }
    n = ((1 << 24) | ((r | 0) << 16) | ((gg | 0) << 8) | (b | 0)).toString(16).slice(1);
    return (CC[key] = '#' + n);
  }
  function mix(c, d, k) { var a = parseInt(c.slice(1), 16), b = parseInt(d.slice(1), 16), f = function (q) { return Math.round(lerp((a >> q) & 255, (b >> q) & 255, k)); }; return '#' + ((1 << 24) | (f(16) << 16) | (f(8) << 8) | f(0)).toString(16).slice(1); }
  function hex(c) { return typeof c === 'string' && c.charAt(0) === '#' && c.length === 7; }
  function rgba(c, a) { var n = parseInt(c.slice(1), 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function rnd(s) { s = sin(s * 127.1 + 311.7) * 43758.5453; return s - floor(s); }
  var RUST = '#9a5128', RUST2 = '#6e3a20', IRON = '#4b4a4d', IRON2 = '#2b2a2e', STEEL = '#8b8984', BRASS = '#c99a35', BONE = '#e6d6b4', WOOD = '#7d5533', WOOD2 = '#523622', LIME = '#d8b775', LIME2 = '#b48d4e', CYAN = '#4fe9ff';
  var FIRE = '#ff8a2a', RED = '#ff3a22', GOLD = '#ffcf6a', GHOST = '#7dffd0', VIOLET = '#b98cff', EMBER = '#ff6428', BLUE = '#7db8ff', NEON = '#ff4fd0';

  // ---------------------------------------------------------------- sprites
  // DENSE: set only by the offline painter (art-src/boss): repaints a finished layer with thousands of strokes. Shipped pictures
  // (RB.paint.art) win over the sprites painted here at run time; these stay as the fallback.
  var DENSE = null, FSC = 0;
  function artOf(k) { var A = RB.paint && RB.paint.art, r; if (!A || DENSE) return null; try { r = A(artId(k)); } catch (e) { return null; } return r && r.ready && r.img && (r.img.width || r.img.naturalWidth) ? r.img : null; }
  function artId(key) { return 'boss/' + key.replace(/[^A-Za-z0-9]+/g, '_') + (MIR < 0 ? '_m' : ''); }
  var FNO = 0, WV = false;
  function sweep() { var P = RB.paint, hold = !!(P && P.holding && P.holding()); if (!hold) for (var k in sprites) if (sprites[k].art && FNO - sprites[k].f > 400) delete sprites[k]; order = order.filter(function (q, i) { return sprites[q] && order.indexOf(q) === i; }); }      // let go of pictures that are no longer drawn
  var sprites = {}, order = [], grain = null, glowSp = {}, tmp = null;
  function mk(w, h) {
    var d = root.document, cv;
    if (!d || !d.createElement) return null;
    cv = d.createElement('canvas'); cv.width = max(1, ceil(w)); cv.height = max(1, ceil(h));
    return cv;
  }
  function cx2(cv) { return cv && cv.getContext ? cv.getContext('2d') : null; }
  function getGrain() {                                     // canvas weave and short crossing brush marks
    if (grain) return grain;
    var n = 256, cv = mk(n, n), c = cx2(cv), i, a, x, y, l, an;
    if (!c) return null;
    for (i = 0; i < 520; i++) {
      a = 0.03 + rnd(i) * 0.085; x = rnd(i * 1.7) * n; y = rnd(i * 2.3) * n; l = 7 + rnd(i * 3.1) * 26; an = -0.62 + (rnd(i * 4.3) - 0.5) * 0.7;
      c.fillStyle = rnd(i + 0.5) > 0.52 ? 'rgba(255,226,170,' + a + ')' : 'rgba(34,12,40,' + (a * 1.3) + ')';
      c.save(); c.translate(x, y); c.rotate(an); c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 0.5, -1 - rnd(i) * 1.6); c.lineTo(l, 0); c.lineTo(l * 0.4, 1 + rnd(i * 7) * 1.4); c.closePath(); c.fill(); c.restore();
    }
    c.fillStyle = 'rgba(40,18,30,0.05)'; for (i = 0; i < n; i += 4) { c.fillRect(i, 0, 1, n); c.fillRect(0, i, n, 1); }
    return (grain = cv);
  }
  var holesT = null;
  function getHoles() {                                     // blotches that break up rim light and dust
    if (holesT) return holesT;
    var n = 256, cv = mk(n, n), c = cx2(cv), i, x, y, r;
    if (!c) return null;
    c.fillStyle = '#000';
    for (i = 0; i < 150; i++) { x = rnd(i * 1.3) * n; y = rnd(i * 2.9) * n; r = 3 + rnd(i * 3.7) * 11; c.beginPath(); c.moveTo(x - r, y); c.lineTo(x - r * 0.2, y - r * 0.6); c.lineTo(x + r * 1.1, y - r * 0.1); c.lineTo(x + r * 0.3, y + r * 0.55); c.closePath(); c.fill(); }
    return (holesT = cv);
  }
  // finishing pass over a painted layer: brush texture, one big hard shadow plane over the whole part, a broken warm rim on
  // the lit side, a cool edge on the other, and sand on everything that points upwards
  function finish(cv, c, o) {
    var j, u, xx, w = cv.width, h = cv.height, d = max(1, (cur ? cur.S : SC) * 0.03), lx = MIR, tc, pat, hp, i, n, rim = o.rim === undefined ? 0.85 : o.rim, sand = o.sand === undefined ? 0.62 : o.sand;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-atop';
    pat = getGrain() && c.createPattern ? c.createPattern(grain, 'repeat') : null; hp = getHoles() && c.createPattern ? c.createPattern(holesT, 'repeat') : null;
    if (pat && o.grain !== 0) { c.globalAlpha = (o.grain || 1) * (DENSE ? 0.16 : 0.5); c.fillStyle = pat; c.fillRect(0, 0, w, h); c.globalAlpha = 1; }
    if (o.light !== 0) { c.fillStyle = 'rgba(224,150,74,0.15)'; c.fillRect(0, 0, w, h);      // desert air: pulls all local colours into one family
      // the hard light plane: from upper left to lower right, ragged like a loaded brush
      for (i = 0; DENSE && i < 12; i++) {
        c.globalAlpha = o.light === undefined ? 1 : o.light;      // 0..1: how deep the big shadow plane goes
        c.fillStyle = 'rgba(' + (i < 6 ? '46,16,50,0.075' : '24,14,54,0.07') + ')'; c.beginPath();
        for (j = 0; j <= 40; j++) { u = j / 40; c.lineTo((lx > 0 ? u : 1 - u) * w, h * ((i < 6 ? 0.92 : 1.12) - u * 0.62 + (i % 6 - 2.5) * 0.016 * (0.3 + abs(sin(u * 5 + w))) + sin(u * 9 + h) * 0.022 + sin(u * 23 + w) * 0.007)); }
        c.lineTo(lx > 0 ? w : 0, h); c.lineTo(lx > 0 ? 0 : w, h); c.closePath(); c.fill();
      }
      c.globalAlpha = o.light === undefined ? 1 : o.light;
      for (i = 0; !DENSE && i < 2; i++) {
        c.fillStyle = i ? 'rgba(24,14,54,0.30)' : 'rgba(46,16,50,0.34)'; c.beginPath(); n = 30;
        for (j = 0; j <= n; j++) { u = j / n; xx = lx > 0 ? u : 1 - u; c.lineTo(xx * w, h * ((i ? 1.12 : 0.92) - u * 0.62 + (rnd(j * 3.7 + i * 9 + w) - 0.5) * 0.03 + sin(j * 0.5 + i) * 0.02)); if (j < n) c.lineTo((xx + lx * 0.5 / n) * w, h * ((i ? 1.12 : 0.92) - (u + 0.5 / n) * 0.62 + (rnd(j * 5.1 + i * 7 + h) - 0.5) * 0.05 + sin(j * 0.5 + i + 0.25) * 0.02)); }
        c.lineTo(lx > 0 ? w : 0, h); c.lineTo(lx > 0 ? 0 : w, h); c.closePath(); c.fill();
      }
    }
    c.globalAlpha = 1;
    if (DENSE) { c.globalCompositeOperation = 'source-over'; DENSE(cv, c, o, cur ? cur.S : SC); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-atop'; }
    if (rim > 0) {
      if (!tmp || tmp.width < w || tmp.height < h) tmp = mk(max(w, tmp ? tmp.width : 0), max(h, tmp ? tmp.height : 0));
      tc = cx2(tmp);
      for (var pass = 0; pass < 3; pass++) {                // 0 shadow edge, 1 sand from above, 2 lit edge
        if (pass === 1 && !(sand > 0) || pass === 2) continue;      // pictures: the light edge runs live around the whole figure (figRim)
        tc.setTransform(1, 0, 0, 1, 0, 0); tc.globalAlpha = 1; tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, tmp.width, tmp.height);
        tc.drawImage(cv, 0, 0); tc.globalCompositeOperation = 'source-in'; tc.fillStyle = pass === 0 ? '#1c1236' : (pass === 1 ? '#e8b873' : (o.rimC || '#ffe9b4')); tc.fillRect(0, 0, w, h);
        tc.globalCompositeOperation = 'destination-out';
        if (pass === 0) tc.drawImage(cv, -lx * d * 1.1, -d * 1.1); else if (pass === 1) tc.drawImage(cv, 0, d * 2); else tc.drawImage(cv, lx * d, d);
        if (hp && pass) { tc.fillStyle = hp; tc.globalAlpha = pass === 1 ? 0.8 : 0.75; tc.save(); if (pass === 2) tc.translate(97, 41); tc.fillRect(-97, -41, w + 97, h + 41); tc.restore(); }
        c.globalAlpha = pass === 0 ? 0.2 : sand * 0.35; c.drawImage(tmp, 0, 0, w, h, 0, 0, w, h);
      }
    }
    c.restore();
  }
  // bake(key, [x0,y0,x1,y1], paint, opt) → sprite. opt: rim, rimC, grain, light, line (outline width in m, 0 = none), s (scale factor)
  function bake(key, box, paint, o) {
    // a painted picture is the same at every zoom: one entry (its silhouettes for the light edge used to be cut out again at every zoom step, in the middle of the fight)
    var ka = key + '|a' + (MIR < 0 ? 'm' : ''), k = key + '|' + SC + (MIR < 0 ? 'm' : ''), sp = sprites[ka] || sprites[k], cv, c, og, oga, ocur = cur, ofl = FL, orec = REC, pad, w, h, i, S, a, d;
    if (sp && !cur) sp.live = true;
    if (sp && sp.art) { sp.f = FNO; if ((a = artOf(key))) { sp.cv = a; return sp; } delete sprites[ka]; sp = sprites[k] || null; }      // ask every time: the picture memory may have released it, and asking marks it as used
    if (sp && (sp.n = (sp.n || 0) + 1) % 30) return sp;      // a painted fallback looks every 30 uses whether the picture has arrived
    pad = 0.14; w = box[2] - box[0] + 2 * pad; h = box[3] - box[1] + 2 * pad;
    if ((a = artOf(key))) { sp = { cv: a, art: true, f: FNO, x: box[0] - pad, y: box[3] + pad, w: w, h: h, tint: {}, k: ka, ts: max(SC, 84) }; return (sprites[ka] = sp); }
    if (sp) return sp;
    o = o || {}; S = SC * (o.s || 1); if (DENSE) S = min(S, 2040 / max(w, h)); w *= S; h *= S;
    cv = mk(w, h); c = cx2(cv);
    if (!c) return null;
    og = g; oga = GA; g = c; GA = 1; FL = 0; REC = null;      // a bake may nest another one (gears)
    sp = { cv: cv, x: box[0] - pad, y: box[3] + pad, w: cv.width / S, h: cv.height / S, tint: {}, k: k };
    cur = { S: S, x: sp.x, y: sp.y, cv: cv, o: o };
    tf(c); c.lineCap = 'round'; c.lineJoin = 'round';
    paint();
    if (box[1] <= 0.7 && box[1] >= -0.2 && box[3] > 0.6 && o.sand !== 0) dustUp(box);
    finish(cv, c, o);
    g = og; GA = oga; cur = ocur; FL = ofl; REC = orec;
    sp.live = !cur; sprites[k] = sp; order.push(k);
    if (!DENSE && order.length > 150) delete sprites[order.shift()];
    return sp;
  }
  var cur = null;
  function tf(c) { c.setTransform(cur.S, 0, 0, -cur.S, -cur.x * cur.S, cur.y * cur.S); }
  // inside a bake: paint a part on its own sheet, light it, and lay it over the rest with a contact shadow
  function layer(paint, o) {
    var cv = mk(cur.cv.width, cur.cv.height), c = cx2(cv), og = g, t2, c2, s;
    o = o || {};
    if (!c) { paint(); return; }
    g = c; tf(c); c.lineCap = 'round'; c.lineJoin = 'round'; paint(); finish(cv, c, o); g = og;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    s = (o.sh === undefined ? 0.07 : o.sh) * cur.S;
    if (s > 0) {
      t2 = mk(cv.width, cv.height); c2 = cx2(t2); c2.drawImage(cv, 0, 0); c2.globalCompositeOperation = 'source-in'; c2.fillStyle = '#1e0c2a'; c2.fillRect(0, 0, cv.width, cv.height);
      g.globalCompositeOperation = 'source-atop'; for (var z = 0; z < (DENSE ? 7 : 3); z++) { g.globalAlpha = DENSE ? 0.11 : 0.22; g.drawImage(t2, MIR * s * z * (DENSE ? 0.24 : 0.5), s * z * (DENSE ? 0.24 : 0.5)); } g.globalCompositeOperation = 'source-over';      // only on the parts beneath
    }
    g.globalAlpha = o.a || 1; g.drawImage(cv, 0, 0); g.restore();
  }
  function blit(cv, x, yTop, w, h) { g.save(); g.translate(x, yTop); g.scale(1, -1); g.drawImage(cv, 0, 0, w, h); g.restore(); }
  function tinted(sp, c) {
    var t = sp.tint[c], w, h, x;
    if (t) return t;
    w = max(1, ceil((sp.art ? sp.w * sp.ts : sp.cv.width) / 2)); h = max(1, ceil((sp.art ? sp.h * sp.ts : sp.cv.height) / 2)); t = mk(w, h); x = cx2(t);
    x.drawImage(sp.cv, 0, 0, w, h); x.globalCompositeOperation = 'source-in'; x.fillStyle = c; x.fillRect(0, 0, w, h);
    return (sp.tint[c] = t);
  }
  // put a sprite at (x,y), rotated. In a stun window / dodge cue the drawn parts are noted, and the next frame paints their
  // joined silhouette as an aura UNDER the whole figure (one frame late, nobody sees it, and no second paint pass).
  function put(sp, x, y, rot, s, sy) {
    var moved = x || y || rot || s;
    if (!sp) return;
    if (moved) { g.save(); g.translate(x || 0, y || 0); if (rot) g.rotate(rot); if (s) g.scale(s, sy || s); }
    if (SEEN) SEEN[sp.k] = sp;
    if (REC && REC.n < 60 && g.getTransform) REC[REC.n++] = [sp, g.getTransform()];
    al(1); blit(sp.cv, sp.x, sp.y, sp.w, sp.h);
    if (FL > 0.01) { al(FL); blit(tinted(sp, '#fff4dc'), sp.x, sp.y, sp.w, sp.h); al(1); }
    if (moved) g.restore();
  }
  function faint(k, fn) { var o = GA, r = REC; GA *= k; REC = null; fn(); GA = o; REC = r; al(1); }      // see-through sprites, not part of the aura
  var REC = null, SEEN = null;
  function aura(rec, c, a, d) {                              // rec: matrices noted last frame, made relative to last frame's base
    var i, j, m, r, an, t, B = g.getTransform && g.getTransform(), n = rec.n, o = rec.base, det, sp;
    if (!B || !o || !n || !g.setTransform) return;
    det = o.a * o.d - o.b * o.c; if (!det) return;
    g.save(); al(a);
    for (i = 0; i < n; i++) {
      sp = rec[i][0]; m = rec[i][1]; t = tinted(sp, c);
      r = [(o.d * m.a - o.c * m.b) / det, (o.a * m.b - o.b * m.a) / det, (o.d * m.c - o.c * m.d) / det, (o.a * m.d - o.b * m.c) / det, (o.d * (m.e - o.e) - o.c * (m.f - o.f)) / det, (o.a * (m.f - o.f) - o.b * (m.e - o.e)) / det];
      for (j = 0; j < 6; j++) {
        an = j * TAU / 6; g.setTransform(B.a, B.b, B.c, B.d, B.e, B.f); g.translate(cos(an) * d, sin(an) * d);
        g.transform(r[0], r[1], r[2], r[3], r[4], r[5]); blit(t, sp.x, sp.y, sp.w, sp.h);
      }
    }
    g.restore();
  }
  function rimmed(sp, c, k) {                                 // silhouette in one colour with gaps
    var key = c + 'r' + k, t = sp.tint[key], s, x; if (t) return t; s = tinted(sp, c);
    t = mk(s.width, s.height); x = cx2(t); x.drawImage(s, 0, 0);
    if (getHoles() && x.createPattern) { x.globalCompositeOperation = 'destination-out'; x.fillStyle = x.createPattern(holesT, 'repeat'); x.save(); x.translate(k * 71, k * 37); x.fillRect(-k * 71, -k * 37, t.width, t.height); x.restore(); }
    return (sp.tint[key] = t);
  }
  function figRim(rec, c, a, d) {                            // light from the upper left; d = width in metres
    var i, k, m, r, t, B = g.getTransform && g.getTransform(), n = rec.n, o = rec.base, det, sp, sx;
    if (!B || !o || !n || !g.setTransform) return; det = o.a * o.d - o.b * o.c; if (!det) return; sx = B.a < 0 ? 1 : -1;
    g.save();
    for (k = 0; k < 2; k++) for (i = 0; i < n; i++) {
      sp = rec[i][0]; m = rec[i][1]; t = rimmed(sp, c, k); al(a * (k ? 1 : 0.8));
      r = [(o.d * m.a - o.c * m.b) / det, (o.a * m.b - o.b * m.a) / det, (o.d * m.c - o.c * m.d) / det, (o.a * m.d - o.b * m.c) / det, (o.d * (m.e - o.e) - o.c * (m.f - o.f)) / det, (o.a * (m.f - o.f) - o.b * (m.e - o.e)) / det];
      g.setTransform(B.a, B.b, B.c, B.d, B.e, B.f); g.translate(sx * d * (k ? 0.45 : 1), d * (k ? 0.5 : 0.85)); g.transform(r[0], r[1], r[2], r[3], r[4], r[5]); blit(t, sp.x, sp.y, sp.w, sp.h);
    }
    g.restore();
  }
  var FL = 0, ECHO = false;                                  // hit flash, ghost copy (no glows, no words)

  // ---------------------------------------------------------------- brushes (bake or live)
  function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function P(a, c) { g.fillStyle = c; g.beginPath(); g.moveTo(a[0], a[1]); for (var i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); g.fill(); }
  function C(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  function E(x, y, rx, ry, c, rot) { g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(rx, ry); g.fillStyle = c; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); }
  function L(a, w, c) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); for (var i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.stroke(); }
  function A(x, y, r, a0, a1, w, c) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); }
  function Q(a, w, c) {                                     // smooth curve through points
    var i; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]);
    for (i = 2; i < a.length - 2; i += 2) g.quadraticCurveTo(a[i], a[i + 1], (a[i] + a[i + 2]) / 2, (a[i + 1] + a[i + 3]) / 2);
    g.lineTo(a[a.length - 2], a[a.length - 1]); g.stroke();
  }
  function S(a, c) {                                        // smooth closed blob through points
    var n = a.length / 2, i, x0 = (a[0] + a[a.length - 2]) / 2, y0 = (a[1] + a[a.length - 1]) / 2, j;
    g.fillStyle = c; g.beginPath(); g.moveTo(x0, y0);
    for (i = 0; i < n; i++) { j = (i + 1) % n; g.quadraticCurveTo(a[i * 2], a[i * 2 + 1], (a[i * 2] + a[j * 2]) / 2, (a[i * 2 + 1] + a[j * 2 + 1]) / 2); }
    g.closePath(); g.fill();
  }
  function vg(y0, y1, c0, c1, cm) { var gr = g.createLinearGradient(0, y1, 0, y0); if (!gr || !gr.addColorStop) return c0; gr.addColorStop(0, c0); if (cm) gr.addColorStop(0.45, cm); gr.addColorStop(1, c1); return gr; }
  function hg(x0, x1, c0, c1, cm) { var gr = g.createLinearGradient(x0, 0, x1, 0); if (!gr || !gr.addColorStop) return c0; gr.addColorStop(0, c0); if (cm) gr.addColorStop(0.4, cm); gr.addColorStop(1, c1); return gr; }
  function bb(a, k) { var i, lo = 1e9, hi = -1e9; for (i = k; i < a.length; i += 2) { lo = min(lo, a[i]); hi = max(hi, a[i]); } return [lo, hi]; }
  // ---- painted planes. Everything lit goes through tones(): the shape is filled with its middle tone, then shadow, deep
  // shadow, light and highlight are laid over it as brushed shapes with ragged borders, plus loose strokes along the form.
  function dab(x, y, an, l, w, c) { var ca = cos(an), sa = sin(an); g.fillStyle = c; g.beginPath(); g.moveTo(x - ca * l * 0.5, y - sa * l * 0.5); g.quadraticCurveTo(x - sa * w - ca * l * 0.1, y + ca * w - sa * l * 0.1, x + ca * l * 0.5, y + sa * l * 0.5); g.quadraticCurveTo(x + sa * w * 0.7, y - ca * w * 0.7, x - ca * l * 0.5, y - sa * l * 0.5); g.fill(); }
  var SEED = 1;
  function region(F, s0, side, c, bulge) {                   // the part of the shape beyond s0 along the light (side 1: lit, -1: shadow)
    if (DENSE) { soft(F, s0, side, c, bulge); return; }
    var n = clamp(Math.round(F.et * 2 / 0.2), 3, 22), amp = clamp(F.er * 0.11, 0.01, 0.06), j, u, s, a = [], q;
    for (j = 0; j <= n * 2; j++) { u = j / n - 1; q = rnd(SEED + j * 2.7); s = s0 * F.er + (bulge || 0) * F.er * u * u * side * -1 + (j % 2 ? 1 : -1) * amp * (0.15 + 0.5 * q); u = u * F.et * 1.04 + (q - 0.5) * F.et / n; a.push(F.x + F.lx * s + F.tx * u, F.y + F.ly * s + F.ty * u); }
    s = side * F.er * 1.6; u = F.et * 1.2; a.push(F.x + F.lx * s + F.tx * u, F.y + F.ly * s + F.ty * u, F.x + F.lx * s - F.tx * u, F.y + F.ly * s - F.ty * u);
    P(a, c); SEED += 3.3;
    if (min(F.er, F.et) * SC < 9) return;
    var an = atan2(F.ty, F.tx), m = n * (DENSE ? 4 : 2), px, py; g.globalAlpha = GA * 0.8;
    for (j = 0; j < m; j++) { q = rnd(SEED + j * 1.9); u = q * 2 - 1; s = s0 * F.er + (bulge || 0) * F.er * u * u * side * -1 - side * F.er * 0.16 * rnd(SEED + j * 4.7); px = F.x + F.lx * s + F.tx * u * F.et; py = F.y + F.ly * s + F.ty * u * F.et; dab(px, py, an - (bulge || 0) * u * 1.6 * (F.lx * F.ty > F.ly * F.tx ? 1 : -1) + (rnd(SEED + j) - 0.5) * 0.5, clamp(F.et * 0.3, 0.06, 0.42) * (0.4 + rnd(SEED + j * 3)), clamp(F.er * 0.06, 0.01, 0.045), c); }
    g.globalAlpha = GA; SEED += 5.1;
  }
  // offline version: the border follows the form in a calm curve and is worked over with a half dry brush, so two tones melt in one place and meet hard in another
  function soft(F, s0, side, c, bulge) {
    var n = 28, q, j, u, s, a, w0 = SEED * 1.7, m, an = atan2(F.ty, F.tx), px, py, hard;
    function edge(u) { return s0 * F.er + (bulge || 0) * F.er * u * u * side * -1 + F.er * (0.06 * sin(u * 2.3 + w0) + 0.035 * sin(u * 6.1 + w0 * 2.1) + 0.014 * sin(u * 17 + w0)); }
    for (q = 0; q < 6; q++) {
      a = []; for (j = 0; j <= n; j++) { u = j / n * 2 - 1; hard = 0.25 + 0.75 * abs(sin(u * 1.9 + w0)); s = edge(u) - side * (q - 2.5) * 0.045 * F.er * hard; u *= F.et * 1.05; a.push(F.x + F.lx * s + F.tx * u, F.y + F.ly * s + F.ty * u); }
      s = side * F.er * 1.6; u = F.et * 1.2; a.push(F.x + F.lx * s + F.tx * u, F.y + F.ly * s + F.ty * u, F.x + F.lx * s - F.tx * u, F.y + F.ly * s - F.ty * u);
      g.globalAlpha = GA * (q < 5 ? 0.3 : 0.75); P(a, c);
    }
    m = clamp(Math.round(F.et * F.er * 60), 14, 260);
    for (j = 0; j < m; j++) { q = rnd(SEED + j * 1.9); u = q * 2 - 1; s = edge(u) - side * F.er * 0.2 * (rnd(SEED + j * 4.7) - 0.3); px = F.x + F.lx * s + F.tx * u * F.et; py = F.y + F.ly * s + F.ty * u * F.et; g.globalAlpha = GA * (0.25 + 0.45 * rnd(SEED + j * 7.3)); dab(px, py, an + (rnd(SEED + j) - 0.5) * 0.7, clamp(F.et * 0.22, 0.05, 0.34) * (0.4 + rnd(SEED + j * 3)), clamp(F.er * 0.035, 0.006, 0.026), c); }
    g.globalAlpha = GA; SEED += 5.1;
  }
  function tones(F, c, k, bulge) {                           // needs an active clip on the shape
    var big = min(F.er, F.et) * SC, i, n, an = atan2(F.ty, F.tx), u, s;
    if (!hex(c)) return;
    region(F, 0.02, -1, sh(c, -k * 0.75), bulge);
    region(F, 0.5, 1, sh(c, k * 0.62), bulge);
    if (big > 5) region(F, -0.5, -1, sh(c, -k * 1.55), bulge);
    if (big > 5) region(F, 0.84, 1, sh(c, k * 1.25), bulge);
    if (big > 9) region(F, -0.9, -1, mix(sh(c, -k * 0.9), '#c47a42', 0.34), 0);       // sand throws light back into the shadow
    if (big > 7) for (i = 0, n = clamp(Math.round(F.er * F.et * 9), 3, 34); i < n; i++) { u = (rnd(SEED + i * 1.9) * 2 - 1) * F.et; s = (rnd(SEED + i * 4.1) * 2 - 1); al(0.5); dab(F.x + F.lx * s * F.er + F.tx * u, F.y + F.ly * s * F.er + F.ty * u, an + (rnd(SEED + i) - 0.5) * 0.5, clamp(F.et * 0.5, 0.08, 0.62) * (0.5 + rnd(SEED + i * 3)), clamp(F.er * 0.07, 0.012, 0.05), i % 5 === 0 ? mix(c, '#d08a4a', 0.4) : sh(c, s * k * 1.1 + (rnd(SEED + i * 5) - 0.5) * 0.3)); }
    al(1); SEED += 7.7;
  }
  function frame(x0, x1, y0, y1, lx, ly) { var w = (x1 - x0) / 2, h = (y1 - y0) / 2; lx *= MIR; return { x: x0 + w, y: y0 + h, lx: lx, ly: ly, tx: ly, ty: -lx, er: abs(lx) * w + abs(ly) * h, et: abs(ly) * w + abs(lx) * h }; }
  function loose(a, c, k) {                                  // a few strokes that miss the edge
    var n = a.length / 2, i, j, l, m = min(4, floor(n / 2)), an;
    for (i = 0; i < m; i++) { j = floor(rnd(SEED + i * 2.3) * n); l = (j + 1) % n; an = atan2(a[l * 2 + 1] - a[j * 2 + 1], a[l * 2] - a[j * 2]); dab((a[j * 2] + a[l * 2]) / 2, (a[j * 2 + 1] + a[l * 2 + 1]) / 2, an, 0.16 + rnd(SEED + i) * 0.3, 0.03, sh(c, i % 2 ? -k : k * 0.5)); }
  }
  function PG(a, c, k) {                                     // lit polygon
    var b = bb(a, 1), h = bb(a, 0); k = k || 0.3;
    if (!cur) { P(a, vg(b[0], b[1], sh(c, k * 0.8), sh(c, -k * 1.3), c)); return; }
    if (!hex(c)) { P(a, c); return; }
    SEED = 1 + abs(a[0] * 3.1 + a[1] * 7.7) + a.length; if ((h[1] - h[0]) * (b[1] - b[0]) > 0.5) loose(a, c, k); P(a, c); clipP(a, function () { tones(frame(h[0], h[1], b[0], b[1], -0.5, 0.866), c, k, 0.1); });
  }
  function SG(a, c, k) {                                     // lit blob
    var b = bb(a, 1), h = bb(a, 0); k = k || 0.3;
    if (!cur) { S(a, vg(b[0], b[1], sh(c, k * 0.8), sh(c, -k * 1.3), c)); return; }
    S(a, c); if (!hex(c)) return;
    SEED = 2 + abs(a[0] * 3.1 + a[1] * 7.7) + a.length; g.save(); g.clip(); tones(frame(h[0], h[1], b[0], b[1], -0.5, 0.866), c, k, 0.28); g.restore();
  }
  function boxP(x, y, w, h) { return [x, y, x + w, y, x + w, y + h, x, y + h]; }
  function RG(x, y, w, h, c, k) { PG(boxP(x, y, w, h), c, k || 0.28); }        // lit plate
  function CY(x, y, w, h, c) {                               // lying cylinder: long strokes along it
    if (!cur || !hex(c)) { R(x, y, w, h, sh(c, -0.5)); R(x, y + h * 0.3, w, h * 0.7, c); R(x, y + h * 0.66, w, h * 0.2, sh(c, 0.34)); return; }
    SEED = 3 + abs(x * 5.3 + y * 9.1); R(x, y, w, h, c); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); var F = frame(x, x + w, y, y + h, 0, 1);
    region(F, 0.12, -1, sh(c, -0.34)); region(F, -0.42, -1, sh(c, -0.72)); region(F, -0.86, -1, mix(sh(c, -0.5), '#c47a42', 0.3)); region(F, 0.34, 1, sh(c, 0.26)); if (h * SC > 8) { region(F, 0.62, 1, sh(c, 0.55)); region(F, 0.84, 1, sh(c, 0.1)); } g.restore();
  }
  function CX(x, y, w, h, c) {                               // standing cylinder
    if (!cur || !hex(c)) { R(x, y, w, h, c); R(MIR > 0 ? x + w * 0.55 : x, y, w * 0.45, h, sh(c, -0.5)); R(MIR > 0 ? x + w * 0.14 : x + w * 0.66, y, w * 0.2, h, sh(c, 0.36)); return; }
    SEED = 4 + abs(x * 5.3 + y * 9.1); R(x, y, w, h, c); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); var F = frame(x, x + w, y, y + h, -1, 0);
    region(F, 0.06, -1, sh(c, -0.36)); region(F, -0.44, -1, sh(c, -0.74)); region(F, -0.86, -1, mix(sh(c, -0.5), '#c47a42', 0.3)); region(F, 0.36, 1, sh(c, 0.28)); if (w * SC > 8) { region(F, 0.64, 1, sh(c, 0.55)); region(F, 0.86, 1, sh(c, 0.1)); } g.restore();
  }
  function SP(x, y, r, c) {                                  // sphere: crescent shadow, chipped highlight
    C(x, y, r, c);
    if (!cur || !hex(c) || r * SC < 5) { g.fillStyle = sh(c, -0.5); g.beginPath(); g.arc(x, y, r, -PI * 0.75, PI * 0.25); g.closePath(); if (MIR > 0) g.fill(); C(x - r * 0.3 * MIR, y + r * 0.35, r * 0.34, sh(c, 0.5)); return; }
    SEED = 5 + abs(x * 5.3 + y * 9.1); g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); var F = frame(x - r, x + r, y - r, y + r, -0.6, 0.8); F.er = F.et = r;
    region(F, -0.02, -1, sh(c, -0.36), 0.5); region(F, -0.42, -1, sh(c, -0.7), 0.5); region(F, -0.86, -1, mix(sh(c, -0.5), '#c47a42', 0.35), 0.3); region(F, 0.36, 1, sh(c, 0.3), 0.4);
    P([x - r * 0.52 * MIR, y + r * 0.3, x - r * 0.3 * MIR, y + r * 0.62, x + r * 0.02 * MIR, y + r * 0.66, x - r * 0.24 * MIR, y + r * 0.4], sh(c, 0.72)); g.restore();
  }
  function dustUp(b) {                                       // road dust that has climbed up from the ground
    var i, n = clamp(Math.round((b[2] - b[0]) * 16), 8, 90), x, y, u;
    if (!g.save) return;
    g.save(); g.globalCompositeOperation = 'source-atop';
    for (i = 0; i < n; i++) { u = rnd(i * 2.9 + b[0]); x = lerp(b[0], b[2], rnd(i * 1.3 + b[2])); y = b[1] + u * u * 1.5; al(0.42 * (1 - u * 0.8)); dab(x, y, (rnd(i) - 0.5) * 0.5, 0.25 + rnd(i * 7) * 0.4, 0.05, i % 3 ? '#d9a566' : '#b97f4a'); }
    al(1); g.restore();
  }
  function bar(x0, y0, x1, y1, w, c) {                       // round-shaded strut
    var l = sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
    if (l < 1e-3) return;
    g.save(); g.translate(x0, y0); g.rotate(atan2(y1 - y0, x1 - x0));
    if (cur) CY(-w * 0.25, -w / 2, l + w * 0.5, w, c); else { R(-w * 0.25, -w / 2, l + w * 0.5, w, sh(c, -0.35)); R(-w * 0.25, -w * 0.12, l + w * 0.5, w * 0.62, c); R(-w * 0.25, w * 0.2, l + w * 0.5, w * 0.16, sh(c, 0.4)); }
    g.restore();
  }
  function rv(x0, y0, x1, y1, n, r) { r = r || 0.035; for (var i = 0; i < n; i++) { var q = rnd(x0 * 3 + y0 * 5 + i * 1.7); if (q < 0.16) continue; var u = n > 1 ? i / (n - 1) : 0, x = lerp(x0, x1, u) + (q - 0.5) * r * 0.5, y = lerp(y0, y1, u); C(x + r * 0.35 * MIR, y - r * 0.4, r * 1.1, 'rgba(34,12,40,0.6)'); C(x, y, r * (0.8 + q * 0.3), q > 0.7 ? '#a8804e' : '#7d6a5c'); if (q > 0.45) C(x - r * 0.25 * MIR, y + r * 0.3, r * 0.42, '#f3d6a0'); } }
  function seam(a, w) { w = w || 0.035; for (var i = 2; i < a.length; i += 2) { var dx = a[i] - a[i - 2], dy = a[i + 1] - a[i - 1], l = sqrt(dx * dx + dy * dy), an = atan2(dy, dx), m = max(1, Math.round(l / 0.55)), j; for (j = 0; j < m; j++) { var u = (j + 0.5) / m; dab(a[i - 2] + dx * u, a[i - 1] + dy * u, an + (rnd(i + j * 3 + a[0]) - 0.5) * 0.05, l / m * 1.25, w * (0.6 + 0.5 * rnd(j + a[1])), 'rgba(34,12,34,0.72)'); } } g.save(); g.translate(0.025 * MIR, -0.03); L(a, w * 0.4, 'rgba(255,214,150,0.22)'); g.restore(); }
  function streak(x, y, w, h, n, seed, c) {                  // rust and soot running down from the top edge
    for (var i = 0; i < n; i++) {
      var u = rnd(seed + i * 1.7), l = h * (0.25 + 0.7 * rnd(seed + i * 3.3)), ww = 0.03 + 0.08 * rnd(seed + i * 5.9);
      var sx = x + u * (w - ww); P([sx, y + h, sx + ww, y + h, sx + ww * 0.7, y + h - l * 0.6, sx + ww * 0.45, y + h - l, sx + ww * 0.15, y + h - l * 0.55], c || (i % 3 ? 'rgba(104,40,20,0.42)' : 'rgba(58,20,40,0.38)'));
    }
  }
  function chips(x, y, w, h, n, seed, c) {                   // chipped paint, dents
    for (var i = 0; i < n; i++) {
      var cx = x + rnd(seed + i * 2.1) * w, cy = y + rnd(seed + i * 4.7) * h, r = 0.03 + rnd(seed + i * 6.1) * 0.09;
      P([cx - r, cy, cx - r * 0.2, cy + r * 0.7, cx + r * 0.9, cy + r * 0.3, cx + r * 0.6, cy - r * 0.6, cx - r * 0.4, cy - r * 0.5], c || (i % 3 ? 'rgba(82,32,26,0.5)' : 'rgba(255,214,150,0.34)'));
    }
  }
  function hole(x, y, w, h, seed) {                          // torn sheet metal: a jagged slit, tongues bent outwards, ribs and embers in the dark
    var i, n = 11, a = [], q, an, r, px, py, m = rnd(seed) * 0.8 - 0.4, X = function (u, v) { return x + (u * cos(m) - v * sin(m)) * w * 0.5; }, Y = function (u, v) { return y + (u * sin(m) + v * cos(m)) * h * 0.5; };
    for (i = 0; i < n; i++) { an = i * TAU / n; r = i % 2 ? 0.55 + rnd(seed + i) * 0.2 : 0.95 + rnd(seed + i * 1.9) * 0.4; a.push(X(cos(an) * r * 1.15, sin(an) * r * 0.8), Y(cos(an) * r * 1.15, sin(an) * r * 0.8)); }
    for (i = 0; i < 9; i++) { an = i * 0.7 + seed; dab(X(cos(an) * 0.9, sin(an) * 0.7), Y(cos(an) * 0.9, sin(an) * 0.7), an, w * 0.5, h * 0.07, 'rgba(30,12,32,0.35)'); }      // soot
    P(a, '#160812'); g.save(); g.beginPath(); g.moveTo(a[0], a[1]); for (i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); if (g.clip) g.clip();
    P([X(-1.3, -1.2), Y(-1.3, -1.2), X(-0.8, -0.2), Y(-0.8, -0.2), X(-0.1, -0.45), Y(-0.1, -0.45), X(0.5, -0.1), Y(0.5, -0.1), X(1.4, -1.2), Y(1.4, -1.2)], '#7a2418'); P([X(-0.9, -1.2), Y(-0.9, -1.2), X(-0.4, -0.5), Y(-0.4, -0.5), X(0.2, -0.65), Y(0.2, -0.65), X(0.8, -1.2), Y(0.8, -1.2)], '#e2641e');
    L([x - w * 0.16, y - h, x - w * 0.06, y + h], w * 0.07, '#2c1a22'); L([x - w, y + h * 0.08, x + w, y + h * 0.16], h * 0.07, '#3a2228'); g.restore();
    for (i = 1; i < n; i += 2) { q = (i + 1) % n; px = a[i * 2]; py = a[i * 2 + 1]; an = atan2(py - y, px - x); r = min(w, h) * (0.14 + rnd(seed + i * 3) * 0.22); var bx = px + cos(an + 0.4) * r * 1.4, by = py + sin(an + 0.4) * r * 1.4, lit = (px - x) * MIR < (py - y); P([lerp(px, a[i * 2 - 2], 0.5), lerp(py, a[i * 2 - 1], 0.5), px, py, lerp(px, a[q * 2], 0.5), lerp(py, a[q * 2 + 1], 0.5), bx, by], lit ? '#b89a74' : '#4a3038'); dab((px + bx) / 2, (py + by) / 2, an, r, r * 0.12, lit ? '#f0dcae' : '#7a5648'); }
  }
  function crack(a, hot) {                                   // a branching crack: tapered, crooked, splintered edges; glowing when the damage is deep
    var i, k, q = 0, x, y, nx, ny, u, an, l, n = a.length / 2 - 1, w, pts = [a[0], a[1]];
    for (i = 0; i < n; i++) for (k = 1; k <= 4; k++) { u = k / 4; nx = -(a[i * 2 + 3] - a[i * 2 + 1]); ny = a[i * 2 + 2] - a[i * 2]; l = k < 4 ? (rnd(a[0] * 9 + i * 7 + k) - 0.5) * 0.45 : 0; pts.push(lerp(a[i * 2], a[i * 2 + 2], u) + nx * l, lerp(a[i * 2 + 1], a[i * 2 + 3], u) + ny * l); }
    n = pts.length / 2 - 1;
    for (k = 0; k < (hot ? 3 : 2); k++) for (i = 0; i < n; i++) {
      x = pts[i * 2]; y = pts[i * 2 + 1]; nx = pts[i * 2 + 2]; ny = pts[i * 2 + 3]; an = atan2(ny - y, nx - x); l = sqrt((nx - x) * (nx - x) + (ny - y) * (ny - y)); w = 0.05 * sin((i + 0.8) / (n + 0.6) * PI) + 0.012;
      if (k === 0) { dab((x + nx) / 2 - 0.02, (y + ny) / 2 + 0.025, an, l * 1.5, w * 1.5, 'rgba(255,226,170,0.45)'); continue; }
      dab((x + nx) / 2, (y + ny) / 2, an, l * 1.7, k === 1 ? w * 1.5 : w * 0.7, k === 1 ? '#1c0c20' : (i % 2 ? '#e2541c' : '#ffb04a'));
      if (k === 1) { q = an + (i % 2 ? 0.9 : -0.9) + rnd(i + a[0]) * 0.4; u = 0.1 + rnd(i * 3 + a[1]) * 0.16; dab(nx + cos(q) * u * 0.45, ny + sin(q) * u * 0.45, q, u, 0.016, '#1c0c20'); }
    }
  }
  function planks(x, y, w, h, n, c, seed) { for (var i = 0; i < n; i++) { var hh = h / n; RG(x, y + i * hh, w, hh, sh(c, (rnd(seed + i) - 0.5) * 0.3), 0.18); L([x, y + i * hh, x + w, y + i * hh], 0.025, 'rgba(14,6,4,0.6)'); L([x + w * rnd(seed + i * 3), y + (i + 0.5) * hh, x + w * (0.2 + 0.7 * rnd(seed + i * 5)), y + (i + 0.45) * hh], 0.012, 'rgba(20,8,4,0.4)'); } }
  function hazard(x, y, w, h) { var i, n = max(3, Math.round(w / 0.28)), s = w / n; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip && g.clip(); R(x, y, w, h, '#d9a51f'); for (i = -1; i < n + 1; i++) P([x + i * s, y, x + (i + 0.5) * s, y, x + (i + 1) * s, y + h, x + (i + 0.5) * s, y + h], '#1b1512'); g.restore(); }
  function spike(x, y, dx, dy, w, c) { var l = sqrt(dx * dx + dy * dy) || 1, nx = -dy / l * w, ny = dx / l * w; P([x + nx, y + ny, x + dx, y + dy, x - nx, y - ny], sh(c || BONE, -0.28)); P([x + nx, y + ny, x + dx, y + dy, x + nx * 0.05, y + ny * 0.05], sh(c || BONE, 0.15)); }
  function lamp(x, y, r, c) { C(x, y, r * 1.5, '#1c1413'); A(x, y, r * 1.35, 0, TAU, r * 0.28, '#8c7a62'); SP(x, y, r, c || '#ffe2a0'); C(x, y, r * 0.45, '#fffbe8'); }
  function rope(a, w, c) { Q(a, w, sh(c || '#b39763', -0.45)); Q(a, w * 0.55, c || '#b39763'); }
  function star8(x, y, r, c) {                               // badge: a worn cog, every boss of the wasteland carries one
    g.save(); g.translate(x, y); g.fillStyle = c; for (var i = 0; i < 8; i++) { g.save(); g.rotate(i * TAU / 8 + 0.2); g.fillRect(-r * 0.17, r * 0.5, r * 0.34, r * (i === 3 ? 0.2 : 0.46)); g.restore(); }
    g.beginPath(); g.arc(0, 0, r * 0.68, 0, TAU); g.arc(0, 0, r * 0.3, TAU, 0, true); g.fill(); g.restore();
  }
  function mood(b, V) { return V.stun ? 's' : (V.wu > 0.2 || b.st === 'atk' ? 'a' : ''); }      // calm, furious, dazed: every face is painted three times
  function flick() { var t = tw(); return sin(t * 23) + sin(t * 7.3) > 0.5 ? 0.6 : 0.08; }        // the light behind a dazed eye fails
  function nod(px, py, ang, dy, fn, k) { g.save(); g.translate(px, py + (dy || 0)); g.rotate(ang); if (k) g.scale(k, k); g.translate(-px, -py); fn(); g.restore(); }      // turn a head about its neck

  // ---------------------------------------------------------------- live effects
  var FX2 = 12; function tw() { return floor(T * FX2) / FX2; }      // drawn effects move on twos
  function glowTex(c) {
    var s = glowSp[c], x, gr;
    if (s) return s;
    s = mk(96, 96); x = cx2(s); if (!x) return null;
    gr = x.createRadialGradient(48, 48, 0, 48, 48, 48);
    if (gr && gr.addColorStop) { gr.addColorStop(0, rgba(c, 0.62)); gr.addColorStop(0.22, rgba(c, 0.34)); gr.addColorStop(0.6, rgba(c, 0.10)); gr.addColorStop(1, rgba(c, 0)); x.fillStyle = gr; x.fillRect(0, 0, 96, 96); }
    for (var j = 0; j < 2; j++) { x.fillStyle = rgba(c, j ? 0.16 : 0.06); x.beginPath(); for (var i = 0; i < 11; i++) { var an = i * TAU / 11, r = (j ? 13 : 25) * (0.78 + 0.44 * rnd(i * 3.1 + j * 7)); x.lineTo(48 + cos(an) * r, 48 + sin(an) * r); } x.closePath(); x.fill(); }      // light painted as flat shapes, not only as haze
    return (glowSp[c] = s);
  }
  function glow(x, y, rx, ry, c, a) { if (ECHO || !(a > 0.015)) return; var t = glowTex(c); if (!t) return; g.globalCompositeOperation = 'lighter'; al(min(1, a)); g.drawImage(t, x - rx, y - ry, rx * 2, ry * 2); al(1); g.globalCompositeOperation = 'source-over'; }
  var smokeSp = {};
  function smokeTex(c, v) {                                  // a torn painted mass: ragged outline, its light side up left, wisps that come off; three drawings
    var key = c + v, s = smokeSp[key], x, i, j, a, r, q, m, px, py, pass, sd = v * 13.7 + 3;
    if (s) return s;
    s = mk(128, 128); x = cx2(s); if (!x) return null;
    function mass(cx, cy, rx, ry, col, seed, al0) { x.globalAlpha = al0; x.fillStyle = col; x.beginPath(); for (m = 0; m < 26; m++) { q = m * TAU / 26; r = 0.8 + 0.2 * sin(q * 2 + seed) + 0.14 * sin(q * 3 - seed * 1.7) + (rnd(m + seed) - 0.5) * 0.2; x.lineTo(cx + cos(q) * rx * r, cy + sin(q) * ry * r); } x.closePath(); x.fill(); }
    for (i = 0; i < 4; i++) { a = i * 1.7 + sd; mass(64 + cos(a) * (i ? 17 : 0), 66 + sin(a) * (i ? 12 : 0), 30 - i * 3, 22 - i * 2, sh(c, -0.35), sd + i * 3, 0.92); }
    x.globalCompositeOperation = 'source-atop';
    for (pass = 0; pass < 2; pass++) for (i = 0; i < 4; i++) { a = i * 1.7 + sd; mass(64 + cos(a) * (i ? 17 : 0) - 6 - pass * 7, 66 + sin(a) * (i ? 12 : 0) - 7 - pass * 6, (27 - i * 3) * (1 - pass * 0.4), (18 - i * 2) * (1 - pass * 0.35), pass ? sh(c, 0.42) : c, sd + i * 5 + pass, pass ? 0.6 : 0.85); }
    for (i = 0; i < 46; i++) { px = 30 + rnd(i + sd) * 68; py = 36 + rnd(i * 3 + sd) * 56; a = -0.5 + (rnd(i * 5) - 0.5) * 1.2; j = 5 + rnd(i * 7) * 12; x.globalAlpha = 0.4; x.fillStyle = py + px * 0.4 < 84 ? sh(c, 0.5) : sh(c, i % 2 ? -0.5 : 0.1); x.beginPath(); x.moveTo(px - cos(a) * j, py - sin(a) * j); x.quadraticCurveTo(px + sin(a) * 2, py - cos(a) * 2, px + cos(a) * j, py + sin(a) * j); x.quadraticCurveTo(px - sin(a) * 2, py + cos(a) * 2, px - cos(a) * j, py - sin(a) * j); x.fill(); }
    x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 0.8;      // torn edge
    for (i = 0; i < 16; i++) { a = i * TAU / 16 + rnd(i + sd); px = 64 + cos(a) * 43; py = 65 + sin(a) * 33; x.beginPath(); x.moveTo(px + cos(a) * 9, py + sin(a) * 9); x.lineTo(px - cos(a) * 11 - sin(a) * 4, py - sin(a) * 11 + cos(a) * 4); x.lineTo(px + sin(a) * 6, py - cos(a) * 6); x.closePath(); x.fill(); }
    return (smokeSp[key] = s);
  }
  function puff(x, y, r, a, c, rot) { var q = floor(num(rot, 0) * 2.3 + tw() * 4), t = smokeTex(c, ((q % 3) + 3) % 3); if (!t || a <= 0.03) return; a = min(1, a); g.save(); g.translate(x, y); g.rotate(sin(num(rot, 0) * 3.7) * 0.5); a = min(1, a * 1.5); g.scale(0.45 + 0.55 * a, -(0.45 + 0.55 * a)); al(0.4 + 0.52 * a); g.drawImage(t, -r * 1.4, -r * 1.4, r * 2.8, r * 2.8); g.restore(); al(1); }
  function smoke(x, y, k, seed, c, wind, n) { var t = tw(); n = (n || 5) + 2; for (var i = 0; i < n; i++) { var u = (t * 0.55 + i / n + seed) % 1; puff(x - (wind === undefined ? 2.6 : wind) * u * u * k - u * 0.5 * k + sin(t * 2 + i * 2 + seed) * 0.12 * k, y + u * 2.3 * k, (0.2 + u * 0.6) * k, 0.9 * (1 - u) * min(1, u * 8), c || '#3a2a36', i + 0.4); } }
  function steam(x, y, dx, dy, k, a) { var t = tw(); for (var i = 0; i < 4; i++) { var u = (t * 1.7 + i / 4) % 1; puff(x + dx * u, y + dy * u, (0.14 + u * 0.45) * k, a * (1 - u), '#e6d8bc', i); } }
  function flame(x, y, w, h, c, q) { P([x - w, y, x - w * 1.12, y + h * 0.3, x - w * 0.62, y + h * (0.5 + 0.12 * rnd(q)), x - w * 0.55, y + h * 0.34, x - w * 0.1 + (rnd(q + 3) - 0.5) * w * 0.9, y + h, x + w * 0.3, y + h * 0.45, x + w * 0.62, y + h * (0.62 + 0.14 * rnd(q + 5)), x + w * 1.08, y + h * 0.24, x + w, y], c); }
  function pict(id) { var A = RB.paint && RB.paint.art, r = A && !DENSE ? A(id) : null; return r && r.ready && r.img ? r.img : null; }      // a picture of the shared set, asked anew on every use
  function flTongue(x, y, w, h, n, flip) { var im = pict('boss/fl' + n % 6); if (!im) return false; g.save(); g.translate(x, y); g.scale(flip ? -1 : 1, -1); g.drawImage(im, -w * 1.75, -h * 1.22, w * 3.5, h * 1.24); g.restore(); return true; }
  function flBlast(x, y, l, w, n, flip) { var im = pict('boss/fj' + n % 4); if (!im) return false; g.save(); g.translate(x, y); g.scale(1, flip ? 1 : -1); g.drawImage(im, -l, -w, l, w * 2); g.restore(); return true; }      // nozzle at (x, y), blows towards -x
  function posMod(n, k) { n = floor(n) % k; return n < 0 ? n + k : n; }
  function fire(x, y, w, h, seed) {                          // flame, base centre at (x,y): three flat angular tones, redrawn twelve times a second
    var q = floor(T * FX2) + seed * 7, i, k;
    glow(x, y + h * 0.4, w * 2.6, h * 1.2, EMBER, 0.6); if (flTongue(x, y, w, h, posMod(q, 6), posMod(seed, 2))) return;
    flame(x, y, w, h, '#b8301c', q); flame(x, y, w * 0.7, h * 0.68, '#ff8a24', q + 1); flame(x, y, w * 0.38, h * 0.38, '#ffe9a0', q + 2);
    for (i = 0; i < 2; i++) { k = (tw() * 1.3 + i * 0.5 + seed) % 1; al(1 - k); g.save(); g.translate(x + sin(i * 5 + seed + q) * w * 0.8, y + h * (0.5 + k)); g.rotate(q + i); P([-0.05, 0, 0, 0.035, 0.05, 0, 0, -0.035], '#ffc65a'); g.restore(); } al(1);
  }
  function jet(x, y, l, w, seed) {                           // exhaust flame towards -x
    var q = floor(T * FX2) + seed * 5; glow(x - l * 0.4, y, l, w * 3.4, FIRE, 0.6); if (flBlast(x + 0.04, y, l * 1.25, w * 2.6, posMod(q, 4), posMod(q, 2))) return;
    for (var i = 0; i < 3; i++) { var k = [1, 0.66, 0.36][i], f = 0.84 + 0.3 * rnd(q + i); P([x, y - w * k, x - l * 0.34 * k, y - w * k * 1.15, x - l * 0.52 * k, y - w * k * 0.5, x - l * 0.78 * k * f, y - w * k * 0.62, x - l * k * f, y, x - l * 0.62 * k * f, y + w * k * 0.4, x - l * 0.42 * k, y + w * k * 1.1, x, y + w * k], ['#b8301c', '#ff8a24', '#ffe9a0'][i]); }
  }
  function sparks(x, y, seed) {                              // a drawn burst: wedges, three drawings long
    var u = (tw() * 1.7 + seed) % 1, k, i, a, d;
    if (u > 0.3) return;
    k = u / 0.3; glow(x, y, 0.7 * (1 - k), 0.7 * (1 - k), GOLD, 0.8);
    for (i = 0; i < 7; i++) { a = i * 0.9 + seed * 5; d = 0.2 + k * (0.6 + rnd(i + seed) * 0.6); dab(x + cos(a) * d, y + sin(a) * d - k * k * 0.5, a, 0.3 * (1 - k * 0.6), 0.04, i % 2 ? '#ffdf8a' : '#ff9a3a'); }
  }
  function eye(x, y, w, h, c, a) { glow(x, y, w * 3.4, h * 4.2, c, a); E(x, y, w * 0.5, h * 0.5, sh(c, 0.45)); E(x, y, w * 0.24, h * 0.26, '#fffbe6'); }
  function arcFx(x0, y0, x1, y1, w, c, seed) {               // a flickering electric arc
    var i, n = 6, a = [x0, y0], f = floor(T * 24) + seed, q = c === GOLD || c === EMBER || DENSE || !RB.paint || !RB.paint.art ? null : RB.paint.art('hit/bolt_' + (f % 2 ? 'b' : 'a')), l;
    if (q && q.ready && q.img) { l = sqrt((x0 - x1) * (x0 - x1) + (y0 - y1) * (y0 - y1)) / 340; g.save(); al(1); g.translate(x1, y1); g.rotate(atan2(y0 - y1, x0 - x1) - PI / 2); g.scale((f % 4 > 1 ? -1 : 1) * max(l, 0.006 + w * 0.1), -l); g.drawImage(q.img, -q.px, -q.py, q.w, q.h); g.restore(); return; }      // the painted lightning
    for (i = 1; i < n; i++) a.push(lerp(x0, x1, i / n) + (rnd(f + i * 3.1) - 0.5) * 0.4, lerp(y0, y1, i / n) + (rnd(f + i * 7.7) - 0.5) * 0.4);
    a.push(x1, y1); al(0.35); L(a, w * 4, c); al(1); L(a, w, '#ffffff');
  }
  function cloth(x, y, w, h, c, seed, tear, cb) {            // a flag / cape streaming to -x from the pole edge (x, y = top)
    var i, n = 7, u, ph = T * 7 + seed, top = [], bot = [];
    for (i = 0; i <= n; i++) { u = i / n; top.push(x - w * u, y + sin(ph - u * 4.4) * 0.16 * u * h + u * u * 0.05); bot.push(x - w * u + (i === n ? 0.12 * (tear || 0) : 0), y - h * (1 - 0.12 * u) + sin(ph - u * 4.4 - 0.4) * 0.17 * u * h + ((i % 2) ? (tear || 0) * 0.3 * u * h : 0)); }
    g.fillStyle = sh(c, -0.25); g.beginPath(); g.moveTo(top[0], top[1]); for (i = 2; i < top.length; i += 2) g.lineTo(top[i], top[i + 1]); for (i = bot.length - 2; i >= 0; i -= 2) g.lineTo(bot[i], bot[i + 1]); g.closePath(); g.fill();
    for (i = 0; i < n; i++) { al(0.55 * (0.5 + 0.5 * sin(ph - (i + 0.5) / n * 4.4 + 1.2))); P([top[i * 2], top[i * 2 + 1], top[i * 2 + 2], top[i * 2 + 3], bot[i * 2 + 2], bot[i * 2 + 3], bot[i * 2], bot[i * 2 + 1]], sh(c, 0.28)); } al(1);
    L(top, 0.025, sh(c, 0.4));
    if (cb) { g.save(); g.translate(x - w * 0.52, y - h * 0.48 + sin(ph - 2.2) * 0.09 * h); g.rotate(cos(ph - 2.2) * -0.1); cb(min(w, h) * 0.34); g.restore(); }
  }
  function skull(r, c) { C(0, r * 0.2, r * 0.72, c); R(-r * 0.4, -r * 0.72, r * 0.8, r * 0.5, c); C(-r * 0.28, r * 0.18, r * 0.2, '#14100f'); C(r * 0.28, r * 0.18, r * 0.2, '#14100f'); L([-r * 0.14, -r * 0.7, -r * 0.14, -r * 0.45], r * 0.08, '#14100f'); L([r * 0.14, -r * 0.7, r * 0.14, -r * 0.45], r * 0.08, '#14100f'); }
  function chainL(x0, y0, x1, y1, sag, seed) { var i, n = max(4, Math.round(sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) / 0.125)), sw = sin(T * 2.4 + seed) * 0.12; for (i = 0; i <= n; i++) { var u = i / n, k = sin(u * PI), x = lerp(x0, x1, u) + sw * k, y = lerp(y0, y1, u) - sag * k; if (i % 2) E(x, y, 0.085, 0.045, '#3a3230'); else { E(x, y, 0.07, 0.07, '#8f8374'); C(x, y, 0.03, '#241c1a'); } } }
  function hang(x, y, len, seed, end) { var a = sin(T * 2.1 + seed) * 0.22, x1 = x + sin(a) * len, y1 = y - cos(a) * len; chainL(x, y, x1, y1, 0, seed); if (end) { g.save(); g.translate(x1, y1); g.rotate(a); end(); g.restore(); } }
  function word(s, x, y, size, c) { if (ECHO) return; g.save(); g.translate(x, y); g.scale(size / 40 * MIR, -size / 40); g.font = 'bold 40px "Arial Black", Impact, "Helvetica Neue", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillText(s, 2, 3); g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); }

  // ---------------------------------------------------------------- shared machine parts
  function wheelSp(r, hub, spikes, style, vr) {
    return bake('wh' + r + hub + (spikes || 0) + (style || '') + (vr || ''), [-r * 1.36, -r * 1.36, r * 1.36, r * 1.36], function () {
      var i, a, q, n = style === 'spoke' ? 10 : 6;
      if (spikes) for (i = 0; i < spikes; i++) { a = i * TAU / spikes; spike(cos(a) * r * 0.9, sin(a) * r * 0.9, cos(a) * r * 0.42, sin(a) * r * 0.42, r * 0.13); }
      if (style === 'spoke') {                              // iron locomotive / cart wheel
        var sd = 11 + (vr || 0) * 37, p = [], k, z; for (i = 0; i < 40; i++) { a = i * TAU / 40; q = r * (0.965 + 0.035 * rnd(sd + i) - (rnd(sd + i * 3) > 0.92 ? 0.045 : 0)); p.push(cos(a) * q, sin(a) * q); } P(p, '#1d1418');
        a = rnd(sd); for (i = 0; i < 6; i++) { q = a + TAU / 6 * (0.86 + 0.28 * rnd(sd + i * 5)); if (i === 5) q = rnd(sd) + TAU; var fe = []; for (k = 0; k <= 7; k++) fe.push(cos(a + (q - a - 0.03) * k / 7) * r * 0.92, sin(a + (q - a - 0.03) * k / 7) * r * 0.92); for (k = 7; k >= 0; k--) fe.push(cos(a + (q - a - 0.03) * k / 7) * r * (0.71 + 0.02 * rnd(sd + k + i)), sin(a + (q - a - 0.03) * k / 7) * r * (0.71 + 0.02 * rnd(sd + k + i))); PG(fe, sh(hub, [0.06, -0.22, -0.05, 0.14, -0.3, -0.12][(i + sd) % 6]), 0.4); k = (a + q) / 2; dab(cos(k) * r * 0.82, sin(k) * r * 0.82, k + PI / 2, r * 0.34, r * 0.025, sh(hub, -0.5)); C(cos(a + 0.09) * r * 0.82, sin(a + 0.09) * r * 0.82, r * 0.028, '#2a2022'); a = q; }      // felloes, each its own piece of wood
        a = rnd(sd + 2) * 2; z = a + TAU - 0.2; for (i = 0; i < 14 && a < z; i++) { q = min(z - a, 0.36 + rnd(sd + i * 7) * 0.42); A(0, 0, r * (0.945 - 0.012 * rnd(sd + i)), a, a + q, r * (0.055 + 0.03 * rnd(sd + i * 2)), ['#5c5054', '#6d4634', '#4a4048', '#7d6a5c'][floor(rnd(sd + i * 4) * 4) % 4]); if (i % 3 === 0) A(0, 0, r * 0.965, a + 0.06, a + q * 0.5, r * 0.018, '#b8a084'); a += q + (i % 4 === 2 ? 0.16 : 0.02); }      // iron tyre: dented, rusted, in places gone
        C(0, 0, r * 0.7, '#120a10');
      } else {
        C(0, 0, r * 0.95, '#241a20'); for (i = 0; i < 17; i++) { a = (i + (rnd(i * 3 + r) - 0.5) * 0.5) * TAU / 17; q = rnd(i * 7 + r); if (q > 0.88) continue; g.save(); g.rotate(a); PG([r * 0.8, -r * (0.07 + q * 0.05), r * (0.96 + q * 0.06), -r * (0.05 + q * 0.04), r * (0.98 + q * 0.04), r * 0.06, r * 0.8, r * (0.06 + q * 0.05)], q > 0.5 ? '#4a3a3a' : '#3a2c34', 0.4); g.restore(); }
        for (i = 0; i < 46; i++) { a = rnd(i * 1.7) * TAU; q = 0.68 + rnd(i * 3.1) * 0.28; al(0.6); dab(cos(a) * r * q, sin(a) * r * q, a + PI / 2, r * (0.1 + rnd(i) * 0.25), r * 0.022, ['#a8764a', '#6d4c40', '#c99a62', '#1a1018'][i % 4]); } al(1);
        A(0, 0, r * 0.76, 0, TAU, r * 0.05, '#3a322c'); C(0, 0, r * 0.66, sh(hub, -0.1)); C(0, 0, r * 0.56, '#191314');
      }
      if (style === 'spoke') {
        for (i = 0; i < 9; i++) {                              // spokes: crooked, one patched with iron, one snapped, one bound with rope
          a = i * TAU / 9 + (rnd(sd + i * 9) - 0.5) * 0.16; k = (i + (vr || 0) * 2) % 9; q = 0.055 + 0.035 * rnd(sd + i * 6); g.save(); g.rotate(a);
          if (k === 3) { PG([0, -r * 0.05, r * 0.72, -r * 0.045, r * 0.72, r * 0.04, 0, r * 0.05], '#6a6068', 0.5); C(r * 0.6, 0, r * 0.03, '#d8b890'); C(r * 0.36, 0, r * 0.03, '#d8b890'); }
          else if (k === 6) { PG([0, -r * q, r * 0.36, -r * q * 0.9, r * 0.5, -r * 0.01, r * 0.4, r * 0.005, r * 0.46, r * 0.05, r * 0.33, r * q, 0, r * q], sh(hub, -0.05), 0.4); PG([r * 0.72, -r * q, r * 0.6, -r * 0.02, r * 0.64, r * 0.02, r * 0.72, r * q], sh(hub, -0.2), 0.4); }
          else { PG([0, -r * q * 1.2, r * 0.36, -r * q * 0.8, r * 0.72, -r * q * 1.1, r * 0.72, r * q, r * 0.38, r * q * 0.7, 0, r * q * 1.2], sh(hub, [0.1, -0.2, 0, -0.32, 0.05, -0.12][(i * 5 + sd) % 6]), 0.45); if (k === 1) for (z = 0; z < 4; z++) L([r * (0.4 + z * 0.045), -r * q * 1.2, r * (0.42 + z * 0.045), r * q * 1.2], r * 0.032, z % 2 ? '#c8a878' : '#9a7850'); else dab(r * 0.42, -r * q * 0.3, 0.03, r * 0.36, r * 0.018, sh(hub, 0.35)); }
          g.restore();
        }
        for (i = 0; i < 34; i++) { k = [0.4, 2.7, 4.6][i % 3] + (rnd(sd + i * 2) - 0.5) * 1.1; q = r * (0.76 + rnd(sd + i * 3) * 0.2); al(0.85); dab(cos(k) * q, sin(k) * q, k + PI / 2 + (rnd(i) - 0.5), r * (0.08 + rnd(i + sd) * 0.16), r * (0.03 + rnd(i * 2) * 0.04), ['#7a5638', '#5a3c30', '#96704a'][i % 3]); } al(1);      // caked mud
      } else for (i = 0; i < n; i++) { a = i * TAU / n + (vr ? (rnd(i * 3 + vr * 11) - 0.5) * 0.34 : 0); g.save(); g.rotate(a); q = rnd(i * 5 + r) * 0.03; if (vr && i === vr) { PG([0, -r * 0.05, r * 0.7, -r * 0.05, r * 0.7, r * 0.05, 0, r * 0.05], '#8a7a6c', 0.5); C(r * 0.5, 0, r * 0.035, '#2a2022'); g.restore(); continue; } if (vr === 3 && i === 5) { PG([0, -r * 0.1, r * 0.34, -r * 0.06, r * 0.44, 0, r * 0.32, r * 0.07, 0, r * 0.1], sh(hub, -0.2), 0.4); g.restore(); continue; } PG([0, -r * 0.11, r * 0.4, -r * (0.05 + q), r * 0.7, -r * (0.075 - q), r * 0.7, r * 0.06, r * 0.4, r * (0.06 - q), 0, r * 0.1], sh(hub, [0.08, -0.14, -0.02, -0.3, 0.02, -0.1][i % 6]), 0.4); dab(r * (0.3 + q * 4), 0, 0.3, r * 0.3, r * 0.03, '#8a5a3a'); L([r * 0.1, r * 0.03, r * 0.68, r * 0.02], r * 0.03, sh(hub, 0.35)); g.restore(); }
      SP(0, 0, r * 0.26, hub); C(0, 0, r * 0.13, '#241a18'); for (i = 0; i < 6; i++) { a = i * TAU / 6; C(cos(a) * r * 0.19, sin(a) * r * 0.19, r * 0.03, '#e2cda6'); }
    }, { light: 0, rim: 0, line: 0.03 });
  }
  function wheelLight(r) {                                   // stays put while the wheel turns
    return bake('wl' + r, [-r, -r, r, r], function () {
      clipS([-r, -r, -r * 1.05, 0, -r, r, 0, r * 1.05, r, r, r * 1.05, 0, r, -r, 0, -r * 1.05], function () { C(0, 0, r, 'rgba(0,0,0,0.001)'); });
      g.save(); g.beginPath(); g.arc(0, 0, r * 0.97, 0, TAU); if (g.clip) g.clip();
      P([-r * 1.1, r * 1.1, r * 1.1, r * 1.1, r * 1.1, r * 0.1, r * 0.5, r * 0.22, 0, r * 0.3, -r * 0.6, r * 0.42, -r * 1.1, r * 0.4], 'rgba(28,10,36,0.5)'); P([r * 0.2, -r * 1.1, r * 0.55, -r * 0.4, r * 0.72, r * 0.2, r * 1.1, r * 0.2, r * 1.1, -r * 1.1], 'rgba(28,10,36,0.32)');
      P([-r, -r * 0.45, -r * 0.4, -r * 0.62, r * 0.4, -r * 0.66, r, -r * 0.5, r, -r * 1.1, -r, -r * 1.1], 'rgba(214,150,86,0.34)'); g.restore();
    }, { light: 0, rim: 0, line: 0, grain: 0 });
  }
  function wheel(V, x, y, r, rot, hub, spikes, style) {
    var d = V.gdrop ? num(V.gdrop(MIR < 0 ? -x : x, 0.25, 0.85), 0) : 0;
    if (d > 0.04) { R(x - r * 0.16, y - d, r * 0.32, d + r * 0.2, '#1d1716'); R(x - r * 0.06, y - d, r * 0.1, d + r * 0.2, '#6d655c'); }
    put(wheelSp(r, hub, spikes, style, style === 'spoke' ? (x >= 0 ? 1 : 0) : (WV ? 1 + floor(abs(x) * 1.9 + (x < 0 ? 1 : 0)) % 3 : 0)), x, y - d, rot); put(wheelLight(r), x, y - d);
  }
  function gearSp(r, teeth, c, spokes) {
    return bake('gr' + r + teeth + c, [-r * 1.12, -r * 1.12, r * 1.12, r * 1.12], function () {
      var i, a, p = [], n = teeth * 6, q, w, h, sd = r * 31 + teeth;
      for (i = 0; i < n; i++) { a = i * TAU / n; q = floor(i / 6); w = i % 6; h = rnd(sd + q * 3.3); h = h > 0.93 ? 0.9 + rnd(i) * 0.03 : (h > 0.8 ? 0.98 : 1.06 + (rnd(sd + q) - 0.5) * 0.05); h = w > 0 && w < 4 ? h - (w === 3 ? rnd(sd + q * 7) * 0.05 : 0) : 0.87 + (rnd(sd + i) - 0.5) * 0.025; a += (rnd(sd + q * 5) - 0.5) * 0.25 / teeth; p.push(cos(a) * r * h, sin(a) * r * h); }
      PG(p, c, 0.5); for (i = 0; i < teeth; i++) dab(cos(i * TAU / teeth) * r * 0.8, sin(i * TAU / teeth) * r * 0.8, i * TAU / teeth + PI / 2 + (rnd(i) - 0.5) * 0.3, r * (0.16 + rnd(i * 3) * 0.2), r * 0.022, sh(c, i % 3 ? 0.45 : -0.6));
      A(0, 0, r * 0.62, 0, TAU, r * 0.05, sh(c, -0.55)); A(0, 0, r * 0.635, 1.7, 3.6, r * 0.025, sh(c, 0.6));
      g.save(); g.globalCompositeOperation = 'destination-out'; C(0, 0, r * 0.6, '#000'); g.restore();
      for (i = 0; i < (spokes || 5); i++) { a = i * TAU / (spokes || 5); g.save(); g.rotate(a); PG([0, -r * 0.09, r * 0.4, -r * 0.05, r * 0.65, -r * 0.1, r * 0.65, r * 0.1, r * 0.4, r * 0.06, 0, r * 0.09], sh(c, -0.12 + (i % 2) * 0.1), 0.45); g.restore(); }
      SP(0, 0, r * 0.24, c); C(0, 0, r * 0.09, '#1a1210');
    }, { rim: 0.5, line: 0.025, light: 0.4 });
  }
  function gear(x, y, r, teeth, c, rot, spokes) { put(gearSp(r, teeth, c, spokes), x, y, rot); }
  function weak(b, x, y, r) {                                // the weak point: a dim lens, blazing cyan in the opening
    var on = isWeak(b) || CTR, p = 0.8 + 0.2 * sin(T * 13);
    C(x, y, r * 1.34, '#140d0e'); A(x, y, r * 1.2, 0, TAU, r * 0.2, on ? sh(CYAN, 0.55) : '#8a6a4c');
    for (var i = 0; i < 6; i++) { var a = i * TAU / 6 + 0.3; C(x + cos(a) * r * 1.2, y + sin(a) * r * 1.2, r * 0.09, '#2a2020'); }
    if (on) {
      glow(x, y, r * 4.4 * p, r * 4.4 * p, CYAN, 0.95); C(x, y, r * 0.9, CYAN); P([x - r * 0.6, y, x - r * 0.2, y + r * 0.55, x + r * 0.45, y + r * 0.42, x + r * 0.6, y - r * 0.1, x + r * 0.1, y - r * 0.6, x - r * 0.42, y - r * 0.4], '#fffbe8');
    } else { C(x, y, r * 0.95, sh(CYAN, -0.82)); P([x - r * 0.7, y - r * 0.2, x - r * 0.4, y + r * 0.6, x + r * 0.4, y + r * 0.62, x + r * 0.5, y + r * 0.1, x - r * 0.1, y - r * 0.1], sh(CYAN, -0.58)); P([x - r * 0.52 * MIR, y + r * 0.2, x - r * 0.3 * MIR, y + r * 0.6, x + r * 0.02 * MIR, y + r * 0.66, x - r * 0.22 * MIR, y + r * 0.42], 'rgba(255,240,205,0.65)'); }
  }
  // a heavy cloak hanging to -x from (0,0): five torn panels in their own tones, painted once, moved by the wind in the game. n: seed, holes: burnt through
  function cloakSp(key, l, h, dark, base, lite, n, holes) {
    return bake(key + (holes ? 'b' : ''), [-l * 1.06, -h * 1.12, 0.3, 0.34], function () {
      var i, k, p, x0, x1, y;
      SG([0.12, 0.16, -l * 0.35, 0.2, -l * 0.8, -h * 0.1, -l, -h * 0.55, -l * 0.86, -h * 0.72, -l * 0.7, -h * 0.66, -l * 0.6, -h, -l * 0.42, -h * 0.84, -l * 0.26, -h * 1.02, -0.1, -h * 0.75, 0.1, -h * 0.5], dark, 0.5);
      // folds from the shoulder: each runs out into its own torn tongue; lit and shaded side by side
      layer(function () { for (i = 0; i < 6; i++) { k = i / 5; x0 = -l * (1.0 - 0.62 * k * k - 0.06 * rnd(n + i)); y = -h * (0.42 + 0.6 * sin(k * 1.9)) * (0.92 + 0.2 * rnd(n + i * 3)); x1 = 0.13 - k * 0.03; p = [lite, base, dark, sh(base, 0.12), sh(dark, 0.12), base][(i + n) % 6];
        PG([x1, 0.16 - k * 0.36 * h, -l * 0.34 * (1 - k * 0.4), 0.2 - k * 0.46 * h, x0 * 0.72, y * 0.55 + h * 0.16, x0 + l * 0.02, y + h * 0.2, x0 - l * 0.03, y + h * 0.02, x0 + l * 0.07, y + h * 0.08, x0 + l * 0.09, y - h * 0.12, x0 + l * 0.17, y + h * 0.02, x0 * 0.66 + l * 0.04, y * 0.66 - h * 0.1, -l * 0.26 * (1 - k * 0.3), -0.02 - k * 0.52 * h, x1, -k * 0.36 * h - h * 0.1], p, 0.35);
        P([x1, 0.02 - k * 0.36 * h, -l * 0.3 * (1 - k * 0.4), 0.02 - k * 0.5 * h, x0 * 0.7, y * 0.6, x0 + l * 0.12, y - h * 0.02, x0 * 0.62, y * 0.68 - h * 0.08, -l * 0.26 * (1 - k * 0.3), -0.02 - k * 0.52 * h, x1, -k * 0.36 * h - h * 0.1], sh(p, -0.5)); Q([x1, 0.13 - k * 0.36 * h, -l * 0.34 * (1 - k * 0.4), 0.17 - k * 0.46 * h, x0 * 0.72, y * 0.55 + h * 0.13], 0.03, sh(p, 0.45)); } }, { sh: 0.05 });
      if (holes) { g.save(); g.globalCompositeOperation = 'destination-out'; P([-l * 0.62, -h * 0.3, -l * 0.5, -h * 0.22, -l * 0.46, -h * 0.42, -l * 0.56, -h * 0.5], '#000'); P([-l * 0.34, -h * 0.55, -l * 0.27, -h * 0.5, -l * 0.3, -h * 0.7], '#000'); g.restore(); L([-l * 0.62, -h * 0.3, -l * 0.5, -h * 0.22, -l * 0.46, -h * 0.42], 0.03, '#ff8a3a'); }
    });
  }
  function cloak(sp, x, y, w, stretch) { var j = 0.06 * sin(T * 6.4 - 1.1); g.save(); g.translate(x, y); g.rotate(w * 0.5); g.transform(1 + (stretch || 0), 0, j, 1 + 0.1 * sin(T * 6.4 + 0.6), 0, 0); put(sp, 0, 0); g.restore(); }
  function isWeak(b) { return b.st === 'stun' || b.st === 'stagger'; }
  var CTR = false;
  function dmgOf(b) { var w = b.hpMax > 0 ? 1 - b.hp / b.hpMax : 0; return w > 0.75 ? 3 : (w > 0.48 ? 2 : (w > 0.22 ? 1 : 0)); }
  function clipS(a, fn) { var n = a.length / 2, i, j; g.save(); g.beginPath(); g.moveTo((a[0] + a[a.length - 2]) / 2, (a[1] + a[a.length - 1]) / 2); for (i = 0; i < n; i++) { j = (i + 1) % n; g.quadraticCurveTo(a[i * 2], a[i * 2 + 1], (a[i * 2] + a[j * 2]) / 2, (a[i * 2 + 1] + a[j * 2 + 1]) / 2); } g.closePath(); if (g.clip) g.clip(); fn(); g.restore(); }
  function clipP(a, fn) { g.save(); g.beginPath(); g.moveTo(a[0], a[1]); for (var i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); if (g.clip) g.clip(); fn(); g.restore(); }
  function dmgSp(name, D, box, fn) { return D > 0 ? bake(name + 'd' + D, box, function () { fn(D); }, { light: 0, rim: 0, line: 0, grain: 0 }) : null; }
  function plate(a, c, k, seed) {                            // armour plate: lit polygon, bevel seam, chips and rust runs
    var b = bb(a, 0), h = bb(a, 1), q = a.concat([a[0], a[1]]);
    PG(a, c, k);
    clipP(a, function () { chips(b[0], h[0], b[1] - b[0], h[1] - h[0], Math.round((b[1] - b[0]) * (h[1] - h[0]) * 2.2 + 2), seed || 1); streak(b[0], h[0], b[1] - b[0], h[1] - h[0], Math.round((b[1] - b[0]) * 2.4 + 1), (seed || 1) + 7); });
    seam(q, 0.045);
  }
  // a small figure's head in 3/4 view, facing +x: k = { skin, beard, brow, long, iris }
  // an arm: two painted pieces (sleeve with folds; forearm, cuff, hand) that bend at the elbow. l = length of each piece, w = width of the sleeve,
  // bend 1 | -1 = side of the elbow, k = {c: sleeve, skin, cuff, hand: 'fist' | 'open' | 'hook', id}
  function arm2(id, x0, y0, x1, y1, l, w, bend, k) {
    var dx = x1 - x0, dy = y1 - y0, d = clamp(sqrt(dx * dx + dy * dy), 0.12 * l, 1.985 * l), a = atan2(dy, dx) + bend * Math.acos(d / (2 * l)), ex = x0 + cos(a) * l, ey = y0 + sin(a) * l, a2 = atan2(y0 + dy * d / max(1e-6, sqrt(dx * dx + dy * dy)) - ey, x0 + dx * d / max(1e-6, sqrt(dx * dx + dy * dy)) - ex), c = k.c, s = k.skin;
    put(bake(id + 'f', [-w, -w * 1.3, l + w * 1.7, w * 1.3], function () {
      layer(function () {
        if (k.hand === 'hook') { CX(l * 0.92, -w * 0.42, w * 0.34, w * 0.84, BRASS); Q([l + w * 0.2, 0, l + w * 0.75, w * 0.05, l + w * 1.15, w * 0.5, l + w * 0.95, w * 1.05, l + w * 0.45, w * 1.0], w * 0.24, '#5d6670'); Q([l + w * 0.2, w * 0.05, l + w * 0.75, w * 0.1, l + w * 1.08, w * 0.5, l + w * 0.92, w * 0.96, l + w * 0.45, w * 1.02], w * 0.1, '#e8ecf0'); }
        else { PG([l * 0.86, -w * 0.3, l + w * 0.2, -w * 0.34, l + w * 0.3, w * 0.3, l * 0.86, w * 0.27], s, 0.5);
          if (k.hand === 'open') { [[-0.3, 0.72], [-0.1, 0.86], [0.1, 0.84], [0.28, 0.66]].forEach(function (f, i) { PG([l + w * 0.12, w * (f[0] - 0.09), l + w * (0.2 + f[1] * 0.6), w * (f[0] * 1.35 - 0.09), l + w * (0.25 + f[1]), w * f[0] * 1.5, l + w * (0.2 + f[1] * 0.6), w * (f[0] * 1.35 + 0.08), l + w * 0.12, w * (f[0] + 0.09)], sh(s, i % 2 ? 0.06 : -0.06), 0.4); }); PG([l - w * 0.05, w * 0.2, l + w * 0.3, w * 0.56, l + w * 0.5, w * 0.6, l + w * 0.36, w * 0.28], s, 0.4); }
          else { SG([l + w * 0.02, -w * 0.38, l + w * 0.5, -w * 0.46, l + w * 0.78, -w * 0.12, l + w * 0.74, w * 0.3, l + w * 0.36, w * 0.46, l, w * 0.34], s, 0.55); [-0.2, 0.02, 0.22].forEach(function (f) { L([l + w * 0.42, w * f, l + w * 0.76, w * (f + 0.03)], w * 0.06, sh(s, -0.55)); }); PG([l + w * 0.08, w * 0.12, l + w * 0.5, w * 0.24, l + w * 0.6, w * 0.4, l + w * 0.2, w * 0.42], sh(s, 0.14), 0.4); } }
      });
      layer(function () { SG([-w * 0.42, -w * 0.12, -w * 0.12, w * 0.5, l * 0.3, w * 0.47, l * 0.7, w * 0.5, l * 0.9, w * 0.42, l * 0.9, -w * 0.44, l * 0.6, -w * 0.42, l * 0.25, -w * 0.56, -w * 0.2, -w * 0.52], c, 0.6);
        P([-w * 0.05, w * 0.4, l * 0.3, w * 0.02, l * 0.36, w * 0.1, w * 0.1, w * 0.46], sh(c, -0.45)); P([l * 0.44, w * 0.44, l * 0.62, -w * 0.12, l * 0.68, -w * 0.02, l * 0.54, w * 0.45], sh(c, -0.38)); P([l * 0.1, w * 0.36, l * 0.34, w * 0.18, l * 0.42, w * 0.3, l * 0.2, w * 0.42], sh(c, 0.32));
        PG([l * 0.8, -w * 0.52, l * 0.97, -w * 0.48, l * 0.98, w * 0.46, l * 0.82, w * 0.55], k.cuff || sh(c, -0.25), 0.5); L([l * 0.84, -w * 0.42, l * 0.86, w * 0.44], w * 0.05, sh(k.cuff || c, 0.4)); });
    }), ex, ey, a2);
    put(bake(id + 'u', [-w, -w * 1.1, l + w, w * 1.1], function () {
      layer(function () { SG([-w * 0.55, 0, -w * 0.25, w * 0.62, l * 0.35, w * 0.66, l * 0.8, w * 0.48, l + w * 0.34, w * 0.3, l + w * 0.42, -w * 0.18, l * 0.86, -w * 0.52, l * 0.4, -w * 0.5, -w * 0.2, -w * 0.62], c, 0.6);
        P([l * 0.6, w * 0.5, l * 0.86, w * 0.06, l * 1.0, w * 0.1, l * 0.78, w * 0.5], sh(c, -0.45)); P([l * 0.66, -w * 0.46, l * 0.84, -w * 0.02, l * 0.94, -w * 0.12, l * 0.82, -w * 0.5], sh(c, -0.5)); P([l * 0.22, w * 0.6, l * 0.4, w * 0.1, l * 0.48, w * 0.18, l * 0.36, w * 0.62], sh(c, -0.34)); P([-w * 0.1, w * 0.52, l * 0.22, w * 0.26, l * 0.2, w * 0.56], sh(c, 0.34)); P([l * 0.5, w * 0.5, l * 0.68, w * 0.26, l * 0.62, w * 0.5], sh(c, 0.3)); });
    }), x0, y0, a);
  }
  function face(x, y, r, k) {
    var s = k.skin, i, X = function (a) { for (var q = [], j = 0; j < a.length; j += 2) q.push(x + a[j] * r, y + a[j + 1] * r); return q; };
    PG(X([-0.9, 0.7, -0.45, 1.05, 0.2, 1.12, 0.78, 0.86, 0.9, 0.4, 0.86, -0.3, 0.66, -0.92, 0.1, -1.14, -0.5, -0.86, -0.9, -0.2]), s, 0.34);
    P(X([-0.9, 0.7, -0.52, 0.95, -0.3, 0.3, -0.42, -0.2, 0.02, -0.62, 0.5, -0.78, 0.3, -1.1, -0.5, -0.86, -0.9, -0.2]), sh(s, -0.5));      // back of the head and jaw: one cool shape
    P(X([-0.06, 0.96, 0.62, 0.84, 0.72, 0.5, 0.1, 0.56]), sh(s, 0.32)); P(X([0.12, 0.02, 0.6, -0.02, 0.72, -0.28, 0.3, -0.42]), sh(s, 0.38)); P(X([0.12, 0.02, 0.3, -0.42, 0.06, -0.3]), mix(s, '#c1503a', 0.45));      // forehead, cheekbone, sun-burnt hollow
    P(X([0.02, 0.36, 0.78, 0.34, 0.82, 0.04, 0.4, -0.02, 0.06, 0.08]), sh(s, -0.62));      // eye socket
    P(X([0.74, 0.42, 1.0, 0.1, 1.24, -0.2, 0.98, -0.3, 0.76, -0.24]), s); P(X([0.76, 0.42, 1.02, 0.1, 1.24, -0.2, 0.92, -0.02]), sh(s, 0.5)); P(X([1.2, -0.2, 0.98, -0.3, 0.78, -0.24, 0.92, -0.16]), sh(s, -0.5));      // nose bridge
    if (k.m === 's') { P(X([0.12, 0.2, 0.4, 0.33, 0.74, 0.26, 0.74, 0.06, 0.42, -0.02]), '#eadcc0'); C(x + r * 0.5, y + r * 0.21, r * 0.12, k.iris || '#c9862a'); P(X([0.04, 0.4, 0.4, 0.46, 0.8, 0.38, 0.78, 0.12, 0.44, 0.1, 0.08, 0.16]), sh(s, -0.12)); L(X([0.08, 0.16, 0.44, 0.09, 0.79, 0.12]), r * 0.07, '#22101c'); L(X([0.2, -0.08, 0.46, -0.14, 0.7, -0.08]), r * 0.05, sh(s, -0.5)); }
    else if (k.m === 'a') { P(X([0.1, 0.2, 0.36, 0.32, 0.72, 0.18, 0.76, 0.02, 0.42, -0.04]), '#fff2d0'); C(x + r * 0.54, y + r * 0.13, r * 0.13, k.iris || '#e0702a'); C(x + r * 0.56, y + r * 0.13, r * 0.055, '#180c18'); C(x + r * 0.5, y + r * 0.19, r * 0.045, '#ffffff'); L(X([0.06, 0.28, 0.4, 0.33, 0.8, 0.14]), r * 0.09, '#22101c'); L(X([0.82, 0.5, 0.74, 0.34]), r * 0.06, sh(s, -0.6)); }
    else { P(X([0.14, 0.18, 0.4, 0.31, 0.7, 0.24, 0.72, 0.1, 0.42, 0.04]), '#f4e6c8'); C(x + r * 0.5, y + r * 0.18, r * 0.135, k.iris || '#c9862a'); C(x + r * 0.52, y + r * 0.18, r * 0.07, '#180c18'); C(x + r * 0.46, y + r * 0.24, r * 0.045, '#ffffff'); L(X([0.1, 0.2, 0.4, 0.34, 0.76, 0.26]), r * 0.07, '#22101c'); }
    P(X(k.m === 's' ? [0.0, 0.46, 0.36, 0.64, 0.86, 0.74, 0.84, 0.6, 0.38, 0.5] : (k.m === 'a' ? [-0.04, 0.62, 0.32, 0.68, 0.94, 0.3, 0.86, 0.14, 0.34, 0.4] : [0.02, 0.42, 0.34, 0.62, 0.84, 0.46, 0.8, 0.34, 0.36, 0.46])), k.brow || '#3a2428'); P(X([-0.62, 0.22, -0.36, 0.26, -0.34, -0.18, -0.54, -0.14]), sh(s, -0.2)); L(X([-0.54, 0.14, -0.42, -0.06]), r * 0.05, sh(s, -0.7));      // brow, ear
    L(X([-0.02, 0.8, 0.2, 0.5, 0.16, 0.2]), r * 0.045, sh(s, 0.45)); for (i = 0; i < 3; i++) C(x + r * (0.2 + i * 0.13), y - r * (0.1 + (i % 2) * 0.12), r * 0.035, '#8a5434');      // old scar, sand
    if (k.beard) { PG(X([-0.72, 0.02, -0.4, -0.12, 0.06, -0.3, 0.5, -0.36, 0.98, -0.34, 0.92, -0.8, 0.72, -1.2, 0.5, -1.02, 0.36, -(k.long || 1.7), 0.02, -1.26, -0.12, -(k.long || 1.7) * 0.86, -0.4, -1.0]), k.beard, 0.42); for (i = 0; i < 7; i++) dab(x + r * (-0.4 + i * 0.19), y - r * (0.72 + (i % 2) * 0.2), -1.3 + i * 0.05, r * 0.8, r * 0.05, sh(k.beard, i % 2 ? 0.35 : -0.45)); P(X([0.3, -0.36, 0.7, -0.3, 1.02, -0.42, 0.7, -0.48]), sh(k.beard, 0.4)); }
    else { P(X([0.36, -0.5, 0.66, -0.42, 0.88, -0.5, 0.64, -0.6]), mix(s, '#9a2c2c', 0.6)); L(X([0.36, -0.51, 0.88, -0.5]), r * 0.04, '#3a1420'); }
    if (k.m === 'a') { P(X([0.3, -0.36, 0.66, -0.3, 1.02, -0.36, 1.0, -0.72, 0.72, -0.92, 0.38, -0.74]), '#2a0c16'); P(X([0.38, -0.38, 0.98, -0.37, 0.95, -0.5, 0.42, -0.5]), '#f0e2c4'); P(X([0.44, -0.74, 0.72, -0.62, 0.94, -0.74, 0.72, -0.88]), '#a8383a'); L(X([0.26, -0.3, 0.64, -0.24, 1.06, -0.32]), r * 0.09, k.beard ? sh(k.beard, 0.25) : sh(s, 0.2)); }
    else if (k.m === 's') { P(X([0.44, -0.42, 0.9, -0.4, 0.88, -0.76, 0.66, -0.9, 0.48, -0.74]), '#2a0c16'); P(X([0.5, -0.72, 0.7, -0.66, 0.92, -0.86, 0.8, -1.02, 0.6, -0.9]), '#b8504c'); }
  }

  // ================================================================ WORLD 1
  function amber(a) { return 'rgba(255,140,46,' + a.toFixed(2) + ')'; }
  // ---- Il Pescatore: a luzzu on truck wheels
  function pescatore(b, V) {
    var D = V.D, ST = V.stun, wu = V.wu, na = V.na, i, x, y, sw = sin(T * 2.6 + num(b.x, 0) * 0.2) * 0.16;
    put(bake('pes0', [-4.0, 0.2, 3.0, 2.2], function () {      // chassis, leaf springs, outboard motor
      CY(-2.95, 0.62, 5.7, 0.24, IRON); rv(-2.8, 0.74, 2.6, 0.74, 14);
      [-2.3, -0.6, 2.0].forEach(function (wx) { Q([wx - 0.55, 0.86, wx, 0.6, wx + 0.55, 0.86], 0.07, '#5d5751'); Q([wx - 0.42, 0.9, wx, 0.7, wx + 0.42, 0.9], 0.05, '#7d766c'); });
      layer(function () {
        CX(-3.62, 0.36, 0.2, 0.9, STEEL); SG([-3.95, 1.9, -3.5, 2.02, -3.2, 1.88, -3.18, 1.1, -3.3, 0.92, -3.85, 0.95, -4.0, 1.2], '#4d4a4c', 0.4);
        R(-3.9, 1.48, 0.68, 0.13, '#e07a22'); L([-3.86, 1.3, -3.3, 1.3], 0.03, '#1a1312'); L([-3.86, 1.2, -3.3, 1.2], 0.03, '#1a1312'); rv(-3.85, 1.78, -3.3, 1.78, 4, 0.03);
        SG([-3.7, 0.5, -3.3, 0.5, -3.3, 0.3, -3.62, 0.26], STEEL);
      });
    }));
    al(0.7); E(-3.68, 0.38, 0.06, 0.08 + 0.3 * abs(sin(T * 23)), '#c9c2b4'); al(1);
    if (ST || D > 1) smoke(-3.55, 1.95, 0.7, 0.3, '#262022'); else jet(-3.9, 1.35, 0.8, 0.12, 1);
    wheel(V, -2.3, 0.6, 0.6, num(b.wheel, 0), '#8a4a28', 0); wheel(V, -0.6, 0.6, 0.6, num(b.wheel, 0) + 1, '#8a4a28', 0); wheel(V, 2.0, 0.6, 0.6, num(b.wheel, 0) + 2, '#8a4a28', 0);
    // lateen sail: live cloth behind the hull, patched, torn as he weakens
    var top = [-0.05, 4.5], a1 = [-2.05 - sw, 3.25 + sw * 0.4], a0 = [-0.05, 2.25];
    g.fillStyle = '#b79d6b'; g.beginPath(); g.moveTo(top[0], top[1]); g.quadraticCurveTo(-1.1 + sw, 4.1, a1[0], a1[1]); g.quadraticCurveTo(-0.95, 2.75 + sw, a0[0], a0[1]); g.closePath(); g.fill();
    g.fillStyle = '#e8d6a6'; g.beginPath(); g.moveTo(top[0], top[1]); g.quadraticCurveTo(-1.05 + sw, 4.05, a1[0] + 0.1, a1[1]); g.quadraticCurveTo(-0.8, 3.25 + sw, a0[0], 2.9); g.closePath(); g.fill();
    al(0.35); L([-0.1, 3.95, -1.0, 3.72 + sw * 0.4], 0.03, '#6d5836'); L([-0.1, 3.3, -1.6, 3.35 + sw * 0.6], 0.03, '#6d5836'); L([-0.1, 2.75, -1.2, 3.02 + sw * 0.6], 0.03, '#6d5836'); al(1);
    P([-0.95, 3.66, -0.62, 3.72, -0.6, 3.42, -0.92, 3.36], '#c0603a'); L([-0.95, 3.66, -0.62, 3.72, -0.6, 3.42, -0.92, 3.36, -0.95, 3.66], 0.025, '#5a2c1a'); P([-0.45, 3.0, -0.2, 3.04, -0.2, 2.8, -0.45, 2.78], '#8c9a6a');
    if (D > 1) { P([-0.7, 3.25, -1.1, 3.1 + sw, -0.55, 2.95], '#2a1a16'); P([-1.3, 3.62, -1.5, 3.4, -1.15, 3.4], '#2a1a16'); }
    put(bake('pesm', [-0.4, 1.8, 0.4, 4.7], function () { CX(-0.17, 1.9, 0.18, 2.75, WOOD); for (i = 0; i < 6; i++) R(-0.18, 2.3 + i * 0.38, 0.2, 0.05, '#cdb383'); SP(-0.08, 4.62, 0.09, BRASS); }));
    cloth(-0.1, 4.62, 0.95, 0.3, '#d23a28', 2, 0.6);
    put(bake('pes1', [-3.6, 0.7, 3.8, 3.75], function () {     // the hull
      var H = [-3.42, 2.55, -3.18, 1.7, -2.86, 0.92, -2.2, 0.82, 1.9, 0.82, 2.72, 0.98, 3.15, 1.65, 3.55, 2.85, 2.5, 2.1, 1.2, 1.96, -1.4, 1.96, -2.6, 2.1];
      layer(function () {
        bar(3.1, 1.85, 3.5, 3.5, 0.26, '#c63a2c'); SP(3.52, 3.6, 0.13, '#3a9a52'); bar(-3.05, 1.85, -3.38, 3.2, 0.24, '#c63a2c'); SP(-3.4, 3.28, 0.12, '#3a9a52');
        PG(H, '#2a78bd', 0.42);
        clipP(H, function () {
          var bands = [[0.6, 1.24, '#b9322a'], [1.24, 1.5, '#e9bd35'], [1.5, 1.62, '#f4ecd8'], [1.62, 1.76, '#2f8f4e']], k, j;
          for (k = 0; k < bands.length; k++) RG(-3.6, bands[k][0], 7.4, bands[k][1] - bands[k][0], bands[k][2], 0.22);
          for (k = 0; k < 7; k++) { y = 0.98 + k * 0.2; Q([-3.6, y + 0.22, -2.4, y + 0.02, 0, y - 0.03, 2.2, y + 0.02, 3.7, y + 0.3], 0.025, 'rgba(12,8,16,0.5)'); }
          for (k = 0; k < 9; k++) for (j = 0; j < 3; j++) C(-2.7 + k * 0.66, 1.06 + j * 0.4, 0.022, 'rgba(20,10,10,0.6)');
          chips(-3.3, 0.85, 6.6, 1.2, 34, 3, 'rgba(236,222,190,0.45)'); chips(-3.3, 0.85, 6.6, 1.2, 24, 9); streak(-3.2, 0.9, 6.3, 0.9, 16, 5);
          R(-3.6, 0.7, 7.4, 0.42, vg(0.7, 1.12, 'rgba(20,14,10,0)', 'rgba(20,14,10,0.7)'));
          for (k = 0; k < 9; k++) SP(-2.6 + k * 0.6 + rnd(k) * 0.2, 0.92 + rnd(k + 3) * 0.1, 0.05 + rnd(k + 5) * 0.04, '#b9b19c');
        });
        Q([-3.42, 2.55, -2.6, 2.1, -1.4, 1.98, 1.2, 1.98, 2.5, 2.1, 3.52, 2.86], 0.13, '#8a5c34'); Q([-3.42, 2.6, -2.6, 2.15, -1.4, 2.03, 1.2, 2.03, 2.5, 2.15, 3.52, 2.9], 0.04, '#d8a868');
        [-1.9, 0.2, 1.7].forEach(function (tx) { A(tx, 1.62, 0.2, 0, TAU, 0.13, '#1c1614'); A(tx, 1.62, 0.2, 0.6, 2.4, 0.03, '#6a625a'); rope([tx, 1.82, tx + 0.02, 2.0], 0.05); });
      });
      layer(function () {                                      // wheelhouse and barrels
        CX(-2.78, 1.98, 0.44, 0.6, '#9a5128'); CX(-2.3, 1.98, 0.42, 0.56, '#5c7350'); [2.1, 2.42].forEach(function (yy) { R(-2.8, yy, 0.48, 0.05, '#2b2220'); R(-2.31, yy, 0.44, 0.05, '#2b2220'); });
        RG(-1.75, 2.0, 1.12, 1.0, '#eadfc4', 0.25); planks(-1.75, 2.0, 1.12, 0.34, 2, '#2a78bd', 4); R(-1.62, 2.42, 0.42, 0.38, '#3a2418'); R(-1.58, 2.46, 0.34, 0.3, '#ffd98c'); R(-1.43, 2.46, 0.03, 0.3, '#3a2418'); R(-1.12, 2.05, 0.4, 0.78, '#7d5533'); C(-0.8, 2.42, 0.03, BRASS);
        streak(-1.75, 2.3, 1.12, 0.7, 6, 12); PG([-1.98, 2.98, -0.42, 2.98, -0.52, 3.16, -1.88, 3.16], '#c63a2c', 0.4); CX(-1.3, 3.14, 0.16, 0.36, IRON);
      });
      layer(function () { E(2.36, 1.62, 0.5, 0.28, '#1b2a44'); E(2.36, 1.62, 0.44, 0.22, '#f7f1e0'); Q([1.86, 1.86, 2.36, 2.04, 2.9, 1.8], 0.07, '#141018'); Q([2.14, 1.42, 2.02, 1.22, 2.12, 1.12], 0.05, '#141018'); }, { sh: 0.02 });
    }));
    put(dmgSp('pes', D, [-3.6, 0.7, 3.8, 3.4], function (k) { crack([-1.0, 1.95, -0.7, 1.6, -0.95, 1.3, -0.6, 1.0], k > 1); hole(-1.5, 1.3, 0.72, 0.46, 3); if (k > 1) { hole(1.05, 1.35, 0.62, 0.5, 8); crack([2.2, 1.95, 1.8, 1.6, 1.95, 1.2], 1); } if (k > 2) { hole(-0.2, 1.62, 0.8, 0.44, 12); crack([-3.0, 1.9, -2.5, 1.5, -2.2, 1.1], 1); R(-1.75, 2.0, 1.1, 1.0, 'rgba(20,8,6,0.45)'); } }));
    x = 2.36 - 0.07 * sin(T * 0.9); C(x, 1.62, 0.18, wu > 0.3 ? '#c8281d' : '#1f5fa8'); C(x, 1.62, 0.09, '#0a0810'); C(x - 0.06, 1.69, 0.04, '#ffffff'); glow(x, 1.62, 1.0, 0.8, RED, wu * 0.95);
    // lantern, chimney, dried fish
    g.save(); g.translate(-3.5, 3.16); g.rotate(sin(T * 2.2) * 0.2); L([0, 0, 0, -0.18], 0.03, '#2a2020'); R(-0.1, -0.46, 0.2, 0.28, '#2a2020'); R(-0.065, -0.42, 0.13, 0.2, '#ffe09a'); g.restore(); glow(-3.45, 2.85, 0.9, 0.9, GOLD, 0.5 + 0.12 * sin(T * 11)); glow(-1.41, 2.6, 0.7, 0.6, GOLD, 0.35);
    smoke(-1.22, 3.5, 0.55, 0.7, D > 1 ? '#231c1e' : '#6f6a66', 2, 4);
    Q([0, 3.35, 1.9, 2.75, 3.42, 3.45], 0.025, '#cdb383');
    for (i = 0; i < 4; i++) { x = 1.55 + i * 0.42; y = 2.97 + (i - 0.6) * (i - 0.6) * 0.045; g.save(); g.translate(x, y); g.rotate(sin(T * 3 + i) * 0.18); E(0, -0.2, 0.06, 0.18, '#9fb0b8'); E(-0.015, -0.18, 0.025, 0.13, '#e4edf0'); P([-0.07, -0.44, 0, -0.34, 0.07, -0.44], '#7c8d96'); g.restore(); }
    if (na === 'barrels') { glow(-2.3, 2.5, 1.2, 1.0, FIRE, wu * 0.9); fire(-2.55, 2.55, 0.12 + 0.1 * wu, 0.6 * wu, 2); }
    // the fisherman
    put(bake('pesf', [0.3, 1.8, 1.8, 3.75], function () {
      layer(function () { SG([0.68, 2.72, 1.2, 2.72, 1.32, 1.95, 0.6, 1.95], '#e0ab28', 0.45); L([0.96, 2.66, 1.0, 1.98], 0.04, '#8a6412'); R(0.62, 2.18, 0.68, 0.06, '#7a5510'); C(1.02, 2.5, 0.03, '#3a2408'); C(1.02, 2.34, 0.03, '#3a2408'); });
    }));
    // his arm: rests on the rail, shakes a fist low in front of him, hangs when he is dazed; it never crosses the face
    x = ST ? 1.28 + sin(T * 2.6) * 0.03 : (wu > 0 ? 1.44 + wu * 0.34 : 1.5); y = ST ? 1.66 : (wu > 0 ? 2.16 + wu * 0.2 + sin(T * 26) * 0.03 * wu : 2.14);
    var M = mood(b, V); nod(0.9, 2.68, ST ? -0.42 + sin(T * 2.6) * 0.05 : (M ? 0.1 : sin(T * 1.7) * 0.03), ST ? -0.07 : 0, function () {
    put(bake('pesh' + M, [0.3, 2.35, 1.8, 3.75], function () {
      layer(function () { face(0.98, 2.92, 0.27, { skin: '#c98a5a', beard: '#efe8d8', brow: '#fff6e0', long: 1.8, m: M }); if (!M) { bar(1.2, 2.82, 1.44, 2.78, 0.05, '#4a2f1d'); CX(1.4, 2.76, 0.1, 0.14, '#5a3823'); } });
      layer(function () { E(0.95, 3.14, 0.56, 0.1, '#b08a44', 0.06); SG([0.66, 3.14, 0.74, 3.46, 1.0, 3.52, 1.22, 3.42, 1.28, 3.14], '#d8b964', 0.4); R(0.67, 3.15, 0.61, 0.07, '#a8322a'); for (i = 0; i < 5; i++) L([0.5 + i * 0.2, 3.12, 0.54 + i * 0.2, 3.17], 0.02, '#7a5c26'); });
    }));
    if (!M) { glow(1.46, 2.92, 0.22, 0.22, EMBER, 0.6 + 0.3 * sin(T * 5)); smoke(1.46, 2.95, 0.22, 0.2, '#c8c2b8', 1.6, 4); } }, 1.42);
    arm2(ST ? 'pesao' : 'pesaf', 0.78, 2.4, x, y, 0.5, 0.25, -1, { c: '#dda62a', cuff: '#7a5a20', skin: '#c98a5a', hand: ST ? 'open' : 'fist' });
    // net arm: the bundle swings, glowing before the throw
    var up = na === 'net' ? wu * 0.6 : 0, tx = -1.3, ty = 3.9 + up, pa = sin(T * 2.4) * 0.28;
    bar(-0.05, 3.55, tx, ty, 0.13, STEEL); C(tx, ty, 0.1, '#2b2422'); C(tx, ty, 0.045, BRASS); L([-0.08, 4.4, tx, ty], 0.03, '#cdb383');
    if (!(b.atk && b.atk.id === 'net' && b.atk.t > 0.4)) {
      if (na === 'net') glow(tx + sin(pa) * 0.6, ty - 0.6, 1.1, 1.1, FIRE, wu * 0.9);
      put(bake('pesn', [-0.5, -1.1, 0.5, 0.1], function () {
        L([0, 0, 0, -0.3], 0.04, '#cdb383'); SG([0, -0.16, 0.34, -0.42, 0.42, -0.74, 0.2, -1.0, -0.22, -1.0, -0.42, -0.72, -0.32, -0.4], '#67805f', 0.4);
        for (i = -3; i < 4; i++) { Q([i * 0.12, -0.22, i * 0.16, -0.6, i * 0.06, -1.0], 0.02, '#20281e'); Q([-0.42, -0.6 + i * 0.12, 0, -0.68 + i * 0.12, 0.42, -0.6 + i * 0.12], 0.02, '#20281e'); }
        for (i = 0; i < 5; i++) SP(-0.36 + i * 0.18, -0.98 + abs(i - 2) * 0.09, 0.07, '#e0752a'); E(0.06, -0.62, 0.17, 0.07, '#a9bcc4', 0.5);
      }), tx, ty, pa);
    }
    if (D > 0) smoke(-1.5, 1.7, 0.6, 0.15, '#231c1e'); if (D > 1) fire(1.05, 1.6, 0.16, 0.5, 4); if (D > 2) { fire(-0.2, 1.9, 0.24, 0.8, 7); sparks(-0.4, 1.3, 0.2); }
    weak(b, -2.75, 1.62, 0.3);
  }

  // ---- Il Re Rottame: junkyard king on a crane truck
  function rottame(b, V) {
    var D = V.D, ST = V.stun, wu = V.wu, na = V.na, i, w = num(b.wheel, 0), mag = b.atk && b.atk.id === 'magnet', px, ph;
    put(bake('rotc', [-5.6, 2.4, 1.3, 8.7], function () {       // crane: lattice boom back over the bike
      bar(-0.9, 2.5, -2.75, 4.65, 0.34, '#8d877c'); bar(-0.9, 2.5, -1.95, 3.7, 0.2, '#ddd4c2');
      layer(function () {
        var ax = -2.3, ay = 3.0, bx = -1.5, by = 3.0, cx = -5.2, cy = 8.2, n = 9;
        for (i = 0; i < n; i++) { var u0 = i / n, u1 = (i + 1) / n; bar(lerp(ax, cx, u0), lerp(ay, cy, u0), lerp(bx, cx, u1), lerp(by, cy, u1), 0.08, '#6e3a20'); bar(lerp(bx, cx, u1), lerp(by, cy, u1), lerp(ax, cx, u1), lerp(ay, cy, u1), 0.07, '#5a2f1a'); }
        bar(ax, ay, cx, cy, 0.2, '#b8671f'); bar(bx, by, cx, cy, 0.2, '#d08a2a');
        for (i = 1; i < 6; i++) { g.save(); g.translate(lerp(bx, cx, i / 6), lerp(by, cy, i / 6)); g.rotate(atan2(cy - by, cx - bx)); R(-0.16, -0.1, 0.3, 0.2, '#1b1512'); g.restore(); }
        SP(-5.2, 8.2, 0.4, '#8d877c'); A(-5.2, 8.2, 0.3, 0, TAU, 0.06, '#2a2220'); C(-5.2, 8.2, 0.12, '#1a1412');
      });
    }));
    L([0.8, 4.0, -5.2, 8.4], 0.05, '#1c1614'); L([0.9, 4.0, -5.0, 8.4], 0.03, '#6e665c');
    wheel(V, -3.4, 0.85, 0.85, w, '#a85a2c', 10); wheel(V, -1.5, 0.85, 0.85, w + 1, '#a85a2c', 10); wheel(V, 2.9, 0.85, 0.85, w + 2, '#a85a2c', 10);
    put(bake('rot1', [-5.0, 0.5, 5.5, 5.5], function () {
      layer(function () {                                      // frame, deck and the junk pile
        CY(-4.5, 0.98, 8.9, 0.6, '#5f3a24'); hazard(-4.5, 1.0, 1.0, 0.44); hazard(3.6, 1.0, 0.75, 0.44); rv(-3.3, 1.42, 3.4, 1.42, 22);
        [-3.4, -1.5, 2.9].forEach(function (x) { A(x, 0.85, 1.0, 0.25, PI - 0.25, 0.14, '#4a2a1a'); });
        plate([-3.95, 1.55, 0.05, 1.55, 0.05, 2.45, -3.95, 2.45], RUST, 0.32, 5); seam([-2.6, 1.55, -2.6, 2.45]); seam([-1.2, 1.55, -1.2, 2.45]); rv(-3.85, 2.36, -0.05, 2.36, 16); rv(-3.85, 1.65, -0.05, 1.65, 16);
        C(-1.9, 2.72, 0.34, '#1b1613'); A(-1.9, 2.72, 0.2, 0, TAU, 0.1, '#5a524a'); C(-0.5, 2.72, 0.34, '#1b1613'); A(-0.5, 2.72, 0.2, 0, TAU, 0.1, '#5a524a'); C(-0.42, 3.12, 0.3, '#1b1613'); A(-0.42, 3.12, 0.17, 0, TAU, 0.09, '#5a524a');
        PG([-3.1, 2.44, -1.5, 2.44, -1.62, 3.22, -2.9, 3.3], '#6d7a80', 0.36); R(-2.86, 2.72, 1.1, 0.12, '#e07a22'); chips(-3, 2.5, 1.4, 0.7, 12, 3);
        g.save(); g.translate(-1.15, 3.0); g.rotate(0.3); RG(-0.34, -0.4, 0.62, 0.84, '#dcd6c6', 0.3); C(-0.04, 0.02, 0.2, '#2c3a42'); A(-0.04, 0.02, 0.22, 0, TAU, 0.05, '#8d877c'); g.restore();
        bar(-3.5, 2.5, -3.0, 3.6, 0.1, '#8d877c'); bar(-2.4, 3.2, -2.0, 3.9, 0.07, RUST2);
      });
      layer(function () {                                      // armoured cab
        plate([1.3, 1.55, 4.2, 1.55, 4.36, 2.4, 4.1, 3.66, 1.3, 3.66], '#a5552a', 0.36, 11); seam([1.3, 2.36, 4.34, 2.36]); seam([2.45, 1.55, 2.45, 3.66]);
        P([2.6, 2.5, 4.1, 2.5, 3.98, 3.34, 2.6, 3.34], '#0f1a20'); PG([2.68, 2.57, 4.0, 2.57, 3.9, 3.27, 2.68, 3.27], '#2b5264', 0.6); P([2.8, 3.27, 3.15, 3.27, 2.92, 2.57, 2.7, 2.57], 'rgba(235,250,255,0.28)');
        for (i = 0; i < 5; i++) CX(2.75 + i * 0.27, 2.48, 0.07, 0.88, '#5d5751'); R(2.55, 2.42, 1.6, 0.1, IRON); R(2.55, 3.32, 1.5, 0.1, IRON); rv(1.42, 3.54, 4.0, 3.54, 13); rv(1.42, 1.68, 4.15, 1.68, 13);
        CY(1.45, 3.62, 2.55, 0.34, IRON); g.save(); g.translate(1.85, 2.0); g.rotate(0.06); RG(-0.4, -0.26, 0.86, 0.5, '#7d8f4a', 0.3); L([-0.3, 0.1, 0.35, -0.1], 0.05, '#c8d08a'); rv(-0.34, 0.18, 0.4, 0.18, 4, 0.03); g.restore();
        for (i = 0; i < 6; i++) RG(4.2, 1.64 + i * 0.17, 0.26, 0.1, '#7d766c');
        spike(4.25, 1.25, 1.1, -0.18, 0.3); spike(4.25, 1.85, 0.85, 0.05, 0.24); spike(4.25, 2.45, 0.66, 0.1, 0.2);
        lamp(4.3, 2.22, 0.15);
      });
      layer(function () {                                      // coils of the electromagnet on the tail, crown of exhausts
        RG(-4.88, 1.24, 0.42, 1.02, IRON); for (i = 0; i < 5; i++) CY(-4.93, 1.3 + i * 0.19, 0.52, 0.13, '#c9702f');
        for (i = 0; i < 4; i++) { px = 1.6 + i * 0.58; ph = 0.55 + (i % 2) * 0.32; CX(px, 3.94, 0.27, ph, '#8d877c'); P([px - 0.05, 3.94 + ph, px + 0.32, 3.94 + ph, px + 0.24, 4.05 + ph, px + 0.03, 4.05 + ph], '#e0b13c'); R(px - 0.02, 4.1, 0.31, 0.06, '#e0b13c'); }
      });
      layer(function () {                                      // the throne of car doors
        PG([0.14, 1.55, 1.24, 1.55, 1.3, 3.3, 1.12, 4.0, 0.3, 4.0, 0.08, 3.3], '#5a6a74', 0.36); for (i = 0; i < 5; i++) spike(0.24 + i * 0.22, 3.92, (i - 2) * 0.09, 0.5 - abs(i - 2) * 0.07, 0.07, '#d8b04a'); PG([0.28, 1.75, 1.1, 1.75, 1.08, 3.7, 0.32, 3.7], '#6e1a1c', 0.3); for (i = 0; i < 3; i++) for (var j = 0; j < 2; j++) C(0.52 + j * 0.34, 2.2 + i * 0.5, 0.035, '#d8b04a');
      });
    }));
    put(dmgSp('rot', D, [-5.0, 0.9, 5.4, 4.1], function (k) { crack([2.0, 3.6, 2.4, 3.1, 2.1, 2.6, 2.5, 2.0], k > 1); hole(1.95, 1.95, 0.85, 0.62, 2); if (k > 1) { hole(-2.55, 2.0, 0.95, 0.6, 9); crack([-0.6, 2.4, -0.9, 2.0, -0.5, 1.6], 1); L([2.7, 3.25, 3.2, 2.9, 3.0, 2.6], 0.03, '#dff6ff'); L([3.2, 2.9, 3.8, 3.1], 0.03, '#dff6ff'); } if (k > 2) { hole(3.6, 2.0, 0.8, 0.6, 14); hole(-0.7, 2.0, 0.7, 0.5, 17); crack([-3.8, 2.3, -3.3, 1.9, -3.6, 1.6], 1); } }));
    R(-4.4, 1.17, 8.4, 0.05, amber(0.8 + 0.2 * sin(T * 5))); glow(-0.2, 1.2, 4.6, 0.35, FIRE, 0.28);
    // the king: patched coat, fur collar, tin crown, monkey-wrench sceptre
    put(bake('rotk', [0.0, 2.2, 1.6, 5.2], function () {
      layer(function () { SG([0.3, 3.6, 0.7, 3.78, 1.12, 3.6, 1.3, 2.9, 1.34, 2.3, 0.12, 2.3, 0.2, 2.9], '#8a1d1a', 0.42); L([0.72, 3.5, 0.76, 2.35], 0.05, '#e0b13c'); chips(0.3, 2.4, 0.9, 1.0, 8, 4); for (i = 0; i < 7; i++) SP(0.26 + i * 0.16, 3.6 - abs(i - 3) * 0.045, 0.13, i % 2 ? '#e8dfc8' : '#cfc2a4'); });
    }), 0, 0, ST ? -0.03 : sin(T * 1.8) * 0.015);
    var M = mood(b, V); nod(0.62, 3.74, ST ? -0.5 + sin(T * 2.4) * 0.05 : (M ? 0.08 : sin(T * 1.5) * 0.03), ST ? -0.1 : 0, function () {
    put(bake('roth' + M, [0.0, 3.0, 1.75, 5.25], function () {
      layer(function () { face(0.72, 4.1, 0.38, { skin: '#b9835a', beard: '#6b4a33', brow: '#3a2418', long: 1.9, m: M }); C(0.88, 4.17, 0.13, '#1c1614'); A(0.88, 4.17, 0.12, 0, TAU, 0.04, BRASS); });
      layer(function () { PG([0.36, 4.38, 0.3, 4.98, 0.5, 4.66, 0.6, 5.06, 0.74, 4.7, 0.9, 5.08, 0.98, 4.66, 1.18, 4.96, 1.1, 4.38], '#d8a634', 0.45); R(0.35, 4.38, 0.76, 0.1, '#a87a1e'); SP(0.74, 4.52, 0.07, '#d8342a'); SP(0.5, 4.5, 0.045, '#36b060'); SP(0.98, 4.5, 0.045, '#36b060'); }, { sh: 0.03 });
    })); if (!ST) eye(0.9, 4.17, 0.16, 0.12, RED, 0.6 + 0.4 * wu); else if (flick() > 0.3) { al(0.5); C(0.9, 4.15, 0.05, '#8a2a20'); al(1); } }, 1.4);
    g.save(); g.translate(1.16, 3.18); g.rotate(ST ? -1.9 + sin(T * 2.4) * 0.06 : -0.52 - wu * 0.3 + sin(T * 24) * 0.03 * wu); put(bake('rots', [-0.3, -0.2, 0.8, 1.7], function () { bar(0.3, 0.2, 0.42, 1.2, 0.11, '#9c958a'); SG([-0.18, 0.02, -0.1, 0.24, 0.1, 0.42, 0.24, 0.56, 0.42, 0.42, 0.3, 0.2, 0.16, -0.06, 0.0, -0.17], '#8a1d1a', 0.6); P([0.0, 0.3, 0.14, 0.12, 0.2, 0.16, 0.08, 0.38], sh('#8a1d1a', -0.5)); P([0.1, -0.06, 0.18, 0.12, 0.24, 0.1], sh('#8a1d1a', -0.5)); P([-0.08, 0.2, 0.04, 0.12, 0.06, 0.28], sh('#8a1d1a', 0.35)); PG([0.16, 0.5, 0.38, 0.34, 0.46, 0.44, 0.24, 0.62], '#cfc2a4', 0.5); SG([0.26, 0.56, 0.4, 0.44, 0.52, 0.52, 0.52, 0.68, 0.36, 0.74, 0.26, 0.68], '#b9835a', 0.55); [0.52, 0.58, 0.64].forEach(function (q) { L([0.38, q, 0.51, q + 0.02], 0.016, '#5a3022'); }); PG([0.24, 1.15, 0.62, 1.1, 0.72, 1.55, 0.54, 1.6, 0.5, 1.32, 0.4, 1.34, 0.38, 1.62, 0.18, 1.58], '#b8b0a4', 0.4); })); g.restore();
    for (i = 0; i < 4; i++) { px = 1.735 + i * 0.58; ph = 0.55 + (i % 2) * 0.32; if (b.phase >= 2 || D > 0) fire(px, 4.0 + ph, 0.12, 0.42 + 0.12 * num(b.phase, 1) + wu * 0.25, i); else smoke(px, 4.05 + ph, 0.3, i * 0.23, '#4a4240', 3, 3); }
    if (ST || D > 1) { smoke(1.8, 4.8, 1.0, 0, '#201a1c'); smoke(3.3, 4.8, 0.9, 0.45, '#201a1c'); }
    glow(4.6, 2.22, 1.6, 0.8, GOLD, 0.55); hang(-0.8, 1.0, 0.55, 1); hang(0.5, 1.0, 0.45, 2.3); hang(-2.45, 1.0, 0.5, 3.1);
    if (na === 'slam' || na === 'magnet') glow(-5.2, 8.2, 1.4, 1.4, na === 'magnet' ? BLUE : FIRE, wu);
    if (na === 'magnet' || mag) { var ma = max(wu, mag ? 0.8 : 0); glow(-4.7, 1.75, 1.7, 1.4, BLUE, ma); if (ma > 0.3) { arcFx(-4.9, 1.3, -4.95, 2.25, 0.035, BLUE, 1); arcFx(-4.4, 2.2, -4.9, 1.6, 0.03, BLUE, 5); } }
    if (mag) for (i = 0; i < 3; i++) arcFx(-4.95, 1.4 + i * 0.3, -8.4, 0.8 + i * 0.55, 0.04, BLUE, i * 9);
    if (D > 0) smoke(2.0, 2.1, 0.7, 0.3, '#201a1c'); if (D > 1) { fire(-2.5, 2.3, 0.24, 0.8, 5); sparks(-3.6, 5.6, 0.1); } if (D > 2) { fire(3.6, 2.2, 0.26, 0.8, 8); fire(-0.8, 2.3, 0.2, 0.7, 3); sparks(1.5, 2.0, 0.6); }
    weak(b, -3.6, 2.0, 0.42);
  }
  function wreckBall(b) {                                     // in world space
    var tx = b.x - 5.2, ty = b.y + 8.2, bx = b.ball.x, by = b.ball.y, i, a, wu = b.ballZ && !b.ballZ.done ? clamp(1 - b.ballZ.t / 0.8, 0, 1) : 0;
    chainL(tx, ty, bx, by + 1.2, 0.12, 0);
    if (wu > 0) glow(bx, by, 2.8, 2.8, FIRE, wu);
    put(bake('ball', [-1.75, -1.75, 1.75, 1.75], function () {
      for (i = 0; i < 9; i++) { a = i * TAU / 9 + 0.3; spike(cos(a) * 1.05, sin(a) * 1.05, cos(a) * 0.6, sin(a) * 0.6, 0.22); }
      SP(0, 0, 1.18, '#5d5751'); Q([-1.14, 0.1, 0, -0.16, 1.14, 0.1], 0.14, '#33302f'); for (i = 0; i < 6; i++) rv(-0.95 + i * 0.38, -0.02 - 0.06 * sin(i * 0.6 + 0.3), -0.95 + i * 0.38, -0.02, 1, 0.05);
      crack([-0.5, 0.9, -0.2, 0.55, -0.45, 0.2]); chips(-0.8, -0.8, 1.6, 1.6, 20, 6); g.save(); g.translate(0.05, 0.52); skull(0.34, '#cfc2a4'); g.restore();
    }), bx, by, (tx - bx) * 0.08);
    RG(bx - 0.22, by + 1.08, 0.44, 0.24, '#8d877c');
  }

  // ---- Il Cavaliere Nero: the black knight and his lance bike (mirrored by his heading)
  function cavaliere(b, V) {
    var charging = !!(b.lz && b.lz.t < num(b.lT, 0) + 0.5), W = isWeak(b), D = V.D, wu = V.wu, na = V.na, i, w = num(b.wheel, 0), a;
    if (W) g.rotate(-0.03 + sin(T * 3) * 0.02); var ST = V.stun || W, M = ST ? 's' : mood(b, V);
    var cw = sin(T * 6.4) * 0.16, tail = charging ? 0.7 : 0;   // cape: long, heavy, crimson lining
    cloak(cloakSp('cavc', 2.35, 1.35, '#3a0f18', '#8f1f1c', '#d4502c', 3, D > 1), -0.36, 2.6, cw - (V.stun || W ? 0.5 : -0.1), tail * 0.35);
    jet(-1.95, 0.82, charging ? 1.9 : 0.9, 0.17, 1); jet(-1.95, 1.12, charging ? 1.5 : 0.7, 0.13, 2);
    if (charging) { al(0.4); for (i = 0; i < 5; i++) R(-3.4 - i * 0.7 - ((T * 20) % 0.7), 0.5 + i * 0.5, 1.2, 0.04, '#ffe9d0'); al(1); }
    wheel(V, -1.25, 0.68, 0.68, w, '#4a4a55', 12); wheel(V, 1.35, 0.68, 0.68, w + 1, '#4a4a55', 12);
    put(bake('cav1', [-2.6, 0.3, 3.2, 1.9], function () {
      layer(function () {
        bar(-1.3, 0.72, -0.2, 1.1, 0.16, '#5d5d68'); bar(1.35, 0.68, 0.95, 1.72, 0.15, '#8a8a96'); CY(-0.65, 0.42, 1.25, 0.56, '#3a3a44'); for (i = 0; i < 6; i++) R(-0.55 + i * 0.19, 0.44, 0.07, 0.52, '#17171c'); SP(0.0, 0.7, 0.24, BRASS); C(0, 0.7, 0.1, '#1a1212');
        CY(-1.95, 0.72, 1.1, 0.2, '#6a6a74'); CY(-1.95, 1.02, 0.9, 0.17, '#6a6a74');
      });
      layer(function () {
        plate([-1.75, 1.2, -0.3, 1.08, 0.9, 1.12, 1.05, 1.44, 0.2, 1.58, -0.5, 1.4, -1.7, 1.56], '#2b2b35', 0.5, 4); plate([-2.3, 1.0, -1.5, 1.0, -1.1, 1.42, -1.9, 1.62], '#2b2b35', 0.5, 8);
        plate([0.95, 0.62, 2.3, 0.55, 2.0, 1.1, 1.75, 1.62, 1.05, 1.6], '#34343f', 0.55, 6); L([1.1, 1.5, 1.72, 1.52, 1.95, 1.08], 0.05, '#c1281e'); L([-1.68, 1.3, -0.3, 1.18, 0.85, 1.22], 0.05, '#c1281e');
        spike(2.0, 0.78, 0.95, 0.16, 0.24, '#dfe3e8'); spike(1.9, 1.15, 0.62, 0.22, 0.14, '#dfe3e8'); spike(-2.2, 1.5, -0.36, 0.42, 0.12, '#dfe3e8'); spike(-1.8, 1.6, -0.28, 0.4, 0.1, '#dfe3e8');
        rv(-1.6, 1.42, -0.6, 1.3, 7, 0.028); rv(1.15, 0.72, 2.1, 0.66, 6, 0.028); star8(-1.86, 1.3, 0.15, '#cfcfd8'); C(2.05, 1.08, 0.16, '#160d0e');
      });
    }));
    eye(2.08, 1.08, 0.22, 0.2, RED, 0.8); glow(2.6, 1.08, 1.2, 0.6, RED, 0.35);
    var tb = sin(T * 5) * 0.08; P([-0.55, 1.5, 0.35, 1.5, 0.3, 0.72 + tb, 0.08, 0.86, -0.12, 0.62 + tb, -0.32, 0.8, -0.56, 0.6 + tb], '#8f1a16'); P([-0.55, 1.5, -0.3, 1.5, -0.32, 0.8, -0.56, 0.6 + tb], '#5c0d0d'); star8(-0.08, 1.12, 0.17, '#e8e0d0');
    put(bake('cav2' + D, [-1.0, 1.1, 1.1, 3.8], function () {   // the rider
      layer(function () { bar(-0.1, 1.55, 0.5, 1.3, 0.34, '#2b2b35'); SP(0.5, 1.34, 0.17, '#5d5d6a'); });
      layer(function () { SG([-0.62, 2.5, -0.2, 2.72, 0.32, 2.52, 0.4, 2.0, 0.22, 1.45, -0.5, 1.45, -0.6, 2.0], '#2b2b35', 0.6); L([-0.08, 2.6, -0.02, 1.55], 0.04, '#0c0c10'); for (i = 0; i < 4; i++) Q([-0.55, 1.6 + i * 0.16, -0.1, 1.54 + i * 0.16, 0.3, 1.62 + i * 0.16], 0.035, '#0c0c10'); R(-0.55, 1.48, 0.86, 0.11, '#c1281e'); SP(-0.1, 1.54, 0.08, BRASS); star8(0.1, 2.24, 0.14, '#b9b9c4'); });
      layer(function () { SP(-0.42, 2.5, 0.32, '#34343f'); A(-0.42, 2.5, 0.24, 0.5, 2.7, 0.03, '#8a8a96'); if (D < 2) { spike(-0.52, 2.74, -0.2, 0.42, 0.08, '#dfe3e8'); spike(-0.3, 2.76, -0.02, 0.34, 0.07, '#dfe3e8'); } });
    }));
    var pw = sin(T * 7) * 0.1; nod(-0.1, 2.62, ST ? -0.55 + sin(T * 2.4) * 0.05 : (charging ? -0.12 : sin(T * 1.8) * 0.03), ST ? -0.1 : 0, function () {
    put(bake('cavh' + (D > 2 ? 'b' : '') + M, [-1.1, 2.3, 0.85, 4.0], function () {
      layer(function () {                                      // great helm with horns
        PG([-0.46, 2.62, -0.52, 3.12, -0.32, 3.36, 0.05, 3.4, 0.3, 3.18, 0.36, 2.92, 0.26, 2.6, 0.02, 2.5], '#34343f', 0.65); P(M === 'a' ? [-0.12, 3.22, 0.36, 2.98, 0.35, 2.82, -0.1, 3.02] : (ST ? [-0.1, 3.02, 0.33, 3.12, 0.34, 2.96, -0.08, 2.92] : [-0.1, 3.13, 0.35, 3.06, 0.35, 2.92, -0.1, 2.97]), '#08060a'); L(M === 'a' ? [-0.2, 3.3, 0.4, 3.02] : (ST ? [-0.16, 3.08, 0.38, 3.2] : [-0.16, 3.18, 0.4, 3.1]), 0.075, '#8a8a96'); if (ST) { P([-0.2, 2.74, 0.34, 2.78, 0.3, 2.56, -0.1, 2.5], '#08060a'); PG([-0.24, 2.6, 0.3, 2.56, 0.2, 2.36, -0.14, 2.38], '#4a4a58', 0.5); } L([0.12, 3.36, 0.18, 2.54], 0.05, '#8a8a96'); L([-0.5, 3.12, 0.3, 3.18], 0.035, '#c1281e');
        if (!ST) for (i = 0; i < 6; i++) C(0.02 + (i % 3) * 0.09, 2.8 - floor(i / 3) * 0.1, 0.022, '#08060a'); rv(-0.4, 2.7, -0.42, 3.05, 4, 0.024);
        PG([-0.5, 3.0, -0.78, 3.08, -0.98, 3.3, -1.0, 3.72, -0.86, 3.46, -0.66, 3.32, -0.4, 3.24], '#d8ccb0', 0.5); if (D < 3) PG([0.1, 3.36, 0.36, 3.4, 0.56, 3.56, 0.64, 3.92, 0.42, 3.72, 0.2, 3.6, -0.06, 3.4], '#d8ccb0', 0.5); else P([0.06, 3.36, 0.22, 3.5, 0.24, 3.36], '#cfc2a4');
      });
    }));
    eye(0.14, ST ? 3.0 : 3.02, 0.26, ST ? 0.05 : 0.09, RED, ST ? flick() : 0.75 + 0.25 * wu + 0.1 * sin(T * 9));
    g.save(); g.translate(-0.1, 3.36); g.rotate(pw * 0.8 + (ST ? 0.5 : 0) + (charging ? 0.25 : 0)); put(bake('cavp', [-1.75, -0.4, 0.2, 0.75], function () {      // plume: nine ragged feathers
      for (var f = 8; f >= 0; f--) { var u = f / 8, l = 1.0 + 0.55 * rnd(f * 3 + 1), a = -0.42 + u * 0.75, c = ['#7a1418', '#c1281e', '#9a1c1c', '#e0482c'][(f * 3) % 4]; g.save(); g.translate(0.02 - u * 0.12, 0); g.rotate(-a * 0.7); PG([0.08, 0.05, -l * 0.35, 0.2 - u * 0.05, -l * 0.8, 0.12, -l, -0.1 - 0.1 * rnd(f), -l * 0.82, -0.06, -l * 0.7, -0.16, -l * 0.55, -0.04, -l * 0.3, -0.1, 0.04, -0.07], c, 0.5); Q([0.05, 0, -l * 0.4, 0.08, -l * 0.9, -0.04], 0.025, sh(c, 0.4)); g.restore(); }
      SP(0.02, 0.0, 0.1, BRASS);
    })); g.restore(); });
    var la = charging ? -0.02 : (W ? -0.55 : 0.42 - (na === 'joust' || na === 'charge' ? wu * 0.4 : 0));
    g.save(); g.translate(0.09, 1.85); g.rotate(la);           // lance
    put(bake('cavl', [-1.2, -0.45, 4.8, 0.45], function () {
      CY(-1.02, -0.08, 4.7, 0.17, '#3a2a26'); for (i = 0; i < 9; i++) P([0.75 + i * 0.3, -0.08, 0.87 + i * 0.3, -0.08, 0.99 + i * 0.3, 0.09, 0.87 + i * 0.3, 0.09], '#c1281e');
      PG([0.1, -0.36, 0.72, -0.1, 0.72, 0.1, 0.1, 0.36, 0.0, 0.2, 0.0, -0.2], '#4a4a58', 0.55); L([0.14, 0.3, 0.7, 0.07], 0.03, '#c9c9d8'); PG([3.5, -0.17, 4.6, 0, 3.5, 0.17, 3.72, 0], '#d8dee6', 0.5); L([3.6, 0.03, 4.5, 0.0], 0.03, '#ffffff'); R(3.42, -0.14, 0.14, 0.28, BRASS); SP(-1.04, 0, 0.13, BRASS);
    }));
    cloth(3.35, 0.02, 0.85, 0.3, '#c1281e', 5, 0.9);
    if (charging || na === 'joust' || na === 'charge') { a = max(charging ? 0.9 : 0, wu); glow(4.4, 0, 1.2, 0.8, RED, a); al(a * 0.6); L([4.4, 0, 3.1, 0.24], 0.04, '#ffd0a0'); L([4.4, 0, 3.1, -0.24], 0.04, '#ffd0a0'); al(1); }
    g.restore();
    if (na === 'mace' && wu > 0) { var mx = -0.3 + cos(T * 7) * 0.25, my = 3.3 + wu * 0.5; bar(-0.2, 2.35, -0.3, 2.95, 0.22, '#2b2b35'); chainL(-0.3, 2.95, mx, my, 0, 1); glow(mx, my, 0.9, 0.9, FIRE, wu); put(bake('cavm', [-0.42, -0.42, 0.42, 0.42], function () { for (i = 0; i < 9; i++) { a = i * TAU / 9; spike(cos(a) * 0.2, sin(a) * 0.2, cos(a) * 0.2, sin(a) * 0.2, 0.06, '#dfe3e8'); } SP(0, 0, 0.25, '#5d5d6a'); }), mx, my, T * 6); }
    bar(-0.3, 2.42, 0.02, 2.0, 0.24, '#34343f'); bar(0.02, 2.0, 0.3, 1.9, 0.2, '#4a4a58'); C(0.34, 1.9, 0.13, '#8a8a96');
    put(bake('cavs', [0.1, 0.9, 1.1, 2.4], function () {       // heater shield
      PG([0.2, 2.22, 0.6, 2.3, 1.02, 2.22, 1.0, 1.55, 0.62, 1.02, 0.22, 1.55], '#8a8a96', 0.4); PG([0.27, 2.15, 0.6, 2.22, 0.95, 2.15, 0.93, 1.58, 0.62, 1.13, 0.29, 1.58], '#b3241c', 0.5); star8(0.61, 1.76, 0.25, '#f2ecdf'); rv(0.24, 2.18, 0.98, 2.18, 5, 0.024); chips(0.3, 1.3, 0.6, 0.8, 9, 3);
    }));
    put(dmgSp('cav', D, [-2.2, 0.6, 2.2, 3.4], function (k) { crack([0.75, 2.18, 0.6, 1.9, 0.78, 1.6], 0); if (k > 1) { crack([-0.35, 2.55, -0.1, 2.2, -0.3, 1.8], 1); crack([1.2, 1.5, 1.5, 1.2, 1.35, 0.8], 1); } if (k > 2) { hole(-1.5, 1.36, 0.5, 0.3, 4); crack([-0.3, 3.3, -0.2, 3.0, -0.36, 2.75], 1); hole(0.6, 1.42, 0.3, 0.34, 8); } }));
    if (D > 1) smoke(-1.5, 1.5, 0.7, 0.2, '#1c1618'); if (D > 2) { fire(-1.5, 1.45, 0.16, 0.5, 3); sparks(0.9, 1.0, 0.6); }
    weak(b, -1.1, 1.0, 0.26);
  }

  // ---- La Strega della Tempesta: sail-winged sand gondola
  function temWing(s, D, rot) {
    var i, m = s;
    put(bake('tem' + s + (D > 1 ? 'b' : ''), s < 0 ? [-5.1, -0.8, 0.2, 2.6] : [-0.2, -0.8, 5.1, 2.7], function () {
      var F = [0.3, 0.35, 2.2, 1.55, 4.3, 2.42, 4.0, 1.3, 4.2, 0.6, 3.3, 0.4, 3.35, -0.28, 2.5, -0.05, 2.2, -0.5, 1.2, -0.6].map(function (q, j) { return j % 2 ? q : q * m; });
      PG(F, s < 0 ? '#c79a58' : '#d9b172', 0.42);
      clipP(F, function () { for (i = 0; i < 5; i++) { P([m * 0.3, 0.35, m * (4.6 - i * 0.55), 2.4 - i * 0.72, m * (4.5 - i * 0.6), 2.0 - i * 0.72], 'rgba(90,50,24,0.34)'); P([m * 0.3, 0.32, m * (4.5 - i * 0.6), 2.0 - i * 0.72, m * (4.4 - i * 0.62), 1.72 - i * 0.7], 'rgba(255,238,196,0.22)'); } chips(min(0, m * 4), -0.4, 4, 2.4, 20, 5); });
      bar(m * 0.25, 0.35, m * 4.3, 2.42, 0.13, '#6e3a20'); bar(m * 0.25, 0.15, m * 3.3, -0.25, 0.09, '#6e3a20'); bar(m * 0.3, 0.25, m * 4.1, 1.1, 0.07, '#6e3a20'); bar(m * 0.3, 0.3, m * 4.2, 0.5, 0.05, '#6e3a20');
      PG([m * 2.2, 0.75, m * 2.7, 0.95, m * 2.75, 0.55, m * 2.25, 0.4], '#a5502c', 0.3); L([m * 2.2, 0.75, m * 2.7, 0.95, m * 2.75, 0.55, m * 2.25, 0.4, m * 2.2, 0.75], 0.03, '#f0dcae'); PG([m * 1.2, 0.55, m * 1.5, 0.7, m * 1.55, 0.35, m * 1.2, 0.2], '#76804e', 0.3);
      PG([m * 4.3, 2.42, m * 4.85, 1.62, m * 4.0, 1.85], '#c1382a', 0.4); SP(m * 4.3, 2.42, 0.11, BRASS);
      if (D > 1) { P([m * 3.0, 1.4, m * 3.4, 1.55, m * 3.3, 0.95, m * 2.95, 0.8], '#1c1216'); P([m * 1.8, 0.1, m * 2.2, 0.2, m * 2.0, -0.3], '#1c1216'); }
    }), 0, 0, rot);
    g.save(); g.rotate(rot); for (i = 0; i < 4; i++) { var u = sin(T * 8 + i * 1.3 + s) * 0.12, rx = m * [2.2, 3.34, 4.18, 4.0][i], ry = [-0.48, -0.26, 0.6, 1.3][i]; Q([rx, ry, rx - 0.2, ry - 0.25 + u, rx - 0.35, ry - 0.55 + u * 1.6], 0.06, i % 2 ? '#c1382a' : '#a5702c'); } g.restore();
  }
  function tempesta(b, V) {
    var gr = b.grounded, D = V.D, wu = V.wu, na = V.na, W = isWeak(b), flap = gr ? -0.25 : sin(T * 2.2) * 0.12, i, u, hot = (na === 'gust' || na === 'lightning') ? wu : 0, spin = T * (2 + hot * 8);
    for (i = 0; i < 6; i++) puff(-2.6 + i * 1.05 + sin(T * 0.7 + i) * 0.3, 3.35 + sin(T * 0.9 + i * 2) * 0.2 + (i % 2) * 0.35, 1.05 + (i % 3) * 0.25, 0.85, i % 2 ? '#4a4060' : '#352c48', i + T * 0.1);
    if ((T * 1.7) % 3 < 0.12 || (na === 'lightning' && wu > 0.4)) { arcFx(-1.2, 3.2, -0.9, 1.5, 0.05, VIOLET, 3); glow(-1, 2.8, 2.2, 1.8, VIOLET, 0.8); if (hot > 0.5) arcFx(1.7, 3.2, 1.8, 1.2, 0.05, VIOLET, 11); }
    temWing(-1, D, flap); temWing(1, D, -flap);
    put(bake('temm', [-0.9, 0.2, 1.8, 3.8], function () { var F = [0.02, 0.5, -0.3, 2.0, -0.58, 3.55, 0.5, 2.3, 1.52, 0.62, 0.8, 0.5]; layer(function () { PG(F, '#ead09a', 0.42); clipP(F, function () { for (i = 0; i < 5; i++) L([-0.5 + i * 0.05, 3.5 - i * 0.5, 1.5, 1.9 - i * 0.35], 0.03, 'rgba(90,50,24,0.4)'); P([-0.6, 3.6, 0.1, 0.4, 0.4, 0.4], 'rgba(90,50,24,0.25)'); }); bar(0, 0.35, -0.62, 3.65, 0.12, '#6e3a20'); SP(-0.62, 3.66, 0.1, BRASS); C(0.35, 1.45, 0.48, '#6e3a20'); A(0.35, 1.45, 0.44, 0, TAU, 0.07, BRASS); C(0.35, 1.45, 0.38, '#1c1428'); }); }));
    glow(0.35, 1.45, 1.1 + hot, 1.1 + hot, VIOLET, 0.55 + hot * 0.45);
    for (i = 0; i < 3; i++) A(0.35, 1.45, 0.32 - i * 0.09, spin * (1 + i * 0.4) + i * 2, spin * (1 + i * 0.4) + i * 2 + 2.6, 0.05, i ? '#e6d4ff' : '#a77bff'); C(0.35, 1.45, 0.07, '#ffffff');
    put(bake('temg', [-1.9, -1.7, 3.1, 0.2], function () {
      layer(function () { var H = [-1.45, -0.22, -1.55, -0.6, -1.1, -1.0, 0.8, -1.06, 1.9, -0.8, 2.75, -0.4, 1.7, -0.16]; PG(H, '#8c4a28', 0.45); clipP(H, function () { planks(-1.6, -1.1, 4.4, 0.9, 5, '#8c4a28', 7); streak(-1.5, -1, 4.2, 0.8, 14, 3); chips(-1.5, -1, 4, 0.8, 16, 2); R(-1.6, -1.2, 4.5, 0.4, vg(-1.2, -0.8, 'rgba(10,4,10,0)', 'rgba(10,4,10,0.6)')); }); CY(-1.55, -0.3, 3.4, 0.13, BRASS); rv(-1.4, -0.24, 1.7, -0.24, 14); spike(2.5, -0.42, 0.5, 0.12, 0.12, '#e0b13c'); lamp(0.27, -0.62, 0.11); lamp(0.99, -0.6, 0.11); });
      layer(function () { CY(-1.88, -0.7, 0.45, 0.42, IRON); [-0.95, 0.35].forEach(function (q) { bar(q, -0.95, q + 0.4, -0.95, 0.12, IRON); SP(q + 0.2, -1.32, 0.23, '#4b4a4d'); CX(q + 0.14, -1.12, 0.12, 0.12, BRASS); L([q + 0.0, -1.32, q + 0.4, -1.32], 0.05, '#c1382a'); }); });
    }));
    put(dmgSp('tem', D, [-1.7, -1.2, 2.8, 0], function (k) { crack([-0.9, -0.3, -0.55, -0.7, -0.8, -0.95], k > 1); hole(1.45, -0.6, 0.42, 0.34, 3); if (k > 1) hole(-1.15, -0.65, 0.42, 0.4, 7); if (k > 2) { hole(0.25, -0.62, 0.55, 0.42, 9); crack([2.4, -0.4, 2.0, -0.6, 1.8, -0.4], 1); } }));
    glow(0.6, -0.62, 1.5, 0.5, GOLD, 0.3); al(0.6); E(-1.9, -0.5, 0.07, 0.1 + 0.55 * abs(sin(T * 21)), '#c9c2b4'); al(1); C(-1.9, -0.5, 0.09, '#1c1614');
    if (na === 'bombs') glow(-0.1, -1.35, 1.7, 0.8, FIRE, wu);
    for (i = 0; i < 2; i++) { u = -0.75 + i * 1.3; glow(u, -1.58, 0.25, 0.25, EMBER, 0.5 + 0.4 * sin(T * 9 + i)); }
    if (!gr) { jet(-2.05, -0.5, 1.1, 0.15, 2); al(0.6); for (i = 0; i < 7; i++) { u = (T * 1.3 + i / 7) % 1; C(-1.4 - u * 3.4, -1.0 - u * 0.9 + sin(i * 3) * 0.3, 0.05, '#ead09a'); } al(1); } else { smoke(-1.5, -0.3, 0.9, 0.5, '#221c1e'); puff(-1.0, -1.1, 0.7, 0.8, '#d8c090'); puff(0.7, -1.1, 0.6, 0.8, '#d8c090', 2); }
    // the witch
    var c1 = sin(T * 7) * 0.18, c2 = sin(T * 7 - 1.2) * 0.2;
    cloak(cloakSp('temc', 1.95, 0.95, '#2c1d44', '#5d4486', '#b090dc', 7, false), 0.2, 0.55, c1 * 0.8 - (gr ? 0.35 : 0), 0);
    var sy = sin(T * 5) * 0.12 + hot * 0.3;
    put(bake('temw', [-0.25, -0.35, 0.95, 1.85], function () {
      layer(function () { SG([0.12, 0.62, 0.5, 0.62, 0.72, 0.1, 0.76, -0.25, -0.1, -0.25, 0.0, 0.2], '#4a3568', 0.5); L([0.36, 0.55, 0.4, -0.2], 0.03, '#c9a36a'); R(0.02, 0.1, 0.66, 0.06, '#c9a36a'); SP(0.4, 0.13, 0.05, '#b98cff'); });
    }));
    var ST = V.stun || W || gr, M = ST ? 's' : mood(b, V); if (ST) sy = -0.3 + sin(T * 2.4) * 0.03;
    nod(0.3, 0.5, ST ? -0.42 + sin(T * 2.4) * 0.05 : (M ? 0.12 : sin(T * 1.7) * 0.04), ST ? -0.08 : 0, function () {
    put(bake('temh' + M, [-0.45, 0.2, 1.1, 2.0], function () {
      layer(function () { SG([0.0, 0.44, -0.16, 0.9, -0.02, 1.3, -0.3, 1.86, 0.36, 1.5, 0.76, 1.16, 0.8, 0.98, 0.6, 0.44], '#3b2a52', 0.6); SG([0.12, 0.5, 0.06, 0.96, 0.36, 1.18, 0.74, 1.04, 0.72, 0.56, 0.46, 0.44], '#0d0814', 0.1); });
      layer(function () { face(0.42, 0.8, 0.31, { skin: '#ecd0c4', brow: '#6a4a72', iris: '#8a4ae0', m: M }); L([0.3, 0.7, 0.36, 0.52], 0.025, '#6a3a8a'); L([0.42, 0.68, 0.46, 0.56], 0.02, '#6a3a8a'); Q([0.62, 1.05, 0.68, 0.94, 0.73, 0.85, 0.8, 0.74], 0.028, '#f0dcff'); Q([0.69, 0.68, 0.7, 0.6, 0.66, 0.5, 0.52, 0.46], 0.024, '#e6ccff'); P([0.48, 0.79, 0.64, 0.79, 0.6, 0.7, 0.5, 0.67], '#f2d8dc'); }, { light: 0.1 });
      layer(function () { P([0.14, 1.06, 0.3, 1.14, 0.2, 0.84, 0.26, 0.5, 0.1, 0.4, 0.04, 0.7], '#d8cfe8'); P([0.26, 1.13, 0.5, 1.14, 0.38, 1.0, 0.3, 0.92], '#efe8fa'); PG([-0.06, 1.06, 0.3, 1.32, 0.8, 1.12, 0.84, 1.0, 0.5, 1.1, 0.24, 1.08, 0.1, 0.82, 0.12, 0.42, -0.02, 0.42], '#533a72', 0.5); Q([0.14, 0.46, 0.08, 0.84, 0.26, 1.1, 0.52, 1.13, 0.82, 1.02], 0.035, '#c9a36a'); }, { sh: 0.03 });
    })); if (M && !ST) glow(0.575, 0.84, 0.13, 0.1, VIOLET, 0.55); }, 1.6);
    g.save(); g.translate(1.78, 0.42 + sy); g.rotate(ST ? -0.34 : -0.07 + sin(T * 2.4) * 0.02);      // staff and ball stand beside the face, the light falls on her profile
    glow(0, 0.62, 0.62 + hot * 0.3, 0.62 + hot * 0.3, VIOLET, 0.6 + hot * 0.3);
    put(bake('temo', [-0.36, -1.0, 0.36, 0.95], function () { layer(function () { bar(0.02, -0.9, 0, 0.45, 0.08, '#7a5230'); Q([0.02, 0.4, -0.2, 0.5, -0.24, 0.72, -0.1, 0.86], 0.06, '#7a5230'); Q([0.0, 0.42, 0.2, 0.52, 0.22, 0.72, 0.12, 0.82], 0.05, '#5a3a24'); rope([-0.06, 0.2, 0.06, 0.24], 0.05); rope([-0.06, 0.28, 0.06, 0.32], 0.05); }); SP(0, 0.63, 0.145, '#b48cf0'); C(-0.04, 0.68, 0.05, '#fff4ff'); }));
    g.restore(); arm2('temaf', 0.5, 0.36, 1.76, 0.44 + sy, 0.62, 0.24, -1, { c: '#5d4486', cuff: '#c9a36a', skin: '#dcbcb4', hand: 'fist' });
    if (na === 'gust' && wu > 0) { al(wu * 0.8); for (i = 0; i < 4; i++) A(1.8, 1.04 + sy, 0.42 + i * 0.26, spin + i * 1.3, spin + i * 1.3 + 1.9, 0.05, '#f3e2b8'); al(1); }
    if (D > 0) smoke(-1.0, -0.2, 0.7, 0.25, '#221c1e'); if (D > 1) { fire(-1.15, -0.5, 0.16, 0.5, 2); sparks(1.0, -0.6, 0.9); } if (D > 2) fire(1.45, -0.45, 0.18, 0.55, 6);
    weak(b, -0.4, -0.6, 0.3);
  }

  // ---- Il Gigante di pietra: a walking megalith, spirals of ember in the stone
  function spiral(x, y, r, a0, w, c) { var i, a = [], n = 40; for (i = 0; i <= n; i++) { var u = i / n, an = a0 + u * TAU * 1.9; a.push(x + cos(an) * r * (1 - u * 0.86), y + sin(an) * r * (1 - u * 0.86)); } L(a, w, c); }
  function rock(a, c, seed) {                                 // weathered limestone block
    var b = bb(a, 0), h = bb(a, 1), i, w = b[1] - b[0], hh = h[1] - h[0];
    PG(a, c, 0.46);
    clipP(a, function () {
      for (i = 0; i < w * hh * 9; i++) { var x = b[0] + rnd(seed + i * 1.3) * w, y = h[0] + rnd(seed + i * 2.9) * hh, r = 0.03 + rnd(seed + i * 4.1) * 0.09; E(x, y, r, r * 0.7, 'rgba(70,38,20,0.32)'); E(x - r * 0.3, y - r * 0.5, r, r * 0.4, 'rgba(255,236,190,0.22)'); }
      for (i = 0; i < 3; i++) { var yy = h[0] + hh * (0.2 + 0.3 * i) + rnd(seed + i) * 0.12; Q([b[0], yy, b[0] + w * 0.35, yy + 0.05, b[0] + w * 0.7, yy - 0.05, b[1], yy + 0.03], 0.025, 'rgba(70,38,20,0.35)'); }
      R(b[1] - w * 0.2, h[0], w * 0.2, hh, 'rgba(50,20,24,0.22)');
    });
    L(a.concat([a[0], a[1]]), 0.05, 'rgba(38,18,14,0.75)');
  }
  function grass(x, y, w, seed, c) { for (var i = 0; i < w * 14; i++) { var gx = x + i / 14; L([gx, y, gx + sin(T * 1.6 + i + seed) * 0.03 + (rnd(seed + i) - 0.5) * 0.1, y + 0.1 + rnd(seed + i * 2) * 0.16], 0.035, i % 3 ? c || '#6d8a3c' : '#93a94e'); } }
  function gigante(b, V) {
    var ST = V.stun, D = V.D, wu = V.wu, na = V.na, walk = ST ? 0 : sin(num(b.x, 0) * 0.9) * 0.5, stomp = b.stompT > 0 ? clamp(b.stompT / 0.9, 0, 1) : 0, cr = ST ? 0.8 : 0, i, L1 = '#d3ab62', L2 = '#b48a48', carve = ST ? 0.35 : 0.75 + 0.25 * sin(T * 3), col = ST ? '#4fe0f0' : '#ff9a3c', cg = ST ? CYAN : FIRE;
    if (na === 'stomp' && wu > 0) glow(0.9, 0.1, 2.8, 0.9, FIRE, wu); if (na === 'sig_pugno' && wu > 0) glow(-1.2, 7, 2.2, 2.2, FIRE, wu);
    g.translate(0, -cr);
    var fd1 = V.gdrop ? num(V.gdrop(-0.82 + walk * 0.5, 0.5, 0.9), 0) : 0, fd2 = V.gdrop && !stomp ? num(V.gdrop(0.82 - walk * 0.5, 0.5, 0.9), 0) : 0;
    function arm(s, x1, y1, x2, y2, fist) {
      var x0 = 1.62 * s, y0 = 4.55, l;
      l = atan2(y1 - y0, x1 - x0); put(bake('gga', [-0.5, -0.55, 2.1, 0.55], function () { rock([-0.35, -0.42, 0.7, -0.46, 1.72, -0.36, 1.82, 0.3, 0.8, 0.46, -0.3, 0.42], L2, 5); rock([-0.32, -0.36, 0.3, -0.5, 0.42, 0.46, -0.34, 0.4], L1, 9); }), x0, y0, l, sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) / 1.65, 1);
      l = atan2(y2 - y1, x2 - x1); put(bake('ggf', [-0.45, -0.55, 1.9, 0.6], function () { rock([-0.3, -0.34, 1.2, -0.42, 1.3, 0.4, -0.26, 0.36], L1, 15); }), x1, y1, l, sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1)) / 1.35, 1);
      if (fist) put(bake('ggh', [-0.65, -0.7, 0.65, 0.6], function () { rock([-0.5, -0.45, -0.2, -0.58, 0.3, -0.55, 0.52, -0.25, 0.5, 0.35, 0.1, 0.48, -0.4, 0.4], L1, 21); for (var k = 0; k < 3; k++) seam([-0.3 + k * 0.26, -0.56, -0.26 + k * 0.26, -0.12]); }), x2, y2, 0, s, 1);
    }
    var sw = b.hasStone ? 0 : sin(T * 3) * 0.2, slam = na === 'sig_pugno' ? wu : 0;
    if (b.hasStone) arm(1, 1.9, 6.0, 0.62, 7.2); else arm(1, 2.35, 3.6 - sw * 0.5, 2.55, 2.5 - sw, 1);
    function leg(x, lift, dx, fd) {
      put(bake('ggl', [-0.75, 0.9, 0.75, 2.6], function () { rock([-0.42, 1.0, 0.4, 0.96, 0.46, 1.7, 0.4, 2.45, -0.44, 2.45, -0.5, 1.6], L1, 31); }), x + dx * 0.8, cr * 0.6 + lift * 0.7);
      if (fd > 0.03) R(x + dx - 0.36, -fd + cr + lift + 0.4, 0.72, fd + 0.4, L2);
      put(bake('ggt', [-0.75, -0.1, 0.8, 1.2], function () { rock([-0.56, 0.02, 0.62, 0, 0.6, 0.52, 0.42, 1.06, -0.46, 1.04, -0.6, 0.5], L2, 37); for (var k = 0; k < 3; k++) seam([0.0 + k * 0.2, 0.02, 0.02 + k * 0.2, 0.3]); }), x + dx, cr + lift * 1.2 - fd);
    }
    leg(0.82, stomp, -walk * 0.5, fd2); leg(-0.82, 0, walk * 0.5, fd1);
    if (abs(walk) > 0.42) { puff(-0.9 + walk * 0.5, cr + 0.15, 0.5, 0.8, '#d8c090'); puff(0.9 - walk * 0.5, cr + 0.15, 0.45, 0.8, '#d8c090', 2); }
    put(bake('ggb', [-2.2, 4.2, 2.3, 6.9], function () {      // the ruin he carries on his back: standing stones of different age and height
      layer(function () { rock([1.0, 4.5, 1.72, 4.5, 1.86, 5.6, 1.6, 5.96, 1.12, 5.8], '#8f6a48', 91); });
      layer(function () { rock([-1.95, 4.5, -1.1, 4.5, -1.18, 6.1, -1.42, 6.62, -1.86, 6.3, -2.02, 5.4], '#a07a48', 95); });
      layer(function () { rock([-1.16, 4.6, -0.6, 4.6, -0.66, 5.7, -1.1, 5.86], '#7c5a48', 99); rock([0.62, 4.6, 1.1, 4.6, 1.02, 5.4, 0.7, 5.5], '#a5825a', 103); });
      layer(function () { rock([-2.1, 6.2, -0.96, 6.5, -1.0, 6.78, -2.06, 6.5], '#b08c58', 107); }, { sh: 0.1 });
    }));
    put(bake('gg1', [-2.1, 1.8, 2.1, 5.2], function () {
      layer(function () { rock([-1.3, 1.95, 1.3, 1.95, 1.5, 2.5, -1.5, 2.5], '#8f6a38', 3); });
      layer(function () { rock([-1.62, 2.3, -0.1, 2.22, -0.06, 3.42, -1.7, 3.5], L2, 41); rock([0.0, 2.22, 1.56, 2.3, 1.64, 3.5, 0.04, 3.42], L2, 47); });
      layer(function () { rock([-1.9, 3.5, 0.3, 3.42, 0.24, 4.98, -1.5, 5.06, -1.92, 4.7], L1, 51); rock([0.36, 3.42, 1.86, 3.5, 1.92, 4.66, 1.5, 5.04, 0.3, 4.98], L1, 57); });
      spiral(-0.8, 4.2, 0.52, 0.4, 0.13, '#4a2414'); spiral(1.08, 4.2, 0.4, 2.4, 0.11, '#4a2414'); spiral(-0.86, 2.86, 0.36, 1, 0.1, '#4a2414'); L([0.5, 2.55, 0.8, 2.85, 1.1, 2.55, 1.4, 2.85], 0.09, '#4a2414'); L([0.5, 2.85, 0.8, 3.15, 1.1, 2.85, 1.4, 3.15], 0.09, '#4a2414');
      [[-1.75, 3.5], [1.45, 3.5]].forEach(function (q) { RG(q[0], q[1] - 0.22, 0.3, 0.46, IRON); rv(q[0] + 0.15, q[1] - 0.14, q[0] + 0.15, q[1] + 0.16, 2, 0.04); });
    }));
    glow(-0.8, 4.2, 1.1, 1.1, cg, 0.5 * carve + 0.3 * wu); glow(1.08, 4.2, 0.9, 0.9, cg, 0.45 * carve + 0.3 * wu); al(carve); spiral(-0.8, 4.2, 0.52, 0.4, 0.05, col); spiral(1.08, 4.2, 0.4, 2.4, 0.045, col); spiral(-0.86, 2.86, 0.36, 1, 0.04, col); L([0.5, 2.55, 0.8, 2.85, 1.1, 2.55, 1.4, 2.85], 0.04, col); L([0.5, 2.85, 0.8, 3.15, 1.1, 2.85, 1.4, 3.15], 0.04, col); al(1);
    // the head: one weathered block with a carved face. Brows, lids and jaw are slabs of their own, so stone can frown, roar and nod off
    var M = mood(b, V), roar = M === 'a' ? 0.3 + 0.03 * sin(T * 19) : (ST ? 0.24 : 0.02 + 0.015 * sin(T * 1.4));
    g.save(); g.translate(-0.08, 4.86); g.rotate(ST ? -0.24 + sin(T * 2.2) * 0.04 : (M ? 0.05 : sin(T * 1.4) * 0.025)); g.translate(0, ST ? -0.16 : 0);
    P([-0.7, 0.42, 0.72, 0.42, 0.62, -0.12 - roar, -0.6, -0.12 - roar], '#160a10'); if (M === 'a') { glow(0, 0.2, 0.9, 0.5, FIRE, 0.8); P([-0.4, 0.3, 0.42, 0.3, 0.3, 0.06 - roar * 0.5, -0.28, 0.08 - roar * 0.5], '#c8481c'); P([-0.24, 0.26, 0.26, 0.26, 0.16, 0.12 - roar * 0.3, -0.14, 0.12 - roar * 0.3], '#ffc25a'); }
    put(bake('ggj', [-0.95, -0.62, 0.95, 0.42], function () {      // jaw
      rock([-0.8, 0.26, -0.5, 0.18, -0.1, 0.22, 0.3, 0.16, 0.78, 0.26, 0.74, -0.2, 0.46, -0.5, -0.4, -0.54, -0.72, -0.24], '#b08a50', 113); PG([-0.66, 0.24, -0.4, 0.2, -0.42, 0.36, -0.62, 0.34], '#e0cc9a', 0.4); PG([-0.3, 0.2, -0.06, 0.21, -0.1, 0.4, -0.28, 0.33], '#cdb684', 0.4); PG([0.16, 0.18, 0.4, 0.16, 0.36, 0.3, 0.2, 0.34], '#e0cc9a', 0.4); PG([0.5, 0.2, 0.7, 0.24, 0.66, 0.38, 0.54, 0.3], '#b8a070', 0.4);
      P([-0.7, -0.2, -0.36, -0.36, 0.5, -0.34, 0.44, -0.5, -0.38, -0.52], 'rgba(58,28,44,0.45)'); for (i = 0; i < 9; i++) dab(-0.5 + i * 0.13, -0.5 - rnd(i) * 0.06, -1.5 + (rnd(i + 3) - 0.5) * 0.5, 0.2, 0.04, i % 2 ? '#6d8a3c' : '#52683a');
    }), 0, -roar, ST ? 0.1 : 0);
    put(bake('ggs' + (D > 2 ? 'b' : ''), [-1.25, 0.1, 1.25, 1.75], function () {      // skull: temples, cheekbones, nose, upper teeth
      layer(function () { rock(D > 2 ? [-1.0, 0.3, -1.1, 0.9, -0.92, 1.42, -0.3, 1.62, 0.24, 1.56, 0.4, 1.2, 0.72, 1.3, 1.06, 0.86, 0.98, 0.3] : [-1.0, 0.3, -1.1, 0.9, -0.92, 1.42, -0.3, 1.62, 0.5, 1.58, 0.96, 1.36, 1.1, 0.86, 0.98, 0.3], '#c79f5c', 121); P([0.42, 1.56, 0.96, 1.36, 1.08, 0.86, 0.96, 0.32, 0.6, 0.32, 0.72, 0.8], 'rgba(58,24,48,0.5)'); });
      P([-0.78, 1.0, -0.2, 0.92, -0.18, 0.62, -0.42, 0.5, -0.76, 0.62], '#1a0c14'); P([0.2, 0.92, 0.76, 1.0, 0.74, 0.62, 0.42, 0.5, 0.18, 0.62], '#14080f');
      layer(function () { rock([-0.98, 0.26, -0.24, 0.3, -0.34, 0.56, -0.8, 0.66, -1.04, 0.5], '#d8b472', 127); rock([0.98, 0.26, 0.24, 0.3, 0.34, 0.54, 0.8, 0.64, 1.02, 0.5], '#a57e4a', 131); });
      layer(function () { PG([-0.16, 1.02, 0.14, 1.02, 0.18, 0.62, 0.3, 0.44, 0.1, 0.34, -0.2, 0.36, -0.28, 0.46, -0.16, 0.66], '#d0a864', 0.55); P([0.02, 1.0, 0.14, 1.02, 0.18, 0.62, 0.3, 0.44, 0.1, 0.34, 0.06, 0.6], 'rgba(58,24,48,0.42)'); });
      PG([-0.58, 0.3, -0.34, 0.31, -0.38, 0.14, -0.54, 0.17], '#e0cc9a', 0.4); PG([-0.12, 0.32, 0.12, 0.32, 0.08, 0.18, -0.1, 0.15], '#cdb684', 0.4); PG([0.36, 0.31, 0.56, 0.3, 0.54, 0.16, 0.4, 0.13], '#bca47a', 0.4);
      crack([-0.62, 1.5, -0.5, 1.2, -0.66, 1.04]); L([-0.5, 1.44, -0.1, 1.5, 0.3, 1.42], 0.05, 'rgba(74,36,20,0.7)'); C(-0.1, 1.32, 0.09, '#4a2414'); C(-0.1, 1.32, 0.05, '#d8b472');
    }));
    // eyes: small embers deep in the sockets, turned to the bike
    var ec = M === 'a' ? RED : '#ffb03a', ea = ST ? flick() : 0.85, ey = ST ? 0.66 : 0.75, ew = ST ? 0.07 : 0.15; for (i = -1; i < 2; i += 2) { if (!ST || ea > 0.3) eye(i * 0.46 - 0.07, ey, 0.24, ew, ec, ea); if (ST) P([i * 0.46 - 0.3, 0.98, i * 0.46 + 0.3, 0.98, i * 0.46 + 0.28, 0.72, i * 0.46 - 0.28, 0.72], i < 0 ? '#c09656' : '#8a6644'); }
    put(bake('ggw', [-0.55, -0.2, 0.55, 0.28], function () { rock([-0.44, -0.1, 0.38, -0.08, 0.44, 0.14, 0.1, 0.2, -0.46, 0.14], '#d8b270', 137); for (i = 0; i < 5; i++) dab(-0.3 + i * 0.15, 0.16, 1.4 + (rnd(i) - 0.5), 0.12, 0.03, '#6d8a3c'); }), -0.46, 1.06 + (ST ? 0.04 : (M ? -0.1 : 0)), ST ? 0.26 : (M ? -0.36 : -0.06));
    put(bake('ggv', [-0.55, -0.2, 0.55, 0.28], function () { rock([-0.38, -0.08, 0.44, -0.1, 0.46, 0.14, -0.1, 0.18, -0.44, 0.12], '#a88250', 141); }), 0.46, 1.06 + (ST ? 0.0 : (M ? -0.1 : 0.05)), ST ? -0.2 : (M ? 0.36 : 0.02));
    grass(-0.7, 1.56, 0.6, 1); if (D < 3) grass(0.1, 1.56, 0.5, 5); C(-0.62, 1.82, 0.07, '#f3eafa'); C(-0.62, 1.82, 0.03, '#b56ad0');
    g.restore();
    grass(-1.8, 4.98, 0.9, 9); grass(1.0, 5.0, 0.6, 12);
    put(dmgSp('gg', D, [-2, 1.9, 2, 5.1], function (k) { crack([-1.3, 5.0, -1.0, 4.5, -1.3, 4.0, -1.05, 3.6], k > 1); if (k > 1) { crack([1.6, 4.6, 1.2, 4.0, 1.5, 3.5, 1.2, 2.9, 1.45, 2.4], 1); P([1.95, 5.1, 1.35, 5.08, 1.95, 4.4], 'rgba(20,8,6,0.8)'); } if (k > 2) { crack([-0.4, 4.9, -0.1, 4.2, -0.5, 3.7, -0.2, 3.3], 1); crack([-1.6, 3.4, -1.1, 3.1, -1.35, 2.6, -1.1, 2.3], 1); hole(1.0, 2.75, 0.8, 0.6, 5); } }));
    if (b.hasStone) { arm(-1, -2.1, 6.0, -1.5, 7.3); if (na === 'roll') glow(-0.5, 7.9, 2.6, 2.6, FIRE, wu); bigStone(-0.5, V.stun ? 7.62 : 7.9, 1.3, V.stun ? 0.4 + sin(T * 1.6) * 0.03 : T * 0.3, na === 'roll' ? wu : 0); } else arm(-1, -2.4 - slam * 0.1, 3.6 + slam * 2.6 + sw * 0.5, -2.6 + slam * 0.9, 2.5 + slam * 4.4 + sw, 1);
    if (D > 0) for (i = 0; i < 4; i++) { var u = (T * 0.8 + i / 4) % 1; al(1 - u); R(-1.2 + i * 0.8, 3.4 - u * u * 3, 0.1, 0.1, L2); } al(1);
    if (D > 1) glow(1.3, 3.4, 1.2, 1.4, EMBER, 0.4); if (D > 2) smoke(0.9, 3.1, 0.8, 0.4, '#6d5a48');
    weak(b, 0, 3.0, 0.36);
    if (ST) { puff(1.4, 6.9, 0.5, 0.7, '#cfc0a0'); }
  }
  function bigStone(x, y, r, rot, hot) {
    put(bake('meg' + r, [-r * 1.1, -r * 1.1, r * 1.1, r * 1.1], function () {
      var a = [], i, n = 13; for (i = 0; i < n; i++) { var k = r * (0.95 + 0.07 * rnd(i + 3)); a.push(cos(i * TAU / n) * k, sin(i * TAU / n) * k); }
      rock(a, '#c79f58', 81); spiral(0, 0, r * 0.62, 0, r * 0.11, '#4a2414');
    }), x, y, rot);
    put(bake('megl' + r, [-r, -r, r, r], function () { var gr = g.createRadialGradient(-r * 0.4, r * 0.45, r * 0.1, 0, 0, r); if (gr && gr.addColorStop) { gr.addColorStop(0, 'rgba(255,236,190,0.35)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(30,8,14,0.6)'); C(0, 0, r * 0.97, gr); } }, { light: 0, rim: 0, line: 0, grain: 0 }), x, y);
    if (hot > 0.05) { g.save(); g.translate(x, y); g.rotate(rot); al(hot); spiral(0, 0, r * 0.62, 0, r * 0.05, '#ffb03a'); al(1); g.restore(); }
  }

  // ---- Il Gran Corsaro: the pirate king's war rig
  function cannonSp(s) { return bake('can' + s, [-2.4 * s, -0.5 * s, 0.6 * s, 0.5 * s], function () { CY(-1.9 * s, -0.19 * s, 2.0 * s, 0.38 * s, '#4b4a4d'); CY(-2.2 * s, -0.27 * s, 0.38 * s, 0.54 * s, '#6d6a68'); [-1.3, -0.7].forEach(function (q) { CY(q * s, -0.23 * s, 0.12 * s, 0.46 * s, BRASS); }); E(-2.2 * s, 0, 0.05 * s, 0.17 * s, '#080506'); SP(0.12 * s, 0, 0.34 * s, '#5d5751'); A(0.12 * s, 0, 0.2 * s, 0, TAU, 0.05 * s, BRASS); }); }
  function cannonT(x, y, a, s, heat, kick) {                  // turret: base stays, barrel aims towards -x
    put(bake('cab' + s, [-0.8 * s, -0.1, 0.8 * s, 0.7 * s], function () { PG([-0.68 * s, 0, 0.68 * s, 0, 0.46 * s, 0.56 * s, -0.46 * s, 0.56 * s], '#7a4526', 0.45); hazard(-0.6 * s, 0.03, 1.2 * s, 0.12 * s); rv(-0.4 * s, 0.4 * s, 0.4 * s, 0.4 * s, 5, 0.035); }), x, y);
    g.save(); g.translate(x, y + 0.6 * s); g.rotate(a); g.translate(kick, 0); put(cannonSp(s)); if (heat > 0) { glow(-2.25 * s, 0, 1.0 * s, 0.8 * s, FIRE, heat); al(heat * 0.7); C(-2.23 * s, 0, 0.13 * s, '#ffd08a'); al(1); } if (kick > 0) jet(-2.2 * s, 0, 1.4 * s, 0.32 * s, 3); g.restore();
  }
  function pirateSp(k, m) {
    return bake('pir' + k.id + (m || ''), [-0.7, -0.05, 0.75, 2.1], function () {
      layer(function () { bar(-0.14, 0.5, -0.18, 0.02, 0.2, k.pants); bar(0.14, 0.5, 0.18, 0.02, 0.2, k.pants); SG([-0.32, 1.18, 0, 1.26, 0.32, 1.18, 0.36, 0.6, 0.3, 0.4, -0.3, 0.4, -0.36, 0.6], k.shirt, 0.42); if (k.stripe) for (var i = 0; i < 4; i++) R(-0.32, 0.52 + i * 0.17, 0.64, 0.06, k.stripe); R(-0.33, 0.44, 0.66, 0.1, '#3a2418'); R(-0.06, 0.43, 0.14, 0.12, BRASS); });
      layer(function () { face(0.02, 1.5, 0.36, { skin: k.skin, beard: k.beard, brow: k.brow, long: k.long, iris: k.iris, m: m }); if (k.band) { SG([-0.35, 1.66, -0.28, 1.94, 0.06, 2.02, 0.34, 1.86, 0.36, 1.68], k.band, 0.4); P([-0.32, 1.7, -0.66, 1.56, -0.56, 1.8], sh(k.band, -0.2)); } });
    });
  }
  var MATES = [{ id: 1, skin: '#c08a62', beard: '#5a3420', band: '#c1382a', shirt: '#e4dac2', stripe: '#2c4a78', pants: '#4a3a30' }, { id: 2, skin: '#8a5a3c', band: '#d8a634', shirt: '#4a6a52', pants: '#3a2c28', beard: '#1c1412' }];
  function corsaro(b, V) {
    var ph = V.ph, ST = V.stun, D = V.D, wu = V.wu, na = V.na, i, w = num(b.wheel, 0), x, y, big = na === 'sig_bordata' ? wu : 0;
    if (ST) g.rotate(sin(T * 9) * 0.006);
    bar(-6.9, 4.1, -6.9, 7.5, 0.13, '#6d4a2c'); C(-6.9, 7.56, 0.12, BRASS);
    cloth(-6.95, 7.4, 2.1, 1.35, '#1c181d', 0, D > 1 ? 1.4 : 0.5, function (r) { L([-r * 1.3, -r, r * 1.3, r], r * 0.24, '#e6d6b4'); L([-r * 1.3, r, r * 1.3, -r], r * 0.24, '#e6d6b4'); C(0, r * 0.1, r * 0.95, '#1c181d'); skull(r * 0.95, '#efe4c8'); });
    for (i = 0; i < 3; i++) wheel(V, -6.3 + i * 1.75, 0.9, 0.9, w + i, '#a85a2c', 10);
    wheel(V, 1.6, 0.95, 0.95, w, '#a85a2c', 10); wheel(V, 3.5, 0.95, 0.95, w + 1, '#a85a2c', 10); wheel(V, 6.3, 0.95, 0.95, w + 2, '#a85a2c', 10);
    put(bake('cor1', [-8.7, 0.7, 0.7, 4.6], function () {      // the trailer: a ship's hull on a flatbed
      layer(function () { CY(-7.4, 1.08, 8.0, 0.5, '#5a3622'); hazard(-7.4, 1.12, 1.3, 0.4); for (i = 0; i < 3; i++) A(-6.3 + i * 1.75, 0.9, 1.06, 0.2, PI - 0.2, 0.14, '#4a2a1a'); spike(-7.3, 1.5, -1.25, 0, 0.32); spike(-7.3, 2.38, -1.02, 0.06, 0.3); spike(-7.3, 3.3, -0.85, 0.08, 0.28); rope([-6.9, 1.1, -6.0, 0.86, -5.1, 1.08], 0.06, '#8f8374'); });
      layer(function () {
        var H = [-7.45, 1.62, 0.36, 1.62, 0.42, 3.95, -7.35, 3.95]; planks(-7.45, 1.6, 7.9, 2.36, 9, '#8c4f2c', 3);
        clipP(H, function () { streak(-7.4, 1.7, 7.8, 2.2, 34, 9); chips(-7.4, 1.7, 7.8, 2.2, 40, 4); R(-7.5, 1.4, 8, 0.7, vg(1.4, 2.1, 'rgba(12,4,8,0)', 'rgba(12,4,8,0.6)')); });
        [-7.4, -4.85, -2.35, 0.14].forEach(function (q) { CX(q, 1.6, 0.24, 2.4, IRON); rv(q + 0.12, 1.75, q + 0.12, 3.8, 9, 0.04); }); L([-7.45, 1.62, 0.36, 1.62], 0.06, '#1a1210');
        CY(-7.55, 3.88, 8.1, 0.36, '#7a4526'); rv(-7.4, 4.06, 0.4, 4.06, 26, 0.035); for (i = 0; i < 2; i++) { x = i ? -1.25 : -6.1; RG(x - 0.36, 2.9, 0.72, 0.62, '#2a1a14'); A(x, 3.2, 0.24, 0, TAU, 0.06, BRASS); C(x, 3.2, 0.2, '#0a0608'); CY(x - 0.46, 3.5, 0.92, 0.14, '#a5502c'); }
      });
      layer(function () { L([-4.55, 2.14, -2.65, 3.62], 0.2, '#d8ccb0'); L([-4.55, 3.62, -2.65, 2.14], 0.2, '#d8ccb0'); [[-4.55, 2.14], [-2.65, 3.62], [-4.55, 3.62], [-2.65, 2.14]].forEach(function (q) { C(q[0], q[1], 0.17, '#d8ccb0'); C(q[0] + 0.08, q[1] + 0.1, 0.12, '#d8ccb0'); }); g.save(); g.translate(-3.6, 2.98); skull(0.8, '#efe4c8'); g.restore(); chips(-4.4, 2.2, 1.7, 1.4, 14, 5); }, { sh: 0.04 });
      layer(function () { CY(-7.75, 2.16, 0.6, 0.46, IRON); E(-7.74, 2.39, 0.07, 0.17, '#080506'); });
    }));
    put(bake('cor2', [0.0, 0.4, 8.9, 6.4], function () {       // the tractor
      layer(function () { CY(0.0, 1.32, 1.3, 0.3, IRON); CY(0.9, 1.12, 6.5, 0.56, '#5a3622'); for (i = 0; i < 8; i++) RG(1.3 + i * 0.29, 1.8, 0.15, 1.3, '#6d6a68'); R(1.2, 1.72, 2.3, 0.1, IRON); [1.6, 3.5, 6.3].forEach(function (q) { A(q, 0.95, 1.12, 0.2, PI - 0.2, 0.15, '#4a2a1a'); }); });
      layer(function () {
        plate([3.55, 1.7, 5.85, 1.7, 5.85, 4.5, 3.7, 4.62], '#a5502c', 0.42, 21); plate([5.8, 1.7, 7.36, 1.7, 7.44, 2.7, 7.0, 3.2, 5.8, 3.3], '#8c4526', 0.42, 25); seam([3.55, 2.9, 5.85, 2.9]); rv(3.75, 4.44, 5.75, 4.36, 11); rv(5.95, 3.14, 6.95, 3.06, 6); rv(3.7, 1.84, 7.2, 1.84, 18);
        P([4.4, 3.18, 5.76, 3.18, 5.7, 4.18, 4.5, 4.24], '#0f161a'); PG([4.5, 3.26, 5.68, 3.26, 5.62, 4.1, 4.58, 4.15], '#2b5264', 0.6); P([4.7, 4.14, 5.0, 4.13, 4.82, 3.26, 4.6, 3.26], 'rgba(235,250,255,0.28)'); for (i = 0; i < 4; i++) CX(4.7 + i * 0.27, 3.15, 0.07, 1.06, '#5d5751');
        for (i = 0; i < 6; i++) RG(7.22, 1.78 + i * 0.18, 0.24, 0.11, '#7d766c'); star8(6.5, 2.35, 0.34, '#d8ccb0');
      });
      layer(function () {                                      // ram: a riveted plough with teeth
        PG([7.2, 0.85, 8.6, 0.5, 8.1, 1.4, 7.7, 2.3, 7.3, 2.85], '#6d6a68', 0.5); L([7.35, 2.7, 7.8, 2.1, 8.2, 1.3, 8.55, 0.55], 0.06, '#d8d2c4'); for (i = 0; i < 4; i++) spike(7.4 + i * 0.3, 0.72 - i * 0.03, 0.12, -0.36, 0.11); spike(7.4, 2.72, 0.85, 0.02, 0.2); spike(7.75, 1.95, 0.75, 0.0, 0.17); lamp(7.2, 3.0, 0.16);
      });
      layer(function () {                                      // supercharger, stacks
        CY(1.4, 3.16, 1.9, 0.62, '#8b8984'); for (i = 0; i < 8; i++) R(1.55 + i * 0.22, 3.2, 0.06, 0.54, '#3a3836'); CY(1.7, 3.76, 1.3, 0.44, '#c1382a'); for (i = 0; i < 3; i++) E(1.98 + i * 0.38, 4.2, 0.17, 0.07, '#0d0809'); C(1.6, 2.4, 0.28, IRON); C(1.6, 2.4, 0.13, BRASS); C(3.0, 2.4, 0.2, IRON); C(1.62, 3.4, 0.22, IRON);
        CX(3.18, 3.3, 0.34, 2.8, '#8b8984'); CX(5.88, 3.2, 0.34, 2.7, '#8b8984'); [[3.12, 5.95], [5.82, 5.75]].forEach(function (q) { CX(q[0], q[1], 0.46, 0.16, BRASS); });
      });
    }));
    if (g.setLineDash) g.setLineDash([0.12, 0.08]); g.lineDashOffset = -T * 4; L([1.36, 2.4, 1.42, 3.4], 0.07, '#0f0a0a'); L([1.86, 2.4, 1.82, 3.4], 0.07, '#0f0a0a'); if (g.setLineDash) g.setLineDash([]); g.lineDashOffset = 0;
    put(dmgSp('cor', D, [-7.6, 1.4, 7.5, 4.6], function (k) { hole(-5.95, 2.3, 1.1, 0.75, 3); crack([-5.0, 3.8, -4.7, 3.2, -5.1, 2.7, -4.8, 2.0], k > 1); if (k > 1) { hole(-1.5, 2.35, 1.0, 0.7, 7); hole(4.1, 2.3, 0.8, 0.6, 11); crack([4.2, 4.5, 4.6, 3.9, 4.3, 3.4], 1); crack([6.2, 3.1, 6.6, 2.5, 6.2, 2.0], 1); } if (k > 2) { hole(-3.0, 1.98, 1.2, 0.6, 13); hole(6.5, 2.7, 0.8, 0.6, 15); crack([-6.9, 3.8, -6.5, 3.2, -6.8, 2.8], 1); L([4.9, 4.0, 5.3, 3.7, 5.1, 3.3], 0.03, '#dff6ff'); } }));
    chainL(-6.9, 3.6, -5.0, 3.6, 0.45, 0.4); chainL(-2.2, 3.7, 0.1, 3.7, 0.42, 1.9); chainL(0.0, 1.62, 1.2, 1.62, 0.2, 3);
    R(-7.2, 1.25, 7.5, 0.05, amber(0.8)); R(1.0, 1.3, 6.2, 0.05, amber(0.8)); glow(-3, 1.2, 5, 0.4, ph >= 3 ? RED : FIRE, 0.35); glow(4, 1.2, 4, 0.4, ph >= 3 ? RED : FIRE, 0.35); glow(7.9, 3.0, 2.0, 1.0, GOLD, 0.6);
    if (na === 'harpoon' || (b.atk && b.atk.id === 'harpoon' && b.aimT > 0)) glow(-7.8, 2.4, 1.3, 1.0, RED, max(wu, 0.6 + 0.3 * sin(T * 20)));
    var aim = clamp(-atan2(V.py - (num(b.y, 0) + 4.6), -(V.px - num(b.x, 0))), -0.35, 0.55), heat = na === 'cannon' ? wu : big, kick = (b.atk && b.atk.id === 'cannon' && b.atk.t < 0.6 && b.atk.t > 0.3) || b.fireT > 0 ? 0.25 : 0;
    cannonT(-5.6, 4.18, aim, 1, heat, kick); cannonT(-2.2, 4.18, aim * 0.8, 1.15, heat, kick);
    var mol = (na === 'molotov' || na === 'flames') ? wu : 0, by = sin(T * 6) * 0.03;     // crew
    put(pirateSp(MATES[0], mood(b, V)), -4.0, 4.2 + by, ST ? 0.16 : 0); x = mol > 0 ? 2.2 : -0.5 + sin(T * 3) * 0.2; if (ST) x = -1.35; arm2(ST ? 'pir1o' : 'pir1f', -4.2, 5.2, -4.2 - cos(x) * 0.7, 5.2 + sin(x) * 0.7, 0.4, 0.21, mol > 0 ? 1 : -1, { c: MATES[0].shirt, cuff: '#c9b896', skin: MATES[0].skin, hand: ST ? 'open' : 'fist' });
    if (mol > 0) { var hx = -4.25 - cos(x) * 0.7, hy = 5.24 + sin(x) * 0.7; R(hx - 0.07, hy, 0.14, 0.26, '#3f8d58'); fire(hx, hy + 0.26, 0.1, 0.42, 2); glow(hx, hy + 0.3, 0.9, 0.9, FIRE, mol); }
    put(pirateSp(MATES[1], mood(b, V)), -0.75, 4.2 - by, ST ? -0.2 : 0); var sa = ST ? -0.5 : sin(T * 5) * 0.15; x = ST ? -0.2 : 0.02; y = ST ? 4.72 : 5.42 + sa;
    g.save(); g.translate(x + 0.05, y + 0.02); g.rotate(ST ? -0.9 : 0.75 + sa * 0.5); put(bake('pirs', [-0.2, -0.16, 1.0, 0.2], function () { PG([0.04, -0.05, 0.6, -0.04, 0.94, 0.14, 0.56, 0.07, 0.04, 0.05], '#cfd6da', 0.6); L([0.1, 0.03, 0.56, 0.045, 0.86, 0.11], 0.016, '#ffffff'); Q([0.04, -0.1, 0.1, 0, 0.04, 0.1], 0.05, BRASS); bar(-0.14, 0, 0.04, 0, 0.07, '#4a2a1c'); })); g.restore();
    arm2('pir2f', -0.55, 5.2, x, y, 0.4, 0.21, -1, { c: MATES[1].shirt, cuff: '#33402f', skin: MATES[1].skin, hand: 'fist' });
    fire(3.35, 6.1, 0.17, (ph >= 2 ? 0.95 : 0.5) + 0.3 * wu, 4); fire(6.05, 5.92, 0.17, (ph >= 2 ? 0.85 : 0.45) + 0.3 * wu, 5); if (ph >= 3 || ST) { smoke(3.35, 6.4, 1.1, 0.1, '#1c1618'); smoke(6.05, 6.2, 1.1, 0.55, '#1c1618'); }
    var cw = sin(T * 7) * 0.2;                                 // the Gran Corsaro on the cab roof
    g.save(); g.translate(4.35, 4.52); g.scale(1.27, 1.27); g.translate(-4.35, -4.52);
    arm2('corbf', 4.02, 5.44, ST ? 3.9 : 3.74, ST ? 4.76 : 4.96, 0.36, 0.23, -1, { c: '#7a1614', cuff: '#d8b060', skin: '#c98a5a', hand: 'fist' });
    cloak(cloakSp('corc', 1.75, 0.95, '#3a0d16', '#96201a', '#d4502c', 11, D > 1), 4.05, 5.5, cw * 0.7 - (ST ? 0.5 : 0), 0);
    put(bake('corK', [3.4, 4.45, 5.5, 7.1], function () {
      layer(function () { bar(4.2, 4.95, 4.15, 4.55, 0.22, '#2b2226'); bar(4.5, 4.95, 4.56, 4.55, 0.22, '#2b2226'); SG([3.98, 5.62, 4.35, 5.72, 4.74, 5.6, 4.86, 5.1, 4.92, 4.72, 3.84, 4.72, 3.92, 5.1], '#8f1a16', 0.48); P([4.28, 5.6, 4.6, 5.6, 4.56, 4.74, 4.34, 4.74], '#efe4c8'); L([4.26, 5.6, 4.3, 4.74], 0.05, BRASS); L([4.62, 5.58, 4.6, 4.74], 0.05, BRASS); R(3.92, 4.96, 0.96, 0.1, '#2b1a14'); RG(4.36, 4.93, 0.18, 0.15, BRASS); [3.98, 4.74].forEach(function (q) { SP(q, 5.58, 0.15, BRASS); for (i = 0; i < 4; i++) L([q - 0.1 + i * 0.07, 5.5, q - 0.1 + i * 0.07, 5.36], 0.03, '#e8c25a'); }); });
    }), 0, 0);
    var M = mood(b, V); nod(4.36, 5.66, ST ? -0.46 + sin(T * 2.3) * 0.05 : (M ? 0.1 : sin(T * 1.6) * 0.03), ST ? -0.1 : 0, function () {
    put(bake('corh' + M, [3.55, 4.95, 5.25, 6.95], function () {
      layer(function () { face(4.38, 5.92, 0.34, { skin: '#c98a5a', beard: '#241818', brow: '#1c1210', long: 2.1, m: M }); L([4.06, 6.2, 4.36, 6.02], 0.035, '#120c0c'); L([4.42, 5.3, 4.44, 5.18], 0.05, '#d8342a'); });
      layer(function () { SG([3.72, 6.14, 4.0, 6.34, 4.06, 6.66, 4.4, 6.76, 4.72, 6.62, 4.78, 6.32, 5.08, 6.16, 4.4, 6.04], '#2b2430', 0.6); Q([3.72, 6.16, 4.02, 6.32, 4.4, 6.26, 4.8, 6.32, 5.08, 6.18], 0.06, BRASS); g.save(); g.translate(4.46, 6.46); skull(0.15, '#efe4c8'); g.restore(); }, { sh: 0.03 });
    }), 0, 0);
    g.save(); g.translate(4.1, 6.38); g.rotate(cw * 0.35 + (ST ? 0.55 : 0)); put(bake('corq', [-1.4, -0.35, 0.2, 0.85], function () { for (var f = 0; f < 3; f++) { var c = ['#8a7a68', '#cbbd9a', '#f0e6cc'][f], k = 1.15 - f * 0.12; PG([0.05, 0.02, -0.35 * k, 0.5 * k, -0.8 * k, 0.56 * k, -1.2 * k, 0.2 * k, -1.0 * k, 0.26 * k, -1.02 * k, 0.12 * k, -0.8 * k, 0.28 * k, -0.76 * k, 0.12 * k, -0.52 * k, 0.24 * k, -0.4 * k, 0.08, -0.12, -0.06], c, 0.5); } Q([0.02, 0, -0.35, 0.36, -0.75, 0.42, -1.05, 0.2], 0.03, '#a08a68'); })); g.restore();
    if (M) glow(4.55, 5.98, 0.4, 0.3, RED, ST ? flick() * 0.4 : 0.7); }, 1.3);
    var hk = ST ? -0.62 + sin(T * 2.3) * 0.04 : sin(T * 4) * 0.12 + wu * 0.45; arm2('coraf', 4.7, 5.44, ST ? 5.0 : 5.34, 5.5 + hk, 0.42, 0.25, -1, { c: '#9a1e18', cuff: '#d8b060', skin: '#c98a5a', hand: 'hook' });
    put(bake('corP', [3.55, 5.3, 4.15, 6.2], function () { P([3.78, 5.66, 3.66, 5.38, 3.84, 5.62], '#c1382a'); SG([3.72, 5.62, 3.7, 5.92, 3.86, 6.1, 4.0, 6.0, 3.98, 5.78, 3.86, 5.58], '#2f9a4e', 0.5); SG([3.72, 5.7, 3.68, 5.9, 3.82, 5.9, 3.86, 5.66], '#2a5fb0', 0.4); C(3.9, 6.0, 0.03, '#f6efe0'); C(3.91, 6.0, 0.015, '#000000'); P([3.96, 6.02, 4.08, 5.94, 3.96, 5.93], '#e8a02a'); }), -0.12, 0.02 + sin(T * 7) * 0.02); g.restore();
    if (ph >= 3) { fire(-6.3, 4.2, 0.42, 1.3, 1); fire(-1.3, 4.2, 0.5, 1.5, 2); fire(2.4, 4.1, 0.4, 1.1, 3); }
    if (D > 0) smoke(-5.9, 2.6, 1.0, 0.3, '#1c1618'); if (D > 1) { fire(-1.5, 2.5, 0.28, 0.8, 9); sparks(2.4, 3.0, 0.5); } if (D > 2) { fire(6.5, 2.8, 0.3, 0.9, 6); sparks(-4.8, 2.4, 0.15); smoke(4.2, 2.6, 0.9, 0.7, '#1c1618'); }
    weak(b, -7.0, 1.55, 0.36); weak(b, 0.7, 2.3, 0.42);
    word('CORSARO', -1.0, 1.95, 0.5, '#efe4c8');
  }

  // ================================================================ WORLD 2
  // ---- Il Treno Fantasma: ghost locomotive of the lower island
  function cyLive(x, y, w, h, c) { R(x, y, w, h, sh(c, -0.4)); R(x, y + h * 0.35, w, h * 0.5, c); R(x, y + h * 0.7, w, h * 0.14, sh(c, 0.45)); }
  function treno(b, V) {
    var ST = V.stun, D = V.D, wu = V.wu, na = V.na, i, u, w = num(b.wheel, 0), gc = ST ? CYAN : GHOST;
    glow(6.6, 2.3, 4.4, 2.2, gc, 0.5);
    if (!ECHO) for (i = 0; i < 5; i++) { u = (T * 0.25 + i / 5) % 1; puff(6 - u * 13, 0.35 + sin(i * 3 + T) * 0.15, 0.9, 0.35 * sin(u * PI), '#7fc8b0', i); }     // ghost fog around the wheels
    wheel(V, -4.9, 0.5, 0.5, w, '#5d6a66', 0, 'spoke'); wheel(V, -3.6, 0.5, 0.5, w + 1, '#5d6a66', 0, 'spoke'); wheel(V, -2.0, 0.5, 0.5, w + 2, '#5d6a66', 0, 'spoke');
    put(bake('tre1', [-6.6, 0.4, -0.8, 3.5], function () {     // tender
      layer(function () { SG([-5.9, 2.5, -5.5, 3.1, -4.8, 3.28, -4.1, 3.02, -3.4, 3.34, -2.6, 3.12, -1.9, 3.2, -1.2, 2.5], '#241f26', 0.5); for (i = 0; i < 46; i++) { var x = -5.7 + rnd(i) * 4.4, y = 2.5 + rnd(i + 7) * 0.62, r = 0.08 + rnd(i + 3) * 0.08; P([x - r, y, x, y + r, x + r, y + r * 0.2, x + r * 0.4, y - r * 0.8], i % 3 ? '#1a151b' : '#46404c'); } });
      layer(function () { CY(-6.05, 0.62, 5.1, 0.3, IRON); plate([-6.02, 0.85, -1.05, 0.85, -1.05, 2.62, -6.02, 2.62], '#38424a', 0.45, 3); seam([-4.4, 0.9, -4.4, 2.6]); seam([-2.7, 0.9, -2.7, 2.6]); rv(-5.9, 2.5, -1.2, 2.5, 22); rv(-5.9, 0.98, -1.2, 0.98, 22); R(-5.85, 1.5, 4.7, 0.07, BRASS); R(-5.85, 2.2, 4.7, 0.05, BRASS); CY(-6.45, 0.78, 0.4, 0.3, STEEL); E(-6.48, 0.93, 0.08, 0.28, '#8b8984'); });
      layer(function () { g.save(); g.translate(-3.55, 1.86); star8(0, 0, 0.27, '#8fb0a8'); g.restore(); L([-5.2, 1.86, -4.1, 1.86], 0.05, BRASS); L([-3.0, 1.86, -1.5, 1.86], 0.05, BRASS); }, { sh: 0.02 });
    }));
    for (i = 0; i < 5; i++) { u = 0.35 + 0.35 * sin(T * 4 + i * 2) + (na === 'coal' ? wu : 0); glow(-5.2 + i * 0.85, 2.9 + (i % 2) * 0.15, 0.4, 0.4, EMBER, u); }
    if (b.shovelT > 0) { u = b.shovelT / 0.6; bar(-1.5, 2.6, -2.7 - u, 3.4 + u * 0.4, 0.1, WOOD); P([-2.7 - u, 3.2 + u * 0.4, -3.2 - u, 3.4 + u * 0.4, -3.0 - u, 3.8 + u * 0.4, -2.6 - u, 3.6 + u * 0.4], '#8b8984'); glow(-2.9 - u, 3.6 + u * 0.4, 0.7, 0.7, FIRE, 0.8); }
    put(bake('tre2', [-1.5, 0.3, 6.8, 5.1], function () {      // cab, boiler, chimney
      layer(function () { CY(-1.1, 0.95, 6.9, 0.34, IRON); for (i = 0; i < 7; i++) bar(5.62, 1.36 - i * 0.04, 6.62, 0.42 + i * 0.14, 0.09, i % 2 ? '#8b2a20' : '#6a1f1a'); bar(5.6, 0.42, 6.66, 0.42, 0.14, '#8b2a20'); });
      layer(function () {
        CY(0.9, 1.25, 4.75, 1.98, '#33404a'); for (i = 0; i < 5; i++) CY(1.2 + i * 1.02, 1.21, 0.15, 2.06, BRASS); chips(1, 1.4, 4.5, 1.7, 30, 5); streak(1, 1.5, 4.5, 1.6, 22, 8); CY(1.1, 2.92, 4.3, 0.08, '#c9b27a'); rv(1.05, 1.42, 5.4, 1.42, 26, 0.028);
        E(5.62, 2.24, 0.3, 1.0, '#26323a'); E(5.7, 2.24, 0.24, 0.84, '#3d4d58');
        SG([2.2, 3.16, 2.3, 3.62, 2.7, 3.78, 3.1, 3.62, 3.2, 3.16], BRASS, 0.5); CX(2.62, 3.7, 0.16, 0.28, BRASS); PG([4.22, 3.12, 4.95, 3.12, 4.86, 4.0, 5.16, 4.72, 4.0, 4.72, 4.32, 4.0], '#2b343c', 0.6); CY(3.95, 4.62, 1.26, 0.2, BRASS); CX(3.55, 3.16, 0.2, 0.4, '#5d6a72');
      });
      layer(function () {
        plate([-1.05, 0.62, 0.98, 0.62, 0.98, 2.95, -1.05, 2.95], '#5c2620', 0.45, 13); P([-0.9, 1.72, -0.46, 1.72, -0.46, 2.52, -0.68, 2.66, -0.9, 2.52], '#0a1412'); L([-0.9, 1.72, -0.46, 1.72, -0.46, 2.52, -0.68, 2.66, -0.9, 2.52, -0.9, 1.72], 0.06, BRASS); rv(-0.95, 2.82, 0.88, 2.82, 10); R(-0.95, 1.4, 1.8, 0.05, BRASS); SG([-1.4, 2.92, -1.2, 3.2, 0, 3.32, 1.1, 3.2, 1.28, 2.92], '#26323a', 0.5); RG(-0.6, 0.72, 1.2, 0.52, '#120c0c'); L([-0.6, 0.72, 0.6, 0.72, 0.6, 1.24, -0.6, 1.24, -0.6, 0.72], 0.05, IRON);
      });
    }));
    var M = mood(b, V), jw = ST ? 0.42 + sin(T * 2.3) * 0.03 : (M ? 0.34 : 0.04 + 0.03 * sin(T * 1.5));
    g.save(); g.translate(5.62, 1.72); g.rotate(-jw); put(bake('trj', [-0.25, -0.75, 1.05, 0.2], function () { PG([-0.1, 0.08, 0.3, 0.04, 0.74, 0.0, 0.86, -0.2, 0.66, -0.5, 0.2, -0.56, -0.12, -0.3], '#8a988e', 0.55); P([0.0, -0.3, 0.3, -0.42, 0.7, -0.34, 0.6, -0.52, 0.2, -0.56], 'rgba(30,14,44,0.5)'); [[0.12, 0.15], [0.3, 0.1], [0.46, 0.17], [0.64, 0.12]].forEach(function (q) { PG([q[0] - 0.06, 0.02, q[0] + 0.06, 0.0, q[0] + 0.03, q[1], q[0] - 0.03, q[1]], '#e8dcc0', 0.4); }); rv(0, -0.12, 0.6, -0.2, 4, 0.03); })); g.restore();
    if (M === 'a') glow(6.05, 1.62, 0.8, 0.5, GHOST, 0.6);
    put(bake('trk' + M, [5.3, 1.4, 6.8, 3.35], function () {
      layer(function () {                                      // the skull face around the headlamp
        SG([5.46, 3.02, 5.9, 3.22, 6.4, 3.02, 6.56, 2.6, 6.46, 2.24, 6.56, 1.98, 6.36, 1.72, 5.72, 1.62, 5.5, 1.9], '#b8c4b8', 0.55); P([5.5, 2.1, 5.8, 1.98, 6.2, 1.9, 6.5, 2.0, 6.36, 1.72, 5.72, 1.62], 'rgba(40,22,56,0.42)');
        E(6.04, 2.44, 0.3, 0.3, '#06100e'); P([6.42, 2.2, 6.58, 2.0, 6.38, 1.98, 6.32, 2.1], '#141c1c'); [[5.8, 0.2], [5.96, 0.14], [6.14, 0.22], [6.3, 0.15]].forEach(function (q) { PG([q[0] - 0.07, 1.74, q[0] + 0.07, 1.74, q[0] + 0.04, 1.74 - q[1], q[0] - 0.03, 1.74 - q[1]], '#e8dcc0', 0.4); }); crack([5.7, 3.04, 5.82, 2.84, 5.7, 2.64]); L([5.62, 2.2, 5.8, 2.06], 0.04, '#5a6a64');
      });
      layer(function () { if (M === 'a') PG([5.62, 2.94, 6.0, 2.9, 6.5, 2.5, 6.46, 2.34, 6.0, 2.62, 5.62, 2.72], '#5d6a66', 0.5); else if (M === 's') { PG([5.66, 2.74, 6.04, 2.8, 6.42, 2.62, 6.36, 2.3, 6.04, 2.38, 5.72, 2.32], '#7c8a80', 0.5); PG([5.6, 2.76, 6.0, 3.0, 6.44, 3.0, 6.42, 2.84, 6.0, 2.84], '#5d6a66', 0.5); } else PG([5.62, 2.82, 6.04, 2.92, 6.48, 2.72, 6.46, 2.54, 6.04, 2.7, 5.62, 2.64], '#5d6a66', 0.5); rv(5.74, M === 's' ? 2.86 : 2.8, 6.34, M === 'a' ? 2.52 : 2.72, 3, 0.03);
      });
    }));
    put(dmgSp('tre', D, [-6.1, 0.7, 5.8, 3.4], function (k) { hole(1.9, 2.5, 0.8, 0.6, 3); crack([3.8, 3.1, 4.1, 2.6, 3.8, 2.1, 4.1, 1.6], k > 1); if (k > 1) { hole(-4.9, 1.85, 0.9, 0.6, 5); hole(4.75, 1.9, 0.7, 0.6, 8); crack([-2.0, 2.55, -1.7, 2.0, -2.1, 1.5], 1); } if (k > 2) { hole(3.0, 1.85, 1.0, 0.7, 11); hole(-3.4, 1.3, 0.8, 0.5, 15); crack([1.4, 3.1, 1.2, 2.4, 1.5, 1.9], 1); } }));
    glow(-0.68, 2.12, 0.8, 0.9, gc, 0.8); g.save(); g.translate(-0.68 + sin(T * 0.8) * 0.03, ST ? 1.98 : 2.1); if (ST) g.rotate(-0.7 + sin(T * 2.3) * 0.06); al(ST ? 0.6 : 0.9); skull(0.24, ST ? '#d8fbff' : '#c8ffe8'); al(1); g.restore();      // the engine driver is a ghost
    glow(0, 0.98, 1.3, 0.7, FIRE, 0.7 + 0.25 * sin(T * 9)); fire(-0.25, 0.76, 0.16, 0.36, 1); fire(0.2, 0.76, 0.16, 0.4, 2);
    if (ST) { if (flick() > 0.3) eye(6.06, 2.3, 0.26, 0.1, GHOST, 0.5); } else eye(6.06, 2.42, 0.32, M ? 0.24 : 0.3, M ? '#ffb04a' : gc, 1);
    var rx = cos(w) * 0.36, ry = sin(w) * 0.36, dd = V.gdrop ? num(V.gdrop(2.4, 0.25, 0.85), 0) : 0;
    wheel(V, 1.6, 0.75, 0.75, w, '#a5352a', 0, 'spoke'); wheel(V, 3.3, 0.75, 0.75, w, '#a5352a', 0, 'spoke'); wheel(V, 4.95, 0.6, 0.6, w, '#a5352a', 0, 'spoke');
    bar(1.6 + rx, 0.75 + ry - dd, 3.3 + rx, 0.75 + ry - dd, 0.15, '#c9c2b4'); bar(3.3 + rx, 0.75 + ry - dd, 4.6, 0.95 - dd, 0.1, '#c9c2b4'); C(1.6 + rx, 0.75 + ry - dd, 0.1, BRASS); C(3.3 + rx, 0.75 + ry - dd, 0.1, BRASS); cyLive(4.5, 0.82 - dd, 0.7, 0.3, '#5d6a72');
    for (i = 0; i < 6; i++) { u = (T * 0.6 + i / 6) % 1; puff(4.55 - u * 4.6, 4.9 + u * 1.9 + sin(i + T) * 0.1, 0.45 + u * 1.1, 0.85 * (1 - u), i % 2 ? '#3a4644' : '#2b3034', i); }
    var valve = ST ? 1 : (na === 'steam' ? wu : 0) + (b.steamT > 0 ? 1 : 0);
    if (valve > 0.05) { steam(2.7, 3.9, -1.2, 1.9, 1.2, min(1, valve)); steam(0.95, 0.9, -1.8, 0.4, 1.0, min(1, valve)); steam(5.3, 0.9, 1.6, 0.5, 0.9, min(1, valve)); glow(-6.2, 0.9, 1.4, 1.0, '#e9efe9', na === 'steam' ? wu * 0.6 : 0); }
    if (b.whistle > 0 || na === 'sig_fischio') { u = max(clamp(num(b.whistle, 0), 0, 1), na === 'sig_fischio' ? wu : 0); glow(3.65, 3.7, 1.2, 1.2, GOLD, u); steam(3.65, 3.6, 0.2, 1.6, 0.8, u); if (b.whistle > 0) word('FIUUU!', 2.7, 5.4 + (0.9 - b.whistle), 0.42, '#e8fff4'); }
    if (D > 0) smoke(1.9, 2.7, 0.9, 0.2, '#20262a'); if (D > 1) { fire(-4.9, 1.9, 0.26, 0.8, 4); sparks(4.6, 2.0, 0.3); } if (D > 2) { fire(3.0, 2.0, 0.3, 0.95, 6); fire(4.75, 2.05, 0.2, 0.7, 3); }
    weak(b, 0, 2.05, 0.38);
  }

  // ---- L'Elefante di Ferro: fossil bones in an iron barrel, faces the bike
  function elefante(b, V) {
    var ST = V.stun, D = V.D, wu = V.wu, na = V.na, i, stomp = b.stompT > 0 ? clamp(b.stompT / 0.95, 0, 1) : 0, charge = b.lz && !b.lz.done ? 1 : 0, sig = na === 'sig_zanna' ? wu : 0;
    g.scale(-1, 1); MIR = -1;                                  // local +x = towards the bike
    if (na === 'quake' && wu > 0) glow(1.6, 0.1, 3.0, 1.0, FIRE, wu);
    var cr = ST ? 0.7 : 0, walk = ST ? 0 : sin(num(b.x, 0) * 1.1) * 0.35, lift = max(stomp, na === 'quake' ? wu * 0.8 : 0), breath = 1 + 0.008 * sin(T * 2.2);
    g.translate(0, -cr * 0.5);
    function legSp(k) { return bake('ell' + k, [-0.6, -0.1, 0.65, 2.0], function () { SG([-0.36, 1.9, 0.38, 1.9, 0.32, 1.0, 0.36, 0.3, 0.46, 0.02, -0.4, 0.02, -0.34, 0.4, -0.28, 1.0], k ? '#b3a47e' : '#d8c9a2', 0.42); L([-0.05, 1.5, -0.02, 0.7, 0.04, 0.3], 0.03, '#7a6a48'); [0.5, 1.12].forEach(function (y) { PG([-0.4, y, 0.42, y, 0.4, y + 0.2, -0.38, y + 0.2], '#4b4a4d', 0.4); rv(-0.3, y + 0.1, 0.32, y + 0.1, 4, 0.035); }); PG([-0.46, 0, 0.54, 0, 0.48, 0.22, -0.4, 0.22], '#5d4a3e', 0.4); for (i = 0; i < 3; i++) E(0.14 + i * 0.15, 0.07, 0.07, 0.07, '#e6d6b4'); }); }
    var legs = [[-1.45, -walk, 1], [1.0, walk, 1], [-1.8, walk, 0], [1.6, -walk, 0]];
    function leg(q, up) { var lx = q[0] + q[1] * 0.3, ly = up * 1.1 + cr * 0.5, fd = V.gdrop && !up ? num(V.gdrop(-lx, 0.4, 0.8), 0) : 0; g.save(); g.translate(lx, ly - fd); if (up) g.rotate(up * 0.25); put(legSp(q[2]), 0, 0, 0, 1, 1 + fd * 0.45); g.restore(); }
    leg(legs[0], 0); leg(legs[1], 0);
    Q([-2.35, 3.0, -2.95, 2.6 + sin(T * 3) * 0.15, -2.85, 1.7 + sin(T * 3 - 1) * 0.2], 0.12, '#2b2a2e'); C(-2.85, 1.7 + sin(T * 3 - 1) * 0.2, 0.14, '#6d3a22');
    put(bake('ele1', [-2.8, 1.2, 2.6, 4.7], function () {
      var H = [-2.35, 1.55, -2.62, 2.4, -2.45, 3.2, -1.7, 3.95, -0.4, 4.3, 0.9, 4.2, 1.9, 3.75, 2.3, 2.9, 2.1, 1.7, 1.2, 1.4, -1.2, 1.36];
      layer(function () { SG(H, '#57504e', 0.5); clipP(H, function () { streak(-2.4, 1.6, 4.7, 2.4, 26, 3); chips(-2.4, 1.6, 4.6, 2.4, 40, 6); }); [-1.5, -0.4, 0.7, 1.6].forEach(function (x) { Q([x, 1.45, x + 0.16, 2.6, x - 0.05, 4.1], 0.05, 'rgba(14,6,8,0.65)'); }); rv(-2.3, 2.1, 2.1, 2.1, 22); });
      layer(function () { for (i = 0; i < 6; i++) { var x = -1.75 + i * 0.68, y = 4.0 + sin((i + 0.6) / 6.4 * PI) * 0.32; Q([x, y, x + 0.34, y - 0.7, x + 0.2, y - 1.5, x - 0.05, y - 1.95], 0.21, '#7a6a48'); Q([x, y, x + 0.33, y - 0.7, x + 0.19, y - 1.48, x - 0.05, y - 1.9], 0.14, '#e6d6b4'); SP(x, y, 0.17, '#d8c9a2'); if (i < 5) SP(x + 0.34, y + 0.04, 0.12, '#c4b48c'); } });
      layer(function () { CY(-2.42, 1.92, 4.6, 0.18, BRASS); PG([-0.75, 1.98, 0.35, 1.98, 0.45, 3.1, 0.12, 3.24, -0.52, 3.24, -0.85, 3.1], '#4b4a4d', 0.45); rv(-0.68, 3.1, 0.28, 3.1, 6); rv(-0.64, 2.1, 0.24, 2.1, 6); CX(-1.95, 3.7, 0.24, 0.75, '#6d3a22'); CX(-1.55, 3.85, 0.2, 0.55, '#6d3a22'); });
    }), 0, 0, 0, 1, breath);
    put(dmgSp('ele', D, [-2.5, 1.5, 2.2, 4.2], function (k) { crack([-1.3, 3.7, -1.0, 3.2, -1.35, 2.7, -1.1, 2.2], k > 1); hole(1.2, 2.4, 0.7, 0.55, 3); if (k > 1) { hole(-1.75, 2.75, 0.8, 0.65, 5); crack([0.9, 3.9, 1.2, 3.3, 0.9, 2.9], 1); } if (k > 2) { hole(1.45, 3.3, 0.7, 0.6, 7); crack([-0.4, 1.95, -0.1, 1.7, -0.3, 1.5], 1); crack([-2.2, 2.2, -1.8, 1.9], 1); } }));
    glow(-0.2, 2.6, 1.8, 1.5, ST ? CYAN : EMBER, 0.45 + 0.15 * sin(T * 4)); smoke(-1.83, 4.5, 0.8, 0.1, '#2a2224', 0.8, 4); smoke(-1.45, 4.45, 0.7, 0.5, '#2a2224', 0.8, 4);
    leg(legs[2], 0); leg(legs[3], lift);
    var hy = charge ? -0.45 : 0, nod = ST ? -0.2 + sin(T * 5) * 0.05 : sin(T * 2.2) * 0.05, tw = b.trumpetT > 0 ? 1 : 0, ear = tw || (wu > 0.2 && !ST) ? 0.25 : (ST ? -0.12 : sin(T * 1.7) * 0.1);
    g.save(); g.translate(2.2, 3.0 + hy); g.rotate(charge ? -0.25 : nod + sig * 0.35);      // the head
    put(bake('eleT2', [0.3, -1.7, 2.3, -0.2], function () { PG([0.4, -0.45, 0.62, -0.78, 1.2, -1.36, 1.7, -1.3, 2.1, -0.85, 1.62, -1.08, 1.2, -1.04, 0.72, -0.4], '#c4b48c', 0.4); }));
    var M = mood(b, V); put(bake('ele2' + M, [-0.7, -1.15, 1.35, 1.1], function () {
      layer(function () { SG([-0.45, 0.6, 0.1, 0.92, 0.72, 0.72, 1.08, 0.2, 1.06, -0.4, 0.75, -0.85, 0.2, -0.95, -0.4, -0.7, -0.55, 0], '#5d5654', 0.5); chips(-0.4, -0.8, 1.4, 1.5, 14, 9); PG([-0.1, 0.45, 0.35, 0.84, 0.82, 0.62, 0.98, 0.22, 0.62, 0.4, 0.2, 0.42], '#d8c9a2', 0.45); seam([0.36, 0.84, 0.42, 0.42]); });
      layer(function () { PG([0.7, -0.05, 1.06, -0.08, 1.0, -0.72, 0.72, -0.7], '#4b4a4d', 0.4); rv(0.78, -0.16, 0.8, -0.6, 3, 0.04); E(0.5, 0.18, 0.24, 0.18, '#150c0c'); A(0.5, 0.18, 0.21, 0, TAU, 0.05, BRASS); });
      layer(function () { if (M === 'a') PG([0.16, 0.56, 0.6, 0.38, 0.92, 0.02, 0.84, -0.06, 0.52, 0.22, 0.14, 0.38], '#8a7a6a', 0.5); else if (M === 's') { PG([0.22, 0.24, 0.5, 0.42, 0.78, 0.22, 0.76, 0.08, 0.5, 0.04, 0.24, 0.1], '#7a6e68', 0.5); L([0.24, 0.1, 0.5, 0.04, 0.76, 0.08], 0.03, '#1a0c12'); PG([0.16, 0.36, 0.5, 0.64, 0.86, 0.6, 0.86, 0.48, 0.5, 0.5, 0.22, 0.26], '#8a7a6a', 0.5); } else PG([0.16, 0.42, 0.5, 0.5, 0.86, 0.3, 0.82, 0.2, 0.5, 0.35, 0.18, 0.28], '#8a7a6a', 0.5); Q([0.28, -0.08, 0.5, -0.14, 0.72, -0.06], 0.035, '#3a2c30'); Q([0.3, -0.16, 0.52, -0.22], 0.025, '#3a2c30'); });
    }));
    // trunk: ring segments following a live curve
    var s2 = sin(T * 2.6), px = 0.92, py = -0.55, an = -1.35, n = 9, tr = [], len, u;
    for (i = 0; i < n; i++) { an += tw ? 0.26 : ST ? (i < 2 ? -0.1 : 0.015 * s2) : (0.05 + 0.11 * s2 * (i / n) + (i > 4 ? 0.1 : -0.02)); len = 0.31 - i * 0.012; tr.push([px, py, an, 1 - i * 0.065]); px += cos(an) * len; py += sin(an) * len; }
    for (i = n - 1; i >= 0; i--) put(bake('eleS', [-0.12, -0.3, 0.42, 0.3], function () { CY(-0.04, -0.23, 0.36, 0.46, '#6a625e'); CY(0.22, -0.26, 0.12, 0.52, '#8b6a3a'); }), tr[i][0], tr[i][1], tr[i][2], tr[i][3]);
    if (tw) { for (i = 0; i < 3; i++) { u = (T * 2 + i / 3) % 1; al(0.7 * (1 - u)); A(px, py, 0.3 + u * 1.5, an - 0.7, an + 0.7, 0.07, '#ffd08a'); } al(1); }
    put(bake('eleT', [0.4, -1.7, 3.1, 0], function () { PG([0.62, -0.62, 0.8, -0.98, 1.4, -1.42, 2.1, -1.28, 2.62, -0.85, 2.86, -0.3, 2.42, -0.72, 1.92, -0.94, 1.42, -0.96, 0.96, -0.4], '#f2e6c8', 0.45); Q([0.9, -0.6, 1.5, -1.12, 2.1, -1.02, 2.6, -0.62], 0.03, '#a8946a'); PG([0.52, -0.42, 0.98, -0.28, 1.22, -0.78, 0.82, -1.06], '#4b4a4d', 0.4); rv(0.72, -0.5, 0.96, -0.86, 3, 0.035); L([1.75, -0.98, 1.8, -1.36], 0.09, BRASS); }));
    if (sig > 0 || na === 'tusk') glow(2.7, -0.5, 1.0, 1.0, RED, max(sig, na === 'tusk' ? wu : 0));
    g.save(); g.translate(-0.2, 0.3); g.scale(1 - ear, 1); g.rotate(ear * 0.5);
    put(bake('eleE' + (D > 1 ? 'b' : ''), [-1.6, -1.6, 0.3, 0.9], function () { SG([0.1, 0.35, -0.5, 0.78, -1.25, 0.55, -1.42, -0.2, -1.1, -1.05, -0.7, -1.42, -0.3, -0.9, 0.05, -0.4], '#6d3a22', 0.55); Q([0, 0.2, -0.6, 0.3, -1.15, 0.2], 0.05, '#3a1c12'); Q([0, 0, -0.6, -0.2, -1.05, -0.6], 0.05, '#3a1c12'); Q([0, -0.2, -0.35, -0.6, -0.62, -1.1], 0.05, '#3a1c12'); PG([-1.2, 0.05, -0.9, 0.2, -0.8, -0.25, -1.1, -0.35], '#8b8984', 0.4); rv(-1.1, 0.02, -0.9, -0.2, 2, 0.03); if (D > 1) P([-1.4, -0.5, -0.9, -0.62, -1.1, -0.95], '#120a0c'); }));
    g.restore();
    if (ST) { if (flick() > 0.3) eye(0.52, 0.02, 0.2, 0.05, '#ffb03a', 0.4); } else eye(0.54, M ? 0.12 : 0.16, 0.22, M ? 0.12 : 0.16, M ? RED : '#ffb03a', 0.9);
    g.restore();
    if (b.trumpetT > 0) word('PRUUU!', 3.6, 5.0 + (0.9 - b.trumpetT), 0.44, '#ffe9a8');
    if (D > 1) { fire(-1.75, 2.85, 0.22, 0.75, 3); sparks(1.2, 2.5, 0.2); } if (D > 2) { fire(1.45, 3.4, 0.24, 0.8, 6); smoke(1.4, 3.8, 0.9, 0.3, '#1c1618', 0.8); }
    weak(b, -0.2, 2.6, 0.38);
  }

  // ---- La Regina della Ruggine
  function queenFace(M) {                                     // front view, light from the left; M: '' contempt, 'a' scream, 's' dazed
    var sk = '#b98468', dk = sh(sk, -0.5), lo = M === 'a' ? 0.16 : (M === 's' ? 0.07 : 0), i;
    layer(function () { SG([-0.27, 1.66, 0, 1.74, 0.27, 1.66, 0.3, 1.42, 0.22, 1.2 - lo * 0.4, 0.09, 1.02 - lo, -0.06, 1.0 - lo, -0.2, 1.18 - lo * 0.4, -0.3, 1.42], sk, 0.35);
      P([0.05, 1.72, 0.27, 1.66, 0.3, 1.42, 0.22, 1.2 - lo * 0.4, 0.09, 1.02 - lo, 0.02, 1.0 - lo, 0.09, 1.2, 0.05, 1.4], dk);      // shadow side, one shape
      P([-0.24, 1.36, -0.12, 1.32, -0.09, 1.22, -0.19, 1.2], sh(sk, 0.3)); P([-0.19, 1.2, -0.1, 1.22, -0.1, 1.06 - lo * 0.7, -0.16, 1.12 - lo * 0.5], sh(sk, -0.25)); P([-0.24, 1.64, -0.04, 1.7, -0.04, 1.54, -0.2, 1.52], sh(sk, 0.28)); P([-0.05, 1.04 - lo, 0.04, 1.03 - lo, 0.03, 1.08 - lo, -0.05, 1.09 - lo], sh(sk, 0.25)); });
    P([-0.25, 1.48, -0.13, 1.52, -0.04, 1.45, -0.06, 1.37, -0.17, 1.35, -0.25, 1.4], '#4a1c24'); P([0.25, 1.48, 0.13, 1.52, 0.04, 1.45, 0.06, 1.37, 0.17, 1.35, 0.25, 1.4], '#34121e');      // sockets, smeared with soot
    var o = M === 'a' ? 0.045 : (M === 's' ? 0.014 : 0.024); for (i = -1; i < 2; i += 2) { P([i * 0.21, 1.43, i * 0.13, 1.43 + o, i * 0.06, 1.41, i * 0.13, 1.42 - o * 0.7], '#f8e8c0'); C(i * 0.13 - 0.012, 1.425 + (M === 's' ? 0.012 : 0), M === 'a' ? 0.026 : 0.024, M === 'a' ? '#e8501c' : '#d8902a'); C(i * 0.13 - 0.012, 1.425 + (M === 's' ? 0.012 : 0), 0.011, '#1a0a10'); L([i * 0.23, 1.44, i * 0.13, 1.44 + o, i * 0.05, 1.41], 0.018, '#1a0a12'); if (M !== 'a') P([i * 0.24, 1.47, i * 0.13, 1.5, i * 0.05, 1.45, i * 0.05, 1.415, i * 0.13, 1.44 + o * 0.6, i * 0.22, 1.435], i < 0 ? '#8a4a44' : '#5a2a34'); }
    if (M === 'a') { P([-0.28, 1.63, -0.16, 1.6, -0.03, 1.47, -0.04, 1.43, -0.16, 1.53, -0.27, 1.57], '#2a0f18'); P([0.28, 1.63, 0.16, 1.6, 0.03, 1.47, 0.04, 1.43, 0.16, 1.53, 0.27, 1.57], '#1e0a12'); }
    else if (M === 's') { P([-0.27, 1.5, -0.16, 1.58, -0.04, 1.62, -0.04, 1.58, -0.16, 1.54, -0.26, 1.46], '#2a0f18'); P([0.27, 1.5, 0.16, 1.58, 0.04, 1.62, 0.04, 1.58, 0.16, 1.54, 0.26, 1.46], '#1e0a12'); }
    else { P([-0.28, 1.6, -0.15, 1.64, -0.04, 1.55, -0.05, 1.51, -0.15, 1.59, -0.27, 1.56], '#2a0f18'); P([0.27, 1.52, 0.15, 1.54, 0.04, 1.48, 0.05, 1.45, 0.15, 1.5, 0.26, 1.48], '#1e0a12'); }      // one brow up: contempt
    P([-0.03, 1.46, 0.02, 1.46, 0.05, 1.27, 0.0, 1.23, -0.05, 1.27], sh(sk, 0.22)); P([0.0, 1.46, 0.03, 1.46, 0.06, 1.27, 0.0, 1.23], dk); L([-0.05, 1.265, -0.02, 1.25], 0.012, '#3a1420');
    if (M === 'a') { P([-0.13, 1.18, -0.05, 1.21, 0.0, 1.2, 0.06, 1.21, 0.13, 1.18, 0.12, 1.04, 0.05, 0.93, -0.05, 0.93, -0.12, 1.04], '#1c0610'); P([-0.1, 1.18, 0.1, 1.18, 0.08, 1.145, -0.08, 1.145], '#f0dcb8'); P([-0.06, 0.96, 0.0, 1.0, 0.06, 0.96, 0.03, 0.94, -0.03, 0.94], '#b8382c'); L([-0.14, 1.18, -0.05, 1.22, 0.0, 1.205, 0.06, 1.22, 0.14, 1.18], 0.024, '#7a1c1c'); L([-0.12, 1.04, -0.05, 0.92, 0.05, 0.92, 0.12, 1.04], 0.024, '#96281e'); }
    else if (M === 's') { P([-0.07, 1.14, 0.0, 1.155, 0.08, 1.13, 0.05, 1.03, -0.04, 1.04], '#1c0610'); L([-0.08, 1.14, 0.0, 1.16, 0.09, 1.13], 0.024, '#7a1c1c'); L([-0.04, 1.03, 0.05, 1.02], 0.026, '#96281e'); }
    else { P([-0.09, 1.145, -0.03, 1.17, 0.0, 1.16, 0.04, 1.17, 0.1, 1.12, 0.02, 1.135], '#7a1c1c'); P([-0.07, 1.14, 0.02, 1.13, 0.09, 1.12, 0.03, 1.095, -0.03, 1.1], '#a8301f'); }
    [[-0.18, 1.36, -0.2, 1.28, -0.17, 1.2], [0.14, 1.36, 0.17, 1.26, 0.13, 1.14], [-0.1, 1.36, -0.11, 1.29]].forEach(function (q) { Q(q, 0.022, '#d8601e'); });      // rust runs from the eyes
    layer(function () { var H = [0.34, 0.2, 0.52, 0.28, 0.42, 0.16, 0.3]; for (i = 0; i < 7; i++) { var a = -0.29 + i * 0.096; if (i === 1 || i === 4) { bar(a, 1.6, a * 1.25, 1.6 + H[i], 0.07, i === 1 ? '#6a5a5a' : '#8a6a50'); E(a * 1.25, 1.6 + H[i], 0.035, 0.014, '#140a10'); } else spike(a, 1.6, a * 0.45, H[i], 0.05, i === 2 ? '#e0a058' : '#a8582c'); } Q([-0.32, 1.62, 0, 1.54, 0.32, 1.62], 0.1, '#7a3c24'); Q([-0.32, 1.645, -0.1, 1.59], 0.03, '#f0b070'); PG([-0.05, 1.63, 0.0, 1.67, 0.05, 1.63, 0.0, 1.52], '#d83a1e', 0.5); }, { sh: 0.03 });
  }
  function regina(b, V) {
    var ST = V.stun || b.grounded, D = V.D, wu = V.wu, na = V.na, ph = V.ph, i, u, fl = ST ? -0.25 : sin(T * 4.2) * 0.32, s, hot = ST ? CYAN : EMBER, sig = na === 'sig_urlo' ? wu : 0;
    glow(0, -0.1, 4.4, 3.4, hot, 0.35 + 0.08 * ph);
    for (i = 0; i < 8; i++) { u = (T * 0.4 + i / 8) % 1; al((1 - u) * 0.8); C(sin(i * 2.6) * 2.3 + sin(T + i) * 0.2, -1.6 + u * 3.6, 0.045, i % 2 ? '#ff9a4a' : '#c1502a'); } al(1);
    var M = ST ? 's' : (mood(b, V) || (b.singT > 0 ? 'a' : ''));
    for (s = -1; s <= 1; s += 2) {      // wings of torn body panels: every plate its own car, its own rust. The two sides are not alike
      g.save(); g.translate(0.3 * s, 0.75); g.scale(s, 1); g.rotate(fl); MIR = s;
      put(bake('regw' + (D > 1 ? 'b' : ''), [-0.2, -1.6, 2.7, 1.6], function () {
        var r = s > 0, F = [[2.18, 0.98, '#7a4a3c', 0.34], [2.42, 0.42, '#9a4424', 0.36], [2.2, -0.24, '#5c5a58', 0.34], [1.78, -0.84, '#8a3a22', 0.36], [1.04, -1.22, '#6a3028', 0.34], [1.46, 1.16, '#a5562c', 0.36]];
        if (!r) F = [[2.3, 0.86, '#8f4426', 0.36], [2.3, 0.26, '#4f6460', 0.33], [2.3, -0.42, '#a0522c', 0.38], [1.5, -0.98, '#743226', 0.36], [0.9, -1.3, '#5e4a48', 0.3], [1.36, 1.24, '#6d3a2e', 0.38]];
        F.forEach(function (q, k) { layer(function () {
          var L0 = sqrt(q[0] * q[0] + q[1] * q[1]), a = atan2(q[1], q[0]), w = q[3], A0 = [0.02, -0.08, L0 * 0.3, -w * 0.62, L0 * 0.62, -w * (0.95 + 0.2 * rnd(k)), L0 * 0.8, -w * 0.8, L0 * 0.84, -w * 0.42, L0 * 0.93, -w * 0.5, L0, 0.02, L0 * 0.9, w * 0.34, L0 * 0.86, w * 0.7, L0 * 0.7, w * 0.62, L0 * 0.56, w * 0.98, L0 * 0.28, w * 0.6, 0.02, 0.1];
          g.save(); g.rotate(a); PG(A0, q[2], 0.55); clipP(A0, function () { P([L0 * 0.2, w, L0, w, L0, w * 0.2, L0 * 0.5, w * 0.12], sh(q[2], 0.22)); P([L0 * 0.3, -w * 1.2, L0, -w * 1.2, L0 * 0.95, -w * 0.4, L0 * 0.45, -w * 0.32], sh(q[2], -0.42)); for (i = 0; i < 13; i++) { var x = L0 * (0.25 + 0.7 * rnd(i + k * 9)); E(x, (rnd(i * 3 + k) - 0.5) * w * 1.7, 0.05 + rnd(i) * 0.12, 0.03 + rnd(i + 5) * 0.07, i % 3 ? 'rgba(224,110,44,0.42)' : 'rgba(34,10,20,0.5)', rnd(i) * 3); } });
          Q([0.05, 0, L0 * 0.5, w * 0.1, L0 * 0.96, 0], 0.085, '#2c1418'); Q([0.05, 0.02, L0 * 0.5, w * 0.1 + 0.02, L0 * 0.9, 0.02], 0.028, '#c8763c');
          if (k === 1) { RG(L0 * 0.52, w * 0.24, 0.26, 0.09, '#c0a88c'); C(L0 * 0.76, -w * 0.2, 0.1, '#1a0c12'); A(L0 * 0.76, -w * 0.2, 0.1, 0, TAU, 0.03, '#a08874'); }      // a door handle, an empty lamp
          if (k === 3) hazard(L0 * 0.46, -w * 0.62, 0.42, 0.14); if (k === 2 && r) rv(L0 * 0.4, w * 0.4, L0 * 0.72, w * 0.36, 5, 0.03);
          g.restore();
        }, { sh: 0.09 }); });
        spike(F[0][0] * 0.96, F[0][1] * 0.96, 0.24, 0.24, 0.07, '#d8a06a'); spike(F[5][0] * 0.96, F[5][1] * 0.96, 0.06, 0.34, 0.07, '#d8a06a'); if (!r) spike(F[3][0] * 0.95, F[3][1] * 0.95, 0.2, -0.22, 0.06, '#d8a06a');
        if (D > 1) { g.save(); g.globalCompositeOperation = 'destination-out'; P([1.75, 0.66, 2.05, 0.44, 1.84, 0.1, 1.56, 0.32], '#000'); P([1.08, -0.5, 1.42, -0.4, 1.2, -0.76], '#000'); g.restore(); L([1.75, 0.66, 2.05, 0.44, 1.84, 0.1], 0.04, '#ff9a4a'); }
      }));
      glow(1.3, 0.1, 0.9, 0.8, hot, 0.22 + 0.12 * sin(T * 3)); g.restore();
    }
    MIR = 1;
    // the gown: heavy torn strips of curtain and seat cloth, three behind, four in front, none the same length
    for (i = 0; i < 7; i++) { u = [-0.62, 0.7, 0.06, -0.92, 0.36, -0.36, 1.0][i]; g.save(); g.translate(u * 0.28, 0.34); g.rotate(u * 0.5 + sin(T * 2.2 + i * 1.1) * (ST ? 0.02 : 0.05)); g.scale(i % 2 ? -1 : 1, [0.98, 0.9, 1.04, 0.84, 0.97, 1.02, 0.78][i]);
      put(bake('regs' + i % 4, [-0.55, -2.15, 0.55, 0.2], function () { var k = i % 4, c = ['#7a241c', '#4e1a24', '#96381f', '#5f2430'][k], j2; PG([-0.16, 0.1, 0.16, 0.1, 0.3, -0.7, 0.42 - k * 0.04, -1.5, 0.3, -1.92, 0.2, -1.62, 0.1, -2.06, -0.04, -1.74, -0.16, -1.98 + k * 0.08, -0.24, -1.6, -0.4, -1.8, -0.34, -0.9], c, 0.5);
        P([0.02, 0.1, 0.16, 0.1, 0.3, -0.7, 0.42 - k * 0.04, -1.5, 0.3, -1.9, 0.2, -1.2, 0.12, -0.6], sh(c, -0.45)); P([-0.12, 0.05, -0.06, 0.05, -0.12, -0.8, -0.22, -1.55, -0.32, -1.6, -0.27, -0.8], sh(c, 0.28)); for (j2 = 0; j2 < 4; j2++) Q([-0.08 + j2 * 0.06, 0.0, -0.1 + j2 * 0.1, -0.8, -0.22 + j2 * 0.16, -1.6 - rnd(j2 + k) * 0.2], 0.022, j2 % 2 ? sh(c, 0.4) : sh(c, -0.6));
        if (k === 2) { PG([-0.24, -0.9, 0.06, -0.86, 0.04, -1.2, -0.26, -1.22], '#3f5a58', 0.4); L([-0.24, -0.9, 0.06, -0.86, 0.04, -1.2, -0.26, -1.22, -0.24, -0.9], 0.02, '#d8b890'); } for (j2 = 0; j2 < 5; j2++) dab(-0.3 + j2 * 0.14, -1.72 - rnd(j2) * 0.2, -1.4, 0.16, 0.035, '#e8782e'); }), 0, 0); g.restore(); }
    glow(0, -1.4, 1.8, 0.6, hot, 0.4);
    var arm = (na === 'bats' || b.callT > 0) ? 1 : (na === 'spores' ? wu : sig);
    for (s = -1; s <= 1; s += 2) { var ex = s * (0.8 + 0.1 * arm), ey = 0.55 + arm * 0.5, h2 = s * (1.12 + arm * 0.1), v2 = 0.35 + arm * 1.5 + sin(T * 2 + s) * 0.06; bar(s * 0.34, 0.92, ex, ey, 0.17, '#6a3324'); bar(ex, ey, h2, v2, 0.13, '#8a4a30'); for (i = -1; i < 2; i++) L([h2, v2, h2 + s * 0.2 + i * 0.06, v2 + (arm > 0.4 ? 0.24 : -0.2) + i * 0.05 * s], 0.045, '#d8a06a'); if (arm > 0.2) { glow(h2, v2 + 0.2, 0.9, 0.9, EMBER, arm); for (i = 0; i < 4; i++) C(h2 + cos(T * 5 + i * 1.6) * 0.3, v2 + 0.2 + sin(T * 5 + i * 1.6) * 0.2, 0.05, '#ffb86a'); } }
    put(bake('reg1', [-0.8, -0.2, 0.8, 2.6], function () {
      layer(function () { SG([-0.42, 1.0, 0, 1.1, 0.42, 1.0, 0.36, 0.55, 0.52, 0.1, 0, -0.05, -0.52, 0.1, -0.36, 0.55], '#6a2a1c', 0.55); for (i = 0; i < 4; i++) Q([-0.34, 0.18 + i * 0.1, 0, 0.1 + i * 0.1, 0.34, 0.18 + i * 0.1], 0.03, '#d8783a'); PG([-0.52, 0.96, -0.3, 1.14, -0.24, 0.86], '#8b8984', 0.4); PG([0.52, 0.96, 0.3, 1.14, 0.24, 0.86], '#8b8984', 0.4); spike(-0.44, 1.02, -0.26, 0.26, 0.07, '#d8a06a'); spike(0.44, 1.02, 0.26, 0.26, 0.07, '#d8a06a'); });
    }));
    // the head: a face as cold as iron, hair of cable, a crown of nails and exhaust pipes
    put(bake('regc', [-0.75, 0.6, 0.75, 1.75], function () {      // high collar of bent bumper steel, one side broken off
      layer(function () { PG([-0.3, 0.8, -0.62, 1.3, -0.56, 1.62, -0.42, 1.42, -0.3, 1.48, -0.16, 1.1, 0.16, 1.1, 0.24, 1.3, 0.4, 1.22, 0.5, 1.3, 0.56, 1.1, 0.3, 0.8], '#4a2a34', 0.5); Q([-0.3, 0.84, -0.56, 1.3, -0.54, 1.56], 0.03, '#c87a48'); });
      layer(function () { PG([-0.17, 0.8, 0.17, 0.8, 0.13, 1.4, -0.13, 1.4], '#8a5242', 0.5); P([0.02, 0.8, 0.17, 0.8, 0.13, 1.4, 0.03, 1.4], '#43202c'); L([-0.08, 0.86, -0.04, 1.3], 0.02, '#c88464'); });
    })); nod(0, 0.98, ST ? -0.36 + sin(T * 2.2) * 0.05 : (M === 'a' ? sin(T * 17) * 0.015 : 0.05 + sin(T * 1.5) * 0.03), ST ? 0.1 : 0.24, function () {
      put(bake('regh', [-0.85, 0.3, 0.8, 2.0], function () {      // hair behind: thick uneven ropes
        [[-0.2, 1.6, -0.62, 1.3, -0.5, 0.86, -0.74, 0.42, 0.15, '#2c1420'], [0.2, 1.6, 0.52, 1.36, 0.4, 0.94, 0.6, 0.62, 0.13, '#241018'], [-0.14, 1.66, -0.44, 1.4, -0.34, 1.0, -0.44, 0.7, 0.13, '#4a2028'], [0.12, 1.66, 0.38, 1.5, 0.3, 1.1, 0.36, 0.74, 0.11, '#3a1822']].forEach(function (q) { Q(q.slice(0, 8), q[8], sh(q[9], -0.3)); Q(q.slice(0, 8), q[8] * 0.6, q[9]); Q([q[0] - 0.03, q[1], q[2] - 0.03, q[3], q[4] - 0.03, q[5]], 0.02, '#c8643a'); R(q[4] - 0.08, q[5] - 0.03, 0.16, 0.06, '#a8804a'); });
      }));
      put(bake('regf' + M, [-0.55, 0.82, 0.55, 2.3], function () { queenFace(M); }));
      var bl = M === 'a' ? 1 : 0.6; if (ST) { if (flick() > 0.3) glow(0, 1.42, 0.24, 0.08, GOLD, 0.3); } else { eye(-0.13, 1.42, 0.07, 0.04, M === 'a' ? '#ff7a2a' : GOLD, bl * 0.8); eye(0.14, 1.42, 0.07, 0.04, M === 'a' ? '#ff7a2a' : GOLD, bl * 0.8); }
      glow(0.02, 2.0, 0.6, 0.5, EMBER, ST ? 0.15 : 0.45);
    }, 1.28);
    put(dmgSp('reg', D, [-0.6, -0.1, 0.6, 1.8], function (k) { crack([-0.3, 0.95, -0.12, 0.7, -0.28, 0.4], k > 1); if (k > 1) crack([0.3, 0.9, 0.16, 0.5, 0.32, 0.2], 1); if (k > 2) crack([-0.1, 0.5, 0.06, 0.2, -0.04, 0], 1); }));
    if (b.singT > 0 || (na === 'echo' && wu > 0) || sig > 0) { for (i = 0; i < 4; i++) { u = (T * 1.6 + i / 4) % 1; al(0.8 * (1 - u)); A(0, 1.17, 0.3 + u * 2.0, PI * 0.8, PI * 1.35, 0.06 + 0.05 * u, '#ffb36a'); A(0, 1.17, 0.3 + u * 2.0, -PI * 0.35, PI * 0.2, 0.06 + 0.05 * u, '#ffb36a'); } al(1); }
    if (D > 1) { smoke(-0.4, 0.4, 0.6, 0.3, '#3a1a14', 0.4); sparks(0.7, -0.6, 0.4); } if (D > 2) { fire(-0.7, -1.2, 0.2, 0.7, 3); fire(0.75, -1.1, 0.18, 0.6, 5); }
    glow(0, 0.6, 1.1, 1.1, hot, 0.6 + 0.2 * sin(T * 5)); weak(b, 0, 0.6, 0.3);
  }

  // ================================================================ WORLD 3
  // ---- Il Gabbiere: a crow's nest on four crane legs, faces the bike
  function gabbiere(b, V) {
    var ST = V.stun, D = V.D, wu = V.wu, na = V.na, i, cr = ST ? 0.55 : 0, ph = num(b.x, 0) * 1.0, sig = na === 'sig_specchio' ? wu : 0;
    g.scale(-1, 1); MIR = -1;
    g.translate(0, -cr);
    var FX = [-1.0, 1.0, -2.3, 2.3], HX = [-1.0, 0.9, -1.5, 1.5];
    function leg(k) {
      var st = ST ? 0 : sin(ph + (k % 2 ? PI : 0) + (k > 1 ? PI / 2 : 0)), up = max(0, st) * 0.45, fx = FX[k] + (ST ? 0 : cos(ph + (k % 2 ? PI : 0) + (k > 1 ? PI / 2 : 0)) * 0.22), fd = V.gdrop ? num(V.gdrop(-fx, 0.4, 0.8), 0) : 0, fy = cr + up - fd, hx = HX[k], hy = 2.55, kx = (fx + hx) / 2 + (fx < 0 ? -0.55 : 0.55), ky = 1.55 + up * 0.5, back = k < 2, a, l;
      a = atan2(ky - hy, kx - hx); l = sqrt((kx - hx) * (kx - hx) + (ky - hy) * (ky - hy));
      put(bake('gbu' + back, [-0.25, -0.3, 1.3, 0.3], function () { PG([-0.12, -0.2, 0.9, -0.13, 1.02, 0, 0.9, 0.13, -0.12, 0.2], back ? '#7a4a24' : '#c9802c', 0.45); L([0.05, -0.13, 0.3, 0.13, 0.55, -0.11, 0.8, 0.1], 0.05, back ? '#4a2a14' : '#7a4414'); SP(0, 0, 0.19, IRON); }), hx, hy, a, l, 1);
      a = atan2(fy + 0.2 - ky, fx - kx); l = sqrt((fx - kx) * (fx - kx) + (fy + 0.2 - ky) * (fy + 0.2 - ky));
      put(bake('gbl' + back, [-0.25, -0.3, 1.2, 0.3], function () { CY(-0.05, -0.13, 0.62, 0.26, back ? '#5d5751' : '#8b8984'); CY(0.5, -0.08, 0.55, 0.16, '#d8d2c4'); SP(0, 0, 0.21, back ? '#7a4a24' : '#c9802c'); C(0, 0, 0.08, '#1a1210'); }), kx, ky, a, l, 1);
      put(bake('gbf', [-0.5, -0.05, 0.5, 0.4], function () { PG([-0.42, 0, 0.42, 0, 0.3, 0.16, 0.12, 0.3, -0.12, 0.3, -0.3, 0.16], '#4b4a4d', 0.5); for (var j = 0; j < 3; j++) spike(-0.3 + j * 0.3, 0.05, 0, -0.08, 0.06, '#d8d2c4'); rv(-0.24, 0.1, 0.24, 0.1, 3, 0.03); }), fx, fy);
      if (st < -0.9 && !ST) puff(fx, fy + 0.1, 0.35, 0.6, '#d8c090', k);
    }
    leg(0); leg(1);
    put(bake('gb1', [-2.2, 2.0, 2.4, 6.2], function () {
      layer(function () { CX(-0.26, 2.9, 0.52, 3.25, '#7d5533'); for (i = 0; i < 6; i++) { CX(-0.3, 3.15 + i * 0.5, 0.6, 0.09, '#cdb383'); } bar(-1.65, 5.25, 1.65, 5.25, 0.15, '#6d4a2c'); SP(-1.68, 5.25, 0.1, BRASS); SP(1.68, 5.25, 0.1, BRASS); });
      layer(function () { plate([-2.0, 2.3, 2.0, 2.3, 2.12, 2.96, -2.12, 2.96], '#8c4526', 0.4, 3); R(-2.08, 2.84, 4.16, 0.14, '#c9802c'); hazard(1.05, 2.33, 0.95, 0.16); rv(-1.95, 2.72, 1.95, 2.72, 18); streak(-2, 2.35, 4, 0.5, 14, 4); for (i = 0; i < 6; i++) { CX(-1.95 + i * 0.36, 2.96, 0.06, 0.46, '#8b8984'); } R(-1.98, 3.38, 1.96, 0.06, '#8b8984'); });
      layer(function () { bar(0.85, 2.95, 2.6 - 0.45, 4.35, 0.2, '#c9802c'); bar(1.5, 2.95, 1.9, 3.95, 0.12, '#8b8984'); RG(-1.7, 2.96, 0.24, 0.5, IRON); RG(-1.1, 2.96, 0.24, 0.5, IRON); C(-1.28, 3.35, 0.32, '#3a3432'); C(-1.28, 3.35, 0.27, '#b8a070'); for (i = 0; i < 4; i++) A(-1.28, 3.35, 0.07 + i * 0.055, 0, TAU, 0.02, '#6d5836'); });
    }));
    bar(0.8, 2.9, 2.6, 4.6, 0.17, '#c9802c'); bar(2.6, 4.6, 3.15, 4.4, 0.13, '#8b8984'); C(2.6, 4.6, 0.13, '#2b2422'); C(3.12, 4.4, 0.1, BRASS); L([0.1, 5.2, 2.6, 4.65], 0.035, '#1c1614');
    var anc = na === 'anchors' ? wu : 0, gone = b.atk && b.atk.id === 'anchors' && b.atk.t > 0.4;
    chainL(3.1, 4.4, 3.1 + sin(T * 2.1) * 0.2, 3.62 + anc * 0.5, 0, 1.3);
    if (!gone) { if (anc > 0) glow(3.1, 3.2 + anc * 0.5, 0.9, 0.9, FIRE, anc); put(bake('gba', [-0.55, -1.0, 0.55, 0.12], function () { A(0, 0, 0.09, 0, TAU, 0.05, '#8b8984'); CX(-0.06, -0.85, 0.12, 0.8, '#6d6a68'); CY(-0.26, -0.26, 0.52, 0.1, '#6d6a68'); A(0, -0.42, 0.44, PI + 0.25, TAU - 0.25, 0.12, '#6d6a68'); spike(-0.42, -0.5, -0.06, 0.24, 0.11, '#a8a298'); spike(0.42, -0.5, 0.06, 0.24, 0.11, '#a8a298'); }), 3.1 + sin(T * 2.1) * 0.2, 3.58 + anc * 0.5, sin(T * 2.1) * 0.22); }
    var sb = sin(T * 2) * 0.1;                                 // the topsail, live
    g.save(); g.translate(0, 5.18); g.transform(1, 0, sb * 0.35, 1 - sb * 0.8, 0, 0); put(bake('gbv' + (D > 1 ? 'b' : ''), [-1.6, -1.45, 1.6, 0.12], function () {      // topsail: sun-bleached panels of different cloth, torn hem
      var H = [-1.5, 0.02, 1.5, 0.02, 1.36, -0.5, 1.2, -1.02, 0.96, -1.0, 0.78, -1.16, 0.52, -1.06, 0.2, -1.24, -0.1, -1.1, -0.42, -1.2, -0.7, -1.02, -1.04, -1.12, -1.26, -0.96, -1.38, -0.5], k, x;
      SG(H, '#dcc896', 0.4); clipP(H, function () { [[-1.5, 0.66, '#c8ac74'], [-0.84, 0.58, '#e8d8ac'], [-0.26, 0.62, '#d2b880'], [0.36, 0.5, '#e0cc98'], [0.86, 0.7, '#a88c68']].forEach(function (q, n) { PG([q[0], 0.1, q[0] + q[1], 0.1, q[0] * 0.86 + q[1], -1.4, q[0] * 0.86, -1.4], q[2], 0.35); for (k = 0; k < 7; k++) dab(q[0] * 0.93 + q[1] * rnd(k + n * 5), -0.25 - rnd(k * 3 + n) * 0.8, -1.45, 0.35, 0.03, k % 2 ? sh(q[2], 0.3) : sh(q[2], -0.35)); L([q[0], 0.05, q[0] * 0.86, -1.3], 0.03, '#6a5034'); });
        P([-1.6, -0.62, -0.6, -0.78, 0.4, -0.66, 1.6, -0.5, 1.6, -1.5, -1.6, -1.5], 'rgba(62,28,56,0.34)'); for (x = -1.3; x < 1.4; x += 0.34) SG([x, 0.05, x + 0.14, 0.05, x + 0.1, -0.34 - rnd(x * 7 + 3) * 0.3], 'rgba(62,28,56,0.3)', 0.1); });
      PG([-0.85, -0.5, -0.42, -0.46, -0.4, -0.86, -0.82, -0.9], '#a5502c', 0.45); for (k = 0; k < 5; k++) { L([-0.86 + k * 0.1, -0.44, -0.82 + k * 0.1, -0.54], 0.02, '#f0dcae'); L([-0.82 + k * 0.1, -0.82, -0.78 + k * 0.1, -0.93], 0.02, '#f0dcae'); }
      if (D > 1) { g.save(); g.globalCompositeOperation = 'destination-out'; SG([0.36, -0.24, 0.62, -0.3, 0.86, -0.44, 0.7, -0.56, 0.78, -0.72, 0.52, -0.9, 0.46, -0.6], '#000', 0); SG([-1.3, -0.72, -1.06, -0.52, -1.0, -0.8, -0.98, -1.2, -1.2, -1.2], '#000', 0); g.restore(); L([0.36, -0.24, 0.62, -0.3, 0.86, -0.44], 0.035, '#7a3420'); }
    })); g.restore();
    put(dmgSp('gb', D, [-2, 2.2, 2, 6], function (k) { crack([-0.1, 5.8, 0.06, 5.5, -0.1, 5.3], k > 1); hole(-1.2, 2.62, 0.62, 0.36, 3); if (k > 1) { hole(1.15, 2.66, 0.62, 0.36, 6); crack([0.1, 4.0, -0.1, 3.7, 0.08, 3.3], 1); } if (k > 2) { crack([-1.9, 2.9, -1.7, 2.6, -1.85, 2.4], 1); crack([0.55, 2.9, 0.7, 2.6, 0.5, 2.4], 1); } }));
    leg(2); leg(3);
    var sway = ST ? sin(T * 9) * 0.05 : sin(T * 1.6) * 0.02;
    g.save(); g.translate(0, 6); g.rotate(sway);               // basket, lookout and spyglass
    Q([0, 1, 0, 2.05], 0.08, '#6d4a2c'); cloth(-0.02, 2.05, 0.95, 0.36, '#c1382a', 3, 1);
    put(bake('gbk', [-0.65, 0.6, 0.65, 2.0], function () {
      layer(function () { SG([-0.42, 1.0, 0, 1.1, 0.34, 1.0, 0.42, 0.6, -0.48, 0.6], '#2c4a78', 0.5); for (i = 0; i < 3; i++) R(-0.36, 0.7 + i * 0.11, 0.68, 0.045, '#e8dfc8'); P([-0.3, 1.0, 0.24, 1.02, -0.02, 0.8], '#c1382a'); });
    }));
    var M = mood(b, V); nod(-0.1, 1.04, ST ? -0.62 + sin(T * 2.3) * 0.05 : (M ? -0.06 : sin(T * 1.5) * 0.05), ST ? -0.12 : 0, function () {
    put(bake('gbh' + M, [-0.8, 0.7, 0.6, 2.05], function () {
      layer(function () { face(-0.06, 1.27, 0.28, { skin: '#b57a52', beard: '#8a3c1c', brow: '#6b2a14', long: 1.45, m: M }); });
      layer(function () { SG([-0.38, 1.4, -0.36, 1.66, -0.08, 1.76, 0.2, 1.66, 0.24, 1.42], '#e8dfc8', 0.4); R(-0.37, 1.38, 0.6, 0.09, '#2c4a78'); P([-0.34, 1.44, -0.62, 1.3, -0.5, 1.5], '#2c4a78'); }, { sh: 0.03 });
    }), 0, 0); }, 1.42);
    put(bake('gbc', [-1.3, -0.25, 1.3, 1.1], function () { layer(function () { PG([-1.05, 0.92, -0.84, 0, 0.84, 0, 1.05, 0.92], '#8a5c34', 0.42); clipP([-1.05, 0.92, -0.84, 0, 0.84, 0, 1.05, 0.92], function () { for (i = 0; i < 9; i++) L([-1.0 + i * 0.25, 0.92, -0.8 + i * 0.2, 0], 0.03, 'rgba(20,8,4,0.6)'); chips(-1, 0, 2, 0.9, 14, 3); }); [0.06, 0.48, 0.84].forEach(function (y, k) { PG([-0.9 - k * 0.09, y, 0.9 + k * 0.09, y, 0.92 + k * 0.09, y + 0.1, -0.92 - k * 0.09, y + 0.1], '#4b4a4d', 0.45); rv(-0.8, y + 0.05, 0.8, y + 0.05, 8, 0.028); }); }); }));
    var an = ST ? -1.15 + sin(T * 2.3) * 0.06 : clamp(atan2(V.py + 0.3 - (num(b.y, 0) + 7.05), abs(V.px - num(b.x, 0)) + 2), -0.9, 0.1), gl = na === 'glare' ? wu : sig, on = (b.atk && b.atk.id === 'glare') || sig > 0;
    g.translate(0.15, 1.05); g.rotate(an);                     // spyglass
    bar(-0.35, -0.2, 0.35, -0.08, 0.16, '#2c4a78'); C(0.38, -0.08, 0.09, '#b57a52');
    put(bake('gbs', [-0.15, -0.3, 2.1, 0.3], function () { CY(0, -0.11, 0.62, 0.22, BRASS); CY(0.58, -0.15, 0.62, 0.3, '#8c4526'); CY(1.15, -0.2, 0.74, 0.4, BRASS); CY(1.82, -0.25, 0.16, 0.5, '#e0b13c'); R(0.55, -0.16, 0.06, 0.32, '#e0b13c'); R(1.13, -0.2, 0.06, 0.4, '#5c3f10'); }));
    E(1.98, 0, 0.07, 0.2, on || gl > 0.3 ? '#fffbe0' : '#8fd0ea'); if (on || gl > 0) { glow(1.98, 0, 1.6, 1.6, GOLD, on ? 1 : gl); al(0.5 * max(gl, on ? 1 : 0)); L([2.0, -0.9, 2.0, 0.9], 0.03, '#fff6c8'); L([1.3, 0, 2.9, 0], 0.03, '#fff6c8'); al(1); }
    g.restore();
    if (b.whistleT > 0) word('FIIIU!', 1.4, 8.1 + (1 - b.whistleT) * 0.5, 0.45, '#ffe9a8');
    if (na === 'chainnet') glow(-1.28, 3.35, 1.1, 1.1, FIRE, wu); if (na === 'gulls') { al(wu); for (i = 0; i < 3; i++) { var gx = cos(T * 2 + i * 2.1) * 1.8, gy = 7.6 + sin(T * 2 + i * 2.1) * 0.5, wf = sin(T * 12 + i) * 0.15; L([gx - 0.3, gy + wf, gx, gy, gx + 0.3, gy + wf], 0.07, '#f2ecdf'); } al(1); }
    if (D > 0) smoke(-1.2, 2.8, 0.7, 0.2, '#1c1618', 0.8); if (D > 1) { fire(1.15, 2.7, 0.2, 0.7, 3); sparks(-0.1, 5.4, 0.3); } if (D > 2) { fire(-1.2, 2.7, 0.22, 0.75, 5); fire(0.75, 5.2, 0.14, 0.5, 6); }
    weak(b, 0, 2.65, 0.36);
  }

  // ---- Fede, Speranza e Carità: three ghost biplanes bound in rust
  var PLANE_C = ['#7f927f', '#6d8ba3', '#a58f6c'];
  var PM = '';                                                // mood of the pilots
  function plane(x, y, s, idx, ghost, rot, hot) {
    var i, col = ghost ? '#c8f6e4' : PLANE_C[idx] || PLANE_C[0], pa = abs(sin(T * 38 + idx));
    g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(s, s);
    glow(0, 0, 2.4, 1.4, GHOST, ghost ? 0.75 : 0.3);
    put(bake('bip' + idx + (ghost ? 'g' : ''), [-1.75, -1.1, 1.25, 0.85], function () {
      layer(function () { PG([-0.55, -0.42, 0.75, -0.42, 0.88, -0.3, -0.42, -0.28], sh(col, -0.25), 0.4); [-0.1, 0.55].forEach(function (q) { bar(q, -0.32, q + (q < 0 ? -0.28 : 0.16), -0.72, 0.06, '#5d5751'); }); [-0.4, 0.72].forEach(function (q) { C(q, -0.78, 0.17, '#17130f'); C(q, -0.78, 0.08, '#8b8984'); }); });
      layer(function () {
        PG([-1.2, 0.0, -1.58, 0.48, -1.5, 0.56, -1.3, 0.52, -0.95, 0.14], idx === 0 ? '#b9463a' : sh(col, -0.1), 0.4); PG([-1.6, -0.02, -1.0, -0.03, -1.0, 0.06, -1.55, 0.08], sh(col, -0.2), 0.3);
        SG([-1.35, 0.06, -0.8, 0.16, 0.0, 0.24, 0.7, 0.26, 0.95, 0.12, 0.96, -0.12, 0.6, -0.26, -0.2, -0.24, -1.2, -0.08], col, 0.5);
        for (i = 0; i < 6; i++) L([-1.0 + i * 0.27, 0.12 + i * 0.015, -1.0 + i * 0.27, -0.12 - i * 0.02], 0.018, 'rgba(15,10,12,0.4)');
        CX(0.62, -0.26, 0.36, 0.54, '#6d6a68'); for (i = 0; i < 4; i++) L([0.66 + i * 0.09, -0.24, 0.66 + i * 0.09, 0.26], 0.025, '#2b2a2e'); CX(0.92, -0.2, 0.09, 0.42, BRASS); star8(-0.62, 0.02, 0.12, '#e6d6b4');
        if (!ghost) { chips(-1.2, -0.2, 2, 0.4, 14, idx + 3); PG([-0.98, -0.12, -0.72, -0.15, -0.7, 0.12, -0.96, 0.1], RUST, 0.3); rv(-0.94, 0.07, -0.74, 0.08, 2, 0.022); rv(-0.94, -0.08, -0.74, -0.1, 2, 0.022); }
      });
      layer(function () { P([-0.74, 0.12, -0.1, 0.2, -0.14, 0.33, -0.68, 0.27], '#1a1412'); Q([-0.72, 0.27, -0.42, 0.33, -0.12, 0.34], 0.05, '#7a4a30'); P([-0.13, 0.26, 0.0, 0.24, -0.1, 0.5], 'rgba(220,250,255,0.6)'); });
      layer(function () { [0.12, 0.62].forEach(function (q) { L([q, -0.32, q - 0.02, 0.62], 0.045, WOOD2); }); L([0.12, -0.3, 0.6, 0.58], 0.018, '#d8d2c4'); L([0.62, -0.3, 0.1, 0.58], 0.018, '#d8d2c4'); PG([-0.02, 0.6, 0.98, 0.56, 1.12, 0.65, 0.98, 0.73, 0.02, 0.73], col, 0.5); for (i = 0; i < 6; i++) L([0.1 + i * 0.16, 0.59, 0.1 + i * 0.16, 0.72], 0.014, 'rgba(15,10,12,0.4)'); if (!ghost) { PG([0.32, 0.56, 0.66, 0.55, 0.68, 0.75, 0.3, 0.75], RUST2, 0.3); rv(0.36, 0.65, 0.62, 0.65, 3, 0.022); } });
    }));
    nod(-0.42, 0.24, PM === 's' ? -0.5 + sin(T * 2.3 + idx) * 0.06 : (PM ? 0.06 : sin(T * 1.7 + idx) * 0.05), PM === 's' ? -0.04 : 0, function () {
      if (idx === 2) { g.save(); g.translate(-0.58, 0.5); g.rotate(sin(T * 9) * 0.1 - 0.06); put(bake('pilb', [-0.66, -0.2, 0.1, 0.16], function () { for (var j = 0; j < 5; j++) SG([-0.02 - j * 0.1, 0.06 - j * 0.012, -0.1 - j * 0.1, 0.075 - j * 0.012, -0.15 - j * 0.1, -0.0 - j * 0.014, -0.06 - j * 0.1, -0.06 - j * 0.012], j % 2 ? '#c8642c' : '#a84a22', 0.55); PG([-0.5, 0.03, -0.64, 0.02, -0.6, -0.05, -0.5, -0.06], '#d8a634', 0.4); })); g.restore(); }      // the third one's braid
      put(bake('pil' + idx + PM, [-0.8, 0.06, 0.08, 0.86], function () {
      layer(function () { face(-0.39, 0.42, 0.2, { skin: ['#e0c4a4', '#d8b494', '#f0d2b0'][idx], beard: idx === 1 ? '#5a3a34' : null, long: 1.5, brow: ['#fff6e4', '#241a20', '#a84a22'][idx], iris: ['#3a8a9a', '#b8741e', '#4a8a4a'][idx], m: PM }); if (idx === 0) { [1, -1].forEach(function (s) { PG(s > 0 ? [-0.3, 0.37, -0.2, 0.36, -0.1, 0.31, -0.03, 0.36, -0.08, 0.27, -0.2, 0.3] : [-0.28, 0.37, -0.4, 0.35, -0.5, 0.28, -0.58, 0.34, -0.5, 0.23, -0.36, 0.3], '#fff6e4', 0.4); }); } if (idx === 2) { P([-0.33, 0.33, -0.25, 0.345, -0.2, 0.32, -0.26, 0.295], '#c03a34'); E(-0.44, 0.38, 0.04, 0.025, '#e08a6a'); } }, { light: 0.2 });
      layer(function () { if (idx < 2) { SG([-0.61, 0.42, -0.6, 0.58, -0.46, 0.68, -0.3, 0.66, -0.22, 0.54, -0.34, 0.53, -0.46, 0.5, -0.5, 0.34, -0.58, 0.32], ['#8a5238', '#5f6478'][idx], 0.5); var up = PM !== 'a' ? 0 : 0.03; PG([-0.4, 0.57 + up, -0.21, 0.55 + up, -0.21, 0.65 + up, -0.38, 0.67 + up], '#c9a35a', 0.5); E(-0.28, 0.61 + up, 0.06, 0.035, '#2a5a58'); L([-0.4, 0.62 + up, -0.6, 0.56], 0.03, '#3a2420'); if (idx === 1) { P([-0.44, 0.5, -0.27, 0.49, -0.28, 0.42, -0.4, 0.42], '#181018'); L([-0.27, 0.5, -0.5, 0.56], 0.02, '#181018'); } }
        else { SG([-0.62, 0.42, -0.6, 0.6, -0.44, 0.7, -0.28, 0.66, -0.21, 0.55, -0.36, 0.55, -0.48, 0.48, -0.54, 0.34], '#c8382c', 0.55); PG([-0.6, 0.42, -0.7, 0.34, -0.76, 0.4, -0.64, 0.5], '#a02a22', 0.4); for (var j = 0; j < 4; j++) C(-0.54 + j * 0.08, 0.56 + (j % 2) * 0.06, 0.016, '#ffe6b0'); } }, { sh: 0.02 });
    })); }, 1.72);
    Q([-0.4, 0.26, -0.78, 0.36 + sin(T * 12 + idx) * 0.05, -1.2, 0.3 + sin(T * 12 + idx - 1) * 0.09], 0.075, idx === 0 ? '#e8dfc8' : (idx === 1 ? '#d8a634' : '#c1382a'));
    word(['F', 'S', 'C'][idx] || 'F', -1.32, 0.3, 0.2, '#fff6e0');
    al(0.32); E(1.03, 0.01, 0.05, 0.6, '#f0e8d8'); al(1); R(0.99, -0.58 * pa, 0.07, 1.16 * pa, '#4a3424'); SP(1.02, 0.01, 0.09, '#8b8984');
    if (!ghost) hang(-0.45, -0.3, 0.45, idx, null);
    if (hot > 0) { glow(0.1, -0.62, 0.8, 0.6, RED, hot); } SP(0.12, -0.52, 0.11, '#4b4a4d');
    g.restore();
  }
  function gladiatori(b, V) {
    PM = V.stun || b.grounded ? 's' : mood(b, V); var ST = V.stun || b.grounded, n = V.planes, na = V.na, wu = V.wu, z = b.lz, la = 0, i, j, pp, D = V.D, P0 = [[1.3, 0.15], [-1.5, 0.95], [-1.7, -0.75]], sig = na === 'sig_picchiata' ? wu : 0;
    if (b.atk && b.atk.id === 'loop' && z && !z.done && !z.dead && z.t > num(b.lT, 0)) la = clamp(1 - (z.t - num(b.lT, 0)) / max(0.1, num(z.T, 1) - num(b.lT, 0)), 0, 1) * TAU;
    function at(k) { return V.planeAt ? V.planeAt(b, k) : { x: n === 1 && k === 0 ? 0 : P0[k][0], y: P0[k][1] }; }
    g.save(); if (la) g.rotate(la);
    for (i = 1; i < n; i++) { var p1 = at(0), p2 = at(i); chainL(p1.x - 1.0, p1.y - 0.1, p2.x + 0.6, p2.y - 0.05, 0.4, i); }     // the rust chains that bind them
    for (i = n - 1; i >= 0; i--) {
      pp = at(i); var py = pp.y + sin(T * 2 + i * 1.7) * 0.12;
      for (j = 0; j < 3; j++) { var u = (T * 1.6 + j / 3 + i * 0.2) % 1; puff(pp.x - 1.5 - u * 2.2, py - u * 0.1, 0.12 + u * 0.3, 0.55 * (1 - u), ST || D > 1 ? '#231c20' : '#a8d8c8', j); }
      plane(pp.x, py, i ? 0.95 : 1.06, i, false, (ST ? -0.12 : sin(T * 1.6 + i) * 0.03) - sig * 0.25, na === 'bombs3' ? wu : 0);
      if (D > 0 && i === 0) { fire(pp.x + 0.35, py + 0.16, 0.12, 0.35 + 0.12 * D, 3); if (D > 2) sparks(pp.x + 0.6, py, 0.2); } else if (D > 1) fire(pp.x + 0.3, py + 0.16, 0.1, 0.35, i + 4);
    }
    g.restore();
    if (b.strafeT > 0) for (i = 0; i < n; i++) { pp = at(i); glow(pp.x + 1.1, pp.y - 0.1, 0.6, 0.6, GOLD, 0.7 + 0.3 * sin(T * 40 + i)); al(0.8); L([pp.x + 1.05, pp.y - 0.05, pp.x + 2.6, pp.y - 1.65], 0.045, '#ffe9a8'); al(1); }
    if (sig > 0 || (na === 'strafe' && wu > 0)) for (i = 0; i < n; i++) { pp = at(i); glow(pp.x + 1.0, pp.y, 0.7, 0.7, sig ? RED : GOLD, max(sig, wu)); }
    pp = at(0); if (isWeak(b) || CTR) weak(b, pp.x + 0.95, pp.y + 0.02, 0.22);
  }

  // ---- L'Ammiraglio dell'Arca: a warship's bow on four legs, the heart of the Ark on the rear deck
  function ammiraglio(b, V) {
    var ST = V.stun, D = V.D, wu = V.wu, na = V.na, ph = V.ph, i, hot = ph >= 3, cx = -2.3, cy = 5.4, W = isWeak(b), sig = na === 'sig_catena' ? wu : 0, u;
    var tilt = b.tiltT > 0 ? sin(min(1, b.tiltT) * PI) * 0.1 : (ph >= 4 ? 0.035 * sin(T * 1.3) : 0), cr = ST ? 0.7 : 0, walk = ST ? 0 : sin(num(b.x, 0) * 0.8) * 0.45;
    g.scale(-1, 1); MIR = -1; g.rotate(-tilt); g.translate(0, -cr * 0.5);
    function leg(x, w, back) {
      var lx = x + w * 0.5, up = max(0, w) * 0.6, fd = V.gdrop ? num(V.gdrop(-lx, 0.4, 0.8), 0) : 0, y0 = up - fd + cr * 0.5;
      g.save(); g.translate(lx, y0); if (fd > 0.03) R(-0.22, 1.7, 0.44, 0.6 + fd, '#2b2a2e');
      put(bake('aml' + back, [-0.7, -0.05, 0.7, 2.5], function () { CX(-0.16, 0.6, 0.32, 1.1, '#d8d2c4'); CX(-0.32, 1.25, 0.64, 1.15, back ? '#3f4248' : '#5a616a'); rv(-0.24, 1.4, -0.24, 2.2, 4, 0.03); CX(-0.38, 1.18, 0.76, 0.16, BRASS); PG([-0.55, 0, 0.6, 0, 0.48, 0.28, 0.26, 0.66, -0.26, 0.66, -0.46, 0.28], '#4b4a4d', 0.5); hazard(-0.44, 0.1, 0.92, 0.12); rv(-0.3, 0.42, 0.3, 0.42, 4, 0.035); }), 0, 0); g.restore();
      if (w < -0.4 && !ST) puff(lx, y0 + 0.1, 0.45, 0.7, '#b8b4ac', x);
    }
    leg(-1.2, -walk, 1); leg(1.2, walk, 1);
    put(bake('am1', [-3.7, 1.8, 4.7, 5.0], function () {       // the bow
      var H = [-3.45, 2.15, 2.75, 2.1, 3.4, 2.7, 3.95, 4.45, -3.45, 4.45];
      layer(function () { CY(-3.3, 1.92, 6.0, 0.34, IRON); SG([3.4, 2.15, 4.35, 2.52, 4.4, 2.62, 3.5, 3.02], '#d8ccb0', 0.5); });
      layer(function () {
        PG(H, '#5a616a', 0.5); clipP(H, function () { R(-3.6, 2.0, 8, 0.78, '#7a2c22'); R(-3.6, 2.76, 8, 0.07, '#e6d6b4'); chips(-3.4, 2.2, 7, 2.2, 60, 3); streak(-3.4, 2.2, 7.2, 2.2, 40, 9); R(-3.6, 1.8, 8, 0.8, vg(1.8, 2.6, 'rgba(8,3,8,0)', 'rgba(8,3,8,0.6)')); });
        [-2.2, -0.9, 0.4, 1.7, 2.9].forEach(function (q) { seam([q, 2.1, q + 0.12, 4.4]); }); rv(-3.35, 4.3, 3.8, 4.3, 30); rv(-3.35, 2.9, 3.4, 2.9, 28); CY(-3.6, 4.36, 7.75, 0.2, '#8b8984');
        for (i = 0; i < 4; i++) { C(-2.65 + i * 1.3, 3.55, 0.27, '#1c1614'); A(-2.65 + i * 1.3, 3.55, 0.24, 0, TAU, 0.07, BRASS); } CY(3.1, 2.2, 0.62, 0.42, IRON); E(3.72, 2.41, 0.07, 0.16, '#080506');
        g.save(); g.translate(2.62, 3.62); A(0, 0.25, 0.09, 0, TAU, 0.05, '#c9c2b4'); CX(-0.05, -0.4, 0.1, 0.6, '#c9c2b4'); A(0, -0.12, 0.3, PI + 0.3, TAU - 0.3, 0.09, '#c9c2b4'); g.restore();
      });
    }));
    for (i = 0; i < 4; i++) { C(-2.65 + i * 1.3, 3.55, 0.2, hot ? '#ff7a3a' : '#ffd98c'); C(-2.65 + i * 1.3, 3.55, 0.1, '#fff6d8'); glow(-2.65 + i * 1.3, 3.55, 0.6, 0.6, hot ? EMBER : GOLD, 0.6 + 0.15 * sin(T * 6 + i)); }
    R(-3.3, 2.12, 6.4, 0.05, hot ? '#ff4a2a' : '#ff9a3a'); glow(0, 2.1, 4, 0.4, hot ? RED : FIRE, 0.4);
    if (na === 'harpoon' || (b.atk && b.atk.id === 'harpoon' && b.aimT > 0) || sig > 0) glow(3.8, 2.4, 1.3, 1.0, RED, max(wu, 0.6 + 0.3 * sin(T * 20)));
    chainL(2.2, 4.3, 3.5, 3.6, 0.35, 1);
    leg(-2.6, walk, 0); leg(2.6, -walk, 0);
    // the heart
    var pulse = 0.9 + 0.1 * sin(T * (hot ? 9 : 4)), hc = W ? CYAN : EMBER;
    Q([-1.55, 4.9, -1.2, 5.6, -0.9, 6.1], 0.2, '#2b2a2e'); Q([-1.6, 5.7, -1.2, 6.4, -0.8, 7.0], 0.15, '#4b4a4d'); Q([-1.55, 4.95, -1.2, 5.65, -0.9, 6.15], 0.05, '#c9a35a');
    glow(cx, cy, 2.4 * pulse, 2.4 * pulse, hc, hot ? 1 : 0.6);
    put(bake('amh', [-0.95, -1.05, 0.95, 0.95], function () { layer(function () { PG([-0.8, -1.0, 0.8, -1.0, 0.6, -0.6, -0.6, -0.6], '#4b4a4d', 0.45); hazard(-0.7, -0.98, 1.4, 0.12); }); SP(0, 0, 0.74, '#c1401c'); for (i = 0; i < 7; i++) { var a = i * TAU / 7; Q([0, 0, cos(a) * 0.4, sin(a + 0.4) * 0.4, cos(a + 0.3) * 0.72, sin(a + 0.3) * 0.72], 0.04, '#ffb35a'); } }, { rim: 0.3 }), cx, cy, 0, 1);
    C(cx, cy, 0.4 * pulse, '#ff8a3a'); C(cx, cy, 0.22 * pulse, '#fff0b8');
    if (!hot) put(bake('amc', [-1.1, -1.0, 1.1, 1.05], function () { for (i = -2; i < 3; i++) Q([i * 0.3, -0.88, i * 0.44, 0, i * 0.2, 0.86], 0.1, '#5d5751'); Q([-0.9, -0.05, 0, -0.16, 0.9, -0.05], 0.12, '#6d6a68'); CY(-0.35, 0.8, 0.7, 0.16, BRASS); rv(-0.7, -0.08, 0.7, -0.08, 6, 0.035); }), cx, cy);
    else { for (i = -2; i < 3; i++) spike(cx + i * 0.32, cy - 0.85, i * 0.16, 0.42, 0.07, '#5d5751'); arcFx(cx, cy + 0.6, cx + 0.3, cy + 2.1, 0.04, GOLD, 1); arcFx(cx - 0.5, cy + 0.2, cx - 1.2, cy + 1.1, 0.035, GOLD, 7); if (ph >= 4) arcFx(cx + 0.6, cy, -0.8, cy + 1.6, 0.045, EMBER, 13); }
    if (b.coreT > 0 || (na === 'storm' && wu > 0)) glow(cx, cy, 3.4, 3.4, GOLD, 0.6 + 0.3 * sin(T * 30)); if (b.pulseT > 0 || na === 'pulse') { u = (T * 1.6) % 1; al(0.8 * (1 - u)); A(cx, cy, 0.9 + u * 2.6, 0, TAU, 0.1, CYAN); al(1); }
    // deck cannons
    var heat = na === 'broadside' ? wu : 0, kick = b.fireT > 0 ? 0.25 : 0;
    for (i = 0; i < 2; i++) { g.save(); g.translate(i ? -1.55 : 2.55, 0); g.scale(-1, 1); MIR = 1; cannonT(0, i ? 4.5 : 4.5, ST ? 0.24 : -0.35, i ? 0.7 : 0.85, heat, kick); MIR = -1; g.restore(); }
    put(bake('am2', [-1.3, 4.3, 1.95, 8.6], function () {      // the bridge tower
      layer(function () { CX(-0.62, 7.75, 0.5, 0.75, '#7a2c22'); CX(-0.68, 8.32, 0.62, 0.16, '#1c1614'); });
      layer(function () { plate([-1.05, 4.5, 1.65, 4.5, 1.5, 6.2, -0.95, 6.2], '#4a5058', 0.5, 5); seam([-1.0, 5.32, 1.56, 5.32]); rv(-0.9, 5.9, 1.42, 5.9, 12); rv(-0.95, 4.62, 1.55, 4.62, 13); RG(-0.55, 4.55, 0.62, 1.0, '#33383e'); C(-0.02, 5.05, 0.05, BRASS); [0.5, 1.1].forEach(function (q) { C(q, 5.62, 0.18, '#1c1614'); A(q, 5.62, 0.16, 0, TAU, 0.05, BRASS); C(q, 5.62, 0.11, '#ffd98c'); }); g.save(); g.translate(0.85, 4.98); star8(0, 0, 0.23, '#c9c2b4'); g.restore(); });
      layer(function () { plate([-1.08, 6.06, 1.72, 6.06, 1.84, 7.72, -0.95, 7.72], '#6d737a', 0.5, 9); P([-0.9, 6.24, 1.58, 6.24, 1.67, 7.56, -0.82, 7.56], '#0f171c'); PG([-0.82, 6.31, 1.5, 6.31, 1.59, 7.49, -0.75, 7.49], '#3d6a6e', 0.6); P([-0.2, 7.49, 1.0, 7.49, 1.3, 6.31, 0.1, 6.31], 'rgba(255,214,140,0.28)'); CY(-1.1, 7.66, 3.05, 0.24, '#8b8984'); CY(-1.25, 5.98, 3.2, 0.13, BRASS); });
    }));
    glow(0.4, 6.95, 1.5, 0.8, GOLD, 0.35); g.save(); g.beginPath(); g.rect(-0.86, 6.3, 2.5, 2.4); if (g.clip) g.clip(); g.translate(0.4, 6.22); g.scale(1.62, 1.62); g.translate(-0.42, -6.8);
    put(bake('amA', [-0.3, 6.6, 1.2, 8.05], function () {      // the Admiral at the window
      layer(function () { SG([0.0, 7.0, 0.42, 7.12, 0.86, 7.0, 0.98, 6.76, -0.12, 6.76], '#22304e', 0.5); [0.05, 0.8].forEach(function (q) { SP(q, 7.0, 0.11, BRASS); }); for (i = 0; i < 2; i++) { C(0.36, 6.84 + i * 0.12, 0.025, BRASS); C(0.52, 6.84 + i * 0.12, 0.025, BRASS); } });
    }), 0, 0, 0);
    var M = mood(b, V); nod(0.36, 7.04, ST ? -0.42 + sin(T * 2.3) * 0.05 : (M ? 0.06 : sin(T * 1.4) * 0.03), ST ? -0.08 : 0, function () {
    put(bake('amK' + M, [-0.3, 6.65, 1.15, 8.05], function () {
      layer(function () { face(0.42, 7.3, 0.26, { skin: '#e2ab80', beard: '#f2ecdf', brow: '#fff6e0', long: 1.6, m: M }); });
      layer(function () { SG([-0.08, 7.46, 0.12, 7.6, 0.4, 7.86, 0.72, 7.62, 0.98, 7.46, 0.42, 7.4], '#1c2238', 0.55); Q([-0.06, 7.47, 0.42, 7.44, 0.94, 7.47], 0.05, BRASS); star8(0.44, 7.62, 0.075, '#ffdf8a'); }, { sh: 0.03 });
    }), 0, 0, 0); if (M && !ST) glow(0.56, 7.36, 0.13, 0.1, hot ? RED : GOLD, 0.45); }, 1.16); g.restore();
    P([-0.66, 7.46, -0.34, 7.46, -0.1, 6.34, -0.42, 6.34], 'rgba(230,250,255,0.16)');
    put(dmgSp('am', D, [-3.5, 2, 4, 7.8], function (k) { hole(-2.15, 2.95, 0.95, 0.62, 3); crack([2.0, 4.3, 2.3, 3.8, 1.95, 3.3, 2.2, 2.8], k > 1); if (k > 1) { hole(1.1, 2.75, 0.9, 0.55, 7); hole(-0.4, 6.1, 0.6, 0.5, 9); crack([1.4, 7.4, 1.0, 7.1, 1.25, 6.85], 0); crack([1.2, 5.7, 0.8, 5.2, 1.2, 4.8], 1); } if (k > 2) { hole(3.1, 3.55, 0.8, 0.7, 12); hole(-0.6, 3.1, 0.9, 0.6, 14); crack([-3.3, 4.2, -3.0, 3.7, -3.3, 3.3], 1); crack([-0.8, 7.6, -0.5, 7.0, -0.8, 6.6], 1); } }));
    var rw = 1.15 * cos(T * 9); bar(0.7, 7.85, 0.7, 8.32, 0.1, '#8b8984'); al(0.85); P([0.7 - rw, 8.3, 0.7 + rw, 8.38, 0.7 + rw, 8.46, 0.7 - rw, 8.38], '#c9c2b4'); al(1); SP(0.7, 8.36, 0.09, BRASS);
    bar(1.4, 7.85, 1.4, 9.35, 0.07, '#2b2a2e'); cloth(1.38, 9.3, 1.15, 0.7, '#22304e', 1, D > 1 ? 1.2 : 0.4, function (r) { A(0, r * 0.75, r * 0.2, 0, TAU, r * 0.14, '#e6d6b4'); L([0, r * 0.55, 0, -r * 0.8], r * 0.2, '#e6d6b4'); A(0, -r * 0.1, r * 0.72, PI + 0.3, TAU - 0.3, r * 0.2, '#e6d6b4'); });
    glow(1.4, 9.4, 0.4, 0.4, RED, 0.5 + 0.5 * sin(T * 5));
    smoke(-0.37, 8.5, 1.0, 0.3, hot ? '#1c1618' : '#4a4648', 1.2);
    if (b.callT > 0) word('ALL\'ARREMBAGGIO!', 0.5, 9.9 + (1 - b.callT) * 0.4, 0.42, '#ffe9a8');
    if (D > 0) smoke(-2.1, 3.1, 0.9, 0.6, '#1c1618', 1); if (D > 1) { fire(1.1, 2.85, 0.24, 0.8, 4); fire(-0.4, 6.2, 0.18, 0.65, 6); sparks(1.0, 5.2, 0.2); } if (D > 2) { fire(3.1, 3.6, 0.28, 0.95, 8); fire(-0.6, 3.2, 0.26, 0.85, 9); smoke(3.1, 4.2, 1.0, 0.1, '#1c1618', 1); }
    if (W || CTR) weak(b, cx, cy, 0.34);
  }

  // ================================================================ WORLD 4
  // ---- Il Basilisco d'Assedio: a siege cannon in the shape of a dragon, driven by one giant spring
  function basilisco(b, V) {
    var ST = V.stun, D = V.D, wu = V.wu, na = V.na, i, a, w = -num(b.wheel, 0), spring = b.spring === undefined ? (ST ? 0 : 1) : clamp(num(b.spring, 1), 0, 1), fl = b.flameT > 0, shot = b.fireT > 0, sig = na === 'sig_fiammata' ? wu : 0, hot = V.ph >= 2;
    var rear = b.stompT > 0 ? sin(clamp(b.stompT / 0.9, 0, 1) * PI) * 0.12 : 0, ram = b.lz && !b.lz.done ? 1 : 0, jaw = ST ? 0.56 + sin(T * 1.6) * 0.05 : fl ? 0.62 : (shot ? 0.5 : (na && wu > 0 && na !== 'bram' ? 0.12 + wu * 0.4 : 0.1 + 0.05 * sin(T * 2))), nk = ST ? -0.24 + sin(T * 1.6) * 0.03 : (ram ? -0.1 : sin(T * 1.4) * 0.03 + sig * 0.12), rec = shot ? -0.35 * clamp(num(b.fireT, 0) / 0.4, 0, 1) : 0;
    g.scale(-1, 1); MIR = -1;                                  // local +x = towards the bike
    g.rotate(rear);
    var tx = -3.3, ty = 1.9, an = PI - 0.35;                   // tail: articulated plates in a slow whip
    for (i = 0; i < 8; i++) {
      an += (ST ? 0.16 : 0.03 + 0.09 * sin(T * 1.8 - i * 0.55)) - (i > 4 ? 0.22 : 0.02);
      put(bake('bat', [-0.35, -0.5, 0.6, 0.6], function () { PG([-0.14, -0.27, 0.44, -0.2, 0.44, 0.2, -0.14, 0.27], '#8c4a28', 0.5); PG([0.0, 0.2, 0.32, 0.17, 0.12, 0.48], '#c9802c', 0.5); L([0.36, -0.19, 0.36, 0.19], 0.05, BRASS); }), tx, ty, an, 1 - i * 0.085);
      tx += cos(an) * 0.36 * (1 - i * 0.07); ty += sin(an) * 0.36 * (1 - i * 0.07);
    }
    g.save(); g.translate(tx, ty); g.rotate(an); P([0, -0.1, 0.62, 0, 0, 0.1], '#e6d6b4'); P([0.05, 0, 0.1, 0.42, 0.3, 0.02], '#c9802c'); P([0.05, 0, 0.1, -0.42, 0.3, -0.02], '#c9802c'); g.restore();
    wheel(V, -2.5, 1.0, 0.95, w, '#6d3f22', 0, 'spoke'); wheel(V, 1.75, 1.0, 0.95, w + 1, '#6d3f22', 0, 'spoke');
    put(bake('ba1', [-4.0, 0.5, 3.2, 4.4], function () {
      layer(function () { bar(-3.6, 1.1, 2.9, 1.45, 0.42, '#6d4a2c'); for (i = 0; i < 6; i++) { a = i / 5; RG(-3.3 + a * 5.8, 0.94 + a * 0.32, 0.2, 0.5, IRON); rv(-3.2 + a * 5.8, 1.04 + a * 0.32, -3.2 + a * 5.8, 1.34 + a * 0.32, 2, 0.035); } CY(-2.75, 0.85, 0.5, 0.3, IRON); CY(1.5, 0.85, 0.5, 0.3, IRON); PG([-3.0, 1.2, -2.2, 1.25, -1.5, 2.2, -2.8, 2.3], '#5a3622', 0.4); });
      layer(function () {                                      // the barrel belly with copper scales
        var H = [-3.3, 1.7, -3.5, 2.5, -3.05, 3.25, -2.0, 3.6, -0.6, 3.55, 0.8, 3.25, 2.4, 2.95, 2.95, 2.5, 2.5, 1.75, 0.6, 1.4, -1.6, 1.3, -2.7, 1.4];
        SG(H, '#9a5128', 0.55);
        clipP(H, function () { for (var r = 5; r >= 0; r--) { var x = -3.6 - rnd(r) * 0.4, k = 0; while (x < 3) { var q = rnd(k * 7 + r * 31), hh = (0.36 + 0.34 * rnd(k * 3 + r * 17)) * (1.15 - r * 0.09), ww = (0.3 + 0.5 * q) * (1.1 - r * 0.06), y = 3.5 - r * 0.36 - (x > 0.6 ? (x - 0.6) * 0.14 : 0) + (rnd(k + r * 5) - 0.5) * 0.12, big = sin(x * 1.3 + r * 0.9), col = big > 0.72 ? '#7c6a62' : (big < -0.8 ? '#5a7c6c' : (q > 0.5 ? '#a5582c' : '#8c4a34'));
          if (rnd(k * 11 + r * 13) < 0.07) { SG([x, y + 0.1, x + ww, y + 0.06, x + ww * 0.9, y - hh * 0.8, x + ww * 0.3, y - hh * 0.7], '#1a0e18', 0.1); L([x + 0.05, y - 0.05, x + ww - 0.04, y - 0.12], 0.05, '#5c4a4a'); }      // a scale is gone: ribs in the dark
          else { S([x - 0.05, y + 0.1, x + ww + 0.05, y + 0.08, x + ww + 0.03, y - hh * 0.62 - 0.05, x + ww * 0.45, y - hh - 0.06, x - 0.04, y - hh * 0.55 - 0.05], 'rgba(24,8,16,0.6)'); SG([x, y + 0.12, x + ww, y + 0.1, x + ww * 0.98, y - hh * 0.6, x + ww * (0.35 + 0.3 * q), y - hh, x + 0.02, y - hh * 0.5], sh(col, (q - 0.5) * 0.3 - r * 0.05), 0.5); if (k % 3 === 0) C(x + ww * 0.5, y - hh * 0.2, 0.025, '#3a1c22'); if (k % 4 === 1) dab(x + ww * 0.45, y - hh * 0.72, 0.5, ww * 0.5, 0.02, 'rgba(255,214,150,0.55)'); }
          x += ww * 0.86; k++; } } streak(-3.4, 1.5, 6, 1.8, 26, 4, 'rgba(60,120,100,0.45)'); });
        [-2.55, -0.55, 1.35].forEach(function (x) { Q([x - 0.1, 1.42, x + 0.1, 2.4, x - 0.1, 3.5 - max(0, x) * 0.2], 0.24, '#6d5020'); Q([x - 0.1, 1.42, x + 0.1, 2.4, x - 0.1, 3.5 - max(0, x) * 0.2], 0.15, BRASS); });
      });
      layer(function () { for (i = 0; i < 8; i++) if (i !== 1) { a = -3.0 + i * 0.68; var sy = 3.3 - abs(i - 2.5) * 0.1, sl = [0.7, 0, 0.92, 0.5, 0.78, 0.34, 0.56, 0.3][i]; SG([a - 0.24, sy, a - 0.3, sy + sl * 0.45, a - 0.42 - sl * 0.12, sy + sl, a - 0.08, sy + sl * 0.62, a + 0.2, sy - 0.02], i === 3 ? '#7c6a62' : '#b0702e', 0.55); if (i === 5) L([a - 0.2, sy + 0.12, a + 0.14, sy + 0.1], 0.06, '#5c5260'); } });
      layer(function () { C(-0.9, 2.45, 0.7, '#4b3416'); A(-0.9, 2.45, 0.63, 0, TAU, 0.14, BRASS); C(-0.9, 2.45, 0.55, '#140c0c'); for (i = 0; i < 10; i++) { a = i * TAU / 10; C(-0.9 + cos(a) * 0.63, 2.45 + sin(a) * 0.63, 0.035, '#5c3f10'); } }, { sh: 0.05 });
    }));
    // window with the mainspring: tight when wound, loose when it has run down
    g.save(); g.translate(-0.9, 2.45); glow(0, 0, 0.9, 0.9, ST ? CYAN : EMBER, 0.35 + spring * 0.4);
    var sp = [], tn = TAU * (2.4 + spring * 2); for (i = 0; i <= 48; i++) { a = i / 48; var rr = 0.07 + 0.42 * a; sp.push(cos(a * tn + w * 0.4) * rr, sin(a * tn + w * 0.4) * rr); }
    for (i = 0; i < 46; i += 6) { a = (i + 3) / 48 * tn + w * 0.4; L(sp.slice(i * 2, i * 2 + (i === 18 || i === 36 ? 12 : 14)), 0.075, '#2c1a1c'); L(sp.slice(i * 2, i * 2 + (i === 18 || i === 36 ? 10 : 14)), 0.05, sin(a + 0.6) + cos(a) * 0.4 > 0.1 ? '#a07c48' : '#5e4434'); }      // dull brass, broken in two places, one side in the shade
    C(0, 0, 0.08, BRASS); P([-0.3, 0.42, 0.0, 0.5, -0.26, -0.2, -0.42, -0.02], 'rgba(230,250,255,0.14)'); g.restore();
    a = T * (0.3 + spring * 1.4); gear(-2.55, 2.05, 0.46, 12, '#b98a34', a, 5); gear(-1.92, 1.72, 0.3, 9, '#8b8984', -a * 1.35 + 0.2, 4); gear(0.55, 2.2, 0.36, 10, '#b98a34', -a, 5);
    put(dmgSp('ba', D, [-3.5, 1.3, 3, 3.6], function (k) { crack([0.2, 3.3, 0.5, 2.9, 0.2, 2.5, 0.5, 2.0], k > 1); hole(1.8, 2.3, 0.7, 0.55, 3); if (k > 1) { hole(-1.8, 2.75, 0.7, 0.55, 6); crack([-3.1, 3.1, -2.8, 2.7, -3.1, 2.3], 1); } if (k > 2) { hole(0.6, 2.7, 0.8, 0.6, 9); crack([2.4, 2.9, 2.2, 2.4, 2.5, 2.0], 1); crack([-1.4, 1.8, -1.0, 1.5], 1); } }));
    // the key on his back (weak point)
    var kr = ST ? -T * 7 : T * (0.4 + spring * 1.6);
    bar(-2.4, 3.3, -2.4, 3.85, 0.22, BRASS); g.save(); g.translate(-2.4, 3.95); g.scale(max(0.16, abs(cos(kr))), 1);
    put(bake('bak', [-1.05, -0.4, 1.05, 1.0], function () { layer(function () { A(-0.5, 0.3, 0.32, 0, TAU, 0.2, BRASS); A(0.5, 0.3, 0.32, 0, TAU, 0.2, BRASS); CX(-0.12, -0.35, 0.24, 0.75, BRASS); SP(0, 0.32, 0.2, BRASS); A(-0.5, 0.3, 0.32, 0.8, 2.6, 0.05, '#fff0b8'); A(0.5, 0.3, 0.32, 0.8, 2.6, 0.05, '#fff0b8'); }); })); g.restore();
    weak(b, -2.4, 3.9, 0.3);
    // neck = the gun barrel, and the dragon's head at the muzzle
    g.save(); g.translate(2.3, 2.5); g.rotate(nk); g.translate(rec, 0);
    put(bake('ban', [-0.7, -0.75, 2.1, 0.95], function () { for (i = 0; i < 4; i++) spike(-0.2 + i * 0.44, 0.5 - i * 0.04, -0.16, 0.38, 0.12, '#c9802c'); for (i = 0; i < 5; i++) CY(-0.5 + i * 0.44, -0.56 + i * 0.045, 0.46, 1.1 - i * 0.085, i % 2 ? '#8c4a28' : '#a5582c'); for (i = 0; i < 5; i++) CY(-0.54 + i * 0.44, -0.6 + i * 0.045, 0.1, 1.18 - i * 0.085, BRASS); }));
    g.translate(1.55, 0.05);
    if ((na && wu > 0) || fl || shot) glow(0.7, -0.05, 1.5, 1.2, FIRE, fl || shot ? 1 : wu);
    var jj = jaw * 0.75, ju = jaw * 0.42; P([-0.2, 0.12, 0.3, 0.1, 1.15 * cos(ju), 1.15 * sin(ju) + 0.02, 0.62, 0.0, 1.05 * cos(jj), -1.05 * sin(jj) - 0.06, 0.2, -0.26, -0.18, -0.18], '#1d0c18'); if (!ST && jaw > 0.2) { glow(0.28, -0.04, 0.62, 0.34, FIRE, 0.7 + 0.3 * wu); P([0.02, 0.05, 0.3, 0.07, 0.62, -0.03, 0.34, -0.13, 0.06, -0.12], '#e8682a'); P([0.08, 0.02, 0.28, 0.03, 0.46, -0.03, 0.28, -0.08], '#ffd890'); }
    g.save(); g.rotate(-jaw * 0.75); put(bake('baj', [-0.35, -0.75, 1.6, 0.2], function () { PG([-0.2, 0.02, 1.0, -0.08, 1.38, -0.1, 1.3, -0.3, 0.8, -0.5, 0.1, -0.56, -0.25, -0.3], '#8c4a28', 0.5); L([-0.1, -0.2, 1.2, -0.24], 0.05, BRASS); for (i = 0; i < 6; i++) spike(0.25 + i * 0.19, -0.06, 0.02, 0.22, 0.06); spike(0.4, -0.5, -0.12, -0.24, 0.07, '#c9802c'); rv(0, -0.34, 0.9, -0.36, 5, 0.028); })); g.restore();
    g.save(); g.rotate(jaw * 0.42); var bw = !ST && (wu > 0.25 || fl || shot || ram || b.st === 'atk'); put(bake('bah' + (ST ? 's' : (bw ? 'a' : '')), [-0.95, -0.3, 1.75, 1.35], function () {
      layer(function () { spike(-0.3, 0.6, -0.6, 0.6, 0.15, '#e6d6b4'); spike(-0.05, 0.66, -0.45, 0.62, 0.13, '#e6d6b4'); });
      layer(function () {
        SG([-0.4, 0.0, -0.45, 0.55, 0.0, 0.82, 0.5, 0.72, 0.9, 0.46, 1.35, 0.46, 1.6, 0.26, 1.52, 0.02, 0.9, 0.0, 0.2, -0.08], '#a5582c', 0.6); PG([0.12, 0.66, 0.56, 0.76, 0.86, 0.5, 0.5, 0.48], '#c9802c', 0.5); L([-0.3, 0.12, 0.7, 0.12, 1.5, 0.14], 0.05, BRASS); E(1.42, 0.36, 0.09, 0.06, '#120608'); A(1.42, 0.36, 0.09, 0, TAU, 0.03, BRASS);
        for (i = 0; i < 6; i++) spike(0.42 + i * 0.2, 0.03, 0.02, -0.24 + (i === 5 ? -0.08 : 0), 0.06); for (i = 0; i < 3; i++) for (var k = 0; k < 2; k++) A(-0.15 + i * 0.2 + k * 0.1, 0.3 + k * 0.17, 0.1, PI, TAU, 0.025, '#5a2a14'); E(0.42, 0.48, 0.18, 0.13, '#120608'); rv(-0.3, 0.02, 0.15, -0.02, 3, 0.028);
      });
      layer(function () { PG([-0.42, 0.44, -0.92, 0.42, -0.62, 0.18, -0.9, 0.0, -0.45, -0.05, -0.25, 0.15], '#c9802c', 0.5); });
    })); if (!ST) { glow(0.46, 0.47, 0.5, 0.4, bw || hot ? RED : '#ffc53a', 0.6 + 0.3 * wu); smoke(1.44, 0.4, 0.42, 0.2, fl ? '#6a5050' : '#a08c84', -1.6, 4); } else if (sin(T * 21) + sin(T * 6.7) > 1.15) glow(0.46, 0.42, 0.36, 0.22, '#ffc53a', 0.6); g.restore();
    if (fl && pict('boss/fj0')) { i = posMod(T * FX2, 4); glow(2.4, -0.4, 3.6, 2.2, FIRE, 0.7); g.save(); g.scale(-1, 1); g.rotate(0.17); al(0.9); flBlast(-0.25, 0, 5.4, 1.75, i + 2, i % 2); al(1); flBlast(-0.2, 0, 4.2, 1.15, i, !(i % 2)); g.restore(); }
    else if (fl) for (i = 0; i < 9; i++) { a = (T * 2.6 + i / 9) % 1; var fr = 0.2 + a * 0.75, fy = sin(T * 20 + i * 2) * 0.16 * a - a * a * 0.9; glow(0.6 + a * 4.4, fy, fr * 1.9, fr * 1.6, FIRE, 0.7 * (1 - a)); C(0.6 + a * 4.4, fy, fr * 0.6 * (1 - a * 0.5), a < 0.35 ? '#fff0b0' : (a < 0.7 ? '#ff9a2e' : '#c8401a')); }
    if (shot) { g.save(); g.scale(-1, 1); jet(-0.6, 0, 1.8, 0.4, 2); g.restore(); puff(1.4, 0.3, 0.7, 0.8, '#b8b0a4'); }
    g.restore();
    wheel(V, -1.35, 0.85, 0.85, w + 2, '#8a5a30', 0, 'spoke'); wheel(V, 0.55, 0.85, 0.85, w + 3, '#8a5a30', 0, 'spoke');
    if (ram || (na === 'bram' && wu > 0)) { al(0.5 * max(ram, wu)); for (i = 0; i < 4; i++) R(-5.2 - ((T * 9 + i) % 1.6), 0.6 + i * 0.7, 1.2, 0.05, '#ffe9d0'); al(1); }
    if (ST) { steam(-0.9, 2.5, 0.5, 1.6, 1.0, 0.8); steam(-2.4, 4.3, -0.4, 1.2, 0.8, 0.7); }
    if (D > 0) smoke(1.0, 3.1, 0.8, 0.4, '#5a464c', 0.8); if (D > 1) { fire(-1.8, 2.9, 0.22, 0.8, 3); sparks(-0.4, 2.0, 0.2); } if (D > 2) { fire(0.6, 2.85, 0.28, 0.95, 5); fire(1.8, 2.4, 0.2, 0.7, 8); }
  }
  // ---- Nonna 3000: the kitchen robot of the future, a failed copy of a grandmother. Hunched, one shoulder is a pressure cooker, a stove pipe grows from her hump
  function noArm(x0, y0, x1, y1, x2, y2, k) {                   // worn ribbed hose, an elbow made of a pan lid; k = thickness
    var a = [[x0, y0, x1, y1], [x1, y1, x2, y2]], q, j;
    for (j = 0; j < 2; j++) { q = a[j]; var l = sqrt((q[2] - q[0]) * (q[2] - q[0]) + (q[3] - q[1]) * (q[3] - q[1])); put(bake('nos', [-0.1, -0.3, 1.1, 0.3], function () { var i; CY(-0.02, -0.17, 1.04, 0.34, '#4c4650'); for (i = 0; i < 6; i++) { SG([0.01 + i * 0.175, -0.2, 0.0 + i * 0.175, 0.2, 0.07 + i * 0.175, 0.235, 0.14 + i * 0.175, 0.2, 0.15 + i * 0.175, -0.2, 0.08 + i * 0.175, -0.235], i === 2 ? '#96633c' : '#8b8484', 0.5); L([0.05 + i * 0.175, 0.17, 0.11 + i * 0.175, 0.17], 0.03, '#e8d8b4'); } }), q[0], q[1], atan2(q[3] - q[1], q[2] - q[0]), max(0.1, l), k * (j ? 0.85 : 1)); }
    put(bake('noe', [-0.42, -0.42, 0.42, 0.42], function () { SG([-0.33, 0.02, -0.22, 0.27, 0.06, 0.33, 0.3, 0.2, 0.33, -0.1, 0.12, -0.32, -0.16, -0.3], '#a8742e', 0.55); A(0, 0, 0.2, 0.4, 5.2, 0.03, '#5e3a24'); SG([-0.09, 0, 0, 0.09, 0.09, 0, 0, -0.09], '#4a3040', 0.4); dab(-0.14, 0.17, 0.7, 0.2, 0.035, '#ffe6a8'); }), x1, y1, 0, 0.8 * k + 0.15);
  }
  function noHead(st) {                                         // only seen until the painted head has arrived
    var i, ang = st === 'a', out = st === 's', dy = st ? -0.2 : 0;
    layer(function () { CX(-0.07, -0.3, 0.42, 0.75, '#6f6670'); SG([0.4, 1.2, 0.5, 1.75, 0.8, 1.9, 1.1, 1.6, 1.0, 1.25], '#8a848a', 0.5); bar(0.1, 1.98, 1.1, 1.2, 0.07, '#a86c40'); });
    layer(function () { SG([-0.65, 0.3 + dy, -0.2, 0.24 + dy, 0.3, 0.4, 0.52, 0.6, 0.45, 0.2, 0.1, -0.1 + dy, -0.5, -0.18 + dy, -0.7, 0 + dy], '#c4a981', 0.5); });
    layer(function () { SG([-0.64, 1.0, -0.55, 1.5, 0, 1.68, 0.55, 1.45, 0.75, 1.0, 0.6, 0.5, 0.2, 0.3, -0.35, 0.34, -0.6, 0.55], '#c4a981', 0.5); SG([-0.7, 1.25, -0.5, 1.7, 0.2, 1.85, 0.75, 1.5, 0.85, 0.8, 0.7, 0.6, 0.6, 1.2, 0.2, 1.5, -0.4, 1.45], '#a8326a', 0.5); SG([-0.48, 1.1, -0.36, 0.7, -0.5, 0.56, -0.95, 0.5, -0.98, 0.64, -0.7, 0.72], '#a85c34', 0.5); P([-0.55, 0.36, 0.2, 0.42, 0.1, 0.3, -0.5, 0.3], st ? '#1e0c1c' : '#a83a4c'); });
    layer(function () { [[-0.55, 0.15], [-0.05, 0.24]].forEach(function (q) { C(q[0], 0.99, q[1], '#a8742e'); C(q[0], 0.99, q[1] * 0.78, '#1a1020'); if (!out) C(q[0], 0.98, q[1] * 0.4, ang ? '#ffb070' : '#d8ffc0'); }); });
  }
  function nonna3000(b, V) {
    var ST = V.stun, D = V.D, wu = V.wu, na = V.na, i, a, s, beam = b.beamT > 0, pin = b.pinT > 0 ? clamp(b.pinT / 0.6, 0, 1) : 0, thr = b.throwT > 0 ? clamp(b.throwT / 0.45, 0, 1) : 0, call = b.callT > 0, mad = V.ph >= 3, hum = ST ? 0 : sin(T * 9) * 0.012, cr = ST ? 0.22 : 0, w = -num(b.x, 0) * 2.4;
    var sig = na === 'sig_mattarello' ? wu : 0, pinWu = max(sig, /pin|matt/.test(na || '') ? wu : 0), beamWu = /beam|oven|laser/.test(na || '') ? wu : 0, thrWu = na && !pinWu && !beamWu ? wu : 0, hot = beam ? 1 : beamWu;
    for (i = 0; i < 4; i++) wheel(V, -1.65 + i * 1.1, 0.32, 0.32, w + i, '#a8a49c', 0);
    put(bake('no0', [-2.4, 0.3, 2.4, 2.0], function () { layer(function () {      // base: a stove on castors
      plate([-2.05, 0.5, 2.05, 0.5, 1.8, 1.55, -1.8, 1.55], '#5fa8a0', 0.5, 3); CY(-2.15, 0.42, 4.3, 0.2, '#c9c4b8'); hazard(-0.6, 0.66, 1.2, 0.14); for (i = 0; i < 5; i++) if (i !== 2) { a = -1.4 + i * 0.7; SP(a, 1.12, 0.17, '#e6e0d0'); L([a, 1.12, a + 0.06, 1.26], 0.045, '#c1382a'); } CY(-1.9, 1.48, 3.8, 0.16, '#c9c4b8'); rv(-1.75, 0.8, -1.75, 1.3, 3, 0.03); rv(1.75, 0.8, 1.75, 1.3, 3, 0.03);
    }); }));
    g.save(); g.translate(0, -cr + hum);
    // rolling-pin hand: rests on the right, rises high for the wind-up, lands at x -3.2 on the ground
    var hit = pin > 0 ? 1 - pin : 0, hx = 2.75, hy = 3.2, hr = 1.15;
    if (pin > 0) { hx = lerp(0.8, -1.5, min(1, hit * 2.5)); hy = lerp(6.9, 1.6, min(1, hit * 2.5)); hr = lerp(2.0, 3.62, min(1, hit * 2.5)); }
    else if (pinWu > 0) { hx = lerp(2.75, 1.5, pinWu); hy = lerp(3.2, 7.1, pinWu); hr = lerp(1.15, 1.75, pinWu) + sin(T * 26) * 0.03 * pinWu; }
    if (ST) { hx = 2.8; hy = 2.3; hr = -0.9; }
    function pinDraw() {
      g.save(); g.translate(hx, hy); g.rotate(hr); if (sig > 0) glow(1.1, 0, 2.0, 1.2, GOLD, sig);
      put(bake('nop', [-0.5, -0.4, 2.7, 0.4], function () { CY(-0.35, -0.1, 0.5, 0.2, '#c1382a'); CY(0.15, -0.27, 1.85, 0.54, '#c99a62'); CY(2.0, -0.1, 0.5, 0.2, '#c1382a'); for (i = 0; i < 5; i++) L([0.25 + i * 0.1, 0.12 - i * 0.08, 1.9 - i * 0.12, 0.14 - i * 0.08], 0.014, 'rgba(80,40,14,0.5)'); chips(0.2, -0.25, 1.7, 0.5, 12, 3, 'rgba(250,244,230,0.6)'); CY(0.15, -0.28, 0.09, 0.56, '#8b8984'); CY(1.91, -0.28, 0.09, 0.56, '#8b8984'); }), 0, 0);
      put(bake('nof', [-0.4, -0.4, 0.4, 0.4], function () { SG([-0.3, -0.12, -0.27, 0.16, -0.08, 0.29, 0.2, 0.26, 0.3, 0.06, 0.24, -0.2, -0.02, -0.3], '#8b8484', 0.55); for (i = 0; i < 4; i++) { SG([-0.22 + i * 0.13, -0.24, -0.25 + i * 0.13, 0.12, -0.19 + i * 0.13, 0.24, -0.12 + i * 0.13, 0.12, -0.11 + i * 0.13, -0.22], i % 2 ? '#a0968e' : '#7c747a', 0.5); C(-0.18 + i * 0.13, 0.02, 0.022, '#3a2c3a'); } SG([-0.32, -0.05, -0.12, 0.05, 0.14, -0.02, 0.1, -0.13, -0.2, -0.16], '#b0a498', 0.5); }), 0, 0); g.restore();
    }
    var front = pin > 0 || pinWu > 0; if (!front) { noArm(1.75, 4.7, 2.62, 4.15, hx, hy, 1.35); pinDraw(); }
    if (!ST) smoke(1.42, 6.85, 0.75, 0.3, mad ? '#7a5a5c' : '#a08a86', -1.2, 5);
    put(bake('no1' + (mad ? 'm' : ''), [-2.3, 1.3, 2.4, 6.95], function () {      // enamel boiler: belly forward, hump at the back
      var x, y, en = mad ? '#b0705a' : '#cdb78f';
      layer(function () { CX(1.12, 5.0, 0.46, 1.6, '#5c525c'); CY(1.02, 5.7, 0.66, 0.12, '#8a5a38'); SG([0.98, 6.55, 1.0, 6.75, 1.38, 6.88, 1.74, 6.72, 1.72, 6.55, 1.36, 6.6], '#6f6670', 0.5); streak(1.12, 5.2, 0.46, 1.3, 7, 3); });      // stove pipe with a dented cap
      layer(function () { var H = [-1.62, 1.5, 1.9, 1.5, 2.12, 2.6, 2.1, 3.9, 1.82, 4.9, 1.2, 5.45, 0.4, 5.5, -0.3, 5.2, -1.05, 4.75, -1.68, 4.0, -2.02, 3.0, -1.95, 2.1]; SG(H, en, 0.5);
        clipP(H, function () { SG([-2.1, 1.3, 2.2, 1.3, 2.2, 1.9, 0.8, 1.8, -0.8, 1.95, -2.1, 1.85], '#4f8a82', 0.4); SG([0.5, 5.6, 1.9, 5.4, 2.3, 3.4, 1.8, 3.2, 1.5, 4.4, 0.8, 5.1], sh(en, -0.22), 0.4); chips(-1.9, 1.7, 3.8, 3.4, 26, 4, 'rgba(90,60,40,0.45)'); streak(-1.8, 1.8, 3.8, 3.2, 16, 7); for (i = 0; i < 5; i++) L([-1.95 + i * 0.05, 2.0 + i * 0.5, -1.72 + i * 0.09, 2.2 + i * 0.5], 0.05, 'rgba(255,236,190,0.5)'); });
        CY(-1.7, 1.42, 3.7, 0.17, '#8b8484'); rv(-1.5, 1.72, 1.7, 1.72, 13, 0.03); seam([0.62, 5.35, 1.35, 4.2, 1.5, 2.9, 1.42, 1.7]); });
      layer(function () { P([-0.95, 1.95, 0.98, 1.95, 1.0, 3.44, -0.98, 3.4], '#33363a'); RG(-0.95, 1.98, 1.9, 1.42, '#6d6870', 0.45); R(-0.74, 2.14, 1.48, 1.08, '#0d0708'); L([-0.74, 2.14, 0.74, 2.14, 0.74, 3.22, -0.74, 3.22, -0.74, 2.14], 0.07, '#a89c98'); CY(-0.8, 3.42, 1.55, 0.13, '#c9a45c'); SP(1.36, 2.98, 0.17, BRASS); SP(1.4, 2.52, 0.13, BRASS); L([1.36, 2.98, 1.44, 3.1], 0.04, '#2b1a14'); C(-1.42, 2.7, 0.24, '#1c1614'); A(-1.42, 2.7, 0.22, 0, TAU, 0.06, BRASS); C(-1.42, 2.7, 0.16, '#efe0b8'); L([-1.42, 2.7, -1.34, 2.82], 0.03, '#c1382a'); rv(-0.88, 2.05, -0.88, 3.3, 4, 0.03); rv(0.88, 2.05, 0.88, 3.3, 4, 0.03); });
      layer(function () {                                       // apron: a torn cloth, singed at the hem
        SG([-1.25, 4.62, -0.7, 4.5, 0, 4.42, 0.75, 4.62, 1.2, 4.3, 1.3, 3.86, 0.95, 3.62, 0.62, 3.78, 0.3, 3.55, -0.05, 3.72, -0.42, 3.5, -0.75, 3.74, -1.15, 3.55, -1.5, 3.8, -1.5, 4.25], '#46527a', 0.5);
        for (i = 0; i < 5; i++) L([-1.1 + i * 0.5, 4.4, -1.2 + i * 0.55, 3.8], 0.05, i % 2 ? 'rgba(40,10,30,0.4)' : 'rgba(255,190,150,0.35)'); for (i = 0; i < 9; i++) dab(-1.35 + i * 0.32, 3.72 + (i % 2) * 0.05, 0.3, 0.26, 0.05, '#3a1c22');
        RG(0.1, 3.86, 0.62, 0.42, '#5c6a92', 0.4); L([0.1, 4.28, 0.72, 4.28], 0.04, '#e0b27a'); bar(0.26, 4.2, 0.2, 4.72, 0.06, '#a89c98'); SP(0.19, 4.78, 0.1, '#a89c98'); bar(0.5, 4.2, 0.58, 4.62, 0.05, '#a86c40'); });
      layer(function () {                                       // knitted shawl over the hump, knotted in front
        var W = [-1.0, 4.62, -0.35, 5.16, 0.35, 5.52, 1.2, 5.5, 1.75, 5.05, 1.5, 4.7, 0.9, 5.02, 0.2, 4.95, -0.35, 4.66, -0.82, 4.36]; SG(W, '#9a2f66', 0.5); clipP(W, function () { for (i = 0; i < 7; i++) Q([-1.0 + i * 0.36, 4.3, -0.62 + i * 0.36, 4.95, -0.4 + i * 0.36, 5.6], 0.05, i % 2 ? '#5e1c4a' : '#d8708e'); });
        SG([-1.02, 4.72, -0.72, 4.76, -0.66, 4.5, -0.94, 4.36], '#c04a7c', 0.5); SG([-0.98, 4.46, -0.76, 4.4, -0.95, 3.86, -1.2, 3.9], '#9a2f66', 0.5); SG([-0.8, 4.44, -0.62, 4.36, -0.5, 3.98, -0.72, 3.94], '#7a2458', 0.5); for (i = 0; i < 7; i++) dab(1.02 + i * 0.1, 4.8 - (i % 2) * 0.06 + i * 0.03, -1.2, 0.3, 0.035, i % 2 ? '#d8708e' : '#6c1f52'); });
    }));
    put(bake('noc', [-0.85, -0.65, 0.85, 0.95], function () {      // the big shoulder: a pressure cooker, lid clamped, valve on top
      layer(function () { SG([-0.62, -0.3, -0.7, 0.12, -0.56, 0.42, 0.56, 0.42, 0.7, 0.12, 0.6, -0.32, 0.2, -0.52, -0.25, -0.52], '#4f8a82', 0.55); CY(-0.7, 0.36, 1.4, 0.14, '#8b8484'); chips(-0.5, -0.4, 1, 0.7, 9, 5); });
      layer(function () { SG([-0.62, 0.5, -0.4, 0.7, 0, 0.78, 0.42, 0.7, 0.62, 0.5], '#8b8484', 0.5); CX(-0.07, 0.74, 0.14, 0.16, BRASS); bar(-0.62, 0.3, -0.72, 0.62, 0.09, '#5c525c'); bar(0.62, 0.3, 0.72, 0.62, 0.09, '#5c525c'); C(0.12, -0.02, 0.17, '#1c1614'); C(0.12, -0.02, 0.13, '#efe0b8'); L([0.12, -0.02, 0.2, 0.07], 0.025, '#c1382a'); });
    }), 1.72, 4.75, ST ? 0.14 : 0.04 * sin(T * 1.7)); if (!ST) steam(1.72, 5.65, mad ? 0.5 : 0.25, mad ? 0.9 : 0.5, 0.4, mad ? 0.8 : 0.45);
    put(bake('no9', [-0.42, -0.42, 0.42, 0.42], function () { SG([-0.32, -0.06, -0.24, 0.24, 0.04, 0.32, 0.28, 0.18, 0.31, -0.12, 0.08, -0.31, -0.2, -0.28], '#a89c98', 0.55); rv(-0.2, 0.0, 0.2, 0.0, 3, 0.03); }), -1.42, 4.35);
    var oc = ST ? CYAN : (mad || hot ? '#ff5a2a' : FIRE);      // oven fire
    glow(0, 2.68, 1.3 + hot, 1.0 + hot * 0.8, oc, 0.55 + 0.35 * hot + 0.1 * sin(T * 8)); if (!ST) { fire(-0.4, 2.16, 0.2, 0.55 + hot * 0.3, 1); fire(0.05, 2.16, 0.24, 0.7 + hot * 0.3, 2); fire(0.45, 2.16, 0.18, 0.5 + hot * 0.3, 3); } for (i = 0; i < 6; i++) L([-0.7, 2.3 + i * 0.16, 0.7, 2.3 + i * 0.16], 0.025, '#5d5751');
    if (hot > 0) { glow(-1.3, 2.7, 1.6, 0.9, RED, hot); if (!beam) for (i = 0; i < 6; i++) { a = (T * 1.5 + i / 6) % 1; al((1 - a * 0.3) * hot); C(-1.3 + cos(i * 1.05) * (1 - a) * 1.8, 2.7 + sin(i * 1.05) * (1 - a) * 1.3, 0.06, '#ffd08a'); } al(1); }
    put(dmgSp('no', D, [-1.9, 0.6, 1.9, 5.2], function (k) { crack([1.2, 4.9, 1.0, 4.4, 1.3, 4.0], k > 1); hole(-1.45, 3.5, 0.55, 0.5, 3); if (k > 1) { hole(1.4, 1.9, 0.6, 0.5, 6); crack([-1.6, 2.3, -1.2, 2.0, -1.5, 1.7], 1); } if (k > 2) { hole(0.9, 4.45, 0.75, 0.6, 9); crack([-0.9, 5.0, -0.6, 4.5, -0.9, 4.1], 1); hole(1.35, 3.0, 0.55, 0.42, 11); } }));
    // the head leans forward from the hump; three painted faces: sweet, furious, switched off
    var ang = !ST && (wu > 0.25 || thr > 0 || pin > 0 || beam || b.st === 'atk'), hs = ST ? 's' : (ang ? 'a' : ''), hr2 = ST ? 0.36 + sin(T * 1.4) * 0.05 : sin(T * 1.7) * 0.045 + (ang ? 0.08 - wu * 0.14 : 0), hy2 = ST ? 4.62 : 5.1;
    g.save(); g.translate(-0.62, hy2); g.rotate(hr2); put(bake('noH' + hs, [-1.35, -0.35, 1.25, 2.0], function () { noHead(hs); }, { light: 0.5 }), 0, 0);
    if (!ST) { a = ang ? RED : '#9dff8a'; glow(-0.55, 0.98, 0.42, 0.36, a, 0.55); glow(-0.04, 0.98, 0.62, 0.5, a, 0.6); if (ang) glow(-0.35, 0.36, 0.8, 0.4, FIRE, 0.45 + 0.2 * sin(T * 11)); }
    else if (sin(T * 23) + sin(T * 7.3) > 1.1) glow(-0.55, 0.96, 0.32, 0.26, '#9dff8a', 0.5);      // the last flicker of one lamp
    if (D > 1) steam(0.55, 0.8, 0.9, 0.6, 0.45, 0.6); g.restore();
    // throwing arm on the bike's side: a tray of dumplings, or the dinner bell
    var tx = lerp(-2.6, -1.9, thrWu), ty = lerp(3.8 + sin(T * 2) * 0.08, 6.3, thrWu);
    if (thr > 0) { tx = lerp(-2.0, -3.0, 1 - thr); ty = lerp(6.2, 4.6, 1 - thr); } if (call) { tx = -2.1; ty = 6.6 + sin(T * 20) * 0.08; } if (ST) { tx = -2.3; ty = 2.3; }
    noArm(-1.42, 4.35, ST ? -2.05 : lerp(-2.2, -2.75, thrWu), ST ? 3.5 : min(ty, 5.2) * 0.4 + 2.2, tx, ty, 0.82);
    put(bake('nom', [-0.55, -0.4, 0.5, 0.45], function () { SG([-0.42, 0.02, -0.4, 0.2, -0.1, 0.24, 0.22, 0.2, 0.36, 0.0, 0.3, -0.24, 0.0, -0.3, -0.3, -0.2], '#a8326a', 0.55); SG([0.1, 0.12, 0.2, 0.36, 0.34, 0.36, 0.34, 0.1, 0.24, 0.0], '#c04a7c', 0.5); for (i = 0; i < 4; i++) L([-0.32 + i * 0.16, -0.22, -0.26 + i * 0.16, 0.2], 0.022, 'rgba(255,200,190,0.45)'); L([-0.4, -0.02, 0.32, -0.06], 0.022, 'rgba(255,200,190,0.45)'); SG([0.24, -0.26, 0.4, -0.2, 0.44, 0.02, 0.32, 0.08, 0.22, -0.06], '#e0c79a', 0.4); }), tx, ty, ST ? 1.3 : 0.05);      // quilted oven mitt
    if (call) { bar(tx, ty, tx, ty + 0.4, 0.08, WOOD); E(tx, ty + 0.55, 0.28, 0.16, BRASS); for (i = 0; i < 2; i++) A(tx, ty + 0.55, 0.45 + i * 0.2, 0.4, 1.4, 0.05, '#ffe9a8'); }
    else if (!ST && !thr) { put(bake('nod', [-0.5, -0.2, 0.5, 0.7], function () { SG([-0.4, 0.05, -0.2, 0.38, 0, 0.5, 0.2, 0.38, 0.4, 0.05, 0, -0.08], '#efe0b8', 0.45); for (i = -2; i < 3; i++) Q([i * 0.13, 0.04, i * 0.08, 0.26, 0, 0.46], 0.025, '#a88a58'); SP(0, 0.48, 0.07, '#efe0b8'); }), tx, ty + 0.14); if (thrWu > 0) glow(tx, ty + 0.35, 1.0, 1.0, FIRE, thrWu); steam(tx, ty + 0.5, 0.2, 0.8, 0.4, 0.5); }
    if (front) { noArm(1.75, 4.7, pin > 0 ? lerp(1.9, -0.6, min(1, hit * 2.5)) : lerp(2.5, 2.3, pinWu), pin > 0 ? lerp(6.0, 3.6, min(1, hit * 2.5)) : lerp(4.2, 5.8, pinWu), hx, hy, 1.35); pinDraw(); }
    if (D > 0) smoke(-1.45, 3.6, 0.6, 0.2, '#5a464c', 0.8); if (D > 1) { fire(1.4, 1.95, 0.2, 0.7, 3); sparks(1.2, 4.3, 0.2); } if (D > 2) { fire(1.6, 3.12, 0.18, 0.62, 5); sparks(-1.3, 2.2, 0.6); }
    if (isWeak(b) || CTR) weak(b, 0, 2.7, 0.42);
    g.restore();
  }

  // ---- L'Orologiaio: the final boss. A thin clockmaker who has grown into a cathedral clock.
  function oroHand(k, len, w, c) { return bake('orh' + k, [-0.45, 1.2, 0.45, len + 0.15], function () { layer(function () {      // the blade starts at the inner ring and rides on a small carriage
      var i, a = 1.52; PG([-w * 0.5, a, w * 0.5, a, w * 0.42, lerp(a, len, 0.35), w * 1.05, lerp(a, len, 0.55), w * 0.3, lerp(a, len, 0.9), 0, len, -w * 0.4, lerp(a, len, 0.86), -w * 0.9, lerp(a, len, 0.55), -w * 0.42, lerp(a, len, 0.35)], c, 0.6);
      dab(-0.02, lerp(a, len, 0.55), PI / 2, (len - a) * 0.9, 0.03, '#fff4d6'); for (i = 0; i < 14; i++) dab((rnd(i) - 0.5) * w, lerp(a, len, rnd(i * 3)), PI / 2 + (rnd(i * 5) - 0.5), 0.16, 0.012, i % 2 ? sh(c, -0.6) : '#c98a4a');
      PG([-0.3, a - 0.16, 0.3, a - 0.16, 0.24, a + 0.12, -0.24, a + 0.12], BRASS, 0.55); SP(-0.17, a - 0.02, 0.065, '#8b8984'); SP(0.17, a - 0.02, 0.065, '#8b8984'); }, { sh: 0.03 }); }); }
  function oroFace(dazed) {                                         // gaunt porcelain mask of an old man: high cheekbones, hawk nose, monocle, waxed moustache
    var i, H = [-0.92, 0.8, -0.6, 1.2, 0, 1.36, 0.62, 1.2, 0.96, 0.74, 0.9, 0.16, 0.74, -0.3, 0.52, -0.86, 0.16, -1.36, -0.14, -1.36, -0.5, -0.88, -0.74, -0.3, -0.92, 0.18];
    SG(H, '#ecdcb8', 0.45);
    clipS(H, function () {
      P([-0.7, 0.72, -0.3, 1.16, 0.2, 1.24, 0.1, 0.86, -0.3, 0.72], '#f4e6c2'); P([0.4, 1.2, 0.98, 0.8, 0.98, 0.3, 0.72, 0.62, 0.5, 0.8], '#a4826e');            // forehead, temple
      SG([-0.9, 0.2, -0.62, 0.0, -0.5, -0.42, -0.42, -0.94, -0.62, -0.86, -0.92, -0.2], '#8a6460', 0.3); SG([0.84, 0.06, 0.52, -0.06, 0.36, -0.44, 0.34, -0.9, 0.6, -0.86, 0.92, -0.2], '#5c3f56', 0.3);      // hollow cheeks
      P([-0.82, 0.12, -0.42, 0.02, -0.24, -0.1, -0.5, -0.1, -0.76, -0.02], '#fbeecb'); P([0.26, 0.0, 0.8, 0.06, 0.66, -0.12, 0.4, -0.16], '#d0ae88');        // cheekbones
      SG([-0.82, 0.44, -0.5, 0.52, -0.16, 0.4, -0.13, 0.14, -0.36, 0.06, -0.7, 0.14], '#4a2c44', 0.4); SG([0.12, 0.42, 0.46, 0.58, 0.84, 0.46, 0.8, 0.12, 0.44, 0.0, 0.16, 0.1], '#34203c', 0.4);      // sockets
      for (i = 0; i < 90; i++) dab(-0.85 + rnd(i) * 1.7, -1.2 + rnd(i * 3) * 2.4, 1.2 + (rnd(i * 7) - 0.5) * 1.2, 0.12 + rnd(i * 5) * 0.2, 0.012, ['rgba(255,244,212,0.6)', 'rgba(122,78,70,0.45)', 'rgba(210,160,110,0.5)'][i % 3]);
    });
    S([-0.66, 0.3, -0.46, 0.41, -0.22, 0.27, -0.42, 0.18], '#f0dcb8'); if (dazed) { C(-0.42, 0.37, 0.07, '#8a7ab8'); SG([-0.7, 0.3, -0.46, 0.46, -0.18, 0.3, -0.42, 0.27], '#c8a888', 0.4); dab(-0.44, 0.275, -0.04, 0.5, 0.03, '#1c0c1c'); } else dab(-0.44, 0.39, 0.0, 0.54, 0.045, '#1c0c1c'); dab(-0.42, 0.17, 0.05, 0.42, 0.016, '#7a4a4a');      // left eye: heavy lid
    for (i = 0; i < 4; i++) { dab(-0.44, 0.08 - i * 0.05, -0.15 + i * 0.03, 0.36 - i * 0.05, 0.012, i % 2 ? '#f4dcb0' : '#6a4048'); dab(-0.76 + i * 0.02, 0.36 - i * 0.07, 2.8 + i * 0.25, 0.16, 0.012, '#6a4048'); dab(-0.1 + i * 0.02, 0.98 + i * 0.07, 0.1 - i * 0.05, 0.85, 0.014, i % 2 ? '#fff2cc' : '#8a5c50'); }
    P([-0.1, 0.5, 0.06, 0.52, 0.09, 0.1, 0.02, -0.34, -0.2, -0.38, -0.26, -0.26, -0.14, 0.06], '#f8e8c0'); P([0.06, 0.52, 0.14, 0.3, 0.14, 0.02, 0.26, -0.26, 0.14, -0.4, 0.0, -0.36, 0.05, 0.1], '#8a5e58'); S([-0.2, -0.36, -0.06, -0.33, 0.12, -0.38, 0.0, -0.45], '#3a1c2c'); dab(-0.08, 0.05, 1.45, 0.6, 0.02, '#ffffff');      // hawk nose
    if (dazed) { SG([-0.34, -0.66, -0.06, -0.6, 0.36, -0.58, 0.26, -0.98, 0.0, -1.1, -0.24, -0.98], '#2a0f1c', 0.4); SG([-0.14, -0.96, 0.04, -0.88, 0.18, -0.94, 0.02, -1.04], '#8a3a3a', 0.4); } else S([-0.36, -0.68, -0.1, -0.62, 0.1, -0.64, 0.42, -0.5, 0.14, -0.76, -0.12, -0.78], '#2a0f1c');
    for (i = 0; i < 7; i++) PG([-0.26 + i * 0.08, -0.66, -0.2 + i * 0.08, -0.65, -0.205 + i * 0.08, -0.735, -0.255 + i * 0.08, -0.735], i === 3 ? BRASS : '#e8d8ac', 0.3); if (!dazed) dab(0.0, -0.8, 0.12, 0.6, 0.03, '#b07a66'); dab(0.02, -0.87, 0.1, 0.36, 0.02, '#6a3c44');      // crooked smile, one brass tooth
    for (i = 0; i < 16; i++) { var u = i / 15; dab(-0.1 - u * 0.42, -0.5 + u * u * 0.22 - (i % 3) * 0.015, 3.3 - u * 0.95, 0.34, 0.022, ['#fff4da', '#cfc2b0', '#8a7a80'][i % 3]); dab(0.1 + u * 0.44, -0.48 + u * u * 0.3 - (i % 3) * 0.015, -0.12 + u * 1.0, 0.36, 0.022, ['#e8dcc6', '#a89a98', '#6a5868'][i % 3]); }      // waxed moustache
    for (i = 0; i < 12; i++) dab((i - 5.5) * 0.03, -1.18 - (i % 3) * 0.05, -PI / 2 + (i - 5.5) * 0.05, 0.5, 0.02, ['#fff4da', '#b8aaa2', '#786878'][i % 3]);      // goatee
    for (i = 0; i < 15; i++) { u = i / 14; dab(-0.8 + u * 0.66, 0.64 - u * 0.2 + sin(u * 3) * 0.07, 0.75 - u * 1.2, 0.26, 0.036, ['#5a4450', '#d8ccb8', '#2a1626'][i % 3]); dab(0.16 + u * 0.72, 0.56 + u * 0.22 + sin(u * 3) * 0.08, 0.9 - u * 0.9, 0.27, 0.036, ['#4a3444', '#b0a49c', '#22101e'][i % 3]); }      // brows
    A(0.45, 0.31, 0.3, 0, TAU, 0.085, BRASS); A(0.45, 0.31, 0.32, 1.6, 3.4, 0.03, '#fff0b8'); C(0.45, 0.31, 0.24, '#2c1438'); for (i = 0; i < 6; i++) C(0.45 + cos(i * TAU / 6) * 0.3, 0.31 + sin(i * TAU / 6) * 0.3, 0.02, '#5c3f10');      // monocle
    for (i = 0; i < 9; i++) A(0.76 + sin(i * 0.5) * 0.1, 0.12 - i * 0.12, 0.045, 0, TAU, 0.02, i % 2 ? BRASS : '#8a6a2c');
    SG([0.3, 1.32, 0.52, 1.0, 0.8, 0.9, 0.9, 1.0, 0.7, 1.2], '#241a38', 0.3); gear(0.62, 1.08, 0.13, 8, BRASS, 0.2, 0); crack([0.4, 1.0, 0.24, 0.72, 0.34, 0.6], 0); crack([-0.5, -0.5, -0.62, -0.76, -0.5, -1.0], 0);      // broken porcelain, clockwork under it
  }
  function orologiaio(b, V) {
    var ST = V.stun, D = V.D, wu = V.wu, na = V.na, ph = V.ph, i, a, s, u, X = 0, Y = 6.6, pace = clamp(num(b.pace, 1), 0.1, 4), hot = ph >= 4 || b.risen, grow = ph >= 3, col = ST ? CYAN : (hot ? RED : (ph >= 2 ? EMBER : GOLD));
    var hA = num(b.handA, T * 0.5), hB = num(b.handB, T * 0.06), sweep = b.sweepT > 0 || na === 'sig_lancetta' && wu > 0, chime = b.chimeT > 0 ? 1 : 0, call = b.callT > 0 ? 1 : 0, gt = T * (0.5 + pace * 0.5) * (ST ? 0.08 : 1), bow = ST ? 0.06 + sin(T * 3) * 0.02 : sin(T * 0.9) * 0.012, cr = ST ? 0.35 : 0, sig = na === 'sig_lancetta' ? wu : 0;
    // ---- a halo of giant ghost gears turning in the air behind him
    if (!ECHO) {
      glow(X, Y, 5.2, 5.2, col, 0.38 + 0.12 * sin(T * 2 * pace)); faint(hot ? 0.42 : 0.28, function () {
        function big() { return bake('org1', [-3.5, -3.5, 3.5, 3.5], function () { layer(function () { gear(0, 0, 3.0, 23, '#b98a5a', 0, 7); for (i = 0; i < 80; i++) { a = rnd(i) * TAU; dab(cos(a) * 2.4, sin(a) * 2.4, a + PI / 2, 0.8, 0.12, ['rgba(214,160,110,0.4)', 'rgba(120,70,80,0.35)'][i % 2]); } }, { sh: 0 }); }, { rim: 0, grain: 0, light: 0, line: 0, s: 0.6 }); }
        function mid() { return bake('org2', [-1.9, -1.9, 1.9, 1.9], function () { layer(function () { gear(0, 0, 1.55, 13, '#a07a6a', 0, 5); for (i = 0; i < 50; i++) { a = rnd(i) * TAU; dab(cos(a) * 1.2, sin(a) * 1.2, a + PI / 2, 0.6, 0.09, ['rgba(214,160,110,0.4)', 'rgba(110,70,90,0.35)'][i % 2]); } }, { sh: 0 }); }, { rim: 0, grain: 0, light: 0, line: 0, s: 0.6 }); }
        put(big(), X, Y, gt * 0.18, 1.1); put(mid(), X - 3.3, Y - 2.6, -gt * 0.34 + 0.1, 1.1); put(mid(), X + 3.35, Y - 2.3, -gt * 0.34 + 0.4, 0.95);
        if (D > 0) faint(0.6, function () { smoke(X + 1.2, Y + 1.9, 1.25, 0.2, '#8a6468', 0.9); if (D > 2) smoke(X - 1.5, Y + 1.7, 1.4, 0.6, '#7a5866', 0.8); });      // smoke rises behind crown and dial: the face stays free
      });
      for (i = 0; i < 10; i++) { a = gt * 0.35 + i * TAU / 10; u = 3.1 + sin(T * 0.8 + i * 2) * 0.35; al(0.55); C(X + cos(a) * u, Y + sin(a) * u, 0.05, col); } al(1);
    }
    g.save(); g.translate(0, -cr); g.rotate(bow);
    // ---- coat tails of torn cloth and chain, live
    for (i = 0; i < 10; i++) {
      a = -0.62 + i * 0.2; s = sin(T * 1.6 * pace + i * 0.8) * 0.05 * (1 + i * 0.12); u = a * 0.42 + s; var cl = 3.75 + (i > 6 ? (i - 6) * 0.28 : 0) - cr * 0.6;
      put(bake('orc' + i % 3, [-0.5, -4.25, 0.5, 0.2], function () { layer(function () {
        var k = i % 3, c = ['#3a2c4c', '#2c2440', '#473452'][k]; PG([-0.2, 0.1, 0.2, 0.1, 0.32, -2.2, 0.44, -3.5 - k * 0.1, 0.24, -3.3, 0.2, -3.95 + k * 0.12, 0.02, -3.45, -0.1, -4.1 + k * 0.2, -0.2, -3.4, -0.4, -3.7, -0.3, -2], c, 0.6);
        for (var j = 0; j < 9; j++) { dab(-0.2 + j * 0.05, -1.9 - (j % 3) * 0.4, -PI / 2 + (j - 4) * 0.03, 2.4, 0.026, sh(c, j % 2 ? 0.55 : -0.7)); dab(-0.3 + j * 0.075, -3.5, -PI / 2, 0.5, 0.02, j % 2 ? '#b08a5a' : '#1a1028'); }
        for (j = 0; j < 7; j++) dab(-0.24 + (j % 2) * 0.02, -0.4 - j * 0.4, 0.2, 0.1, 0.014, BRASS);
      }); }), a * 0.8, 4.35, u, 1, cl / 4);
    }
    // ---- legs: two long pendulum stilts
    for (s = -1; s <= 1; s += 2) { a = ST ? 0 : sin(num(b.x, 0) * 0.9 + (s > 0 ? PI : 0)) * 0.3; put(bake('orl', [-0.7, -0.05, 0.7, 2.5], function () { CX(-0.14, 0.4, 0.28, 2.0, '#8b7a4a'); for (i = 0; i < 4; i++) CX(-0.2, 0.7 + i * 0.45, 0.4, 0.1, BRASS); PG([-0.55, 0, 0.55, 0, 0.42, 0.24, 0.18, 0.55, -0.18, 0.55, -0.42, 0.24], '#4b4a4d', 0.5); gear(0, 0.62, 0.24, 9, BRASS, 0.2, 0); rv(-0.3, 0.12, 0.3, 0.12, 4, 0.03); }), s * 1.0 + a, cr + max(0, a) * 0.5, -a * 0.1); }
    // ---- the long body: clock case with a glass door, the heart swings inside
    put(bake('or1', [-1.9, 1.2, 1.9, 5.6], function () {
      layer(function () { var H = [-1.35, 1.6, 1.35, 1.6, 1.15, 2.4, 0.98, 3.6, 1.2, 5.0, 0.8, 5.4, -0.8, 5.4, -1.2, 5.0, -0.98, 3.6, -1.15, 2.4]; PG(H, '#4a3226', 0.5); clipP(H, function () { for (i = 0; i < 16; i++) L([-1.4 + i * 0.18, 1.6, -1.35 + i * 0.175, 5.4], 0.025, 'rgba(14,6,8,0.5)'); chips(-1.2, 1.7, 2.4, 3.6, 26, 4); }); PG([-1.6, 1.36, 1.6, 1.36, 1.4, 1.74, -1.4, 1.74], '#5c3c2a', 0.5); CY(-1.5, 1.66, 3.0, 0.1, BRASS); rv(-1.2, 1.5, 1.2, 1.5, 9, 0.035); });
      layer(function () { P([-0.78, 1.95, 0.78, 1.95, 0.72, 4.2, 0, 4.72, -0.72, 4.2], BRASS); P([-0.68, 2.04, 0.68, 2.04, 0.62, 4.14, 0, 4.58, -0.62, 4.14], '#0d0a12'); [[-0.55, 2.2, -0.52, 4.05], [0.55, 2.2, 0.52, 4.05]].forEach(function (q) { L(q, 0.03, '#5c3f10'); }); rv(-0.73, 2.1, -0.67, 4.1, 9, 0.025); rv(0.73, 2.1, 0.67, 4.1, 9, 0.025); });
      layer(function () { [-1, 1].forEach(function (q) { Q([q * 1.3, 4.95, q * 1.55, 4.4, q * 1.15, 3.9, q * 1.3, 3.3], 0.1, BRASS); C(q * 1.3, 3.3, 0.09, BRASS); spiral(q * 0.98, 4.85, 0.2, q, 0.05, '#e0b13c'); CX(q * 1.06 - 0.09, 2.0, 0.18, 1.5, '#6d4a2c'); SP(q * 1.06, 3.56, 0.12, BRASS); }); });
    }));
    put(dmgSp('or', D, [-1.4, 1.5, 1.4, 5.4], function (k) { crack([-1.0, 5.0, -0.85, 4.5, -1.1, 4.1], k > 1); if (k > 1) { hole(1.0, 2.6, 0.55, 0.6, 4); crack([0.9, 5.1, 0.75, 4.6, 1.0, 4.3], 1); } if (k > 2) { hole(-1.0, 2.9, 0.6, 0.7, 7); crack([-0.3, 1.95, 0, 1.6, 0.3, 1.8], 1); hole(0.9, 4.0, 0.5, 0.5, 9); } }));
    gear(-0.36, 3.95, 0.3, 10, '#b98a34', gt, 5); gear(0.12, 4.15, 0.24, 8, '#8b8984', -gt * 1.25 + 0.2, 4); gear(0.42, 3.8, 0.2, 7, '#b98a34', gt * 1.5, 0);
    var sw = sin(T * 2.6 * pace) * (ST ? 0.05 : 0.2) * (V.stun || CTR ? 0.1 : 1), beat = 1 + 0.12 * max(0, sin(T * 5.2 * pace));      // pendulum = heart
    g.save(); g.translate(0, 4.0); g.rotate(sw); bar(0, 0, 0, -0.75, 0.06, BRASS); g.translate(0, -0.9); glow(0, 0, 1.4 * beat, 1.4 * beat, ST ? CYAN : '#ff3a2a', 0.9);
    put(bake('orp', [-0.6, -0.65, 0.6, 0.7], function () {
      layer(function () { gear(0, 0, 0.46, 14, '#8a6a2c', 0, 0); C(0, 0, 0.35, '#1c0a16'); });
      layer(function () { bar(-0.12, 0.18, -0.2, 0.52, 0.12, '#8a4a34'); bar(0.08, 0.2, 0.12, 0.6, 0.14, BRASS); bar(0.2, 0.1, 0.42, 0.34, 0.09, '#5a5e66'); SG([-0.27, 0.12, -0.1, 0.27, 0.12, 0.24, 0.29, 0.08, 0.24, -0.16, 0.06, -0.36, -0.08, -0.34, -0.25, -0.12], '#c2321f', 0.6); PG([-0.3, 0.02, 0.3, -0.06, 0.29, 0.02, -0.3, 0.1], BRASS, 0.4); rv(-0.24, 0.05, 0.24, -0.01, 4, 0.02);
        for (var j = 0; j < 9; j++) dab(-0.14 + rnd(j) * 0.3, -0.12 - rnd(j * 3) * 0.14, -1.2 + rnd(j * 5) * 0.9, 0.18, 0.014, j % 2 ? '#ff8a4a' : '#5a0f1c'); C(0.02, -0.14, 0.075, '#3a0c14'); C(0.02, -0.14, 0.05, '#ffcf7a'); });
    }), 0, 0, 0, beat); g.restore();
    P([-0.5, 4.05, -0.18, 4.3, 0.1, 2.1, -0.3, 2.1], 'rgba(220,240,255,0.10)');
    // ---- arms: thin, four in the later phases, each ends in clockmaker's tools
    var up = max(call, chime), n = grow ? 4 : 2;
    for (i = 0; i < n; i++) {
      s = i % 2 ? 1 : -1; var lo = i > 1, wv = sin(T * 1.3 * pace + i * 1.7) * 0.18, sx = s * 1.05, sy = lo ? 4.1 : 4.95, ex = s * (lo ? 2.3 : 2.35), ey = lo ? 3.3 + wv * 0.5 : 4.3 + up * 1.4 + wv * 0.4, hx = s * (lo ? 2.75 : 3.05), hy = lo ? 1.9 + wv + sig * 0.8 : 3.4 + up * 4.2 + wv + (na && s < 0 ? wu * 1.5 : 0);
      if (ST) { ex = s * 1.75; ey = lo ? 2.8 : 3.4; hx = s * (lo ? 1.6 : 2.0); hy = lo ? 1.3 : 1.7; }
      put(bake('orA', [-0.2, -0.4, 1.35, 0.4], function () { layer(function () { PG([-0.12, 0.26, 0.5, 0.2, 1.0, 0.3, 1.26, 0.34, 1.12, 0.05, 1.28, -0.3, 0.9, -0.24, 0.4, -0.2, -0.12, -0.24], '#46365c', 0.6); for (var j = 0; j < 12; j++) dab(0.05 + j * 0.1, (rnd(j) - 0.5) * 0.3, 1.2 + rnd(j * 3) * 0.7, 0.36, 0.02, j % 2 ? '#8a74a0' : '#1c1230'); PG([0.96, 0.31, 1.08, 0.33, 1.02, -0.27, 0.92, -0.25], BRASS, 0.4); }); }), sx, sy, atan2(ey - sy, ex - sx), sqrt((ex - sx) * (ex - sx) + (ey - sy) * (ey - sy)) / 1.15, lo ? 0.8 : 1.1);
      put(bake('orB', [-0.1, -0.3, 1.15, 0.3], function () { layer(function () { bar(0, 0.09, 1.05, 0.07, 0.07, '#7a7f86'); bar(0, -0.1, 1.05, -0.08, 0.06, BRASS); PG([0.05, 0.13, 0.42, 0.2, 0.62, 0.1, 0.62, -0.12, 0.42, -0.2, 0.05, -0.14], '#a5823e', 0.55); CY(0.78, -0.17, 0.12, 0.34, BRASS); rv(0.14, 0.02, 0.5, 0.02, 4, 0.028); streak(0.1, -0.15, 0.5, 0.3, 4, 3); }); }), ex, ey, atan2(hy - ey, hx - ex), sqrt((hx - ex) * (hx - ex) + (hy - ey) * (hy - ey)) / 1.05, lo ? 0.8 : 1.15); gear(ex, ey, 0.22, 8, '#b98a34', s * gt, 0); C(ex, ey, 0.07, '#140c10');
      a = atan2(hy - ey, hx - ex); g.save(); g.translate(hx, hy); g.rotate(a); if (!lo) g.scale(1.3, 1.3);
      if (!lo && s < 0) put(bake('ork', [-0.6, -0.55, 0.75, 1.5], function () { layer(function () { bar(0, -0.35, 0, 0.75, 0.13, '#8b8984'); PG([-0.1, -0.3, 0.34, -0.26, 0.34, -0.14, 0.12, -0.16, 0.12, -0.04, 0.3, -0.02, 0.3, 0.1, -0.1, 0.08], '#7a7f86', 0.5); A(-0.24, 1.02, 0.2, 0, TAU, 0.13, BRASS); A(0.24, 1.02, 0.2, 0, TAU, 0.13, BRASS); CY(-0.15, 0.68, 0.3, 0.14, BRASS); chips(-0.3, -0.2, 0.6, 1.4, 14, 3); }); }), 0.36, 0, ST ? PI - 0.15 : -PI / 2 + 0.35, 1);
      put(bake('orq', [-0.3, -0.45, 0.8, 0.45], function () { SP(0, 0, 0.18, '#e8dcc4'); for (var f = -2; f < 3; f++) { L([0.08, f * 0.06, 0.36, f * 0.14, 0.6, f * 0.1], 0.065, '#e8dcc4'); C(0.36, f * 0.14, 0.045, '#fff6e0'); } CY(-0.22, -0.13, 0.12, 0.26, BRASS); }, { line: 0.03 })); if (lo) { bar(0.3, 0, 0.95, 0, 0.07, '#8b8984'); P([0.92, -0.05, 1.12, 0, 0.92, 0.05], '#d8d2c4'); } g.restore();
      if (!lo && s < 0 && na && wu > 0) glow(hx, hy, 1.1, 1.1, col, wu);
    }
    if (chime || call) for (i = 0; i < 4; i++) { u = (T * 1.4 + i / 4) % 1; al(0.75 * (1 - u)); A(X, Y, 2.2 + u * 2.4, 0, TAU, 0.09, call ? VIOLET : GOLD); } if (b.pulseT > 0) for (i = 0; i < 3; i++) { u = (T * 1.2 * pace + i / 3) % 1; al(0.7 * (1 - u)); A(0, 3.1, 0.6 + u * 3.6, 0, TAU, 0.1, pace < 1 ? BLUE : FIRE); } al(1);
    // ---- collar, scarf and the dial head
    put(bake('or3', [-3.0, 2.4, 2.1, 6.3], function () {
      layer(function () { for (i = 0; i < 6; i++) { CX(1.02 + (i % 2) * 0.05, 4.32 + i * 0.13, 0.5, 0.09, i % 2 ? '#7a7f86' : '#a5823e'); } SP(1.28, 5.18, 0.26, BRASS); gear(1.28, 5.18, 0.2, 9, '#6d5020', 0.3, 0); });
      layer(function () { var H = [-0.4, 5.5, -1.6, 5.7, -2.35, 5.05, -2.72, 4.1, -2.86, 3.0, -2.5, 3.3, -2.34, 2.7, -2.0, 3.25, -1.7, 2.5, -1.42, 3.2, -1.1, 2.75, -0.86, 3.7, -0.4, 4.4, 0.2, 4.75, 0.3, 5.4]; PG(H, '#7a3f62', 0.6);
        clipP(H, function () { for (i = 0; i < 26; i++) { var q = i / 25; dab(lerp(-2.55, -0.7, q), 3.9 + q * 0.4, lerp(-1.95, -1.15, q) + (rnd(i) - 0.5) * 0.12, 2.3, 0.045, ['#c98a8a', '#2e1434', '#9a5474'][i % 3]); } for (i = 0; i < 40; i++) dab(-2.8 + rnd(i) * 2.0, 2.9 + rnd(i * 3) * 0.7, -1.6, 0.3, 0.018, i % 2 ? '#c49458' : '#3a1a3a'); });
        for (i = 0; i < 9; i++) PG([-2.62 + i * 0.22, 3.95 + i * 0.02, -2.52 + i * 0.22, 4.08 + i * 0.02, -2.42 + i * 0.22, 3.95 + i * 0.02, -2.52 + i * 0.22, 3.82 + i * 0.02], BRASS, 0.4); });
      layer(function () { PG([-1.6, 6.0, -1.1, 4.95, 0, 5.05, 1.0, 4.85, 1.4, 5.75, 0.7, 5.35, 0, 5.2, -0.7, 5.4], '#3c2f52', 0.55); Q([-1.55, 5.92, -1.06, 5.0, 0, 5.08, 0.98, 4.9, 1.36, 5.66], 0.05, BRASS); PG([-0.42, 5.16, 0, 4.98, 0.4, 5.12, 0.52, 4.62, 0.1, 4.86, -0.24, 4.5], '#a5352a', 0.55); SP(0, 4.98, 0.11, BRASS); });
    }));
    put(bake('or4' + (hot ? 'h' : ''), [-3.0, -2.75, 3.0, 4.0], function () {
      layer(function () {                                      // spires of the cathedral crown
        for (i = -3; i <= 3; i++) {
          a = PI / 2 - i * 0.34; var x = cos(a) * 2.42, y = sin(a) * 2.42, h = [0.72, 1.0, 1.72, 1.15, 0.5, 0.95, 0.58][i + 3], w = [0.27, 0.27, 0.34, 0.27, 0.27, 0.25, 0.22][i + 3], brk = i === 1; g.save(); g.translate(x, y); g.rotate(-i * 0.24 + [0, -0.05, 0.05, 0.03, 0, 0.12, 0.2][i + 3]);
          PG(brk ? [-w, -0.3, w, -0.3, w * 0.9, 0.3, w * 0.4, 0.42, w * 0.2, 0.28, -w * 0.3, 0.52, -w * 0.8, 0.36] : [-w, -0.3, w, -0.3, w * 0.8, h * 0.42, w * 0.2, h * 0.9, 0, h, -w * 0.2, h * 0.9, -w * 0.8, h * 0.42], i % 2 ? '#7d6438' : '#a5823e', 0.55);
          for (var q = 0; q < 7; q++) dab((rnd(q + i) - 0.5) * w, h * 0.12 * q, 1.5, 0.22, 0.014, q % 2 ? '#f0d48a' : '#3a2410');
          if (!brk) { R(-w * 1.1, h * 0.38, w * 2.2, 0.07, BRASS); P([-0.07, 0.04, 0.07, 0.04, 0.07, h * 0.24, 0, h * 0.34, -0.07, h * 0.24], '#2a1430'); P([-0.04, 0.06, 0.05, 0.06, 0.05, h * 0.22, 0, h * 0.29, -0.04, h * 0.22], '#ffb84a'); bar(0, h, 0, h + 0.14, 0.03, BRASS); } g.restore();
        }
      });
      layer(function () { var bz = [], rr; for (i = 0; i < 180; i++) { a = i * TAU / 180; u = floor(i / 6); rr = rnd(u * 3.3); bz.push(cos(a) * (2.3 + (i % 6 < 3 && rr < 0.84 ? 0.2 + rnd(u) * 0.1 : 0) + (rnd(i) - 0.5) * 0.03), sin(a) * (2.3 + (i % 6 < 3 && rr < 0.84 ? 0.2 + rnd(u) * 0.1 : 0) + (rnd(i * 3) - 0.5) * 0.03)); } PG(bz, '#6d5020', 0.6);
        bz = []; for (i = 0; i < 72; i++) { a = i * TAU / 72; u = 2.3 + sin(i * 0.9) * 0.018 + (rnd(i) - 0.5) * 0.035; bz.push(cos(a) * u, sin(a) * u); } PG(bz, '#a07a34', 0.6); for (i = 0; i < 170; i++) { a = rnd(i) * TAU; u = 2.1 + rnd(i * 3) * 0.36; dab(cos(a) * u, sin(a) * u, a + PI / 2 + (rnd(i * 5) - 0.5) * 0.5, 0.12 + rnd(i * 7) * 0.4, 0.028, (cos(a) * -0.6 + sin(a) > 0 ? ['#e8c46a', '#c79a48', '#f6e2a0'] : ['#5c3f1c', '#3a2430', '#86602a'])[i % 3]); }
        [[0.7, 0.3], [3.9, 0.24], [5.2, 0.34]].forEach(function (q) { SG([cos(q[0]) * 2.1, sin(q[0]) * 2.1, cos(q[0] + 0.1) * 2.34, sin(q[0] + 0.1) * 2.34, cos(q[0] + q[1]) * 2.3, sin(q[0] + q[1]) * 2.3, cos(q[0] + q[1]) * 2.12, sin(q[0] + q[1]) * 2.12], '#4a3026', 0.6); }); for (i = 0; i < 24; i++) { a = i * TAU / 24; C(cos(a) * 2.2, sin(a) * 2.2, 0.045, '#5c3f10'); } });
      layer(function () {
        C(0, 0, 2.06, hot ? '#a86a54' : '#a89270'); for (i = 0; i < 90; i++) { a = rnd(i) * TAU; u = 1.52 + rnd(i * 3) * 0.46; dab(cos(a) * u, sin(a) * u, a + PI / 2 + (rnd(i * 5) - 0.5) * 0.4, 0.16 + rnd(i * 7) * 0.3, 0.03, hot ? ['#c4806a', '#7a4444', '#b87a5a'][i % 3] : ['#c4ae88', '#86705c', '#b08a5a'][i % 3]); } A(0, 0, 1.96, 0, TAU, 0.1, 'rgba(90,50,24,0.5)'); A(0, 0, 1.52, 0, TAU, 0.025, '#5a3a22'); A(0, 0, 1.94, 0, TAU, 0.025, '#5a3a22'); chips(-1.4, -1.4, 2.8, 2.8, 34, 6, 'rgba(120,70,34,0.28)');
        for (i = 0; i < 60; i++) { a = i * TAU / 60; L([cos(a) * 1.86, sin(a) * 1.86, cos(a) * 1.94, sin(a) * 1.94], i % 5 ? 0.02 : 0.05, '#3a2216'); }
        ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach(function (t, k) { var q = PI / 2 - k * TAU / 12, m = t.length, j; g.save(); g.translate(cos(q) * 1.7, sin(q) * 1.7); g.rotate(q - PI / 2); for (j = 0; j < m; j++) { var o = (j - (m - 1) / 2) * 0.12, c = t.charAt(j); if (c === 'I') L([o, -0.13, o, 0.13], 0.045, '#2c1810'); else if (c === 'V') { L([o - 0.055, 0.13, o, -0.13], 0.045, '#2c1810'); L([o + 0.055, 0.13, o, -0.13], 0.025, '#2c1810'); } else { L([o - 0.055, 0.13, o + 0.055, -0.13], 0.045, '#2c1810'); L([o + 0.055, 0.13, o - 0.055, -0.13], 0.025, '#2c1810'); } } g.restore(); });
      }, { sh: 0.05 });
      layer(function () { C(0, 0, 1.49, '#241a38'); gear(-0.9, 0.75, 0.42, 12, '#4a3a66', 0.2, 4); gear(0.95, -0.7, 0.46, 13, '#4a3a66', 0.1, 4); gear(1.0, 0.75, 0.3, 10, '#5a4060', 0, 0); gear(-1.0, -0.62, 0.3, 10, '#5a4060', 0, 0); A(0, 0, 1.46, 0, TAU, 0.06, BRASS); }, { sh: 0.04 });
    }, { light: 0.45 }), X, Y, sin(T * 2.6 * pace) * 0.015);
    put(bake('orF' + (ST ? 's' : ''), [-1.15, -1.75, 1.15, 1.5], function () { layer(function () { oroFace(ST); }, { light: 0.25, sand: 0.2, sh: 0 }); }, { light: 0, sand: 0 }), X + (ST ? -0.1 : 0), Y + (ST ? -0.12 : 0.02 * sin(T * 1.3)), ST ? 0.24 + sin(T * 1.4) * 0.04 : sin(T * 0.8) * 0.03 + 0.05 * wu, ST ? 0.95 : 1);
    put(dmgSp('orf', D, [-2.1, -2.1, 2.1, 2.1], function (k) { crack([-1.7, 1.0, -1.2, 0.8, -1.0, 1.2, -0.6, 1.0], k > 2); if (k > 1) { crack([1.9, -0.4, 1.3, -0.5, 1.0, -0.9, 0.5, -0.8], 1); hole(1.35, 1.15, 0.6, 0.5, 3); } if (k > 2) { hole(-1.3, -1.15, 0.8, 0.7, 5); crack([0, 1.9, 0.15, 1.3, -0.1, 1.0, 0.1, 0.6], 1); crack([-1.9, -0.1, -1.2, -0.2, -0.8, 0.1], 1); } }), X, Y);
    u = 0.7 + 0.3 * sin(T * 3); if (ST) u = [0.1, 0.35, 0.05, 0.5, 0.15][floor(tw() * 7) % 5];      // his lens flickers like a bad lamp
    glow(X + 0.45 - (ST ? 0.17 : 0), Y + 0.32, 0.75, 0.75, ST ? GOLD : col, 0.8 * u);
    if (!ST) { glow(X - 0.43, Y + 0.3, 0.55, 0.45, col, 0.7 * u); s = clamp((num(V.px, -8) + 4) * 0.01, -0.05, 0.03); E(X - 0.43 + s, Y + 0.285, 0.075, 0.07, col); E(X - 0.43 + s, Y + 0.285, 0.03, 0.045, '#1c0818'); C(X - 0.45 + s, Y + 0.31, 0.016, '#ffffff'); E(X + 0.45 + s, Y + 0.31, 0.13, 0.13, col); E(X + 0.45 + s, Y + 0.31, 0.05, 0.075, '#1c0818'); C(X + 0.41 + s, Y + 0.36, 0.026, '#ffffff'); al(0.35); P([X + 0.22, Y + 0.36, X + 0.36, Y + 0.56, X + 0.44, Y + 0.56, X + 0.26, Y + 0.26], '#fff6e0'); al(1); }
    // strikes: the hours light up one after another
    var st = clamp(Math.floor(num(b.strikes, 0)), 0, 12); for (i = 0; i < st; i++) { a = PI / 2 - (i + 1) * TAU / 12; glow(X + cos(a) * 1.7, Y + sin(a) * 1.7, 0.45, 0.45, hot ? RED : FIRE, 0.95); }
    // ---- blade hands: the big one reaches out of the dial to 3.2 m
    if (sweep) { var tr = b.sweepT > 0 ? 7 : 3; for (i = tr; i > 0; i--) { (function (k) { faint(0.32 * (1 - k / (tr + 1)), function () { put(oroHand('A', 3.2, 0.2, '#c9c2b4'), X, Y, -(hA - k * 0.12)); }); }(i)); } al(1); glow(X + sin(hA) * 2.7, Y + cos(hA) * 2.7, 1.2, 1.2, sig ? RED : GOLD, max(0.6, sig)); }
    put(oroHand('B', 1.75, 0.2, '#b8762e'), X, Y, -hB); put(oroHand('A', 3.2, 0.2, '#c9c2b4'), X, Y, -hA);
    if (hot && !ST) { arcFx(X - 1.6, Y + 1.7, X - 2.9, Y + 2.7, 0.04, GOLD, 3); arcFx(X + 1.7, Y + 1.5, X + 3.0, Y + 2.1, 0.04, GOLD, 9); }
    if (D > 1) { fire(1.0, 2.7, 0.2, 0.75, 3); sparks(X + 1.35, Y + 1.15, 0.2); steam(-1.3, 3.3, -1.2, 0.6, 0.6, 0.8); } if (D > 2) { fire(X - 1.3, Y - 1.05, 0.28, 0.95, 5); fire(-1.0, 3.0, 0.2, 0.75, 7); fire(0.9, 4.1, 0.16, 0.6, 8); }
    if (isWeak(b) || CTR) weak(b, 0, 3.1, 0.4);
    g.restore();
  }

  // ================================================================ BONUS BOSSES
  // ---- Aaron the driving instructor, form 1: a dented school car that drives backwards in front of you
  function lPlate(x, y, s, rot, hit) {
    put(bake('aaL' + (hit ? 1 : 0), [-0.6, -0.6, 0.6, 0.6], function () { layer(function () { RG(-0.5, -0.5, 1, 1, '#eadfc4', 0.25); seam([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5, -0.5, -0.5], 0.09); P([-0.25, -0.33, 0.27, -0.31, 0.26, -0.14, -0.06, -0.16, -0.08, 0.33, -0.25, 0.31], '#c8281e'); P([-0.25, -0.33, -0.08, -0.3, -0.1, 0.33, -0.18, 0.31], '#e2482a'); rv(-0.4, 0.4, 0.4, 0.4, 2, 0.04); chips(-0.45, -0.45, 0.9, 0.9, 12, 3); if (hit) crack([0.4, 0.5, 0.1, 0.2, 0.3, -0.1], 0); }); }), x, y, rot, s);
  }
  function aaHead(rage, dazed) {                                      // Aaron's head, about 1.8 high, towards -x. rage: the moment before he bursts
    var i, u, sk = rage ? '#d0704e' : '#cc8f62', dk = rage ? '#7a2430' : '#7d4640', hi = rage ? '#ffb084' : '#f2c492', H = [-0.44, 0.5, -0.1, 0.62, 0.36, 0.56, 0.54, 0.2, 0.5, -0.24, 0.36, -0.56, 0.02, -0.74, -0.28, -0.66, -0.42, -0.4, -0.47, 0.0];
    layer(function () { PG([0.1, -0.35, 0.56, -0.2, 0.62, -0.9, 0.0, -0.9], sh(sk, -0.4), 0.5); for (i = 0; i < 22; i++) { u = i / 21; dab(0.4 + u * 0.18, 0.42 - u * 0.75, -1.5 + (rnd(i) - 0.5) * 0.5, 0.3, 0.035, ['#d8d0c4', '#8f867e', '#5d5658', '#b0a69a'][i % 4]); } }, { sand: 0.1 });
    layer(function () {
      SG(H, sk, 0.5);
      clipS(H, function () {
        P([-0.44, 0.44, -0.1, 0.56, 0.12, 0.42, -0.06, 0.26, -0.4, 0.28], hi); P([0.14, 0.56, 0.5, 0.4, 0.5, 0.0, 0.3, 0.1, 0.2, 0.32], sh(sk, -0.3));                      // brow plane, temple
        P([-0.12, 0.02, 0.18, 0.04, 0.26, -0.12, 0.0, -0.22, -0.2, -0.12], hi); SG([0.02, -0.2, 0.32, -0.08, 0.4, -0.4, 0.14, -0.62, -0.02, -0.42], sh(sk, -0.45), 0.4); P([-0.4, -0.52, -0.12, -0.5, 0.02, -0.7, -0.3, -0.72], sh(sk, 0.15));      // cheekbone, hollow, chin
        SG([-0.46, 0.26, -0.3, 0.3, -0.22, 0.16, -0.3, 0.04, -0.46, 0.06], sh(sk, -0.5), 0.3); SG([-0.12, 0.26, 0.08, 0.32, 0.24, 0.2, 0.14, 0.04, -0.06, 0.06], sh(sk, -0.5), 0.3);
        P([-0.02, 0.0, 0.14, 0.02, 0.2, -0.06, 0.04, -0.06], '#a8503e');
        for (i = 0; i < 150; i++) dab(-0.44 + rnd(i) * 0.95, -0.7 + rnd(i * 3) * 1.3, 1.0 + (rnd(i * 7) - 0.5) * 1.2, 0.05 + rnd(i * 5) * 0.13, 0.008, [hi, dk, sh(sk, -0.25), sh(sk, 0.25), '#b8653e'][i % 5]);
        for (i = 0; i < 70; i++) dab(-0.36 + rnd(i) * 0.7, -0.7 + rnd(i * 3) * 0.4, -1.3 + rnd(i * 5) * 0.6, 0.04, 0.008, i % 3 ? '#8f867e' : '#e0d8c8');      // stubble
      });
      SG([0.26, 0.14, 0.4, 0.26, 0.52, 0.12, 0.46, -0.12, 0.32, -0.12], sh(sk, 0.08), 0.5); A(0.39, 0.07, 0.085, 0.4, 4.3, 0.026, dk); dab(0.4, 0.0, 1.2, 0.12, 0.02, dk);
      P([-0.42, 0.24, -0.28, 0.26, -0.3, 0.04, -0.5, -0.12, -0.64, -0.2, -0.56, -0.27, -0.3, -0.26, -0.22, -0.12, -0.24, 0.1], hi); P([-0.3, 0.24, -0.2, 0.14, -0.18, -0.14, -0.28, -0.28, -0.56, -0.28, -0.4, -0.2, -0.3, -0.04], sh(sk, -0.38)); SG([-0.66, -0.16, -0.54, -0.1, -0.44, -0.2, -0.56, -0.28], rage ? '#d8402e' : '#c86a4e', 0.5); dab(-0.44, -0.25, 0.1, 0.1, 0.03, '#3a1420');      // bulbous nose
      for (i = 0; i < 5; i++) { dab(0.2 + i * 0.02, 0.2 - i * 0.05, 0.3 - i * 0.18, 0.15, 0.01, dk); dab(-0.1 + i * 0.01, 0.42 + i * 0.03, 0.08, 0.46 - i * 0.04, 0.011, i % 2 ? hi : dk); }      // crow's feet, forehead
      [[-0.37, 0.15, 0.085], [0.04, 0.16, 0.12]].forEach(function (q, k) { S([q[0] - q[2], q[1] - 0.01, q[0] - q[2] * 0.2, q[1] + 0.065, q[0] + q[2], q[1] + 0.01, q[0], q[1] - 0.055], rage ? '#ffd8b0' : '#f4e8cc'); C(q[0] - 0.02, q[1], 0.05, rage ? '#8a0f1c' : '#4a5a1c'); C(q[0] - 0.02, q[1] - 0.006, 0.037, rage ? '#ff5a2a' : '#9aaa3a'); C(q[0] - 0.02, q[1], rage ? 0.013 : 0.022, '#180a14'); if (dazed) { S([q[0] - q[2], q[1] - 0.01, q[0] - q[2] * 0.2, q[1] + 0.065, q[0] + q[2], q[1] + 0.01, q[0], q[1] - 0.055], '#f4e8cc'); C(q[0] + (k ? 0.03 : -0.01), q[1] + 0.035, 0.036, '#7a8a2c'); S([q[0] - q[2] * 1.1, q[1], q[0] - q[2] * 0.2, q[1] + 0.09, q[0] + q[2] * 1.1, q[1] + 0.02, q[0] + q[2] * 0.4, q[1] + 0.012, q[0] - q[2] * 0.5, q[1] + 0.008], sh(sk, -0.12)); dab(q[0], q[1] + 0.012, 0, q[2] * 2.1, 0.018, '#1c0c18'); dab(q[0], q[1] - 0.1, 0.05, q[2] * 1.8, 0.024, sh(sk, -0.45)); return; } C(q[0] - 0.038, q[1] + 0.02, 0.013, '#ffffff'); dab(q[0], q[1] + 0.055, k ? -0.05 : 0.05, q[2] * 2.3, 0.026, '#1c0c18'); dab(q[0], q[1] - 0.07, 0.05, q[2] * 1.7, 0.014, dk); dab(q[0] + 0.01, q[1] - 0.12, 0.12, q[2] * 1.5, 0.012, dk); });
      for (i = 0; i < 22; i++) { u = i / 21; dab(-0.47 + u * 0.24, 0.29 - u * 0.05 * (rage ? 2.4 : 1), -0.35 + (rnd(i) - 0.5) * 0.5, 0.14, 0.02, ['#d8d0c4', '#6d655f', '#f0e8d8'][i % 3]); dab(-0.1 + u * 0.34, 0.25 + u * 0.08 * (rage ? 1.8 : 1), 0.5 + (rnd(i) - 0.5) * 0.5, 0.15, 0.022, ['#cfc6ba', '#5d5658', '#f0e8d8'][i % 3]); }      // bushy brows
      if (dazed) { SG([-0.36, -0.44, -0.18, -0.41, 0.0, -0.45, -0.06, -0.62, -0.2, -0.67, -0.32, -0.6], '#3a0e1a', 0.4); PG([-0.3, -0.45, -0.1, -0.44, -0.12, -0.49, -0.28, -0.49], '#eadcb4', 0.3); SG([-0.28, -0.59, -0.16, -0.55, -0.06, -0.6, -0.17, -0.65], '#b8503e', 0.4); }
      else if (rage) { S([-0.44, -0.36, -0.2, -0.3, 0.08, -0.36, 0.04, -0.58, -0.2, -0.64, -0.4, -0.56], '#2e0a16'); for (i = 0; i < 6; i++) { PG([-0.38 + i * 0.07, -0.37, -0.32 + i * 0.07, -0.36, -0.325 + i * 0.07, -0.45, -0.37 + i * 0.07, -0.44], '#f2e2b0', 0.3); if (i > 0 && i < 5) PG([-0.38 + i * 0.07, -0.58, -0.32 + i * 0.07, -0.58, -0.33 + i * 0.07, -0.52, -0.37 + i * 0.07, -0.52], '#dcc890', 0.3); } for (i = 0; i < 4; i++) dab(0.3 + i * 0.03, 0.42 - i * 0.05, 1.0 + i * 0.4, 0.16, 0.014, '#8a2430'); } else { dab(-0.18, -0.47, 0.06, 0.32, 0.026, '#5a1c22'); dab(-0.2, -0.52, 0.03, 0.2, 0.022, '#b8604e'); }
      for (i = 0; i < 46; i++) { u = i / 45; dab(-0.56 + u * 0.68, -0.34 - 0.05 * cos(u * 6) - u * u * 0.09 + (i % 5) * 0.012, (u < 0.45 ? -2.3 : -0.9) + (rnd(i) - 0.5) * 0.4, 0.2 + (i % 4) * 0.02, 0.022, ['#efe7d8', '#b0a69a', '#6d655f', '#d0c6b8'][i % 4]); }      // the moustache he will keep
      dab(0.14, -0.08, 2.2, 0.2, 0.013, '#f0b8a0'); dab(0.15, -0.09, 2.2, 0.18, 0.007, '#7a2c34');
    }, { light: 0.3, sand: 0.15, sh: 0.05 });
    layer(function () {                                        // cap with the school badge, sweat rim, dust
      SG([-0.5, 0.42, -0.52, 0.72, -0.28, 0.98, 0.14, 1.04, 0.5, 0.86, 0.62, 0.5, 0.58, 0.34], '#355868', 0.55); for (i = 0; i < 3; i++) Q([-0.3 + i * 0.32, 0.44, -0.26 + i * 0.28, 0.75, -0.02 + i * 0.05, 1.0], 0.014, '#1a2c3a'); for (i = 0; i < 50; i++) dab(-0.45 + rnd(i) * 0.98, 0.46 + rnd(i * 3) * 0.5, 0.4 + rnd(i * 5), 0.12, 0.011, ['#6a92a0', '#1f3646', '#b08a5a'][i % 3]);
      PG([-0.52, 0.38, 0.6, 0.32, 0.61, 0.44, -0.51, 0.51], '#8a6a2c', 0.4); PG([-0.36, 0.54, -0.44, 0.42, -0.86, 0.28, -1.0, 0.16, -0.92, 0.12, -0.5, 0.28, -0.24, 0.4], '#23404f', 0.6); dab(-0.68, 0.27, 0.42, 0.56, 0.02, '#7aa2ae');
      SG([-0.34, 0.68, -0.18, 0.84, -0.02, 0.7, -0.18, 0.54], '#d9c81e', 0.4); A(-0.18, 0.69, 0.075, 0, TAU, 0.024, '#2a1626'); L([-0.25, 0.69, -0.11, 0.69], 0.02, '#2a1626'); L([-0.18, 0.69, -0.18, 0.62], 0.02, '#2a1626');
    }, { light: 0.4, sand: 0.45, sh: 0.05 });
  }
  function aaMan() {                                           // upper body, facing the bike (-x); origin at the belt
    var i;
    layer(function () { SG([-0.46, 0.66, -0.1, 0.84, 0.36, 0.76, 0.5, 0.5, 0.46, 0, -0.44, 0], '#5f6d74', 0.5); PG([-0.45, 0.64, -0.12, 0.76, -0.08, 0, -0.43, 0], '#d9c81e', 0.5); PG([0.44, 0.6, 0.1, 0.78, 0.06, 0, 0.44, 0], '#c4b41a', 0.5); PG([-0.44, 0.24, -0.08, 0.2, -0.08, 0.32, -0.45, 0.36], '#f2efdc', 0.3); PG([0.07, 0.2, 0.45, 0.24, 0.46, 0.36, 0.08, 0.32], '#cfc7a8', 0.3); PG([-0.06, 0.74, 0.06, 0.74, 0.05, 0.2, 0, 0.1, -0.05, 0.2], '#8a2c26', 0.4);
      PG([0.14, 0.62, 0.36, 0.58, 0.35, 0.4, 0.14, 0.42], '#a89c18', 0.4); bar(0.2, 0.52, 0.21, 0.7, 0.035, '#c8281e'); for (i = 0; i < 44; i++) dab(-0.42 + rnd(i) * 0.86, 0.04 + rnd(i * 3) * 0.64, 1.4 + (rnd(i * 5) - 0.5) * 0.8, 0.14, 0.01, ['#6a5c14', '#f4ea7a', '#8a5a3a', '#3a3a44'][i % 4]); });
  }
  function aaCar(b, V, D) {
    var ST = V.stun, wu = V.wu, na = V.na, i, u, w = num(b.wheel, 0), brk = b.brakeT > 0 || na === 'fullbrake', thr = b.throwT > 0 ? clamp(b.throwT / 0.45, 0, 1) : 0, bob = ST ? 0 : sin(T * 17) * 0.015, tilt = ST ? -0.05 : (b.brakeT > 0 ? 0.05 : 0);
    if (brk) { u = b.brakeT > 0 ? 1 : wu; glow(2.1, 0.95, 1.3, 0.9, RED, u); if (b.brakeT > 0) for (i = 0; i < 4; i++) puff(-1.5 + i * 0.9, 0.25, 0.4, 0.7, '#c9a878', i); }
    g.save(); g.translate(0, bob); g.rotate(tilt);
    put(bake('aa0', [-2.5, 0.2, 2.7, 2.5], function () {
      layer(function () { CY(1.7, 0.36, 0.7, 0.13, '#5d5751'); P([1.1, 1.2, 2.1, 1.3, 2.0, 0.7, 1.2, 0.6], '#2a1430'); C(2.0, 1.15, 0.36, '#221a20'); SP(2.0, 1.15, 0.2, '#8b8074'); });      // open boot, spare wheel
      layer(function () {                                      // a stubby two-box car that has seen a lot of pupils
        PG([-0.98, 1.2, -0.66, 2.0, -0.42, 2.18, 0.8, 2.12, 1.06, 1.96, 1.3, 1.2], '#d8cba8', 0.45); P([-0.82, 1.24, -0.56, 1.94, 0.0, 1.98, 0.02, 1.24], '#1c2c38'); P([0.14, 1.24, 0.13, 1.97, 0.78, 1.93, 1.06, 1.24], '#1c2c38'); [[-0.82, 1.24, -0.56, 1.94, 0.0, 1.98, 0.02, 1.24], [0.14, 1.24, 0.13, 1.97, 0.78, 1.93, 1.06, 1.24]].forEach(function (w, k) { clipP(w, function () { P([-1, 2.1, 1.2, 2.1, 1.2, 1.62, 0.7, 1.58, 0.3, 1.66, -0.2, 1.6, -1, 1.66], '#6a7a80'); P([-1, 1.95, 1.2, 1.8, 1.2, 1.62, 0.6, 1.6, -1, 1.68], '#d8a468'); P([-1, 1.5, -0.5, 1.6, -0.1, 1.5, 0.4, 1.58, 0.8, 1.5, 1.2, 1.54, 1.2, 1.2, -1, 1.2], '#3a2c40'); P([-0.4 + k * 0.8, 1.2, -0.1 + k * 0.8, 2.0, 0.02 + k * 0.8, 2.0, -0.26 + k * 0.8, 1.2], 'rgba(255,240,206,0.35)'); for (var z = 0; z < 26; z++) dab(-0.8 + rnd(z + k) * 1.9, 1.24 + rnd(z * 3) * 0.16, 0.05, 0.22, 0.02, z % 2 ? 'rgba(214,150,86,0.6)' : 'rgba(240,196,130,0.5)'); }); });
        bar(-0.32, 1.24, -0.18, 1.5, 0.03, '#241a24'); 
        PG([-2.24, 0.5, -2.26, 0.88, -2.04, 1.1, -1.5, 1.2, -1.0, 1.28, 1.36, 1.28, 1.72, 1.1, 1.78, 0.5], '#e2d6b4', 0.5); P([-2.22, 0.7, 1.75, 0.74, 1.75, 0.9, -2.24, 0.87], '#a83a26'); P([-1.0, 1.26, 0.04, 1.27, 0.02, 1.1, -0.95, 1.08], '#f8eccb'); P([0.1, 1.27, 1.1, 1.26, 1.04, 1.1, 0.1, 1.1], '#efdfb6'); P([-2.2, 0.98, -1.95, 1.12, -1.5, 1.2, -1.02, 1.26, -1.0, 1.12, -1.6, 1.04], '#faf0d2'); SG([0.3, 0.98, 0.66, 1.06, 0.88, 0.86, 0.6, 0.72, 0.34, 0.8], sh('#e2d6b4', -0.3), 0.6); dab(0.46, 1.02, 0.2, 0.4, 0.03, '#fff4d4'); SG([-1.86, 0.94, -1.66, 1.02, -1.56, 0.86, -1.76, 0.78], sh('#e2d6b4', -0.35), 0.6);
        P([-2.2, 0.5, 1.78, 0.5, 1.78, 0.62, 1.2, 0.68, 0.6, 0.6, 0, 0.66, -0.6, 0.6, -1.4, 0.7, -2.2, 0.62], '#b8804a'); for (i = 0; i < 60; i++) dab(-2.1 + rnd(i) * 3.8, 0.54 + rnd(i * 3) * 0.22, 0.1 + rnd(i) * 0.4, 0.16, 0.016, ['#d8a468', '#8a5a34', '#e8c088'][i % 3]); seam([0.06, 1.26, 0.04, 0.52]); seam([-0.9, 1.26, -0.92, 0.52]); seam([1.1, 1.26, 1.0, 0.84]); R(-0.2, 1.06, 0.2, 0.05, '#6d655c'); chips(-2.1, 0.55, 3.7, 0.7, 34, 4); streak(-2.1, 0.6, 3.7, 0.6, 14, 6);
        C(-1.35, 0.46, 0.53, '#22102a'); C(1.35, 0.46, 0.53, '#22102a'); CY(-2.42, 0.42, 0.5, 0.18, '#8b8074'); C(-2.12, 0.93, 0.17, '#6d655c'); C(-2.12, 0.93, 0.12, '#ffe9a8'); P([-1.8, 1.14, -1.62, 1.0, -1.45, 1.08, -1.25, 0.98, -1.18, 1.2], sh('#e2d6b4', -0.4)); hazard(-0.72, 0.5, 0.6, 0.11); hazard(0.2, 0.5, 0.55, 0.11);
        for (i = 0; i < 10; i++) dab(-0.6 + i * 0.11, 0.62 + rnd(i) * 0.5, 0.2 + rnd(i * 3) * 0.4, 0.4, 0.01, i % 2 ? '#fff0cc' : '#6a2c2a');      // scrapes from every wall in town
      });
      layer(function () { PG([1.18, 1.22, 1.46, 1.32, 2.36, 2.14, 2.2, 2.26, 1.3, 1.42], '#e2d6b4', 0.45); hazard(1.55, 1.5, 0.3, 0.09); });
      layer(function () { CY(-1.08, 1.32, 0.09, 0.16, '#3a3038'); PG([-1.32, 1.32, -1.06, 1.36, -1.06, 1.58, -1.3, 1.6], '#4b4048', 0.4); PG([-1.48, 1.68, -1.18, 1.72, -1.18, 1.96, -1.44, 2.0], '#4b4048', 0.4); L([-1.12, 1.5, -1.24, 1.74], 0.05, '#3a3038'); });      // two mirrors: his, and the one for your mistakes
    }));
    wheel(V, -1.35, 0.42 - bob, 0.42, w, '#b8a888', 0); wheel(V, 1.35, 0.42 - bob, 0.42, w + 1, '#b8a888', 0);
    lPlate(-0.42, 0.92, 0.3, 0.06, 0);
    put(bake('aaS', [-1.0, -0.15, 1.0, 1.1], function () { layer(function () { bar(-0.5, -0.05, -0.5, 0.16, 0.08, IRON); bar(0.5, -0.05, 0.5, 0.16, 0.08, IRON); PG([-0.86, 0.1, 0.84, 0.14, 0.6, 0.92, -0.68, 0.84], '#d9c81e', 0.45); g.save(); g.translate(-0.02, 0.48); A(0, 0, 0.24, 0, TAU, 0.075, '#2a1626'); C(0, 0, 0.08, '#2a1626'); L([-0.22, 0.02, 0.22, 0.02], 0.065, '#2a1626'); L([0, 0, 0, -0.22], 0.065, '#2a1626'); g.restore(); chips(-0.6, 0.16, 1.2, 0.6, 14, 4); streak(-0.7, 0.12, 1.4, 0.7, 8, 9); }); }), 0.25, 2.18, 0.07 + sin(T * 11) * 0.03 + (ST ? 0.18 : 0));      // crooked roof sign: a steering wheel
    if (!ST && floor(T * 3) % 2) { glow(-2.15, 0.72, 0.55, 0.5, '#ff9a2e', 0.9); C(-2.14, 0.72, 0.07, '#ffb84a'); }      // the indicator never stops
    g.save(); g.translate(-0.28, 1.28); g.rotate(ST ? 0.42 + sin(T * 1.5) * 0.04 : 0.18 + sin(T * 2.4) * 0.04 + thr * 0.2);      // he leans out of the window
    put(bake('aaM', [-0.6, -0.1, 0.6, 0.95], aaMan, { line: 0.03 }), 0, 0, 0, 1);
    var mad = !ST && (wu > 0.45 || b.sayT > 0 || thr > 0); put(bake('aaHm' + (mad ? 'r' : (ST ? 's' : '')), [-1.1, -0.95, 0.75, 1.15], function () { aaHead(mad, ST); }, { light: 0, sand: 0.1, s: 1.6 }), ST ? -0.16 : -0.04, ST ? 1.04 : 1.18, sin(T * (ST ? 1.5 : 2.7)) * (ST ? 0.06 : 0.03) + (ST ? 0.5 : 0) - (mad ? 0.06 + sin(T * 40) * 0.012 : 0), 0.66);
    if (b.whistleT > 0) { bar(-0.3, 0.84, -0.56, 0.82, 0.09, '#d8d2c4'); for (i = 0; i < 3; i++) { u = (tw() * 3 + i / 3) % 1; al(1 - u); A(-0.64, 0.82, 0.12 + u * 0.7, PI * 0.75, PI * 1.25, 0.06, '#fff0c0'); } al(1); } 
    g.restore();
    var up = max(na === 'fullbrake' ? 0 : wu, thr), hx = lerp(-1.25, -1.15, up) - (thr ? (1 - thr) * 0.6 : 0), hy = lerp(1.75, 2.75, up) + (ST ? -1.0 : sin(T * 3) * 0.04), mx = (hx - 0.55) / 2 - 0.12, my; if (na === 'stopsign' && !ST) { hx -= 0.42 - up * 0.1; hy += 0.42; } mx = (hx - 0.55) / 2 - 0.12; my = (hy + 1.75) / 2 - 0.1;
    function sleeve() { return bake('aaSl', [-0.15, -0.16, 0.75, 0.16], function () { layer(function () { PG([-0.08, 0.1, 0.3, 0.12, 0.62, 0.08, 0.64, -0.08, 0.3, -0.11, -0.08, -0.1], '#5f6d74', 0.5); for (var j = 0; j < 7; j++) dab(0.02 + j * 0.09, 0, 1.2 + (j % 3) * 0.3, 0.17, 0.012, j % 2 ? '#2f3a48' : '#a8b0a0'); }); }, { line: 0.02 }); }
    u = sqrt((mx + 0.55) * (mx + 0.55) + (my - 1.75) * (my - 1.75)) / 0.6; put(sleeve(), -0.55, 1.75, atan2(my - 1.75, mx + 0.55), u, 1); u = sqrt((hx - mx) * (hx - mx) + (hy - my) * (hy - my)) / 0.6; put(sleeve(), mx, my, atan2(hy - my, hx - mx), u, 0.85);
    put(bake('aaHn', [-0.16, -0.18, 0.24, 0.18], function () { PG([-0.1, 0.08, 0.06, 0.11, 0.17, 0.06, 0.18, -0.06, 0.04, -0.11, -0.1, -0.08], '#c98a5e', 0.45); for (var j = 0; j < 3; j++) dab(0.12, 0.05 - j * 0.05, 0.1, 0.12, 0.012, '#6a3438'); }, { line: 0.02, sand: 0.2 }), hx, hy, atan2(hy - my, hx - mx));
    if (na === 'stopsign' && !ST) { put(bake('aaT', [-0.5, -0.5, 0.5, 0.5], function () { var q = [], z = [], a; for (i = 0; i < 8; i++) { a = (i + 0.5) * TAU / 8; q.push(cos(a) * 0.45, sin(a) * 0.45); z.push(cos(a) * 0.37, sin(a) * 0.37); } P(q, '#eadfc4'); PG(z, '#c8281e', 0.4); P([-0.25, -0.08, 0.24, -0.06, 0.25, 0.08, -0.24, 0.07], '#eadfc4'); chips(-0.35, -0.35, 0.7, 0.7, 8, 5); }), hx, hy + 0.55, tw() * 5 * up); if (wu > 0) glow(hx, hy + 0.55, 1.1, 1.1, RED, wu); }
    else if (!ST && !thr) { put(bake('aaC', [-0.32, -0.12, 0.32, 0.72], function () { PG([-0.24, 0, 0.24, 0, 0.24, 0.6, -0.24, 0.6], '#8a5c34', 0.4); P([-0.19, 0.04, 0.19, 0.03, 0.18, 0.53, -0.18, 0.51], '#f2e8cc'); CY(-0.1, 0.54, 0.2, 0.1, '#8b8074'); for (i = 0; i < 4; i++) { R(-0.07, 0.42 - i * 0.1, 0.2, 0.025, '#8a7a72'); L([-0.16, 0.45 - i * 0.1, -0.1, 0.4 - i * 0.1], 0.025, '#c8281e'); L([-0.1, 0.45 - i * 0.1, -0.16, 0.4 - i * 0.1], 0.025, '#c8281e'); } }, { line: 0.03 }), hx, hy, 0.2 + sin(T * 3) * 0.08); if (wu > 0) glow(hx, hy + 0.3, 1.0, 1.0, FIRE, wu); }      // clipboard: failed, failed, failed, failed
    put(bake('aaB', [-0.2, -0.05, 0.2, 0.65], function () { CX(-0.12, 0, 0.24, 0.42, '#4a7a5a'); CX(-0.1, 0.42, 0.2, 0.14, '#c9b894'); }, { line: 0.03 }), 0.95, 2.1, sin(T * 9) * 0.04 - 0.08); steam(0.95, 2.8, 0.2, 0.7, 0.35, 0.6);      // thermos, forgotten on the roof
    put(dmgSp('aa', D, [-2.1, 0.5, 1.7, 1.3], function (k) { crack([-0.6, 1.26, -0.4, 1.02, -0.6, 0.78], 0); hole(0.65, 0.92, 0.5, 0.36, 3); if (k > 1) { hole(-1.75, 0.85, 0.44, 0.34, 5); crack([1.4, 1.24, 1.2, 0.98, 1.4, 0.8], 1); } }));
    g.restore();
    for (i = 0; i < 4; i++) { u = (tw() * 1.8 + i / 4) % 1; puff(2.4 + u * 1.3, 0.42 + u * 0.4, 0.13 + u * 0.25, 0.7 * (1 - u), '#6a5458', i); }
    if (D > 0) smoke(-1.7, 1.25, 0.6, 0.2, null, 0.6, 3); if (D > 1) fire(-1.75, 0.95, 0.12, 0.45, 3);
    if (b.form !== 'morph') weak(b, 2.0, 1.15, 0.26);
  }

  // ---- Aaron, form 2: the giant mouse. Parts: tail + traffic light, feet, arms, body, neck, ears, skull, jaw, cap, nose
  function furSp(H, c, seed, dx, dy, k) {                      // shaggy fur: big angular locks along the outline, long strokes over painted planes
    var n = H.length / 2, i, j, u, x, y, cx0 = 0, cy0 = 0, a, r, h, w, lit;
    for (i = 0; i < n; i++) { cx0 += H[i * 2] / n; cy0 += H[i * 2 + 1] / n; }
    k = k || 1;
    for (i = 0; i < n; i++) { j = (i + 1) % n; for (u = 0; u < 7; u++) {      // grouped, curved locks of unequal length
      var z = seed + i * 5 + u; x = lerp(cx0, lerp(H[i * 2], H[j * 2], (u + 0.5) / 7), 0.88); y = lerp(cy0, lerp(H[i * 2 + 1], H[j * 2 + 1], (u + 0.5) / 7), 0.88); a = atan2(y - cy0, x - cx0) + (rnd(z * 3) - 0.5) * 0.5;
      r = (rnd(z) > 0.72 ? 0.34 : 0.17) * (0.7 + rnd(z * 7) * 0.6) * k; w = 0.11 * k; lit = (x - cx0) * MIR < (y - cy0) * 1.6; var ex = x + cos(a) * r + dx * r * 0.8, ey = y + sin(a) * r + dy * r * 0.8, mx = x + cos(a) * r * 0.8, my = y + sin(a) * r * 0.8;
      for (h = 0; h < 2; h++) { g.fillStyle = sh(c, h ? (lit ? 0.2 : -0.35) : (lit ? -0.1 : -0.62)); g.beginPath(); g.moveTo(x - sin(a) * w * (h ? 0.5 : 1), y + cos(a) * w * (h ? 0.5 : 1)); g.quadraticCurveTo(mx, my, ex, ey); g.quadraticCurveTo(lerp(x, mx, 0.5) + sin(a) * w, lerp(y, my, 0.5) - cos(a) * w, x + sin(a) * w * (h ? 0.1 : 1), y - cos(a) * w * (h ? 0.1 : 1)); g.fill(); }
    } }
    SG(H, c, 0.55); h = bb(H, 0); w = bb(H, 1);
    clipP(H, function () {                                    // overlapping clumps from the tail end to the front, three tones each, darker on the far side of the form
      var m = Math.round((DENSE ? 150 : 46) * k), an = atan2(dy, dx), l, ww, q, tone, ca, sa;
      for (i = 0; i < m; i++) {
        q = i / m; x = lerp(h[0], h[1], rnd(seed + i * 1.7)); y = lerp(w[0], w[1], clamp(q * 1.1 - 0.05 + (rnd(seed + i * 3.1) - 0.5) * 0.12, 0, 1));
        u = (y - w[0]) / (w[1] - w[0]) * 0.95 - (x - h[0]) / (h[1] - h[0]) * 0.55 * MIR + (MIR < 0 ? -0.55 : 0) + (rnd(seed + i * 5.3) - 0.5) * 0.22; tone = clamp(u * 1.5 - 0.42, -0.8, 0.42);
        l = (0.26 + rnd(seed + i) * 0.3) * k; ww = l * 0.26; a = an + (rnd(i * 2.1) - 0.5) * 0.55; ca = cos(a); sa = sin(a);
        P([x - sa * ww, y + ca * ww, x + ca * l * 0.55 - sa * ww * 0.7, y + sa * l * 0.55 + ca * ww * 0.7, x + ca * l, y + sa * l, x + ca * l * 0.5 + sa * ww, y + sa * l * 0.5 - ca * ww, x + sa * ww, y - ca * ww], sh(c, tone - 0.22));
        P([x - sa * ww * 0.8, y + ca * ww * 0.8, x + ca * l * 0.5 - sa * ww * 0.6, y + sa * l * 0.5 + ca * ww * 0.6, x + ca * l * 0.92, y + sa * l * 0.92, x + ca * l * 0.35, y + sa * l * 0.35], i % 7 ? sh(c, tone) : mix(sh(c, tone), '#c98a54', 0.4));
        dab(x + ca * l * 0.4 - sa * ww * 0.45, y + sa * l * 0.4 + ca * ww * 0.45, a - 0.12, l * 0.7, 0.014 * k, sh(c, clamp(tone + 0.34, -0.6, 0.62)));
      }
    });
  }
  var MFUR = '#7d6f72', MPINK = '#c07870';
  function maFoot(x, back) { put(bake('aaF' + back, [-1.5, -0.1, 1.2, 1.9], function () { layer(function () { furSp([-0.75, 0.35, -0.6, 1.2, 0.1, 1.75, 0.85, 1.4, 0.95, 0.5, 0.4, 0.15], sh(MFUR, back ? -0.4 : 0), 3, 0.3, -0.8, 0.8); }); layer(function () { PG([-1.42, 0.02, -1.3, 0.3, -0.7, 0.44, 0.3, 0.38, 0.5, 0.03], sh(MPINK, back ? -0.4 : 0), 0.45); for (var i = 0; i < 3; i++) { spike(-1.22 + i * 0.26, 0.1, -0.24, -0.06, 0.07, '#e6d6b4'); dab(-1.0 + i * 0.26, 0.24, 2.4, 0.22, 0.018, sh(MPINK, -0.5)); } }); }), x, 0); }
  function maArm(x, y, ax, ay, back) {
    var ex = (x + ax) / 2 + 0.25, ey = (y + ay) / 2 - 0.35, a1 = atan2(ey - y, ex - x), l1 = sqrt((ex - x) * (ex - x) + (ey - y) * (ey - y)), a2 = atan2(ay - ey, ax - ex), l2 = sqrt((ax - ex) * (ax - ex) + (ay - ey) * (ay - ey)), k = back ? -0.4 : 0;
    function sp() { return bake('aaA' + back, [-0.4, -0.5, 1.4, 0.5], function () { furSp([-0.2, 0.3, 0.5, 0.36, 1.05, 0.2, 1.1, -0.18, 0.5, -0.32, -0.2, -0.3], sh(MFUR, k), 7, 0.6, -0.4, 0.6); }); }
    put(sp(), x, y, a1, l1, 1); put(sp(), ex, ey, a2, l2, 0.8);
    put(bake('aaH' + back, [-0.5, -0.5, 0.85, 0.5], function () { for (var i = -1; i < 3; i++) { bar(0.1, i * 0.13 - 0.05, 0.48, i * 0.19 - 0.08, 0.12, sh(MPINK, k)); spike(0.48, i * 0.19 - 0.08, 0.28, i * 0.04 - 0.05, 0.05, '#e6d6b4'); } PG([-0.22, 0.2, 0.2, 0.28, 0.32, 0, 0.2, -0.28, -0.22, -0.2], sh(MPINK, k), 0.45); }), ax, ay, a2);
  }
  function maEar(x, y, r, back, ST) {
    g.save(); g.translate(x, y); g.rotate(sin(T * 2.1 + x) * 0.06 - (back ? -0.25 : 0.12) + (sin(T * 0.7 + x) > 0.985 ? 0.2 : 0) - (ST ? 0.35 : 0));
    put(bake('aaE' + back, [-1.2, -0.35, 1.2, 1.85], function () {
      var k = back ? -0.35 : 0, i, q;
      layer(function () { SG(back ? [-0.36, -0.25, -0.8, 0.1, -1.02, 0.62, -0.84, 1.2, -0.5, 1.42, -0.3, 1.78, 0.2, 1.62, 0.7, 1.46, 0.86, 0.9, 0.98, 0.5, 0.7, 0.05, 0.4, -0.2] : [-0.38, -0.25, -0.84, 0.05, -0.96, 0.5, -1.12, 0.9, -0.86, 1.3, -0.62, 1.7, -0.2, 1.72, 0.12, 1.9, 0.36, 1.62, 0.3, 1.22, 0.42, 0.98, 0.6, 1.4, 0.92, 1.24, 1.0, 0.8, 1.14, 0.46, 0.84, 0.1, 0.4, -0.22], sh(MFUR, k), 0.55);
        for (i = 0; i < 70; i++) { q = -0.4 + rnd(i) * 4.0; var er = 0.74 + rnd(i * 3) * 0.24; dab(cos(q) * er, 0.72 + sin(q) * er, q + 0.5 + rnd(i * 5) * 0.8, 0.12 + rnd(i * 7) * 0.2, 0.026, sh(MFUR, k + (rnd(i * 9) - 0.55) * 0.9)); }
        for (i = 0; i < 9; i++) { q = [0.3, 0.42, 1.2, 1.3, 1.95, 2.7, 2.8, 2.95, 3.3][i]; dab(cos(q) * 1.03, 0.74 + sin(q) * 1.0, q + 0.5, 0.3 + rnd(i) * 0.2, 0.034, sh(MFUR, k + (i % 2 ? 0.25 : -0.3))); } });
      layer(function () { SG([-0.24, 0.0, -0.62, 0.22, -0.78, 0.74, -0.6, 1.14, -0.4, 1.3, -0.16, 1.5, 0.1, 1.38, 0.2, 1.02, 0.4, 0.82, 0.6, 1.04, 0.78, 0.72, 0.6, 0.3, 0.26, 0.0], sh('#b0625c', k), 0.6);
        SG([-0.62, 0.5, -0.5, 0.98, -0.2, 1.3, -0.3, 0.9, -0.42, 0.5], sh('#d88a72', k), 0.5); SG([0.1, 0.1, 0.3, 0.5, 0.66, 0.74, 0.5, 0.3], sh('#7a3440', k), 0.4);      // folds
        [[-0.1, 0.1, -0.2, 0.5, -0.5, 0.75, -0.62, 1.0], [-0.06, 0.1, -0.08, 0.6, -0.2, 0.95, -0.14, 1.32], [0.0, 0.1, 0.16, 0.45, 0.4, 0.6, 0.62, 0.86], [-0.2, 0.5, -0.36, 0.6, -0.42, 0.9, -0.36, 1.12], [-0.08, 0.6, 0.02, 0.8, 0.06, 1.0, 0.02, 1.2]].forEach(function (v, n) { Q(v, 0.034 - n * 0.004, sh('#7a2f3c', k)); for (i = 0; i < 6; i += 2) dab(v[i] + 0.02, v[i + 1] + 0.12, 1.7 + rnd(n + i), 0.16, 0.01, sh('#f0b090', k)); });
        for (i = 0; i < 46; i++) dab(-0.5 + rnd(i) * 1.1, 0.2 + rnd(i * 3) * 1.1, 1.6 + (rnd(i * 5) - 0.5) * 1.4, 0.16, 0.012, sh(['#e8a88a', '#96443f', '#c98068'][i % 3], k));
        for (i = 0; i < 16; i++) dab(-0.3 + i * 0.04, 0.12 + (i % 3) * 0.06, 1.9 - i * 0.05, 0.46, 0.03, sh(MFUR, k + (i % 2 ? 0.2 : -0.4))); }, { sh: 0.05 });
      if (!back) layer(function () { A(-0.82, 0.62, 0.13, 0, TAU, 0.05, BRASS); for (i = 0; i < 4; i++) dab(0.36 + (i % 2) * 0.05, 1.05 + i * 0.09, 0.2, 0.2, 0.02, '#2a1626'); });
    }), 0, 0, 0, r); g.restore();
  }
  function maTail(b, ST, na, wu) {                             // bare tail with a traffic light still stuck on it
    var whip = b.whipT > 0 ? clamp(b.whipT / 0.6, 0, 1) : 0, p = [2.4, 1.0], n = 9, i, u, x, y, s, lift = na === 'tailwhip' ? wu : 0;
    for (i = 1; i <= n; i++) { u = i / n; x = 2.4 + u * 2.2 + sin(u * 4 + T * 2) * 0.25 + u * u * 0.4; y = 1.0 + sin(u * 3.0) * (1.3 + 0.3 * sin(T * 1.8)) + u * u * 1.6 + lift * u * 1.6; if (whip) { s = sin((1 - whip) * PI); x = lerp(x, 2.4 - u * 10.4, s); y = lerp(y, 1.0 - u * 0.75 + sin(u * 9 + T * 20) * 0.12, s); } if (ST) { x = 2.4 + u * 3.0; y = 1.0 - u * 0.85; } p.push(x, y); }
    if (lift) glow(p[n * 2], p[n * 2 + 1], 1.1, 1.1, RED, lift);
    for (i = 0; i < n; i++) { x = p[i * 2 + 2] - p[i * 2]; y = p[i * 2 + 3] - p[i * 2 + 1]; put(bake('aaTs', [-0.15, -0.3, 0.75, 0.3], function () { layer(function () { CY(-0.08, -0.2, 0.76, 0.4, MPINK); for (var j = 0; j < 6; j++) { dab(0.0 + j * 0.12, 0, 1.5 + (rnd(j) - 0.5) * 0.3, 0.38, 0.016, j % 2 ? '#6d3038' : '#e8b09a'); dab(rnd(j) * 0.6, 0.1, 0.1, 0.2, 0.012, '#f2c8a8'); } }); }, { line: 0.02 }), p[i * 2], p[i * 2 + 1], atan2(y, x), sqrt(x * x + y * y) / 0.6, 1 - i * 0.075); }
    i = n - 1; g.save(); g.translate(p[i * 2], p[i * 2 + 1]); g.rotate(atan2(p[n * 2 + 1] - p[i * 2 + 1], p[n * 2] - p[i * 2]) - PI / 2);
    put(bake('aaTL', [-0.4, -0.75, 0.4, 0.75], function () { layer(function () { PG([-0.28, -0.62, 0.24, -0.6, 0.27, 0.62, -0.26, 0.64], '#4a5648', 0.45); chips(-0.25, -0.6, 0.5, 1.2, 10, 3); for (var j = 0; j < 3; j++) { C(0, 0.38 - j * 0.38, 0.165, '#24142a'); A(0, 0.38 - j * 0.38, 0.17, 0.3, 2.8, 0.04, '#8a8468'); } }); }, { line: 0.03 }), 0, 0);
    u = floor(T * 1.5) % 3; s = ['#ff4a3a', '#ffc53a', '#8aff5a'][u]; C(0, 0.38 - u * 0.38, 0.14, s); glow(0, 0.38 - u * 0.38, 0.6, 0.6, s, 0.8); g.restore();
  }
  function aaMouse(b, V, D, p) {                               // p 0..1: how much mouse he already is
    var ST = V.stun, wu = V.wu, na = V.na, i, u, s, dug = clamp(num(b.dug, 0), 0, 1), ch = b.cheeseT > 0 && !dug, bite = b.biteT > 0 ? clamp(b.biteT / 0.45, 0, 1) : 0, sig = na === 'sig_riesenbiss' ? wu : 0, biteWu = max(sig, na === 'bite' ? wu : 0), sq = b.squeakT > 0 ? 1 : 0, squWu = na === 'squeak' ? wu : 0, eyec = ST ? CYAN : RED;
    var hx = -2.0, hy = 4.2 + sin(T * 2.3) * 0.07, hr = ST ? 0.28 + sin(T * 5) * 0.06 : sin(T * 1.7) * 0.04, jaw = 0.1 + 0.05 * sin(T * 3), lean = 0;
    if (ch) { hx = -2.1; hy = 2.0 + sin(T * 16) * 0.05; hr = 0.3; jaw = 0.12 + 0.12 * abs(sin(T * 16)); }
    else if (bite) { u = sin((1 - bite) * PI); hx -= u * 1.5; hy -= u * 1.3; hr = 0.2 * u; jaw = bite > 0.6 ? 0.8 : 0.03; lean = u * 0.1; }
    else if (biteWu) { hx += biteWu * 0.8; hy += biteWu * 0.35; hr = -0.24 * biteWu; jaw = 0.1 + 0.75 * biteWu + 0.03 * sin(T * 30); lean = -0.07 * biteWu; }
    else if (sq || squWu) { hr = -0.3 * max(sq, squWu); jaw = sq ? 0.55 + 0.1 * sin(T * 40) : 0.15 + squWu * 0.3; }
    else if (b.sayT > 0) jaw = 0.2 + 0.25 * abs(sin(T * 9));
    if (ST) { hx -= 0.25; hy -= 1.45 + sin(T * 1.6) * 0.06; hr = 0.52 + sin(T * 1.6) * 0.05; jaw = 0.42; lean = 0.05; }      // dazed: the head hangs, the jaw is slack
    if (dug > 0) { g.save(); g.beginPath(); g.rect(-12, 0, 24, 14); g.clip(); g.translate(0, -dug * 6.9); }
    maTail(b, ST, na, wu);
    g.save(); g.rotate(lean); maFoot(-0.7, 1);
    var thr = b.throwT > 0 ? clamp(b.throwT / 0.45, 0, 1) : 0, au = max(na === 'cheeseroll' ? wu : 0, thr, na === 'dig' ? wu * 0.4 : 0), px = -2.4 - au * 0.3, py = 2.0 + au * 1.8 + sin(T * 2.6) * 0.1; if (ch) { px = -2.7; py = 0.9; } if (ST) { px = -1.75 + sin(T * 1.6) * 0.05; py = 0.72; }
    maArm(-0.7, 3.2, px + 0.5, py + 0.25, 1);
    put(bake('aaBd', [-2.3, 0.0, 3.9, 5.7], function () {      // hunched back, torn hi-vis vest, scrap armour from the car
      layer(function () { furSp([-1.5, 1.4, -1.55, 2.6, -1.2, 3.7, -0.3, 4.6, 0.9, 4.85, 2.0, 4.2, 2.65, 2.9, 2.6, 1.5, 1.8, 0.6, 0.2, 0.45, -1.0, 0.7], MFUR, 11, 0.5, -0.7, 1.25); SG([-1.5, 1.2, -1.56, 2.4, -1.25, 3.4, -0.62, 3.3, -0.36, 2.3, -0.5, 1.2, -1.0, 0.8], '#a8958a', 0.4); SG([-1.44, 1.7, -1.44, 2.6, -1.14, 3.2, -0.9, 2.7, -1.06, 1.8, -1.2, 1.3], '#cdb9a4', 0.35); for (i = 0; i < 90; i++) { var by = 0.95 + rnd(i) * 2.3; dab(-1.4 + rnd(i * 3) * 0.95, by, -1.35 - rnd(i * 5) * 0.35, 0.24 + rnd(i * 7) * 0.2, 0.018, ['#e6d6be', '#8d7a76', '#b8a496', '#6a5a62'][i % 4]); } });
      layer(function () { var W = [-0.85, 3.85, -0.2, 4.6, 0.85, 4.92, 1.95, 4.3, 2.45, 3.3, 2.2, 2.6, 2.4, 2.05, 1.85, 2.3, 1.55, 1.7, 1.1, 2.2, 0.7, 1.55, 0.3, 2.2, -0.1, 1.85, -0.3, 2.9]; PG(W, '#c9bd1e', 0.5); clipP(W, function () { P([-0.9, 3.2, 0.6, 2.88, 2.6, 2.84, 2.6, 3.1, 0.62, 3.14, -0.8, 3.46], '#e6dfc0'); P([-0.5, 4.7, -0.18, 3.2, -0.04, 1.7, 0.2, 1.7, 0.08, 3.2, -0.24, 4.7], '#d2c79c'); streak(-0.8, 2, 3.2, 2.7, 26, 5); for (i = 0; i < 4; i++) dab(1.6 + i * 0.22, 3.65 - i * 0.1, -1.2, 0.6, 0.05, '#3a1830'); for (i = 0; i < 22; i++) dab(-0.6 + rnd(i) * 2.8, 1.9 + rnd(i * 3) * 2.6, -1.1 + rnd(i * 5) * 0.5, 0.5, 0.025, i % 3 ? '#8a7a14' : '#f0e67a'); }); });
      layer(function () { plate([-1.25, 3.95, -0.6, 4.85, 0.35, 4.62, 0.15, 3.7, -0.75, 3.35], '#d8cba8', 0.45, 6); P([-1.05, 3.9, 0.2, 3.95, 0.22, 4.1, -1.08, 4.05], '#a83a26'); SP(-0.42, 4.3, 0.24, '#8b8074'); C(-0.42, 4.3, 0.1, '#2a1626'); rv(-0.95, 4.05, -0.5, 4.6, 3, 0.04); });
      layer(function () { CY(-1.4, 0.98, 3.8, 0.28, '#8b8074'); hazard(-0.5, 1.04, 0.9, 0.16); rv(-1.2, 1.13, 2.2, 1.13, 7, 0.035); });
      layer(function () {                                      // small things: pocket with a red pen, stitched patch, name tag, frayed hem, a bent wiper in the belt
        PG([0.85, 3.0, 1.55, 3.06, 1.5, 2.5, 1.16, 2.38, 0.88, 2.46], '#a89c18', 0.4); seam([0.88, 2.94, 1.5, 3.0], 0.03); bar(1.05, 2.8, 1.12, 3.32, 0.06, '#c8281e'); bar(1.25, 2.8, 1.24, 3.24, 0.05, '#3a6a7a');
        PG([1.75, 3.62, 2.12, 3.5, 2.05, 3.12, 1.68, 3.22], '#8a5c3a', 0.4); for (i = 0; i < 8; i++) dab(1.68 + (i % 4) * 0.12, i < 4 ? 3.62 - i * 0.03 : 3.2 - (i - 4) * 0.03, 1.4, 0.13, 0.014, '#f0dca8');
        PG([0.2, 3.75, 0.72, 3.8, 0.7, 3.56, 0.2, 3.5], '#eadfc4', 0.3); for (i = 0; i < 3; i++) dab(0.46, 3.72 - i * 0.06, 0.06, 0.36 - i * 0.06, 0.012, '#5a3a44');
        for (i = 0; i < 16; i++) dab(-0.2 + i * 0.165, 1.95 + (i % 3) * 0.12, -1.5 + (rnd(i) - 0.5) * 0.5, 0.3, 0.018, i % 2 ? '#e6da5a' : '#6a5c14'); bar(-0.9, 1.0, -1.35, 1.75, 0.05, '#5d5751'); bar(-1.35, 1.75, -1.1, 2.3, 0.07, '#3a3038');
      });
    }), 0, 0, 0, 1, 1 + 0.012 * sin(T * 3));
    put(dmgSp('aam', D, [-1.4, 1.2, 2.5, 4.5], function (k) { SG([0.42, 3.62, 0.62, 3.3, 0.9, 3.05, 0.72, 2.74, 0.46, 2.62, 0.56, 3.0, 0.4, 3.28], '#3a2438', 0.4); for (i = 0; i < 9; i++) dab(0.46 + rnd(i) * 0.36, 2.72 + i * 0.09, -0.9 + rnd(i * 3) * 0.8, 0.2, 0.014, i % 2 ? '#e6da5a' : '#7d6f72'); for (i = 0; k > 1 && i < 3; i++) dab(1.55 + i * 0.2, 2.4, -1.1, 0.8, 0.06, '#a8302a'); for (i = 0; k > 2 && i < 3; i++) dab(-0.9 + i * 0.18, 2.6, -1.2, 0.8, 0.06, '#a8302a'); }));
    lPlate(1.4, 4.7, 0.95, -0.42 + sin(T * 3) * 0.03, D > 1); if (isWeak(b) || CTR) weak(b, 1.4, 4.7, 0.36);
    maFoot(0.9, 0);
    u = atan2(hy - 3.4, hx + 0.4); s = sqrt((hx + 0.4) * (hx + 0.4) + (hy - 3.4) * (hy - 3.4)); g.save(); g.translate(-0.4, 3.4); g.rotate(u + PI); put(bake('aaN', [-1.5, -1.1, 0.5, 1.1], function () { furSp([0.3, 0.85, -0.6, 0.85, -1.2, 0.6, -1.2, -0.5, -0.5, -0.8, 0.3, -0.85], sh(MFUR, -0.15), 17, 0.4, -0.6, 0.9); }), 0, 0, 0, s, 1); g.restore();
    // head
    g.save(); g.translate(hx, hy); g.rotate(hr);
    maEar(0.0, 0.7, 0.8, 1, ST);
    if (jaw > 0.16) { P([0.1, -0.1, -1.4, -0.42, -1.1, -0.5 - jaw * 0.75, 0, -0.62], '#3a0c1a'); glow(-0.8, -0.6, 0.9, 0.7, EMBER, jaw * 0.6); }
    g.save(); g.translate(-0.15, -0.38); g.rotate(jaw * 0.75); put(bake('aaJ', [-1.6, -0.75, 0.6, 0.4], function () { layer(function () { PG([-1.3, 0.0, -1.1, 0.0, -1.13, 0.34, -1.27, 0.32], '#e6cf84', 0.4); PG([0.35, 0.08, -0.6, 0.02, -1.32, 0.05, -1.42, -0.16, -0.8, -0.44, 0.1, -0.52], sh(MFUR, -0.12), 0.5); PG([-0.1, 0.05, -0.95, 0.1, -1.0, 0, -0.3, -0.04], '#c85a5a', 0.3); for (i = 0; i < 14; i++) dab(-1.1 + i * 0.09, -0.24 - rnd(i) * 0.14, -0.5, 0.24, 0.022, sh(MFUR, i % 2 ? 0.2 : -0.5)); }); })); g.restore();
    put(bake('aaHd', [-2.05, -1.05, 1.4, 1.35], function () {
      layer(function () { furSp([1.05, 0.2, 0.75, 0.85, 0.05, 1.05, -0.6, 0.72, -1.15, 0.22, -1.72, -0.02, -1.8, -0.3, -1.3, -0.48, -0.4, -0.5, 0.45, -0.62, 1.0, -0.4], MFUR, 23, 0.85, -0.2, 0.8); P([-1.66, 0.0, -1.1, 0.24, -0.55, 0.66, -0.7, 0.36, -1.2, 0.06], sh(MFUR, 0.5)); P([-1.3, -0.14, -0.8, 0.06, -0.3, -0.1, -0.5, -0.4, -1.0, -0.36], sh(MFUR, 0.24)); for (i = 0; i < 5; i++) dab(-1.2 + i * 0.13, 0.14 + i * 0.05, 1.9, 0.2, 0.022, sh(MFUR, -0.55));
        P([-0.3, 0.02, 0.1, 0.12, 0.34, -0.06, 0.1, -0.24, -0.2, -0.2], sh(MFUR, 0.16)); P([-1.7, -0.14, -1.3, 0.04, -1.0, -0.06, -1.3, -0.22, -1.66, -0.28], '#b98a7c'); P([-0.05, -0.2, 0.5, -0.24, 0.7, 0.06, 0.4, -0.02, 0.1, -0.06], sh(MFUR, -0.42));
        clipS([1.05, 0.2, 0.75, 0.85, 0.05, 1.05, -0.6, 0.72, -1.15, 0.22, -1.72, -0.02, -1.8, -0.3, -1.3, -0.48, -0.4, -0.5, 0.45, -0.62, 1.0, -0.4], function () { for (i = 0; i < 60; i++) { var ax = -1.5 + rnd(i) * 2.3, ay = -0.36 + rnd(i * 3) * 0.9; dab(ax, ay, 0.3 - ax * 0.25 + (rnd(i * 5) - 0.5) * 0.4, 0.1 + rnd(i * 7) * 0.14, 0.011, sh(MFUR, i % 3 ? 0.1 + rnd(i * 9) * 0.5 : -0.5)); } });
        for (i = 0; i < 3; i++) dab(-0.08 + i * 0.1, 0.02 - i * 0.02, -1.0, 0.42, 0.022, i === 1 ? '#e8a090' : '#6a2c34'); });
      layer(function () {
        SG([-1.66, -0.3, -1.4, -0.34, -1.4, -0.8, -1.46, -1.1, -1.6, -1.12, -1.68, -0.8], '#ffd34e', 0.4); SG([-1.4, -0.34, -1.14, -0.38, -1.18, -0.78, -1.26, -1.06, -1.38, -1.1, -1.42, -0.8], '#eaa92e', 0.45);
        for (i = 0; i < 9; i++) { dab(-1.6 + (i % 3) * 0.06, -0.62 - (i % 4) * 0.1, 1.5, 0.3, 0.012, i % 2 ? '#a8702a' : '#fff2b8'); dab(-1.34 + (i % 3) * 0.05, -0.62 - (i % 4) * 0.09, 1.6, 0.26, 0.011, i % 2 ? '#8a5522' : '#f6dc8c'); }
        dab(-1.53, -0.4, 0, 0.26, 0.04, '#8a3a3a'); dab(-1.27, -0.42, 0, 0.24, 0.04, '#7a3036');
      }, { sh: 0.03, light: 0, sand: 0 });
      layer(function () { SG([-1.74, -0.16, -1.3, -0.04, -0.86, -0.16, -0.5, -0.42, -0.24, -0.86, -0.1, -0.8, -0.3, -1.02, -0.6, -0.82, -0.9, -0.6, -1.3, -0.46, -1.7, -0.5], '#cfc5b4', 0.55); for (i = 0; i < 34; i++) { u = i / 33; dab(-1.6 + u * 1.2, -0.26 - u * u * 0.42 + (rnd(i) - 0.5) * 0.14, -0.15 - u * 0.85, 0.34, 0.017, ['#fff4dc', '#e6dcc8', '#9a8f84', '#6d6058'][i % 4]); }
        P([-0.92, 0.3, -0.6, 0.58, -0.12, 0.5, -0.02, 0.24, -0.3, 0.04, -0.7, 0.1], '#2a0c1c'); PG([-1.0, 0.44, -0.5, 0.72, 0.04, 0.86, 0.02, 0.68, -0.5, 0.54, -0.92, 0.32], sh(MFUR, -0.55), 0.4); for (i = 0; i < 7; i++) dab(-0.82 + i * 0.13, 0.5 + i * 0.05, 0.9, 0.22, 0.02, i % 2 ? '#b0a698' : '#2a1626'); }, { sh: 0.03, sand: 0.2 });
    }));
    maEar(0.62, 0.7, 0.98, 0, ST);
    put(bake('aaK', [-0.9, -0.2, 0.6, 0.65], function () { PG([-0.42, 0.02, -0.34, 0.36, 0.0, 0.5, 0.4, 0.36, 0.46, 0.02], '#2f4d5e', 0.5); PG([-0.32, 0.12, -0.82, -0.04, -0.76, -0.12, -0.2, 0], '#1f3444', 0.4); P([-0.4, 0, 0.44, 0, 0.44, 0.09, -0.4, 0.09], BRASS); seam([0, 0.48, 0.06, 0.1], 0.025); }), -0.24, 0.94, 0.26);      // still wears his cap
    u = sin(floor(T * FX2) * 1.7) * 0.035; put(bake('aaNo', [-0.25, -0.25, 0.25, 0.25], function () { SP(0, 0, 0.18, '#d8685e'); }, { line: 0.03 }), -1.82, -0.08 + u);
    for (i = 0; i < 4; i++) { s = i - 1.5; Q([-1.42, -0.2, -1.9 - 0.1 * i, -0.1 + s * 0.26 + u, -2.35, s * 0.42 + u * 3], 0.025, '#f0e2c0'); Q([-1.2, -0.2, -0.7, -0.1 + s * 0.2 - u, -0.2, -0.15 + s * 0.38 - u * 3], 0.025, '#e0cfa8'); }
    u = clamp((p - 0.45) / 0.2, 0, 1);
    if (u > 0) { if (!ST && !ECHO) for (i = 3; i > 0; i--) { al(u * (0.42 - i * 0.1)); dab(-0.42 + i * 0.42, 0.34 + sin(tw() * 5 + i) * 0.05, 0.05, 0.9, 0.09 - i * 0.015, eyec); } al(1); glow(-0.45, 0.32, 1.3, 1.0, eyec, ST ? 0.12 * (floor(tw() * 9) % 3 === 0 ? 1 : 0) : u * (0.6 + 0.4 * wu)); faint(u, function () { put(bake('aaEy' + (ST ? 's' : ''), [-0.5, -0.32, 0.5, 0.32], function () {
      var q, z = ST ? ['#8a5a50', '#c08a74', '#d8b090', '#ecd8b8'] : ['#7a0f1c', '#d42a1e', '#ff6a2a', '#ffd27a'], o = [-0.42, -0.03, -0.24, 0.17, 0.08, 0.2, 0.38, 0.02, 0.2, -0.15, -0.1, -0.18, -0.32, -0.12], b = [-0.36, -0.02, -0.18, 0.12, 0.08, 0.14, 0.3, 0.0, 0.16, -0.1, -0.08, -0.13, -0.26, -0.09], iy = ST ? 0.1 : 0;
      S([-0.52, -0.06, -0.26, 0.24, 0.12, 0.28, 0.5, 0.02, 0.26, -0.24, -0.1, -0.27, -0.4, -0.2], 'rgba(40,12,34,0.55)'); S(o, '#1c0818'); S(b, z[ST ? 3 : 0]);
      clipS(b, function () { if (!ST) S([-0.32, -0.12, -0.14, 0.05, 0.12, 0.06, 0.28, -0.12], z[1]); C(-0.05, iy, 0.135, ST ? '#a83a26' : z[1]); C(-0.055, iy - 0.01, 0.11, ST ? '#d8603a' : z[2]); for (q = 0; q < 16; q++) dab(-0.055 + cos(q * 0.39) * 0.075, iy - 0.01 + sin(q * 0.39) * 0.075, q * 0.39, 0.07, 0.007, q % 2 ? z[3] : z[1]); E(-0.055, iy - 0.01, ST ? 0.05 : 0.026, 0.095, '#200410'); if (ST) for (q = 0; q < 7; q++) dab(-0.28 + q * 0.09, -0.07, 1.2 + q * 0.2, 0.09, 0.007, '#c0503e'); S([-0.4, 0.05, -0.18, 0.16, 0.1, 0.18, 0.34, 0.03, 0.1, 0.07, -0.14, 0.06], 'rgba(30,6,24,0.6)'); if (!ST) { C(-0.11, 0.045, 0.026, '#ffffff'); C(0.01, -0.05, 0.013, z[3]); } });
      if (ST) { S([-0.44, -0.02, -0.26, 0.2, 0.1, 0.23, 0.42, 0.03, 0.16, 0.035, -0.14, 0.025], '#7d6468'); for (q = 0; q < 9; q++) dab(-0.3 + q * 0.07, 0.1 + sin(q * 0.4) * 0.03, 0.4 - q * 0.08, 0.2, 0.014, q % 2 ? '#a08a88' : '#4a3444'); dab(-0.02, 0.028, -0.03, 0.8, 0.026, '#1c0818'); }      // heavy lid, the eye rolls up under it
      for (var j = 0; j < 14; j++) dab(-0.38 + j * 0.058, 0.13 + sin(j * 0.25) * 0.07, 1.0 - j * 0.09, 0.15, 0.013, '#160512'); for (j = 0; j < 8; j++) { dab(-0.22 + j * 0.06, -0.19 - (j % 2) * 0.03, 0.15 - j * 0.03, 0.2, 0.01, j % 2 ? '#d09a80' : '#4a2a42'); }
    }, { rim: 0, light: 0, sand: 0, line: 0, grain: 0, fine: 0.35 }), -0.44, 0.3, 0.12, 1.05, 1.05 + 0.1 * wu); }); al(1); }
    if (sq) for (i = 0; i < 4; i++) { u = (tw() * 3 + i / 4) % 1; al(0.8 * (1 - u)); A(-1.4, -0.5, 0.4 + u * 2.4, PI * 0.8, PI * 1.25, 0.11 * (1 - u * 0.5), i % 2 ? '#ffd0a0' : CYAN); } al(1);
    if (biteWu > 0) glow(-1.5, -0.55, 1.5, 1.2, RED, biteWu);
    g.restore();
    if (ch) { put(bake('aaCh', [-0.75, -0.65, 0.75, 0.65], function () { layer(function () { C(0, 0, 0.6, '#c07c22'); SG([-0.52, 0, -0.35, 0.5, 0.1, 0.62, 0.55, 0.3, 0.5, -0.35, 0, -0.62, -0.45, -0.4], '#f0bc3e', 0.35); [[0.2, 0.2, 0.12], [-0.1, -0.2, 0.15], [0.3, -0.22, 0.08], [0.02, 0.4, 0.06]].forEach(function (q) { C(q[0], q[1], q[2], '#a86218'); C(q[0] + 0.02, q[1] - 0.03, q[2] * 0.72, '#7a3c1c'); }); }); }), -3.4, 0.62, sin(T * 16) * 0.05); for (i = 0; i < 5; i++) { u = (tw() * 1.7 + i / 5) % 1; dab(-3.3 + sin(i * 3) * 0.7 * u, 1.2 - u * u * 1.1 + u * 0.4, i, 0.12, 0.04, '#ffcf4a'); } }
    maArm(-1.0, 3.0, px, py, 0);
    g.restore();
    if (D > 1) smoke(0.8, 4.6, 0.7, 0.3, null, 0.7, 3); if (D > 2) sparks(-0.4, 4.2, 0.3);
    if (dug > 0) {
      g.restore();
      for (i = 0; i < 6; i++) { u = (tw() * 1.6 + i / 6) % 1; puff(sin(i * 4.1) * 1.4 + sin(i) * u, 0.4 + u * 1.3, 0.25 + u * 0.3, 0.8 * (1 - u), '#c49458', i); }
      put(bake('aaMd', [-2.4, -0.15, 2.4, 1.3], function () { PG([-2.3, 0, -1.5, 0.45, -0.9, 0.62, -0.4, 1.02, 0.3, 0.9, 0.9, 0.7, 1.5, 0.5, 2.3, 0], '#a8713e', 0.5); for (i = 0; i < 40; i++) { var x = -1.9 + rnd(i) * 3.8, m = 0.8 * (1 - x * x / 5) * rnd(i + 9); PG([x - 0.12, m, x - 0.03, m + 0.13, x + 0.13, m + 0.05, x + 0.04, m - 0.08], i % 3 ? '#8a5832' : '#d0a064', 0.4); } }), sin(T * 30) * 0.03, -0.05, 0, 1, min(1, dug * 1.5) + sin(T * 13) * 0.04);
      glow(0, 0.4, 2.2, 0.8, RED, 0.4 * dug);
    }
  }
  function vp(id, x, y, u, rot, a, uy) {                         // a painted world picture; u = metres per picture unit
    var e = RB.paint && RB.paint.art && RB.paint.art('world/' + id); if (!e || !e.ready || !e.img) return;
    g.save(); al(a); g.translate(x, y); if (rot) g.rotate(rot); g.scale(u, -(uy || u)); g.drawImage(e.img, -e.px, -e.py, e.w, e.h); g.restore(); al(1);
  }
  function morphVeil(m) {                                       // the cocoon of dust and fur; the finished mouse stands free at the end
    if (m < 0.12 || m > 0.94 || ECHO || DENSE) return;
    var t = tw(), a = min(1, (m - 0.12) / 0.16) * min(1, (0.94 - m) / 0.12), u = clamp((m - 0.12) / 0.7, 0, 1), i, q, r, k = 1 / 40, cy; u = u * u * (3 - 2 * u); cy = 2.9 + 0.5 * u;
    vp('morph_back', 0, cy, k * (0.55 + 0.45 * u) * (1 + 0.05 * sin(t * 17)), 0.12 * sin(t * 5), a); vp('morph_mouse', 0.2 + 0.07 * sin(t * 47), 0, k * (0.34 + 0.6 * u), 0, a);
    vp('morph_whirl', 0, cy, k * (0.62 + 0.42 * u), t * 2.2, a, k * (0.55 + 0.36 * u)); vp('morph_whirl', 0, cy - 0.2, k * (0.46 + 0.36 * u), -t * 3.1, a * 0.75, k * (0.36 + 0.3 * u));
    for (i = 0; i < 12; i++) { q = i * 2.4 + t * (1.8 + i % 3 * 0.5); r = 2.2 + 1.9 * u + (i % 4) * 0.35; vp(i % 4 ? 'morph_tuft' : 'morph_vest', cos(q) * r, cy + sin(q) * r * 0.85, k * (i % 4 ? 0.6 + i % 3 * 0.25 : 0.7), q + 1.8, a); }
  }
  function aaron(b, V) {
    var f = b.form || (V.ph >= 2 ? 'maus' : 'auto'), m = clamp(num(b.morph, f === 'maus' ? 1 : 0), 0, 1), i, u, s;
    if (f === 'auto') { aaCar(b, V, V.D); return; }
    if (f === 'maus') { aaMouse(b, V, V.D > 1 ? V.D - 1 : 0, 1); return; }
    // the mutation: the car swells and shakes, fur bursts through the roof, parts fly
    s = sin(T * 47) * 0.05 * (0.4 + m); glow(0, 2.6, 4.5, 4.2, RED, 0.35 + 0.4 * m); glow(0, 1.4, 2.6, 2.0, CYAN, 0.8 * (1 - m));
    if (m > 0.2) { u = clamp((m - 0.2) / 0.75, 0, 1); u = u * u * (3 - 2 * u); g.save(); g.translate(s, 0); g.scale(0.32 + 0.68 * u, 0.3 + 0.7 * u); faint(clamp((m - 0.2) / 0.2, 0, 1), function () { aaMouse(b, V, 0, m); }); g.restore(); }
    if (m < 0.72) { g.save(); g.translate(-s, 0); g.rotate(s * 0.6); u = 1 + m * 0.55 + 0.05 * sin(T * 21) * m; g.scale(u, u * (1 + 0.12 * sin(T * 17) * m)); if (m > 0.52) faint(clamp((0.72 - m) / 0.2, 0, 1), function () { aaCar(b, V, 2); }); else aaCar(b, V, 1); g.restore(); }
    if (m > 0.3) for (i = 0; i < 9; i++) { u = clamp((m - 0.3 - (i % 3) * 0.05) / 0.6, 0, 1); if (u <= 0 || u >= 1) continue; s = i * 0.38 + 0.1; g.save(); g.translate(cos(s) * (1 + u * 5.5), 1.4 + sin(s) * 5 * u - u * u * 3.2); g.rotate(u * (6 + i)); if (i % 3 === 0) put(wheelSp(0.42, '#b8a888', 0), 0, 0); else if (i % 3 === 1) P([-0.45, -0.12, 0.4, -0.16, 0.45, 0.1, -0.3, 0.16], '#e2d6b4'); else P([-0.3, -0.2, 0.3, -0.1, 0.1, 0.3], '#a83a26'); g.restore(); }
    for (i = 0; i < 8; i++) { u = (tw() * 1.3 + i / 8) % 1; puff(sin(i * 2.4) * (1.2 + u * 2.4), 0.5 + u * 3.4, 0.5 + u * 0.6, 0.8 * (1 - u) * sin(m * PI), i % 2 ? '#6a4a58' : '#a87a54', i); }
    if (!ECHO && m > 0.05 && m < 0.95) { arcFx(-1.4, 1.2, -2.4, 3.6, 0.05, CYAN, 2); arcFx(1.2, 1.4, 2.5, 3.4, 0.05, CYAN, 5); }
    morphVeil(m);
  }

  // ---- Francesco the language teacher: strict, vain, theatrical. Form 1 rides a rolling teacher's desk with the blackboard as a sail
  // one lock of curly hair: a tapering, winding brush mass with its own lights
  function frLock(x, y, a, len, w, bend, c) {
    var i, u, n = 7, L1 = [], L2 = [], px = x, py = y, an = a, M = [], q;
    for (i = 0; i <= n; i++) { u = i / n; an = a + bend * u + sin(u * 5.5 + x * 9) * 0.45; q = w * (0.35 + 0.65 * sin(min(1, u * 1.25 + 0.25) * PI)) * (1 - u * 0.35); L1.push(px - sin(an) * q, py + cos(an) * q); L2.unshift(px + sin(an) * q, py - cos(an) * q); M.push([px, py, an, q]); px += cos(an) * len / n; py += sin(an) * len / n; }
    SG(L1.concat(L2), c, 0.55);
    for (i = 0; i < n; i++) for (q = 0; q < 3; q++) dab(M[i][0] - sin(M[i][2]) * M[i][3] * (q * 0.55 - 0.5), M[i][1] + cos(M[i][2]) * M[i][3] * (q * 0.55 - 0.5), M[i][2] + 0.1, len / n * 1.5, 0.012 + rnd(i + q + x * 9) * 0.008, [sh(c, -0.4), sh(c, 0.3), (i > 0 && i < 4) ? '#8a5a4a' : sh(c, 0.15)][q]);
  }
  function frHead(paper, dazed) {                                     // three quarter view towards -x, about 1.5 high, centre of the face at 0,0
    var i, u, sk = paper ? '#ead9b4' : '#cf9468', dk = paper ? '#a8483a' : '#8a4a3c', hi = paper ? '#fff4d6' : '#f0bf8e', hair = paper ? '#4a3444' : '#2a1822';
    layer(function () {                                        // back hair: big curls, each a painted lock
      for (i = 0; i < 21; i++) { u = i / 20; var a = 2.35 - u * 3.5, r = 0.36 + (i % 3) * 0.05; frLock(0.08 + cos(a) * r, 0.1 + sin(a) * r, a - 0.35 - rnd(i) * 0.4, 0.42 + rnd(i * 3) * 0.2 + (u > 0.35 && u < 0.7 ? 0.12 : 0), 0.085 + rnd(i * 5) * 0.03, -1.5 - rnd(i * 7), sh(hair, (i % 3) * 0.13 - 0.1)); }
    }, { sand: 0.12, rim: 0.4 });
    layer(function () {
      var H = [-0.42, 0.42, -0.1, 0.56, 0.3, 0.5, 0.46, 0.2, 0.42, -0.2, 0.2, -0.52, -0.14, -0.68, -0.32, -0.6, -0.4, -0.36, -0.46, -0.05]; SG(H, sk, 0.5);
      clipS(H, function () {
        P([-0.4, 0.34, -0.1, 0.52, 0.1, 0.42, -0.1, 0.26], hi); P([-0.46, 0.0, -0.2, 0.0, -0.12, -0.14, -0.34, -0.2], hi); SG([-0.02, -0.12, 0.26, -0.02, 0.3, -0.34, 0.1, -0.5, -0.06, -0.34], sh(sk, -0.38), 0.3); P([-0.34, -0.5, -0.1, -0.46, 0.04, -0.64, -0.3, -0.7], sh(sk, 0.2));
        SG([0.22, 0.1, 0.36, 0.2, 0.44, 0.06, 0.38, -0.14, 0.26, -0.12], sh(sk, 0.1), 0.5); A(0.33, 0.04, 0.07, 0.5, 4.2, 0.025, dk);
        for (i = 0; i < 60; i++) dab(-0.4 + rnd(i) * 0.8, -0.6 + rnd(i * 3) * 1.1, 1.0 + (rnd(i * 7) - 0.5), 0.07 + rnd(i * 5) * 0.12, 0.009, [hi, dk, sh(sk, -0.3)][i % 3]);
        for (i = 0; i < 36; i++) dab(-0.36 + rnd(i) * 0.6, -0.62 + rnd(i * 3) * 0.26, -1.2 + rnd(i * 5) * 0.5, 0.05, 0.008, sh(hair, 0.2));      // a shadow of stubble
      });
      P([-0.38, 0.2, -0.26, 0.22, -0.34, -0.02, -0.56, -0.2, -0.5, -0.27, -0.28, -0.24, -0.22, -0.1], hi); P([-0.28, 0.2, -0.2, 0.1, -0.2, -0.14, -0.28, -0.26, -0.5, -0.27, -0.34, -0.2, -0.28, 0], sh(sk, -0.4));      // proud nose
      if (paper) { S([-0.44, -0.3, -0.24, -0.26, 0.0, -0.3, -0.04, -0.5, -0.22, -0.56, -0.4, -0.5], '#3a0c18'); P([-0.4, -0.31, -0.06, -0.31, -0.08, -0.36, -0.38, -0.36], '#f4e6c0'); SG([-0.32, -0.46, -0.16, -0.42, -0.06, -0.48, -0.2, -0.53], '#d8402e', 0.4); } else if (dazed) { SG([-0.36, -0.4, -0.2, -0.37, -0.06, -0.41, -0.12, -0.53, -0.24, -0.55, -0.33, -0.5], '#3a0e1a', 0.4); P([-0.32, -0.405, -0.12, -0.4, -0.14, -0.43, -0.3, -0.435], '#f4e6c0'); } else { S([-0.42, -0.39, -0.28, -0.375, -0.06, -0.37, -0.18, -0.43, -0.34, -0.43], '#5a1c22'); dab(-0.26, -0.46, 0.05, 0.2, 0.02, sh(sk, -0.2)); }
      for (i = 0; i < 44; i++) { u = i / 43; dab(-0.4 + u * 0.72, -0.56 - 0.1 * sin(u * 3) + u * u * 0.44 + (i % 4) * 0.02, -1.9 + u * 1.7, 0.17, 0.022, [hair, sh(hair, 0.35), sh(hair, -0.3)][i % 3]); }      // short beard along the jaw
      for (i = 0; i < 14; i++) dab(-0.4 + i * 0.026, -0.3 - abs(i - 5) * 0.006, i < 6 ? 0.5 : -0.4, 0.12, 0.018, i % 2 ? hair : sh(hair, 0.35)); for (i = 0; i < 12; i++) dab(-0.3 + i * 0.012, -0.66 - (i % 3) * 0.02, -1.7 + i * 0.03, 0.24, 0.02, i % 2 ? hair : sh(hair, 0.3));
      if (paper && !dazed) { for (i = 0; i < 9; i++) { dab(-0.44 + i * 0.022, 0.34 - i * 0.012, -0.5, 0.2, 0.03, '#2a1020'); dab(-0.12 + i * 0.04, 0.25 + i * 0.017, 0.4, 0.22, 0.032, '#2a1020'); } }
      for (i = 0; i < 10; i++) { u = i / 9; dab(-0.42 + u * 0.2, 0.285 + sin(u * 3) * 0.02 - (dazed ? 0.03 : 0), dazed ? -0.1 + u * 0.5 : 0.7 - u * 0.5, 0.15, 0.024, i % 2 ? hair : sh(hair, 0.4)); dab(-0.1 + u * 0.32, 0.3 + sin(u * 3) * 0.07, 0.7 - u * 1.2, 0.17, 0.026, i % 2 ? hair : sh(hair, 0.4)); }      // one eyebrow always up
      if (dazed) { [[-0.34, 0.12, 0.09], [0.02, 0.125, 0.12]].forEach(function (q, k) { S([q[0] - q[2], q[1], q[0], q[1] + 0.07, q[0] + q[2], q[1], q[0], q[1] - 0.06], '#f6ecd2'); C(q[0] + (k ? -0.03 : 0.03), q[1] + 0.03, 0.035, paper ? '#a83a2a' : '#7a4a24'); S([q[0] - q[2] * 1.1, q[1] + 0.01, q[0], q[1] + 0.1, q[0] + q[2] * 1.1, q[1] + 0.01, q[0], q[1] + 0.005], sh(sk, -0.15)); dab(q[0], q[1] + 0.008, 0, q[2] * 2.1, 0.02, '#1c0c18'); dab(q[0] + 0.01, q[1] - 0.09, 0.05, q[2] * 1.6, 0.02, sh(sk, -0.45)); }); }
      else { S([-0.43, 0.12, -0.34, 0.18, -0.25, 0.12, -0.34, 0.06], '#f6ecd2'); S([-0.1, 0.12, 0.02, 0.2, 0.15, 0.12, 0.02, 0.05], '#f6ecd2'); [[-0.36, 0.12], [-0.01, 0.125]].forEach(function (q) { C(q[0], q[1], 0.05, paper ? '#c8281e' : '#5a3a1c'); C(q[0], q[1], 0.032, paper ? '#ff7a4a' : '#9a6a2c'); C(q[0], q[1], 0.02, '#140a12'); C(q[0] - 0.018, q[1] + 0.02, 0.012, '#ffffff'); });
      dab(-0.34, 0.175, 0, 0.22, 0.02, '#1c0c18'); dab(0.02, 0.185, 0.02, 0.3, 0.022, '#1c0c18'); }
      A(-0.35, 0.11, 0.125, 0, TAU, 0.028, BRASS); A(0.02, 0.11, 0.165, 0, TAU, 0.03, BRASS); A(-0.35, 0.115, 0.13, 1.4, 3, 0.012, '#fff0c0'); A(0.02, 0.115, 0.17, 1.4, 3, 0.012, '#fff0c0'); L([-0.225, 0.14, -0.145, 0.14], 0.026, BRASS); L([0.185, 0.13, 0.34, 0.14], 0.022, BRASS); P([-0.08, 0.13, 0.0, 0.24, 0.05, 0.24, -0.05, 0.1], 'rgba(255,255,255,0.4)');
    }, { light: 0.4, sand: 0.25, sh: 0.05 });
    layer(function () {                                        // front curls and the red pen behind the ear
      for (i = 0; i < 12; i++) { u = i / 11; var x = lerp(0.42, -0.2, u), y = 0.36 + sin(u * 2.6) * 0.2; frLock(x, y, lerp(0.2, 2.5, u) + (rnd(i) - 0.5) * 0.4, 0.34 + rnd(i * 3) * 0.14, 0.08 + rnd(i * 5) * 0.025, u > 0.6 ? 1.5 : -1.7, sh(hair, 0.04 + (i % 3) * 0.12)); }
      frLock(-0.2, 0.5, 3.3, 0.3, 0.05, 1.2, sh(hair, 0.2));      // one curl always falls on his forehead
      bar(0.12, 0.02, 0.62, 0.3, 0.06, '#c8281e'); PG([0.12, 0.05, 0.02, -0.04, 0.15, -0.02], BRASS, 0.3);
    }, { sh: 0.03, sand: 0.12, rim: 0.45 });
  }
  function frWrite(b, x, y, w, h, s) {                         // what stands on the board: chalk, readable, or doodles
    var t = b.board ? String(b.board).split('\n').slice(0, 2) : null, i, m = 0, fs, ok = b.boardOk;
    if (!t) { for (i = 0; i < 6; i++) { al(0.55); dab(x - w * 0.24 + (i % 2) * 0.1, y + h * 0.28 - i * h * 0.1, 0.02, w * (0.3 + rnd(i) * 0.25), 0.02, '#e8e4d0'); } A(x + w * 0.27, y - h * 0.05, h * 0.16, 0, 5.6, 0.025, '#e8e4d0'); al(1); return; }
    if (ECHO) return;
    t.forEach(function (q) { m = max(m, q.length); }); fs = min(h * (t.length > 1 ? 0.4 : 0.52), w * 1.5 / max(4, m));
    g.save(); g.translate(x, y); g.scale(fs / 40 * MIR, -fs / 40); g.font = 'bold 40px "Chalkboard SE", "Comic Sans MS", "Marker Felt", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fbf6e2';
    for (i = 0; i < t.length; i++) g.fillText(t[i], 0, (i - (t.length - 1) / 2) * 44, w * 40 / fs * 0.94);
    g.restore();
    if (ok === true) L([x + w * 0.3, y - h * 0.26, x + w * 0.36, y - h * 0.38, x + w * 0.46, y - h * 0.1], 0.1, '#7ae04a'); else if (ok === false) { L([x + w * 0.32, y - h * 0.4, x + w * 0.45, y - h * 0.16], 0.1, '#ff4a34'); L([x + w * 0.45, y - h * 0.4, x + w * 0.32, y - h * 0.16], 0.1, '#ff4a34'); }
  }
  function frBoard() { return bake('frB', [-1.55, -1.1, 1.55, 1.1], function () { layer(function () { PG([-1.42, -0.92, 1.4, -0.98, 1.46, 0.95, -1.38, 0.98], '#8a5a30', 0.5); PG([-1.25, -0.74, 1.23, -0.8, 1.27, 0.77, -1.21, 0.8], '#2c4a42', 0.35); var i; for (i = 0; i < 22; i++) dab(-1.0 + rnd(i) * 2, -0.6 + rnd(i * 3) * 1.2, 0.2 + rnd(i * 5) * 0.4, 0.7, 0.07, 'rgba(226,232,214,0.07)'); for (i = 0; i < 20; i++) dab(-1.3 + rnd(i) * 2.6, i % 2 ? -0.86 : 0.88, 0, 0.5, 0.014, i % 3 ? '#4a2c1c' : '#c9945a'); [[-1.32, -0.84], [1.32, -0.9], [1.36, 0.86], [-1.3, 0.89]].forEach(function (q) { SP(q[0], q[1], 0.06, BRASS); }); PG([-0.5, -1.02, 0.5, -1.05, 0.5, -0.95, -0.5, -0.92], '#a8703a', 0.4); R(-0.3, -0.95, 0.2, 0.05, '#f4eedc'); R(0.0, -0.95, 0.14, 0.05, '#e8a0a0'); }); }); }
  function frPen(k) { return bake('frP' + k, [-0.4, -0.35, 4.0, 0.35], function () { layer(function () { CY(0.75, -0.2, 2.7, 0.4, '#c8281e'); CY(3.4, -0.2, 0.3, 0.4, '#5a1018'); CY(0.6, -0.21, 0.18, 0.42, BRASS); PG([0.62, 0.19, 0.0, 0.03, 0.0, -0.03, 0.62, -0.19], '#d8c8a0', 0.5); PG([0.16, 0.06, -0.12, 0, 0.16, -0.06], '#a01420', 0.3); bar(2.1, 0.23, 3.5, 0.25, 0.07, BRASS); for (var i = 0; i < 16; i++) dab(0.9 + rnd(i) * 2.4, -0.12 + rnd(i * 3) * 0.24, 0.02, 0.4, 0.014, i % 2 ? '#ff7a5a' : '#6a1018'); }); }); }
  function frScarf(x, y, n, len, w) {                          // red scarf in the wind, live, two tones on twos
    var i, u, p = [], q = [], t = tw(); for (i = 0; i <= n; i++) { u = i / n; p.push(x + u * len, y + sin(u * 5 - t * 5) * 0.28 * u * len * 0.5 + u * 0.35); } for (i = n; i >= 0; i--) q.push(p[i * 2], p[i * 2 + 1] - w * (1 - 0.3 * i / n)); P(p.concat(q), '#8a1c22'); for (i = 0; i < n; i++) if (i % 2) P([p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3], p[i * 2 + 2], p[i * 2 + 3] - w * 0.55, p[i * 2], p[i * 2 + 1] - w * 0.6], '#d8402e');
    for (i = 0; i < 4; i++) dab(p[n * 2] + 0.12, p[n * 2 + 1] - i * w * 0.2, 0.1 + sin(t * 9 + i) * 0.3, 0.3, 0.025, '#d8402e');
  }
  function frArm(x, y, hx, hy, c, k, id) {                     // corduroy sleeve with an elbow patch, hand at the end
    var mx = (x + hx) / 2 + 0.12 * k, my = (y + hy) / 2 - 0.22 * k, i; function seg(q) { return bake('frS' + id + q, [-0.2, -0.3, 1.2, 0.3], function () { layer(function () { PG([-0.1, 0.2, 0.5, 0.23, 1.05, 0.16, 1.06, -0.15, 0.5, -0.21, -0.1, -0.18], c, 0.55); for (i = 0; i < 9; i++) dab(0.48, -0.16 + i * 0.04, 0.0, 1.05, 0.009, sh(c, i % 2 ? 0.4 : -0.5)); if (q) SG([-0.12, 0.15, 0.2, 0.15, 0.26, -0.12, -0.1, -0.14], '#8a5a34', 0.5); else return; CY(0.96, -0.17, 0.12, 0.34, '#efe6cc'); }); }); }
    put(seg(0), x, y, atan2(my - y, mx - x), sqrt((mx - x) * (mx - x) + (my - y) * (my - y)), k); put(seg(1), mx, my, atan2(hy - my, hx - mx), sqrt((hx - mx) * (hx - mx) + (hy - my) * (hy - my)), k * 0.9);
  }
  function frDesk(b, V, D) {
    var ST = V.stun, wu = V.wu, na = V.na, i, u, thr = b.throwT > 0 ? clamp(b.throwT / 0.45, 0, 1) : 0, slam = b.slamT > 0 ? 1 : 0, bob = ST ? 0 : sin(T * 13) * 0.02, w = num(b.wheel, T * 3), tilt = ST ? -0.07 : sin(T * 1.8) * 0.012, up = max(wu, thr);
    for (i = 0; i < 3; i++) { u = [-1.9, 0.1, 1.9][i]; var wob = i === 2 ? sin(T * 19) * 0.09 : 0; g.save(); g.translate(u + wob, 0.32); g.rotate(-w + i); put(bake('frW', [-0.4, -0.4, 0.4, 0.4], function () { SP(0, 0, 0.32, '#4b4048'); gear(0, 0, 0.2, 8, BRASS, 0, 0); C(0, 0, 0.06, '#1c0c18'); }), 0, 0); g.restore(); bar(u + wob, 0.36, u, 0.85, 0.13, '#7a7f86'); }
    g.save(); g.translate(0, bob); g.rotate(tilt);
    frScarf(-0.3, 3.35, 9, 3.6, 0.26);      // behind the board: the word stays free
    bar(1.35, 1.9, 1.42, 5.15, 0.14, '#6d4a2c'); bar(0.4, 4.75, 2.5, 4.8, 0.09, '#6d4a2c');      // mast and yard
    L([0.35, 4.75, -1.9, 2.0], 0.03, '#c9a878'); L([2.5, 4.8, 1.95, 1.9], 0.03, '#c9a878');
    g.save(); g.translate(1.5, 3.7); g.rotate(sin(T * 1.7) * 0.025); put(frBoard(), 0, 0, 0, 0.93); frWrite(b, 0, 0, 2.2, 1.3); if (b.quizT > 0) glow(0, 0, 1.9, 1.2, CYAN, 0.35); g.restore();
    var hx = lerp(-1.75, -1.2, up) - (thr ? (1 - thr) * 0.7 : 0), hy = lerp(2.75, 3.75, up) - (ST ? 0.7 : 0); frArm(-0.1, 2.95, 0.55, ST ? 2.2 : 2.55 + sin(T * 2) * 0.03, '#6d4a34', 0.9, 'd');
    put(bake('frC', [-0.25, -0.1, 0.35, 0.4], function () { layer(function () { PG([-0.14, 0, 0.12, 0, 0.18, 0.26, -0.18, 0.26], '#f4ecd8', 0.5); A(0.19, 0.14, 0.07, -1.5, 1.5, 0.035, '#e0d4b8'); CY(-0.22, -0.05, 0.44, 0.05, '#e0d4b8'); E(0, 0.25, 0.14, 0.03, '#3a1c14'); }); }, { line: 0.02 }), 0.62, ST ? 2.25 : 2.6, -tilt); steam(0.62, ST ? 2.6 : 2.95, 0.15, 0.6, 0.3, 0.6);      // the espresso never spills
    put(bake('frT', [-1.0, 1.7, 0.7, 3.6], function () {       // corduroy jacket, waistcoat, tie, dust of a thousand boards
      layer(function () { var H = [-0.62, 1.8, -0.66, 2.6, -0.52, 3.2, -0.24, 3.38, 0.14, 3.34, 0.4, 3.1, 0.46, 2.4, 0.4, 1.8]; PG(H, '#6d4a34', 0.55); clipP(H, function () { for (i = 0; i < 26; i++) dab(-0.66 + i * 0.045, 2.5, PI / 2, 1.8, 0.009, i % 2 ? '#a07850' : '#3a2230'); }); });
      layer(function () { PG([-0.52, 3.2, -0.2, 3.3, -0.12, 1.85, -0.5, 1.85], '#efe6cc', 0.4); PG([-0.5, 2.7, -0.14, 2.62, -0.12, 1.85, -0.5, 1.85], '#3f5a58', 0.5); PG([-0.4, 3.16, -0.28, 3.18, -0.26, 2.62, -0.34, 2.5, -0.42, 2.62], '#c8281e', 0.4); for (i = 0; i < 4; i++) SP(-0.3, 2.44 - i * 0.16, 0.03, BRASS); PG([-0.2, 3.34, 0.12, 3.05, -0.02, 2.75, -0.18, 2.4], '#8a6040', 0.5); PG([-0.52, 3.24, -0.66, 2.95, -0.54, 2.5], '#8a6040', 0.5); PG([0.06, 2.62, 0.34, 2.66, 0.34, 2.4, 0.08, 2.36], '#5a3a2c', 0.4); PG([0.12, 2.62, 0.2, 2.82, 0.3, 2.64], '#c8281e', 0.4); });
      layer(function () { SG([-0.56, 3.2, -0.5, 3.48, 0.0, 3.54, 0.36, 3.36, 0.3, 3.1, -0.1, 3.18, -0.42, 3.06], '#b02a28', 0.6); for (i = 0; i < 12; i++) dab(-0.46 + i * 0.065, 3.3, 1.3 - i * 0.04, 0.26, 0.02, i % 2 ? '#e86a4a' : '#5a1020'); });
      for (i = 0; i < 24; i++) dab(-0.6 + rnd(i) * 1.0, 2.7 + rnd(i * 3) * 0.6, rnd(i) * 3, 0.09, 0.02, 'rgba(244,238,220,0.35)');
    }), 0, 0);
    put(bake('frH' + (ST ? 's' : (wu > 0.35 || thr > 0 || slam ? 'a' : '')), [-0.95, -0.95, 1.15, 1.2], function () { frHead(0, ST); }, { light: 0.4, s: 1.5 }), ST ? -0.42 : -0.28, ST ? 3.78 + sin(T * 1.5) * 0.03 : 3.98, (ST ? 0.42 + sin(T * 1.5) * 0.04 : sin(T * 1.9) * 0.04 - 0.09 + 0.1 * wu), 0.92); if (wu > 0.4 && !ST) { glow(-0.6, 4.09, 0.3, 0.25, RED, wu); glow(-0.27, 4.09, 0.35, 0.3, RED, wu); }
    put(bake('fr0', [-2.75, 0.55, 2.35, 2.9], function () {    // the desk: heavy old wood, drawers, books, globe, horn
      layer(function () { PG([-2.2, 0.72, 2.05, 0.7, 1.98, 1.75, -2.12, 1.78], '#7a4a2a', 0.5); PG([-2.4, 1.72, 2.2, 1.7, 2.24, 1.92, -2.44, 1.94], '#9a6236', 0.5); for (i = 0; i < 40; i++) dab(-2 + rnd(i) * 3.9, 0.8 + rnd(i * 3) * 1.0, (rnd(i * 5) - 0.5) * 0.08, 0.7, 0.014, i % 2 ? '#c98a4e' : '#3a1c20'); });
      layer(function () { [[-1.95, 1.3, 1.0], [-1.95, 0.84, 1.0], [0.85, 1.3, 1.0], [0.85, 0.84, 1.0]].forEach(function (q, k) { PG([q[0], q[1], q[0] + q[2], q[1], q[0] + q[2], q[1] + 0.36, q[0], q[1] + 0.36], '#8a5630', 0.5); SP(q[0] + 0.5, q[1] + 0.18, 0.055, BRASS); if (k === 2) { PG([q[0] + 0.1, q[1] + 0.3, q[0] + 0.4, q[1] + 0.52, q[0] + 0.62, q[1] + 0.3], '#f2e8cc', 0.3); } }); PG([-0.78, 0.86, 0.7, 0.86, 0.7, 1.62, -0.78, 1.62], '#5a3424', 0.5); SG([-0.4, 1.24, -0.04, 1.52, 0.32, 1.24, -0.04, 0.96], '#c8281e', 0.5); A(-0.04, 1.24, 0.17, 0, TAU, 0.045, '#f2e8cc'); L([-0.14, 1.24, -0.06, 1.15, 0.08, 1.35], 0.045, '#f2e8cc'); });
      layer(function () { [['#3f5a58', 0], ['#a83a26', 0.14], ['#c9a02c', 0.26]].forEach(function (q, k) { PG([0.95 + k * 0.05, 1.92 + q[1], 1.95 - k * 0.06, 1.92 + q[1], 1.95 - k * 0.06, 2.05 + q[1], 0.95 + k * 0.05, 2.05 + q[1]], q[0], 0.45); R(1.0 + k * 0.05, 1.95 + q[1], 0.06, 0.08, '#f2e8cc'); }); bar(-1.35, 1.92, -1.35, 2.1, 0.07, BRASS); SP(-1.35, 2.36, 0.25, '#4a7a86'); SG([-1.5, 2.44, -1.36, 2.54, -1.28, 2.38, -1.42, 2.26], '#a8904a', 0.4); A(-1.35, 2.36, 0.29, -1.2, 1.9, 0.035, BRASS); });
      layer(function () { bar(-2.2, 1.9, -2.2, 2.2, 0.09, '#7a7f86'); PG([-2.05, 2.42, -2.05, 2.18, -2.4, 2.04, -2.68, 1.9, -2.68, 2.72, -2.4, 2.56], '#c9a02c', 0.6); PG([-2.68, 1.9, -2.58, 2.3, -2.68, 2.72, -2.74, 2.3], '#4a2c1c', 0.3); for (i = 0; i < 8; i++) dab(-2.3, 2.12 + i * 0.05, (i - 3.5) * 0.09, 0.6, 0.012, i % 2 ? '#fff0b0' : '#6a4a14'); });
      chips(-2.2, 0.75, 4.2, 1.1, 26, 4);
    }));
    bar(-2.3, 1.9, -2.3, 3.0, 0.07, '#7a7f86'); put(bake('frL', [-0.5, -0.4, 0.3, 0.3], function () { layer(function () { PG([0.12, 0.16, -0.06, 0.2, -0.36, -0.1, -0.12, -0.28, 0.16, -0.02], '#3f5a58', 0.5); C(-0.24, -0.18, 0.1, '#ffe9a8'); }); }), -2.3, 3.0, b.lampT > 0 ? sin(T * 2) * 0.3 : 0); if (b.lampT > 0 || na === 'register') glow(-2.55, 2.82, 0.9, 0.9, '#ffe9a8', b.lampT > 0 ? 1 : wu);
    frArm(-0.45, 3.0, hx, hy, '#7a5438', 1, 'f'); g.save(); g.translate(hx, hy); g.rotate(ST ? -1.2 : 0.35 - up * 0.6); put(bake('frHn', [-0.2, -0.2, 0.25, 0.2], function () { SG([-0.12, 0.09, 0.05, 0.12, 0.17, 0.04, 0.16, -0.08, 0, -0.12, -0.13, -0.07], '#cf9468', 0.5); for (i = 0; i < 4; i++) dab(0.08, 0.07 - i * 0.05, 0.1, 0.16, 0.012, '#7a3a30'); }, { line: 0.02 }), 0, 0);
    if (!ST) { if (na === 'dictionary' || slam) put(bake('frD', [-0.6, -0.1, 0.6, 1.0], function () { layer(function () { PG([-0.42, 0, 0.42, 0, 0.44, 0.84, -0.4, 0.86], '#a83a26', 0.5); PG([0.42, 0.04, 0.5, 0.08, 0.5, 0.8, 0.44, 0.84], '#f2e8cc', 0.3); R(-0.3, 0.02, 0.05, 0.82, BRASS); R(-0.14, 0.5, 0.44, 0.09, BRASS); R(-0.14, 0.36, 0.3, 0.05, BRASS); chips(-0.4, 0.05, 0.8, 0.75, 14, 5); }); }), 0, 0.05, 0.2); else put(frPen('s'), -0.78, 0.42, -0.5, 0.36); }
    g.restore(); if (wu > 0 && !ST) glow(hx - 0.1, hy + 0.15, 0.9, 0.9, RED, wu * 0.8);
    put(dmgSp('fr', D, [-2.2, 0.7, 2.1, 2.0], function (k) { crack([-1.2, 1.9, -1.05, 1.5, -1.3, 1.1], 0); if (k > 1) { hole(1.4, 1.2, 0.5, 0.4, 4); crack([0.3, 1.9, 0.5, 1.5, 0.35, 1.2], 1); } }));
    g.restore();
    if (b.dustT > 0 || na === 'chalkcloud') for (i = 0; i < 7; i++) { u = (tw() * 1.1 + i / 7) % 1; puff(-1.6 - u * 2.6, 2.6 + sin(i * 3) * 0.5 + u * 0.3, 0.3 + u * 0.7, 0.8 * (1 - u) * (b.dustT > 0 ? 1 : wu), '#e8e2d0', i); }
    if (b.sayT > 0 || na === 'dictation') for (i = 0; i < 3; i++) { u = (tw() * 2 + i / 3) % 1; al(1 - u); A(-2.75, 2.3, 0.25 + u, PI * 0.75, PI * 1.25, 0.07, '#ffe9a8'); } al(1);
    if (b.rollT > 0) for (i = 0; i < 3; i++) puff(-2.6 - i * 0.3, 0.25, 0.3, 0.6, '#e8dcc0', i);
    if (D > 1) smoke(1.4, 1.5, 0.6, 0.3, null, 0.6, 3);
    weak(b, 1.9, 0.45, 0.28);
  }
  function frSheet(k) {                                        // an exam paper: lines of ink, red corrections, a dog ear
    return bake('frE' + k, [-0.5, -0.65, 0.5, 0.65], function () { layer(function () {
      var i, q; PG([-0.4, -0.52, 0.3 + k * 0.04, -0.55, 0.42, -0.4, 0.4, 0.5, -0.36 - k * 0.03, 0.54], ['#f2e6c6', '#e2d0a6', '#f6eed8', '#d6c094'][k], 0.35); PG([0.3, -0.55, 0.42, -0.4, 0.28, -0.4], '#b89c6c', 0.3);
      for (i = 0; i < 9; i++) { q = 0.4 - i * 0.095; dab(-0.02 - rnd(i + k) * 0.08, q, 0.03 * (rnd(i * 3 + k) - 0.5), 0.52 + rnd(i * 5 + k) * 0.14, 0.012, '#4a4a6a'); if ((i + k) % 3 === 0) { dab(0.02 + rnd(i) * 0.1, q - 0.02, 0.05, 0.34, 0.02, '#d42a1e'); L([0.26, q + 0.03, 0.34, q - 0.05], 0.024, '#d42a1e'); L([0.34, q + 0.03, 0.26, q - 0.05], 0.024, '#d42a1e'); } }
      if (k === 1) A(0.12, 0.12, 0.17, 0.3, 6.2, 0.03, '#d42a1e');
    }); }, { line: 0.02 });
  }
  function frPaper(b, V, D) {
    var ST = V.stun, wu = V.wu, na = V.na, i, u, a, s, sig = na === 'sig_penna' ? wu : 0, thr = b.throwT > 0 ? clamp(b.throwT / 0.45, 0, 1) : 0, col = ST ? CYAN : RED, up = max(sig, thr, na === 'redpens' || na === 'dictionary' ? wu * 0.6 : 0), bow = ST ? 0.07 : sin(T * 1.1) * 0.018;
    glow(0, 4, 4.4, 4.6, col, 0.22 + 0.08 * sin(T * 3));
    for (i = 0; i < 16; i++) { a = i * TAU / 16 + T * 0.5; s = sin(a); if (s > 0) continue; put(frSheet(i % 4), cos(a) * (2.7 + (i % 3) * 0.35), 1.0 + (i % 5) * 1.35 + s * 0.4, T * 1.3 + i * 2, 0.62 + 0.4 * abs(sin(T * 2 + i)), 0.8); }      // sheets circling behind him
    for (i = 0; i < 9; i++) { u = (tw() * 1.2 + i / 9) % 1; puff(sin(i * 2.2) * 2.3 + u * 0.8, 0.25 + u * 0.7, 0.35 + u * 0.35, 0.7 * (1 - u), '#d8b888', i); }
    g.save(); g.translate(0, ST ? -0.3 : 0); g.rotate(bow);
    frScarf(0.35, 5.75, 11, 3.3, 0.5);
    s = 5.95 + sin(T * 1.6) * 0.06; var bx = ST ? 2.3 : 2.0, by = ST ? 4.6 : s; frArm(0.95, 5.0, bx - 0.1, by - 0.75, '#b89c6c', 1.7, 'q');      // the arm that carries the board
    put(bake('fr1', [-3.3, -0.1, 3.3, 6.0], function () {       // a coat of a thousand exams
      layer(function () { SG([-1.5, 5.3, -0.6, 5.7, 0.7, 5.6, 1.5, 5.1, 1.75, 3.9, 1.5, 2.6, 2.2, 1.2, 2.5, 0.2, 0.9, 0.5, 0, 0.15, -1.0, 0.5, -2.4, 0.15, -2.1, 1.3, -1.5, 2.6, -1.75, 4.0], '#6a4a4c', 0.55); });
      // sheets like feathers: they hang from the shoulders, close at the waist, and whirl out at the hem
      for (var row = 0; row < 11; row++) layer(function () { var y = 0.35 + row * 0.47, hw = y < 2.7 ? lerp(2.75, 1.0, y / 2.7) : lerp(1.0, 1.7, clamp((y - 2.7) / 1.9, 0, 1)), n = Math.max(4, Math.round(hw * 3.1)); for (i = 0; i < n; i++) { var x = lerp(-hw, hw, (i + (row % 2) * 0.5 + 0.1) / n), e = x / hw, k = (row * 3 + i * 5) % 4, r = (y < 2.7 ? 0.42 : -0.3) * e + (rnd(row * 7 + i) - 0.5) * 0.45 + (abs(e) > 0.75 ? e * 0.35 : 0), q; g.save(); g.translate(x, y + (rnd(i * 3 + row) - 0.5) * 0.25); g.rotate(r); q = 0.72 + rnd(i + row) * 0.4; g.scale(q, q);
        PG([-0.36, -0.62, -0.05, -0.56, 0.1, -0.68, 0.38, -0.55, 0.42, 0.42, -0.38, 0.5], ['#f6ecd0', '#e4d2a8', '#fbf4e0', '#d2ba8a'][k], 0.24); P([0.38, -0.55, 0.2, -0.5, 0.36, -0.36], '#a88a5c'); for (var l = 0; l < 7; l++) { dab(-0.02, 0.36 - l * 0.12, (rnd(l + i) - 0.5) * 0.04, 0.6, 0.015, '#5a5674'); if ((l + i * 2 + row) % 5 === 0) { dab(0, 0.33 - l * 0.12, 0.05, 0.46, 0.028, '#e02c1e'); L([0.24, 0.4 - l * 0.12, 0.34, 0.3 - l * 0.12], 0.034, '#e02c1e'); L([0.34, 0.4 - l * 0.12, 0.24, 0.3 - l * 0.12], 0.034, '#e02c1e'); } } if ((row * 5 + i) % 9 === 0) A(0, 0, 0.22, 0.3, 6.1, 0.035, '#e02c1e'); g.restore(); } }, { sh: 0.11, light: 0.12, sand: 0.12, rim: 0.6 });
      layer(function () { PG([-1.55, 5.2, -0.5, 5.75, -0.2, 4.7, -0.7, 4.1, -1.35, 4.4], '#8a6040', 0.55); PG([1.5, 5.05, 0.6, 5.7, 0.1, 4.7, 0.6, 4.0, 1.3, 4.3], '#6d4a34', 0.55); for (i = 0; i < 40; i++) dab((i % 2 ? 0.85 : -0.95) + (rnd(i) - 0.5) * 0.9, 4.75 + (rnd(i * 3) - 0.5) * 0.9, PI / 2, 0.5, 0.012, i % 3 ? '#b88a5a' : '#3a2230'); PG([-1.12, 2.62, 1.1, 2.52, 1.12, 2.74, -1.1, 2.84], '#5a3424', 0.5); PG([-0.2, 2.5, 0.24, 2.48, 0.26, 2.84, -0.18, 2.86], BRASS, 0.5); });
    }, { light: 0.6 }), 0, 0, 0, 1, 1 + 0.01 * sin(T * 2.2));
    for (i = 0; i < 7; i++) { a = 0.5 + 0.5 * sin(T * 4 + i * 1.7); al(0.35 + 0.5 * a); dab([-1.1, 0.9, -0.7, 1.2, -1.4, 0.3, 1.0][i], [1.4, 1.1, 2.7, 2.6, 3.6, 0.9, 3.5][i], [0.1, -0.1, 0.15, -0.2, 0.1, 0.05, -0.1][i], 0.75, 0.05, ST ? CYAN : '#ff5a3a'); } al(1);      // corrections that still burn
    put(dmgSp('frp', D, [-2, 0.4, 2, 5.4], function (k) { for (i = 0; i < k * 3; i++) { SG([-1.2 + rnd(i) * 2.3, 1.0 + rnd(i * 3) * 3.6, -0.8 + rnd(i) * 2.3, 1.5 + rnd(i * 3) * 3.6, -0.6 + rnd(i) * 2.3, 0.9 + rnd(i * 3) * 3.6], '#7a4a34', 0.3); for (u = 0; u < 9; u++) dab(-0.85 + rnd(i) * 2.3 + (rnd(u + i) - 0.5) * 0.5, 1.2 + rnd(i * 3) * 3.6 + (rnd(u * 3 + i) - 0.5) * 0.4, rnd(u) * 6, 0.3, 0.09, u % 3 ? '#4a2430' : '#a86a3c'); dab(-0.85 + rnd(i) * 2.3, 1.2 + rnd(i * 3) * 3.6, i, 0.6, 0.03, '#e2741c'); } }));
    a = 1 + 0.06 * sin(T * 5); glow(0, 3.9, 1.1 * a, 1.1 * a, col, 0.8); put(bake('frG', [-0.75, -0.75, 0.75, 0.75], function () { layer(function () { var p = [], j; for (j = 0; j < 28; j++) { u = j / 28 * TAU; s = j % 2 ? 0.58 : 0.5; p.push(cos(u) * s, sin(u) * s); } PG(p, '#b81e1c', 0.55); A(0, 0, 0.42, 0, TAU, 0.04, '#ff8a5a'); for (j = 0; j < 12; j++) dab(cos(j) * 0.3, sin(j) * 0.3, j + 1.5, 0.24, 0.018, j % 2 ? '#e8603a' : '#5a0f1c'); L([-0.2, 0.0, -0.06, -0.17, 0.24, 0.22], 0.09, '#ffe2b0'); }); }), 0, 3.9, 0.12, a); if (isWeak(b) || CTR) weak(b, 0, 3.9, 0.42);
    // head: the same man, twice as large, paper skin, eyes full of red ink
    if (ST) bar(0.2, 5.3, -0.1, 6.0, 0.6, '#b89c6c'); put(bake('frH1' + (ST ? 's' : (wu > 0.2 || thr > 0 || b.st === 'atk' ? 'a' : '')), [-0.95, -0.95, 1.15, 1.2], function () { frHead(1, ST); }, { light: 0.4, s: 1.7 }), ST ? -0.55 : -0.2, ST ? 6.25 + sin(T * 1.5) * 0.05 : 6.9, ST ? 0.42 + sin(T * 1.5) * 0.04 : sin(T * 1.5) * 0.04 - 0.08 * wu, 1.65);
    if (!ST) { glow(-0.8, 7.1, 0.6, 0.45, RED, 0.6 + 0.4 * wu); glow(-0.18, 7.1, 0.7, 0.55, RED, 0.6 + 0.4 * wu); }
    g.save(); g.translate(bx, by); g.rotate(sin(T * 1.4) * 0.03 + (ST ? 0.3 : 0)); g.scale(1.2, 1.2); put(frBoard(), 0, 0, 0, 0.9); frWrite(b, 0, 0, 2.2, 1.3); g.restore();
    // the great red pen
    var hx = lerp(-2.1, -3.15, min(1, up * 2.2)), hy = lerp(4.6, 7.0, sig * sig) + (thr ? thr * 0.8 : 0) + sin(T * 1.9) * 0.05, pr = lerp(0.25, 1.3, min(1, sig * 1.6)); if (ST) { hx = -2.0; hy = 2.4; pr = 1.2; }
    if (sig > 0) for (i = 2; i > 0; i--) (function (k) { faint(0.22 * sig, function () { var q = pr - k * 0.1; put(frPen('g'), hx - cos(q) * 1.6, hy - sin(q) * 1.6 + k * 0.15, q, 1.0, 1.5); }); }(i));
    g.save(); g.translate(hx, hy); g.rotate(pr); put(frPen('g'), -1.6, 0, 0, 1.0, 1.5); g.restore(); if (sig > 0) glow(hx, hy, 2.6, 1.4, RED, sig);
    frArm(-1.25, 4.9, hx, hy, '#ccb488', 1.7, 'r'); put(bake('frHg', [-0.4, -0.4, 0.45, 0.4], function () { layer(function () { SG([-0.26, 0.2, 0.1, 0.27, 0.34, 0.1, 0.32, -0.16, 0, -0.26, -0.28, -0.15], '#ead9b4', 0.5); for (i = 0; i < 4; i++) { dab(0.14, 0.16 - i * 0.1, 0.08, 0.34, 0.026, '#8a5a4a'); dab(0.12, 0.13 - i * 0.1, 0.08, 0.26, 0.014, '#fff4d6'); } }); }), hx, hy, 0.2 + up * 0.5);
    g.restore();
    for (i = 0; i < 16; i++) { a = i * TAU / 16 + T * 0.5; s = sin(a); if (s <= 0 || (ST || CTR) && abs(cos(a)) < 0.4 && i % 4 > 1) continue; put(frSheet(i % 4), cos(a) * (2.7 + (i % 3) * 0.35), 0.7 + (i % 4) * 1.0 - s * 0.4, T * 1.5 + i * 2, 0.6 + 0.35 * abs(sin(T * 2 + i)), 0.75); }
    if (D > 1) { fire(1.3, 2.4, 0.18, 0.6, 3); smoke(1.3, 2.9, 0.7, 0.2, null, 0.7, 4); } if (D > 2) { fire(-1.2, 1.4, 0.24, 0.8, 5); sparks(0.2, 4.0, 0.3); }
  }
  function examVeil(m) {                                       // the storm of exam papers; the finished giant stands free at the end
    if (m < 0.08 || m > 0.95 || ECHO || DENSE) return;
    var t = tw(), a = min(1, (m - 0.08) / 0.16) * min(1, (0.95 - m) / 0.12), u = clamp((m - 0.08) / 0.74, 0, 1), i, q, r, z, k = 1 / 40, cy; u = u * u * (3 - 2 * u); cy = 3.2 + 1.0 * u;
    vp('exam_back', 0, cy, k * (0.6 + 0.6 * u) * (1 + 0.04 * sin(t * 15)), -t * 0.5, a); vp('exam_whirl', 0, cy - 0.3, k * (0.48 + 0.44 * u), -t * 2.8, a * 0.8, k * (0.38 + 0.4 * u));
    vp('exam_giant', 0.05 * sin(t * 41), 0, k * (0.34 + 0.6 * u), 0, a); vp('exam_whirl', 0, cy + 0.25 * u, k * (0.68 + 0.62 * u), t * 2.0, a, k * (0.6 + 0.66 * u));
    for (i = 0; i < 16; i++) { q = i * 2.4 + t * (1.6 + i % 3 * 0.5); r = 2.4 + 2.5 * u + (i % 4) * 0.4; z = k * (0.55 + i % 3 * 0.16); vp(i % 5 === 4 ? 'exam_ink' : 'exam_sheet' + i % 3, cos(q) * r, cy + sin(q) * r * 0.95, z, q + t * 2, a, z * (0.35 + 0.65 * abs(sin(t * 4 + i)))); }
  }
  function francesco(b, V) {
    var f = b.form || (V.ph >= 3 ? 'paper' : 'desk'), m = clamp(num(b.morph, f === 'paper' ? 1 : 0), 0, 1), i, u, s;
    if (f === 'desk') { frDesk(b, V, V.D); return; }
    if (f === 'paper') { frPaper(b, V, V.D > 1 ? V.D - 1 : 0); return; }
    // the final exam: every paper in the school flies to him
    glow(0, 3.4, 4.6, 4.8, RED, 0.3 + 0.4 * m); u = m * m * (3 - 2 * m);
    if (m < 0.6) faint(clamp((0.6 - m) / 0.25, 0, 1), function () { frDesk(b, V, 1); });
    if (m > 0.3) { g.save(); s = 0.5 + 0.5 * u; g.scale(s, s); faint(clamp((m - 0.3) / 0.3, 0, 1), function () { frPaper(b, V, 0); }); g.restore(); }
    for (i = 0; i < 34; i++) { s = i * 2.4 + T * 2.6 + m * 5; u = (1 - m) * (3.5 + (i % 5) * 0.8) + 1.5 + (i % 3) * 0.4; put(frSheet(i % 4), cos(s) * u, 0.5 + (i % 9) * 0.85 + sin(s) * 0.5, T * 3 + i, 0.45 + 0.45 * abs(sin(T * 4 + i)), 0.8); }
    examVeil(m);
  }
  // ================================================================ the wind-up knight on his tin horse (world 4, common enemy): ground point (0, 0), looks to +x
  function automa(b, V) {
    var ST = b.st === 'flat' || V.stun, LU = b.st === 'lunge', sp = num(b.spring, 1), M = ST ? 's' : (LU ? 'a' : ''), ga = ST ? 0 : sin(num(b.x, 0) * 2.1) * 0.09, rot = -num(b.x, 0) * 2.6 * num(b.dir, 1), i, q = tw();
    wheel(V, -0.42, 0.22, 0.2, rot + 1, '#5a4636', 0, 'spoke'); wheel(V, 0.98, 0.22, 0.2, rot + 2, '#5a4636', 0, 'spoke');
    put(bake('au1', [-1.25, 0.1, 1.55, 0.62], function () {      // the board on wheels: worn planks, a tin rim, a torn pull cord
      layer(function () { Q([1.2, 0.36, 1.36, 0.3, 1.42, 0.18, 1.34, 0.13], 0.045, '#8a6a42'); PG([-1.12, 0.26, 1.22, 0.24, 1.3, 0.34, 1.2, 0.45, -1.06, 0.46, -1.16, 0.36], '#7a3a28', 0.5); L([-1.04, 0.36, 0.1, 0.355, 1.2, 0.34], 0.018, '#3a1820'); P([-1.12, 0.26, 1.22, 0.24, 1.27, 0.3, -1.14, 0.32], 'rgba(48,20,52,0.45)'); });
      layer(function () { PG([-1.1, 0.42, 1.22, 0.41, 1.2, 0.475, -1.06, 0.485], BRASS, 0.5); rv(-0.98, 0.45, 1.1, 0.44, 9, 0.018); PG([0.2, 0.25, 0.46, 0.25, 0.44, 0.44, 0.22, 0.43], '#6d7a76', 0.4); rv(0.25, 0.3, 0.41, 0.3, 2, 0.016); });
    }));
    for (i = 0; i < 3; i++) { var on = !ST && sp > i * 0.34 + 0.05, lx = -0.27 + i * 0.29; C(lx, 0.35, 0.085, '#24161a'); A(lx, 0.35, 0.078, 0, TAU, 0.022, BRASS); C(lx, 0.35, 0.056, on ? '#ffd34d' : '#4a382e'); if (on) { C(lx - 0.015, 0.365, 0.02, '#fff6d0'); glow(lx, 0.35, 0.22, 0.22, '#ffd34d', 0.5); } }
    g.save(); g.translate(0, ga); if (ST) g.translate(0, -0.03);
    g.save(); g.translate(-0.72, 1.24); g.rotate(ST ? 0.16 : sin(T * 3) * 0.12 + (LU ? -0.5 : 0)); put(bake('au7', [-0.62, -0.78, 0.14, 0.14], function () {      // tail of frayed cord
      for (var f = 0; f < 5; f++) { var u = f * 0.05; PG([0.06, 0.05 - u, -0.2 - u, 0.02 - u, -0.38 - u * 0.8, -0.26, -0.36 - u * 1.6 + f * 0.05, -0.66 + rnd(f) * 0.2, -0.28 + f * 0.02, -0.3, -0.12, -0.08 - u, 0.05, -0.08], ['#5a1a1c', '#b03224', '#7c2020', '#d8582e', '#96281e'][f], 0.5); }
    })); g.restore();
    put(bake('au2' + (ST ? 's' : ''), [-1.0, 0.3, 1.0, 1.55], function () {      // body and legs of tin; dents, a riveted seam, red cloth with worn gold
      layer(function () { bar(-0.3, 1.0, ST ? -0.42 : -0.3, 0.47, 0.13, '#5c6468'); bar(0.56, 1.0, 0.68, 0.48, 0.13, '#5c6468'); });
      layer(function () { bar(-0.5, 1.02, -0.57, 0.72, 0.19, '#9aa29c'); bar(-0.57, 0.74, -0.52, 0.48, 0.14, '#8a928e'); bar(0.42, 1.02, 0.46, 0.72, 0.18, '#9aa29c'); bar(0.46, 0.74, ST ? 0.36 : 0.44, 0.48, 0.14, '#8a928e'); [[-0.57, 0.73], [0.46, 0.73]].forEach(function (p) { SP(p[0], p[1], 0.07, BRASS); }); PG([-0.62, 0.45, -0.4, 0.45, -0.44, 0.56, -0.58, 0.56], '#4a3430', 0.4); PG([0.32, 0.45, 0.56, 0.45, 0.52, 0.56, 0.36, 0.56], '#4a3430', 0.4); });
      layer(function () { SG([-0.8, 1.12, -0.72, 1.36, -0.4, 1.4, 0.1, 1.33, 0.5, 1.42, 0.72, 1.24, 0.66, 0.98, 0.3, 0.88, -0.3, 0.86, -0.72, 0.92], '#aab0a6', 0.6); L([0.16, 1.34, 0.13, 1.1, 0.16, 0.9], 0.02, '#4a4a50'); rv(0.1, 1.3, 0.08, 0.95, 5, 0.017); SG([0.34, 1.02, 0.46, 1.1, 0.56, 1.0, 0.44, 0.95], '#7f8886', 0.5); streak(-0.7, 1.0, 1.2, 0.2, 6, 7, '#7a4028'); });
      layer(function () { PG([-0.62, 1.42, -0.36, 1.4, 0.02, 1.36, 0.06, 1.0, -0.02, 0.72, -0.12, 0.84, -0.22, 0.68, -0.34, 0.82, -0.44, 0.7, -0.56, 0.86, -0.68, 0.76, -0.72, 1.1], '#a02a20', 0.55); P([-0.72, 1.0, 0.05, 0.94, -0.02, 0.72, -0.12, 0.84, -0.22, 0.68, -0.34, 0.82, -0.44, 0.7, -0.56, 0.86, -0.68, 0.76], 'rgba(48,14,46,0.38)'); Q([-0.7, 0.96, -0.36, 0.9, 0.04, 0.88], 0.045, '#d8a53a'); Q([-0.7, 0.975, -0.36, 0.915, -0.1, 0.9], 0.014, '#ffe6a0'); star8(-0.33, 1.12, 0.12, '#d8bc7c'); SG([-0.4, 1.36, -0.34, 1.5, -0.12, 1.42, 0.12, 1.42, 0.2, 1.52, 0.24, 1.36], '#6a3a26', 0.5); });
    }));
    // the horse's head hangs from the neck joint: ears back and teeth bared in the charge, low and slack when run down
    g.save(); g.translate(0.5, 1.26); g.rotate(ST ? -0.72 + sin(T * 2.2) * 0.03 : (LU ? -0.2 : 0.06 * sin(T * 2.4)));
    put(bake('au3' + M, [-0.4, -0.35, 1.15, 1.2], function () {
      layer(function () { PG([-0.2, 0.2, -0.24, 0.5, -0.06, 0.62, -0.16, 0.76, 0.08, 0.8, 0.04, 0.94, 0.24, 0.9, 0.3, 0.5, 0.1, 0.1], '#6a1c1c', 0.5); PG([0.18, 0.7, M === 'a' ? 0.0 : 0.2, M === 'a' ? 0.96 : 1.04, 0.32, 0.8], '#7f8886', 0.5); });
      layer(function () { SG([-0.2, -0.1, -0.14, 0.24, 0.06, 0.6, 0.22, 0.78, 0.42, 0.72, 0.44, 0.42, 0.34, 0.1, 0.2, -0.2, -0.06, -0.24], '#a2a89e', 0.6); rv(-0.1, 0.0, 0.16, 0.5, 5, 0.018); });
      layer(function () { var j = M === 'a' ? 0.12 : (M === 's' ? 0.17 : 0.02); PG([0.36, 0.42, 0.52, 0.32 - j * 0.6, 0.74, 0.2 - j, 0.84, 0.24 - j, 0.8, 0.34 - j * 0.6, 0.56, 0.48], '#7f8784', 0.5); if (j > 0.05) { P([0.44, 0.46, 0.82, 0.3 - j * 0.4, 0.84, 0.38, 0.5, 0.52], '#2a0e16'); for (var n = 0; n < 4; n++) PG([0.58 + n * 0.07, 0.42 - n * 0.026, 0.64 + n * 0.07, 0.4 - n * 0.026, 0.63 + n * 0.07, 0.335 - n * 0.026, 0.59 + n * 0.07, 0.35 - n * 0.026], '#e6d4a4', 0.3); } });
      layer(function () { SG([0.12, 0.6, 0.18, 0.78, 0.36, 0.8, 0.6, 0.66, 0.84, 0.52, 0.94, 0.42, 0.9, 0.31, 0.78, 0.32, 0.56, 0.42, 0.34, 0.42, 0.18, 0.48], '#b8bcb0', 0.6); SG([0.76, 0.5, 0.92, 0.46, 0.94, 0.38, 0.88, 0.31, 0.76, 0.34], '#8c6a5c', 0.5); E(0.87, 0.43, 0.035, M === 'a' ? 0.035 : 0.022, '#1c0c12', 0.4); PG([0.2, 0.76, 0.3, 0.75, M === 'a' ? 0.1 : 0.3, 1.0, M === 'a' ? 0.06 : 0.24, 1.02], '#c4c6b8', 0.5); });
      layer(function () { E(0.42, 0.64, 0.1, 0.085, '#3a2430'); E(0.425, 0.64, 0.08, 0.066, '#efe2c0'); if (M === 's') { C(0.45, 0.68, 0.034, '#1c0c12'); PG([0.31, 0.66, 0.42, 0.75, 0.54, 0.68, 0.53, 0.63, 0.42, 0.645, 0.32, 0.63], '#9aa098', 0.4); } else { C(0.455, 0.635, 0.042, '#1c0c12'); C(0.44, 0.655, 0.014, '#fff6dc'); if (M === 'a') PG([0.28, 0.78, 0.44, 0.74, 0.56, 0.63, 0.54, 0.6, 0.42, 0.67, 0.3, 0.7], '#8f968e', 0.5); else PG([0.31, 0.68, 0.42, 0.75, 0.54, 0.69, 0.42, 0.71], '#8f968e', 0.4); }
        L([0.62, 0.68, 0.56, 0.42], 0.045, '#8a241c'); L([0.3, 0.8, 0.26, 0.46], 0.045, '#8a241c'); L([0.27, 0.5, 0.57, 0.44], 0.04, '#a02a20'); SP(0.58, 0.45, 0.045, BRASS); }, { sh: 0.02 });
    }));
    g.restore();
    // the key in his back: runs hot in the charge, stands still and glows when the spring is down
    g.save(); g.translate(-0.05, 1.36); if (ST) { g.translate(0.02, -0.03); g.rotate(-0.42 + sin(T * 2.2) * 0.02); } else g.rotate(LU ? -0.16 : sin(T * 2.4) * 0.03);
    var kc = ST ? 0.8 : cos(T * (LU ? 16 : 7)); if (ST) glow(-0.42, 0.24, 0.5, 0.5, '#ffd34d', 0.55 + 0.25 * sin(T * 5));
    put(bake('au4', [-0.5, -0.36, 0.3, 0.36], function () { CY(-0.12, -0.035, 0.36, 0.07, '#8a6428'); [1, -1].forEach(function (s) { A(-0.2, s * 0.15, 0.115, 0, TAU, 0.085, '#6a4420'); A(-0.2, s * 0.15, 0.118, 0, TAU, 0.05, BRASS); A(-0.2, s * 0.15, 0.13, 1.4, 3.2, 0.018, '#ffe9a8'); }); SP(-0.15, 0, 0.06, BRASS); }), -0.26, 0.24, 0, 1, abs(kc) < 0.16 ? 0.16 : kc);
    put(bake('au5', [-0.42, -0.3, 0.42, 0.66], function () {      // breastplate, belt, a leg over the saddle
      layer(function () { bar(-0.02, 0.06, 0.18, -0.2, 0.17, '#7e8688'); PG([0.08, -0.28, 0.36, -0.27, 0.34, -0.19, 0.12, -0.16], '#5a4038', 0.4); SP(0.12, -0.08, 0.075, '#9aa29e'); });
      layer(function () { SG([-0.28, 0.36, -0.2, 0.56, 0.06, 0.58, 0.26, 0.46, 0.27, 0.2, 0.18, -0.02, -0.2, -0.02, -0.29, 0.14], '#929a9c', 0.6); PG([-0.1, 0.55, 0.1, 0.56, 0.16, 0.04, -0.08, 0.02], '#9c2a20', 0.5); star8(0.04, 0.3, 0.085, '#e0c88c'); L([-0.12, 0.52, -0.1, 0.04], 0.014, '#4a2024'); PG([-0.24, -0.02, 0.22, -0.02, 0.23, 0.06, -0.26, 0.06], '#5a3424', 0.4); SP(0.07, 0.02, 0.04, BRASS); });
      layer(function () { SG([-0.34, 0.42, -0.26, 0.58, -0.08, 0.56, -0.04, 0.42, -0.18, 0.34], '#a9b0aa', 0.6); rv(-0.28, 0.42, -0.1, 0.41, 3, 0.016); });
    }));
    nod(0.0, 0.54, ST ? -0.5 + sin(T * 2.2) * 0.04 : (LU ? 0.06 + sin(T * 31) * 0.02 : sin(T * 2.4 + 1) * 0.05), ST ? -0.03 : 0, function () {
      put(bake('au6' + M, [-0.62, 0.4, 0.5, 1.34], function () {
        layer(function () { PG([-0.02, 1.02, -0.18, 1.22, -0.42, 1.24, -0.56, 1.04, -0.42, 1.08, -0.5, 0.9, -0.3, 1.0, -0.2, 0.92], '#b4301f', 0.55); PG([-0.06, 1.02, -0.2, 1.13, -0.38, 1.12, -0.24, 1.04], '#e8683a', 0.4); });
        layer(function () { SG([-0.26, 0.56, -0.28, 0.86, -0.16, 1.04, 0.06, 1.07, 0.22, 0.98, 0.1, 0.9, 0.0, 0.8, -0.04, 0.54], '#8d9597', 0.6); });
        layer(function () { face(0.07, 0.76, 0.215, { skin: '#d59a72', beard: null, brow: '#3a1c18', long: 1.1, iris: '#4a8a8c', m: M }); });      // a painted tin face: the paint flakes off at the cheek
        layer(function () { L([-0.06, 0.62, -0.03, 0.66, -0.055, 0.7], 0.018, '#7d8688'); E(0.03, 0.665, 0.035, 0.02, '#8d9597', 0.5); Q([0.12, 0.665, 0.2, 0.655, 0.27, 0.69], 0.032, '#3a1c18'); if (M === 's') Q([0.12, 0.665, 0.17, 0.62, 0.2, 0.575], 0.028, '#3a1c18');      // moustache
          if (M === 'a') { PG([-0.18, 0.93, 0.02, 0.98, 0.32, 0.87, 0.33, 0.94, 0.12, 1.08, -0.12, 1.04], '#7b8386', 0.55); L([0.02, 0.985, 0.31, 0.89], 0.016, '#e8e0c4'); } else { PG([-0.16, 0.94, 0.06, 0.95, 0.27, 0.94, 0.34, 1.1, 0.12, 1.16, -0.1, 1.08], '#7b8386', 0.55); L([0.05, 1.0, 0.28, 0.99], 0.024, '#2a1a22'); L([0.05, 1.06, 0.29, 1.05], 0.024, '#2a1a22'); }
          PG([-0.27, 0.56, -0.04, 0.52, 0.0, 0.62, -0.1, 0.66, -0.26, 0.66], '#a9b0aa', 0.5); SP(-0.12, 0.93, 0.045, BRASS); }, { sh: 0.02 });
      }));
    });
    g.restore();
    g.save(); g.translate(0.16, 1.55); if (ST) g.translate(0.02, -0.12); g.save(); g.rotate(ST ? -0.7 + sin(T * 2.2 + 1) * 0.02 : (LU ? sin(T * 31) * 0.008 : 0.72 + sin(T * 2.4) * 0.03));
    put(bake('au8', [-0.72, -0.24, 2.12, 0.24], function () {      // wooden lance with worn red bands, a brass guard, a pennant
      PG([1.12, -0.03, 1.5, -0.05, 1.42, -0.2, 1.22, -0.12, 1.1, -0.21], '#b03224', 0.5); CY(-0.6, -0.05, 2.24, 0.1, '#c8ae80'); for (var n = 0; n < 5; n++) P([-0.42 + n * 0.42, -0.05, -0.28 + n * 0.42, -0.05, -0.2 + n * 0.42, 0.05, -0.34 + n * 0.42, 0.05], n % 2 ? '#8a241c' : '#a8301f'); L([0.4, 0.02, 0.72, 0.025], 0.014, '#6a4a34');
      PG([0.1, -0.19, 0.34, -0.06, 0.34, 0.06, 0.1, 0.19, 0.04, 0], BRASS, 0.55); PG([1.6, -0.11, 2.02, 0, 1.6, 0.11, 1.68, 0], '#c4ccc8', 0.55); PG([1.55, -0.08, 1.64, -0.08, 1.64, 0.08, 1.55, 0.08], BRASS, 0.5);
    })); if (LU) glow(1.95, 0, 0.5, 0.3, '#ffd34d', 0.5); g.restore();
    g.translate(-0.02, -0.02); g.rotate(ST ? -0.35 : 0); put(bake('au9', [-0.28, -0.34, 0.34, 0.5], function () {      // shield: painted cog, one corner bent
      layer(function () { PG([-0.21, 0.36, 0.02, 0.4, 0.26, 0.33, 0.28, 0.06, 0.16, -0.16, 0.02, -0.28, -0.14, -0.12, -0.22, 0.08], '#7e8688', 0.55); });
      layer(function () { PG([-0.16, 0.3, 0.02, 0.34, 0.2, 0.29, 0.22, 0.06, 0.12, -0.11, 0.02, -0.2, -0.1, -0.08, -0.17, 0.09], '#a02a20', 0.55); PG([0.02, 0.33, 0.2, 0.29, 0.22, 0.06, 0.12, -0.11, 0.02, -0.2], '#d8c69c', 0.5); star8(0.02, 0.09, 0.12, '#b8863a'); L([-0.13, 0.2, -0.05, 0.12], 0.014, '#e8d0b0'); L([0.1, -0.04, 0.18, 0.05], 0.014, '#5a3a34'); }, { sh: 0.02 });
    })); g.restore();
    g.restore();
    wheel(V, -0.7, 0.24, 0.24, rot, '#7a5a34', 0, 'spoke'); wheel(V, 0.75, 0.24, 0.24, rot + 0.7, '#7a5a34', 0, 'spoke');
    if (LU) for (i = 0; i < 3; i++) puff(-1.1 - i * 0.35 - (q * 1.4 % 0.35), 0.18 + i * 0.09, 0.16 + i * 0.08, 0.6 - i * 0.16, '#d8b184', i);
  }
  // ================================================================ what flies, rolls and helps in the fights: painted things in units of their radius
  function ly(fn, o) { layer(fn, Object.assign({ light: 0.3, sand: 0, sh: 0.05 }, o || {})); }
  function ringP(n, r0, r1, off) { var a = [], i, q; for (i = 0; i < n; i++) { q = (i + (off || 0)) * TAU / n; var k = lerp(r0, r1, rnd(i * 3.1 + n)); a.push(cos(q) * k, sin(q) * k); } return a; }
  function stave(x, w, c) { CX(x - 0.8, -1, w, 2, c); }
  function keg(c, mark) { ly(function () { for (var i = 0; i < 5; i++) PG([-0.72 + i * 0.29, -1, -0.45 + i * 0.29, -1, -0.43 + i * 0.3 + (i - 2) * 0.03, 0, -0.45 + i * 0.29, 1, -0.72 + i * 0.29, 1, -0.76 + i * 0.3 + (i - 2) * 0.03, 0], sh(c, (i % 2 ? -0.12 : 0.08) - i * 0.05), 0.5); }); ly(function () { [-0.74, 0.5].forEach(function (y) { PG([-0.84, y, 0.84, y, 0.84, y + 0.22, -0.84, y + 0.22], '#6f6a68', 0.55); rv(-0.66, y + 0.11, 0.66, y + 0.11, 5, 0.05); }); if (mark) { C(0, -0.02, 0.32, '#2a1418'); C(0, -0.02, 0.26, mark); P([-0.16, 0.06, 0.04, 0.16, 0.0, -0.02, 0.14, -0.02, -0.06, -0.26, -0.02, -0.06, -0.14, -0.06], '#ffe6b0'); } else { C(0, 0, 0.17, '#2a1418'); C(-0.02, 0.02, 0.1, '#7a4a2a'); } }); }
  function fins(c) { PG([-0.42, 0.72, -0.62, 1.62, -0.2, 1.36, 0, 1.7, 0.2, 1.36, 0.62, 1.62, 0.42, 0.72], c, 0.55); L([0, 0.8, 0, 1.6], 0.07, sh(c, -0.5)); }
  function spear(c) { ly(function () { bar(-2.3, 0, 0.1, 0, 0.17, '#9a6a3c'); rope([-0.5, 0, -0.14, 0], 0.24, '#c9a86a'); PG([-0.02, -0.13, 0.34, -0.3, 1.0, 0, 0.34, 0.3, -0.02, 0.13], c, 0.65); PG([0.12, 0.2, -0.42, 0.56, -0.12, 0.12], c, 0.5); PG([0.12, -0.2, -0.42, -0.56, -0.12, -0.12], sh(c, -0.2), 0.5); }); }
  // kind: [box, painter, 1 = round (the light stays put while it rolls)]
  var IT = {
    needle: [[-0.6, -2.4, 0.6, 1.7], function () { ly(function () { CX(-0.12, -1.3, 0.24, 2.4, '#caa45c'); PG([-0.44, -1.0, 0, -2.35, 0.44, -1.0, 0, -0.8], '#f4dfa4', 0.6); SP(0, 1.1, 0.45, BRASS); C(0, 1.1, 0.2, '#2a1418'); L([-0.05, 0.5, -0.05, -0.8], 0.05, '#fff0c0'); }); }],
    dumpling: [[-1.05, -0.7, 1.05, 1.0], function () { ly(function () { SG([-1, -0.3, -0.86, 0.22, -0.4, 0.62, 0, 0.9, 0.4, 0.62, 0.86, 0.22, 1, -0.3, 0.6, -0.62, -0.6, -0.62], '#ecd6a6', 0.6); [-0.62, -0.32, 0, 0.32, 0.62].forEach(function (q) { Q([q * 0.25, 0.8, q * 0.7, 0.4, q * 1.1, -0.05], 0.08, '#b98c56'); Q([q * 0.25 - 0.05, 0.8, q * 0.7 - 0.06, 0.4, q * 1.1 - 0.06, 0.0], 0.04, '#fff2cc'); }); P([-0.7, -0.45, 0.8, -0.4, 0.6, -0.62, -0.6, -0.62], '#b5763c'); }); }],
    pot: [[-1.35, -0.95, 1.35, 1.05], function () { ly(function () { Q([-0.9, 0.42, -1.26, 0.36, -1.24, -0.02, -0.86, -0.06], 0.14, '#3c3438'); Q([0.9, 0.42, 1.26, 0.36, 1.24, -0.02, 0.86, -0.06], 0.14, '#3c3438'); SG([-0.96, 0.5, 0.96, 0.5, 0.94, -0.3, 0.68, -0.84, -0.68, -0.84, -0.94, -0.3], '#8b8580', 0.7); P([-0.72, 0.36, -0.5, 0.36, -0.52, -0.5, -0.66, -0.4], 'rgba(255,244,220,0.5)'); streak(-0.6, 0.1, 1.2, 0.5, 5, 3, '#8a4a28'); }); ly(function () { PG([-1.06, 0.48, 1.06, 0.48, 0.9, 0.7, -0.9, 0.7], '#a8a098', 0.6); PG([-0.24, 0.7, 0.24, 0.7, 0.18, 0.94, -0.18, 0.94], '#5a3426', 0.5); }); }],
    chime: [[-1.1, -1.25, 1.1, 1.3], function () { ly(function () { CX(-0.1, -1.1, 0.2, 0.5, '#4a3a34'); SP(0, -1.0, 0.24, '#5a4a40'); A(0, 1.08, 0.17, 0, TAU, 0.1, '#8a6a34'); SG([-0.4, 0.95, 0.4, 0.95, 0.64, 0.1, 1.0, -0.72, 0.9, -0.84, -0.9, -0.84, -1.0, -0.72, -0.64, 0.1], '#c98f35', 0.45); Q([-0.92, -0.62, 0, -0.52, 0.92, -0.62], 0.09, '#7a4a1e'); Q([-0.5, 0.42, 0, 0.5, 0.5, 0.42], 0.07, '#7a4a1e'); P([-0.36, 0.84, -0.14, 0.84, -0.32, -0.4, -0.66, -0.44], '#ffe6a4'); }); }],
    clock: [[-1.05, -1.2, 1.05, 1.4], function () { ly(function () { bar(-0.5, -0.8, -0.72, -1.1, 0.16, '#6a4a2a'); bar(0.5, -0.8, 0.72, -1.1, 0.16, '#6a4a2a'); SP(-0.6, 0.98, 0.34, '#c08a34'); SP(0.6, 0.98, 0.34, '#c08a34'); A(0, 1.12, 0.17, 0, PI, 0.09, '#5a4030'); }); ly(function () { SP(0, 0, 1, '#b3802f'); C(0, 0, 0.8, '#3a2018'); C(0, 0, 0.76, '#efddb4'); P([-0.7, 0.2, -0.2, 0.7, 0.5, -0.5, 0.2, -0.7], 'rgba(255,250,226,0.5)'); for (var i = 0; i < 12; i++) { var a = i * TAU / 12, k = i % 3 ? 0.62 : 0.54; L([cos(a) * k, sin(a) * k, cos(a) * 0.69, sin(a) * 0.69], i % 3 ? 0.04 : 0.08, '#3a2420'); } L([0, 0, 0.02, 0.42], 0.1, '#2a1a1c'); C(0, 0, 0.08, '#2a1a1c'); }); }],
    plate: [[-1.2, -0.55, 1.2, 0.8], function () { ly(function () { E(0, -0.02, 1.15, 0.46, '#8b98a0'); E(0, 0.03, 1.13, 0.43, '#efe6d4'); E(0, 0.05, 0.82, 0.29, '#c6bdae'); Q([-0.9, 0.16, 0, 0.42, 0.9, 0.16], 0.03, '#ffffff'); }); ly(function () { SG([-0.62, 0.06, -0.42, 0.42, 0.0, 0.62, 0.42, 0.5, 0.64, 0.08, 0, -0.06], '#c06a2c', 0.65); [[-0.2, 0.36], [0.1, 0.48], [0.3, 0.26], [-0.36, 0.2]].forEach(function (q) { E(q[0], q[1], 0.13, 0.08, '#e8a24e', q[0]); }); PG([-0.02, 0.56, 0.18, 0.78, 0.24, 0.56], '#6f8a3a', 0.4); }); }],
    stopsign: [[-1.15, -1.15, 1.15, 1.15], function () { ly(function () { P(ringP(8, 1.14, 1.16, 0.5), '#2b1416'); PG(ringP(8, 1.1, 1.12, 0.5), '#e9dcc4', 0.3); PG(ringP(8, 0.97, 0.99, 0.5), '#b3261e', 0.4); word('STOP', 0, 0, 0.6, '#f6ecd8'); streak(-0.6, 0.55, 1.2, 0.4, 5, 4, '#5a1c14'); PG([0.62, 0.92, 0.98, 0.5, 0.72, 0.52], '#8a8078', 0.4); [[0, 0.82], [0, -0.82]].forEach(function (q) { SP(q[0], q[1], 0.07, '#8a8078'); }); }); }],
    cone: [[-0.95, -1.05, 0.95, 1.1], function () { ly(function () { PG([-0.9, -0.96, 0.9, -0.96, 0.72, -0.66, -0.72, -0.66], '#a8380e', 0.55); }); ly(function () { PG([-0.62, -0.72, 0.62, -0.72, 0.14, 1.0, -0.14, 1.0], '#e8641c', 0.6); PG([-0.45, -0.14, 0.45, -0.14, 0.32, 0.32, -0.32, 0.32], '#efe4cc', 0.5); P([0.1, -0.7, 0.6, -0.72, 0.14, 0.98, 0.04, 0.98], 'rgba(60,14,34,0.35)'); L([-0.12, 0.94, -0.52, -0.6], 0.05, '#ffc08a'); }); }],
    redpen: [[-2.3, -0.4, 1.4, 0.4], function () { ly(function () { CY(-1.8, -0.22, 2.45, 0.44, '#b3221e'); PG([0.6, -0.22, 1.32, 0, 0.6, 0.22], '#e6c48e', 0.5); PG([1.02, -0.09, 1.34, 0, 1.02, 0.09], '#7a0c14', 0.4); PG([-2.22, -0.24, -1.76, -0.24, -1.76, 0.24, -2.22, 0.24], '#d8b46a', 0.5); L([-1.6, 0.1, 0.5, 0.1], 0.05, '#ff9a80'); [-1.3, -0.4].forEach(function (q) { L([q, -0.2, q + 0.1, 0.2], 0.03, '#5a0c14'); }); }); }],
    book: [[-1.25, -0.95, 1.25, 0.95], function () { ly(function () { PG([-1.0, -0.8, 1.12, -0.8, 1.12, -0.42, -1.0, -0.42], '#e4d2a8', 0.4); for (var i = 0; i < 4; i++) L([-0.95, -0.74 + i * 0.09, 1.1, -0.74 + i * 0.09], 0.02, '#a88c5a'); }); ly(function () { SG([-1.16, -0.86, -1.18, 0.84, 1.14, 0.84, 1.14, -0.4, -0.94, -0.42, -0.94, -0.6, 1.14, -0.72, 1.14, -0.86], '#7e2a20', 0.5); PG([-1.17, -0.82, -0.84, -0.82, -0.84, 0.82, -1.17, 0.82], '#561a1a', 0.5); PG([-0.56, 0.14, 0.88, 0.14, 0.88, 0.58, -0.56, 0.58], '#d0a044', 0.5); L([-0.4, 0.44, 0.7, 0.44], 0.05, '#5a2a18'); L([-0.4, 0.28, 0.4, 0.28], 0.05, '#5a2a18'); [[1.06, 0.76], [1.06, -0.34]].forEach(function (q) { SP(q[0], q[1], 0.1, BRASS); }); }); }],
    chalkbag: [[-1.0, -0.95, 1.0, 1.25], function () { ly(function () { PG([-0.42, 0.66, -0.5, 1.12, -0.1, 0.98, 0.16, 1.2, 0.44, 1.02, 0.4, 0.66], '#b9ae94', 0.5); SG([-0.86, -0.1, -0.7, 0.5, -0.3, 0.76, 0.3, 0.76, 0.72, 0.5, 0.9, -0.12, 0.62, -0.8, -0.6, -0.82], '#d6ccb4', 0.65); Q([-0.3, 0.6, -0.5, 0.1, -0.4, -0.5], 0.05, '#8f836a'); Q([0.24, 0.6, 0.4, 0.1, 0.3, -0.5], 0.05, '#8f836a'); rope([-0.4, 0.74, 0, 0.7, 0.4, 0.74], 0.14, '#8a5a30'); P([-0.6, 0.3, -0.36, 0.52, -0.3, 0.2, -0.56, 0.0], '#fff8e6'); }); }],
    barrel: [[-0.92, -1.05, 0.92, 1.05], function () { keg('#8a5630', null); }],
    keg: [[-0.92, -1.05, 0.92, 1.05], function () { keg('#7a3a28', '#c22a1c'); }],
    toxic: [[-0.92, -1.05, 0.92, 1.05], function () { ly(function () { CX(-0.76, -1, 1.52, 2, '#5f7048'); [-0.95, -0.38, 0.26, 0.82].forEach(function (y) { CY(-0.82, y, 1.64, 0.13, '#7b8a60'); }); streak(-0.6, 0.8, 1.2, 0.8, 7, 5, '#6a3a22'); P([-0.3, -0.22, 0.3, -0.22, 0, 0.2], '#e8c23a'); L([0, 0.08, 0, -0.08], 0.06, '#2a1a14'); C(0, -0.15, 0.035, '#2a1a14'); }); }],
    bomb: [[-1.05, -1.05, 1.05, 1.7], function () { ly(function () { Q([0, 1.1, 0.06, 1.4, 0.3, 1.55], 0.11, '#c9a86a'); CX(-0.24, 0.84, 0.48, 0.34, '#6f6a68'); SP(0, 0, 1, '#3a3236'); P([-0.72, 0.3, -0.3, 0.76, -0.12, 0.62, -0.5, 0.16], '#8d8078'); Q([-0.98, -0.12, 0, -0.3, 0.98, -0.12], 0.08, '#1c1218'); rv(-0.8, -0.14, 0.8, -0.14, 6, 0.06); }); }],
    iron: [[-1.02, -1.02, 1.02, 1.02], function () { SP(0, 0, 1, '#48424a'); C(0.2, -0.3, 0.1, '#2a2228'); C(-0.2, 0.0, 0.07, '#2a2228'); P([-0.7, 0.3, -0.34, 0.74, -0.16, 0.62, -0.5, 0.2], '#a0948c'); }, 1],
    coal: [[-1.05, -1.0, 1.05, 0.95], function () { ly(function () { PG([-1, -0.4, -0.76, 0.3, -0.4, 0.85, 0.3, 0.8, 0.8, 0.6, 0.95, -0.5, 0.4, -0.86, -0.1, -0.95], '#372c30', 0.75); P([-0.76, 0.3, -0.4, 0.85, 0.0, 0.5, -0.3, 0.2], '#6a5a58'); P([0, 0.5, 0.3, 0.8, 0.8, 0.6, 0.4, 0.2], '#4d4044'); L([-0.5, -0.4, -0.2, -0.05, 0.1, -0.2, 0.4, 0.16], 0.12, '#c8380e'); L([-0.5, -0.4, -0.2, -0.05, 0.1, -0.2, 0.4, 0.16], 0.05, '#ffc04a'); L([0.1, -0.2, 0.2, -0.6], 0.08, '#e8641c'); }, { grain: 0 }); }],
    spore: [[-1.1, -1.1, 1.1, 1.1], function () { ly(function () { for (var i = 0; i < 9; i++) { var a = i * TAU / 9; spike(cos(a) * 0.7, sin(a) * 0.7, cos(a) * 0.36, sin(a) * 0.36, 0.12, '#d8883e'); } SG(ringP(12, 0.72, 0.86), '#8a3f24', 0.7); [[-0.3, 0.32, 0.24], [0.3, 0.1, 0.18], [-0.1, -0.32, 0.2], [0.36, -0.36, 0.12], [-0.52, -0.08, 0.12]].forEach(function (q) { SP(q[0], q[1], q[2], '#e08a3a'); C(q[0] - q[2] * 0.25, q[1] + q[2] * 0.3, q[2] * 0.3, '#ffe0a0'); }); }); }],
    ghost: [[-0.9, -1.05, 0.9, 1.0], function () { ly(function () { SG([-0.8, -0.95, -0.42, -0.62, -0.02, -0.98, 0.38, -0.64, 0.8, -0.95, 0.76, 0.3, 0.42, 0.88, -0.36, 0.9, -0.76, 0.32], '#a9d8c8', 0.5); P([-0.62, 0.3, -0.3, 0.78, 0.0, 0.78, -0.3, 0.2, -0.44, -0.5, -0.66, -0.6], '#e4fff2'); E(-0.27, 0.24, 0.17, 0.22, '#16262c'); E(0.3, 0.24, 0.15, 0.2, '#16262c'); E(0.04, -0.2, 0.14, 0.22, '#16262c'); C(-0.25, 0.22, 0.06, '#8ff5e0'); C(0.31, 0.22, 0.055, '#8ff5e0'); L([-0.5, 0.56, -0.12, 0.44], 0.06, '#4a7a78'); L([0.16, 0.44, 0.5, 0.54], 0.06, '#4a7a78'); }, { grain: 0.5 }); }],
    mine: [[-1.3, -1.3, 1.3, 1.3], function () { ly(function () { for (var i = 0; i < 8; i++) { var a = i * TAU / 8; bar(cos(a) * 0.72, sin(a) * 0.72, cos(a) * 1.18, sin(a) * 1.18, 0.2, '#8d8078'); SP(cos(a) * 1.18, sin(a) * 1.18, 0.12, '#b3482c'); } }); ly(function () { SP(0, 0, 0.9, '#4c5a58'); A(0, 0, 0.6, 0, TAU, 0.06, '#263034'); for (var i = 0; i < 8; i++) { var a = (i + 0.5) * TAU / 8; C(cos(a) * 0.73, sin(a) * 0.73, 0.05, '#a8a094'); } streak(-0.6, 0.6, 1.2, 0.5, 5, 9, '#8a4a28'); C(0, 0, 0.34, '#1c1218'); C(0, 0, 0.26, '#5a1510'); }); }],
    tire: [[-1.05, -1.05, 1.05, 1.05], function () { P(ringP(22, 0.96, 1.03), '#231c20'); for (var i = 0; i < 14; i++) { var a = i * TAU / 14; L([cos(a) * 0.8, sin(a) * 0.8, cos(a + 0.12) * 0.99, sin(a + 0.12) * 0.99], 0.11, '#4a4044'); } C(0, 0, 0.78, '#2e262a'); A(0, 0, 0.7, 0, TAU, 0.04, '#5a4e50'); SP(0, 0, 0.54, '#a0522c'); C(0, 0, 0.4, '#2a1a1c'); for (i = 0; i < 5; i++) { a = i * TAU / 5; L([0, 0, cos(a) * 0.42, sin(a) * 0.42], 0.13, '#a8622e'); } SP(0, 0, 0.15, BRASS); }, 1],
    boulder: [[-1.05, -1.05, 1.05, 1.05], function () { rock([-0.95, -0.35, -0.92, 0.2, -0.7, 0.66, -0.1, 1, 0.42, 0.92, 0.78, 0.62, 1, 0, 0.72, -0.72, 0.2, -0.96, -0.3, -0.98], '#b98d58', 41); L([0.1, -0.7, 0.25, -0.1, 0.6, 0.1], 0.06, '#5a3a24'); L([-0.5, 0.3, -0.2, 0.1, -0.3, -0.3], 0.05, '#5a3a24'); }, 1],
    cart: [[-1.25, -0.5, 1.25, 1.2], function () { ly(function () { [[-0.8, 0.8, 0.3], [-0.3, 0.92, 0.34], [0.24, 0.86, 0.32], [0.76, 0.78, 0.3]].forEach(function (q, i) { PG([q[0] - q[2], q[1] - 0.2, q[0] - q[2] * 0.6, q[1] + q[2] * 0.6, q[0] + q[2] * 0.4, q[1] + q[2] * 0.8, q[0] + q[2], q[1], q[0] + q[2] * 0.6, q[1] - 0.24], i % 2 ? '#3a3034' : '#4a3e40', 0.7); }); }); ly(function () { PG([-1, -0.4, 1, -0.4, 1.15, 0.68, -1.15, 0.68], '#6e5038', 0.6); [-0.1, 0.28].forEach(function (y) { L([-1.04 - y * 0.12, y, 1.04 + y * 0.12, y], 0.045, '#36221c'); }); [-0.7, 0, 0.7].forEach(function (x) { PG([x - 0.08, -0.4, x + 0.08, -0.4, x + 0.09, 0.66, x - 0.09, 0.66], '#7c7470', 0.5); rv(x, -0.3, x, 0.56, 3, 0.045); }); CY(-1.2, 0.58, 2.4, 0.17, '#8a8480'); CY(-1.05, -0.46, 2.1, 0.13, '#5a5452'); }); }],
    skull: [[-0.98, -1.05, 0.98, 1.1], function () { ly(function () { SG([-0.52, -0.96, 0.5, -0.96, 0.56, -0.5, 0.9, -0.16, 0.92, 0.4, 0.5, 0.96, -0.3, 1.02, -0.86, 0.6, -0.92, 0.0, -0.6, -0.48], '#dccaa0', 0.65); SG([-0.62, 0.3, -0.3, 0.4, -0.1, 0.16, -0.2, -0.16, -0.54, -0.18, -0.68, 0.04], '#22121a', 0.2); SG([0.62, 0.3, 0.3, 0.4, 0.12, 0.16, 0.22, -0.16, 0.54, -0.18, 0.68, 0.04], '#22121a', 0.2); P([-0.12, -0.32, 0, 0.02, 0.13, -0.32], '#2a161c'); [-0.34, -0.12, 0.1, 0.32].forEach(function (x) { L([x, -0.95, x + 0.01, -0.58], 0.05, '#4a2c26'); }); L([0.2, 0.96, 0.3, 0.66, 0.2, 0.5], 0.04, '#5a3a2c'); L([-0.52, 0.52, -0.16, 0.42], 0.06, '#8a6a48'); L([0.16, 0.42, 0.52, 0.52], 0.06, '#8a6a48'); }); }],
    coil: [[-1.1, -1.05, 1.3, 1.05], function () { [0.88, 0.66, 0.44, 0.24].forEach(function (r, i) { A(0, 0, r, 0, TAU, 0.24, '#6a4424'); A(0, 0, r, 0, TAU, 0.16, i % 2 ? '#b08a4c' : '#cda662'); for (var k = 0; k < 16; k++) { var a = k * TAU / 16 + i; L([cos(a) * (r - 0.07), sin(a) * (r - 0.07), cos(a + 0.2) * (r + 0.07), sin(a + 0.2) * (r + 0.07)], 0.03, '#7a5430'); } }); Q([0.8, 0.2, 1.0, 0.36, 1.2, 0.56], 0.18, '#b08a4c'); }, 1],
    gear: [[-1.15, -1.15, 1.15, 1.15], function () { for (var i = 0; i < 10; i++) { var a = i * TAU / 10; g.save(); g.rotate(a); PG([0.7, -0.17, 1.1, -0.12, 1.1, 0.12, 0.7, 0.17], '#a8742c', 0.5); g.restore(); } SP(0, 0, 0.86, '#bb8430'); A(0, 0, 0.7, 0, TAU, 0.05, '#6a401c'); C(0, 0, 0.52, '#2c181a'); for (i = 0; i < 5; i++) { a = i * TAU / 5; L([0, 0, cos(a) * 0.56, sin(a) * 0.56], 0.17, '#8a5a24'); L([0, 0, cos(a) * 0.56, sin(a) * 0.56], 0.08, '#d8a44a'); } SP(0, 0, 0.22, '#c98f35'); C(0, 0, 0.09, '#2c181a'); }, 1],
    cheese: [[-1.05, -1.05, 1.05, 1.05], function () { C(0, 0, 1, '#a8641a'); C(0, 0, 0.9, '#e4ae36'); P(ringP(11, 0.7, 0.82), '#efc452'); [[-0.35, 0.3, 0.2], [0.4, 0.1, 0.24], [-0.1, -0.45, 0.17], [0.15, 0.6, 0.12], [-0.6, -0.2, 0.1], [0.42, -0.46, 0.12]].forEach(function (q) { C(q[0], q[1], q[2], '#8f5418'); C(q[0] + q[2] * 0.15, q[1] - q[2] * 0.2, q[2] * 0.74, '#c98826'); }); }, 1],
    paper: [[-1.05, -1.05, 1.05, 1.05], function () { SG(ringP(11, 0.86, 1.02), '#e6dabc', 0.5); P([-0.8, 0.3, -0.2, 0.82, 0.05, 0.3, -0.4, 0.05], '#fff8e2'); P([0.1, 0.3, 0.7, 0.55, 0.86, -0.1, 0.3, -0.12], '#cdbd98'); P([-0.4, -0.1, 0.24, -0.16, 0.1, -0.8, -0.5, -0.7], '#b5a27c'); L([-0.2, 0.82, 0.05, 0.3, -0.4, 0.05, -0.86, -0.1], 0.04, '#8f7c5a'); L([0.05, 0.3, 0.3, -0.12, 0.1, -0.8], 0.04, '#8f7c5a'); L([0.42, -0.56, 0.62, -0.7, 0.8, -0.3], 0.09, '#b8241e'); L([-0.6, 0.36, -0.26, 0.58], 0.045, '#3a5a8a'); L([-0.52, 0.22, -0.16, 0.44], 0.045, '#3a5a8a'); }, 1],
    ball: [[-1.55, -1.55, 1.55, 1.55], function () { for (var i = 0; i < 8; i++) { var a = i * TAU / 8; spike(cos(a) * 0.9, sin(a) * 0.9, cos(a) * 0.6, sin(a) * 0.6, 0.2, '#d8c8a0'); } SP(0, 0, 1, '#5a5254'); Q([-0.98, 0.1, 0, -0.1, 0.98, 0.1], 0.13, '#35292e'); rv(-0.8, 0.04, 0.8, 0.04, 6, 0.07); P([-0.62, 0.46, -0.3, 0.78, -0.12, 0.66, -0.44, 0.34], '#a89c94'); L([0.3, 0.8, 0.46, 0.5, 0.36, 0.3], 0.05, '#1c1218'); }, 1],
    pin: [[-1.9, -0.5, 1.9, 0.5], function () { ly(function () { CY(-1.8, -0.17, 0.6, 0.34, '#8a4a28'); CY(1.2, -0.17, 0.6, 0.34, '#8a4a28'); CY(-1.25, -0.43, 2.5, 0.86, '#cf9c5c'); [-0.9, -0.1, 0.7].forEach(function (x, i) { Q([x - 0.3, 0.05 - i * 0.08, x, 0.1 - i * 0.06, x + 0.4, 0.02 - i * 0.05], 0.03, '#8a5a30'); }); P([0.4, 0.3, 1.0, 0.3, 0.9, 0.1, 0.5, 0.12], '#f4ead2'); L([-1.1, 0.28, 0.2, 0.28], 0.06, '#f6d8a0'); }); }],
    hand: [[-0.65, -2.0, 0.65, 1.6], function () { ly(function () { PG([-0.12, -0.9, 0.12, -0.9, 0.2, 1.5, -0.2, 1.5], '#3c2f3a', 0.7); SP(0, 0.5, 0.4, '#4a3a42'); SP(0, 0.5, 0.2, BRASS); PG([-0.55, -0.72, 0, -1.92, 0.55, -0.72, 0, -0.94], '#46363f', 0.7); PG([-0.24, -0.92, 0, -1.66, 0.24, -0.92, 0, -1.0], '#d8a044', 0.6); L([-0.42, -0.76, -0.02, -1.74], 0.05, '#a8949a'); }); }],
    anchor: [[-0.8, -0.8, 0.8, 0.65], function () { ly(function () { A(0, 0.4, 0.15, 0, TAU, 0.08, '#8d867e'); CX(-0.075, -0.6, 0.15, 0.9, '#8d867e'); CY(-0.32, 0.08, 0.64, 0.12, '#7a7068'); Q([-0.52, -0.2, -0.38, -0.5, 0, -0.64, 0.38, -0.5, 0.52, -0.2], 0.15, '#6f6862'); Q([-0.5, -0.18, -0.38, -0.46, 0, -0.6], 0.05, '#c9bfae'); PG([-0.52, -0.06, -0.7, -0.36, -0.36, -0.3], '#8d867e', 0.6); PG([0.52, -0.06, 0.7, -0.36, 0.36, -0.3], '#7a7068', 0.6); streak(-0.3, 0.1, 0.6, 0.4, 5, 2, '#8a4a28'); }); }],
    net: [[-1.1, -1.1, 1.1, 1.1], function () { ly(function () { SG(ringP(10, 0.78, 0.95), '#5c6a4c', 0.6); E(-0.2, 0.1, 0.42, 0.16, '#8fa2a8', 0.5); P([0.1, 0.36, 0.3, 0.6, 0.34, 0.3], '#8fa2a8'); }); for (var i = -3; i <= 3; i++) { var k = sqrt(1 - i * i / 12.5); Q([i * 0.27, -k, i * 0.34, 0, i * 0.27, k], 0.05, '#caa86c'); Q([-k, i * 0.27, 0, i * 0.34, k, i * 0.27], 0.05, '#a8844c'); } [[-0.85, -0.6], [0.85, -0.6], [-0.4, -0.96], [0.4, -0.96]].forEach(function (q) { SP(q[0], q[1], 0.13, '#6f6a68'); }); }, 1],
    cnet: [[-1.1, -1.1, 1.1, 1.1], function () { for (var i = -2; i <= 2; i++) { var k = sqrt(1 - i * i / 6); for (var j = 0; j < 7; j++) { var u = -k + (j + 0.5) * k * 2 / 7; E(i * 0.42, u, 0.075, k / 7.5, j % 2 ? '#8a8480' : '#5c5658'); E(u, i * 0.42, k / 7.5, 0.075, j % 2 ? '#a89e94' : '#6b6462'); } } for (i = 0; i < 8; i++) { var a = i * TAU / 8; SP(cos(a) * 0.95, sin(a) * 0.95, 0.14, '#7d6a5c'); } }, 1],
    scrap: [[-1.05, -0.9, 1.05, 0.95], function () { ly(function () { PG([-0.9, -0.5, 0.2, -0.72, 0.9, -0.3, 0.7, 0.36, -0.6, 0.5], '#8f4a28', 0.65); PG([-0.3, 0.1, 0.96, 0.24, 0.86, 0.8, -0.2, 0.74], '#77706c', 0.6); bar(-0.95, 0.5, 0.1, -0.8, 0.14, '#5a5452'); }); ly(function () { rv(-0.1, 0.64, 0.74, 0.68, 4, 0.06); C(0.36, -0.2, 0.2, '#2a1418'); A(0.36, -0.2, 0.2, 0, TAU, 0.07, '#c98f35'); PG([-0.7, -0.4, -0.3, -0.5, -0.4, -0.1], '#d8641c', 0.4); }); }],
    bottle: [[-0.6, -1.05, 0.6, 1.35], function () { ly(function () { SG([-0.46, -0.96, 0.46, -0.96, 0.48, 0.26, 0.2, 0.56, 0.18, 1.0, -0.18, 1.0, -0.2, 0.56, -0.48, 0.26], '#4c8a5a', 0.7); PG([-0.24, 0.92, 0.24, 0.92, 0.22, 1.12, -0.22, 1.12], '#8a5a30', 0.4); PG([-0.46, -0.6, 0.46, -0.6, 0.46, 0.0, -0.46, 0.0], '#dcc898', 0.5); L([-0.3, -0.3, 0.26, -0.3], 0.09, '#8a2a20'); P([-0.38, 0.06, -0.26, 0.06, -0.12, 0.5, -0.2, 0.5], '#d6f6cc'); PG([-0.1, 1.1, 0.14, 1.1, 0.3, 1.3, 0.02, 1.28], '#d8c8a0', 0.4); }); }],
    pasty: [[-1.1, -0.72, 1.1, 0.72], function () { ly(function () { SG([-1.04, 0, -0.5, 0.42, 0, 0.62, 0.5, 0.42, 1.04, 0, 0.5, -0.42, 0, -0.62, -0.5, -0.42], '#c5852c', 0.6); PG([-0.7, 0, 0, 0.4, 0.7, 0, 0, -0.4], '#ecc268', 0.6); [-0.66, -0.36, 0.36, 0.66].forEach(function (x) { Q([x, 0.36 - abs(x) * 0.32, x * 0.82, 0, x, -0.36 + abs(x) * 0.32], 0.045, '#8a5018'); }); Q([-0.4, 0.04, 0, 0.1, 0.4, 0.02], 0.06, '#8a5018'); P([-0.3, 0.14, 0.02, 0.32, 0.12, 0.2, -0.14, 0.08], '#fff0b8'); }); }],
    fwork: [[-1.35, -0.45, 1.1, 0.45], function () { ly(function () { bar(-1.3, -0.12, -0.2, -0.12, 0.08, '#9a6a3c'); CY(-0.75, -0.2, 1.15, 0.4, '#a8325a'); [-0.5, -0.14, 0.2].forEach(function (x) { PG([x - 0.08, -0.2, x + 0.04, -0.2, x + 0.14, 0.2, x + 0.02, 0.2], '#e8c25a', 0.4); }); PG([0.36, -0.32, 1.0, 0, 0.36, 0.32], '#d8a634', 0.6); }); }],
    dynamite: [[-0.8, -1.1, 0.8, 1.15], function () { ly(function () { [-0.44, 0.44, 0].forEach(function (x, i) { CX(x - 0.24, -1, 0.48, 1.9 + i * 0.04, i === 2 ? '#c23428' : '#8f241e'); C(x, 0.88, 0.14, '#e8d0a0'); }); PG([-0.72, -0.2, 0.72, -0.2, 0.72, 0.12, -0.72, 0.12], '#4a3a34', 0.5); Q([0, 0.9, 0.05, 1.06, 0.2, 1.1], 0.07, '#d8c08a'); }); }],
    wagon: [[-1.55, -0.1, 1.55, 2.0], function () { ly(function () { [-0.95, -0.4, 0.2, 0.8].forEach(function (x, i) { PG([x - 0.36, 1.5, x - 0.2, 1.8 + (i % 2) * 0.1, x + 0.16, 1.86, x + 0.4, 1.52], i % 2 ? '#352c32' : '#463c40', 0.7); }); }); ly(function () { PG([-1.3, 0.5, 1.3, 0.5, 1.45, 1.55, -1.45, 1.55], '#64483a', 0.6); [0.78, 1.04, 1.3].forEach(function (y) { L([-1.34 - (y - 0.5) * 0.12, y, 1.34 + (y - 0.5) * 0.12, y], 0.035, '#2e1c1c'); }); [-1.0, 0, 1.0].forEach(function (x) { PG([x - 0.09, 0.5, x + 0.09, 0.5, x + 0.1, 1.54, x - 0.1, 1.54], '#5f6a68', 0.5); rv(x, 0.6, x, 1.44, 4, 0.04); }); CY(-1.5, 1.48, 3.0, 0.15, '#7d8884'); CY(-1.3, 0.4, 2.6, 0.14, '#4a5250'); skullAt(0.5, 1.02, 0.24, '#bfe8d8'); }); }],
    wheelw: [[-1.05, -1.05, 1.05, 1.05], function () { SP(0, 0, 1, '#4e5654'); C(0, 0, 0.74, '#231a20'); for (var i = 0; i < 5; i++) { var a = i * TAU / 5; L([0, 0, cos(a) * 0.8, sin(a) * 0.8], 0.17, '#6f7a76'); } SP(0, 0, 0.24, '#8d9a94'); }, 1],
    bone: [[-1.15, -0.45, 1.15, 0.45], function () { ly(function () { SG([-0.72, 0.13, -0.8, 0.36, -1.04, 0.3, -1.0, 0.04, -1.06, -0.24, -0.82, -0.34, -0.7, -0.12, 0.7, -0.12, 0.8, -0.34, 1.04, -0.28, 1.0, 0.0, 1.06, 0.28, 0.82, 0.36, 0.7, 0.13], '#dac79c', 0.6); L([-0.6, 0.06, 0.4, 0.07], 0.05, '#fff4d4'); L([0.1, -0.1, 0.2, 0.04], 0.035, '#7a5a3c'); }); }],
    fbomb: [[-1.02, -1.15, 1.02, 1.75], function () { ly(function () { fins('#7a6e68'); SG([-0.62, 0.8, 0.62, 0.8, 0.94, 0.1, 0.8, -0.6, 0.0, -1.08, -0.8, -0.6, -0.94, 0.1], '#4d4a44', 0.75); PG([-0.92, 0.22, 0.92, 0.22, 0.94, 0.0, -0.94, 0.0], '#c8641c', 0.5); P([-0.66, 0.02, -0.52, 0.62, -0.32, 0.62, -0.42, -0.5, -0.6, -0.4], '#9a9088'); rv(-0.5, 0.7, 0.5, 0.7, 4, 0.06); }); }],
    shell: [[-1.05, -0.45, 1.1, 0.45], function () { ly(function () { CY(-0.95, -0.36, 1.35, 0.72, '#b88030'); CY(-0.98, -0.42, 0.18, 0.84, '#8a5a20'); PG([0.36, -0.36, 0.76, -0.24, 1.04, 0, 0.76, 0.24, 0.36, 0.36], '#7b7674', 0.65); L([0.3, -0.36, 0.3, 0.36], 0.08, '#5a3416'); }); }],
    crate: [[-1.08, -1.08, 1.08, 1.08], function () { ly(function () { for (var i = 0; i < 4; i++) PG([-1, -1 + i * 0.5, 1, -1 + i * 0.5, 1, -0.53 + i * 0.5, -1, -0.53 + i * 0.5], i % 2 ? '#94683a' : '#83582f', 0.45); }); ly(function () { bar(-0.86, -0.86, 0.86, 0.86, 0.2, '#6a4224'); [[-1, -1, 2, 0.24], [-1, 0.76, 2, 0.24]].forEach(function (q) { RG(q[0], q[1], q[2], q[3], '#a87a46'); }); [[-1, -1], [0.76, -1]].forEach(function (q) { RG(q[0], q[1], 0.24, 2, '#9a6c3a'); }); [[-0.88, -0.88], [0.88, -0.88], [-0.88, 0.88], [0.88, 0.88]].forEach(function (q) { SP(q[0], q[1], 0.07, '#5a5452'); }); }); }],
    spear: [[-2.4, -0.65, 1.1, 0.65], function () { spear('#d8c8a0'); }],
    skyspear: [[-2.4, -0.65, 1.1, 0.65], function () { spear('#a8b2b4'); }],
    missile: [[-1.2, -0.62, 1.1, 0.62], function () { ly(function () { PG([-0.84, 0.18, -1.14, 0.58, -0.46, 0.2], '#a8431e', 0.5); PG([-0.84, -0.18, -1.14, -0.58, -0.46, -0.2], '#7a2c18', 0.5); CY(-0.86, -0.24, 1.42, 0.48, '#a0522e'); PG([0.52, -0.24, 1.04, 0, 0.52, 0.24], '#dccba6', 0.6); PG([-0.32, -0.25, -0.12, -0.25, -0.12, 0.25, -0.32, 0.25], '#e8a02a', 0.4); L([0.26, -0.1, 0.38, 0.06, 0.48, -0.06], 0.045, '#3a1a18'); C(0.3, 0.1, 0.04, '#3a1a18'); }); }],
    bolt: [[-2.8, -0.45, 0.85, 0.45], function () { ly(function () { bar(-2.3, 0, 0.1, 0, 0.17, '#9a6a3c'); PG([-2.24, 0.07, -2.72, 0.36, -2.2, 0.32, -1.8, 0.07], '#b3261e', 0.5); PG([-2.24, -0.07, -2.72, -0.36, -2.2, -0.32, -1.8, -0.07], '#7c1a1c', 0.5); PG([-0.02, -0.12, -0.12, -0.26, 0.76, 0, -0.12, 0.26, -0.02, 0.12], '#b8b4ae', 0.65); RG(-0.26, -0.13, 0.22, 0.26, '#c98f35'); }); }]
  };
  function skullAt(x, y, r, c) { g.save(); g.translate(x, y); skull(r, c); g.restore(); }
  function itemSp(k) { var q = IT[k]; return bake('it' + k, q[0], q[1], { light: q[2] ? 0 : 0.25, sand: 0 }); }
  function shadeSp() { return bake('itshade', [-1.02, -1.02, 1.02, 1.02], function () { var gr = g.createRadialGradient(-0.36, 0.42, 0.1, 0, 0, 1); if (gr && gr.addColorStop) { gr.addColorStop(0, 'rgba(255,232,180,0.42)'); gr.addColorStop(0.45, 'rgba(120,60,50,0.05)'); gr.addColorStop(1, 'rgba(34,10,34,0.62)'); C(0, 0, 0.99, gr); } }, { light: 0, rim: 0, line: 0, grain: 0, sand: 0 }); }
  function thing(k, x, y, r, rot, a) {                       // false while the picture is missing
    var q = IT[k]; if (!q || !(DENSE || artOf('it' + k))) return false;
    if (a !== undefined) GA *= a;
    if (DNG) sign(k, x, y, r, rot || 0);
    put(itemSp(k), x, y, rot || 0, r); if (q[2] && k !== 'net' && k !== 'cnet' && (DENSE || artOf('itshade'))) put(shadeSp(), x, y, 0, r);
    if (a !== undefined) GA /= a;
    return true;
  }
  // the common sign of everything that hurts: a broken warm light edge from the upper left and a short brushed trail
  var DNG = null, SAFE = { megastone: 1, cheese: 1, stopsign: 1, missile: 1, wagon: 1, firework: 1, clockhand: 1 }, TRL = [[-2.6, -0.62, 0.3, 0.62], function () { layer(function () { P([0.2, 0.42, -0.7, 0.5, -1.5, 0.34, -1.0, 0.26, -1.9, 0.14, -0.6, 0.1, 0.2, 0.16], '#ffcf86'); P([0.2, 0.12, -1.1, 0.06, -2.5, -0.04, -1.4, -0.1, -1.8, -0.18, 0.2, -0.16], '#ffb860'); P([0.2, -0.2, -0.8, -0.2, -1.6, -0.34, -0.9, -0.36, -1.1, -0.46, 0.2, -0.42], '#e8914a'); P([0.1, 0.32, -0.8, 0.38, -0.3, 0.26], '#fff0c4'); }, { light: 0, sand: 0, sh: 0 }); }];
  function edgeOf(sp) {                                      // the outline in light colour, with three brushed gaps
    var t = sp.tint.edge, x, i, a, w, h; if (t) return t; t = tinted(sp, '#ffe0a0'); sp.tint['#ffe0a0'] = null; x = cx2(t); if (!x) return t; w = t.width; h = t.height; x.globalCompositeOperation = 'destination-out'; x.lineWidth = max(1.5, min(w, h) * 0.09); x.strokeStyle = '#000';
    for (i = 0; i < 3; i++) { a = 0.5 + i * 2.2; x.beginPath(); x.moveTo(w / 2 + cos(a) * w * 0.2, h / 2 + sin(a) * h * 0.2); x.lineTo(w / 2 + cos(a + 0.2) * w * 0.7, h / 2 + sin(a + 0.2) * h * 0.7); x.stroke(); } return (sp.tint.edge = t);
  }
  function sign(k, x, y, r, rot) {
    var p = DNG, sp = itemSp(k), vx = num(p.vx, 0), vy = num(p.vy, 0), v = sqrt(vx * vx + vy * vy), d = 0.062, e; DNG = null; if (!sp) return;
    if (v > 1.5 && (DENSE || artOf('ittrail'))) { e = min(r, 0.42); al(0.85); put(bake('ittrail', TRL[0], TRL[1], { light: 0, sand: 0 }), x, y, atan2(vy, vx), e * clamp(0.55 + v * 0.05, 0.7, 1.25), e * 0.95); }
    e = edgeOf(sp); g.save(); g.translate(x - d * 0.75, y + d); g.rotate(rot); g.scale(r * 1.03, r * 1.03); al(1); blit(e, sp.x, sp.y, sp.w, sp.h); g.restore();
  }
  function at(x, y, r, rot, fn) { g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(r, r); fn(); g.restore(); }
  function itemLive(k, x, y, r, rot) {                       // the moving bits on top
    if (k === 'clock') at(x, y, r, rot, function () { L([0, 0, cos(T * 9) * 0.55, sin(T * 9) * 0.55], 0.08, '#a8281e'); C(0, 0, 0.1, BRASS); });
    else if (k === 'mine' && sin(T * 18) > 0) { C(x, y, r * 0.24, '#ff5a30'); glow(x, y, r * 1.1, r * 1.1, RED, 0.8); }
    else if (k === 'bomb') at(x, y, r, rot, function () { var q = floor(T * FX2) % 3; star(0.32, 1.58, 0.26 + q * 0.07, q); glow(0.32, 1.58, 0.9, 0.9, FIRE, 0.8); });
    else if (k === 'coal') glow(x, y, r * 1.7, r * 1.7, FIRE, 0.45);
  }
  function star(x, y, r, q) { var a = [], i; for (i = 0; i < 12; i++) { var k = i % 2 ? r * 0.36 : r * (0.8 + 0.3 * rnd(i + q * 5)); a.push(x + cos(i * TAU / 12 + q) * k, y + sin(i * TAU / 12 + q) * k); } P(a, '#ffb53a'); C(x, y, r * 0.34, '#fff4cc'); }
  function lineTo(p, px, py, l, c) { if (isFinite(px) && isFinite(py)) rope([px + 0.6, py + 0.5, (px + 0.6 + p.x - cos(p.rot) * l) / 2, (py + 0.5 + p.y - sin(p.rot) * l) / 2 - 0.12, p.x - cos(p.rot) * l, p.y - sin(p.rot) * l], 0.045, c); }
  function shotArt(p, px, py) { DNG = SAFE[p.kind] ? null : p; try { return shotArt1(p, px, py); } finally { DNG = null; } }
  function shotArt1(p, px, py) {
    var x = num(p.x, 0), y = num(p.y, 0), vx = num(p.vx, 0), vy = num(p.vy, 0), rot = num(p.rot, 0), r = num(p.r, 0.3), i, k = p.kind, m, dir = atan2(vy, vx);
    function tail(c, w) { if (vx || vy) for (var j = 1; j < 4; j++) puff(x - vx * 0.022 * j, y - vy * 0.022 * j, w * (1.1 - j * 0.12), 0.6 - j * 0.13, c, j); }
    switch (k) {
      case 'molotov': if (!thing('bottle', x, y, 0.25, rot)) return false; fire(x - sin(rot) * 0.3, y + cos(rot) * 0.3, 0.14, 0.48, floor(x)); return true;
      case 'bottle': return thing('bottle', x, y, 0.24, rot);
      case 'net': return thing('net', x, y, 0.72, rot || T * 2.4);
      case 'chainnet': return thing('cnet', x, y, 0.72, rot || T * 2.4);
      case 'barrel': if (!artOf('ittoxic')) return false; tail('#6f8440', 0.3); return thing('toxic', x, y, 0.41, rot);
      case 'bomb': if (!thing('fbomb', x, y, 0.4, 0)) return false; if (sin(T * 40) > 0) { C(x, y - 0.36, 0.07, '#ff6a3a'); glow(x, y - 0.36, 0.3, 0.3, RED, 0.7); } return true;
      case 'zbomb': if (!thing('fbomb', x, y, 0.29, 0)) return false; if (sin(T * 40) > 0) { C(x, y - 0.27, 0.055, '#ff6a3a'); glow(x, y - 0.27, 0.24, 0.24, RED, 0.7); } return true;
      case 'gbomb': glow(x, y, 0.7, 0.7, '#7fe8d0', 0.5); return thing('fbomb', x, y, 0.27, 0, 0.85);
      case 'cannonball': if (!artOf('itiron')) return false; tail('#5a4038', 0.24); glow(x - vx * 0.012, y - vy * 0.012, 0.6, 0.6, FIRE, 0.5); return thing('iron', x, y, 0.37, rot);
      case 'mace': return thing('ball', x, y, r * 1.16, rot);
      case 'scrapchunk': return thing('scrap', x, y, 0.42, rot);
      case 'rock': return thing('boulder', x, y, 0.56, rot);
      case 'megastone': if (!artOf('meg1.3') || !artOf('megl1.3')) return false; g.save(); g.translate(x, y); g.scale(r / 1.3, r / 1.3); bigStone(0, 0, 1.3, rot, 0); g.restore(); return true;
      case 'pastizzone': if (!artOf('itpasty')) return false; glow(x, y, 0.9, 0.9, FIRE, 0.45); tail('#e8dcc4', 0.2); return thing('pasty', x, y, 0.54, rot);
      case 'pastizzo': return thing('pasty', x, y, 0.3, rot);
      case 'firework': if (!artOf('itfwork')) return false; glow(x - cos(rot) * 0.5, y - sin(rot) * 0.5, 0.5, 0.5, FIRE, 0.8); sparks(x - cos(rot) * 0.5, y - sin(rot) * 0.5, num(p.hue, 0) * 0.1); return thing('fwork', x, y, 0.36, rot);
      case 'spear': if (!artOf('itspear')) return false; lineTo(p, px, py, 0.9, '#b9a27a'); return thing('spear', x, y, 0.42, rot);
      case 'skyspear': if (!artOf('itskyspear')) return false; lineTo(p, px, py, 1.0, '#d8c08a'); return thing('skyspear', x, y, 0.45, rot);
      case 'coal': glow(x, y, 0.55, 0.55, FIRE, 0.6); return thing('coal', x, y, 0.31, rot);
      case 'dynamite': if (!thing('dynamite', x, y, 0.25, rot)) return false; i = floor(T * FX2) % 3; star(x - sin(rot) * 0.29, y + cos(rot) * 0.29, 0.09 + i * 0.02, i); glow(x - sin(rot) * 0.29, y + cos(rot) * 0.29, 0.35, 0.35, FIRE, 0.8); return true;
      case 'wagon': if (!artOf('itwagon') || !artOf('itwheelw')) return false; for (i = 1; i < 4; i++) puff(x - (vx < 0 ? -1 : 1) * (1.2 + i * 0.6), y - 0.2, 0.7 - i * 0.12, 0.4, '#9ab8ae', i); glow(x, y + 0.2, 2.0, 1.2, '#7fe8d0', 0.35); thing('wheelw', x - 0.75, y - 0.4, 0.33, -x * 3); thing('wheelw', x + 0.75, y - 0.4, 0.33, -x * 3 + 1); return thing('wagon', x, y - 0.72, 1, 0);
      case 'bone': return thing('bone', x, y, 0.58, rot + 0.6);
      case 'sporeball': glow(x, y, 0.85, 0.85, '#ff9a4a', 0.4); return thing('spore', x, y, 0.36, rot);
      case 'shell': if (!artOf('itshell')) return false; tail('#5a4038', 0.18); glow(x - cos(dir) * 0.35, y - sin(dir) * 0.35, 0.45, 0.45, FIRE, 0.6); return thing('shell', x, y, 0.34, dir);
      case 'anchor': if (!artOf('itanchor')) return false; chainL(x, y + 0.5, x - vx * 0.12, y - vy * 0.12 + 1.4, 0.1, 3); m = sin(rot * 0.3) * 0.4; return thing('anchor', x + sin(m) * 0.3, y + 0.45 - cos(m) * 0.3, 0.75, m);
      case 'crate': return thing('crate', x, y, 0.43, rot * 0.5);
      case 'missile': if (!artOf('itmissile')) return false;
        if (p.trail) for (i = 0; i < p.trail.length; i += 4) { m = (i + 2) / (p.trail.length + 2); puff(p.trail[i], p.trail[i + 1], 0.16 + (1 - m) * 0.32, 0.55 * m, m > 0.75 ? '#7a6658' : '#4c4042', i); }
        at(x, y, 1, rot, function () { jet(-0.3, 0, 0.6, 0.12, 1); }); return thing('missile', x, y, 0.37, rot);
      case 'bolt': if (!artOf('itbolt')) return false; al(0.35); L([x - cos(rot) * 2, y - sin(rot) * 2, x - cos(rot) * 5.5, y - sin(rot) * 5.5], 0.16, '#ffe9a8'); al(1); return thing('bolt', x, y, 1, rot);
      case 'clockhand': if (!artOf('ithand')) return false; m = p.big ? 0.62 : 0.46; glow(x, y, 1.3, 1.3, GOLD, 0.4); thing('hand', x - vx * 0.015, y - vy * 0.015, m, rot + 0.7, 0.35); return thing('hand', x, y, m, rot);
      case 'stopsign': case 'plate': case 'gear': case 'keg': return thing(k, x, y, r, k === 'plate' ? sin(rot) * 0.3 : rot);
      case 'redpen': return thing(k, x, y, 0.42, dir);
      case 'needle': case 'cheese': case 'dumpling': case 'pot': case 'chime': case 'clock': case 'cone': case 'book': case 'chalkbag': case 'mine':
        r = max(0.3, r) * 1.15; rot = k === 'needle' || k === 'chime' || k === 'book' ? sin(T * 9 + x) * 0.15 : rot; if (!thing(k, x, y, r, rot)) return false; itemLive(k, x, y, r, rot); return true;
    }
    return false;
  }
  // ---- the helpers: rust bat, paratrooper (under his sail, then on a scooter), tin gull. Same anchor as the old drawings, looking to +x
  function batWing() { return bake('hbw', [-0.1, -0.4, 0.95, 0.5], function () {
    layer(function () { SG([0, 0.06, 0.16, 0.3, 0.42, 0.42, 0.86, 0.14, 0.78, -0.02, 0.7, -0.24, 0.58, -0.06, 0.46, -0.3, 0.33, -0.08, 0.2, -0.24, 0.02, -0.12], '#8a4226', 0.6); P([0.5, 0.02, 0.62, 0.1, 0.58, -0.02], '#2a1216'); P([0.28, 0.12, 0.34, 0.2, 0.36, 0.08], '#2a1216'); }, { sand: 0 });
    Q([0, 0.06, 0.16, 0.3, 0.42, 0.42], 0.07, '#5c5250'); Q([0.42, 0.42, 0.66, 0.32, 0.87, 0.14], 0.05, '#5c5250'); Q([0.42, 0.4, 0.62, 0.12, 0.7, -0.22], 0.035, '#5c5250'); Q([0.42, 0.4, 0.42, 0.08, 0.46, -0.27], 0.035, '#5c5250'); Q([0.42, 0.4, 0.26, 0.1, 0.2, -0.2], 0.03, '#5c5250'); Q([0, 0.09, 0.16, 0.325, 0.42, 0.445], 0.02, '#e0b88a'); SP(0.42, 0.42, 0.05, BRASS); spike(0.42, 0.44, 0.06, 0.08, 0.025, '#d8c8a0');
  }, { sand: 0, light: 0.4 }); }
  function batBody(m) { return bake('hbb' + m, [-0.32, -0.5, 0.32, 0.55], function () {
    layer(function () { SG([-0.2, 0.02, -0.17, -0.24, -0.06, -0.42, 0.06, -0.42, 0.17, -0.24, 0.2, 0.02], '#6a4434', 0.6); [-0.12, -0.24].forEach(function (y) { L([-0.15, y, 0.15, y], 0.025, '#3a2020'); }); rv(-0.1, -0.06, 0.1, -0.06, 3, 0.02); [-0.09, 0.06].forEach(function (x) { spike(x, -0.4, 0.02, -0.09, 0.025, '#d8c8a0'); }); }, { sand: 0 });
    layer(function () { [-1, 1].forEach(function (s) { PG([s * 0.05, 0.22, s * 0.2, 0.52, s * 0.25, 0.16], '#8a4a2e', 0.6); P([s * 0.11, 0.22, s * 0.19, 0.42, s * 0.21, 0.18], '#3a1c1e'); }); SG([-0.24, 0.1, -0.2, 0.25, 0, 0.31, 0.2, 0.25, 0.24, 0.1, 0.13, -0.08, 0, -0.13, -0.13, -0.08], '#7c4a34', 0.6); P([-0.21, 0.17, -0.04, 0.09, -0.06, 0.2, -0.17, 0.25], '#4a2620'); P([0.21, 0.17, 0.04, 0.09, 0.06, 0.2, 0.17, 0.25], '#4a2620'); }, { sand: 0, light: 0.3 });
    E(-0.11, 0.115, 0.062, m ? 0.05 : 0.04, '#1c0c12', -0.35); E(0.11, 0.115, 0.062, m ? 0.05 : 0.04, '#1c0c12', 0.35); E(-0.105, 0.11, 0.04, m ? 0.036 : 0.026, '#ffb04a', -0.35); E(0.105, 0.11, 0.04, m ? 0.036 : 0.026, '#ffb04a', 0.35); C(-0.09, 0.11, 0.013, '#2a0c10'); C(0.09, 0.11, 0.013, '#2a0c10');
    PG([-0.05, 0.05, 0.05, 0.05, 0.03, 0.0, -0.03, 0.0], '#a8664a', 0.4); if (m) { SG([-0.1, -0.02, 0.1, -0.02, 0.07, -0.14, -0.07, -0.14], '#2a0c14', 0.2); [-0.07, 0.04].forEach(function (x) { P([x, -0.02, x + 0.035, -0.02, x + 0.017, -0.1], '#efe0ba'); }); } else { Q([-0.09, -0.02, 0, -0.045, 0.09, -0.02], 0.018, '#2a0c14'); P([-0.06, -0.03, -0.03, -0.035, -0.045, -0.085], '#efe0ba'); P([0.06, -0.03, 0.03, -0.035, 0.045, -0.085], '#efe0ba'); }
  }, { sand: 0, light: 0.35 }); }
  var PARA = [{ suit: '#8a4a2c', sail: '#c8643a', sail2: '#d8c49a', skin: '#c98a5a', beard: '#4a2a1c', cap: '#5c6a4c' }, { suit: '#4c5a5c', sail: '#d0a040', sail2: '#8a3a2c', skin: '#e0b088', beard: null, cap: '#8a5a34' }];
  function paraHead(k, m, X, Y) { var on = function (f) { return function () { g.save(); g.translate(X, Y); f(); g.restore(); }; };      // round goggles pushed up, a leather cap with one ear flap flying
    layer(on(function () { face(0.03, 0, 0.27, { skin: k.skin, beard: k.beard, brow: '#2a1a18', long: 1.1, m: m }); }), { light: 0.25, sh: 0.03 });
    layer(on(function () { SG([-0.27, 0.0, -0.27, 0.2, -0.1, 0.33, 0.12, 0.32, 0.26, 0.16, 0.05, 0.14, -0.1, 0.1, -0.13, -0.12, -0.24, -0.14], k.cap, 0.6); PG([-0.24, -0.06, -0.42, -0.02 + (m ? 0.08 : 0), -0.4, 0.08 + (m ? 0.08 : 0), -0.24, 0.08], sh(k.cap, -0.2), 0.5); [0.05, 0.19].forEach(function (x) { E(x, 0.2, 0.075, 0.07, '#3a2420'); E(x, 0.2, 0.052, 0.048, '#7fc4c0'); C(x - 0.015, 0.22, 0.014, '#f4fff8'); }); }), { sand: 0, sh: 0.02 });
  }
  function paraSp(v, m, ride) {
    var k = PARA[v]; return bake('hp' + (ride ? 'r' : 'c') + v + m, ride ? [-0.55, 0.25, 0.85, 1.95] : [-0.5, -0.15, 0.56, 1.95], function () {
      var y = ride ? 0.4 : 0;
      if (!ride) layer(function () { bar(-0.16, 0.95, -0.24, 1.35, 0.13, sh(k.suit, -0.2)); bar(-0.24, 1.32, -0.2, 1.72, 0.12, sh(k.suit, -0.2)); SP(-0.19, 1.76, 0.075, k.skin); }, { sand: 0 });
      layer(function () { if (ride) { bar(-0.08, 0.92, 0.16, 0.7, 0.19, '#4a342c'); bar(0.16, 0.72, 0.05, 0.42, 0.16, '#4a342c'); bar(-0.1, 0.9, -0.16, 0.66, 0.18, '#3a2824'); bar(-0.16, 0.68, -0.24, 0.42, 0.15, '#3a2824'); PG([-0.02, 0.34, 0.24, 0.34, 0.2, 0.46, 0, 0.47], '#2a1c1c', 0.4); } else { bar(-0.1, 0.52, -0.18, 0.24, 0.18, '#3a2824'); bar(-0.18, 0.26, -0.28, 0.02, 0.15, '#3a2824'); bar(0.1, 0.52, 0.2, 0.28, 0.18, '#4a342c'); bar(0.2, 0.3, 0.14, 0.04, 0.15, '#4a342c'); PG([0.06, -0.08, 0.32, -0.06, 0.26, 0.06, 0.08, 0.07], '#2a1c1c', 0.4); PG([-0.36, -0.1, -0.12, -0.08, -0.2, 0.05, -0.36, 0.04], '#2a1c1c', 0.4); } }, { sand: 0 });
      layer(function () { SG([-0.25, 0.5 + y, 0.22, 0.5 + y, 0.26, 0.9 + y, 0.16, 1.08 + y, -0.16, 1.08 + y, -0.28, 0.9 + y], k.suit, 0.6); PG([-0.45, 0.56 + y, -0.24, 0.54 + y, -0.22, 1.02 + y, -0.42, 1.0 + y], '#7a5a34', 0.5); L([-0.42, 0.78 + y, -0.24, 0.78 + y], 0.03, '#3a2418'); L([-0.2, 1.06 + y, 0.16, 0.54 + y], 0.055, '#3a2418'); L([0.18, 1.06 + y, -0.18, 0.54 + y], 0.055, '#3a2418'); SP(0.0, 0.8 + y, 0.055, BRASS); PG([-0.25, 0.48 + y, 0.23, 0.48 + y, 0.23, 0.57 + y, -0.25, 0.57 + y], '#3a2418', 0.4); });
      paraHead(k, m, 0.03, 1.3 + y - (ride ? 0.03 : 0));
      layer(function () { if (ride) { bar(0.1, 1.38, 0.3, 1.12, 0.15, k.suit); bar(0.3, 1.14, 0.5, 1.24, 0.13, k.suit); SP(0.54, 1.26, 0.08, k.skin); Q([0.18, 1.36, 0.3, 1.22, 0.32, 1.1], 0.025, sh(k.suit, -0.5)); } else { bar(0.16, 0.95, 0.42, 1.2, 0.14, k.suit); bar(0.42, 1.18, 0.4, 1.66, 0.13, k.suit); SP(0.4, 1.72, 0.08, k.skin); } }, { sand: 0 });
    }, { sand: 0, light: 0.4 });
  }
  function sailSp(v) { var k = PARA[v]; return bake('hps' + v, [-1.55, -0.3, 1.55, 1.1], function () {
    layer(function () { for (var i = 0; i < 6; i++) { var a = PI - i * PI / 6, b = PI - (i + 1) * PI / 6, m = (a + b) / 2, o = []; for (var j = 0; j <= 5; j++) { var q = lerp(a, b, j / 5), bul = 1 + 0.035 * sin(j / 5 * PI); o.push(cos(q) * 1.5 * bul, sin(q) * 1.02 * bul); } o.push(cos(b) * 0.5, -0.02 + sin(b) * 0.1, cos(m) * 0.9, 0.06 + sin(m) * 0.16, cos(a) * 0.5, -0.02 + sin(a) * 0.1); PG([0, 0.98].concat([cos(a) * 1.0, 0.74 * sin(a) + 0.2, cos(a) * 1.5, sin(a) * 0.14 - 0.02, cos(m) * 1.3, 0.1, cos(b) * 1.5, sin(b) * 0.14 - 0.02, cos(b) * 1.0, 0.74 * sin(b) + 0.2]), i % 2 ? k.sail : k.sail2, 0.5); } }, { sand: 0.4 });
    layer(function () { PG([-0.62, 0.3, -0.24, 0.36, -0.28, 0.62, -0.6, 0.56], '#b8a47c', 0.5); L([-0.6, 0.34, -0.3, 0.4], 0.02, '#5a3a28'); L([-0.58, 0.52, -0.32, 0.57], 0.02, '#5a3a28'); g.save(); g.translate(0.36, 0.42); star8(0, 0, 0.17, '#3a2420'); g.restore(); }, { sand: 0, sh: 0.02 });
  }, { sand: 0.3 }); }
  function scootSp() { return bake('hpk', [-0.95, 0.0, 1.15, 1.4], function () {
    layer(function () { CY(-0.92, 0.34, 0.4, 0.2, '#6f6a68'); C(-0.92, 0.44, 0.08, '#2a1418'); RG(-0.72, 0.3, 0.3, 0.34, '#7a3a24'); rv(-0.68, 0.6, -0.46, 0.6, 3, 0.02); });
    layer(function () { PG([-0.74, 0.22, 0.62, 0.22, 0.72, 0.34, 0.6, 0.41, -0.7, 0.4], '#a0522c', 0.6); hazard(-0.4, 0.3, 0.7, 0.07); bar(0.5, 0.3, 0.42, 1.24, 0.09, '#8d8078'); CY(0.3, 1.2, 0.36, 0.08, '#3a2a2a'); PG([0.42, 0.62, 0.72, 0.6, 0.68, 0.98, 0.44, 1.0], '#c8903a', 0.55); C(0.68, 0.8, 0.085, '#3a2420'); C(0.69, 0.8, 0.06, '#ffe6a0'); spike(0.66, 0.24, 0.42, 0.04, 0.09, '#d8c8a0'); spike(0.62, 0.36, 0.34, 0.1, 0.07, '#d8c8a0'); });
  }, { sand: 0.3 }); }
  function gullWing() { return bake('hgw', [-0.62, -0.1, 0.3, 1.05], function () { layer(function () { [[-0.5, 0.62], [-0.36, 0.8], [-0.2, 0.94], [-0.02, 1.0]].forEach(function (q, i) { PG([-0.24 + i * 0.1, 0.0, -0.02 + i * 0.08, 0.02, q[0] + 0.12, q[1] - 0.05, q[0], q[1]], ['#8b8580', '#a39c92', '#bdb4a4', '#d6ccb6'][i], 0.55); }); SG([-0.28, 0.0, 0.22, 0.02, 0.16, 0.36, -0.1, 0.46, -0.26, 0.26], '#d8cfba', 0.6); rv(-0.16, 0.1, 0.06, 0.34, 4, 0.025); }, { sand: 0 }); }, { sand: 0, light: 0.4 }); }
  function gullBody(m) { return bake('hgb' + m, [-0.92, -0.48, 1.05, 0.42], function () {
    layer(function () { PG([-0.36, -0.1, -0.86, 0.04, -0.8, 0.14, -0.38, 0.14], '#a0522c', 0.55); PG([-0.36, -0.04, -0.8, -0.12, -0.36, 0.06], '#6f6862', 0.5); });
    layer(function () { SG([-0.5, 0.0, -0.36, 0.17, 0.1, 0.2, 0.4, 0.12, 0.44, -0.06, 0.1, -0.2, -0.3, -0.17], '#cfc4ac', 0.6); L([-0.1, 0.19, -0.13, -0.18], 0.022, '#5a4a42'); rv(-0.36, 0.06, -0.16, 0.08, 3, 0.02); PG([-0.17, -0.18, 0.17, -0.18, 0.13, -0.36, -0.13, -0.36], '#4a4042', 0.5); E(0, -0.36, 0.11, 0.05, '#2a1a1e'); });
    layer(function () { if (m) { PG([0.6, 0.06, 1.0, 0.1, 0.62, 0.17], '#d8862a', 0.5); PG([0.58, 0.0, 0.92, -0.12, 0.56, -0.06], '#b8641c', 0.5); } else { PG([0.6, 0.0, 0.92, 0.0, 1.0, 0.02, 0.96, 0.08, 0.6, 0.14], '#d8862a', 0.6); L([0.62, 0.05, 0.94, 0.03], 0.018, '#6a2c14'); } SG([0.32, 0.02, 0.36, 0.2, 0.5, 0.27, 0.65, 0.2, 0.67, 0.04, 0.56, -0.08, 0.4, -0.1], '#e6dcc4', 0.6); E(0.54, 0.12, 0.06, m ? 0.05 : 0.042, '#2a1418'); E(0.545, 0.12, 0.04, m ? 0.036 : 0.028, '#ffb04a'); C(0.555, 0.12, 0.014, '#1c0c12'); PG([0.45, 0.2, 0.63, m ? 0.13 : 0.17, 0.62, 0.2, 0.47, 0.25], '#8b8580', 0.3); }, { sand: 0, sh: 0.03 });
    CX(-0.015, 0.18, 0.03, 0.14, '#6f6862'); A(0, 0.34, 0.07, 0, TAU, 0.035, BRASS);
  }, { sand: 0, light: 0.4 }); }
  function has(a) { if (DENSE) return true; for (var i = 0; i < a.length; i++) if (!artOf(a[i])) return false; return true; }
  function helperArt(e, drop) {
    var st = e.st, v = abs(floor(num(e.slot, 0))) % 2, m, fl, i, u, sw;
    if (e.type === 'pipistrello') {
      m = st === 'dive' ? 'a' : ''; if (!has(['hbw', 'hbb' + m])) return false;
      fl = m ? 0.62 : sin(T * 18 + num(e.slot, 0) * 2.1); if (m) glow(0, 0.05, 0.7, 0.5, RED, 0.35);
      for (i = -1; i < 2; i += 2) { g.save(); g.scale(i, 1); put(batWing(), 0.09, 0.05, fl * 0.55 + 0.05, 1, 1 - abs(fl) * 0.12); g.restore(); }
      put(batBody(m), 0, 0.02 - fl * 0.03, 0); return true;
    }
    if (e.type === 'gabbiano') {
      m = st === 'dive' ? 'a' : ''; if (!has(['hgw', 'hgb' + m])) return false;
      fl = m ? 0.55 : sin(T * 16 + num(e.slot, 0) * 2) * 0.45;
      put(gullWing(), -0.02, 0.08, 0.12, 0.92, 0.2 + 0.95 * fl || 0.02); put(gullBody(m), 0, 0, 0); put(gullWing(), 0.06, 0.06, 0, 1, 0.3 + 0.95 * fl || 0.02); if (m) glow(0.55, 0.12, 0.22, 0.2, RED, 0.6); return true;
    }
    if (e.type === 'paracadutista') {
      if (e.air) {
        m = st === 'drop' ? 'a' : ''; if (!has(['hpc' + v + m, 'hps' + v])) return false; sw = sin(num(e.sway, 0) * 1.3) * 0.12;
        if (!m) { g.save(); g.translate(0, 0.95); g.rotate(sw); for (i = 0; i < 6; i++) L([i < 3 ? -0.19 : 0.4, 0.8, -1.3 + i * 0.52, 2.04], 0.022, '#d8c8a4'); put(sailSp(v), 0, 2.05); g.translate(0, -0.95); put(paraSp(v, m, 0), 0, 0); g.restore(); }
        else { u = e.lz ? clamp(1 - e.lz.t / e.lz.T, 0, 1) : 1; if (u < 0.82) { al(max(0, 1 - u * 1.2)); var oga = GA; GA *= max(0, 1 - u * 1.2); put(sailSp(v), 0.8 * u, 3.0 + u * 2.6, 0.2 * u, 0.86, 0.7); GA = oga; al(1); } put(paraSp(v, m, 0), 0, 0, -0.1); }
        return true;
      }
      m = st === 'lunge' ? 'a' : ''; if (!has(['hpr' + v + m, 'hpk'])) return false;
      fire2(-0.92, 0.44, 0.35 + (abs(num(e.vx, 0)) > 10 ? 0.35 : 0)); u = typeof drop === 'function' ? drop : function () { return 0; };
      [-0.5, 0.55].forEach(function (x, j) { var d = num(u(x, 0.25, 0.85), 0); if (d > 0.04) bar(x, 0.28, x, 0.2 - d, 0.08, '#6f6a68'); if (!thing('tire', x, 0.2 - d, 0.21, -num(e.wheel, 0) + j)) C(x, 0.2 - d, 0.2, '#2a2022'); });
      put(scootSp(), 0, 0); put(paraSp(v, m, 1), -0.06, 0.02 * sin(T * 22), m ? -0.12 : 0); return true;
    }
    return false;
  }
  function fire2(x, y, l) { jet(x, y, l * 0.7, 0.06, 2); }
  function things(b) {                                       // offline: every picture once
    if (!DENSE) return; for (var k in IT) put(itemSp(k), 0, 0); put(shadeSp(), 0, 0); put(bake('ittrail', TRL[0], TRL[1], { light: 0, sand: 0 }), 0, 0);
    ['hover', 'dive'].forEach(function (s) { helperArt({ type: 'pipistrello', st: s, slot: 0 }); helperArt({ type: 'gabbiano', st: s, slot: 0 }); });
    [0, 1].forEach(function (v) { ['chute', 'drop'].forEach(function (s) { helperArt({ type: 'paracadutista', air: true, st: s, slot: v }); }); ['ride', 'lunge'].forEach(function (s) { helperArt({ type: 'paracadutista', st: s, slot: v }); }); });
  }
  // ================================================================ the ordinary enemies: a kit of crews and vehicles. Every kind stands where the old drawing stood, looking to +x
  // one palette per gang: 0 red corsairs, 1 salt crew, 2 rust band, 3 Gozo pirates
  var GG = [{ p: '#a83a2a', q: '#7a3026', coat: '#8a2a22', acc: '#e05a2e', sail: '#c44a2e', flag: '#8e241c', sym: '#efe0ba' }, { p: '#cdc3ac', q: '#4a7cae', coat: '#d6ccb4', acc: '#3f7cae', sail: '#e2d8bc', flag: '#2c5684', sym: '#f4ead0', stripe: '#3f6c98' },
    { p: '#8e5230', q: '#5e4a40', coat: '#5e4a42', acc: '#cc7034', sail: '#7a5238', flag: '#2c2428', sym: '#d8783a' }, { p: '#5c7c40', q: '#b88e30', coat: '#4a6c3e', acc: '#dca838', sail: '#a4ae72', flag: '#30522e', sym: '#f0c850' }];
  var HEADS = [[{ s: '#d09a6c', b: '#4a2a1a' }, { s: '#b0764c', b: null }, { s: '#dca880', b: '#8a4224' }, { s: '#a8704a', b: '#2a1c18' }], [{ s: '#dca67a', b: null }, { s: '#c48a5e', b: '#cfc4a8' }, { s: '#a06a44', b: '#2a1c18' }, { s: '#e0b48c', b: null }],
    [{ s: '#b07a50', b: '#2a1c18' }, { s: '#d8a47a', b: '#b0542a' }, { s: '#c08a60', b: null }, { s: '#94603c', b: '#7a6a58' }], [{ s: '#cc9468', b: '#6a3a1c' }, { s: '#a87048', b: '#2a1c18' }, { s: '#e0ae84', b: '#9a5a2a' }, { s: '#b88258', b: null }]];
  function fo(o) { return Object.assign({ sand: 0, light: 0.2 }, o || {}); }
  function lz(fn, o) { layer(fn, Object.assign({ sand: 0, light: 0.26, sh: 0.04 }, o || {})); }
  function headSp(q, v, m) {                                 // centre of the head at (0, 0); hats: 0 scarf, 1 three-cornered hat, 2 horned iron cap, 3 bone mask with a crest
    var G = GG[q], h = HEADS[q][v]; return bake('xh' + q + v + m, [-0.62, -0.46, 0.5, 0.72], function () {
      lz(function () { face(0, 0, 0.3, { skin: h.s, beard: h.b, brow: v === 1 && h.b ? '#e8dcc0' : '#2a1816', long: 1.15, m: m }); }, { light: 0.12 });
      if (v === 0) lz(function () { var f = m === 'a' ? 0.08 : (m === 's' ? -0.1 : 0); PG([-0.22, 0.1, -0.5, 0.18 + f, -0.6, 0.06 + f, -0.42, 0.06 + f * 0.5, -0.24, 0.02], sh(G.acc, -0.15), 0.5); PG([-0.22, 0.08, -0.44, -0.08 + f, -0.4, -0.16 + f, -0.2, 0.0], sh(G.acc, -0.3), 0.5); SG([-0.3, 0.04, -0.28, 0.24, -0.08, 0.38, 0.16, 0.36, 0.29, 0.2, 0.28, 0.12, 0.0, 0.13, -0.2, 0.06], G.acc, 0.6); Q([-0.26, 0.1, 0, 0.17, 0.28, 0.16], 0.03, sh(G.acc, -0.45)); [[-0.14, 0.22], [0.02, 0.29], [0.17, 0.25]].forEach(function (z) { C(z[0], z[1], 0.025, G.sym); }); }, { sh: 0.02 });
      else if (v === 1) lz(function () { SG([-0.5, 0.18, -0.34, 0.34, -0.22, 0.36, -0.14, 0.58, 0.06, 0.62, 0.22, 0.52, 0.28, 0.34, 0.42, 0.28, 0.48, 0.14, 0.1, 0.1, -0.2, 0.08], q === 1 ? '#2e4660' : '#3a2a2e', 0.6); Q([-0.49, 0.18, -0.2, 0.12, 0.12, 0.14, 0.47, 0.17], 0.05, '#d8a640'); g.save(); g.translate(0.08, 0.36); star8(0, 0, 0.09, '#e8c878'); g.restore(); PG([-0.2, 0.36, -0.44, 0.66, -0.26, 0.66, -0.1, 0.42], G.acc, 0.5); }, { sh: 0.02 });
      else if (v === 2) lz(function () { [[-1, -0.2], [1, 0.18]].forEach(function (s) { PG([s[1], 0.24, s[1] + s[0] * 0.2, 0.32, s[1] + s[0] * 0.24, 0.62, s[1] + s[0] * 0.1, 0.42, s[1] - s[0] * 0.04, 0.38], '#dcc89c', 0.6); }); SG([-0.31, 0.06, -0.28, 0.28, -0.06, 0.4, 0.14, 0.38, 0.3, 0.22, 0.31, 0.12, 0, 0.13], '#8d857c', 0.65); PG([-0.32, 0.03, 0.32, 0.11, 0.31, 0.19, -0.32, 0.12], G.p, 0.45); rv(-0.24, 0.09, 0.26, 0.15, 5, 0.022); PG([0.2, 0.12, 0.29, 0.13, 0.31, -0.07, 0.25, -0.05], '#6f6862', 0.4); }, { sh: 0.02 });
      else lz(function () { for (var i = 0; i < 4; i++) PG([-0.22 + i * 0.1, 0.26, -0.42 + i * 0.12, 0.56 + (i % 2) * 0.08, -0.3 + i * 0.12, 0.6 + (i % 2) * 0.08, -0.12 + i * 0.1, 0.3], i % 2 ? G.acc : sh(G.acc, -0.3), 0.5); SG([-0.28, 0.0, -0.28, 0.24, -0.06, 0.35, 0.18, 0.33, 0.32, 0.18, 0.33, 0.0, 0.24, -0.08, 0.14, -0.02, -0.02, -0.07], '#dcc9a0', 0.55);
        E(0.02, 0.09, 0.085, m === 's' ? 0.05 : 0.08, '#24121a', 0.1); E(0.22, 0.09, 0.065, m === 's' ? 0.05 : 0.08, '#24121a', -0.1); if (m === 's') { L([-0.05, 0.09, 0.09, 0.085], 0.03, '#a8937a'); L([0.17, 0.085, 0.27, 0.09], 0.03, '#a8937a'); } else { E(0.035, 0.085, 0.042, m ? 0.05 : 0.036, m ? '#ffb040' : '#f4e6c0'); E(0.228, 0.085, 0.034, m ? 0.05 : 0.036, m ? '#ffb040' : '#f4e6c0'); C(0.047, 0.085, 0.018, '#24121a'); C(0.236, 0.085, 0.016, '#24121a'); } if (m === 'a') { L([-0.07, 0.21, 0.09, 0.14], 0.04, '#6a4a34'); L([0.3, 0.2, 0.18, 0.14], 0.04, '#6a4a34'); } L([-0.16, 0.28, -0.1, 0.18, -0.15, 0.08], 0.02, '#7a5a42'); }, { sh: 0.02 });
    }, fo());
  }
  function vest(G) {                                         // hips at (0, 0), shoulders at 0.5
    SG([-0.21, -0.02, 0.19, -0.02, 0.24, 0.3, 0.17, 0.52, -0.14, 0.54, -0.26, 0.34], G.coat, 0.62); if (G.stripe) [0.12, 0.25, 0.38].forEach(function (y) { Q([-0.23, y, 0, y - 0.02, 0.22, y + 0.01], 0.06, G.stripe); });
    L([-0.16, 0.5, 0.14, 0.08], 0.06, '#3a2620'); SP(0.0, 0.28, 0.045, BRASS); PG([-0.22, -0.04, 0.2, -0.04, 0.2, 0.06, -0.22, 0.06], '#3a2620', 0.4); PG([0.02, -0.04, 0.12, -0.04, 0.12, 0.06, 0.02, 0.06], '#d8a640', 0.5);
  }
  function seatSp(q) { var G = GG[q]; return bake('xt' + q, [-0.34, -0.5, 0.56, 0.62], function () { lz(function () { bar(-0.04, 0.0, 0.3, 0.02, 0.2, '#4a362e'); bar(0.3, 0.05, 0.36, -0.34, 0.16, '#4a362e'); PG([0.26, -0.44, 0.52, -0.44, 0.5, -0.33, 0.28, -0.28], '#2a1c1c', 0.4); PG([0.26, -0.1, 0.42, -0.12, 0.43, -0.0, 0.27, 0.02], '#7a6a5a', 0.5); }); lz(function () { vest(G); }); lz(function () { PG([-0.18, 0.4, 0.02, 0.36, 0.08, 0.5, -0.02, 0.6, -0.2, 0.56], '#8d8078', 0.6); spike(-0.12, 0.56, -0.05, 0.12, 0.04, '#dcc89c'); }); }, fo()); }
  function standSp(q) { var G = GG[q]; return bake('xs' + q, [-0.36, -0.66, 0.36, 0.62], function () { lz(function () { bar(-0.09, 0.0, -0.15, -0.54, 0.18, '#3e2e2a'); bar(0.09, 0.0, 0.16, -0.54, 0.18, '#4a362e'); PG([-0.25, -0.62, -0.02, -0.62, -0.06, -0.48, -0.24, -0.48], '#2a1c1c', 0.4); PG([0.06, -0.62, 0.32, -0.62, 0.26, -0.48, 0.08, -0.48], '#2a1c1c', 0.4); }); lz(function () { vest(G); }); lz(function () { PG([-0.18, 0.4, 0.02, 0.36, 0.08, 0.5, -0.02, 0.6, -0.2, 0.56], '#8d8078', 0.6); spike(-0.12, 0.56, -0.05, 0.12, 0.04, '#dcc89c'); }); }, fo()); }
  function bustSp(q) { var G = GG[q]; return bake('xb' + q, [-0.36, -0.1, 0.36, 0.62], function () { lz(function () { vest(G); }); lz(function () { PG([-0.18, 0.4, 0.02, 0.36, 0.08, 0.5, -0.02, 0.6, -0.2, 0.56], '#8d8078', 0.6); spike(-0.12, 0.56, -0.05, 0.12, 0.04, '#dcc89c'); }); }, fo()); }
  function armSp(q) { var G = GG[q], s = HEADS[q][0].s; return bake('xa' + q, [-0.12, -0.16, 0.66, 0.16], function () { lz(function () { SG([-0.09, 0.0, -0.04, 0.1, 0.14, 0.09, 0.26, 0.06, 0.26, -0.07, 0.12, -0.11, -0.04, -0.09], G.coat, 0.6); PG([0.22, -0.06, 0.44, -0.065, 0.44, 0.055, 0.22, 0.055], s, 0.55); PG([0.3, -0.075, 0.43, -0.08, 0.44, 0.075, 0.31, 0.07], '#5a3a2a', 0.5); SG([0.43, -0.08, 0.56, -0.08, 0.61, 0.0, 0.56, 0.08, 0.44, 0.07], s, 0.55); [-0.03, 0.02].forEach(function (y) { L([0.54, y, 0.6, y], 0.014, '#5a3022'); }); }); }, fo()); }
  var WP = {                                                 // held at (0, 0), pointing to +x
    club: [[-0.16, -0.16, 0.86, 0.2], function () { bar(-0.12, 0, 0.5, 0, 0.08, '#7a4e2c'); PG([0.4, -0.09, 0.7, -0.15, 0.82, -0.04, 0.66, 0.0, 0.82, 0.05, 0.7, 0.16, 0.4, 0.09], '#a39a90', 0.65); }],
    saber: [[-0.14, -0.14, 0.98, 0.26], function () { bar(-0.1, 0, 0.04, 0, 0.07, '#4a2a1c'); Q([0.03, -0.1, 0.1, 0, 0.03, 0.1], 0.05, '#d8a640'); PG([0.05, -0.05, 0.5, -0.05, 0.92, 0.2, 0.5, 0.06, 0.05, 0.05], '#d2d6d2', 0.65); }],
    glass: [[-0.1, -0.12, 0.62, 0.12], function () { CY(-0.06, -0.06, 0.34, 0.12, '#8a5a2c'); CY(0.24, -0.08, 0.32, 0.16, '#d0a040'); E(0.56, 0, 0.03, 0.08, '#cfeef0'); }],
    rifle: [[-0.42, -0.24, 1.2, 0.24], function () { PG([-0.38, -0.16, -0.1, -0.08, -0.08, 0.06, -0.36, 0.02], '#7a4a2a', 0.55); bar(-0.12, 0, 0.98, 0, 0.09, '#4c4648'); CY(0.96, -0.07, 0.2, 0.14, '#8d857c'); CY(0.12, 0.08, 0.36, 0.11, '#c08a34'); E(0.48, 0.135, 0.02, 0.05, '#ff7a4a'); rope([0.28, -0.05, 0.42, 0.04], 0.03, '#c9b58a'); PG([0.2, -0.05, 0.3, -0.05, 0.26, -0.2, 0.18, -0.18], '#3a2a2a', 0.4); }],
    lance: [[-0.8, -0.2, 2.95, 0.4], function () { bar(-0.72, 0, 2.3, 0, 0.13, '#8a5a34'); for (var i = 0; i < 6; i++) PG([-0.4 + i * 0.42, -0.07, -0.24 + i * 0.42, -0.07, -0.1 + i * 0.42, 0.07, -0.26 + i * 0.42, 0.07], '#c23a28', 0.4); PG([-0.1, -0.16, 0.18, -0.06, 0.18, 0.06, -0.1, 0.16], '#a39a90', 0.6); PG([2.14, -0.14, 2.88, 0, 2.14, 0.14, 2.26, 0], '#d8d2c4', 0.65); PG([1.9, 0.06, 1.46, 0.34, 1.62, 0.18, 1.36, 0.14, 1.6, 0.06], '#d8a640', 0.5); }],
    harp: [[-0.62, -0.26, 1.62, 0.26], function () { PG([-0.56, -0.16, -0.2, -0.2, -0.2, 0.2, -0.56, 0.16], '#5a4642', 0.5); CY(-0.4, -0.14, 1.2, 0.28, '#7c7470'); [-0.2, 0.3, 0.7].forEach(function (x) { CY(x, -0.17, 0.1, 0.34, '#b8782c'); }); }],
    spike: [[0.6, -0.26, 1.7, 0.26], function () { bar(0.66, 0, 1.24, 0, 0.09, '#8d857c'); PG([1.1, -0.2, 1.62, 0, 1.1, 0.2, 1.24, 0], '#e2d2a8', 0.65); }],
    cannon: [[-0.42, -0.26, 0.94, 0.26], function () { CY(-0.3, -0.17, 1.08, 0.34, '#4c4648'); CY(-0.34, -0.2, 0.2, 0.4, '#6a625e'); CY(0.26, -0.19, 0.1, 0.38, '#b8782c'); CY(0.72, -0.21, 0.15, 0.42, '#7c7470'); C(-0.36, 0, 0.06, '#8d857c'); E(0.87, 0, 0.025, 0.12, '#1a0e12'); }]
  };
  function wpSp(k) { return bake('xk' + k, WP[k][0], function () { lz(WP[k][1]); }, fo()); }
  function flagSp(q) { var G = GG[q]; return bake('xf' + q, [-0.98, -0.62, 0.02, 0.06], function () { lz(function () { SG([0, 0, -0.3, 0.05, -0.62, -0.05, -0.94, 0.02, -0.82, -0.2, -0.95, -0.34, -0.8, -0.46, -0.9, -0.6, -0.55, -0.54, -0.25, -0.6, 0, -0.55], G.flag, 0.55); P([-0.34, 0.03, -0.42, 0.0, -0.46, -0.55, -0.36, -0.57], 'rgba(20,8,20,0.3)'); g.save(); g.translate(-0.42, -0.27);
      if (q === 0) { L([-0.17, -0.13, 0.17, 0.13], 0.06, G.sym); L([-0.17, 0.13, 0.17, -0.13], 0.06, G.sym); g.translate(0, 0.02); skull(0.15, G.sym); } else if (q === 1) { Q([-0.2, -0.14, 0, 0, 0.18, 0.16], 0.055, G.sym); Q([0.2, -0.14, 0, 0, -0.18, 0.16], 0.055, G.sym); } else if (q === 2) star8(0, 0, 0.19, G.sym); else { E(0, 0, 0.2, 0.13, G.sym); [-0.1, 0, 0.1].forEach(function (x) { L([x, -0.09, x * 1.1, 0.09], 0.025, G.flag); }); } g.restore(); }); }, fo()); }
  function flagAt(q, x, y, k, ph, y0) { var w = sin(tw() * 9 + ph); L([x, y0, x, y + 0.04], 0.05, '#3a2a28'); L([x - 0.012, y0, x - 0.012, y + 0.04], 0.018, '#8d857c'); g.save(); g.translate(x, y); g.transform(1, w * 0.1, 0, 1, 0, 0); g.scale(k * (0.96 + 0.05 * sin(tw() * 7 + ph)), k); put(flagSp(q), 0, 0); g.restore(); }
  function xwSp(k) { return bake('xw' + k, [-1.32, -1.32, 1.32, 1.32], function () { var i, a;
    if (k === 1) for (i = 0; i < 8; i++) { a = i * TAU / 8; spike(cos(a) * 0.9, sin(a) * 0.9, cos(a) * 0.36, sin(a) * 0.36, 0.13, '#dcc89c'); }
    if (k === 2) { C(0, 0, 1, '#4a2e20'); A(0, 0, 0.86, 0, TAU, 0.2, '#8e6238'); for (i = 0; i < 10; i++) { a = i * TAU / 10; L([cos(a) * 0.76, sin(a) * 0.76, cos(a) * 0.97, sin(a) * 0.97], 0.03, '#3a2218'); } C(0, 0, 0.74, '#2a1a1c'); for (i = 0; i < 6; i++) { a = i * TAU / 6; L([0, 0, cos(a) * 0.78, sin(a) * 0.78], 0.16, '#a87440'); L([0, 0, cos(a) * 0.78, sin(a) * 0.78], 0.05, '#d8a868'); } SP(0, 0, 0.24, '#8d857c'); return; }
    P(ringP(20, 0.95, 1.03), '#2c2226'); for (i = 0; i < 12; i++) { a = i * TAU / 12; L([cos(a) * 0.8, sin(a) * 0.8, cos(a + 0.14) * 0.99, sin(a + 0.14) * 0.99], 0.12, '#574a4c'); } A(-0.02, 0.03, 0.74, 0, TAU, 0.05, '#6a5a58'); C(0, 0, 0.66, '#1c1216'); SP(0, 0, 0.6, k === 3 ? '#8d857c' : '#a85a30'); C(0, 0, 0.46, '#2a1a1c'); for (i = 0; i < 5; i++) { a = i * TAU / 5; L([0, 0, cos(a) * 0.5, sin(a) * 0.5], 0.15, k === 3 ? '#b8b0a4' : '#c8743a'); } SP(0, 0, 0.17, BRASS);
  }, { light: 0, sand: 0 }); }
  var DROP = null;
  function xw(k, x, y, r, rot) { var d = DROP ? num(DROP(x, 0.25, 0.85), 0) : 0; if (d > 0.04) { L([x, y - d, x, y + r * 0.3], r * 0.32, '#2a2022'); L([x, y - d, x, y + r * 0.3], r * 0.14, '#8d857c'); } put(xwSp(k), x, y - d, -rot, r); }
  // a crew member: hips at (x, y); arm = angle of the arm, wp / wa = what the hand holds and its angle relative to the arm
  function crew(q, v, m, x, y, k, arm, stand, wp, wa, wk) {
    var bob = m === 's' ? 0 : sin(tw() * 7 + x * 3) * 0.012; g.save(); g.translate(x, y + bob); g.scale(k, k); if (m === 's') g.rotate(-0.1);
    put(stand === 2 ? bustSp(q) : (stand ? standSp(q) : seatSp(q)), 0, 0);
    var up = arm > 0.75; if (up) put(armSp(q), -0.02, 0.44, arm);
    if (wp) put(wp.cv ? wp : wpSp(wp), 0.03 + cos(arm) * 0.53, 0.42 + sin(arm) * 0.53, arm + (wa || 0), wk || 1);
    put(headSp(q, v, m), m === 's' ? 0.07 : (m === 'a' ? 0.06 : 0.02), m === 's' ? 0.76 : 0.8, m === 's' ? -0.32 + sin(T * 2.6) * 0.05 : (m === 'a' ? -0.06 : sin(tw() * 1.9 + x) * 0.05));
    if (!up) put(armSp(q), 0.03, 0.42, arm); g.restore();
  }
  function hurt(e, x, y) { var h = e.hpMax > 0 ? e.hp / e.hpMax : 1; if (h < 0.5) smoke1(x, y, 0.5, h < 0.25 ? 3 : 2); }
  function smoke1(x, y, k, n) { for (var i = 0; i < n; i++) { var u = (tw() * 0.7 + i / n) % 1; puff(x - u * 0.9 * k * 2, y + u * 0.9, 0.12 + u * 0.3, 0.65 * (1 - u), '#3a2c2c', i); } }
  function fj1(x, y, l, w) { jet(x, y, l, w, 1); }

  // ---- vehicles, one picture each and per gang; wheels, crew, flag and flames are laid on top
  var VE = {
    p: [[-1.12, 0.24, 1.62, 1.3], function (G) {             // the raider's moped
      lz(function () { bar(-0.72, 0.42, 0.08, 0.5, 0.12, '#5a4a46'); bar(0.78, 0.42, 0.52, 1.1, 0.11, '#8d857c'); CY(-1.08, 0.4, 0.85, 0.13, '#8d857c'); CY(-1.08, 0.54, 0.7, 0.11, '#a8622e'); });
      lz(function () { SG([-0.28, 0.34, 0.24, 0.32, 0.3, 0.62, 0.1, 0.72, -0.26, 0.68], '#5a5050', 0.6); for (var i = 0; i < 4; i++) L([-0.2, 0.42 + i * 0.07, 0.2, 0.41 + i * 0.07], 0.022, '#c0b4a4'); SP(-0.04, 0.4, 0.09, BRASS); });
      lz(function () { PG([-0.96, 0.78, -0.6, 0.66, -0.1, 0.72, -0.12, 0.84, -0.64, 0.86, -0.98, 0.94], '#4a3228', 0.5); SG([-0.12, 0.66, 0.36, 0.7, 0.6, 0.86, 0.52, 1.02, 0.2, 1.0, -0.12, 0.84], G.p, 0.62); P([0.02, 0.9, 0.4, 0.98, 0.5, 0.92, 0.1, 0.84], sh(G.p, 0.35)); PG([0.0, 0.7, 0.14, 0.72, 0.3, 0.96, 0.16, 0.95], G.acc, 0.4); PG([0.5, 0.8, 0.98, 0.78, 1.14, 0.9, 0.9, 1.0, 0.54, 1.02], G.q, 0.55); });
      lz(function () { SP(0.78, 0.98, 0.12, '#8d857c'); C(0.83, 0.98, 0.08, '#ffe6a0'); Q([0.3, 1.2, 0.46, 1.18, 0.54, 1.06], 0.06, '#3a2a2a'); spike(0.95, 0.6, 0.6, 0.02, 0.1, '#dcc89c'); spike(0.92, 0.36, 0.46, -0.04, 0.09, '#dcc89c'); bar(0.7, 0.46, 1.0, 0.48, 0.1, '#5a4a46'); }); }],
    b: [[-1.72, 0.34, 1.96, 1.78], function (G) {            // dune buggy with a throwing platform
      lz(function () { CY(-1.62, 0.52, 0.5, 0.15, '#8d857c'); CY(-1.58, 0.7, 0.44, 0.13, '#a8622e'); bar(-0.25, 0.84, -0.3, 1.66, 0.09, '#8d857c'); bar(-0.3, 1.66, 0.5, 1.6, 0.09, '#8d857c'); bar(0.5, 1.6, 0.86, 0.88, 0.09, '#8d857c'); bar(-1.24, 1.2, -0.28, 1.6, 0.07, '#6a5a56'); });
      lz(function () { SG([-1.42, 0.54, -1.36, 0.88, -0.4, 0.9, 0.5, 0.86, 1.22, 0.96, 1.46, 0.72, 1.34, 0.46, -1.2, 0.44], G.p, 0.62); PG([-1.34, 0.86, -0.3, 0.86, -0.26, 1.22, -1.32, 1.26], G.q, 0.55); P([-1.3, 0.8, 1.1, 0.88, 1.2, 0.8, -1.3, 0.72], sh(G.p, 0.35)); rv(-1.22, 0.6, 1.1, 0.6, 9, 0.028); PG([0.1, 0.46, 0.3, 0.46, 0.5, 0.88, 0.3, 0.88], G.acc, 0.4); streak(-1.2, 0.56, 1.6, 0.3, 6, 4, '#5a2418'); });
      lz(function () { PG([0.56, 0.88, 1.16, 0.92, 1.1, 1.12, 0.6, 1.1], '#6a605c', 0.55); for (var i = 0; i < 4; i++) CX(0.64 + i * 0.12, 1.0, 0.07, 0.24, '#a39a90'); SP(1.36, 0.8, 0.13, '#8d857c'); C(1.42, 0.8, 0.09, '#ffe6a0'); spike(1.36, 0.6, 0.54, -0.02, 0.1, '#dcc89c'); spike(1.3, 0.48, 0.4, -0.08, 0.09, '#dcc89c'); [-1.16, -0.84, -0.52].forEach(function (x) { spike(x, 1.2, -0.05, 0.3, 0.09, '#dcc89c'); }); }); }],
    a: [[-1.86, 0.4, 2.26, 2.08], function (G) {             // harpoon lorry
      lz(function () { PG([-1.76, 0.6, 1.74, 0.6, 1.8, 1.02, -1.8, 1.1], G.q, 0.6); rv(-1.62, 0.96, 1.5, 0.92, 11, 0.03); hazard(-1.7, 0.62, 0.7, 0.16); CY(-1.76, 1.06, 2.2, 0.22, '#7c7470'); streak(-1.5, 0.74, 2.4, 0.3, 7, 8, '#6a2c1c'); });
      lz(function () { SG([0.42, 1.0, 0.44, 1.92, 1.16, 2.0, 1.52, 1.6, 1.76, 1.46, 1.78, 0.86, 0.5, 0.84], G.p, 0.62); PG([0.86, 1.36, 1.44, 1.36, 1.38, 1.56, 1.14, 1.82, 0.86, 1.8], '#1e2c34', 0.4); P([0.94, 1.76, 1.08, 1.76, 0.96, 1.42, 0.9, 1.42], 'rgba(220,240,235,0.4)'); PG([0.52, 0.94, 0.74, 0.94, 0.74, 1.8, 0.54, 1.8], sh(G.p, -0.25), 0.4); for (var i = 0; i < 3; i++) L([0.9 + i * 0.18, 1.36, 0.9 + i * 0.16, 1.8], 0.03, '#8d857c'); PG([0.46, 1.9, 1.2, 1.98, 1.18, 2.04, 0.44, 1.98], G.acc, 0.4); });
      lz(function () { SP(1.7, 1.12, 0.13, '#8d857c'); C(1.76, 1.12, 0.09, '#ffe6a0'); spike(1.7, 0.82, 0.52, -0.06, 0.12, '#dcc89c'); spike(1.7, 0.98, 0.42, 0.04, 0.09, '#dcc89c'); PG([-0.96, 1.26, -0.46, 1.26, -0.56, 1.64, -0.86, 1.64], '#5a4a46', 0.5); SP(0.06, 1.46, 0.24, '#8a6a42'); A(0.06, 1.46, 0.15, 0, TAU, 0.05, '#c9a86a'); C(0.06, 1.46, 0.06, '#3a2420'); }); }],
    t: [[-1.5, 0.4, 1.4, 2.06], function (G) {               // catapult: old ship timber
      lz(function () { bar(0.62, 0.8, 0.16, 1.92, 0.17, '#6e4a2c'); });
      lz(function () { PG([-1.46, 0.52, 1.36, 0.5, 1.4, 0.76, 1.3, 0.86, -1.42, 0.86], '#8e6238', 0.6); L([-1.4, 0.68, 1.34, 0.66], 0.03, '#4a2e20'); [-1.0, 0.0, 0.9].forEach(function (x) { PG([x, 0.5, x + 0.14, 0.5, x + 0.14, 0.87, x, 0.87], '#7c7470', 0.5); rv(x + 0.07, 0.56, x + 0.07, 0.8, 2, 0.03); }); PG([-0.6, 0.54, -0.2, 0.54, -0.24, 0.82, -0.56, 0.82], G.acc, 0.4); });
      lz(function () { bar(-0.32, 0.8, 0.24, 1.94, 0.17, '#a87440'); bar(-0.2, 1.24, 0.5, 1.22, 0.11, '#8e6238'); rope([0.1, 1.78, 0.32, 1.96], 0.09); rope([0.1, 1.94, 0.32, 1.8], 0.09); CX(-0.94, 0.8, 0.16, 0.3, '#6e4a2c'); }); }],
    s: [[-1.34, 0.36, 1.02, 1.7], function (G) {             // shield bearer's rolling platform
      lz(function () { CX(-1.26, 0.86, 0.22, 0.7, '#8d857c'); CX(-1.29, 1.5, 0.28, 0.1, '#5a4a46'); SG([-1.24, 0.5, -1.2, 0.94, 0.86, 0.98, 0.98, 0.7, 0.86, 0.42, -1.1, 0.4], G.q, 0.6); P([-1.14, 0.9, 0.8, 0.93, 0.82, 0.84, -1.14, 0.8], sh(G.q, 0.3)); rv(-1.1, 0.72, 0.72, 0.72, 9, 0.028); hazard(-1.1, 0.46, 0.6, 0.14); streak(-1, 0.62, 1.6, 0.3, 6, 5, '#6a2c1c'); });
      lz(function () { PG([-0.98, 0.94, -0.62, 0.94, -0.64, 1.2, -0.94, 1.2], G.p, 0.5); PG([0.44, 0.94, 0.62, 0.94, 0.62, 1.36, 0.5, 1.36], '#5a4a46', 0.5); }); }],
    m: [[-1.36, 0.36, 1.24, 2.16], function (G) {            // three-wheeled van with a mast
      lz(function () { bar(-0.55, 0.8, -0.55, 2.1, 0.11, '#8e6238'); rope([-0.55, 2.0, 0.16, 1.54], 0.035); rope([-0.55, 2.0, -1.2, 0.86], 0.035); });
      lz(function () { PG([-1.26, 0.44, 0.2, 0.42, 0.2, 0.86, -1.28, 0.88], G.q, 0.6); for (var i = 0; i < 4; i++) L([-1.08 + i * 0.32, 0.48, -1.09 + i * 0.32, 0.84], 0.035, sh(G.q, -0.5)); PG([-1.12, 0.86, -0.74, 0.86, -0.74, 1.18, -1.1, 1.18], '#9a6c3a', 0.5); L([-1.1, 1.02, -0.76, 1.02], 0.03, '#4a2e20'); [-0.4, -0.27, -0.14].forEach(function (x) { SG([x - 0.05, 0.86, x + 0.05, 0.86, x + 0.05, 1.04, x + 0.02, 1.18, x - 0.02, 1.18, x - 0.05, 1.04], '#4c8a5a', 0.6); }); });
      lz(function () { SG([0.12, 0.42, 0.13, 1.56, 0.7, 1.6, 1.06, 1.34, 1.18, 0.9, 1.14, 0.42], G.p, 0.62); PG([0.4, 0.98, 1.0, 0.98, 0.94, 1.24, 0.72, 1.46, 0.4, 1.46], '#22303a', 0.3); PG([0.14, 0.62, 1.16, 0.62, 1.16, 0.72, 0.14, 0.72], G.acc, 0.4); PG([0.1, 1.52, 0.72, 1.56, 0.7, 1.64, 0.1, 1.6], sh(G.p, 0.25), 0.4); SP(1.1, 0.84, 0.11, '#8d857c'); C(1.15, 0.84, 0.075, '#ffe6a0'); streak(0.2, 0.96, 0.5, 0.55, 5, 3, '#6a2c1c'); }); }],
    z: [[-1.7, 0.3, 1.7, 3.2], function (G) {                // raft of barrels on wheels, with a mast
      lz(function () { for (var i = 0; i < 3; i++) { var x = -1.56 + i * 1.05; CY(x, 0.4, 1.0, 0.46, i === 1 ? '#a85a30' : G.q); [0.16, 0.76].forEach(function (d) { CX(x + d, 0.39, 0.08, 0.48, '#5a4a46'); }); } });
      lz(function () { CX(-0.4, 0.94, 0.14, 2.14, '#8e6238'); CY(-1.2, 2.76, 1.74, 0.09, '#6e4a2c'); CY(-1.2, 1.3, 1.74, 0.08, '#6e4a2c'); rope([-0.33, 3.02, 0.95, 0.98], 0.03); rope([-0.33, 3.02, -1.6, 0.98], 0.03); PG([-1.64, 0.82, 1.64, 0.84, 1.62, 1.0, -1.66, 0.99], '#9a6c3a', 0.55); for (var i = 0; i < 6; i++) L([-1.4 + i * 0.54, 0.84, -1.4 + i * 0.54, 0.98], 0.03, '#4a2e20'); SP(-0.33, 3.1, 0.07, BRASS); }); }],
    n: [[-1.34, 0.26, 1.5, 1.04], function (G) {             // the corsair knight's armoured motorbike
      lz(function () { PG([-0.8, 0.84, -1.3, 0.38, -1.06, 0.46, -0.96, 0.34, -0.5, 0.5], G.flag, 0.55); SG([-0.34, 0.28, 0.32, 0.28, 0.36, 0.64, -0.34, 0.66], '#4c4244', 0.55); for (var i = 0; i < 4; i++) L([-0.26, 0.36 + i * 0.07, 0.28, 0.36 + i * 0.07], 0.022, '#a89c90'); });
      lz(function () { SG([-0.92, 0.56, -0.8, 0.86, 0.0, 0.8, 0.6, 0.96, 1.04, 0.98, 1.42, 0.46, 0.86, 0.5, 0.4, 0.62, -0.3, 0.54], '#9a948c', 0.65); P([-0.76, 0.8, 0.0, 0.74, 0.6, 0.9, 0.96, 0.92, 1.02, 0.84, 0.4, 0.76, -0.7, 0.72], '#d6cebc'); rv(-0.72, 0.64, 0.9, 0.72, 8, 0.028); PG([-0.1, 0.6, 0.12, 0.62, 0.2, 0.8, 0.0, 0.78], G.acc, 0.4); streak(-0.6, 0.55, 1.2, 0.22, 5, 6, '#8a4a28'); spike(1.2, 0.6, 0.26, -0.12, 0.09, '#dcc89c'); }); }],
    v: [[-1.16, 0.24, 1.02, 1.42], function (G) {            // scooter
      lz(function () { SP(-0.94, 0.68, 0.2, '#3a2e30'); C(-0.94, 0.68, 0.09, '#a39a90'); CY(-1.02, 0.28, 0.36, 0.11, '#8d857c'); bar(0.62, 0.28, 0.48, 1.24, 0.1, '#8d857c'); CY(-0.4, 0.3, 0.86, 0.11, '#5a4a46'); });
      lz(function () { SG([-0.92, 0.36, -0.94, 0.72, -0.72, 0.94, -0.36, 0.98, 0.0, 0.9, 0.06, 0.38, -0.3, 0.34], G.p, 0.65); P([-0.78, 0.86, -0.4, 0.94, -0.06, 0.88, -0.1, 0.8, -0.44, 0.86, -0.74, 0.78], sh(G.p, 0.4)); PG([-0.72, 0.48, -0.2, 0.46, -0.24, 0.62, -0.68, 0.64], sh(G.p, -0.25), 0.4); PG([-0.66, 0.92, -0.04, 0.88, -0.06, 1.0, -0.62, 1.03], '#4a3228', 0.55); });
      lz(function () { SG([0.32, 0.34, 0.54, 0.34, 0.68, 0.74, 0.54, 1.16, 0.38, 1.14, 0.44, 0.74], G.p, 0.62); SG([0.28, 0.32, 0.36, 0.54, 0.62, 0.64, 0.86, 0.54, 0.98, 0.3, 0.84, 0.36, 0.62, 0.5, 0.42, 0.38], G.q, 0.6); PG([0.36, 1.16, 0.74, 1.2, 0.76, 1.36, 0.4, 1.36], G.p, 0.5); SP(0.78, 1.28, 0.11, '#8d857c'); C(0.83, 1.28, 0.075, '#ffe6a0'); L([0.44, 0.62, 0.52, 1.06], 0.035, G.acc); }); }]
  };
  function veSp(k, q) { return bake('xv' + k + q, VE[k][0], function () { VE[k][1](GG[q]); }, fo()); }
  function towerSp(q, H) { var G = GG[q]; return bake('xvc' + q, [-0.86, -H - 0.02, 0.86, 1.94], function () {
    lz(function () { bar(-0.55, -0.05, -0.42, -H, 0.15, '#6e4a2c'); bar(0.55, -0.05, 0.42, -H, 0.15, '#8e6238'); for (var i = 0; i < 3; i++) { var y = -H * (0.22 + i * 0.27); bar(-0.5, y, 0.48, y - H * 0.2, 0.08, '#8d857c'); } rope([-0.6, -H * 0.5, 0.6, -H * 0.5], 0.06); CX(-0.7, 0.0, 0.09, 1.6, '#7c7470'); CX(0.62, 0.4, 0.07, 1.16, '#7c7470'); });
    lz(function () { PG([-0.8, -0.14, 0.8, -0.14, 0.78, 0.05, -0.78, 0.05], '#a85a30', 0.55); rv(-0.66, -0.05, 0.66, -0.05, 6, 0.028); SG([-0.82, 1.52, -0.3, 1.72, 0.1, 1.88, 0.5, 1.72, 0.84, 1.5, 0.3, 1.58, -0.3, 1.6], G.sail, 0.6); PG([-0.2, 1.62, 0.04, 1.63, 0.06, 1.82, -0.1, 1.76], G.acc, 0.4); });
  }, fo()); }
  function railSp(q) { return bake('xvr' + q, [0.32, -0.02, 0.86, 0.6], function () { lz(function () { PG([0.38, 0.0, 0.8, 0.0, 0.82, 0.54, 0.4, 0.5], GG[q].p, 0.6); rv(0.44, 0.44, 0.76, 0.47, 3, 0.028); hazard(0.42, 0.06, 0.36, 0.12); }); }, fo()); }
  function kamiSp(q, m) { return bake('xvk' + q + m, [-1.0, 0.24, 1.0, 1.4], function () {      // a powder barrel with a painted grin
    var c = ['#b8402c', '#3f6c98', '#b8622e', '#5c7c40'][q]; lz(function () { spike(0.56, 0.4, 0.4, 0.0, 0.08, '#dcc89c'); spike(-0.56, 0.4, -0.4, 0.0, 0.08, '#dcc89c'); CY(-0.64, 0.3, 1.28, 0.17, '#7c7470'); });
    lz(function () { SG([-0.38, 0.46, -0.45, 0.85, -0.37, 1.24, 0.37, 1.24, 0.45, 0.85, 0.38, 0.46], c, 0.62); [0.48, 1.12].forEach(function (y) { PG([-0.42, y, 0.42, y, 0.42, y + 0.1, -0.42, y + 0.1], '#d8a02c', 0.5); for (var j = 0; j < 4; j++) P([-0.4 + j * 0.21, y, -0.3 + j * 0.21, y, -0.24 + j * 0.21, y + 0.1, -0.34 + j * 0.21, y + 0.1], '#2a1a1c'); }); });
    if (m === 's') { PG([0.2, 1.24, 0.48, 1.0, 0.3, 0.86, 0.1, 1.08], sh(c, -0.55), 0.5); L([0.1, 1.08, 0.24, 0.98, 0.2, 0.9, 0.3, 0.84], 0.03, '#24121a'); P([-0.4, 0.62, -0.56, 0.78, -0.5, 0.86, -0.36, 0.72], '#c89a68'); SG([-0.12, 0.7, 0.0, 0.76, 0.2, 0.74, 0.26, 0.62, 0.16, 0.52, -0.04, 0.52], '#2a0c12', 0.2); Q([-0.06, 0.58, 0.06, 0.63, 0.18, 0.58], 0.045, '#c8504a'); C(-0.11, 0.94, 0.135, '#24121a'); C(-0.11, 0.94, 0.11, '#fff4d8'); C(-0.11, 0.93, 0.03, '#24121a'); C(0.2, 0.92, 0.125, '#24121a'); C(0.2, 0.92, 0.1, '#fff4d8'); C(0.2, 0.91, 0.028, '#24121a'); L([-0.28, 1.06, -0.08, 1.14], 0.045, '#24121a'); L([0.34, 1.02, 0.16, 1.11], 0.045, '#24121a'); E(-0.31, 0.9, 0.035, 0.055, '#a8dcec'); CX(-0.1, 1.22, 0.2, 0.1, '#3a2a2a'); return; }
    if (m) { SG([-0.26, 0.82, 0.4, 0.82, 0.36, 0.6, 0.06, 0.52, -0.22, 0.62], '#2a0c12', 0.2); for (var i = 0; i < 5; i++) { P([-0.22 + i * 0.12, 0.82, -0.11 + i * 0.12, 0.82, -0.165 + i * 0.12, 0.72], '#f0e2ba'); P([-0.18 + i * 0.11, 0.57, -0.08 + i * 0.11, 0.57, -0.13 + i * 0.11, 0.66], '#f0e2ba'); } P([-0.12, 0.64, 0.3, 0.64, 0.2, 0.58, 0.0, 0.57], '#ff8a2a'); }
    else { SG([-0.24, 0.76, 0.1, 0.7, 0.4, 0.8, 0.32, 0.64, 0.08, 0.58, -0.16, 0.64], '#2a0c12', 0.2); for (i = 0; i < 5; i++) P([-0.18 + i * 0.11, 0.735, -0.08 + i * 0.11, 0.735, -0.13 + i * 0.11, 0.655], '#f0e2ba'); }
    [[-0.09, 0.95, 0.12], [0.22, 0.95, 0.1]].forEach(function (e, i) { E(e[0], e[1], e[2], m ? 0.105 : 0.085, '#f4e8c4'); C(e[0] + 0.03, e[1], m ? 0.035 : 0.045, '#24121a'); }); P(m ? [-0.24, 1.08, 0.02, 1.0, 0.04, 1.06, -0.2, 1.13] : [-0.23, 1.04, 0.02, 1.0, 0.02, 1.05, -0.2, 1.09], '#24121a'); P(m ? [0.38, 1.08, 0.13, 1.0, 0.12, 1.06, 0.36, 1.13] : [0.36, 1.03, 0.13, 1.0, 0.13, 1.05, 0.34, 1.08], '#24121a');
    CX(-0.1, 1.22, 0.2, 0.1, '#3a2a2a'); }, fo({ light: 0.3 })); }
  function shieldSp(q) { return bake('xvq' + q, [-0.06, -0.06, 0.94, 2.06], function () { lz(function () { [0.3, 0.75, 1.2, 1.65].forEach(function (y) { spike(0.36, y, 0.5, 0.05, 0.1, '#dcc89c'); }); SG([0.0, 0.0, -0.02, 1.0, 0.04, 1.96, 0.36, 1.94, 0.48, 1.0, 0.42, 0.02], '#8d857c', 0.65); [0.6, 1.26].forEach(function (y) { PG([0.0, y, 0.45, y, 0.45, y + 0.09, 0.0, y + 0.09], '#5a4a46', 0.5); rv(0.06, y + 0.045, 0.4, y + 0.045, 3, 0.03); }); SG([0.08, 1.4, 0.34, 1.4, 0.34, 1.8, 0.1, 1.82], GG[q].acc, 0.45); hazard(0.04, 0.05, 0.36, 0.16); streak(0.06, 1.08, 0.34, 0.8, 5, 4, '#8a4a28'); P([0.05, 0.3, 0.12, 0.3, 0.12, 1.86, 0.07, 1.86], '#d6cebc'); }); }, fo()); }
  function stumpSp() { return bake('xvqs', [-0.06, -0.06, 0.4, 0.72], function () { lz(function () { PG([0.0, 0.0, 0.32, 0.0, 0.34, 0.42, 0.26, 0.64, 0.2, 0.44, 0.12, 0.62, 0.06, 0.42, 0.0, 0.5], '#8d857c', 0.6); rv(0.05, 0.3, 0.28, 0.3, 3, 0.03); }); }, fo()); }
  function sailZ(q) { var G = GG[q]; return bake('xvy' + q, [-1.2, 1.3, 0.8, 2.86], function () { lz(function () { SG([-1.12, 2.78, 0.44, 2.78, 0.72, 2.1, 0.44, 1.36, -1.1, 1.36, -0.88, 2.08], G.sail, 0.6); P([-0.86, 2.76, -0.62, 2.76, -0.46, 2.08, -0.66, 1.38, -0.94, 1.38, -0.72, 2.08], 'rgba(40,14,34,0.25)'); PG([0.06, 1.56, 0.36, 1.54, 0.4, 1.84, 0.1, 1.86], sh(G.sail, -0.3), 0.4); g.save(); g.translate(-0.12, 2.12); if (q === 2) star8(0, 0, 0.3, G.sym); else { L([-0.3, -0.24, 0.3, 0.24], 0.09, G.flag); L([-0.3, 0.24, 0.3, -0.24], 0.09, G.flag); g.translate(0, 0.02); skull(0.27, q === 1 ? G.flag : G.sym); } g.restore(); }); }, fo({ light: 0.5 })); }
  function nestSp() { return bake('xvw', [-1.02, 1.96, -0.1, 2.5], function () { lz(function () { SG([-0.88, 2.0, -0.24, 2.0, -0.14, 2.42, -0.98, 2.42], '#9a6c3a', 0.6); [-0.76, -0.56, -0.36].forEach(function (x) { L([x, 2.02, x * 1.04 + 0.02, 2.4], 0.025, '#4a2e20'); }); [2.08, 2.3].forEach(function (y) { CY(-0.96, y, 0.8, 0.07, '#7c7470'); }); }); }, fo()); }
  function beamSp() { return bake('xvh', [-1.02, -0.36, 2.4, 0.32], function () { lz(function () { PG([-0.98, -0.32, -0.54, -0.32, -0.54, 0.26, -0.98, 0.26], '#7c7470', 0.6); rv(-0.9, 0.18, -0.62, 0.18, 2, 0.035); CY(-0.8, -0.09, 3.0, 0.18, '#a87440'); [0.1, 0.62, 1.4].forEach(function (x) { rope([x, -0.1, x + 0.1, 0.1], 0.1); }); SG([1.84, -0.04, 1.9, -0.3, 2.34, -0.3, 2.38, -0.02, 2.1, 0.06], '#6e4a2c', 0.55); }); }, fo()); }
  function knightSp(q, m) { var G = GG[q]; return bake('xn' + q + m, [-0.72, -0.4, 0.98, 1.72], function () {      // corsair knight in patched plate; the visor falls for the charge and flies open when he is dazed
    lz(function () { bar(-0.04, 0.08, 0.34, -0.02, 0.22, '#7c7470'); bar(0.34, 0.02, 0.36, -0.28, 0.18, '#8d857c'); });
    lz(function () { SG([-0.26, 0.0, 0.24, 0.0, 0.3, 0.4, 0.2, 0.7, -0.18, 0.72, -0.32, 0.42], '#9a948c', 0.65); PG([-0.16, 0.02, 0.1, 0.02, 0.12, 0.46, -0.14, 0.46], G.acc, 0.5); SP(-0.2, 0.62, 0.16, '#b0a89c'); });
    var h = m === 's' ? -0.12 : 0; lz(function () { PG([-0.16, 1.3 + h, -0.4, 1.62 + h, -0.66, 1.5 + h, -0.44, 1.42 + h, -0.6, 1.28 + h, -0.24, 1.12 + h], G.acc, 0.55); if (m === 's') { face(0.06, 0.98 + h, 0.27, { skin: '#d8a47a', beard: '#7a3a1e', brow: '#3a1c14', long: 1, m: 's' }); } }, { light: 0.15 });
    lz(function () { if (m === 's') { SG([-0.28, 0.86 + h, -0.26, 1.2 + h, -0.06, 1.34 + h, 0.2, 1.3 + h, 0.3, 1.14 + h, 0.0, 1.14 + h, -0.12, 1.0 + h, -0.16, 0.76 + h], '#9a948c', 0.65); PG([0.1, 1.24 + h, 0.42, 1.28 + h, 0.5, 1.46 + h, 0.2, 1.42 + h], '#b0a89c', 0.6); }
      else { SG([-0.28, 0.78, -0.3, 1.12, -0.12, 1.34, 0.16, 1.34, 0.34, 1.16, 0.38, 0.94, 0.26, 0.74, 0.0, 0.7], '#a8a196', 0.68); PG([0.04, 0.98, 0.42, 1.0, 0.44, 1.1, 0.06, 1.12], '#24121a', 0.2); E(0.16, 1.05, 0.06, m ? 0.05 : 0.036, m ? '#ff9a3a' : '#f4e6c0'); E(0.33, 1.05, 0.045, m ? 0.05 : 0.036, m ? '#ff9a3a' : '#f4e6c0'); C(0.18, 1.05, 0.018, '#24121a'); C(0.342, 1.05, 0.016, '#24121a'); [0.86, 0.8].forEach(function (y) { [0.14, 0.24, 0.34].forEach(function (x) { L([x - 0.02, y, x + 0.03, y + 0.015], 0.024, '#24121a'); }); }); PG([0.02, 1.12, 0.42, m ? 1.05 : 1.12, 0.42, 1.18, 0.02, 1.2], '#7c7470', 0.5); L([0.06, 1.32, 0.12, 0.76], 0.03, '#d6cebc'); } });
    lz(function () { SG([0.3, 0.6, 0.86, 0.6, 0.9, 0.2, 0.6, -0.16, 0.32, 0.16], G.p, 0.62); g.save(); g.translate(0.6, 0.28); star8(0, 0, 0.15, G.sym); g.restore(); Q([0.3, 0.6, 0.6, 0.63, 0.87, 0.6], 0.05, '#d6cebc'); });
  }, fo()); }

  // moods: '' calm, 'a' winding up or attacking, 's' hit or dazed
  var FA = { predone: { lunge: 1 }, arpione: { aim: 1 }, kamikaze: { fuse: 1 }, cecchino: { aim: 1, lock: 1 }, cavaliere: { joust: 1, charge: 1 }, vespa: { slash: 1, back: 1 }, catapulta: { load: 1 }, scudiero: { bash: 1 }, zattera: { fuse: 1 }, motocarro: { spot: 1 } };
  var HITS = typeof WeakMap === 'function' ? new WeakMap() : null;     // a hit stays in the face for half a second after the flash; a running wind-up comes first
  function fmood(e) {
    var a = FA[e.type] && FA[e.type][e.st] || (e.type === 'buggy' || e.type === 'motocarro' || e.type === 'robocameriere') && num(e.cd, 9) < 0.6 ? 'a' : '', u;
    if (e.flash > 0.02) { if (HITS) HITS.set(e, T); return 's'; } if (e.stun > 0 || e.st === 'dazed') return 's'; if (a) return a;
    u = HITS ? HITS.get(e) : undefined; return u !== undefined && T >= u && T - u < 0.5 ? 's' : '';
  }
  function hv(l) { return l && l.hat !== undefined ? [0, 1, 2, 1, 3][abs(floor(num(l.hat, 0))) % 5] : 0; }
  var FOE = {
    predone: function (e, q, v, m, w, V) {
      var z = e.lz, lt = num(e.lT, 0.3), u = m === 'a' && z ? clamp(1 - (num(z.t, 0) - lt) / 0.6, 0, 1) : 0, hit = m === 'a' && z && z.t < lt, arm = m === 'a' ? (hit ? -0.15 : 1.5 + u * 0.9) : (m === 's' ? -1.1 : -0.2);
      if (hit) g.rotate(0.12); else if (u) g.rotate(u * 0.09);
      fj1(-1.05, 0.5, 0.45 + (abs(e.vx) > 10 ? 0.4 : 0), 0.09); xw(1, -0.72, 0.42, 0.42, w); xw(1, 0.78, 0.42, 0.42, w + 1);
      flagAt(q, -0.78, 1.96, 0.8, V.ph, 0.8); put(veSp('p', q), 0, 0); crew(q, v, m, -0.24, 0.84, 1, arm, 0, m === 'a' ? 'club' : null, 0.2, 1.4); hurt(e, 0, 0.7);
    },
    buggy: function (e, q, v, m, w, V) {
      var thrown = e.throwT > 0, u = !thrown ? clamp(1 - num(e.cd, 9) / 0.6, 0, 1) : 0, v2 = hv(e.look2);
      fj1(-1.6, 0.6, 0.5, 0.1); xw(1, -0.95, 0.5, 0.5, w); xw(1, 1.0, 0.46, 0.46, w + 1); flagAt(q, -0.27, 2.36, 0.66, V.ph, 1.6);
      crew(q, v2 === v ? (v + 1) % 4 : v2, m, -0.85, 1.36, 0.85, thrown ? 0.1 : (m === 's' ? -0.9 : 1.75 + u * 0.7), 1, thrown || !has(['itbottle']) ? null : itemSp('bottle'), PI / -2, 0.22);
      if (!thrown && m !== 's') { var a = 1.75 + u * 0.7, X = -0.85 + (0.03 + cos(a) * 0.53) * 0.85, Y = 1.36 + (0.42 + sin(a) * 0.53) * 0.85; fire(X + 0.02, Y + 0.24, 0.09, 0.3 + u * 0.16, 2); }
      crew(q, v, m === 'a' ? '' : m, 0.12, 0.9, 0.86, m === 's' ? -0.9 : -0.25, 0); put(veSp('b', q), 0, 0); hurt(e, 0.8, 1.1);
    },
    arpione: function (e, q, v, m, w, V) {
      var a = clamp(atan2(num(V.py, 0) + 0.3 - (num(e.y, 0) + 1.75), (num(V.px, 0) - num(e.x, 0)) * num(e.dir, 1)), -0.5, 0.9); if (!isFinite(a)) a = 0;
      fj1(-1.85, 0.7, 0.5, 0.12); xw(3, -1.1, 0.56, 0.56, w); xw(3, 1.15, 0.56, 0.56, w + 1); flagAt(q, 1.42, 2.62, 0.68, V.ph, 1.7);
      crew(q, v, m, -1.4, 1.36, 0.88, m === 's' ? -0.9 : 0.05 + a * 0.6, 0); put(veSp('a', q), 0, 0);
      if (m === 'a') glow(-0.4, 1.72, 0.7, 0.45, RED, 0.45 + 0.3 * sin(T * 20)); g.save(); g.translate(-0.7 + (m === 'a' ? sin(T * 50) * 0.012 : 0), 1.72); g.rotate(m === 's' ? -0.35 : a); if (!V.teth) put(wpSp('spike'), 0, 0); put(wpSp('harp'), 0, 0); g.restore(); hurt(e, 1.4, 1.2);
    },
    kamikaze: function (e, q, v, m, w) {
      var hot = m === 'a'; if (hot) { glow(0, 0.85, 1.1, 0.95, FIRE, 0.45 + 0.3 * sin(T * 30)); g.translate(sin(T * 60) * 0.025, 0); g.scale(1 + 0.05 * abs(sin(T * 14)), 1 + 0.05 * abs(sin(T * 14))); }
      xw(3, -0.4, 0.3, 0.3, w); xw(3, 0.4, 0.3, 0.3, w); put(kamiSp(q, m), 0, 0, m === 's' ? 0.1 : 0); fire(0, 1.28, hot ? 0.2 : 0.13, hot ? 0.85 : 0.5, 3); if (hot) { var i = floor(T * FX2) % 3; star(0, 1.36, 0.2 + i * 0.05, i); }
    },
    cecchino: function (e, q, v, m, w, V) {
      var H = num(e.def && e.def.tower, 3.4), a = clamp(atan2(num(V.py, 0) + 0.3 - (num(e.y, 0) + 1.05), abs(num(V.px, 0) - num(e.x, 0))), -1.2, 0.6); if (!isFinite(a)) a = 0; if (m === 's') a = -0.8;
      flagAt(q, 0.06, 2.5, 0.72, V.ph, 1.8); put(towerSp(q, H), 0, 0); crew(q, v, m, -0.18, 0.14, 0.92, a * 0.8 - 0.05, 0);
      put(wpSp('rifle'), 0.24, 0.62 + 0.0, a, 1.05); put(railSp(q), 0, 0); if (m === 'a') { glow(0.24 + cos(a) * 1.2, 0.62 + sin(a) * 1.2, e.st === 'lock' ? 0.5 : 0.3, e.st === 'lock' ? 0.5 : 0.3, RED, e.st === 'lock' ? 0.9 : 0.5); C(0.24 + cos(a) * 1.2, 0.62 + sin(a) * 1.2, 0.045, '#ffd8b0'); }
    },
    cavaliere: function (e, q, v, m, w, V) {
      var ch = m === 'a'; if (e.st === 'dazed') g.rotate(sin(T * 5) * 0.05);
      fj1(-1.15, 0.56, ch ? 0.95 : 0.42, 0.11); xw(3, -0.8, 0.46, 0.46, w); xw(3, 0.85, 0.46, 0.46, w + 1); put(veSp('n', q), 0, 0);
      put(knightSp(q, m), -0.16, 0.86, ch ? -0.1 : (m === 's' ? -0.12 : sin(tw() * 2) * 0.02)); put(wpSp('lance'), 0.05, 1.22, ch ? -0.03 : (m === 's' ? -0.62 : 0.5), 1.0); hurt(e, 0, 0.6);
    },
    vespa: function (e, q, v, m, w, V) {
      var z = e.lz, a = -0.05, u; g.rotate(num(e.weave, 0) * 0.05); if (z && !z.done && z.t < 0.5) { u = clamp(1 - z.t / 0.5, 0, 1); a = e.st === 'back' ? 1.4 + u * 1.7 : 2.3 - u * 2.9; } else if (m === 'a') a = 2.3; if (m === 's') a = -0.9;
      fj1(-1.0, 0.34, 0.3 + (abs(e.vx) > 12 ? 0.3 : 0), 0.07); xw(0, -0.55, 0.27, 0.27, w); xw(0, 0.62, 0.27, 0.27, w); flagAt(q, -1.0, 2.0, 0.5, V.ph, 0.8); put(veSp('v', q), 0, 0); crew(q, v, m, -0.34, 0.99, 0.86, a, 0, 'saber', m === 'a' ? 0.1 : 0.55);
      if (z && !z.done && z.t < 0.2) { al(0.55); A(-0.3, 1.36, 1.1, e.st === 'back' ? 1.6 : -0.9, e.st === 'back' ? 3.1 : 1.3, 0.06, '#fff0cc'); al(1); } hurt(e, -0.5, 0.8);
    },
    catapulta: function (e, q, v, m, w, V) {
      var z = e.lobZ, a = 1.2, u, k = e.st === 'load' ? (num(e.shots, 0) % 2 ? 'pasty' : 'toxic') : ((num(e.shots, 0) + 1) % 2 ? 'pasty' : 'toxic'), cr;
      if (e.st === 'load' && z && z.lob && !z.launched) { u = clamp(1 - (z.t - z.lob.dur) / max(0.1, z.T - z.lob.dur), 0, 1); a = 1.2 + u * u * (3 - 2 * u) * 2.48; } else if (e.armT > 0) { u = e.armT / 0.5; a = 1.2 + u * u * u * 2.48; }
      cr = e.st === 'load' ? T * 6 : 0.4; flagAt(q, -1.38, 2.7, 0.76, V.ph, 0.8); xw(2, -0.9, 0.48, 0.48, 0); xw(2, 0.95, 0.48, 0.48, 0.4); put(veSp('t', q), 0, 0);
      rope([-0.86, 1.08, 0.2 + cos(a + PI) * 0.6, 1.88 + sin(a + PI) * 0.6], 0.04); crew(q, v, m, -1.2, 1.46, 0.82, e.st === 'load' ? -0.5 + sin(cr) * 0.5 : -0.4, 1);
      g.save(); g.translate(0.2, 1.88); g.rotate(a); if (e.st === 'load') thing(k, 2.12, -0.24, k === 'pasty' ? 0.3 : 0.24, 0); put(beamSp(), 0, 0); g.restore(); SPx(0.2, 1.88, 0.11);
      if (e.st === 'load' && z && z.lob && z.t - z.lob.dur < 0.45) glow(0.2 + cos(a) * 2.1, 1.88 + sin(a) * 2.1, 0.7, 0.7, FIRE, 0.5);
    },
    scudiero: function (e, q, v, m, w, V) {
      var bash = m === 'a', open = e.st === 'open' || e.stun > 0, sa = !e.shieldOff && open ? -1.15 * clamp((2 - max(0, num(e.tm, 0))) * 3, 0, 1) : 0; if (open) m = 's';
      if (bash) g.rotate(-0.05); fj1(-1.3, 0.78, bash ? 0.9 : 0.4, 0.1); [-0.85, 0, 0.85].forEach(function (x) { xw(1, x, 0.32, 0.3, w + x); });
      if (!open && !e.shieldOff) flagAt(q, 1.1, 2.9, 0.62, V.ph, 2.3); crew(q, v, m, -0.25, 1.54, 0.94, open ? 0.9 : (bash ? 0.15 : -0.1), 1); put(veSp('s', q), 0, 0);
      if (e.shieldOff) { put(stumpSp(), 0.86, 0.45); sparks(1.0, 1.05, num(e.slot, 0) * 0.3); } else { if (bash) glow(1.4, 1.3, 0.8, 1.2, RED, 0.3 + 0.2 * sin(T * 25)); put(shieldSp(q), 0.9 + (bash ? 0.06 * abs(sin(T * 18)) : 0), 0.45, sa); } hurt(e, -0.8, 0.9);
    },
    zattera: function (e, q, v, m, w, V) {
      var rc = e.recoil > 0 ? e.recoil * 0.6 : 0, f = sin(tw() * 3.2 + V.ph); [-1.1, 0, 1.1].forEach(function (x) { xw(3, x, 0.3, 0.3, w + x); }); put(veSp('z', q), 0, 0);
      g.save(); g.translate(-0.33, 0); g.scale(1 + f * 0.04, 1); put(sailZ(q), 0.33, 0); g.restore(); crew(q, v, m, 0.06, 1.5, 0.84, m === 'a' ? 0.0 : -0.6, 1);
      put(wpSp('cannon'), 0.92 - rc, 1.26, 0.55, 1.08); R(0.6 - rc, 0.98, 0.56, 0.2, '#5a3a24'); if (m === 'a') { fire(0.64 - rc, 1.36, 0.05, 0.22, 3); star(0.64 - rc, 1.42, 0.1, floor(T * FX2) % 3); glow(0.64 - rc, 1.4, 0.45, 0.45, FIRE, 0.8); }
      if (e.recoil > 0) { puff(1.55, 1.85, 0.4, e.recoil * 1.5, '#cfc4ae', 1); puff(1.9, 2.05, 0.3, e.recoil * 1.5, '#e0d6c0', 2); } hurt(e, -1.1, 1.0);
    },
    motocarro: function (e, q, v, m, w, V) {
      var spot = e.st === 'spot', thr = e.throwT > 0, v2 = hv(e.look2), a = spot ? 0.15 : (thr ? 0.1 : (m === 's' ? -0.8 : 1.9)), bot = !spot && !thr && m !== 's' && has(['itbottle']); if (v2 === v) v2 = (v + 1) % 4;
      smoke1(-1.25, 0.42, 0.5, 2); xw(0, -0.72, 0.3, 0.3, w); xw(0, 0.88, 0.3, 0.3, w); flagAt(q, -0.92, 3.05, 0.6, V.ph, 2.3); put(veSp('m', q), 0, 0); put(headSp(q, v, m === 'a' ? '' : m), 0.68, 1.18, 0, 0.62);
      crew(q, v2, m, -0.55, 2.14, 0.76, a, 2, spot ? 'glass' : (bot ? itemSp('bottle') : null), bot ? PI / -2 : 0, bot ? 0.24 : 1); put(nestSp(), 0, 0); if (spot) glow(0.35, 2.52, 0.35, 0.35, '#fff0c8', 0.6 + 0.4 * sin(T * 30)); hurt(e, 0.9, 0.9);
    }
  };
  function SPx(x, y, r) { C(x, y, r, '#5a4a46'); C(x - r * 0.2, y + r * 0.25, r * 0.6, '#a39a90'); }
  var FV = { predone: 'p', buggy: 'b', arpione: 'a', cavaliere: 'n', vespa: 'v', catapulta: 't', scudiero: 's', zattera: 'z', motocarro: 'm' };
  var HID = { pipistrello: /^hb/, gabbiano: /^hg/, paracadutista: /^hp/, automa: /^au\d/ };
  function foeIds(type, q) {                                 // regular expressions of the pictures a kind needs; q = one gang or all
    var g1 = q === undefined ? '[0-3]' : String(q), c = 'xh' + g1 + '|x[tsaf]' + g1 + '$|xw|xk|it(bottle|toxic|pasty|tire|shade)$'; if (HID[type]) return HID[type]; if (!FOE[type]) return null; if (IDS2[type]) return new RegExp('^(' + IDS2[type].replace(/#/g, g1) + ')');
    return new RegExp('^(' + c + '|' + (type === 'kamikaze' ? 'xvk' + g1 : type === 'cecchino' ? 'xv[cr]' + g1 : 'xv' + FV[type] + g1) + (type === 'cavaliere' ? '|xn' + g1 : '') + (type === 'scudiero' ? '|xvq' : '') + (type === 'zattera' ? '|xvy' + g1 : '') + (type === 'motocarro' ? '|xvw|xb' + g1 : '') + (type === 'catapulta' ? '|xvh' : '') + ')');
  }
  function foeArt(e, drop, px, py, teth) {
    var f = FOE[e.type], q, v, m, V, i, l; if (!f) return false; q = abs(floor(num(e.look && e.look.gi, 0))) % 4; v = hv(e.look); m = fmood(e);
    // everything this one needs must be there, or the old drawing stays
    l = NEED2[e.type] ? NEED2[e.type](q, v, m) : e.type === 'kamikaze' ? ['xw3', 'xvk' + q + m] : (e.type === 'cavaliere' ? ['xw3', 'xvn' + q, 'xn' + q + m, 'xklance'] : ['xh' + q + v, 'xh' + q + v + m, 'xt' + q, 'xs' + q, 'xa' + q, 'xf' + q, (e.type === 'cecchino' ? 'xvc' : 'xv' + FV[e.type]) + q]);
    if (!has(l)) return false;
    V = { ph: num(e.look && e.look.phase, 0), px: num(px, 0), py: num(py, 0), teth: teth }; DROP = typeof drop === 'function' ? drop : null; FL = e.flash > 0.02 ? 0.36 : 0;
    try { f(e, q, v, m, num(e.wheel, 0), V); } finally { FL = 0; DROP = null; } return true;
  }
  function foesOffline(b) {
    if (!DENSE) return; var q, v, k; [0, 1, 2, 3].forEach(function (z) { put(xwSp(z), 0, 0); }); for (k in WP) put(wpSp(k), 0, 0); put(stumpSp(), 0, 0); put(nestSp(), 0, 0); put(beamSp(), 0, 0);
    for (q = 0; q < 4; q++) { for (v = 0; v < 4; v++) ['', 'a', 's'].forEach(function (m) { put(headSp(q, v, m), 0, 0); }); ['', 'a', 's'].forEach(function (m) { put(kamiSp(q, m), 0, 0); put(knightSp(q, m), 0, 0); }); put(seatSp(q), 0, 0); put(standSp(q), 0, 0); put(bustSp(q), 0, 0); put(armSp(q), 0, 0); put(flagSp(q), 0, 0); for (k in VE) put(veSp(k, q), 0, 0); put(towerSp(q, b.H || 3.4), 0, 0); put(railSp(q), 0, 0); put(shieldSp(q), 0, 0); put(sailZ(q), 0, 0); }
  }
  // ================================================================ the ordinary enemies of worlds 2, 3 and 4
  function mk1(id, box, fn, o) { return function (m) { m = m || ''; return bake(id + m, box, function () { fn(m); }, fo(o)); }; }
  function foeEye(x, y, r, m, c, n) { if (m === 's') { L([x - r, y + r * 0.1, x + r, y - r * 0.1], r * 0.5, '#24121a'); return; } C(x, y, r * 1.25, '#24121a'); C(x, y, r, c); C(x + r * 0.25, y, r * (m ? 0.32 : 0.5), '#24121a'); C(x - r * 0.3, y + r * 0.4, r * 0.25, '#fff8e0'); n = n ? -1 : 1; P([x - n * r * 1.4, y + r * (m ? 1.7 : 1.3), x + n * r * 1.4, y + r * (m ? 0.55 : 1.1), x + n * r * 1.4, y + r * 1.7, x - n * r * 1.4, y + r * 2.1], '#2a1a1c'); }
  // ---- world 2: cave creatures, accent phosphor green
  var GRN = '#86ff5c';
  var molB = mk1('xmb', [-1.12, -0.06, 0.62, 1.3], function () {
    lz(function () { SG([-1.0, 0.04, -1.06, 0.26, -0.9, 0.42, 0.6, 0.42, 0.78, 0.24, 0.7, 0.04], '#3a3234', 0.5); [-0.82, -0.5, -0.18, 0.14, 0.46].forEach(function (x) { SP(x, 0.2, 0.12, '#8d857c'); C(x, 0.2, 0.045, '#24121a'); }); for (var i = 0; i < 9; i++) L([-0.96 + i * 0.2, 0.01, -0.92 + i * 0.2, 0.07], 0.05, '#7a6e66'); });
    lz(function () { SG([-1.0, 0.34, -0.98, 0.8, -0.6, 1.12, 0.0, 1.16, 0.46, 0.94, 0.52, 0.36], '#8a5636', 0.62); for (var i = 0; i < 5; i++) { var x = -0.86 + i * 0.27; PG([x, 0.82 + (i % 3) * 0.08, x + 0.3, 0.84 + (i % 3) * 0.08, x + 0.24, 0.52, x + 0.12, 0.4, x + 0.02, 0.54], i % 2 ? '#9a6440' : '#74462e', 0.55); rv(x + 0.07, 0.78, x + 0.22, 0.78, 2, 0.022); } spike(-0.7, 1.06, -0.16, 0.16, 0.07, '#9a6440'); spike(-0.35, 1.12, -0.12, 0.17, 0.07, '#9a6440'); spike(0.0, 1.12, -0.08, 0.16, 0.07, '#9a6440'); C(-0.72, 0.52, 0.06, GRN); });
  });
  var molH = mk1('xmh', [-0.42, -0.62, 0.62, 0.56], function (m) {         // neck at (0, 0): goggles, whiskers, big digging claws
    lz(function () { SG([-0.32, -0.3, -0.36, 0.16, -0.12, 0.4, 0.2, 0.32, 0.42, 0.06, 0.4, -0.22, 0.1, -0.34], '#9a6440', 0.6); SG([0.22, -0.2, 0.3, 0.06, 0.5, 0.04, 0.54, -0.12, 0.44, -0.24], '#e09a84', 0.5); SP(-0.16, 0.34, 0.1, '#74462e'); }, { light: 0.15 });
    lz(function () { PG([-0.34, 0.06, 0.32, 0.2, 0.32, 0.28, -0.32, 0.16], '#3a2620', 0.4); SP(0.14, 0.14, 0.17, BRASS); foeEye(0.16, 0.14, 0.115, m, m === 'a' ? '#ff9a3a' : '#ffe08a'); if (m === 'a') { SG([0.12, -0.14, 0.44, -0.16, 0.36, -0.32, 0.16, -0.3], '#2a0c12', 0.2); P([0.18, -0.15, 0.26, -0.155, 0.22, -0.25], '#f0e2ba'); P([0.3, -0.155, 0.38, -0.16, 0.34, -0.25], '#f0e2ba'); } else Q(m === 's' ? [0.16, -0.24, 0.28, -0.18, 0.4, -0.25] : [0.16, -0.18, 0.3, -0.24, 0.42, -0.19], 0.035, '#3a1a18'); [-0.05, -0.12].forEach(function (y) { L([0.4, y, 0.6, y + (m === 's' ? -0.1 : 0.04)], 0.014, '#ecd8b0'); }); }, { light: 0.1 });
    lz(function () { SG([-0.3, -0.36, -0.06, -0.26, 0.1, -0.36, 0.06, -0.5, -0.24, -0.5], '#e09a84', 0.5); [-0.22, -0.1, 0.02].forEach(function (x) { spike(x, -0.46, 0.08, -0.14, 0.045, '#efe0ba'); }); });
  }, { light: 0.1 });
  function drillSp(f) { return bake('xmd' + f, [-0.12, -0.44, 1.12, 0.44], function () { lz(function () { CX(-0.08, -0.36, 0.16, 0.72, '#8d857c'); PG([0.06, -0.33, 1.06, 0, 0.06, 0.33], '#a8a196', 0.68); for (var i = 0; i < 4; i++) { var u = (i + f / 3) / 4, w = 0.33 * (1 - u); PG([0.06 + u, -w, 0.12 + u, -w * 0.95, 0.24 + u * 0.96, w * 0.8, 0.15 + u, w * 0.9], '#4c4448', 0.4); } PG([0.88, -0.06, 1.08, 0, 0.88, 0.06], BRASS, 0.5); }); }, fo()); }
  function moundSp(f) { return bake('xmm' + f, [-1.5, -0.08, 1.45, 0.72], function () { lz(function () { SG([-1.42, 0, -0.9, 0.2, -0.6, 0.36 + f * 0.05, -0.1, 0.54 - f * 0.05, 0.4, 0.44, 0.76, 0.22, 1.36, 0], '#7a5a42', 0.6); for (var i = 0; i < 9; i++) { var x = -1.0 + i * 0.22 + f * 0.06, y = 0.06 + rnd(i + f * 9) * 0.3 * (1 - abs(x) * 0.6); PG([x, y, x + 0.12, y + 0.02, x + 0.15, y + 0.12, x + 0.04, y + 0.15], i % 2 ? '#a87c58' : '#5a4038', 0.6); } Q([-0.5, 0.12, -0.2, 0.3, -0.26, 0.48], 0.035, '#3a2624'); Q([0.3, 0.1, 0.22, 0.24, 0.36, 0.4], 0.03, '#3a2624'); }); }, fo()); }
  var spB = mk1('xsb', [-0.72, 0.1, 0.72, 1.18], function (m) {            // clockwork cave spider: riveted back with a lamp of rust-glow, small head, four eyes
    lz(function () { SG([-0.6, 0.5, -0.56, 0.86, -0.26, 1.08, 0.1, 0.98, 0.26, 0.7, 0.14, 0.36, -0.2, 0.22, -0.48, 0.28], '#6a5a5c', 0.66); PG([-0.5, 0.78, -0.2, 0.98, 0.1, 0.9, -0.16, 0.8], '#9a8a80', 0.5); PG([-0.32, 0.86, -0.12, 0.64, -0.3, 0.4, -0.46, 0.62], '#2a1a1c', 0.2); PG([-0.32, 0.8, -0.18, 0.64, -0.3, 0.47, -0.41, 0.62], m === 'a' ? '#ff7a3a' : '#9ade4a', 0.3); rv(-0.5, 0.4, -0.1, 0.3, 4, 0.025); rv(-0.1, 0.98, 0.18, 0.76, 3, 0.025); spike(-0.4, 1.0, -0.1, 0.14, 0.06, '#8a7a72'); spike(-0.1, 1.04, -0.02, 0.14, 0.06, '#8a7a72'); });
    lz(function () { SG([0.1, 0.44, 0.12, 0.72, 0.36, 0.8, 0.58, 0.64, 0.58, 0.42, 0.34, 0.32], '#7c6a68', 0.62); [[0.27, 0.66, 0.055], [0.43, 0.63, 0.075], [0.31, 0.53, 0.04], [0.46, 0.5, 0.045]].forEach(function (z) { eye2(z[0], z[1], z[2], m); }); if (m === 'a') { spike(0.46, 0.4, 0.2, -0.16, 0.06, '#efe0ba'); spike(0.34, 0.38, 0.1, -0.2, 0.06, '#efe0ba'); } else { spike(0.48, 0.4, 0.1, -0.16, 0.05, '#efe0ba'); spike(0.38, 0.37, 0.05, -0.16, 0.05, '#efe0ba'); } }, { light: 0.15 });
  });
  function eye2(x, y, r, m) { if (m === 's') { L([x - r, y - r * 0.2, x + r, y + r * 0.2], r * 0.6, '#24121a'); return; } C(x, y, r * 1.25, '#24121a'); C(x, y, r, m ? '#ff7a3a' : '#c8f08a'); C(x + r * 0.2, y, r * 0.4, '#24121a'); C(x - r * 0.3, y + r * 0.35, r * 0.25, '#fffbe8'); }
  function legSp() { return bake('xsl', [-0.08, -0.62, 0.92, 0.5], function () { lz(function () { bar(0, 0, 0.44, 0.38, 0.1, '#6a5a5c'); bar(0.44, 0.38, 0.8, -0.52, 0.08, '#8a7a72'); SP(0.44, 0.38, 0.075, BRASS); spike(0.76, -0.42, 0.06, -0.18, 0.04, '#efe0ba'); }); }, fo()); }
  function tubSp() { return bake('xnt', [-1.34, 0.3, 1.34, 1.62], function () {            // miner's tub full of coal, lantern at the front
    lz(function () { [[-0.86, 1.3], [-0.4, 1.38], [0.1, 1.32], [0.52, 1.38], [0.9, 1.28]].forEach(function (z, i) { SG([z[0] - 0.24, z[1] - 0.14, z[0] - 0.16, z[1] + 0.14, z[0] + 0.06, z[1] + 0.18, z[0] + 0.25, z[1] + 0.02, z[0] + 0.16, z[1] - 0.16], i % 2 ? '#4a4450' : '#38323c', 0.7); }); SP(0.36, 1.34, 0.1, '#7ade5a'); });
    lz(function () { CY(-0.98, 0.32, 1.96, 0.14, '#4c4648'); PG([-1.02, 0.42, 1.02, 0.42, 1.22, 1.2, -1.22, 1.2], '#8a6444', 0.62); [-0.62, 0.0, 0.62].forEach(function (x) { PG([x - 0.06, 0.42, x + 0.06, 0.42, x * 1.16 + 0.07, 1.2, x * 1.16 - 0.07, 1.2], '#5a4a48', 0.5); rv(x * 1.03, 0.54, x * 1.13, 1.06, 3, 0.03); }); PG([-1.28, 1.12, 1.28, 1.12, 1.26, 1.26, -1.26, 1.26], '#8d857c', 0.55); streak(-1.0, 0.76, 2.0, 0.34, 7, 3, '#6a2c1c'); hazard(-0.5, 0.5, 0.42, 0.16); });
    lz(function () { CX(1.08, 0.84, 0.16, 0.26, BRASS); C(1.16, 0.97, 0.07, '#d8ff9a'); }); }, fo()); }
  function hardHat() { return bake('xnh', [-0.42, 0.04, 0.6, 0.52], function () { lz(function () { SG([-0.32, 0.12, -0.26, 0.34, -0.02, 0.48, 0.22, 0.42, 0.34, 0.16], '#dca838', 0.65); PG([-0.36, 0.08, 0.5, 0.12, 0.46, 0.2, -0.34, 0.17], '#b8802a', 0.5); PG([-0.06, 0.16, 0.06, 0.16, 0.08, 0.47, -0.05, 0.47], '#f0cc6a', 0.4); SP(0.3, 0.27, 0.1, '#8d857c'); C(0.35, 0.27, 0.065, '#f6ffd0'); }); }, fo({ light: 0.1 })); }
  function dynSp() { return bake('xnd', [-0.12, -0.12, 0.6, 0.12], function () { lz(function () { CY(-0.08, -0.08, 0.46, 0.16, '#c23a28'); CY(0.04, -0.085, 0.06, 0.17, '#efe0ba'); CY(0.22, -0.085, 0.06, 0.17, '#efe0ba'); rope([0.38, 0, 0.5, 0.05], 0.03, '#d8c89a'); }); }, fo()); }
  var spoB = mk1('xsp', [-0.8, -0.8, 0.8, 0.8], function (m) {            // drifting spore with a sleepy face; it swells and shows its teeth
    lz(function () { for (var i = 0; i < 9; i++) { var a = i * TAU / 9 + 0.2; L([cos(a) * 0.36, sin(a) * 0.36, cos(a) * 0.62, sin(a) * 0.62], 0.07, '#7a4632'); SP(cos(a) * 0.64, sin(a) * 0.64, 0.08, m === 'a' ? '#ffb04a' : '#a8e05a'); } });
    lz(function () { SG([-0.46, -0.1, -0.42, 0.26, -0.14, 0.48, 0.2, 0.46, 0.46, 0.18, 0.44, -0.2, 0.18, -0.46, -0.18, -0.46], m === 'a' ? '#d8602e' : '#a85a34', 0.6); [[-0.28, 0.26, 0.08], [-0.02, 0.36, 0.06], [0.3, 0.28, 0.07], [-0.32, -0.2, 0.06]].forEach(function (z) { C(z[0], z[1], z[2], '#e09a5a'); }); }, { light: 0.2 });
    if (m === 'a') { foeEye(-0.12, 0.08, 0.11, m, '#ffe08a'); foeEye(0.2, 0.08, 0.11, m, '#ffe08a', 1); SG([-0.24, -0.1, 0.34, -0.1, 0.22, -0.32, -0.12, -0.32], '#2a0c12', 0.2); for (var i = 0; i < 4; i++) P([-0.2 + i * 0.13, -0.1, -0.08 + i * 0.13, -0.1, -0.14 + i * 0.13, -0.2], '#f0e2ba'); }
    else if (m === 's') { L([-0.22, 0.02, -0.12, 0.09, -0.02, 0.02], 0.045, '#24121a'); L([0.1, 0.02, 0.2, 0.09, 0.3, 0.02], 0.045, '#24121a'); E(0.04, -0.2, 0.07, 0.09, '#2a0c12'); }
    else { C(-0.12, 0.06, 0.1, '#24121a'); C(-0.12, 0.05, 0.075, '#d8f0a0'); C(0.2, 0.06, 0.1, '#24121a'); C(0.2, 0.05, 0.075, '#d8f0a0'); C(-0.1, 0.03, 0.04, '#24121a'); C(0.22, 0.03, 0.04, '#24121a'); P([-0.24, 0.18, 0.0, 0.18, 0.0, 0.07, -0.24, 0.07], '#8a4628'); P([0.08, 0.18, 0.32, 0.18, 0.32, 0.07, 0.08, 0.07], '#8a4628'); Q([-0.08, -0.16, 0.04, -0.2, 0.18, -0.15], 0.035, '#3a1414'); }
  });
  // ---- world 3: the sky and the Arca, accent electric blue-white
  var BLW = '#8fd8ff';
  function zepSp(q) { var G = GG[q]; return bake('xz' + q, [-2.34, -1.2, 2.06, 1.3], function () {
    lz(function () { PG([-1.4, 0.5, -2.24, 1.22, -2.1, 0.5, -1.7, 0.3], G.p, 0.55); PG([-1.4, 0.16, -2.24, -0.52, -2.08, 0.1, -1.7, 0.3], G.q, 0.55); [-0.5, 0.42].forEach(function (x) { L([x, -0.3, x * 1.1, -0.56], 0.05, '#4a3c3a'); }); });
    lz(function () { SG([-1.94, 0.3, -1.5, 0.82, -0.6, 1.04, 0.5, 1.03, 1.4, 0.76, 1.94, 0.3, 1.4, -0.16, 0.5, -0.4, -0.6, -0.4, -1.5, -0.2], '#a86a42', 0.64); for (var i = -3; i <= 3; i++) { var x = i * 0.48, h = 0.7 - abs(i) * 0.09; Q([x, 0.31 - h, x + 0.07, 0.31, x, 0.31 + h], 0.045, '#5e3426'); } PG([-1.9, 0.24, 1.92, 0.24, 1.9, 0.4, -1.9, 0.4], G.p, 0.5); PG([-0.98, 0.52, -0.6, 0.56, -0.62, 0.84, -0.96, 0.8], '#c89a68', 0.4); L([-0.96, 0.54, -0.62, 0.82], 0.018, '#5e3426'); PG([0.5, -0.12, 0.86, -0.06, 0.84, 0.18, 0.52, 0.16], G.acc, 0.4); SP(1.9, 0.31, 0.09, BRASS); g.save(); g.translate(1.14, 0.6); if (q === 0) skull(0.14, G.sym); else star8(0, 0, 0.17, G.sym); g.restore(); });
    lz(function () { SG([-0.86, -0.56, 0.72, -0.56, 0.86, -0.72, 0.6, -1.0, -0.66, -1.0, -0.84, -0.82], '#5e4a42', 0.6); PG([-0.62, -0.62, 0.3, -0.62, 0.3, -0.8, -0.6, -0.8], '#24343e', 0.2); PG([-0.58, -0.64, -0.3, -0.64, -0.42, -0.79, -0.58, -0.79], '#a8dcec', 0.2); rv(-0.7, -0.92, 0.6, -0.92, 8, 0.024); CY(-0.42, -1.12, 0.66, 0.16, '#8d857c'); }); }, fo()); }
  function boatEye(m) { return bake('xoe' + m, [-0.24, -0.22, 0.24, 0.24], function () { lz(function () { if (m === 's') { C(0, 0, 0.17, '#3a1c14'); C(0, 0, 0.145, '#fff4d8'); C(0.02, -0.01, 0.035, '#24121a'); L([-0.18, 0.12, 0.02, 0.21], 0.04, '#3a1c14'); E(-0.13, -0.15, 0.03, 0.05, '#a8dcec'); } else { E(0, 0, 0.15, 0.11, '#3a1c14'); E(0, 0, 0.125, 0.09, '#ffd890'); C(0.04, 0, 0.035, '#24121a'); P([-0.19, 0.17, 0.18, 0.05, 0.16, 0.0, -0.17, 0.08], '#3a1c14'); } }, { light: 0, sh: 0.01 }); }, fo({ light: 0 })); }
  function tearSp() { return bake('xzt', [-0.46, -0.34, 0.46, 0.26], function () { lz(function () { PG([-0.42, 0.02, -0.24, 0.13, -0.04, 0.09, 0.14, 0.16, 0.42, 0.06, 0.26, -0.03, 0.06, -0.02, -0.12, -0.09, -0.26, -0.03], '#24121a', 0.2); PG([-0.12, -0.08, 0.06, -0.01, 0.26, -0.02, 0.2, -0.22, 0.1, -0.16, 0.0, -0.3, -0.06, -0.18], '#d8a46c', 0.55); PG([-0.24, 0.12, -0.04, 0.08, -0.08, 0.2, -0.18, 0.22], '#c08a56', 0.5); L([-0.3, 0.06, -0.34, -0.12], 0.02, '#5e3426'); }); }, fo({ light: 0.1 })); }
  function propSp() { return bake('xzp', [-0.1, -0.5, 0.1, 0.5], function () { lz(function () { SG([-0.05, 0.04, -0.07, 0.3, 0.0, 0.48, 0.06, 0.3, 0.03, 0.04], '#c89a5a', 0.6); SG([0.05, -0.04, 0.07, -0.3, 0.0, -0.48, -0.06, -0.3, -0.03, -0.04], '#8a5e34', 0.6); SP(0, 0, 0.07, BRASS); }); }, fo({ light: 0 })); }
  function propAt(x, y, r) { g.save(); g.translate(x, y); g.scale(1, sin(T * 31) * 0.5 + (sin(T * 31) < 0 ? -0.5 : 0.5)); put(propSp(), 0, 0, 0, r / 0.5); g.restore(); al(0.22); E(x, y, r * 0.16, r, '#e8dcc0'); al(1); }
  function kiteSp(q) { var G = GG[q]; return bake('xq' + q, [-1.12, -0.42, 1.12, 0.86], function () { lz(function () { SG([-1.06, 0.0, -0.4, 0.42, 0.05, 0.8, 0.5, 0.46, 1.06, 0.06, 0.6, -0.14, 0.05, -0.36, -0.5, -0.2], G.sail, 0.6); P([0.05, 0.78, 0.48, 0.44, 1.04, 0.06, 0.6, -0.12, 0.05, -0.34], 'rgba(40,14,44,0.24)'); PG([-0.52, 0.02, -0.16, 0.0, -0.18, 0.26, -0.48, 0.24], sh(G.sail, 0.25), 0.4); PG([0.36, 0.1, 0.64, 0.12, 0.6, 0.32, 0.4, 0.3], G.acc, 0.4); L([-0.5, 0.0, -0.2, 0.26], 0.018, '#5a3a28'); bar(-1.06, 0.0, 1.06, 0.06, 0.06, '#7a4e2c'); bar(0.05, 0.8, 0.05, -0.36, 0.06, '#7a4e2c'); g.save(); g.translate(0.02, 0.4); if (q === 2) star8(0, 0, 0.14, G.sym); else skull(0.13, q === 1 ? G.flag : G.sym); g.restore(); }); }, fo()); }
  function hangSp(q) { var G = GG[q]; return bake('xqb' + q, [-0.4, -0.72, 0.5, 0.62], function () { lz(function () { bar(-0.06, 0.02, -0.2, -0.32, 0.19, '#4a362e'); bar(-0.2, -0.32, -0.08, -0.6, 0.15, '#4a362e'); bar(0.08, 0.02, 0.22, -0.26, 0.19, '#5a4236'); bar(0.22, -0.26, 0.3, -0.56, 0.15, '#5a4236'); PG([-0.16, -0.7, 0.08, -0.68, 0.0, -0.54, -0.15, -0.55], '#2a1c1c', 0.4); PG([0.22, -0.66, 0.46, -0.6, 0.36, -0.48, 0.23, -0.51], '#2a1c1c', 0.4); }); lz(function () { vest(G); }); }, fo()); }
  function boatSp(q) { var G = GG[q]; return bake('xo' + q, [-1.76, -0.62, 1.68, 1.02], function () { lz(function () { bar(-0.2, 0.1, -0.2, 0.92, 0.1, '#7c7470'); SP(-0.2, 0.92, 0.11, BRASS); rope([-0.2, 0.84, -1.2, 0.18], 0.03); rope([-0.2, 0.84, 0.9, 0.18], 0.03); });
    lz(function () { SG([-1.62, 0.2, -1.2, 0.14, 1.1, 0.14, 1.62, 0.28, 1.42, -0.14, 1.06, -0.46, -1.1, -0.48, -1.46, -0.18], G.q, 0.62); PG([-1.56, 0.12, 1.5, 0.12, 1.34, -0.14, -1.42, -0.12], G.p, 0.55); [-0.24, -0.35].forEach(function (y) { L([-1.3, y, 1.16, y], 0.02, sh(G.q, -0.5)); }); rv(-1.36, 0.0, 1.3, 0.0, 9, 0.026); PG([-1.64, 0.14, 1.6, 0.16, 1.6, 0.25, -1.62, 0.24], '#b8803e', 0.5); E(1.18, -0.06, 0.1, 0.075, '#f4e8c4'); C(1.21, -0.06, 0.04, '#24121a'); CY(-0.7, -0.56, 1.1, 0.12, '#8d857c'); [-0.5, 0.0].forEach(function (x) { C(x + 0.2, -0.53, 0.045, BLW); }); }); }, fo()); }
  var nemB = mk1('xe', [-1.62, -0.98, 1.62, 1.14], function (m) {          // storm cloud: painted billows with a rust belly and a grim face
    var c = m === 'a' ? '#5e6480' : '#565268'; lz(function () { SG([-1.5, -0.2, -1.36, 0.26, -0.98, 0.34, -0.9, 0.72, -0.44, 0.76, -0.2, 1.04, 0.24, 1.0, 0.42, 0.74, 0.88, 0.74, 1.02, 0.36, 1.44, 0.24, 1.52, -0.24, 1.2, -0.5, 0.7, -0.6, 0.1, -0.52, -0.6, -0.66, -1.2, -0.5], c, 0.66); });
    lz(function () { SG([-1.24, -0.06, -1.14, 0.22, -0.8, 0.2, -0.7, 0.54, -0.36, 0.56, -0.14, 0.8, 0.1, 0.72, 0.0, 0.3, -0.5, 0.04], m === 'a' ? '#a8b4d4' : '#8c86a0', 0.6); SG([-1.3, -0.44, -0.9, -0.36, -0.3, -0.5, 0.4, -0.4, 1.2, -0.42, 1.0, -0.72, 0.5, -0.66, 0.2, -0.88, -0.2, -0.7, -0.7, -0.84, -0.96, -0.62], '#7a4a3a', 0.55); [[-0.8, -0.6], [0.0, -0.7], [0.72, -0.56]].forEach(function (z) { SP(z[0], z[1], 0.07, BRASS); }); }, { light: 0.2 });
    var w = m === 'a' ? '#f4fcff' : '#ffd86a'; if (m === 's') { L([-0.5, 0.12, -0.14, 0.04], 0.07, '#1c1420'); L([0.5, 0.12, 0.14, 0.04], 0.07, '#1c1420'); Q([-0.26, -0.36, 0, -0.26, 0.26, -0.36], 0.07, '#1c1420'); } else { P([-0.62, 0.32, -0.1, 0.1, -0.14, -0.06, -0.56, 0.0], '#1c1420'); P([0.62, 0.32, 0.1, 0.1, 0.14, -0.06, 0.56, 0.0], '#1c1420'); P([-0.56, 0.2, -0.15, 0.06, -0.18, -0.02, -0.52, 0.04], w); P([0.56, 0.2, 0.15, 0.06, 0.18, -0.02, 0.52, 0.04], w); if (!m) { C(-0.3, 0.06, 0.055, '#1c1420'); C(0.3, 0.06, 0.055, '#1c1420'); P([-0.32, -0.36, 0, -0.22, 0.32, -0.36, 0.28, -0.26, 0, -0.14, -0.28, -0.26], '#1c1420'); } else { SG([-0.38, -0.16, 0.38, -0.16, 0.3, -0.44, -0.3, -0.44], '#1c1420', 0.1); for (var i = 0; i < 4; i++) P([-0.32 + i * 0.17, -0.17, -0.18 + i * 0.17, -0.17, -0.25 + i * 0.17, -0.29], w); } }
  });
  function boltSp(k) { return bake('xel' + k, [-0.34, -1.12, 0.36, 0.08], function () { var a = k ? [-0.1, 0, 0.12, 0, 0.02, -0.3, 0.2, -0.34, -0.04, -0.66, 0.1, -0.7, -0.16, -1.04, -0.12, -0.72, -0.24, -0.66, -0.06, -0.38, -0.2, -0.34] : [-0.12, 0, 0.1, 0, 0.08, -0.26, 0.24, -0.3, 0.04, -0.58, 0.2, -0.62, 0.1, -1.04, -0.02, -0.68, -0.16, -0.6, 0.0, -0.36, -0.16, -0.3];
    layer(function () { function big(w, c) { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(a[0], a[1]); for (var i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); g.stroke(); } big(0.15, '#7a5ad0'); big(0.08, '#b89aff'); P(a, '#ffd27a'); P(a.map(function (v, i) { return i % 2 ? v * 0.94 - 0.01 : v * 0.5; }), '#fff6d8'); L([a[2] + 0.02, -0.06, a[4] + 0.03, a[5] + 0.03], 0.022, '#ff9a4a'); L([a[8] + 0.02, a[9] + 0.06, a[6] - 0.04, a[7] - 0.05], 0.02, '#ff9a4a'); }, { light: 0, sand: 0, sh: 0 }); }, { light: 0, sand: 0 }); }
  function bolt3(x, y, h, n) { var q = floor(T * FX2) + (n || 0); glow(x, y - h * 0.5, 0.4, h * 0.8, '#a98cff', 0.5); put(boltSp(q % 2), x, y, sin(q * 2.3) * 0.12, h * (q % 3 ? 0.95 : 0.85), h); }
  function turB(q) { var G = GG[q]; return bake('xu' + q, [-1.3, -0.04, 1.3, 1.62], function () { lz(function () { SG([-0.92, 0.5, -0.86, 1.0, -0.5, 1.44, 0.0, 1.54, 0.5, 1.42, 0.86, 0.98, 0.92, 0.5], G.p, 0.66); PG([-0.56, 1.02, -0.18, 1.08, -0.2, 1.3, -0.46, 1.24], '#24343e', 0.2); PG([0.28, 0.72, 0.6, 0.72, 0.58, 0.98, 0.3, 1.0], G.acc, 0.45); rv(-0.78, 0.66, 0.78, 0.66, 8, 0.028); Q([0.0, 0.62, 0.05, 1.1, 0.0, 1.5], 0.03, sh(G.p, -0.5)); streak(-0.6, 0.72, 1.2, 0.5, 5, 7, '#6a2c1c'); }); lz(function () { PG([-1.22, 0.02, 1.22, 0.02, 1.06, 0.54, -1.04, 0.54], '#8d857c', 0.6); hazard(-1.12, 0.06, 2.24, 0.14); rv(-0.96, 0.38, 0.96, 0.38, 9, 0.03); }); }, fo()); }
  function turG() { return bake('xub', [-0.42, -0.26, 1.42, 0.26], function () { lz(function () { SP(0, 0, 0.24, '#6a625e'); CY(-0.1, -0.15, 1.24, 0.3, '#5e585c'); CY(0.36, -0.17, 0.1, 0.34, BRASS); CY(1.06, -0.21, 0.28, 0.42, '#8d857c'); E(1.35, 0, 0.03, 0.12, '#1a0e12'); [0.54, 0.68, 0.82].forEach(function (x) { L([x, -0.1, x, 0.1], 0.035, '#24121a'); }); }); }, fo()); }
  // ---- world 4: wind-up machines. No people here: tin, brass and enamel
  function mortB() { return bake('xba', [-1.34, -0.04, 1.34, 1.06], function () { lz(function () { PG([-1.26, 0.0, 1.26, 0.0, 1.12, 0.24, -1.12, 0.24], '#7a4e2c', 0.55); rv(-1.1, 0.11, 1.1, 0.11, 8, 0.03); PG([-1.12, 0.22, 1.0, 0.22, 0.64, 0.98, -0.58, 0.98], '#b8803e', 0.62); PG([-0.98, 0.28, -0.22, 0.28, -0.34, 0.88, -0.58, 0.88], '#24181c', 0.3); PG([-0.24, 0.24, -0.08, 0.24, -0.16, 0.96, -0.3, 0.96], '#8d857c', 0.5); L([-1.08, 0.26, -0.56, 0.95, 0.62, 0.95, 0.96, 0.26], 0.06, '#5a3420'); }); }, fo()); }
  function mortT(m) { m = m || ''; return bake('xbt' + m, [-1.32, -0.54, 1.24, 0.96], function () { lz(function () { SP(-1.18, 0, 0.12, BRASS); SG([-0.72, -0.46, -1.06, -0.26, -1.12, 0, -1.06, 0.26, -0.72, 0.46, 0.96, 0.32, 0.96, -0.32], '#c07a30', 0.66); CY(-0.6, -0.45, 0.13, 0.9, '#8a5420'); CY(-0.06, -0.41, 0.12, 0.82, '#e0a850'); CY(0.42, -0.38, 0.1, 0.76, '#e0a850'); CY(0.84, -0.45, 0.28, 0.9, '#d8944a'); E(1.12, 0, 0.05, 0.3, '#1a0e12'); rope([-0.5, 0.4, -0.64, 0.64, -0.5, 0.8], 0.05, '#ecd8a8'); }); lz(function () { if (m === 's') { C(0.18, 0.06, 0.19, '#3a1c14'); C(0.18, 0.06, 0.165, '#fff4d8'); C(0.2, 0.05, 0.04, '#24121a'); L([-0.04, 0.2, 0.16, 0.32], 0.05, '#5a2a18'); SG([0.5, -0.04, 0.6, 0.02, 0.76, -0.04, 0.76, -0.2, 0.62, -0.26, 0.5, -0.18], '#24121a', 0.1); E(0.63, -0.18, 0.07, 0.04, '#c8504a'); E(0.0, -0.16, 0.035, 0.06, '#a8dcec'); Q([-0.36, 0.3, -0.22, 0.12, -0.3, -0.06, -0.18, -0.2], 0.03, '#3a1c14'); }
      else { E(0.18, 0.06, 0.13, 0.12, '#f4e8c4'); C(m ? 0.22 : 0.23, 0.05, m ? 0.04 : 0.055, '#24121a'); P(m ? [-0.02, 0.27, 0.38, 0.12, 0.36, 0.05, 0.0, 0.18] : [0.0, 0.23, 0.36, 0.2, 0.36, 0.14, 0.02, 0.17], '#5a2a18'); if (m) { SG([0.46, -0.02, 0.8, -0.06, 0.78, -0.2, 0.48, -0.18], '#24121a', 0.1); [0.5, 0.6, 0.7].forEach(function (x) { P([x, -0.03, x + 0.08, -0.04, x + 0.04, -0.12], '#f4e8c4'); }); } else PG([0.5, -0.12, 0.8, -0.14, 0.8, -0.08, 0.5, -0.06], '#24121a', 0.1); } }, { light: 0 }); }, fo()); }
  var droB = mk1('xdb', [-0.86, -0.52, 0.86, 0.72], function (m) {          // enamel tea-tray drone with one big lens
    lz(function () { bar(-0.72, 0.16, 0.72, 0.16, 0.09, '#5a7080'); [-0.72, 0.72].forEach(function (x) { CX(x - 0.08, 0.12, 0.16, 0.26, '#4a5a68'); }); L([-0.32, 0.3, -0.42, 0.6], 0.035, '#5a7080'); SP(-0.42, 0.63, 0.06, '#e04a34'); bar(-0.28, -0.2, -0.4, -0.46, 0.06, '#5a7080'); bar(0.36, -0.2, 0.48, -0.46, 0.06, '#5a7080'); });
    lz(function () { SG([-0.58, 0.06, -0.4, 0.34, 0.4, 0.34, 0.58, 0.06, 0.38, -0.27, -0.38, -0.27], '#dfe4e0', 0.6); PG([-0.54, 0.02, 0.54, 0.02, 0.5, 0.12, -0.5, 0.12], m === 'a' ? '#d8402a' : '#2f9aac', 0.4); rv(-0.36, 0.24, 0.36, 0.24, 5, 0.022); L([-0.34, -0.2, -0.2, -0.1], 0.02, '#8a9498'); });
    lz(function () { SP(0.14, -0.12, 0.25, BRASS); C(0.14, -0.12, 0.19, '#18222a'); if (m === 's') { C(0.14, -0.12, 0.14, '#4a5a62'); P([-0.06, -0.12, 0.34, -0.08, 0.32, 0.08, -0.04, 0.08], '#9aa4a4'); L([0.06, -0.24, 0.22, -0.14, 0.18, -0.02], 0.018, '#18222a'); } else { C(0.14, -0.12, 0.145, m ? '#ff5a34' : '#3ac0d8'); C(0.17, -0.13, m ? 0.05 : 0.075, '#18222a'); C(0.08, -0.05, 0.045, '#ffffff'); P(m ? [-0.08, 0.12, 0.36, -0.02, 0.36, 0.1, -0.08, 0.2] : [-0.06, 0.06, 0.34, 0.08, 0.34, 0.14, -0.06, 0.14], '#8a9498'); } }, { light: 0 });
  });
  function rotSp() { return bake('xdr', [-0.56, -0.06, 0.56, 0.06], function () { lz(function () { PG([-0.54, -0.02, 0, -0.045, 0.54, 0.02, 0.0, 0.045], '#d8e4e4', 0.5); }); }, fo({ light: 0 })); }
  var robB = mk1('xrb', [-0.58, -0.14, 0.9, 1.0], function () { lz(function () { bar(0.38, 0.72, 0.6, 0.46, 0.1, '#a8b0b0'); PG([0.5, 0.48, 0.76, 0.48, 0.72, 0.04, 0.54, 0.04], '#efe8d8', 0.45); L([0.58, 0.4, 0.62, 0.1], 0.025, '#b0a898'); SG([-0.38, -0.02, 0.38, -0.02, 0.48, 0.5, 0.44, 0.92, -0.44, 0.92, -0.48, 0.5], '#3a4252', 0.62); PG([-0.02, 0.0, 0.34, 0.0, 0.42, 0.9, 0.06, 0.9], '#efe8d8', 0.45); PG([-0.42, 0.9, 0.1, 0.9, -0.08, 0.26], '#4c566a', 0.5); [0.18, 0.36, 0.54].forEach(function (y) { C(0.2, y, 0.035, '#2a2a34'); }); PG([0.02, 0.88, 0.2, 0.78, 0.02, 0.68], '#d0342a', 0.5); PG([0.38, 0.88, 0.2, 0.78, 0.38, 0.68], '#d0342a', 0.5); C(0.2, 0.78, 0.045, '#8a1414'); }); });
  var robH = mk1('xrh', [-0.36, -0.06, 0.42, 0.68], function (m) { lz(function () { L([0, 0.4, 0.0, 0.58], 0.035, '#7a868a'); SP(0, 0.61, 0.055, '#ffc84a'); SG([-0.3, 0.02, -0.3, 0.36, -0.16, 0.46, 0.18, 0.46, 0.34, 0.34, 0.34, 0.02], '#c8d0cc', 0.62); PG([-0.22, 0.1, 0.3, 0.1, 0.3, 0.33, -0.22, 0.33], '#14262e', 0.1); }, { light: 0.15 }); var c = m ? '#ff7a3a' : '#6ae8f0'; if (m === 's') { [-0.08, 0.16].forEach(function (x) { L([x - 0.05, 0.27, x + 0.05, 0.19], 0.025, '#8ab0b4'); L([x - 0.05, 0.19, x + 0.05, 0.27], 0.025, '#8ab0b4'); }); Q([-0.04, 0.13, 0.04, 0.16, 0.12, 0.13], 0.025, '#8ab0b4'); } else { [-0.08, 0.16].forEach(function (x, i) { P(m ? [x - 0.07, i ? 0.24 : 0.31, x + 0.07, i ? 0.31 : 0.24, x + 0.05, 0.19, x - 0.05, 0.19] : [x - 0.05, 0.3, x + 0.05, 0.3, x + 0.05, 0.2, x - 0.05, 0.2], c); }); Q(m ? [-0.06, 0.12, 0.04, 0.16, 0.14, 0.12] : [-0.06, 0.15, 0.04, 0.11, 0.14, 0.15], 0.025, c); } A(0.16, 0.25, 0.1, 0, TAU, 0.03, BRASS); L([-0.04, 0.05, 0.06, 0.07, 0.16, 0.05], 0.035, '#3a4252'); }, { light: 0 });
  function traySp(n) { return bake('xrt' + n, [-0.72, -0.12, 0.72, 0.36], function () { lz(function () { for (var i = 0; i < n; i++) { var x = -0.4 + i * 0.4; SG([x - 0.12, 0.14, x - 0.06, 0.27, x + 0.08, 0.26, x + 0.13, 0.14], '#c8783a', 0.6); SG([x - 0.2, 0.15, x - 0.1, 0.06, x + 0.1, 0.06, x + 0.2, 0.15], '#efe8d8', 0.5); } SG([-0.66, 0.08, -0.6, -0.01, 0.6, -0.01, 0.66, 0.08], '#a8b0b0', 0.6); }); }, fo({ light: 0.1 })); }
  function cucW() { return bake('xcw', [-0.06, -0.34, 1.04, 0.3], function () { lz(function () { [[0.98, 0.14, 0.86, -0.02], [0.84, 0.02, 0.7, -0.16], [0.66, -0.06, 0.48, -0.26], [0.46, -0.08, 0.26, -0.3]].forEach(function (z, i) { PG([0.02, 0.02, z[0], z[1], z[2], z[3], 0.06, -0.12], i % 2 ? '#c8a878' : '#e8d4a4', 0.55); }); PG([0, 0.12, 0.6, 0.24, 0.98, 0.16, 0.5, 0.06, 0.02, -0.04], '#a8764a', 0.55); SP(0.05, 0.03, 0.07, BRASS); }); }, fo()); }
  var cucB = mk1('xcb', [-1.02, -0.6, 1.02, 1.34], function (m) {           // flying cuckoo clock: house, roof with leaves; the face of the dial is its face
    lz(function () { SG([-0.62, -0.5, -0.66, 0.0, -0.6, 0.56, 0.6, 0.56, 0.66, 0.0, 0.62, -0.5], '#9a5e34', 0.62); [-0.54, 0.46].forEach(function (x) { PG([x, -0.46, x + 0.09, -0.46, x + 0.09, 0.5, x, 0.5], '#6a3a22', 0.5); }); PG([-0.18, 0.46, 0.18, 0.46, 0.18, 0.82, -0.18, 0.82], '#241216', 0.1); });
    lz(function () { PG([-0.96, 0.46, -0.84, 0.44, 0, 1.02, 0.84, 0.44, 0.96, 0.46, 0.94, 0.58, 0, 1.24, -0.94, 0.58], '#6a3a22', 0.6); PG([-0.94, 0.6, 0, 1.25, 0, 1.12, -0.8, 0.56], '#c8864a', 0.5); [-0.8, -0.44, 0.44, 0.8].forEach(function (x) { SG([x - 0.12, 0.5, x - 0.02, 0.64, x + 0.12, 0.56, x + 0.06, 0.42], '#5c8a44', 0.6); }); SP(0, 1.2, 0.1, '#d0342a'); });
    lz(function () { SP(0, -0.06, 0.44, BRASS); C(0, -0.06, 0.37, '#f0e4c0'); for (var i = 0; i < 12; i++) { var a = i * TAU / 12; L([cos(a) * 0.29, -0.06 + sin(a) * 0.29, cos(a) * 0.35, -0.06 + sin(a) * 0.35], 0.03, '#3a2018'); } foeEye(-0.12, 0.04, 0.085, m, m ? '#ff9a3a' : '#ffffff'); foeEye(0.14, 0.04, 0.085, m, m ? '#ff9a3a' : '#ffffff', 1); if (m === 'a') { SG([-0.18, -0.14, 0.2, -0.14, 0.12, -0.3, -0.1, -0.3], '#2a0c12', 0.1); P([-0.1, -0.14, 0.0, -0.14, -0.05, -0.21], '#fff4dc'); P([0.04, -0.14, 0.14, -0.14, 0.09, -0.21], '#fff4dc'); } else Q(m ? [-0.1, -0.24, 0.02, -0.17, 0.14, -0.24] : [-0.1, -0.17, 0.02, -0.22, 0.14, -0.17], 0.035, '#3a2018'); }, { light: 0 });
  });
  function cucT() { return bake('xct', [-0.12, -0.78, 0.12, 0.04], function () { lz(function () { L([0, 0, 0, -0.5], 0.04, BRASS); SG([-0.1, -0.62, 0, -0.44, 0.1, -0.62, 0, -0.76], '#d8a640', 0.6); }); }, fo({ light: 0 })); }
  function birdSp() { return bake('xcv', [-0.24, -0.24, 0.42, 0.26], function () { lz(function () { SG([-0.2, -0.12, -0.12, 0.12, 0.06, 0.2, 0.2, 0.08, 0.16, -0.12, -0.04, -0.2], '#5a9aa8', 0.6); PG([0.16, 0.08, 0.4, 0.0, 0.16, -0.05], '#f0a83a', 0.5); C(0.08, 0.07, 0.045, '#ffffff'); C(0.1, 0.07, 0.022, '#24121a'); PG([-0.14, 0.04, 0.02, 0.0, -0.06, -0.12, -0.2, -0.1], '#3a7080', 0.5); }); }, fo({ light: 0 })); }
  function echoSp(m) { return bake('xy' + m, [-1.24, -0.04, 1.2, 1.86], function () {              // your own echo, blown out of blue glass; cracked, with an empty visor
    var a = '#7ae6f2', b = '#48a6c4', c = '#d4ffff'; lz(function () { [-0.6, 0.65].forEach(function (x) { A(x, 0.33, 0.28, 0, TAU, 0.09, b); A(x, 0.33, 0.28, 0.9, 3.4, 0.05, a); A(x - 0.01, 0.34, 0.3, 1.2, 3.0, 0.025, c); for (var i = 0; i < 4; i++) L([x + cos(i * 0.785 + 0.2) * 0.25, 0.33 + sin(i * 0.785 + 0.2) * 0.25, x - cos(i * 0.785 + 0.2) * 0.25, 0.33 - sin(i * 0.785 + 0.2) * 0.25], 0.022, b); }); L([-0.6, 0.33, -0.15, 0.4, 0.4, 0.82, -0.35, 0.8, -0.15, 0.4], 0.08, a); L([-0.6, 0.33, -0.35, 0.8, -0.4, 0.9], 0.07, b); L([0.65, 0.33, 0.42, 0.95, 0.3, 1.04], 0.08, a); PG([-0.6, 0.88, -0.2, 0.86, -0.22, 0.94, -0.58, 0.96], b, 0.5); });
    lz(function () { PG([-0.1, 1.42, -0.5, 1.4, -0.86, 1.24, -0.6, 1.26, -0.94, 1.08, -0.4, 1.22, -0.1, 1.26], '#ff6aa8', 0.5); bar(-0.22, 0.9, 0.04, 0.64, 0.15, b); bar(0.04, 0.64, -0.06, 0.38, 0.12, b); SG([-0.36, 0.88, -0.3, 1.2, -0.08, 1.4, 0.08, 1.34, 0.06, 1.06, -0.14, 0.86], a, 0.6); bar(0.0, 1.28, m === 'a' ? 0.36 : 0.2, m === 'a' ? 1.14 : 1.08, 0.12, a); bar(m === 'a' ? 0.36 : 0.2, m === 'a' ? 1.14 : 1.08, 0.34, 1.02, 0.1, a); });
    lz(function () { SG([-0.16, 1.44, -0.16, 1.66, 0.02, 1.78, 0.2, 1.7, 0.25, 1.54, 0.18, 1.4, 0.0, 1.36], a, 0.62); PG(m === 's' ? [0.0, 1.5, 0.24, 1.44, 0.25, 1.5, 0.02, 1.57] : [0.0, 1.48, 0.25, 1.48, 0.24, 1.62, 0.02, 1.62], '#0e2430', 0.05); if (m !== 's') { P(m ? [0.04, 1.6, 0.14, 1.55, 0.12, 1.51, 0.05, 1.52] : [0.05, 1.57, 0.12, 1.57, 0.12, 1.53, 0.05, 1.53], m ? '#ff6aa8' : '#f0ffff'); P(m ? [0.24, 1.6, 0.17, 1.55, 0.18, 1.51, 0.23, 1.52] : [0.17, 1.57, 0.23, 1.57, 0.23, 1.53, 0.17, 1.53], m ? '#ff6aa8' : '#f0ffff'); } }, { light: 0.1 });
    Q([-0.24, 1.22, -0.14, 1.1, -0.2, 0.98], 0.02, '#e8ffff'); Q([0.1, 0.6, 0.18, 0.7, 0.26, 0.68], 0.02, '#e8ffff'); }, fo({ light: 0.05 })); }

  Object.assign(FA, { talpa: { up: 1, dig: 1 }, ragno: { aim: 1, down: 1 }, minatore: { light: 1 }, spora: { swell: 1 }, zeppelin: { bay: 1 }, aquilone: { swoop: 1 }, arpionista: { aim: 1 }, nembo: { charge: 1 }, torretta: { aim: 1 }, bombarda: { aim: 1 }, drone: { scan: 1, fire: 1 }, cucu: { dive: 1 }, paradosso: { lunge: 1 } });
  function aimAt(e, V, h, lo, hi) { var a = clamp(atan2(V.py + 0.3 - (num(e.y, 0) + h), (V.px - num(e.x, 0)) * num(e.dir, 1)), lo, hi); return isFinite(a) ? a : 0; }
  Object.assign(FOE, {
    talpa: function (e, q, v, m) {
      var f = floor(T * FX2) % 3, i, k; if (e.st !== 'up') { for (i = 0; i < 3; i++) { k = (tw() * 2.2 + i * 0.33) % 1; puff(-0.7 + i * 0.5 - k * 0.5, 0.28 + k * 0.55, 0.16 + k * 0.12, 0.7 * (1 - k), '#a8805a', i); }
        if (e.st === 'dig') { put(drillSp(f), 0.1, 0.1 + 0.1 * sin(tw() * 20), 1.2, 0.9); glow(0.2, 0.7, 0.9, 0.8, EMBER, 0.5); } else if (e.st === 'tunnel') { put(drillSp(f), 0.42, 0.24, 0.55, 0.7); glow(0.7, 0.45, 0.9, 0.6, EMBER, 0.35); } put(moundSp(f % 2), 0, 0, 0, 1 + 0.04 * sin(tw() * 9)); if (e.st === 'dig') sparks(0.4, 0.5, 0.3); return; }
      var b = m === 's' ? 0 : sin(tw() * 14) * 0.02; put(drillSp(m === 's' ? 0 : f), 0.74, 0.66 + b, m === 's' ? -0.3 : 0); put(molB(), 0, b); put(molH(m), 0.44, 0.86 + b, m === 's' ? -0.25 : 0); if (m !== 's') puff(-1.1, 0.2, 0.26, 0.5, '#a8805a', 1); hurt(e, -0.5, 1.0);
    },
    ragno: function (e, q, v, m) {
      var down = e.st === 'down', wk = down ? sin(tw() * 16) * 0.16 : sin(tw() * 3) * 0.06, i; if (!down) { L([0, 0.96, 0, 9.5], 0.035, 'rgba(232,222,196,0.7)'); if (m === 'a') glow(0.4, 0.55, 0.6, 0.5, EMBER, 0.5); } else if (m !== 's') m = 'a';
      for (i = 0; i < 6; i++) { var s = i % 2 ? 1 : -1, j = i >> 1, r = (down ? 0 : -0.5) + (j - 1) * 0.24 + (i % 3 ? 1 : -1) * wk; if (m === 'a' && !down && j === 2) r = 0.75; g.save(); g.translate(s * (0.1 + j * 0.06), 0.56); g.scale(s, 1); put(legSp(), 0, 0, r, 1.05); g.restore(); }
      put(spB(m), 0, sin(tw() * 5) * 0.015, m === 's' ? 0.15 : 0); glow(-0.3, 0.64, 0.42, 0.42, m === 'a' ? EMBER : GRN, 0.35 + 0.15 * sin(T * 6));
    },
    minatore: function (e, q, v, m, w) {
      var lit = m === 'a', thr = e.throwT > 0, a = lit ? 2.45 : (thr ? 0.1 : (m === 's' ? -0.8 : -0.35)), k = 0.86, y = 1.2, X, Y; xw(3, -0.62, 0.26, 0.26, w); xw(3, 0.66, 0.26, 0.26, w); crewM(v % 2 ? 1 : 2, 0, m, -0.15, y, k, a, lit ? dynSp() : null);
      put(hardHat(), -0.15 + (m === 's' ? 0.07 : 0.03) * k, y + 0.82 * k + (m === 's' ? -0.03 : 0), m === 's' ? -0.32 : 0, k * 1.04); put(tubSp(), 0, 0); if (m !== 's') glow(0.55, 1.98, 0.8, 0.4, '#f0ffb0', 0.4); glow(1.16, 0.97, 0.4, 0.4, GRN, 0.5);
      if (lit) { X = -0.15 + (0.03 + cos(a) * 0.98) * k; Y = y + (0.42 + sin(a) * 0.98) * k; star(X, Y, 0.16, floor(T * FX2) % 3); glow(X, Y, 0.5, 0.5, GOLD, 0.8); } hurt(e, -0.8, 1.3);
    },
    spora: function (e, q, v, m) {
      var sw = e.st === 'swell', u = sw ? clamp(1 - num(e.tm, 0) / 0.6, 0, 1) : 0, k = (0.8 + u * 0.44) * (1 + 0.05 * sin(tw() * 5 + num(e.slot, 0))); glow(0, 0, 1.0 * k + 0.2, 1.0 * k + 0.2, sw ? RED : GRN, sw ? 0.7 : 0.35); put(spoB(m), 0, 0, sin(tw() * 1.3 + num(e.slot, 0)) * 0.2 + (sw ? sin(T * 40) * 0.05 : 0), k);
      if (!sw) for (var i = 0; i < 2; i++) { var z = (tw() * 0.5 + i * 0.5) % 1; C(sin(i * 4 + tw()) * 0.4, -0.5 - z * 0.6, 0.035, '#c8f08a'); }
    },
    zeppelin: function (e, q, v, m, w, V) {
      if (m === 's') { g.rotate(-0.09 + sin(T * 22) * 0.02); g.scale(1.03, 0.94); } flagAt(q, -1.95, 1.72, 0.6, V.ph, 0.9); propAt(-0.98, -0.76, 0.34); put(zepSp(q), 0, 0); if (m === 's' || e.hp < e.hpMax * 0.5) { put(tearSp(), 0.05, 0.62, 0, 0.9); var u = (tw() * 2) % 1; puff(0.05 - u * 0.3, 0.95 + u * 0.5, 0.16 + u * 0.16, 0.7 * (1 - u), '#efe4cc', 1); } put(headSp(q, v, m), m === 's' ? 0.5 : 0.42, m === 's' ? -0.56 : -0.62, m === 's' ? -0.45 : 0, m === 's' ? 0.76 : 0.66); var bay = e.st === 'bay' || e.bay > 0.6;
      if (bay) { glow(-0.1, -1.1, 0.9, 0.6, RED, 0.5 + 0.35 * sin(T * 24)); thing('bomb', -0.1, -1.18, 0.17, 0); } hurt(e, -0.6, 0.6);
    },
    aquilone: function (e, q, v, m, w, V) {
      var sw = m === 'a', tl = sw ? -0.35 : sin(tw() * 2.3 + num(e.slot, 0)) * 0.12, i, a = []; if (sw) glow(0, -0.5, 0.9, 0.6, RED, 0.35); g.save(); g.translate(0, 0.55); g.rotate(tl); for (i = 0; i < 5; i++) a.push(-1.0 - i * 0.28, sin(tw() * 7 + i) * 0.1 * i * 0.5 - i * 0.05); L(a, 0.05, GG[q].acc); for (i = 1; i < 5; i += 1) P([a[i * 2] - 0.09, a[i * 2 + 1] + 0.1, a[i * 2] + 0.09, a[i * 2 + 1] - 0.1, a[i * 2] + 0.09, a[i * 2 + 1] + 0.1, a[i * 2] - 0.09, a[i * 2 + 1] - 0.1], GG[q].sym); put(kiteSp(q), 0, 0); g.restore();
      L([-0.35, 0.05, -0.5, 0.5], 0.02, '#e8dcc0'); L([0.38, 0.05, 0.5, 0.56], 0.02, '#e8dcc0'); L([-0.42, 0.06, 0.46, 0.06], 0.06, '#5a4a46');
      g.save(); g.translate(-0.05, -0.55); g.scale(0.8, 0.8); g.rotate(m === 's' ? -0.15 : (sw ? 0.3 : sin(tw() * 2.3) * 0.08)); put(armSp(q), -0.02, 0.44, 1.9); put(armSp(q), 0.1, 0.42, 1.0); put(hangSp(q), 0, 0); put(headSp(q, v, m), 0.0, 0.76, m === 's' ? -0.3 : 0); g.restore();
    },
    arpionista: function (e, q, v, m, w, V) {
      var aim = m === 'a', a = m === 's' ? -0.6 : aimAt(e, V, 0.35, -0.8, 0.5), v2 = hv(e.look2); if (v2 === v) v2 = (v + 1) % 4; if (m === 's') g.rotate(-0.12 + sin(T * 20) * 0.02); flagAt(q, -1.45, 1.02, 0.5, V.ph, 0.2); propAt(-1.66, -0.16, 0.32); g.save(); g.translate(-0.2, 0.98); g.scale(3.0 * (0.25 + 0.75 * abs(cos(T * 23))), 1.5); put(rotSp(), 0, 0); g.restore();
      crew(q, v, m, -0.85, 0.3, 0.8, -0.1, 0); crew(q, v2, m, 0.4, 0.3, 0.74, m === 's' ? -0.8 : a * 0.6, 0); put(boatSp(q), 0, 0); if (m) put(boatEye(m), 1.18, -0.06); if (m === 's') put(tearSp(), -0.35, -0.14, 0.4, 0.6); if (aim) glow(1.2, 0.4, 0.8, 0.5, RED, 0.5 + 0.3 * sin(T * 20)); g.save(); g.translate(1.0, 0.42); g.rotate(a); g.scale(0.7, 0.7); if (!V.teth) put(wpSp('spike'), 0, 0); put(wpSp('harp'), 0, 0); g.restore(); hurt(e, -0.8, 0.2);
    },
    nembo: function (e, q, v, m) {
      var ch = e.charge > 0 || e.st === 'charge', fl = ch && floor(T * FX2) % 3 === 0, i; if (ch && m !== 's') m = 'a'; glow(0, -0.1, 2.0, 1.3, ch ? BLW : BLUE, ch ? 0.6 : 0.15); al(0.5); for (i = 0; i < 6; i++) { var x = -1.1 + i * 0.44, y = -0.6 - ((tw() * 3 + i * 0.37) % 1) * 1.4; L([x, y, x - 0.12, y - 0.34], 0.035, '#b8cce4'); } al(1); put(nemB(m), 0, sin(tw() * 2) * 0.03, 0, 1 + (ch ? 0.03 * sin(T * 40) : 0)); if (ch) { bolt3(-0.5, -0.6, 0.9); if (fl) bolt3(0.55, -0.58, 0.7, 1); else bolt3(0.4, -0.58, 0.6, 1); }
    },
    torretta: function (e, q, v, m) {
      var k = e.recoil > 0 ? e.recoil * 0.6 : 0, aim = m === 'a', a = isFinite(e.aimA) ? e.aimA || 0.6 : 0.6; put(headSp(q, v, m), -0.5, 1.68, m === 's' ? -0.25 : 0, 0.82); g.save(); g.translate(0.2, 1.1); g.rotate(a); if (aim) glow(1.35 - k, 0, 0.7, 0.55, FIRE, 0.5 + 0.35 * sin(T * 24)); put(turG(), -k, 0); g.restore(); put(turB(q), 0, 0); glow(-0.38, 1.15, 0.4, 0.25, aim ? RED : BLW, 0.6); if (e.recoil > 0) puff(0.2 + cos(a) * 1.7, 1.1 + sin(a) * 1.7, 0.35, e.recoil * 1.6, '#cfc4ae', 1); hurt(e, 0.4, 1.3);
    },
    bombarda: function (e, q, v, m) {
      var aim = m === 'a', k = e.recoil > 0 ? e.recoil : 0, tk = aim ? tw() * 14 : tw() * 2; put(mortB(), 0, 0); thing('gear', -0.68, 0.56, 0.32, tk * 0.4); thing('gear', -0.38, 0.4, 0.2, -tk * 0.65); g.save(); g.translate(0, 1.08); g.rotate(m === 's' ? 0.4 + sin(T * 30) * 0.03 : 0.62); g.translate(-k * 0.9 + (aim ? sin(T * 50) * 0.012 : 0), 0); if (aim) { glow(1.25, 0, 0.85, 0.65, FIRE, 0.45 + 0.4 * abs(sin(T * 20))); } put(mortT(m), 0, 0); if (aim) star(-0.5, 0.82, 0.13, floor(T * FX2) % 3); g.restore(); thing('clock', 0.52, 0.6, 0.31, 0); L([0.52, 0.6, 0.52 + cos(-tk) * 0.2, 0.6 + sin(-tk) * 0.2], 0.04, aim ? '#d0342a' : '#3a2018');
      if (k > 0) { puff(1.2, 2.1, 0.5, k * 2, '#e0d0b0', 1); puff(0.8, 1.9, 0.35, k * 2, '#cfb890', 2); glow(1.2, 2.1, 1.2, 1.0, FIRE, k * 1.6); } hurt(e, -0.5, 1.4);
    },
    drone: function (e, q, v, m) {
      var i, hot = m === 'a'; for (i = -1; i < 2; i += 2) { al(0.35); E(i * 0.72, 0.42, 0.52, 0.06, '#d8f4f4'); al(1); g.save(); g.translate(i * 0.72, 0.42); g.scale(cos(T * 43 + i) || 0.1, 1); put(rotSp(), 0, 0); g.restore(); } put(droB(m), 0, 0, m === 's' ? -0.2 : 0); if (m !== 's') glow(0.14, -0.12, 0.55, 0.5, hot ? RED : '#5ae0f0', hot ? 0.8 : 0.45); hurt(e, -0.3, 0.3);
    },
    robocameriere: function (e, q, v, m) {
      var sw = sin(tw() * 3 + num(e.slot, 0)) * 0.05, th = e.throwT > 0 ? e.throwT / 0.4 : 0, wu = m === 'a' ? clamp(1 - num(e.cd, 9) / 0.6, 0, 1) : 0, ty; xw(3, 0, 0.32, 0.32, -num(e.x, 0) * 2.8); bar(0, 0.32, 0, 0.78, 0.12, '#7a868a'); g.save(); g.translate(0, 0.72); g.rotate(-sw - th * 0.2 + wu * 0.24 + (m === 's' ? -0.2 : 0)); ty = 1.44 + th * 0.25 + wu * 0.26; bar(-0.38, 0.72, -0.66, 0.98, 0.09, '#a8b0b0'); bar(-0.66, 0.98, -0.58, ty - 0.06, 0.09, '#c8d0cc'); put(robB(), 0, 0); put(robH(m), 0.02, 0.92, m === 's' ? -0.2 : (wu ? 0.08 : sw)); g.save(); g.translate(-0.5, ty); g.rotate(sw * 2 + th * 0.5 - wu * 0.3 + (m === 's' ? 0.35 : 0)); put(traySp(th > 0.3 ? 2 : 3), 0, 0); g.restore(); if (th <= 0.3) for (var i = 0; i < 2; i++) { var u = (tw() * 0.6 + i * 0.5) % 1; puff(-0.7 + i * 0.4, ty + 0.34 + u * 0.35, 0.09 + u * 0.08, 0.5 * (1 - u), '#efe4cc', i); } g.restore(); hurt(e, 0, 1.2);
    },
    cucu: function (e, q, v, m) {
      var dv = m === 'a', fl = dv ? 0.5 + sin(T * 30) * 0.1 : sin(tw() * 15) * 0.42, i; for (i = -1; i < 2; i += 2) { g.save(); g.scale(i, 1); put(cucW(), 0.54, 0.24, fl, 1, 1); g.restore(); } put(cucT(), 0, -0.48, sin(tw() * 4) * 0.35); put(cucB(m), 0, 0, dv ? sin(T * 40) * 0.03 : 0); if (dv) { glow(0, -0.1, 0.9, 0.8, RED, 0.35); PG([-0.18, 0.5, -0.18, 0.82, -0.42, 0.8, -0.42, 0.5], '#c8864a', 0.4); PG([0.18, 0.5, 0.18, 0.82, 0.42, 0.8, 0.42, 0.5], '#a8643a', 0.4); } else if (m !== 's') put(birdSp(), 0.05, 0.62, 0, 0.95); hurt(e, 0.3, 0.8);
    },
    paradosso: function (e, q, v, m) {
      var f = floor(T * FX2) % 4, i, k; glow(0, 0.8, 1.6, 1.3, '#5ae0f0', m === 'a' ? 0.5 : 0.28); if (m === 'a') g.rotate(0.06); faint(0.3, function () { put(echoSp(m), -0.22 - 0.05 * f, 0.02); put(echoSp(m), -0.5 - 0.08 * f, 0.03); }); faint(f === 3 ? 0.72 : 0.94, function () { put(echoSp(m), 0, 0); }); for (i = 0; i < 4; i++) { k = (tw() * 1.7 + i * 0.27) % 1; al(0.6); P([-0.9 - k * 1.1, 0.25 + i * 0.38, -0.9 - k * 1.1 + 0.5 * (1 - k), 0.27 + i * 0.38, -0.9 - k * 1.1, 0.3 + i * 0.38], i % 2 ? '#ff6aa8' : '#a8f0f0'); al(1); }
    }
  });
  function crewM(q, v, m, x, y, k, a, wp) { g.save(); g.translate(x, y); g.scale(k, k); if (m === 's') g.rotate(-0.1); var up = a > 0.75; if (up) put(armSp(q), -0.02, 0.44, a); if (wp) put(wp, 0.0 + cos(a) * 0.56, 0.42 + sin(a) * 0.56, a); put(bustSp(q), 0, 0); put(headSp(q, v, m), m === 's' ? 0.07 : 0.03, m === 's' ? 0.76 : 0.8, m === 's' ? -0.32 : 0); if (!up) put(armSp(q), 0.03, 0.42, a); g.restore(); }
  // what must be there before the new drawing may start, and what the preload needs
  var NEED2 = { talpa: function (q, v, m) { return ['xmb', 'xmh' + m, 'xmd0', 'xmm0', 'xmm1']; }, ragno: function (q, v, m) { return ['xsb' + m, 'xsba', 'xsl']; }, minatore: function (q, v, m) { return ['xnt', 'xnh', 'xw3', 'xh' + (v % 2 ? 1 : 2) + '0' + m, 'xb' + (v % 2 ? 1 : 2), 'xa' + (v % 2 ? 1 : 2)]; }, spora: function (q, v, m) { return ['xsp' + m]; }, zeppelin: function (q, v, m) { return ['xz' + q, 'xzp', 'xzt', 'xf' + q, 'xh' + q + v + m]; }, aquilone: function (q, v, m) { return ['xq' + q, 'xqb' + q, 'xa' + q, 'xh' + q + v + m]; }, arpionista: function (q, v, m) { return ['xo' + q, 'xoea', 'xoes', 'xzt', 'xdr', 'xzp', 'xkharp', 'xf' + q, 'xt' + q, 'xa' + q, 'xh' + q + v + m]; }, nembo: function (q, v, m) { return ['xe' + m, 'xea', 'xel0', 'xel1']; }, torretta: function (q, v, m) { return ['xu' + q, 'xub', 'xh' + q + v + m]; },
    bombarda: function (q, v, m) { return ['xba', 'xbt' + m, 'itgear', 'itclock']; }, drone: function (q, v, m) { return ['xdb' + m, 'xdr']; }, robocameriere: function (q, v, m) { return ['xrb', 'xrh' + m, 'xrt3', 'xw3']; }, cucu: function (q, v, m) { return ['xcb' + m, 'xcw', 'xct']; }, paradosso: function (q, v, m) { return ['xy' + m]; } };
  var IDS2 = { talpa: 'xm', ragno: 'xs[bl][as]?$', minatore: 'xn[thd]$|xw3|xh[12]0|x[ba][12]$', spora: 'xsp', zeppelin: 'xz|xf#|xh#|itbomb|itshade', aquilone: 'xqb?#|xa#|xh#', arpionista: 'xo(#|e)|xdr|xz[pt]|xk(harp|spike)|x[ftas]#|xh#', nembo: 'xe', torretta: 'xu(#|b)|xh#', bombarda: 'xb(a|t[as]?)$|it(gear|clock|shade)', drone: 'xd', robocameriere: 'xr|xw3|it(plate|shade)', cucu: 'xc', paradosso: 'xy' };
  var foesOff1 = foesOffline;
  function foesOff2() { if (!DENSE) return; var q, a = ['', 'a', 's']; foesOff1({ H: 3.4 }); a.forEach(function (m) { [molH, spB, spoB, nemB, droB, robH, cucB, echoSp].forEach(function (f) { put(f(m), 0, 0); }); }); [0, 1, 2].forEach(function (f) { put(drillSp(f), 0, 0); if (f < 2) put(moundSp(f), 0, 0); put(traySp(f + 1), 0, 0); }); [molB, robB].forEach(function (f) { put(f(''), 0, 0); }); [0, 1].forEach(function (f) { put(boltSp(f), 0, 0); }); ['a', 's'].forEach(function (f) { put(boatEye(f), 0, 0); put(mortT(f), 0, 0); }); put(tearSp(), 0, 0); [legSp, tubSp, hardHat, dynSp, propSp, turG, mortB, mortT, rotSp, cucW, cucT, birdSp].forEach(function (f) { put(f(), 0, 0); }); for (q = 0; q < 4; q++) [zepSp, kiteSp, hangSp, boatSp, turB].forEach(function (f) { put(f(q), 0, 0); }); }

  // ================================================================ entry
  var DRAW = {};
  function reg(k, f) { if (typeof f === 'function') DRAW[k] = f; }
  reg('boss_pescatore', pescatore);
  reg('boss_rottame', rottame);
  reg('boss_cavaliere', cavaliere);
  reg('boss_tempesta', tempesta);
  reg('boss_gigante', gigante);
  reg('boss_corsaro', corsaro);
  reg('boss_treno', treno);
  reg('boss_elefante', elefante);
  reg('boss_regina', regina);
  reg('boss_gabbiere', gabbiere);
  reg('boss_gladiatori', gladiatori);
  reg('boss_ammiraglio', ammiraglio);
  reg('boss_basilisco', basilisco);
  reg('boss_nonna3000', nonna3000);
  reg('boss_orologiaio', orologiaio);
  reg('boss_aaron', aaron);
  reg('boss_francesco', francesco);
  reg('automa', automa); reg('things', things); reg('foes', foesOff2);
  // extent of the light behind a glowing boss: [cx, cy, rx, ry]
  var BOX = { boss_pescatore: [0, 2, 5.4, 3.6], boss_rottame: [0, 2.6, 7, 4.4], boss_cavaliere: [0, 1.7, 3.4, 2.8], boss_tempesta: [0, 0.8, 6, 3.4], boss_gigante: [0, 3.4, 4, 5], boss_corsaro: [0, 2.6, 10.5, 4.8], boss_treno: [0, 2.3, 8.4, 4.2], boss_elefante: [0, 2.3, 4.6, 3.6], boss_regina: [0, 0.2, 4, 3.2], boss_gabbiere: [0, 3.6, 4.6, 5], boss_gladiatori: [0, 0.2, 4.4, 2.6], boss_ammiraglio: [0, 4, 5.6, 6], boss_basilisco: [0, 2.4, 6.4, 4], boss_nonna3000: [0, 3.6, 4.6, 5], boss_orologiaio: [0, 5, 5.6, 7], boss_aaron: [0, 2.6, 4.6, 4.4], boss_francesco: [0, 3.6, 4.6, 5.4] };
  var memo = typeof WeakMap === 'function' ? new WeakMap() : null, V0 = { gdrop: null, planeAt: null };
  function windup(b) { var a = b.atk; if (b.st === 'idle' && b.tm < 0.7) return clamp(1 - b.tm / 0.7, 0, 1); if (b.st === 'atk' && a) return clamp(1 - num(a.t, 1) / 0.5, 0, 1); return 0; }
  function nextId(b) { var d = b.def && b.def.attacks, l; if (b.st === 'atk' && b.atk) return b.atk.id; if (!d || !d.length) return null; l = d[clamp(num(b.phase, 1), 1, d.length) - 1]; return l && l.length ? l[num(b.seq, 0) % l.length] : null; }
  function scale(ctx, v) { if (FSC) { SC = FSC; return; }                                    // sprite resolution in steps, so a zooming camera does not re-bake
    var m = ctx.getTransform ? ctx.getTransform() : null, k = m && isFinite(m.a) ? sqrt(m.a * m.a + m.b * m.b) : num(v && v.ppm, 40) * num(v && v.dpr, 1);
    k = clamp(num(k, 64), 24, 150); SC = k <= 40 ? 40 : (k <= 60 ? 60 : (k <= 84 ? 84 : (k <= 112 ? 112 : 140)));
  }
  // one accent per boss, used only for power, the opening and the weak point (table in w4/STYLE.md)
  var ACC = { boss_pescatore: '#2fe6d2', boss_rottame: '#2fe6d2', boss_cavaliere: '#2fe6d2', boss_tempesta: '#2fe6d2', boss_gigante: '#86ff5c', boss_corsaro: '#86ff5c', boss_treno: '#86ff5c', boss_elefante: '#86ff5c', boss_regina: '#86ff5c', boss_gabbiere: '#8fd8ff', boss_gladiatori: '#8fd8ff', boss_ammiraglio: '#8fd8ff', boss_basilisco: '#ff3b30', boss_nonna3000: '#ff4fd8', boss_orologiaio: '#b77cff', boss_aaron: '#d9ff2e', boss_francesco: '#f0283a' };
  var RIMC = {};
  function begin(ctx, e, v) { WV = !!(e && e.type !== 'boss_aaron' && e.type !== 'boss_nonna3000'); CYAN = (e && ACC[e.type]) || '#4fe9ff'; g = ctx; GA = num(ctx.globalAlpha, 1); if (GA <= 0) GA = 1; T = num(v && v.t, 0); MIR = e && e.type === 'boss_cavaliere' && e.dir < 0 ? -1 : 1; FL = 0; REC = null; CTR = false; ECHO = !!(v && v.echo); }
  // attacks that are a variant of another one borrow its gesture; where the gesture would warn of the wrong thing there is none
  var POSE = { castnet: 'net', netfeint: 'net', barrelroll: 'barrels', slamfeint: 'slam', feintjoust: 'joust', macehunt: 'mace', boltsweep: 'lightning', gustbombs: 'gust', twister: 'gust', sandmines: 'bombs', doublestomp: 'stomp', columnfeint: 'stomp', rockfall: 'stomp', boulder: 'roll',
    cannonfire: 'cannon', chainshot: 'cannon', mortar: 'cannon', wallshot: 'cannon', powderkegs: 'molotov', coalmines: 'coal', steamcoal: 'steam', steamhunt: 'steam', steamwall: 'steam', quakeback: 'quake', bones: 'quake', echospores: 'echo', echosweep: 'echo', rustmines: 'spores',
    anchorfeint: 'anchors', spotlight: 'glare', crossfire: 'strafe', gunhunt: 'strafe', strafebombs: 'strafe', timebombs: 'bombs3', carronade: 'broadside', stormpulse: 'pulse', corebolt: 'storm', tailback: 'tailwhip', cheeserain: 'squeak', bitefeint: 'bite', squeakroll: 'squeak', exam: 'chalkcloud' };
  function draw(ctx, e, v) {
    var f = e && DRAW[e.type], V = V0, bx, W, cue, rec, a, k, old, base;
    if (!f || !ctx || !root.document) return false;
    begin(ctx, e, v); scale(ctx, v); if (++FNO % 400 === 0) sweep();
    v = v || {}; V.gdrop = v.gdrop || null; V.planeAt = v.planeAt || null; V.planes = num(v.planes, clamp(num(e.phases, 3) - num(e.phase, 1) + 1, 1, 3));
    V.wu = clamp(v.wu === undefined ? windup(e) : num(v.wu, 0), 0, 1); V.na = v.na === undefined ? nextId(e) : v.na; if (V.na && POSE.hasOwnProperty(V.na)) V.na = POSE[V.na]; V.stun = e.st === 'stun'; V.D = dmgOf(e); V.px = num(v.px, num(e.x, 0) - 11); V.py = num(v.py, num(e.y, 0));
    V.ph = num(e.phase, 1); V.intro = e.st === 'intro' ? clamp(num(e.tm, 0) / 2, 0, 1) : 0;
    W = isWeak(e); CTR = !!v.counter; cue = clamp(num(v.cue, 0), 0, 1); FL = e.flash > 0 ? 0.55 : 0; bx = BOX[e.type] || [0, 2, 4, 3];
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    a = ECHO ? 0 : (W || CTR ? 0.55 + 0.25 * sin(T * 12) : cue * (0.6 + 0.3 * sin(T * 22))); k = W || CTR ? CYAN : '#ffd23a';
    if (a > 0 && !W) glow(bx[0], bx[1], bx[2], bx[3], k, a * 0.4);      // dodge warning only; a dazed boss shows it in his pose and his weak spot
    if (V.intro > 0) glow(bx[0], bx[1], bx[2] * 1.1, bx[3] * 1.1, EMBER, V.intro * 0.7);
    base = ctx.getTransform ? ctx.getTransform() : null;
    if (memo && base && !ECHO) {                            // the light edge of the whole figure, noted last frame; in an opening it takes the accent colour
      old = memo.get(e); if (old && old.n) { old.all = a > 0; figRim(old, a > 0 && (!W || CTR) ? k : (RIMC[e.type] || '#ffdf9e'), a > 0 && (!W || CTR) ? min(0.9, a) : 0.85, e.type === 'automa' ? 0.022 : (a > 0 ? 0.035 : 0.05)); }
      rec = old || []; rec.n = 0; rec.base = base; REC = rec; memo.set(e, rec);
    }
    try { f(e, V); } catch (err) { if (!draw.err) { draw.err = err; if (root.console) root.console.warn('[bossArt]', e.type, err); } }
    REC = null; FL = 0; MIR = 1; ctx.restore(); ctx.globalAlpha = GA; ctx.globalCompositeOperation = 'source-over';
    return true;
  }
  // the painted flames for everybody else (ctx with y up, metres). Return false while the pictures are not there: then keep the old drawing.
  function ext(ctx, t, a, fn) { var ok, og = g, oga = GA, ot = T, om = MIR; if (!ctx || !root.document) return false; g = ctx; GA = num(ctx.globalAlpha, 1) * num(a, 1); T = num(t, 0); MIR = 1; FL = 0; ctx.save(); al(1); try { ok = !!fn(floor(T * FX2)); } catch (e) { ok = false; } ctx.restore(); g = og; GA = oga; T = ot; MIR = om; return ok; }
  RB.bossArt = {
    fire: function (ctx, x, y, w, h, t, seed, a) { return ext(ctx, t, a, function (q) { seed = floor(num(seed, 0)); return flTongue(x, y, w, h, posMod(q + seed * 7, 6), posMod(seed, 2)); }); },      // stands on (x, y); w = half width
    breath: function (ctx, x0, y0, x1, y1, w, t, seed, a) { return ext(ctx, t, a, function (q) { var l = sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)); q += floor(num(seed, 0)); ctx.translate(x0, y0); ctx.rotate(atan2(y1 - y0, x1 - x0) + PI); return flBlast(0, 0, l, w, posMod(q, 4), posMod(q, 2)); }); },      // from the muzzle (x0, y0) to (x1, y1); w = half width
    draw: draw,
    // things that fly, roll or lie about (js/enemies.js item): r = radius in metres. false while the picture is missing
    item: function (ctx, kind, x, y, r, rot, t) { return IT.hasOwnProperty(kind) && ext(ctx, t, 1, function () { if (!thing(kind, x, y, r, rot)) return false; itemLive(kind, x, y, r, num(rot, 0)); return true; }); },
    // a projectile p {kind, x, y, vx, vy, r, rot, trail, big, hue} in world metres; px, py = the bike, for the rope of a spear
    shot: function (ctx, p, t, px, py) { return !!p && ext(ctx, t, 1, function () { return shotArt(p, px, py); }); },
    // rust bat, paratrooper, tin gull: ctx where the old drawing had it (looking to +x); drop(x, y, max) = how far the wheel hangs down, optional
    helper: function (ctx, e, t, drop) { return !!e && ext(ctx, t, 1, function () { return helperArt(e, drop); }); },
    // an ordinary enemy: ctx where the old drawing had it (looking to +x); o = { px, py: the bike, tether: true while its spear is out, drop: as above }
    foe: function (ctx, e, t, o) { if (!e) return false; if (e.type === 'automa') return has(['au1', 'au2']) && draw(ctx, e, { t: t }); return ext(ctx, t, 1, function () { o = o || {}; return /^(pipistrello|gabbiano|paracadutista)$/.test(e.type) ? helperArt(e, o.drop) : foeArt(e, o.drop, o.px, o.py, o.tether); }); },
    // pictures of a kind for the preload; gang 0-3 or nothing for all
    foeIds: function (type, gang) { var ix = RB.artIndex || {}, r = type ? foeIds(type, gang) : /^(x|wl|it|h[bpg]|au)/; return r ? Object.keys(ix).filter(function (k) { return k.indexOf('boss/') === 0 && r.test(k.slice(5)); }) : []; },
    // the wind-up knight on his tin horse: e = the enemy (st idle | lunge | flat, spring 0..1, x, dir), ctx at his ground point, y up, looking to +x
    automa: function (ctx, e, t) { return draw(ctx, e && e.type === 'automa' ? e : Object.assign({}, e, { type: 'automa' }), { t: t }); },
    covers: function (type) { return !!DRAW[type]; },
    ball: function (ctx, b, v) { if (!ctx || !b || !b.ball || !root.document) return false; begin(ctx, b, v); scale(ctx, v); ctx.save(); ctx.lineCap = 'round'; wreckBall(b); ctx.restore(); return true; },
    biplane: function (ctx, x, y, s, idx, t, ghost, rot) { if (!ctx || !root.document || typeof plane !== 'function') return false; begin(ctx, null, { t: t }); scale(ctx, null); ctx.save(); ctx.lineCap = 'round'; plane(x, y, s, idx, ghost, rot, 0); ctx.restore(); return true; },
    // paint a boss once into a dummy canvas, so its sprites exist before the fight starts (call it when the level loads)
    warm: function (type, ppm, dpr) { var cv = mk(8, 8), c = cx2(cv), k = num(ppm, 40) * num(dpr, 1); if (!c || !DRAW[type]) return false; c.setTransform(k, 0, 0, -k, 0, 0); return draw(c, { type: type, boss: true, x: 0, y: 0, dir: -1, hp: 1, hpMax: 1, phase: 1, phases: 3, st: 'idle', tm: 1, seq: 0, hasStone: true, wheel: 0 }, { t: 0 }); },
    // behind the loading picture: every pose of the boss and the enemies of a stage once into a dummy canvas, then the coloured silhouettes of all parts (light edge, dodge
    // warning, opening, hit). They used to be cut out in the first second of the fight, at the first warning and at the first hit: up to 370 canvases. Returns small jobs.
    rehearse: function (def, ppm) {
      var jobs = [], cv, c, t = def && def.boss && (def.boss.type || def.boss), en = def && def.enemies || [], types = {}, k, D = { boss: {}, foe: {} }, bd, i;
      if (!root.document || !def) return jobs; for (k in sprites) if (sprites[k].art) delete sprites[k];      // the last stage's
      cv = mk(8, 8); c = cx2(cv); if (!c) return jobs; var ZOOM = [], km = num(ppm, 60); [0.4, 0.55, 0.7, 0.85, 1].forEach(function (q) { var a = km * q, b = a <= 40 ? 40 : a <= 60 ? 60 : a <= 84 ? 84 : a <= 112 ? 112 : 140; if (ZOOM.indexOf(b) < 0) ZOOM.push(b); });      // the few parts that are still drawn in code exist once per zoom step
      function pose(type, o, v) { ZOOM.forEach(function (z) { pose1(type, o, v, z - 1); }); }
      function pose1(type, o, v, k) { c.setTransform(k, 0, 0, -k, 0, 0); var e = { type: type, boss: type !== 'automa', x: 0, y: 0, dir: -1, hp: 1, hpMax: 1, phase: 1, phases: 3, st: 'idle', tm: 1, seq: 0, hasStone: true, wheel: 0, spring: 0.5, look: { gi: 0, hat: 0, phase: 0 } }, q; for (q in o) e[q] = o[q]; draw(c, e, v); }
      function tints(set, list) { Object.keys(set).forEach(function (n) { jobs.push(function () { if (set[n].art) list.forEach(function (l) { if (l === '#fff4dc') tinted(set[n], l); else { rimmed(set[n], l, 0); rimmed(set[n], l, 1); delete set[n].tint[l]; } }); }); }); }
      function seen(set, fn) { return function () { SEEN = set; try { fn(); } finally { SEEN = null; } }; }
      function later(set, list) { jobs.push(function () { var n = jobs.length; tints(set, list); jobs.splice(n).forEach(function (f) { f(); }); }); }
      t = t && !/^boss_/.test(t) && DRAW['boss_' + t] ? 'boss_' + t : t;
      if (t && DRAW[t]) {
        bd = RB.enemies && RB.enemies.info && RB.enemies.info(t) || {};
        for (i = 1; i <= num(bd.phases, 3); i++) (function (ph) {
          var at = bd.attacks && bd.attacks[ph - 1] || [], hp = 1 - (ph - 1) * 0.3;
          jobs.push(seen(D.boss, function () {
            pose(t, { phase: ph, phases: num(bd.phases, 3), hp: hp }, { t: 1 }); pose(t, { phase: ph, st: 'stun', hp: hp - 0.1 }, { t: 1 }); pose(t, { phase: ph, st: 'intro', hp: hp }, { t: 1 });
            at.concat(bd.sig ? [bd.sig] : []).forEach(function (id) { pose(t, { phase: ph, st: 'idle', hp: hp }, { t: 1, na: id, wu: 1 }); pose(t, { phase: ph, st: 'atk', hp: hp, atk: { id: id, t: 0.3 } }, { t: 1, na: id, wu: 0 }); });
          }));
        })(i);
        later(D.boss, [RIMC[t] || '#ffdf9e', '#ffd23a', ACC[t] || '#4fe9ff', '#fff4dc']);
      }
      en.forEach(function (e) { if (e && e.type) types[e.type] = 1; });
      if (types.automa) { D.automa = {}; jobs.push(seen(D.automa, function () { ['idle', 'lunge', 'flat'].forEach(function (st) { pose('automa', { st: st }, { t: 1 }); }); pose('automa', { flash: 0.1 }, { t: 1 }); })); later(D.automa, ['#ffdf9e', '#fff4dc']); }
      Object.keys(types).forEach(function (n) { if (n === 'automa' || !FOE[n] && !HID[n]) return; jobs.push(seen(D.foe, function () { for (var q = 0; q < 4; q++) for (var h = 0; h < 4; h++) { c.setTransform(km, 0, 0, -km, 0, 0); RB.bossArt.foe(c, { type: n, x: 0, y: 0, dir: 1, hp: h === 1 ? 0.2 : 1, hpMax: 1, st: 'idle', cd: 9, slot: q, lT: 0.3, flash: h ? 0 : 0.1, look: { gi: q, hat: [0, 1, 2, 4][h], phase: 0 } }, 1, {}); } })); });
      if (en.length) later(D.foe, ['#fff4dc']);
      return jobs;
    },
    clear: function () { sprites = {}; order = []; },
    // offline only (art-src/boss): paint with the dense brush at a fixed resolution and hand out every part that was baked
    offline: function (fn, ppm) { DENSE = fn || null; FSC = ppm || 0; sprites = {}; order = []; },
    parts: function () { return order.filter(function (k) { return sprites[k] && sprites[k].live; }).map(function (k) { var s = sprites[k], m = /m$/.test(k); MIR = m ? -1 : 1; var id = artId(k.split('|')[0]); MIR = 1; return { id: id, cv: s.cv, w: s.cv.width, h: s.cv.height, pivot: [-s.x * s.cv.width / s.w, s.y * s.cv.height / s.h] }; }); },
    // the pictures a boss needs; levels hand them to RB.paint.preload
    artIds: function (type) { var ix = RB.artIndex || {}, t = String(type || '').replace(/^boss_/, ''), p = { automa: /^au\d/, pescatore: /^pes/, rottame: /^rot/, cavaliere: /^cav/, tempesta: /^tem/, gigante: /^(gg|meg)/, corsaro: /^(cor|can|cab|pir)/, treno: /^tr/, elefante: /^el/, regina: /^reg/, gabbiere: /^gb/, gladiatori: /^(bip|pil)/, ammiraglio: /^(am|can|cab)/, basilisco: /^ba/, nonna3000: /^no/, orologiaio: /^or/, aaron: /^aa/, francesco: /^fr/ }[t], out = [], k, n; for (k in ix) { if (k.indexOf('boss/') !== 0) continue; n = k.slice(5); if (!type || p && p.test(n) || /^(gr|wh|wl|fl|fj|it)/.test(n) || t === 'regina' && /^hb/.test(n) || t === 'gabbiere' && /^hg/.test(n) || t === 'ammiraglio' && /^hp/.test(n)) out.push(k); } p = { aaron: 'world/morph_', francesco: 'world/exam_' }[t]; if (p) for (k in ix) if (k.indexOf(p) === 0) out.push(k); return out; }
  };
})();
