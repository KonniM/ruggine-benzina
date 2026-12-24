/* story-levels.js — RB.storyLevels: the "episodes", a short film scene before a level that also teaches what the
   level will ask (words of def.topic, pattern of def.grammar). Data: RB.storyEpisodes[levelId] (js/story-w1..w4.js),
   format: see STAGE.md of the story room. This file is the stage: character rigs with springy expressions, sets with
   parallax, props, reaction shots, word cards, choices with flags and bonds, the reply check and the closing facts card.
   - Plain IIFE, no DOM at load time; own <style>, own overlay and own frame loop while an episode runs.
   - API: has(id), play(defOrId, done, opts) → true if it takes over, playScene(scene, done, opts), playing(), skip(),
     preview(id, shot), validate(id), flag/setFlag/bond/addBond/test.
   - Rules of the house: nothing here costs HP; skipping only with the on-screen button, never with the keyboard. */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};
  RB.storyEpisodes = RB.storyEpisodes || {};
  var HAS_DOM = (typeof document !== 'undefined');
  var PI = Math.PI, TAU = PI * 2, H = 720;

  // =================================================================== helpers
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function back(t) { t = clamp(t, 0, 1); var s = 1.9; t -= 1; return t * t * ((s + 1) * t + s) + 1; }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function log(e) { if (root.console && root.console.error) root.console.error('[episode]', e); }
  function settings() { return (RB.save && RB.save.settings) || {}; }
  var mute = false;                                              // true while a silent film session draws
  function sfx(n) { if (mute) return; try { if (n && RB.audio && RB.audio.sfx) RB.audio.sfx(n); } catch (e) { } }
  function cue(n) { if (mute) return; try { if (n && RB.audio && RB.audio.cue) RB.audio.cue(n); } catch (e) { } }
  function calm() {
    var s = settings();
    if (s.reducedMotion || s.lowFx || s.reducedEffects) return true;
    try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  // ---- texts
  function lang() { var l = settings().learn; return (l === 'de' || l === 'es') ? l : 'it'; }
  function pick(o) { return (o && o.L) ? (o.L[lang()] || o.L.it) : o; }
  function T(o) {
    o = pick(o);
    if (o == null) return { main: '', help: '', mainLang: 'it', helpLang: 'de' };
    if (typeof o === 'string') return { main: o, help: '', mainLang: 'it', helpLang: 'de' };
    var l = lang();
    if (l === 'de') return { main: o.de || o.it || '', help: o.it || '', mainLang: o.de ? 'de' : 'it', helpLang: 'it' };
    if (l === 'es') return { main: o.es || o.it || '', help: o.de || '', mainLang: o.es ? 'es' : 'it', helpLang: 'de' };
    return { main: o.it || o.de || '', help: o.de || '', mainLang: 'it', helpLang: 'de' };
  }
  function L3(it, de, es) { return { it: it, de: de, es: es }; }
  function plain(s) { return String(s || '').replace(/\*/g, ''); }
  function mark(s) { return esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>'); }
  // first n visible characters of a marked text as HTML (typewriter; the markers never flash up)
  function markCut(s, n) {
    var out = '', open = false, k = 0;
    for (var i = 0; i < s.length && k < n; i++) {
      if (s[i] === '*') { out += open ? '</em>' : '<em>'; open = !open; continue; }
      out += esc(s[i]); k++;
    }
    return out + (open ? '</em>' : '');
  }
  function helpOn() { return settings().german !== 'hide'; }
  // v: {who, ep} = a line of the story, spoken by somebody (it may have a recording, js/voice.js); without v always the neutral voice
  function speak(o, force, cb, v) {
    var p = T(o), it = RB.italian;
    if (!p.main || !it || !it.speak) return false;
    if (!force && settings().tts === false) return false;
    var s = settings(), old = s.tts, ok = false;
    if (force) s.tts = true;
    try { ok = it.speak(plain(p.main), 0.95, { lang: p.mainLang, prio: force ? 3 : 2, onend: cb, onfail: cb, who: v ? v.who : undefined, ep: v ? v.ep : undefined }); } catch (e) { log(e); }
    if (force) s.tts = old;
    return !!ok;
  }
  // seconds a line needs because of its recording, 0 without one
  function voiceDur(o, who, ep) { var p = o && T(o); if (!p || !p.main || !RB.voice) return 0; var s = RB.voice.length(plain(p.main), p.mainLang, { who: who || null, ep: ep }); return s ? s + 0.35 : 0; }
  // loads the recordings of the next lines, from shot i on. → a promise for the first one, or null
  function voiceAhead(steps, i, ep) {
    if (!RB.voice || mute) return null; var l = [], lg = 'it';
    for (; i < steps.length && l.length < 4; i++) { var q = steps[i]; if (!q || SIDE[q.type]) continue; [[q.line, q.who], [q.line2, q.who2]].forEach(function (x) { if (x[0]) { var p = T(x[0]); lg = p.mainLang; l.push({ text: plain(p.main), who: x[1] || null }); } }); }
    return l.length ? RB.voice.ahead(l, lg, ep, 3) : null;
  }
  function hush() { if (mute) return; try { if (RB.italian && RB.italian.stopSpeak) RB.italian.stopSpeak(); } catch (e) { } }

  // ---- colours & canvas
  function rgbOf(hex) {
    if (hex.charAt(0) !== '#') return [128, 128, 128];
    if (hex.length === 4) hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
    var n = parseInt(hex.slice(1, 7), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  var shadeCache = {};
  function shade(hex, k) {
    var key = hex + k; if (shadeCache[key]) return shadeCache[key];
    var c = rgbOf(hex), t = k < 0 ? 0 : 255, a = Math.abs(k);
    var r = '#' + c.map(function (v) { return ('0' + Math.round(lerp(v, t, a)).toString(16)).slice(-2); }).join('');
    return (shadeCache[key] = r);
  }
  function mix(a, b, t) { var x = rgbOf(a), y = rgbOf(b); return '#' + x.map(function (v, i) { return ('0' + Math.round(lerp(v, y[i], t)).toString(16)).slice(-2); }).join(''); }
  function rgba(hex, a) { var c = rgbOf(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }
  function mkCanvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function rect(c, x, y, w, h, f) { c.fillStyle = f; c.fillRect(x, y, w, h); }
  function disc(c, x, y, r, f) { c.fillStyle = f; c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, TAU); c.fill(); }
  function oval(c, x, y, rx, ry, f, rot) { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); c.fill(); }
  function line(c, x0, y0, x1, y1, col, w) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function poly(c, p, f) { c.fillStyle = f; c.beginPath(); c.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); }
  function rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function box(c, x, y, w, h, r, f, s, lw) { rr(c, x, y, w, h, r); c.fillStyle = f; c.fill(); if (s) { c.strokeStyle = s; c.lineWidth = lw || 2; c.stroke(); } }
  function lg(c, x0, y0, x1, y1, st) { var g = c.createLinearGradient(x0, y0, x1, y1); for (var i = 0; i < st.length; i += 2) g.addColorStop(st[i], st[i + 1]); return g; }
  function rg(c, x, y, r0, r1, st) { var g = c.createRadialGradient(x, y, r0, x, y, r1); for (var i = 0; i < st.length; i += 2) g.addColorStop(st[i], st[i + 1]); return g; }
  function glow(c, x, y, r, col, a) { c.fillStyle = rg(c, x, y, 0, r, [0, rgba(col, a), 0.35, rgba(col, a * 0.45), 1, rgba(col, 0)]); c.fillRect(x - r, y - r, r * 2, r * 2); }

  // =================================================================== expressions
  // every value is a target of a damped spring, so faces overshoot a little and settle (follow-through)
  // browY up+ | browIn inner end up+ (sad) / down- (angry) | browAs one brow higher | lid 1 = normal, 0 = shut | low lower lid
  // pup pupil size | mc mouth corners -1..1 | mo open | mw width | mt teeth | mx skew | tilt rad | hy head down+ | hx forward | sq squash
  var E0 = { browY: 0, browIn: 0, browAs: 0, lid: 0.95, lidR: 0, low: 0, pup: 1, mc: 0.12, mo: 0, mw: 1, mt: 0, mx: 0, tilt: 0, hy: 0, hx: 0, sq: 0, blush: 0, tear: 0, sweat: 0, gx: 0, gy: 0, sh: 0, hearts: 0, pale: 0, tongue: 0 };
  var EKEYS = Object.keys(E0);
  var EXPR = {
    neutral: {},
    happy: { browY: 5, lid: 0.92, low: 0.42, mc: 0.95, mw: 1.18, mo: 0.16, mt: 0.9, tilt: 0.05, hy: -3, blush: 0.2 },
    laugh: { browY: 7, browIn: 3, lid: 0.42, low: 0.62, mc: 1, mw: 1.35, mo: 0.95, mt: 1, tilt: -0.13, hy: -9, blush: 0.3, sq: -0.05, tongue: 1 },
    worried: { browY: 7, browIn: 10, lid: 1.05, pup: 0.85, mc: -0.5, mw: 0.78, mo: 0.06, tilt: -0.05, hy: 3, sh: 0.3 },
    shocked: { browY: 20, browIn: 3, lid: 1.42, low: -0.2, pup: 0.45, mc: -0.12, mw: 0.62, mo: 1, tilt: 0.02, hy: -10, hx: -8, sq: -0.13, sh: 0.55, pale: 0.35 },
    scared: { browY: 13, browIn: 13, lid: 1.32, pup: 0.4, mc: -0.75, mw: 1.12, mo: 0.35, mt: 1, tilt: -0.07, hy: 5, hx: -10, sq: 0.05, sh: 0.95, pale: 0.5 },
    angry: { browY: -8, browIn: -15, lid: 0.74, low: 0.3, pup: 0.8, mc: -0.85, mw: 1.08, mo: 0.26, mt: 1, hy: 5, hx: 9, sq: 0.05, sh: 0.6, blush: 0.16 },
    sad: { browY: 4, browIn: 14, lid: 0.7, low: 0.1, pup: 1.18, mc: -0.8, mw: 0.8, mo: 0, tilt: 0.1, hy: 11, gy: 0.45, sh: -0.6 },
    cry: { browY: 6, browIn: 16, lid: 0.42, low: 0.5, pup: 1.2, mc: -1, mw: 1.02, mo: 0.5, mt: 0.6, tilt: -0.09, hy: 9, tear: 1, blush: 0.24, sh: 0.4 },
    sly: { browY: -2, browIn: -7, browAs: 13, lid: 0.55, low: 0.35, mc: 0.7, mw: 1.0, mx: 0.95, tilt: 0.12, hx: 4, gx: 0.3 },
    tired: { browY: -2, browIn: 6, lid: 0.36, low: 0.12, mc: -0.32, mw: 0.85, mo: 0.05, tilt: 0.14, hy: 13, sh: -0.9 },
    determined: { browY: -7, browIn: -11, lid: 0.8, low: 0.28, pup: 0.92, mc: 0.18, mw: 0.95, mx: 0.25, hy: 1, hx: 6, sh: 0.15 },
    love: { browY: 5, browIn: 7, lid: 0.76, low: 0.26, pup: 1.32, mc: 0.66, mw: 0.92, mx: 0.3, mo: 0.05, tilt: 0.14, hy: -2, blush: 0.4 },
    thinking: { browY: 3, browIn: -3, browAs: 10, lid: 0.8, mc: -0.15, mw: 0.66, mx: -0.6, tilt: -0.12, gx: 0.55, gy: -0.7 },
    proud: { browY: 6, lid: 0.45, low: 0.35, mc: 0.75, mw: 1.0, tilt: -0.06, hy: -10, blush: 0.12 },
    disgust: { browY: -5, browIn: -6, browAs: -8, lid: 0.55, low: 0.5, mc: -0.8, mw: 0.95, mx: -0.7, mo: 0.22, tongue: 1, tilt: -0.12, hx: -8, pale: 0.3 },
    deadpan: { browY: -1, browIn: 0, lid: 0.56, low: 0.02, pup: 0.9, mc: 0, mw: 0.82, mo: 0 },
    confused: { browY: 4, browIn: 3, browAs: 15, lid: 1.05, lidR: -0.25, pup: 0.88, mc: -0.3, mw: 0.7, mx: 0.6, mo: 0.08, tilt: 0.2 },
    wink: { browY: 5, browAs: 6, lid: 0.95, lidR: -1, low: 0.35, mc: 0.95, mw: 1.12, mo: 0.2, mt: 1, mx: 0.4, tilt: 0.12, blush: 0.16 },
    pain: { browY: -7, browIn: -9, lid: 0.03, lidR: 0.34, low: 0.7, mc: -0.7, mw: 1.2, mo: 0.38, mt: 1, tilt: -0.14, hy: 7, sq: 0.07, sh: 0.7 }
  };

  // =================================================================== poses: hand targets relative to the shoulder (arm ≈ 118 long)
  // [x outwards, y down, hand shape, 0 behind the body · 1 in front · 2 in front of the face]
  var POSE = {
    lie: { l: [-58, 64, 'rest', 1], r: [-54, 78, 'rest', 1], lie: 1 },
    sit: { l: [-24, 90, 'rest', 2], r: [-24, 90, 'rest', 2], sit: 1 },
    idle: { l: [16, 108, 'rest', 0], r: [16, 108, 'rest', 0] },
    point: { l: [14, 106, 'rest', 0], r: [104, -14, 'point', 1] },
    wave: { l: [14, 106, 'rest', 0], r: [58, -88, 'open', 1], wave: 1 },
    crossed: { l: [-66, 50, 'rest', 1], r: [-62, 62, 'rest', 1] },
    hips: { l: [2, 92, 'fist', 0], r: [2, 92, 'fist', 0], out: 1 },
    hold: { l: [-30, 62, 'cup', 1], r: [-30, 62, 'cup', 1] },
    up: { l: [44, -96, 'open', 1], r: [44, -96, 'open', 1], bounce: 1 },
    think: { l: [-52, 66, 'rest', 1], r: [-34, -18, 'fist', 1] },
    facepalm: { l: [14, 106, 'rest', 0], r: [-42, -76, 'open', 2] },
    pray: { l: [-41, 34, 'open', 1], r: [-41, 34, 'open', 1] },
    shrug: { l: [66, 34, 'open', 1], r: [66, 34, 'open', 1], sh: 1 },
    fist: { l: [14, 104, 'fist', 0], r: [34, -34, 'fist', 1], pump: 1 },
    phone: { l: [14, 106, 'rest', 0], r: [6, -62, 'phone', 1] },
    wrench: { l: [10, 96, 'fist', 0], r: [48, 14, 'wrench', 1] },
    spoon: { l: [2, 92, 'fist', 0], r: [54, -16, 'spoon', 1] },
    salute: { l: [14, 106, 'rest', 0], r: [-8, -88, 'open', 2] },
    heart: { l: [14, 106, 'rest', 0], r: [-46, 44, 'open', 1] },
    reach: { l: [92, 16, 'open', 1], r: [96, 8, 'open', 1] },
    mug: { l: [14, 106, 'rest', 0], r: [-26, 34, 'mug', 1], work: 0.4 },
    stir: { l: [-34, 74, 'bowl', 1], r: [-30, 36, 'stick', 1], work: 1 },
    fix: { l: [-36, 62, 'part', 1], r: [-20, 42, 'wrench', 1], work: 0.8 },
    wipe: { l: [-36, 56, 'goggles', 1], r: [-30, 46, 'rag', 1], work: 1 },
    rag: { l: [-34, 60, 'rag', 1], r: [-34, 54, 'fist', 1], work: 0.8 },
    strap: { l: [12, 104, 'rest', 0], r: [-30, 14, 'fist', 1], work: 0.25 },
    letter: { l: [-28, 56, 'cup', 1], r: [-24, 46, 'paper', 1], work: 0.2 },
    behind: { l: [-14, 88, 'none', 0], r: [-14, 88, 'none', 0] },
    scared: { l: [-20, -22, 'open', 2], r: [-20, -22, 'open', 2], tremble: 1 }
  };

  // =================================================================== the cast
  var CAST = {
    rider: { name: L3('TU', 'DU', 'TÚ'), col: '#ffb25a', skin: '#e0ae7e', hair: '#4a2f1e', hairStyle: 'short', hat: 'helmet', glasses: 'goggles', outfit: 'coat', top: '#7a5a38', bottom: '#2f3d4d', accent: '#c8372d', scarf: 1, build: 0.98, tall: 1, age: 0.2 },
    nonna: { name: L3('NONNA CARMELA', 'NONNA CARMELA', 'NONNA CARMELA'), col: '#ffd27a', skin: '#e6b893', hair: '#e2ddd5', hairStyle: 'bun', glasses: 'round', outfit: 'apron', top: '#6a4478', bottom: '#533562', accent: '#f4ecda', build: 1.16, tall: 0.82, age: 0.95, fem: 1, lash: 1, ear: '#f6c35b' },
    guze: { name: L3('ĠUŻÈ', 'ĠUŻÈ', 'ĠUŻÈ'), col: '#7df9ff', skin: '#c98d63', hair: '#8d8780', hairStyle: 'short', beard: 'moustache', hat: 'cap', hatCol: '#34607f', outfit: 'overalls', top: '#3f6f8f', bottom: '#34607f', accent: '#e59a2f', build: 1.28, tall: 1.02, age: 0.7, grease: 1 },
    corsaro: { name: L3('CORSARO', 'KORSAR', 'CORSARIO'), col: '#ff7a4a', skin: '#b98560', hair: '#2a211d', hairStyle: 'long', beard: 'stubble', hat: 'bandana', glasses: 'patch', outfit: 'armor', top: '#5a4238', bottom: '#332a28', accent: '#b4542a', build: 1.16, tall: 1.08, age: 0.4, scar: 1 },
    pescatore: { name: L3('IL PESCATORE PAZZO', 'DER VERRÜCKTE FISCHER', 'EL PESCADOR LOCO'), col: '#6fd0ff', skin: '#c88f62', hair: '#d8d2c4', hairStyle: 'curly', beard: 'full', hat: 'straw', outfit: 'stripes', top: '#e9e2cf', bottom: '#29506b', accent: '#e2a72e', build: 1.12, tall: 1, age: 0.7 },
    rottame: { name: L3('IL RE DEI ROTTAMI', 'DER SCHROTTKÖNIG', 'EL REY DE LA CHATARRA'), col: '#e8b04a', skin: '#b87f58', hair: '#3a2c22', hairStyle: 'bald', beard: 'full', hat: 'crown', outfit: 'armor', top: '#6d4a2c', bottom: '#3a2e26', accent: '#d99a2b', build: 1.4, tall: 1.08, age: 0.55, metal: 1 },
    cavaliere: { name: L3('IL CAVALIERE NERO', 'DER SCHWARZE RITTER', 'EL CABALLERO NEGRO'), col: '#c9d3e6', skin: '#caa184', hair: '#1c1a1e', hairStyle: 'long', beard: 'goatee', hat: 'knight', outfit: 'armor', top: '#2c3038', bottom: '#1f2228', accent: '#a11d22', build: 1.22, tall: 1.16, age: 0.4 },
    strega: { name: L3('LA STREGA DELLA TEMPESTA', 'DIE STURMHEXE', 'LA BRUJA DE LA TORMENTA'), col: '#b9a2ff', skin: '#bfb1b4', hair: '#efe9ff', hairStyle: 'long', hat: 'hood', outfit: 'robe', top: '#3d3560', bottom: '#2a2546', accent: '#8d7bff', build: 0.86, tall: 1.05, age: 0.7, fem: 1, lash: 1, glow: '#b59bff' },
    gigante: { name: L3('IL GIGANTE', 'DER RIESE', 'EL GIGANTE'), col: '#d9c9a0', skin: '#b9a888', hair: '#7d8a55', hairStyle: 'curly', beard: 'full', outfit: 'robe', top: '#8d7d60', bottom: '#6d5f48', accent: '#7d8a55', build: 1.5, tall: 1.3, age: 0.8, stone: 1 },
    corsaro_grande: { name: L3('IL GRANDE CORSARO', 'DER GROSSE KORSAR', 'EL GRAN CORSARIO'), col: '#ff5a3a', skin: '#a9704c', hair: '#6d1f14', hairStyle: 'long', beard: 'full', hat: 'captain', glasses: 'patch', outfit: 'coat', top: '#5c1a16', bottom: '#241b1c', accent: '#d9a13a', build: 1.36, tall: 1.18, age: 0.5, scar: 1 },
    treno: { name: L3('IL MACCHINISTA FANTASMA', 'DER GEISTER-LOKFÜHRER', 'EL MAQUINISTA FANTASMA'), col: '#9affd8', skin: '#a9c9bd', hair: '#dfeee8', hairStyle: 'short', beard: 'moustache', hat: 'cap', outfit: 'uniform', top: '#26323c', bottom: '#1c252c', accent: '#d9a13a', build: 1.05, tall: 1.1, age: 0.8, glow: '#8affd0' },
    elefante: { name: L3('L\'ELEFANTE DI FERRO', 'DER EISENELEFANT', 'EL ELEFANTE DE HIERRO'), col: '#d8b28a', skin: '#8b8178', hair: '#5a524c', hairStyle: 'bald', outfit: 'armor', top: '#6a5b4e', bottom: '#4b4038', accent: '#c4703a', build: 1.5, tall: 1.2, age: 0.7, trunk: 1, metal: 1, glow: '#ffb14a' },
    regina: { name: L3('LA REGINA DELLA RUGGINE', 'DIE ROSTKÖNIGIN', 'LA REINA DEL ÓXIDO'), col: '#ff8a4a', skin: '#c99a80', hair: '#8a2f14', hairStyle: 'long', hat: 'crown', outfit: 'dress', top: '#7a2c16', bottom: '#4d1b10', accent: '#e39a3a', build: 0.92, tall: 1.14, age: 0.45, fem: 1, lash: 1, metal: 1, glow: '#ff9a3a' },
    gabbiere: { name: L3('IL GABBIERE', 'DER AUSGUCK', 'EL VIGÍA'), col: '#8fd8ff', skin: '#d3a27c', hair: '#c9772f', hairStyle: 'spiky', beard: 'goatee', glasses: 'monocle', outfit: 'stripes', top: '#e6e0d2', bottom: '#3b4b60', accent: '#c4442e', build: 0.84, tall: 1.12, age: 0.35 },
    ammiraglio: { gloves: '#efe6d2', bareHand: 'l', name: L3('L\'AMMIRAGLIO', 'DER ADMIRAL', 'EL ALMIRANTE'), col: '#ffd45a', skin: '#c99f82', hair: '#d8d8d8', hairStyle: 'short', beard: 'full', hat: 'captain', outfit: 'uniform', top: '#22314f', bottom: '#1a2338', accent: '#e2b341', build: 1.22, tall: 1.16, age: 0.75, metal: 1, glow: '#ff5a3a' },
    orologiaio: { name: L3('L\'OROLOGIAIO', 'DER UHRMACHER', 'EL RELOJERO'), col: '#d7b0ff', skin: '#d8c3b4', hair: '#1c1720', hairStyle: 'short', beard: 'goatee', hat: 'tophat', glasses: 'monocle', outfit: 'coat', top: '#33203f', bottom: '#1d1526', accent: '#d9a441', build: 0.8, tall: 1.2, age: 0.55, clockEye: 1 },
    marinaia: { name: L3('LA MARINAIA', 'DIE MATROSIN', 'LA MARINERA'), col: '#9ae6c8', skin: '#a86f4a', hair: '#231a1a', hairStyle: 'braid', hat: 'bandana', outfit: 'stripes', top: '#efe8d8', bottom: '#34495c', accent: '#2f8f7a', build: 0.92, tall: 1, age: 0.25, fem: 1, lash: 1 },
    bambina: { name: L3('LA BAMBINA', 'DAS MÄDCHEN', 'LA NIÑA'), col: '#ffb7d0', skin: '#d9a077', hair: '#2f1d16', hairStyle: 'ponytail', outfit: 'dress', top: '#e0a52e', bottom: '#c8851f', accent: '#ffffff', build: 0.84, tall: 0.62, age: 0, fem: 1, lash: 1 },
    ragazzo: { name: L3('IL RAGAZZO', 'DER JUNGE', 'EL CHICO'), col: '#a8e07a', skin: '#c68b60', hair: '#1f1714', hairStyle: 'curly', outfit: 'shirt', top: '#4c8a4a', bottom: '#38404c', accent: '#f2e7c9', build: 0.82, tall: 0.88, age: 0.08 },
    professore: { name: L3('IL PROFESSORE', 'DER PROFESSOR', 'EL PROFESOR'), col: '#c9e2ff', skin: '#e2b999', hair: '#bdb7ae', hairStyle: 'spiky', beard: 'full', glasses: 'round', outfit: 'coat', top: '#8a7350', bottom: '#4a4034', accent: '#6d2f2f', build: 0.94, tall: 1.02, age: 0.85 },
    pescivendola: { name: L3('LA PESCIVENDOLA', 'DIE FISCHFRAU', 'LA PESCADERA'), col: '#8fe3ff', skin: '#cc9468', hair: '#7a2f1c', hairStyle: 'curly', hat: 'headscarf', outfit: 'apron', top: '#2f7f8c', bottom: '#245f69', accent: '#eef3ee', build: 1.22, tall: 0.98, age: 0.5, fem: 1, lash: 1 },
    poliziotto: { name: L3('IL POLIZIOTTO', 'DER POLIZIST', 'EL POLICÍA'), col: '#9db8ff', skin: '#d5a47d', hair: '#33261d', hairStyle: 'short', beard: 'moustache', hat: 'captain', outfit: 'uniform', top: '#28406e', bottom: '#1f2c48', accent: '#e8e8e8', build: 1.05, tall: 1.06, age: 0.45 },
    cavaliere_vecchio: { name: L3('IL VECCHIO CAVALIERE', 'DER ALTE RITTER', 'EL VIEJO CABALLERO'), col: '#dfe6ee', skin: '#dcb596', hair: '#eeeeea', hairStyle: 'long', beard: 'full', outfit: 'armor', top: '#8f98a3', bottom: '#5b626c', accent: '#8d1f24', build: 1.04, tall: 1.06, age: 0.95 },
    gatto: { name: L3('IL GATTO', 'DIE KATZE', 'EL GATO'), col: '#ffc48a', rig: 'cat', skin: '#d98a3d', accent: '#fff1da', tall: 0.4, build: 1, age: 0 },
    radio: { name: L3('RADIO', 'RADIO', 'RADIO'), col: '#9cff9a', rig: 'radio', skin: '#8a4a2a', accent: '#f0d9a4', tall: 0.42, build: 1, age: 0 }
  };
  // the shared presets of the bible (section 4); an episode may still bring its own cast entry
  [['mila', 'ragazzo', { name: L3('MILA', 'MILA', 'MILA'), col: '#ffd84a', hairStyle: 'ponytail', outfit: 'coat', top: '#f2c230', accent: '#7a4a28', age: 0.25, fem: 1, lash: 1, tall: 0.97 }],
    ['melita', 'nonna', { name: L3('PROF.SSA MELITA', 'FRAU PROFESSOR MELITA', 'PROFESORA MELITA'), col: '#bfe0c8', hair: '#8d8f94', outfit: 'dress', top: '#3f5a4c', bottom: '#2f463a', accent: '#d8c79a', build: 0.8, tall: 1.1, age: 0.75 }],
    ['capitano', 'corsaro_grande', { name: L3('IL CAPITANO', 'DER KAPITÄN', 'EL CAPITÁN'), col: '#9cc6ff', outfit: 'uniform', top: '#27405e' }],
    ['frutt', 'pescatore', { name: L3('IL FRUTTIVENDOLO', 'DER OBSTHÄNDLER', 'EL FRUTERO'), col: '#a8dc7a', outfit: 'apron', top: '#4f8a3c', bottom: '#5a4630', accent: '#e8dcc0' }],
    ['francesco', 'professore', { name: L3('FRANCESCO', 'FRANCESCO', 'FRANCESCO'), col: '#ff9c8a', hair: '#2a211d', hairStyle: 'curly', top: '#7a5534', beard: 'stubble', age: 0.35 }],
    ['aaron', 'poliziotto', { name: L3('AARON', 'AARON', 'AARON'), col: '#f0ec5a', hat: 'cap', hair: '#9a9a9a', top: '#e6e23a', accent: '#d9dfe2' }],
    ['cameriere', 'ragazzo', { name: L3('IL BARISTA', 'DER BARISTA', 'EL CAMARERO'), col: '#d8b48a', outfit: 'apron', top: '#e8dfca', bottom: '#3a2c28', age: 0.2, tall: 1, hat: 'none' }],
    ['faro', 'gabbiere', { name: L3('IL GUARDIANO DEL FARO', 'DER LEUCHTTURMWÄRTER', 'EL FARERO'), hat: 'cap', glasses: null }],
    ['madre', 'nonna', { name: L3('LA DONNA DI BIRGU', 'DIE FRAU VON BIRGU', 'LA MUJER DE BIRGU'), col: '#ffc0a0', hat: 'headscarf', hair: '#3a2a24', glasses: null, age: 0.45, top: '#7b3b2a', bottom: '#4d2a22', build: 0.96, tall: 0.96 }],
    ['gan', 'ragazzo', { name: L3('IL BAMBINO', 'DER JUNGE', 'EL NIÑO'), col: '#d7b0ff', tall: 0.65, age: 0, hat: 'cap', top: '#8a7a5a' }]].forEach(function (q) { var r = {}, k; for (k in CAST[q[1]]) r[k] = CAST[q[1]][k]; for (k in q[2]) r[k] = q[2][k]; CAST[q[0]] = r; });
  // what the hands do when nobody says it (never on or after a strong feeling)
  var HANDS = { rider: ['idle', 'strap', 'idle'], nonna: ['stir', 'rag'], guze: ['fix', 'rag'], corsaro: ['crossed', 'hips'], pescivendola: ['rag', 'hips'], melita: ['behind', 'idle'], professore: ['behind', 'idle'], francesco: ['behind', 'idle'], poliziotto: ['hips', 'behind'], aaron: ['hips', 'behind'], frutt: ['rag', 'idle'], faro: ['idle'], capitano: ['behind'], ammiraglio: ['behind'], orologiaio: ['behind'], cavaliere: ['hips'], marinaia: ['rag', 'crossed'], madre: ['rag'] };

  Object.keys(CAST).forEach(function (k) { CAST[k].id = k; });
  // more words for the faces of js/face.js; the simple head uses the nearest old one
  (function (m) { for (var k in m) if (!EXPR[k]) EXPR[k] = EXPR[m[k]]; })({ guilt: 'sad', listen: 'neutral', warm: 'happy', care: 'worried', doubt: 'thinking', fun: 'happy', alarm: 'shocked', surprised: 'shocked', pain: 'cry' });
  // one look per person: js/face.js has the last word on face, hair, hat and colours, the table here fills the gaps
  var looks = {}, looksOf = null;
  function person(id) {
    var F = RB.face && RB.face.CAST, m = CAST[id], k, o; if (!F || !F[id]) return m || null;
    if (looksOf !== F) { looks = {}; looksOf = F; } if (looks[id]) return looks[id];
    o = {}; ['name', 'col', 'rig', 'top', 'bottom', 'outfit', 'accent', 'build', 'tall', 'grease', 'scarf', 'skin', 'gloves', 'bareHand'].forEach(function (n) { var b = m || CAST.ragazzo; if (b[n] != null && (m || n !== 'name')) o[n] = b[n]; });
    for (k in F[id]) if (!((k === 'name' || k === 'col') && m)) o[k] = F[id][k] === 'none' ? null : F[id][k]; return (looks[id] = o);
  }
  function castOf(ep, id) {
    var c = ep && ep.cast && ep.cast[id];
    if (!c) return person(id);
    var b = person(c.base || id) || CAST.ragazzo, o = {}, k;
    for (k in b) o[k] = b[k];
    for (k in c) o[k] = c[k] === 'none' ? null : c[k];
    o.id = id;
    return o;
  }
  // =================================================================== the shared camera (w4/SHOTS.md): one shot in, plain numbers out. Pure, no canvas, no state.
  // norm(shot) → {size, frame, angle, focus, rack, move, dir}. at(n, t, dur, {reduced, tone}) → where the camera is at second t:
  //   z = scale of the figures, bz = extra scale of the background, x / y = shift (1 = one parallax unit), rot, turn = figure turns (-1..1),
  //   near / far = blur 0..1 of figures / background, horizon = shift of the ground line as a share of the height (+ = lower), smear 0..1, soft 0..1
  var CAM = (function () {
    var SIZE = { ews: 0.11, ws: 0.27, fs: 0.84, mws: 1.02, cowboy: 1.14, ms: 1.26, mcu: 1.5, cu: 1.72, ecu: 3.7 };      // height of a grown person as a share of the picture height
    var BY_TYPE = { wide: 'ws', medium: 'ms', two: 'mcu', over: 'mcu', split: 'mcu', close: 'cu', reaction: 'cu', insert: 'ecu', pov: 'mws' };
    var FRAME = { two: 'two', over: 'ots', pov: 'pov', insert: 'insert' };
    var MOVE = { push: 'push', pull: 'pull', left: 'pan', right: 'pan', up: 'tiltup', down: 'tiltdown', still: 'static', crash: 'zoom', tilt: 'push', hand: 'hand' };
    function cl(v, a, b) { return v < a ? a : v > b ? b : v; }
    function es(u) { u = cl(u, 0, 1); return u * u * (3 - 2 * u); }
    function norm(sh) {
      var t = sh.type || '', o = {}, c = sh.cam;
      o.size = SIZE[sh.size] ? sh.size : (sh.colossus && t === 'wide' ? 'ews' : (BY_TYPE[t] || 'ms'));
      o.frame = sh.frame || FRAME[t] || 'single';
      o.angle = sh.angle || (c === 'tilt' ? 'dutch' : 'eye');
      var f = sh.focus; o.rack = f && f.rack || null; o.focus = o.rack ? 'rack' : (f || (/^(ews|ws|fs|mws|cowboy)$/.test(o.size) || o.frame === 'pov' ? 'deep' : 'shallow'));
      o.move = sh.move || MOVE[c] || (t === 'wide' || (!t && /^(ews|ws)$/.test(o.size)) ? 'pull' : 'push');
      o.dir = sh.dir === 'left' || (!sh.dir && c === 'left') ? -1 : 1; return o;
    }
    function at(n, t, dur, o) {
      o = o || {}; var u = cl(t / Math.max(0.1, dur), 0, 1), e = es(u), r = { z: 1, bz: 1, x: 0, y: 0, rot: 0, turn: 0, near: 0, far: 0, horizon: 0, smear: 0, soft: 0 }, big = n.size === 'ews' || n.size === 'ws' ? 0.6 : 1, m = n.move, d = n.dir;
      if (o.reduced) m = 'static';
      if (m === 'push') r.z = 1 + 0.075 * e; else if (m === 'pull') r.z = 1.085 - 0.085 * e;
      else if (m === 'pan') r.x = d * (e - 0.5) * 1.1;
      else if (m === 'tiltup') r.y = (1 - e) * -1.5; else if (m === 'tiltdown') r.y = (1 - e) * 1.5;
      else if (m === 'whip') { var w = cl((t - (dur - 0.24)) / 0.24, 0, 1); r.x = d * w * w * 5; r.smear = w; r.z = 1 + 0.03 * e; }
      else if (m === 'track') { r.x = d * (t * 0.85 - dur * 0.42); r.y = Math.sin(t * 7.1) * 0.02; }
      else if (m === 'crab') r.x = d * (e - 0.5) * 2.2;
      else if (m === 'arc') { r.x = d * (e - 0.5) * 1.7; r.turn = d * (0.5 - e) * 1.5; r.bz = 1.06; }
      else if (m === 'crane') { r.y = (1 - e) * 1.25; r.z = 1.14 - 0.14 * e; }
      else if (m === 'drone') { r.z = 1 + 0.16 * e; r.bz = 1 + 0.05 * e; r.y = (0.5 - e) * 0.6; r.x = d * (e - 0.5) * 0.5; }
      else if (m === 'hand') { r.x = Math.sin(t * 1.9) * 0.05 + Math.sin(t * 4.7) * 0.02; r.y = Math.sin(t * 2.7) * 0.06; r.rot = Math.sin(t * 1.3) * 0.007; r.z = 1.035; }
      else if (m === 'zoom') { var k = cl((t - 0.25) / 0.2, 0, 1), s = 1.70158, q = k - 1; r.z = 1 + 0.42 * (k <= 0 ? 0 : q * q * ((s + 1) * q + s) + 1); }
      else if (m === 'dollyzoom') { r.z = 1.02; r.bz = 1 + 0.42 * e; }
      r.z = 1 + (r.z - 1) * (m === 'zoom' || m === 'crane' || m === 'drone' ? 1 : big * 0.4 + 0.6);
      if (n.angle === 'dutch') { r.rot += 0.075 * d; r.z *= 1.1; }
      else if (n.angle === 'low') r.horizon = 0.13; else if (n.angle === 'knee') r.horizon = 0.08; else if (n.angle === 'ground') r.horizon = 0.19; else if (n.angle === 'high') r.horizon = -0.16; else if (n.angle === 'shoulder') r.horizon = -0.04;
      if (n.focus === 'shallow') r.far = 1; else if (n.focus === 'soft') { r.soft = 0.6; r.far = 1; }
      else if (n.focus === 'rack' && n.rack) { var a = n.rack.at == null ? 0.5 : n.rack.at, v = es((t - a * dur + 0.22) / 0.44), toFar = n.rack.to === 'far', fromFar = n.rack.from === 'far', f0 = fromFar ? 1 : 0, f1 = toFar ? 1 : 0, f = f0 + (f1 - f0) * v; r.near = f; r.far = 1 - f; r.rack = v; }
      return r;
    }
    return { norm: norm, at: at, SIZE: SIZE, sizes: Object.keys(SIZE), frames: ['single', 'dirty', 'two', 'three', 'ots', 'hip', 'pov', 'insert'], angles: ['eye', 'low', 'high', 'ground', 'knee', 'shoulder', 'dutch', 'top', 'aerial'], focuses: ['deep', 'shallow', 'soft', 'split', 'tilt', 'rack'], moves: ['static', 'push', 'pull', 'pan', 'tiltup', 'tiltdown', 'whip', 'track', 'crab', 'arc', 'crane', 'drone', 'hand', 'zoom', 'dollyzoom'] };
  })();

  // =================================================================== the actor: springs, blinks, gaze, talking, scarf
  function Actor(id, cfg) {
    this.id = id; this.c = cfg; this.p = {}; this.v = {};
    for (var i = 0; i < EKEYS.length; i++) { this.p[EKEYS[i]] = E0[EKEYS[i]]; this.v[EKEYS[i]] = 0; }
    this.expr = 'neutral'; this.k = 0.8; this.was = null; this.wasK = 0; this.since = 9; this.odd = hash(id.length * 5.3 + id.charCodeAt(1)) > 0.5 ? 1 : -1; this.bt = 0; this.tbt = 0; this.gog = undefined; this.scf = undefined; this.work = 0; this.wt = 0; this.tearT = 0; this.pose = 'idle'; this.t = hash(id.length * 3.7 + id.charCodeAt(0)) * 10;
    this.gx = 0; this.gy = 0; this.tgx = 0; this.tgy = 0; this.turn = 0; this.tturn = 0; this.dart = 0; this.dx = 0; this.dy = 0;
    this.blink = 1 + Math.random() * 2; this.bl = 0; this.antic = 0; this.talk = 0; this.vis = 0; this.visT = 0; this.vw = 0; this.mo = 0; this.mvw = 0; this.jaw = 0;
    this.hl = [16, 108]; this.hr = [16, 108]; this.hlv = [0, 0]; this.hrv = [0, 0];
    this.x = 0; this.y = 0; this.s = 1; this.face = 1; this.hop = 0; this.hopV = 0; this.shake = 0; this.walk = 0; this.a = 1;
    this.rope = null; this.px = null; this.py = null; this.ax = 0;
  }
  // k = strength 0..1; quiet by default, full only at turning points
  Actor.prototype.setExpr = function (e, hard, k) {
    if (e === 'surprised') { e = 'shocked'; k = num(k, 0.8) * 0.55; }      // a mild shock
    if (!EXPR[e]) e = 'neutral'; k = clamp(num(k, 0.8), 0, 1); this.lis = null;
    if (hard) { this.was = null; this.wasK = 0; this.since = 9; } else if (e !== this.expr || Math.abs(k - this.k) > 0.05) { this.was = this.expr; this.wasK = this.k; this.since = 0; if (e !== this.expr) this.antic = 0.06 + 0.07 * k; }
    this.expr = e; this.k = k;
    if (hard) { this.faHard = true; for (var i = 0; i < EKEYS.length; i++) { this.p[EKEYS[i]] = this.aim(EKEYS[i]); this.v[EKEYS[i]] = 0; } this.antic = 0; }
  };
  // eyes first, then the brows, then the mouth, the head last; a neutral face keeps a trace of the last feeling
  var LAG = { browY: 0.05, browIn: 0.05, browAs: 0.09, mc: 0.12, mw: 0.12, mo: 0.13, mt: 0.12, mx: 0.16, tongue: 0.14, tilt: 0.2, hy: 0.17, hx: 0.2, sh: 0.2, sq: 0.1 };
  Actor.prototype.aim = function (key) {
    var late = this.was && this.since < (LAG[key] || 0), e = late ? this.was : this.expr, k = late ? this.wasK : this.k, q = EXPR[e] || EXPR.neutral, r = E0[key];
    if (q[key] != null) r += (q[key] - r) * k; if (!late && this.expr === 'neutral' && this.was && EXPR[this.was][key] != null) r += (EXPR[this.was][key] - E0[key]) * 0.16 * this.wasK;
    if (key === 'browAs') r += this.odd * 2.4 * k; else if (key === 'mx') r += this.odd * 0.16 * k; else if (key === 'lidR' && this.expr !== 'wink') r += this.odd * 0.05;      // no face is even
    return r;
  };
  Actor.prototype.setPose = function (p, hard) {
    if (!POSE[p]) p = 'idle';
    this.pose = p;
    if (hard) { this.hl = POSE[p].l.slice(0, 2); this.hr = POSE[p].r.slice(0, 2); this.hlv = [0, 0]; this.hrv = [0, 0]; }
  };
  Actor.prototype.look = function (x, y, hard) {
    this.tgx = clamp(x, -1, 1); this.tgy = clamp(y, -1, 1); this.tturn = clamp(x * 0.85, -1, 1); this.tbt = clamp(x * 0.8, -0.8, 0.8);
    if (hard) { this.gx = this.tgx; this.gy = this.tgy; this.turn = this.tturn; this.bt = this.tbt; }
  };
  Actor.prototype.jump = function (v) { this.hopV = v || 520; this.hop = Math.max(this.hop, 0.1); };
  Actor.prototype.step = function (dt) {
    if (this.frozen) { this.px = this.x; this.py = this.y; this.shake = 0; this.talk = 0; this.mo *= 0.5; return; }
    var i, k, n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
    this.t += dt;
    this.since += dt; if (this.antic > 0) this.antic -= dt;
    this.tearT = this.p.tear > 0.08 ? this.tearT + dt : 0; this.bt += (this.tbt - this.bt) * (1 - Math.exp(-dt * 3.4));
    var busy = this.k > 0.88 || /^(shocked|scared|cry|pain)$/.test(this.expr) || (this.talk > 0 && this.talk < 0.9) ? 0 : 1; this.wt += (busy - this.wt) * (1 - Math.exp(-dt * 7)); this.work += dt * this.wt;
    var an = this.antic > 0, P = POSE[this.pose] || POSE.idle, sides = [[this.hl, this.hlv, P.l], [this.hr, this.hrv, P.r]];
    for (var s = 0; s < n; s++) {
      for (i = 0; i < EKEYS.length; i++) {
        k = EKEYS[i]; var tg = this.aim(k);
        if (an) { if (k === 'hy') tg += 9 * this.k; else if (k === 'sq') tg += 0.07 * this.k; else if (k === 'lid') tg = 0.12; else if (k === 'browY') tg -= 7; else if (k === 'mo') tg *= 0.2; }
        var slow = k === 'tear' || k === 'blush' || k === 'pale' || k === 'sweat', stiff = slow ? 22 : 250, damp = slow ? 9 : 19;
        this.v[k] += ((tg - this.p[k]) * stiff - this.v[k] * damp) * h; this.p[k] += this.v[k] * h;
      }
      for (i = 0; i < 2; i++) for (var a = 0; a < 2; a++) { var z = sides[i]; z[1][a] += ((z[2][a] - z[0][a]) * 120 - z[1][a] * 14) * h; z[0][a] += z[1][a] * h; }
      if (this.hop > 0 || this.hopV) { this.hopV -= 2300 * h; this.hop += this.hopV * h; if (this.hop <= 0) { this.hop = 0; if (this.hopV < -250) this.v.sq += 2.2; this.hopV = 0; } }
    }
    // blinking, sometimes twice; hardly any blinks with the eyes torn open
    this.blink -= dt;
    if (this.blink <= 0) { this.bl = 0.16; this.blink = Math.random() < 0.18 ? 0.26 : 1.6 + Math.random() * 3.2; if (this.expr === 'shocked' || this.expr === 'scared') this.blink += 2; }
    if (this.bl > 0) this.bl = Math.max(0, this.bl - dt);
    // gaze: fast jumps and small darts; the head follows the eyes a little later
    this.dart -= dt;
    if (this.dart <= 0) { this.dart = 0.5 + Math.random() * 1.7; var w = this.expr === 'scared' || this.expr === 'worried' ? 0.32 : 0.09; this.dx = (Math.random() - 0.5) * 2 * w; this.dy = (Math.random() - 0.5) * w; }
    var ke = 1 - Math.exp(-dt * 26), kh = 1 - Math.exp(-dt * 6.5);
    this.gx += (this.tgx + this.dx - this.gx) * ke; this.gy += (this.tgy + this.dy - this.gy) * ke; this.turn += (this.tturn - this.turn) * kh;
    // talking: a new mouth shape every 70-130 ms
    if (this.talk > 0) { this.visT -= dt; if (this.visT <= 0) { this.visT = 0.07 + Math.random() * 0.06; this.vis = Math.random() < 0.2 ? 0.02 : 0.2 + Math.random() * 0.62; this.vw = (Math.random() - 0.5) * 0.42; } this.talk = Math.max(0, this.talk - dt); } else { this.vis = 0; this.vw = 0; }
    this.mo = lerp(this.mo, this.vis, 1 - Math.exp(-dt * 34)); this.mvw = lerp(this.mvw, this.vw, 1 - Math.exp(-dt * 25));
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
    this.stepRope(Math.min(dt, 0.034));
  };
  // scarf, braid: a lagging chain in body units (follow-through)
  Actor.prototype.stepRope = function (dt) {
    var sc = Math.max(0.2, this.s), yy = this.y - this.hop * this.s;
    var vx = this.px == null ? 0 : (this.x - this.px) / Math.max(dt, 0.001) / sc, vy = this.py == null ? 0 : (yy - this.py) / Math.max(dt, 0.001) / sc;
    this.px = this.x; this.py = yy; this.ax = lerp(this.ax, clamp(vx, -900, 900), 0.25);
    var R = this.rope, j; if (!R) { R = this.rope = []; for (j = 0; j < 6; j++) R.push([-j * 13, j * 9, 0, 0]); }
    var wind = this.wind == null ? 60 : this.wind;
    for (j = 1; j < R.length; j++) {
      var a = R[j - 1], b = R[j];
      b[2] += (-this.ax * 3.0 - wind * (4 + 2.4 * Math.sin(this.t * 5.2 - j * 0.9)) - b[2] * 5) * dt;
      b[3] += (560 - clamp(vy, -600, 600) * 1.6 + wind * 3.4 * Math.sin(this.t * 7 - j * 1.2) - b[3] * 5) * dt;
      b[0] += b[2] * dt; b[1] += b[3] * dt;
      var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.sqrt(dx * dx + dy * dy) || 1, L = 17;
      if (d > L) { b[0] = a[0] + dx / d * L; b[1] = a[1] + dy / d * L; b[2] *= 0.97; b[3] *= 0.97; }
    }
  };
  function headUp(f) { return f.rig === 'cat' ? 112 : (f.rig === 'radio' ? 76 : 208 * (f.tall || 1) + (RB.face ? (f.scarf ? 64 : 60) : 72)); }     // height of the face above the ground
  // painted bodies (js/stage-bodies.js, may be missing): the kind goes by the shot size and stays the same within a shot
  function bodyReady(a) {                      // all pieces of the painted body are there; decided once per shot
    var B = RB.stageBodies; if (!B || !B.draw || a.c.rig || !B.has || !B.has(a.id, a.c)) return false;
    try { return B.pieces(a.id, a.c).every(function (n) { var p = RB.paint && RB.paint.art && RB.paint.art(n); return !!(p && p.ready); }); } catch (e) { log(e); return false; }
  }
  function bodyCall(fn, a) { var B = RB.stageBodies; if (!B || !B[fn] || a.c.rig || !a.body) return 0; try { return B[fn](a.c, a.id, a.kind || 'medium') || 0; } catch (e) { log(e); return 0; } }
  function eyesUp(a) { return bodyCall('headUp', a) || headUp(a.c); }
  function headK(a) { return bodyCall('headK', a) || 1; }
  Actor.prototype.headAt = function () { return { x: this.x, y: this.y - this.hop * this.s - eyesUp(this) * this.s }; };

  // ------------------------------------------------------------------ drawing of a person
  // origin = between the feet, y up is negative; the head is about 120 units high, the body is stretched by cfg.tall
  function spotOf(a, c) { if (!a.probe || !c.getTransform) return; var m = c.getTransform(); a.spot = { x: m.e, y: m.f, k: Math.sqrt(m.a * m.a + m.b * m.b) }; }      // where the head really is (sitting, lying, leaning)
  Actor.prototype.draw = function (c) {
    if (this.a <= 0.01) return;
    var f = this.c, p = this.p, self = this;
    c.save(); c.globalAlpha = clamp(this.a, 0, 1);
    var P = POSE[this.pose] || POSE.idle, sitting = this.sit || P.sit; this.sitK = this.sitK == null || calm() ? (sitting ? 1 : 0) : this.sitK + ((sitting ? 1 : 0) - this.sitK) * 0.12; var down = this.sitK * 52;
    var tr = this.shake > 0 ? Math.sin(this.t * 70) * 5 * Math.min(1, this.shake * 3) : ((this.expr === 'scared' || P.tremble) ? Math.sin(this.t * 55) * 1.6 : 0);
    var laugh = this.expr === 'laugh' ? Math.abs(Math.sin(this.t * 11)) * 6 : (this.expr === 'cry' ? Math.abs(Math.sin(this.t * 7)) * 3 : 0);
    c.translate(this.x + tr * this.s, this.y - this.hop * this.s); c.scale(this.s, this.s);
    c.lineJoin = 'round'; c.lineCap = 'round';
    if (P.lie) { c.translate(0, -66); c.rotate(-PI / 2); c.translate(0, 140); }          // asleep on a bench or a bed: head to the left
    if (f.rig === 'cat') { drawCat(c, this); c.restore(); return; }
    if (f.rig === 'radio') { drawRadio(c, this); c.restore(); return; }
    if (this.body && RB.stageBodies) {
      var done = false; c.save();
      try { done = RB.stageBodies.draw(c, this, { kind: this.kind || 'medium', calm: calm(), back: function (b) { sharedBack(b, self, 0, 0); }, head: function (b) { spotOf(self, b); if (self.behind || f.behind) headBehind(b, f); else { var t0 = self.turn; self.turn = t0 * 1.45; try { if (!sharedHead(b, self, t0)) drawHead(b, self); } finally { self.turn = t0; } } }, held: function (b, shape) { if (HOLD[shape]) HOLD[shape](b, f); else drawProp(b, shape, self.t, {}); } }); } catch (e) { log(e); done = false; }
      c.restore(); if (done) { c.restore(); return; }
      var hk0 = headK(this); c.translate(0, -eyesUp(this)); c.scale(hk0, hk0); c.translate(0, headUp(f));      // a piece is missing for a moment: the drawn figure with its head at the same place
    }
    var tall = f.tall || 1, B = f.build || 1, air = Math.min(1, this.hop / 60);
    var breathe = Math.sin(this.t * 1.9) * 1.6, hipY = -104 * tall, shY = -208 * tall - breathe - laugh - p.sh * 7 - (P.sh ? 9 : 0);
    var lean = p.hx * 0.9 + this.turn * 3 + this.bt * 5, bt = this.bt, wide = Math.cos(bt * 1.05), shW = 53 * B * (0.82 + 0.18 * tall) * (0.18 + 0.82 * wide), wk = this.walk > 0 ? Math.sin(this.t * 10) : 0;
    if (this.sitK < 0.5) paintedLegs(c, f, hipY + down, wk, air, B * (0.35 + 0.65 * wide), bt); if (down > 0.1) c.translate(0, down);
    var S = { l: [-shW + lean + Math.max(0, bt) * 9, shY + 16 + bt * 4], r: [shW + lean + Math.min(0, bt) * 9, shY + 16 - bt * 4] }, amp = this.talk > 0 ? Math.sin(this.t * 6.5) * 7 : 0;
    var hl = this.hl.slice(), hr = this.hr.slice();
    if (P.wave) hr[0] += Math.sin(this.t * 11) * 20;
    if (P.bounce) { hl[1] += Math.sin(this.t * 9) * 8; hr[1] += Math.sin(this.t * 9 + 1) * 8; }
    if (P.pump) hr[1] += Math.sin(this.t * 8) * 9;
    if (P.work) { hr[0] += Math.sin(this.work * 5.2) * 9 * P.work; hr[1] += Math.cos(this.work * 5.2) * 5 * P.work; }
    if (P.work && Math.abs(bt) > 0.2) { hl[0] += (bt < 0 ? 1 : -1) * 14 * Math.abs(bt); hr[0] += (bt > 0 ? 1 : -1) * 14 * Math.abs(bt); }
    else { hr[1] += amp; hl[1] -= amp * 0.4; } if (wk) { hl[0] += wk * 16; hr[0] -= wk * 16; }
    var ks = 0.72 + 0.28 * tall;
    function arm(side, hand, def, z) {
      if (def[3] !== z) return;
      var sg = side === 'l' ? -1 : 1, sx = S[side][0], sy = S[side][1];
      paintedArm(c, f, sx, sy, sx + sg * hand[0] * ks, sy + hand[1] * ks, sg, def[2], ks, P.out);
    }
    function arms(z) { arm('l', hl, P.l, z); arm('r', hr, P.r, z); }
    arms(0);
    var hx = lean + p.hx * 0.6 + this.turn * 5 + bt * 5, hy = shY - (faceOf(this) ? (f.scarf ? 64 : 60) : 72) + p.hy + laugh * 0.8 + (this.talk > 0 ? Math.sin(this.t * 8.5) * 1.7 : 0);
    if (!sharedBack(c, this, hx, hy)) drawHairBack(c, this, lean, shY);
    if (!f.scarf) { var nk = (f.fem || f.age < 0.12 ? 17 : 21) * (0.6 + 0.4 * B), nx = hx - this.turn * 11, ny = hy + 26; poly(c, [lean - nk * 1.75, shY + 12, lean - nk * 1.2, shY - 2, nx - nk, ny, nx + nk, ny, lean + nk * 1.2, shY - 2, lean + nk * 1.75, shY + 12], shade(f.skin, -0.08)); poly(c, [nx - nk, ny + 8, nx + nk, ny, lean + nk * 1.2, shY - 2, lean + nk * 1.75, shY + 12, lean + nk * 0.1, shY + 12, nx + nk * 0.1, ny + 30], cool(shade(f.skin, -0.14), 0.44)); for (var ni = 0; ni < 9; ni++) dabS(c, nx + (hash(ni * 3) - 0.5) * nk * 1.7, ny + 14 + hash(ni * 7) * 34, 15, 3, 1.5 + (hash(ni) - 0.5) * 0.5, rgba(ni % 3 ? cool(shade(f.skin, -0.2), 0.3) : warm(f.skin, 0.2), 0.4)); }
    paintedBody(c, self, lean, shY, hipY, shW, B, tall);
    if (this.sitK >= 0.5) { c.save(); c.translate(0, -down); sittingLegs(c, f, hipY + down, B, bt); c.restore(); }
    arms(1);
    if (f.scarf) paintedScarf(c, this, lean, shY);
    c.save(); c.translate(hx, hy + 40); if (!faceOf(this)) { c.rotate(p.tilt + Math.sin(this.t * 1.3) * 0.012 + (this.talk > 0 ? Math.sin(this.t * 4.3) * 0.025 : 0)); c.scale(1 + p.sq, 1 - p.sq); } c.translate(0, -40);
    if (tall < 0.75) c.scale(1.06, 1.02);
    spotOf(this, c); var tn = this.turn; this.turn = tn * 1.45; try { if (this.behind || f.behind) headBehind(c, f); else if (!sharedHead(c, this, tn)) drawHead(c, this); } finally { this.turn = tn; }
    c.restore();
    arms(2);
    c.restore();
  };

  // the head from js/face.js (RB.face), s = 1 are the units of this rig. Without it, or if it cannot draw, the old drawn head stays.
  function faceOf(A) {
    var F = RB.face; if (!F || !F.make) return null;
    if (A.fa === undefined) { try { A.fa = F.make(A.id === 'rider' && !(run && run.ep && run.ep.cast && run.ep.cast.rider) ? 'rider' : copyOf(A.c, { id: A.id })) || null; } catch (e) { A.fa = null; log(e); } A.faT = A.t; }
    return A.fa;
  }
  function faceStep(A) {
    var a = faceOf(A); if (!a) return; var first = !A.faE;
    if (A.faE !== A.expr || A.faK !== A.k || A.faL !== A.lis) { A.faL = A.lis; if (A.lis && a.listen) a.listen(A.lis, A.k); else a.set(A.expr, { k: A.k, hard: first || A.faHard }); A.faE = A.expr; A.faK = A.k; } A.faHard = false;
    if (A.faG !== A.gog) { A.faG = A.gog; if (a.goggles) a.goggles(A.gog || 'brow'); } if (A.faS !== A.scf) { A.faS = A.scf; if (a.scarf) a.scarf(num(A.scf, 0)); }
    if (A.faV !== A.vis) { if (a.visor) a.visor(num(A.vis, 0), A.faV === undefined ? 1 : 0); A.faV = A.vis; }
    a.look(A.tgx, A.tgy); a.talk(A.mo); if (!A.frozen) a.step(clamp(A.t - A.faT, 0, 0.12)); A.faT = A.t;
  }
  function rigHead(c, A, k, x, y) { if (!faceOf(A)) return false; c.save(); c.translate(x || 0, y || 0); c.scale(k, k); try { faceStep(A); return sharedHead(c, A, A.turn); } catch (e) { A.fa = null; log(e); return false; } finally { c.restore(); } }
  function sharedHead(c, A, turn) {
    var a = faceOf(A); if (!a) return false;
    try { return a.draw(c, 0, 0, 1, { turn: clamp(turn * 0.68, -1, 1), light: -1, rim: false, neck: false, noBack: 1, still: calm() || A.frozen }) !== false; } catch (e) { A.fa = null; log(e); return false; }
  }
  function sharedBack(c, A, x, y) { var a = faceOf(A); if (!a) return false; try { faceStep(A); if (a.back) a.back(c, x, y, 1, { turn: clamp(A.turn * 0.68, -1, 1), light: -1, rim: false, still: calm() }); return true; } catch (e) { A.fa = null; log(e); return false; } }

  function drawLegs(c, f, hipY, wk, air, B, bt) {
    var col = f.bottom || '#333', dark = shade(col, -0.25), long = f.outfit === 'dress' || f.outfit === 'robe' || (f.outfit === 'apron' && f.fem);
    for (var i = -1; i <= 1; i += 2) {
      var fx = i * 19 * B + i * wk * 18, fy = -4 - Math.max(0, i * wk) * 14 + air * 10;
      c.strokeStyle = long ? shade(f.skin, -0.15) : (i < 0 ? dark : col); c.lineWidth = long ? 15 : 27 * B; c.beginPath(); c.moveTo(i * 15 * B, hipY); c.quadraticCurveTo(i * 20 * B + i * air * 12, (hipY + fy) / 2, fx, fy - 9); c.stroke();
      c.save(); c.translate(fx, fy); c.scale(bt < -0.05 || (Math.abs(bt || 0) <= 0.05 && i < 0) ? -1 : 1, 1); c.fillStyle = '#2a201b'; c.beginPath(); c.ellipse(6, -6, 21, 11, 0, PI, TAU); c.lineTo(27, 2); c.lineTo(-15, 2); c.closePath(); c.fill(); c.restore();
    }
  }
  function drawBody(c, f, lean, shY, hipY, shW, B, A) {
    var top = f.top || '#666666', d = shade(top, -0.28), l = shade(top, 0.14), bt = A.bt || 0, hipW = 40 * B * (0.45 + 0.55 * Math.cos(bt * 1.05)), o = f.outfit || 'shirt', ac = f.accent || '#dddddd', i;
    if (o === 'dress' || o === 'robe' || (o === 'apron' && f.fem)) {
      c.fillStyle = lg(c, -60, 0, 60, 0, [0, shade(f.bottom, 0.08), 1, shade(f.bottom, -0.3)]);
      var hem = o === 'robe' ? -6 : hipY * 0.38, sw = Math.sin(A.t * 2.1) * 3 - clamp(A.ax, -200, 200) * 0.06;
      c.beginPath(); c.moveTo(-hipW, hipY - 14); c.quadraticCurveTo(-hipW - 16, hipY * 0.6, -hipW - 20 + sw, hem); c.quadraticCurveTo(sw, hem + 10, hipW + 20 + sw, hem); c.quadraticCurveTo(hipW + 16, hipY * 0.6, hipW, hipY - 14); c.closePath(); c.fill();
      if (o === 'dress') { c.strokeStyle = rgba(ac, 0.8); c.lineWidth = 4; c.beginPath(); c.moveTo(-hipW - 19 + sw, hem - 7); c.quadraticCurveTo(sw, hem + 3, hipW + 19 + sw, hem - 7); c.stroke(); }
    }
    if (o === 'coat') poly(c, [-hipW - 2, hipY - 18, -hipW - 12, hipY + 42, hipW + 12, hipY + 42, hipW + 2, hipY - 18], d);
    function torso() {
      var by = (shY + hipY) / 2 + 16, bl = B > 1.1 ? 13 : 3;
      c.beginPath(); c.moveTo(lean - 17, shY - 5); c.lineTo(lean - shW * 0.7, shY + 1); c.lineTo(lean - shW - 5, shY + 10); c.lineTo(lean - shW - 6, shY + 24);
      c.quadraticCurveTo(-hipW - bl, by, -hipW, hipY + 6); c.quadraticCurveTo(0, hipY + 17, hipW, hipY + 6);
      c.quadraticCurveTo(hipW + bl, by, lean + shW + 6, shY + 24); c.lineTo(lean + shW + 5, shY + 10); c.lineTo(lean + shW * 0.7, shY + 1); c.lineTo(lean + 17, shY - 5); c.closePath();
    }
    torso(); c.fillStyle = lg(c, lean - shW, shY, lean + shW, hipY, [0, l, 0.5, top, 1, d]); c.fill();
    c.save(); torso(); c.clip(); var mid = (shY + hipY) / 2;
    c.save(); c.translate(lean + bt * shW * 0.42, 0); c.scale(1 - Math.abs(bt) * 0.24, 1); c.translate(-lean, 0);
    if (o === 'stripes') { c.fillStyle = rgba(ac, 0.92); for (i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-90, shY + 12 + i * 20); c.quadraticCurveTo(lean, shY + 26 + i * 20, 90, shY + 12 + i * 20); c.lineTo(90, shY + 21 + i * 20); c.quadraticCurveTo(lean, shY + 35 + i * 20, -90, shY + 21 + i * 20); c.fill(); } }
    if (o === 'overalls') {
      c.fillStyle = f.bottom; rr(c, -31 * B + lean * 0.6, shY + 36, 62 * B, 120, 8); c.fill(); rect(c, -90, hipY - 24, 180, 60, f.bottom);
      for (i = -1; i <= 1; i += 2) { line(c, lean + i * 27 * B, shY - 6, i * 26 * B + lean * 0.6, shY + 42, f.bottom, 11); disc(c, i * 25 * B + lean * 0.6, shY + 43, 5, '#e2b84a'); }
      box(c, -14 + lean * 0.6, shY + 56, 28, 24, 4, shade(f.bottom, -0.18)); line(c, 5 + lean * 0.6, shY + 48, 5 + lean * 0.6, shY + 66, '#c9ced2', 4);
    }
    if (o === 'apron') {
      poly(c, [lean - 25 * B, shY + 26, lean + 25 * B, shY + 26, 38 * B, hipY + 30, -38 * B, hipY + 30], ac);
      line(c, lean - 25 * B, shY + 28, lean - 17, shY - 6, ac, 6); line(c, lean + 25 * B, shY + 28, lean + 17, shY - 6, ac, 6);
      c.strokeStyle = shade(ac, -0.2); c.lineWidth = 2; rr(c, -20 * B, mid + 8, 40 * B, 30, 6); c.stroke();
      disc(c, -8, mid - 8, 3.5, '#d0563a'); disc(c, 2, mid - 12, 3.5, '#e2a72e'); disc(c, 11, mid - 7, 3.5, '#5c9a4a');
    }
    if (o === 'coat') {
      poly(c, [lean - 14, shY - 6, lean + 14, shY - 6, lean * 0.4, mid + 6], shade(ac, -0.1));
      for (i = -1; i <= 1; i += 2) poly(c, [lean + i * 15, shY - 6, lean + i * 33, shY + 22, lean * 0.4 + i, mid + 12], shade(top, -0.16));
      line(c, lean * 0.4, mid + 10, 0, hipY + 20, d, 3); for (i = 0; i < 3; i++) disc(c, lean * 0.3 + 8, mid + 20 + i * 16, 3.4, '#d9b35a');
      rect(c, -90, hipY - 12, 180, 10, shade(top, -0.5)); box(c, -8, hipY - 15, 16, 16, 3, '#cda24a');
    }
    if (o === 'uniform') {
      line(c, lean * 0.6, shY, 0, hipY + 10, d, 3); for (i = 0; i < 4; i++) { disc(c, -10 + lean * 0.5, shY + 26 + i * 19, 4, ac); disc(c, 10 + lean * 0.5, shY + 26 + i * 19, 4, ac); }
      box(c, lean + 22, shY + 28, 22, 8, 2, '#c8372d'); disc(c, lean + 33, shY + 44, 7, ac); rect(c, -90, hipY - 10, 180, 9, shade(top, -0.5));
    }
    if (o === 'armor') {
      c.fillStyle = shade(top, 0.1); c.beginPath(); c.moveTo(lean - 34 * B, shY + 14); c.quadraticCurveTo(lean, shY + 30, lean + 34 * B, shY + 14); c.lineTo(28 * B, mid + 20); c.quadraticCurveTo(0, mid + 34, -28 * B, mid + 20); c.closePath(); c.fill(); c.strokeStyle = shade(top, -0.45); c.lineWidth = 3; c.stroke();
      line(c, lean * 0.8, shY + 24, 0, mid + 27, shade(top, -0.4), 3); for (i = 0; i < 3; i++) { disc(c, lean - 24 * B + i * 3, shY + 28 + i * 15, 2.6, shade(top, 0.45)); disc(c, lean + 24 * B - i * 3, shY + 28 + i * 15, 2.6, shade(top, 0.45)); }
      rect(c, -90, hipY - 14, 180, 13, shade(ac, -0.15)); box(c, -11, hipY - 18, 22, 21, 4, shade(ac, 0.2));
    }
    if (o === 'robe') { line(c, lean, shY, -4, hipY + 20, shade(top, -0.35), 4); c.strokeStyle = rgba(ac, 0.7); c.lineWidth = 6; c.beginPath(); c.moveTo(lean - 26, shY - 4); c.quadraticCurveTo(lean, shY + 40, lean + 26, shY - 4); c.stroke(); rect(c, -90, hipY - 14, 180, 8, ac); }
    if (o === 'dress') { c.fillStyle = rgba(ac, 0.9); c.beginPath(); c.moveTo(lean - 24, shY - 6); c.quadraticCurveTo(lean, shY + 26, lean + 24, shY - 6); c.closePath(); c.fill(); rect(c, -90, hipY - 14, 180, 7, shade(top, -0.35)); }
    if (o === 'shirt') { c.fillStyle = ac; c.beginPath(); c.moveTo(lean - 17, shY - 6); c.quadraticCurveTo(lean, shY + 16, lean + 17, shY - 6); c.closePath(); c.fill(); rect(c, lean - 3, shY + 8, 6, 46, rgba(ac, 0.5)); }
    if (f.stone) for (i = 0; i < 9; i++) line(c, -60 + hash(i) * 120, shY + hash(i + 9) * 110, -60 + hash(i + 3) * 120, shY + 20 + hash(i + 5) * 110, 'rgba(60,50,30,.35)', 2.5);
    if (f.grease) { oval(c, lean + 25, mid + 4, 11, 6, 'rgba(20,16,14,.35)', 0.5); oval(c, -30, mid + 26, 8, 5, 'rgba(20,16,14,.3)', -0.4); }
    c.restore();
    if (Math.abs(bt) > 0.08) { c.fillStyle = lg(c, lean - bt * shW * 1.5, 0, lean + bt * shW * 0.3, 0, [0, 'rgba(16,8,24,' + (0.42 * Math.abs(bt)).toFixed(2) + ')', 1, 'rgba(16,8,24,0)']); c.fillRect(-160, shY - 20, 320, hipY - shY + 70); }
    oval(c, lean, shY + 2, 44, 19, 'rgba(20,10,20,.2)');          // shadow of the head
    c.restore();
    for (i = -1; i <= 1; i += 2) {
      if (o === 'armor') { c.fillStyle = lg(c, 0, shY - 8, 0, shY + 34, [0, shade(top, 0.3), 1, shade(top, -0.3)]); c.beginPath(); c.ellipse(lean + i * (shW + 1), shY + 15, 25, 21, i * 0.3, 0, TAU); c.fill(); c.strokeStyle = shade(top, -0.5); c.lineWidth = 2.5; c.stroke(); disc(c, lean + i * (shW + 3), shY + 12, 4, shade(ac, 0.1)); }
      if (o === 'uniform') { box(c, lean + i * shW - 18, shY + 1, 36, 11, 5, ac); for (var g = 0; g < 5; g++) line(c, lean + i * shW - 14 + g * 7, shY + 10, lean + i * shW - 14 + g * 7, shY + 20, shade(ac, -0.12), 3.4); }
    }
  }
  function drawArm(c, f, x0, y0, x1, y1, sg, shape, ks, out) {
    var U = 61 * ks, F = 59 * ks, dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy) || 1, mx = U + F - 1;
    if (d > mx) { x1 = x0 + dx / d * mx; y1 = y0 + dy / d * mx; dx = x1 - x0; dy = y1 - y0; d = mx; }
    d = Math.max(6, d);
    var a = Math.atan2(dy, dx), q = Math.acos(clamp((U * U + d * d - F * F) / (2 * U * d), -1, 1));
    var e1 = [x0 + Math.cos(a + q) * U, y0 + Math.sin(a + q) * U], e2 = [x0 + Math.cos(a - q) * U, y0 + Math.sin(a - q) * U];
    var k = out ? 0 : 0.6, e = (e1[0] * sg * 1.1 + e1[1] * k) > (e2[0] * sg * 1.1 + e2[1] * k) ? e1 : e2;      // the elbow points outwards and down
    var bare = f.outfit === 'overalls' || f.outfit === 'apron' || f.outfit === 'dress' || f.outfit === 'shirt', sl = f.top || '#666666', w = 25 * (0.75 + 0.25 * (f.build || 1)) * ks;
    c.lineCap = 'round';
    c.strokeStyle = shade(bare ? f.skin : sl, -0.42); c.lineWidth = (bare ? w * 0.72 : w) + 4; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(e[0], e[1], x1, y1); c.stroke();
    if (bare) { c.strokeStyle = shade(f.skin, -0.08); c.lineWidth = w * 0.72; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(e[0], e[1], x1, y1); c.stroke(); }
    // sleeve
    var N = bare ? 5 : 9, pts = [], i; for (i = 0; i <= N; i++) { var u = i / 10; pts.push((1 - u) * (1 - u) * x0 + 2 * u * (1 - u) * e[0] + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * e[1] + u * u * y1); }
    function path() { c.beginPath(); c.moveTo(pts[0], pts[1]); for (var j = 2; j < pts.length; j += 2) c.lineTo(pts[j], pts[j + 1]); }
    if (bare) { path(); c.strokeStyle = shade(sl, -0.42); c.lineWidth = w + 7; c.lineCap = 'butt'; c.stroke(); c.lineCap = 'round'; }
    path(); c.strokeStyle = shade(sl, -0.08); c.lineWidth = bare ? w + 3 : w; c.stroke();
    if (f.outfit === 'stripes') for (i = 1; i < 5; i++) { var p = i * 4, nx = pts[p + 1] - pts[p - 1], ny = -(pts[p] - pts[p - 2]), nl = Math.sqrt(nx * nx + ny * ny) || 1; nx *= w * 0.46 / nl; ny *= w * 0.46 / nl; c.lineCap = 'butt'; line(c, pts[p] - nx, pts[p + 1] - ny, pts[p] + nx, pts[p + 1] + ny, f.accent, 7); c.lineCap = 'round'; }
    if (!bare && f.outfit !== 'stripes') { c.lineCap = 'butt'; line(c, pts[16], pts[17], pts[18], pts[19], f.outfit === 'uniform' ? f.accent : shade(sl, -0.35), w + 4); c.lineCap = 'round'; }
    if (shape !== 'none') drawHand(c, x1, y1, Math.atan2(y1 - pts[pts.length - 1], x1 - pts[pts.length - 2]), sg, shape, f, ks);
  }
  var HOLD = {
    mug: function (c) { box(c, -15, -31, 30, 33, 6, '#e6dcc6', '#6a5a48', 2.4); rect(c, -14, -20, 28, 6, '#a8452c'); c.strokeStyle = '#d6cab2'; c.lineWidth = 5; c.beginPath(); c.arc(17, -14, 8, -1.4, 1.4); c.stroke(); oval(c, 0, -31, 14, 4, '#3a2114'); },
    bowl: function (c) { c.fillStyle = '#b5673a'; c.beginPath(); c.moveTo(-36, -24); c.quadraticCurveTo(-28, 14, 0, 14); c.quadraticCurveTo(28, 14, 36, -24); c.closePath(); c.fill(); c.strokeStyle = '#5a2c16'; c.lineWidth = 2.6; c.stroke(); oval(c, 0, -24, 36, 8, '#7c3d1f'); oval(c, 0, -22, 31, 5.6, '#e2c078'); },
    stick: function (c) { line(c, 4, -34, -12, 34, '#5a3418', 9); line(c, 4, -34, -12, 34, '#a8713e', 6); },
    part: function (c) { box(c, -30, -26, 58, 30, 6, '#6c625a', '#2a221e', 2.6); disc(c, -8, -11, 11, '#3a322d'); disc(c, -8, -11, 6, '#a88a5c'); for (var i = 0; i < 3; i++) line(c, 9 + i * 6, -21, 9 + i * 6, -1, '#453c36', 2.6); disc(c, 24, -22, 3, '#c9a56a'); },
    goggles: function (c) { line(c, -40, -12, 40, -16, '#4a2e1c', 8); for (var s = -1; s <= 1; s += 2) { oval(c, s * 16, -14, 17, 15, '#3a2a1c'); oval(c, s * 16, -14, 14, 12, '#b5853f'); oval(c, s * 16, -14, 10.5, 9, '#4f8a93'); oval(c, s * 16 - 3, -17, 4, 2.6, 'rgba(255,255,255,.6)', -0.5); } },
    rag: function (c) { poly(c, [-20, -10, 2, -18, 20, -8, 24, 20, 8, 14, -2, 32, -14, 16, -26, 22], '#8d3a2a'); line(c, -8, -8, -12, 14, 'rgba(40,10,10,.5)', 2.4); line(c, 8, -10, 8, 12, 'rgba(40,10,10,.5)', 2.4); poly(c, [-20, -10, 2, -18, 6, -10, -14, -2], '#b5523a'); },
    paper: function (c) { c.save(); c.rotate(-0.12); box(c, -26, -46, 46, 56, 2, '#eadfc4', '#7d6c50', 2); for (var i = 0; i < 6; i++) line(c, -19, -37 + i * 8, 6 + hash(i) * 8, -37 + i * 8, 'rgba(60,40,30,.55)', 2); c.restore(); }
  };
  function drawHand(c, x, y, ang, sg, shape, f, ks) {
    var sk = f.scarf ? '#4a3626' : (f.outfit === 'armor' ? shade(f.top, -0.1) : f.skin), d = shade(sk, -0.38), i;
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(ks * 1.12, ks * 1.12 * (sg > 0 ? 1 : -1)); c.lineCap = 'round';
    function finger(a, len, w) { c.strokeStyle = d; c.lineWidth = w + 2.8; c.beginPath(); c.moveTo(8, Math.sin(a) * 9); c.lineTo(8 + Math.cos(a) * len, Math.sin(a) * (len + 6)); c.stroke(); c.strokeStyle = sk; c.lineWidth = w; c.stroke(); }
    if (HOLD[shape]) { c.save(); if (sg < 0) c.scale(1, -1); c.rotate(-ang); HOLD[shape](c, f); c.restore(); shape = shape === 'mug' || shape === 'bowl' || shape === 'part' || shape === 'goggles' ? 'cup' : 'fist'; }
    if (shape === 'wrench' || shape === 'spoon' || shape === 'phone') {
      c.save(); if (sg < 0) c.scale(1, -1); c.rotate(-ang);
      if (shape === 'wrench') { c.translate(12, -34); c.rotate(0.35); c.scale(0.95, 0.95); PROPS.wrench(c, 0); }
      else if (shape === 'spoon') { c.translate(10, -36); c.rotate(0.25); PROPS.spoon(c, 0); }
      else box(c, -9, -30, 18, 42, 4, '#1d2126', '#59626c', 2);
      c.restore(); shape = 'fist';
    }
    if (shape === 'open') { for (i = -1.5; i <= 1.5; i++) finger(i * 0.3, 23, 7.6); finger(-1.25, 15, 8); disc(c, 6, 0, 13.6, d); disc(c, 6, 0, 12.2, sk); }
    else if (shape === 'point') { finger(0.02, 34, 8.4); finger(-1.1, 12, 8); box(c, -5, -12, 23, 25, 9, sk, d, 1.8); for (i = 0; i < 3; i++) line(c, 11, -1 + i * 5, 17, -1 + i * 5, d, 1.8); }
    else if (shape === 'cup') { disc(c, 6, 0, 14, d); disc(c, 6, 0, 12.6, sk); finger(0.5, 17, 8); finger(0, 19, 8); finger(-0.6, 16, 8); }
    else if (shape === 'fist') { box(c, -6, -13, 27, 26, 10, sk, d, 2); for (i = -1; i <= 1; i++) line(c, 14, i * 6, 20, i * 6, d, 1.8); line(c, 2, -9, 13, -6, d, 2); }
    else { box(c, -5, -11, 25, 22, 10, sk, d, 1.8); finger(-0.75, 12, 7); }
    c.restore();
  }
  function drawScarf(c, A, lean, shY) {
    var ac = A.c.accent, R = A.rope || [], i;
    c.save(); c.translate(lean - 14, shY - 4);
    if (R.length) {
      c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(0, 0); for (i = 1; i < R.length; i++) c.lineTo(R[i][0], R[i][1]);
      c.strokeStyle = shade(ac, -0.45); c.lineWidth = 22; c.stroke(); c.strokeStyle = shade(ac, -0.1); c.lineWidth = 18; c.stroke();
      var e = R[R.length - 1], q = R[R.length - 2], an = Math.atan2(e[1] - q[1], e[0] - q[0]);
      for (i = -2; i <= 2; i++) line(c, e[0] - Math.sin(an) * i * 4, e[1] + Math.cos(an) * i * 4, e[0] + Math.cos(an) * 16 - Math.sin(an) * i * 5, e[1] + Math.sin(an) * 16 + Math.cos(an) * i * 5, shade(ac, 0.2), 2.6);
    }
    c.restore();
    c.lineCap = 'round'; c.beginPath(); c.moveTo(lean - 25, shY - 9); c.quadraticCurveTo(lean, shY + 10, lean + 25, shY - 9);
    c.strokeStyle = shade(ac, -0.45); c.lineWidth = 29; c.stroke(); c.strokeStyle = ac; c.lineWidth = 24; c.stroke();
    c.strokeStyle = shade(ac, 0.2); c.lineWidth = 4; c.beginPath(); c.moveTo(lean - 25, shY - 14); c.quadraticCurveTo(lean, shY + 4, lean + 25, shY - 14); c.stroke();
    c.strokeStyle = shade(ac, -0.25); c.lineWidth = 3; c.beginPath(); c.moveTo(lean - 20, shY - 2); c.quadraticCurveTo(lean + 4, shY + 13, lean + 26, shY - 3); c.stroke();
  }
  function drawHairBack(c, A, lean, shY) {
    var f = A.c, h = f.hair, st = f.hairStyle, p = A.p, hx = lean + p.hx * 0.6 + A.turn, hy = shY - 72 + p.hy, sw = Math.sin(A.t * 1.7) * 3 - clamp(A.ax, -200, 200) * 0.08 - p.tilt * 30, i;
    if (f.hat === 'hood') { c.fillStyle = shade(f.top, -0.25); c.beginPath(); c.moveTo(hx - 66, hy + 70); c.quadraticCurveTo(hx - 82, hy - 78, hx, hy - 88); c.quadraticCurveTo(hx + 82, hy - 78, hx + 66, hy + 70); c.closePath(); c.fill(); }
    if (st === 'long') {
      c.fillStyle = shade(h, -0.22); c.beginPath(); c.moveTo(hx - 50, hy - 20); c.bezierCurveTo(hx - 78, hy + 40, hx - 66 + sw, hy + 80, hx - 54 + sw * 1.6, hy + 126); c.quadraticCurveTo(hx + sw, hy + 104, hx + 54 + sw * 1.6, hy + 126); c.bezierCurveTo(hx + 66 + sw, hy + 80, hx + 78, hy + 40, hx + 50, hy - 20); c.closePath(); c.fill();
    } else if (st === 'bob') box(c, hx - 60, hy - 40, 120, 100, 40, shade(h, -0.2));
    else if (st === 'ponytail' || st === 'braid') {
      var R = A.rope || []; c.save(); c.translate(hx - 40, hy - (st === 'braid' ? -14 : 40)); c.lineCap = 'round';
      for (i = 1; i < R.length; i++) { line(c, R[i - 1][0] * 0.7, R[i - 1][1], R[i][0] * 0.7, R[i][1], shade(h, -0.12), (st === 'braid' ? 20 : 27) - i * 3); if (st === 'braid') disc(c, R[i][0] * 0.7, R[i][1], 10 - i * 0.7, shade(h, i % 2 ? 0.16 : -0.2)); }
      c.restore();
    }
  }

  // ------------------------------------------------------------------ head and face (origin = centre of the head)
  function headW(f) { return 50 + ((f.build || 1) - 1) * 16; }
  function headPath(c, A) {
    var f = A.c, w = headW(f), j = w * (f.age < 0.12 ? 0.8 : ((f.build || 1) > 1.1 ? 0.92 : (f.fem ? 0.68 : 0.76))), ch = 57 + (f.tall > 1.1 ? 5 : 0) - (f.age < 0.12 ? 6 : 0), tn = A.turn * 5, drop = A.jaw * 11;
    c.beginPath(); c.moveTo(0, -58);
    c.bezierCurveTo(w * 0.72, -58, w + 1, -36, w, -4); c.bezierCurveTo(w, 20, j + tn, ch - 14 + drop * 0.6, 15 + tn, ch + drop);
    c.quadraticCurveTo(tn, ch + 5 + drop, -15 + tn, ch + drop); c.bezierCurveTo(-j + tn, ch - 14 + drop * 0.6, -w, 20, -w, -4);
    c.bezierCurveTo(-w - 1, -36, -w * 0.72, -58, 0, -58); c.closePath();
  }
  function drop(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x, y - r * 1.9); c.quadraticCurveTo(x + r * 1.15, y - r * 0.2, x + r * 0.9, y + r * 0.3); c.arc(x, y + r * 0.2, r * 0.92, 0, PI); c.quadraticCurveTo(x - r * 1.15, y - r * 0.2, x, y - r * 1.9); c.fill(); }
  function heart(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x, y + r * 0.9); c.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.8, y - r * 1.25, x, y - r * 0.4); c.bezierCurveTo(x + r * 0.8, y - r * 1.25, x + r * 1.7, y - r * 0.2, x, y + r * 0.9); c.fill(); }
  function drawHead(c, A) {
    var f = A.c, p = A.p, sk = p.pale > 0.05 ? mix(f.skin, '#cfd6dc', clamp(p.pale, 0, 1) * 0.55) : f.skin, dk = shade(sk, -0.45), md = shade(sk, -0.17), lt = shade(sk, 0.2), t = A.turn, i, s, w = headW(f), fx = t * 13;
    var talk = A.mo * (0.45 + 0.55 * (1 - clamp(p.mo, 0, 1))), mo = clamp(p.mo + talk * 0.75, 0, 1.15), old = clamp((f.age || 0) - 0.4, 0, 0.6) / 0.6;
    A.jaw = mo;
    if (!(f.hairStyle === 'long' || f.hairStyle === 'bob' || f.hat === 'helmet' || f.hat === 'hood' || f.trunk)) for (s = -1; s <= 1; s += 2) {
      var ex = s * (w + 1) - t * 9, vis = clamp(1 - s * t * 0.9, 0.15, 1); oval(c, ex, 4, 10 * vis, 15, dk); oval(c, ex, 4, 8 * vis, 13, md); if (f.ear && s * t < 0.6) disc(c, ex, 20, 4, f.ear);
    }
    if (f.trunk) for (s = -1; s <= 1; s += 2) { c.save(); c.translate(s * 72 - t * 9, 2 + Math.sin(A.t * 2 + s) * 3); c.rotate(s * 0.25); oval(c, 0, 0, 38, 50, dk); oval(c, 0, 0, 35.5, 47, shade(sk, -0.18)); oval(c, 0, 2, 22, 33, shade(sk, 0.02)); for (i = 0; i < 4; i++) disc(c, s * (-12 + i * 9), -38 + Math.abs(i - 1.5) * 3, 2.6, shade(sk, 0.4)); c.restore(); }
    headPath(c, A);
    c.fillStyle = rg(c, -16 + t * 14, -16, 8, 96, [0, lt, 0.45, sk, 1, md]); c.fill(); c.strokeStyle = dk; c.lineWidth = 2.4; c.stroke();
    c.save(); headPath(c, A); c.clip();
    oval(c, w * 0.98 - t * 14, 14, 26, 66, 'rgba(60,20,40,.13)', 0.12);
    if (p.blush > 0.03) for (s = -1; s <= 1; s += 2) { c.fillStyle = rg(c, s * 29 + fx, 21, 0, 18, [0, rgba('#e8452f', 0.42 * p.blush), 1, rgba('#e8452f', 0)]); c.fillRect(s * 29 + fx - 18, 3, 36, 36); }
    if (f.beard === 'stubble' || f.grease) oval(c, t * 8, 44, 42, 30, rgba(f.hair, 0.22));
    if (f.metal && !f.trunk) { var mx = 9 + t * 14; c.fillStyle = '#7c6a5c'; c.beginPath(); c.moveTo(mx, -70); c.lineTo(80, -70); c.lineTo(80, 70); c.lineTo(mx + 11, 70); c.lineTo(mx + 3, 24); c.lineTo(mx + 14, 6); c.closePath(); c.fill(); c.strokeStyle = '#3d302a'; c.lineWidth = 2.4; c.stroke(); for (i = 0; i < 5; i++) disc(c, mx + 14 + (i % 2) * 24, -44 + i * 22, 2.8, '#c9a98a'); oval(c, 40 + t * 8, 34, 12, 8, 'rgba(180,80,30,.55)', 0.4); }
    if (f.stone) for (i = 0; i < 7; i++) line(c, -50 + hash(i + 2) * 100, -50 + hash(i + 5) * 100, -50 + hash(i + 7) * 100, -50 + hash(i + 11) * 100, 'rgba(70,58,34,.4)', 2.4);
    if (f.grease) oval(c, 31 + t * 12, 24, 9, 4, 'rgba(25,20,18,.35)', -0.5);
    c.restore();
    if (old > 0) {
      var wr = rgba(dk, 0.5 * old + 0.08);
      for (s = -1; s <= 1; s += 2) { for (i = 0; i < 3; i++) line(c, s * 39 + fx, -5 + i * 5, s * 46 + fx, -9 + i * 8, wr, 1.9); c.strokeStyle = wr; c.beginPath(); c.moveTo(s * 17 + fx, 18); c.quadraticCurveTo(s * (25 + p.mc * 4) + fx, 27, s * (24 + p.mc * 4) + fx, 40); c.stroke(); c.beginPath(); c.arc(s * 21 + fx, 1, 17, 0.35, PI - 0.35); c.stroke(); }
      if (!f.hat || f.hat === 'crown') for (i = 0; i < 2; i++) { c.beginPath(); c.moveTo(-20 + fx, -38 - i * 7 - p.browY * 0.4); c.quadraticCurveTo(fx, -41 - i * 7 - p.browY * 0.5, 20 + fx, -38 - i * 7 - p.browY * 0.4); c.stroke(); }
    }
    if (f.scar) { var sc = shade(sk, -0.3); line(c, 30 + fx, -26, 38 + fx, 26, sc, 3.4); for (i = 0; i < 3; i++) line(c, 27 + fx + i * 3, -14 + i * 14, 38 + fx + i * 2, -17 + i * 14, sc, 2.4); }
    drawEyes(c, A, sk);
    if (f.beard === 'full') drawBeard(c, A, mo);
    drawMouth(c, A, mo, sk, dk);
    drawNose(c, A, sk, dk);
    if (f.beard && f.beard !== 'full') drawBeard(c, A, mo); else if (f.beard === 'full') drawTache(c, A, 1);
    drawHair(c, A, w);
    drawHat(c, A, w);
    drawBrows(c, A, dk);
    drawGlasses(c, A);
  }
  function drawEyes(c, A, sk) {
    var f = A.c, p = A.p, t = A.turn, kid = f.age < 0.12, bl = A.bl > 0 ? Math.abs(A.bl / 0.16 * 2 - 1) : 1, s, ink = shade(sk, -0.72);
    for (s = -1; s <= 1; s += 2) {
      if (f.glasses === 'patch' && s === 1) continue;
      var near = 1 - s * t * 0.16, x = s * 21.5 + t * 13, y = -3, rx = (kid ? 15 : 13.4) * near, ry = kid ? 17.5 : 15.6;
      var lid = clamp(p.lid + (s === 1 ? p.lidR : 0), 0, 1.5) * bl, open = Math.min(1, lid), big = lid > 1 ? 1 + (lid - 1) * 0.55 : 1;
      rx *= 0.96 + 0.04 * big; ry *= big;
      if (open < 0.14) {     // shut: a happy arc, squeezed ">" "<" or a flat line
        c.strokeStyle = ink; c.lineWidth = 4.4; c.beginPath();
        if (p.low > 0.5 && p.mc < 0) { c.moveTo(x + s * rx, y - 5); c.lineTo(x - s * rx * 0.5, y + 3); c.lineTo(x + s * rx, y + 11); }
        else { c.moveTo(x - rx, y + 4); c.quadraticCurveTo(x, y + 12, x + rx, y + 4); }
        c.stroke(); continue;
      }
      c.save();
      c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fillStyle = f.glow ? mix('#2a1c1c', f.glow, 0.18) : '#fdf8ee'; c.fill(); c.clip();
      var ix = x + A.gx * rx * 0.46 + p.gx * 5, iy = y + A.gy * ry * 0.4 + p.gy * 6 + 1, ir = (kid ? 9.6 : 8.2) * (0.8 + 0.2 * p.pup) * (big > 1.1 ? 0.92 : 1), pr = Math.max(1.5, 4.9 * p.pup);
      if (f.clockEye && s === 1) { disc(c, x, y, 13, '#f2e2b8'); c.strokeStyle = '#5a3d1a'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 11.5, 0, TAU); c.stroke(); line(c, x, y, x + Math.sin(A.t * 2.4) * 9, y - Math.cos(A.t * 2.4) * 9, '#2a1a10', 2.4); line(c, x, y, x + Math.sin(A.t * 0.3) * 6, y - Math.cos(A.t * 0.3) * 6, '#8d1f1f', 3); }
      else if (f.glow) { glow(c, ix, iy, 20, f.glow, 0.95); disc(c, ix, iy, 5.4 * p.pup, '#fffdf2'); }
      else {
        var iris = f.eyes || (hash(A.id.charCodeAt(0) + A.id.length) > 0.5 ? '#6a4524' : '#4d6b52');
        disc(c, ix, iy, ir + 1.2, shade(iris, -0.5)); disc(c, ix, iy, ir, iris); c.fillStyle = shade(iris, 0.35); c.beginPath(); c.arc(ix, iy, ir * 0.82, 0.3, PI - 0.3); c.fill();
        disc(c, ix, iy, pr, '#120c0b');
        disc(c, ix - 3.4, iy - 4, 2.9 + (p.pup > 1.1 ? 1 : 0), 'rgba(255,255,255,.96)'); disc(c, ix + 3, iy + 3.4, 1.4, 'rgba(255,255,255,.75)');
      }
      c.fillStyle = 'rgba(70,30,40,.2)'; c.fillRect(x - rx, y - ry, rx * 2, 6 + (1 - open) * ry);
      // upper lid as skin, tilted with the brow (angry: down to the nose, sad: down to the outside)
      var tl = clamp(-p.browIn / 15, -1, 1) * 6.5, cut = y - ry + (1 - open) * ry * 1.75, yL = cut + (s < 0 ? -tl : tl), yR = cut + (s < 0 ? tl : -tl);
      c.fillStyle = shade(sk, -0.1); c.beginPath(); c.moveTo(x - rx - 3, y - ry - 9); c.lineTo(x + rx + 3, y - ry - 9); c.lineTo(x + rx + 3, yR); c.quadraticCurveTo(x, cut - 3.5, x - rx - 3, yL); c.closePath(); c.fill();
      c.strokeStyle = ink; c.lineWidth = 3.4; c.beginPath(); c.moveTo(x - rx - 3, yL); c.quadraticCurveTo(x, cut - 3.5, x + rx + 3, yR); c.stroke();
      if (p.low > 0.04) { var lo = y + ry - p.low * ry * 0.85; c.fillStyle = shade(sk, -0.03); c.beginPath(); c.moveTo(x - rx - 3, y + ry + 4); c.lineTo(x + rx + 3, y + ry + 4); c.lineTo(x + rx + 3, lo + 3); c.quadraticCurveTo(x, lo - 5, x - rx - 3, lo + 3); c.closePath(); c.fill(); c.strokeStyle = shade(sk, -0.32); c.lineWidth = 1.8; c.beginPath(); c.moveTo(x - rx, lo + 2); c.quadraticCurveTo(x, lo - 5, x + rx, lo + 2); c.stroke(); }
      c.restore();
      c.strokeStyle = shade(sk, -0.6); c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.stroke();
      if (open > 0.9) { c.lineWidth = 3.8; c.strokeStyle = ink; c.beginPath(); c.ellipse(x, y, rx, ry, 0, PI * 1.1, PI * 1.9); c.stroke(); }
      if (f.lash) for (var i = 0; i < 3; i++) { var a = (s > 0 ? -0.15 : PI + 0.15) - s * i * 0.32, ly = open > 0.9 ? Math.sin(a) * ry : -ry + (1 - open) * ry * 1.75; line(c, x + Math.cos(a) * rx, y + ly, x + Math.cos(a) * (rx + 7), y + ly - 5, ink, 2.6); }
    }
  }
  function drawBrows(c, A, dk) {
    var f = A.c, p = A.p, t = A.turn, col = f.trunk || f.stone ? shade(f.skin, -0.45) : shade(f.hair, f.age > 0.7 ? -0.2 : -0.3), th = (f.fem ? 5 : (f.age > 0.5 ? 9.5 : 7.5)) * (f.age < 0.12 ? 0.8 : 1), s, i;
    if (f.hat === 'helmet' || f.hat === 'cap' || f.hat === 'bandana') col = shade(col, -0.15);
    for (s = -1; s <= 1; s += 2) {
      var x = s * 22 + t * 14, up = p.browY + (s === 1 ? p.browAs : -Math.max(0, p.browAs) * 0.15), y = -25 - up - (p.lid > 1 ? (p.lid - 1) * 14 : 0);
      if (f.hat && f.hat !== 'crown') y = Math.max(y, -40 + (y + 40) * 0.35);          // brows stay readable below the brim
      var xi = x - s * 14, xo = x + s * 15, yi = y - p.browIn * 0.75, yo = y + p.browIn * 0.38 + 2;
      c.lineCap = 'round'; c.strokeStyle = col; c.lineWidth = th; c.beginPath(); c.moveTo(xi, yi); c.quadraticCurveTo(x + s * 2, Math.min(yi, yo) - 5 + Math.max(0, -p.browIn) * 0.3, xo, yo); c.stroke();
      if (f.age > 0.7 && !f.fem) for (i = 0; i < 4; i++) { var u = i / 3; line(c, lerp(xi, xo, u), lerp(yi, yo, u) - 4, lerp(xi, xo, u) + s * 4, lerp(yi, yo, u) - 9, col, 3); }
    }
    if (p.browIn < -8) { line(c, -5 + t * 15, -16, -4 + t * 15, -27, dk, 2.4); line(c, 5 + t * 15, -16, 4 + t * 15, -27, dk, 2.4); }
  }
  function drawNose(c, A, sk, dk) {
    var f = A.c, t = A.turn, p = A.p, x = t * 20, y = 13, big = f.fem || f.age < 0.12 ? 0.68 : (f.age > 0.5 ? 1.22 : 1), i, s;
    if (f.trunk) {
      for (s = -1; s <= 1; s += 2) { c.strokeStyle = '#efe5cc'; c.lineWidth = 11; c.beginPath(); c.moveTo(s * 28 + t * 12, 34); c.quadraticCurveTo(s * 42 + t * 12, 66, s * 56 + t * 12, 50); c.stroke(); }
      var sw = Math.sin(A.t * 1.6) * 9, pts = []; for (i = 0; i < 12; i++) { var u = i / 11; pts.push([x + Math.sin(u * 2.2) * sw * 1.6 + p.mc * u * u * 30, 8 + u * (96 - Math.abs(p.mc) * 14) - A.mo * u * u * 26]); }
      for (i = 1; i < 12; i++) line(c, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], dk, 36 - i * 1.6);
      for (i = 1; i < 12; i++) line(c, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], shade(sk, i % 2 ? 0.05 : -0.1), 31 - i * 1.5);
      return;
    }
    oval(c, x, y, 10.5 * big, 8.6 * big, shade(sk, -0.12)); oval(c, x - 0.5, y - 1.5, 9.6 * big, 7.8 * big, f.age > 0.5 && !f.stone ? mix(sk, '#d2503a', 0.28) : sk);
    oval(c, x - 3 * big, y - 4.5 * big, 3.6 * big, 2.2 * big, shade(sk, 0.42));
    c.strokeStyle = dk; c.lineWidth = 2.2; c.beginPath(); c.arc(x, y - 1, 9.6 * big, 0.25, PI - 0.25); c.stroke();
    if (p.browIn < -8 || p.mx < -0.65) { line(c, x - 9, y - 10, x - 4, y - 13, dk, 2.2); line(c, x + 9, y - 10, x + 4, y - 13, dk, 2.2); }
  }
  function drawMouth(c, A, mo, sk, dk) {
    var f = A.c, p = A.p, t = A.turn; if (f.trunk) return;
    var cx = t * 14 + p.mx * 5, cy = 35, w = 19 * clamp(p.mw + A.mvw, 0.4, 1.6), mc = p.mc, sx = p.mx, ink = shade(sk, -0.72);
    var lx = cx - w, rx = cx + w, ly = cy - mc * 8 + Math.max(0, sx) * 5, ry = cy - mc * 8 - sx * 6, open = Math.max(0, mo) * 27;
    if (mo < 0.07) {
      c.strokeStyle = ink; c.lineWidth = 4.2; c.beginPath(); c.moveTo(lx, ly); c.quadraticCurveTo(cx, cy + mc * 9, rx, ry); c.stroke();
      if (Math.abs(mc) > 0.4) { c.lineWidth = 2.6; c.beginPath(); c.moveTo(rx - 1, ry - 4); c.quadraticCurveTo(rx + 5, ry, rx + 2, ry + 4); c.moveTo(lx + 1, ly - 4); c.quadraticCurveTo(lx - 5, ly, lx - 2, ly + 4); c.stroke(); }
      if (f.beard !== 'full') line(c, cx - 6, cy + 13 + mc * 4, cx + 6, cy + 13 + mc * 4, rgba(dk, 0.45), 2);
      return;
    }
    var top = cy + mc * 6 - open * 0.28, bot = cy + mc * 6 + open * 1.15 + 3;
    function shape() {
      c.beginPath(); c.moveTo(lx, ly); c.quadraticCurveTo(cx, top - mc * 2, rx, ry);
      c.bezierCurveTo(rx + 1 - Math.max(0, mc) * 2, ry + open * 0.8 + 3, cx + w * 0.62, bot, cx, bot); c.bezierCurveTo(cx - w * 0.62, bot, lx - 1 + Math.max(0, mc) * 2, ly + open * 0.8 + 3, lx, ly); c.closePath();
    }
    shape(); c.fillStyle = '#3d0f12'; c.fill();
    c.save(); shape(); c.clip();
    if (mo > 0.18) oval(c, cx + sx * 4, bot - 1, w * 0.66, open * 0.42, '#d8605f');
    var th = Math.max(p.mt, A.talk > 0 ? 0.5 : 0);
    if (th > 0.15) {
      c.fillStyle = f.age > 0.9 ? '#efe4c8' : '#fbf6ea'; var hh = 4 + 5.5 * th; c.beginPath(); c.moveTo(lx, ly - 6); c.lineTo(lx, ly + 2); c.quadraticCurveTo(cx, top + (cy - ly) * 0.5 + hh + 1, rx, ry + 2); c.lineTo(rx, ry - 6); c.quadraticCurveTo(cx, top - 14, lx, ly - 6); c.fill();
      if (p.mc < -0.5 && p.mt > 0.8) { poly(c, [lx, bot + 3, lx + 3, bot - 7, rx - 3, bot - 7, rx, bot + 3], c.fillStyle); for (var i = -2; i <= 2; i++) line(c, cx + i * w * 0.34, top - 6, cx + i * w * 0.34, bot + 2, 'rgba(90,60,50,.55)', 1.6); }
      if (f.scar) rect(c, cx + 5, top - 6, 7, 16, '#d9a13a');
    }
    c.restore(); shape(); c.strokeStyle = f.fem ? mix(shade(sk, -0.5), '#a8242a', 0.55) : ink; c.lineWidth = f.fem ? 4 : 3.2; c.stroke();
    if (mc > 0.6) { c.lineWidth = 2.4; c.strokeStyle = dk; c.beginPath(); c.arc(lx - 3, ly, 6, PI * 0.65, PI * 1.35); c.stroke(); c.beginPath(); c.arc(rx + 3, ry, 6, -PI * 0.35, PI * 0.35); c.stroke(); }
  }
  function drawBeard(c, A, mo) {
    var f = A.c, b = f.beard, h = f.hair, t = A.turn, d = shade(h, -0.35), i, x = t * 17, dr = mo * 24;
    if (!b || b === 'none' || b === 'stubble') return;
    if (b === 'full') {
      c.fillStyle = h; c.beginPath(); c.moveTo(-headW(f) - 1 + t * 3, 0); c.bezierCurveTo(-60, 44, -42 + t * 9, 84 + dr, t * 10, 92 + dr); c.bezierCurveTo(42 + t * 9, 84 + dr, 60, 44, headW(f) + 1 + t * 3, 0);
      c.quadraticCurveTo(44 + t * 5, 22, 29 + x, 25); c.quadraticCurveTo(x, 18, -29 + x, 25); c.quadraticCurveTo(-44 + t * 5, 22, -headW(f) - 1 + t * 3, 0); c.closePath(); c.fill(); c.strokeStyle = d; c.lineWidth = 2; c.stroke();
      for (i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 11 + t * 10, 62 + dr - Math.abs(i) * 4); c.quadraticCurveTo(i * 10 + t * 10 + 3, 72 + dr, i * 8 + t * 10, 82 + dr - Math.abs(i) * 5); c.stroke(); }
      oval(c, x + A.p.mx * 4, 36 + dr * 0.34, 24 * clamp(A.p.mw, 0.7, 1.4), 9 + dr * 0.7, shade(f.skin, -0.06));
      return;
    }
    if (b === 'goatee') { var tw = Math.sin(A.t * 3) * 0.8; c.fillStyle = h; c.beginPath(); c.moveTo(x - 11, 51 + dr); c.quadraticCurveTo(x, 47 + dr, x + 11, 51 + dr); c.quadraticCurveTo(x + 7, 72 + dr, x + tw, 82 + dr); c.quadraticCurveTo(x - 7, 72 + dr, x - 11, 51 + dr); c.fill(); }
    drawTache(c, A, b === 'moustache' ? 1.18 : 0.7);
  }
  function drawTache(c, A, big) {
    var f = A.c, p = A.p, h = f.beard === 'full' ? shade(f.hair, 0.1) : f.hair, d = shade(f.hair, -0.35), x = A.turn * 17, s, i, lift = p.mc * 4 + p.browY * 0.12, tw = Math.sin(A.t * 3) * 0.8 + (A.talk > 0 ? Math.sin(A.t * 17) * 1.6 : 0);
    for (s = -1; s <= 1; s += 2) {
      c.fillStyle = h; c.beginPath(); c.moveTo(x, 20); c.bezierCurveTo(x + s * 13 * big, 15, x + s * 28 * big, 21 - lift, x + s * 37 * big, 29 - lift * 1.9 + tw * s); c.bezierCurveTo(x + s * 27 * big, 34 - lift, x + s * 11 * big, 33, x, 26); c.closePath(); c.fill(); c.strokeStyle = d; c.lineWidth = 1.8; c.stroke();
      for (i = 1; i < 4; i++) line(c, x + s * i * 6 * big, 21, x + s * i * 8.4 * big, 30 - lift * 0.5, d, 1.3);
    }
  }
  function drawHair(c, A, w) {
    var f = A.c, h = f.hair, st = f.hairStyle, t = A.turn, d = shade(h, -0.3), l = shade(h, 0.22), i, a;
    if (st === 'bald' || f.trunk) { if (!f.trunk && !f.hat) oval(c, -14 + t * 14, -44, 13, 6, 'rgba(255,255,255,.35)', -0.3); return; }
    c.fillStyle = h; c.strokeStyle = d; c.lineWidth = 2.2;
    if (st === 'spiky') { c.beginPath(); c.moveTo(-w - 3, -4); for (i = 0; i <= 8; i++) { a = PI + i / 8 * PI; var r = i % 2 ? 84 : 58; c.lineTo(Math.cos(a) * r * 0.86 + (i % 2 ? Math.sin(A.t * 2 + i) * 2 : 0), Math.sin(a) * r - 6); } c.lineTo(w + 3, -4); c.quadraticCurveTo(w - 8, -34, 18 + t * 12, -36); c.lineTo(4 + t * 12, -28); c.lineTo(-12 + t * 12, -38); c.quadraticCurveTo(-w + 8, -34, -w - 3, -4); c.fill(); c.stroke(); return; }
    if (st === 'curly') { for (i = 0; i <= 10; i++) { a = PI * 0.96 + i / 10 * PI * 1.08; disc(c, Math.cos(a) * (w + 3), Math.sin(a) * 58 - 2, 17, d); } for (i = 0; i <= 10; i++) { a = PI * 0.96 + i / 10 * PI * 1.08; disc(c, Math.cos(a) * (w + 2), Math.sin(a) * 57 - 3, 14.6, h); disc(c, Math.cos(a) * (w + 2) - 4, Math.sin(a) * 57 - 7, 4.5, l); } for (i = -2; i <= 2; i++) disc(c, i * 17 + t * 10, -45 + Math.abs(i) * 3, 13, h); return; }
    if (st === 'bun') { disc(c, -t * 6, -72 + Math.sin(A.t * 2) * 0.8, 23, d); disc(c, -t * 6, -73, 20.5, h); c.strokeStyle = d; c.beginPath(); c.arc(-t * 6, -73, 13, 0.6, 3.6); c.stroke(); line(c, -30 - t * 6, -66, 28 - t * 6, -82, '#b9763a', 4); c.fillStyle = h; c.strokeStyle = d; c.lineWidth = 2.2; }
    var pa = (f.fem ? -14 : 14) + t * 16, sb = st === 'short' ? 0 : 14;
    c.beginPath(); c.moveTo(-w - 4, sb); c.bezierCurveTo(-w - 8, -46, -34, -69, 0, -68); c.bezierCurveTo(34, -69, w + 8, -46, w + 4, sb);
    c.quadraticCurveTo(w - 3, -20, w - 12, -26); c.quadraticCurveTo(24 + pa * 0.4, -31, pa, -47); c.quadraticCurveTo(-26 + pa * 0.3, -30, -w + 12, -24); c.quadraticCurveTo(-w + 3, -18, -w - 4, sb); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = rgba(l, 0.8); c.lineWidth = 3; c.beginPath(); c.moveTo(-30 + t * 8, -53); c.quadraticCurveTo(-12 + t * 8, -62, 8 + t * 8, -62); c.stroke();
    if (st === 'long' || st === 'bob') for (i = -1; i <= 1; i += 2) { c.fillStyle = h; c.beginPath(); c.moveTo(i * (w - 9), -30); c.quadraticCurveTo(i * (w + 14), 0, i * (w + 6), st === 'bob' ? 48 : 70); c.quadraticCurveTo(i * (w - 5), 40, i * (w - 2), 4); c.closePath(); c.fill(); c.strokeStyle = d; c.lineWidth = 2; c.stroke(); }
    if (st === 'ponytail') oval(c, -34 - t * 6, -46, 8, 11, '#d8452e', 0.6);
  }
  function drawGlasses(c, A) {
    var f = A.c, g = f.glasses, t = A.turn, s, x; if (!g || g === 'none') return;
    if (g === 'round') {
      for (s = -1; s <= 1; s += 2) { x = s * 21.5 + t * 13; c.fillStyle = 'rgba(215,235,255,.1)'; c.beginPath(); c.arc(x, -2, 21, 0, TAU); c.fill(); c.strokeStyle = '#2d2428'; c.lineWidth = 4; c.stroke(); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; c.beginPath(); c.arc(x, -2, 16, PI * 1.12, PI * 1.38); c.stroke(); line(c, s * 42 + t * 13, -4, s * 51 - t * 4, -7, '#2d2428', 3.6); }
    } else if (g === 'monocle') { x = 21.5 + t * 13; c.strokeStyle = '#d9a441'; c.lineWidth = 4; c.beginPath(); c.arc(x, -2, 19.5, 0, TAU); c.stroke(); c.lineWidth = 2; c.beginPath(); c.moveTo(x + 14, 12); c.quadraticCurveTo(x + 34, 50 + Math.sin(A.t * 2) * 4, x + 20, 92); c.stroke(); }
    else if (g === 'patch') { x = 21.5 + t * 13; line(c, -46 + t * 6, -34, 50, 12, '#17110f', 4); c.fillStyle = '#17110f'; c.beginPath(); c.moveTo(x - 16, -13); c.quadraticCurveTo(x, -20, x + 16, -13); c.quadraticCurveTo(x + 15, 14, x, 16); c.quadraticCurveTo(x - 15, 14, x - 16, -13); c.fill(); line(c, x - 7, -4, x + 7, 6, '#6b5a50', 2); line(c, x + 7, -4, x - 7, 6, '#6b5a50', 2); }
    else if (g === 'goggles') {      // pushed up on the helmet, so that the eyes can act
      var y = f.gogglesDown ? -2 : -55; line(c, -50, y, 50, y, '#2b1f19', 10);
      for (s = -1; s <= 1; s += 2) { x = s * 21 + t * 12; oval(c, x, y, 20, 15.5, '#241a15'); c.fillStyle = lg(c, x - 14, y - 12, x + 14, y + 12, [0, '#bdfcff', 0.45, '#3fbfd0', 1, '#15505e']); c.beginPath(); c.ellipse(x, y, 15.5, 11.5, 0, 0, TAU); c.fill(); c.strokeStyle = '#b98a4a'; c.lineWidth = 2.6; c.stroke(); poly(c, [x - 9, y + 5, x - 2, y - 9, x + 3, y - 9, x - 4, y + 5], 'rgba(255,255,255,.5)'); }
      line(c, -4 + t * 12, y, 4 + t * 12, y, '#b98a4a', 5);
    }
  }
  function drawHat(c, A, w) {
    var f = A.c, k = f.hat, t = A.turn, ac = f.accent || '#c8372d', d = shade(ac, -0.4), i, tx = t * 9; if (!k || k === 'none') return;
    c.lineJoin = 'round';
    if (k === 'cap') { c.fillStyle = lg(c, 0, -84, 0, -28, [0, shade(ac, 0.15), 1, shade(ac, -0.12)]); c.beginPath(); c.moveTo(-w - 4, -27); c.bezierCurveTo(-w - 6, -92, w + 6, -92, w + 4, -27); c.quadraticCurveTo(tx, -45, -w - 4, -27); c.fill(); c.strokeStyle = d; c.lineWidth = 2.6; c.stroke(); disc(c, 0, -77, 4.5, d); box(c, -14 + tx, -71, 28, 19, 4, '#f3e6c4', d, 1.5); line(c, -7 + tx, -57, 7 + tx, -66, '#3a4a56', 4); disc(c, 8 + tx, -66, 4, '#3a4a56');
      c.fillStyle = shade(ac, -0.22); c.beginPath(); c.moveTo(-38 + tx, -43); c.quadraticCurveTo(tx * 1.5, -56, 38 + tx, -43); c.quadraticCurveTo(48 + tx * 2.4, -31, 30 + tx * 2.6, -34); c.quadraticCurveTo(tx * 2.6, -41, -30 + tx * 2.6, -34); c.quadraticCurveTo(-48 + tx * 2.4, -31, -38 + tx, -43); c.fill(); c.stroke(); }
    else if (k === 'helmet') { c.fillStyle = rg(c, -18 + tx, -62, 6, 92, [0, '#9aab64', 0.5, '#5d6b3a', 1, '#333d1e']); c.beginPath(); c.moveTo(-w - 9, -12); c.bezierCurveTo(-w - 14, -98, w + 14, -98, w + 9, -12); c.quadraticCurveTo(w - 2, -32, 30 + tx, -37); c.quadraticCurveTo(tx, -42, -30 + tx, -37); c.quadraticCurveTo(-w + 2, -32, -w - 9, -12); c.fill(); c.strokeStyle = '#242c14'; c.lineWidth = 2.8; c.stroke(); for (i = -1; i <= 1; i += 2) { c.fillStyle = '#3b2b20'; c.beginPath(); c.moveTo(i * (w + 8), -16); c.quadraticCurveTo(i * (w + 11), 12, i * (w - 2), 26); c.quadraticCurveTo(i * (w - 8), 4, i * (w - 5), -20); c.fill(); } }
    else if (k === 'hood') { c.fillStyle = f.top; c.beginPath(); c.moveTo(-w - 17, 60); c.bezierCurveTo(-w - 32, -60, -36, -102, 4, -98); c.bezierCurveTo(46, -100, w + 32, -60, w + 17, 60); c.bezierCurveTo(w + 6, 10, w + 4, -44, tx, -56); c.bezierCurveTo(-w - 4, -44, -w - 6, 10, -w - 17, 60); c.fill(); c.strokeStyle = shade(f.top, -0.45); c.lineWidth = 2.8; c.stroke(); oval(c, tx, -42, 47, 16, 'rgba(10,5,25,.28)'); }
    else if (k === 'tophat') { poly(c, [-34 + tx, -48, -41 + tx * 0.4, -136, 41 + tx * 0.4, -136, 34 + tx, -48], '#17121c'); oval(c, tx * 0.4, -136, 41, 6, '#2a2233'); poly(c, [-35 + tx, -54, -37 + tx * 0.9, -72, 37 + tx * 0.9, -72, 35 + tx, -54], ac); gearShape(c, 20 + tx, -64, 14, 8, '#f0cf7a', A.t * 0.8); oval(c, tx, -47, 66, 11, '#0f0b13'); line(c, -28 + tx, -78, -33 + tx * 0.4, -126, 'rgba(255,255,255,.18)', 3); }
    else if (k === 'crown') { c.fillStyle = lg(c, -40, -90, 40, -40, [0, shade(ac, 0.4), 0.5, ac, 1, shade(ac, -0.35)]); c.beginPath(); c.moveTo(-43 + tx * 0.4, -44); c.lineTo(-52 + tx * 0.2, -90); c.lineTo(-27 + tx * 0.4, -66); c.lineTo(tx * 0.6, -102); c.lineTo(27 + tx * 0.4, -66); c.lineTo(52 + tx * 0.2, -90); c.lineTo(43 + tx * 0.4, -44); c.quadraticCurveTo(tx, -56, -43 + tx * 0.4, -44); c.fill(); c.strokeStyle = d; c.lineWidth = 2.8; c.stroke(); disc(c, tx * 0.8, -67, 6.5, '#b3202c'); disc(c, -25 + tx * 0.7, -61, 4.5, '#5fb6c9'); disc(c, 25 + tx * 0.7, -61, 4.5, '#5fb6c9'); }
    else if (k === 'captain') { c.fillStyle = lg(c, 0, -96, 0, -44, [0, shade(f.top, 0.24), 1, f.top]); c.beginPath(); c.moveTo(-w - 2, -48); c.quadraticCurveTo(-w - 27, -76, -44, -88); c.quadraticCurveTo(0, -104, 44, -88); c.quadraticCurveTo(w + 27, -76, w + 2, -48); c.closePath(); c.fill(); c.strokeStyle = shade(f.top, -0.5); c.lineWidth = 2.6; c.stroke(); box(c, -w - 3, -56, (w + 3) * 2, 16, 6, shade(f.top, -0.35)); c.strokeStyle = ac; c.lineWidth = 3.6; c.beginPath(); c.moveTo(-w - 1, -45); c.quadraticCurveTo(tx, -37, w + 1, -45); c.stroke(); anchorShape(c, tx, -72, 0.27, ac); c.fillStyle = '#14111a'; c.beginPath(); c.moveTo(-38 + tx, -42); c.quadraticCurveTo(tx * 1.6, -47, 38 + tx, -42); c.quadraticCurveTo(tx * 2.2, -24, -38 + tx, -42); c.fill(); }
    else if (k === 'straw') { var y0 = '#e0bd6d'; oval(c, tx * 0.4, -41, 84, 15, shade(y0, -0.35)); oval(c, tx * 0.4, -44, 84, 14, y0); c.fillStyle = shade(y0, 0.12); c.beginPath(); c.moveTo(-41 + tx, -48); c.bezierCurveTo(-39 + tx, -100, 39 + tx, -100, 41 + tx, -48); c.quadraticCurveTo(tx, -38, -41 + tx, -48); c.fill(); c.strokeStyle = '#a8412c'; c.lineWidth = 9; c.beginPath(); c.moveTo(-40 + tx, -55); c.quadraticCurveTo(tx, -45, 40 + tx, -55); c.stroke(); for (i = -3; i <= 3; i++) line(c, i * 11 + tx, -63, i * 8 + tx, -83 + Math.abs(i) * 2, shade(y0, -0.3), 1.6); }
    else if (k === 'bandana' || k === 'headscarf') { var hs = k === 'headscarf' ? 8 : -20; c.fillStyle = lg(c, 0, -76, 0, -24, [0, shade(ac, 0.14), 1, shade(ac, -0.14)]); c.beginPath(); c.moveTo(-w - 5, hs); c.bezierCurveTo(-w - 9, -88, w + 9, -88, w + 5, hs); c.quadraticCurveTo(w - 4, -34, 26 + tx, -40); c.quadraticCurveTo(tx, -46, -26 + tx, -40); c.quadraticCurveTo(-w + 4, -34, -w - 5, hs); c.fill(); c.strokeStyle = shade(ac, -0.45); c.lineWidth = 2.4; c.stroke(); for (i = 0; i < 7; i++) disc(c, -36 + i * 12 + tx * 0.6, i % 2 ? -65 : -53, 3, 'rgba(255,255,255,.7)'); if (k === 'bandana') { poly(c, [-w - 2, -26, -w - 28, -36 + Math.sin(A.t * 5) * 3, -w - 20, -17], shade(ac, -0.15)); poly(c, [-w - 2, -26, -w - 25, -6 + Math.sin(A.t * 5 + 1) * 3, -w - 10, -8], shade(ac, -0.25)); } }
    else if (k === 'knight') { c.fillStyle = ac; c.beginPath(); c.moveTo(-4, -78); c.bezierCurveTo(-20 - t * 20, -128, -62 - t * 20, -116 + Math.sin(A.t * 3) * 5, -78, -78 + Math.sin(A.t * 3 + 1) * 6); c.bezierCurveTo(-52, -92, -24, -88, 5, -76); c.fill(); c.fillStyle = lg(c, -50, 0, 50, 0, [0, '#8e97a8', 0.4, '#4a505c', 1, '#23262d']); c.beginPath(); c.moveTo(-w - 10, 34); c.bezierCurveTo(-w - 16, -100, w + 16, -100, w + 10, 34); c.lineTo(w - 7, 28); c.quadraticCurveTo(w - 4, -22, 30 + tx, -36); c.lineTo(5 + tx, -36); c.lineTo(3 + tx, 4); c.lineTo(-3 + tx, 4); c.lineTo(-5 + tx, -36); c.lineTo(-30 + tx, -36); c.quadraticCurveTo(-w + 4, -22, -w + 7, 28); c.closePath(); c.fill(); c.strokeStyle = '#14161b'; c.lineWidth = 3; c.stroke(); for (i = -2; i <= 2; i++) disc(c, i * 17 + tx, -44 - (2 - Math.abs(i)) * 2, 2.8, '#b8c0cf'); }
    else if (k === 'miner') { c.fillStyle = '#d99a2b'; c.beginPath(); c.moveTo(-w - 7, -32); c.bezierCurveTo(-w - 8, -96, w + 8, -96, w + 7, -32); c.quadraticCurveTo(tx, -48, -w - 7, -32); c.fill(); c.strokeStyle = '#7a5210'; c.lineWidth = 2.6; c.stroke(); disc(c, tx * 1.5, -62, 13, '#4a4a48'); disc(c, tx * 1.5, -62, 9.5, '#fff6cf'); glow(c, tx * 1.5, -62, 46, '#ffe9a0', 0.55); }
  }

  // ------------------------------------------------------------------ the cat and the radio (same expression values)
  function drawCat(c, A) {
    if (RB.stageBodies && RB.stageBodies.beast && RB.stageBodies.beast(c, A, { calm: calm() })) return;
    var f = A.c, p = A.p, sk = f.skin, d = shade(sk, -0.45), t = A.turn, s, i, br = Math.sin(A.t * 2) * 1.5, puff = (A.expr === 'shocked' || A.expr === 'scared' || A.expr === 'angry') ? 1 : 0, tw = Math.sin(A.t * 2.2) * 14;
    c.save(); c.translate(-34, -26); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-44, 2, -52 + tw * 0.4, -40, -36 + tw, -76 - puff * 12); c.strokeStyle = d; c.lineWidth = 20 + puff * 12; c.stroke(); c.strokeStyle = sk; c.lineWidth = 15 + puff * 12; c.stroke(); c.restore();
    c.fillStyle = sk; c.beginPath(); c.moveTo(-40, 0); c.bezierCurveTo(-52, -52, -28, -84 - br, 4, -86 - br); c.bezierCurveTo(36, -84, 44, -42, 40, 0); c.closePath(); c.fill(); c.strokeStyle = d; c.lineWidth = 2.6; c.stroke(); oval(c, 6, -32, 19, 30, f.accent); for (i = 0; i < 3; i++) line(c, -38 + i * 2, -34 - i * 14, -20 + i * 3, -30 - i * 14, d, 5);
    for (s = -1; s <= 1; s += 2) oval(c, s * 15 + 5, -3, 15, 9, f.accent);
    c.save(); c.translate(6 + t * 6 + p.hx, -112 - br + p.hy); if (rigHead(c, A, 0.74)) { c.restore(); return; } c.rotate(p.tilt); c.scale(1 + p.sq, 1 - p.sq);
    var ear = p.browIn < -6 || p.browIn > 9 ? 0.5 : 0;
    for (s = -1; s <= 1; s += 2) { c.save(); c.translate(s * 27, -26); c.rotate(s * (0.15 + ear) + Math.sin(A.t * 3 + s) * 0.03); poly(c, [-15, 12, 0, -29, 15, 12], sk); c.strokeStyle = d; c.lineWidth = 2.6; c.stroke(); poly(c, [-7, 8, 0, -17, 7, 8], '#e79a8a'); c.restore(); }
    c.fillStyle = rg(c, -8, -8, 6, 60, [0, shade(sk, 0.2), 0.6, sk, 1, shade(sk, -0.15)]); c.beginPath(); c.ellipse(0, 0, 46, 38, 0, 0, TAU); c.fill(); c.strokeStyle = d; c.lineWidth = 2.6; c.stroke();
    for (i = -1; i <= 1; i++) line(c, i * 9, -35, i * 7, -22, d, 5);
    oval(c, t * 9, 15, 22, 14, f.accent);
    for (s = -1; s <= 1; s += 2) {
      var x = s * 19 + t * 9, o = clamp(p.lid + (s === 1 ? p.lidR : 0), 0, 1.4) * (A.bl > 0 ? 0.05 : 1), eh = 12.5 * Math.min(1.25, o);
      if (o < 0.15) { c.strokeStyle = '#3a2010'; c.lineWidth = 3.6; c.beginPath(); c.moveTo(x - 10, -3); c.quadraticCurveTo(x, p.mc > 0 ? -12 : 4, x + 10, -3); c.stroke(); continue; }
      oval(c, x, -4, 12.5, eh + 1, '#3a2010'); oval(c, x, -4, 11.5, eh, '#d9e26a'); c.save(); c.beginPath(); c.ellipse(x, -4, 11.5, eh, 0, 0, TAU); c.clip(); oval(c, x + A.gx * 4, -4 + A.gy * 3, clamp(3 + 5 * (p.pup - 0.5), 1.8, 9), 10.5, '#15100c'); disc(c, x + A.gx * 4 - 3, -9, 2.6, '#ffffff'); if (p.browIn < -6) poly(c, [x - 14, -20, x + 14, -20, x + 14, -9 - s * 5, x - 14, -9 + s * 5], sk); c.restore();
    }
    var mx = t * 11, mo = clamp(p.mo + A.mo * 0.7, 0, 1); c.strokeStyle = '#3a2010'; c.lineWidth = 2.8;
    if (mo > 0.12) { oval(c, mx, 21 + mo * 5, 8, 3 + mo * 9, '#4d1416'); oval(c, mx, 24 + mo * 9, 5, 2 + mo * 3, '#e27a78'); }
    c.beginPath(); c.moveTo(mx, 14); c.quadraticCurveTo(mx - 7, 20 + p.mc * 3, mx - 14, 17 - p.mc * 5); c.moveTo(mx, 14); c.quadraticCurveTo(mx + 7, 20 + p.mc * 3, mx + 14, 17 - p.mc * 5); c.stroke(); poly(c, [mx - 6, 7, mx + 6, 7, mx, 14], '#c9605a');
    for (s = -1; s <= 1; s += 2) for (i = 0; i < 3; i++) line(c, s * 26 + t * 8, 12 + i * 5, s * 58 + t * 6, 4 + i * 9 + Math.sin(A.t * 4 + i) * 1.5, 'rgba(255,250,235,.8)', 1.8);
    c.restore();
  }
  function drawRadio(c, A) {
    if (RB.stageBodies && RB.stageBodies.beast && RB.stageBodies.beast(c, A, { calm: calm() })) return;
    var f = A.c, p = A.p, v = A.mo, sk = f.skin, i, s, j = A.talk > 0 ? Math.sin(A.t * 38) * 1.6 : 0; c.save(); c.translate(j, 0); c.rotate(p.tilt * 0.35); c.scale(1 + p.sq, 1 - p.sq);
    line(c, 42, -126, 78, -206, '#b8bdc2', 4); disc(c, 78, -206, 6, '#e0573a');
    box(c, -76, -134, 152, 132, 20, lg(c, 0, -134, 0, 0, [0, shade(sk, 0.2), 1, shade(sk, -0.2)]), shade(sk, -0.55), 4); box(c, -64, -122, 128, 108, 12, f.accent, shade(f.accent, -0.4), 2);
    for (s = -1; s <= 1; s += 2) { var o = clamp(p.lid, 0.1, 1.3) * (A.bl > 0 ? 0.1 : 1); disc(c, s * 32, -88, 22, '#33261f'); oval(c, s * 32, -88, 17.5, 17.5 * Math.min(1.1, o), '#ffdf8a'); glow(c, s * 32, -88, 34, '#ffc24a', 0.35 + v * 0.4); if (o > 0.2) disc(c, s * 32 + A.gx * 7, -88 + A.gy * 5, 6.5 * p.pup, '#33160c'); line(c, s * 18, -118 - p.browY * 0.5 - p.browIn * 0.7, s * 48, -118 - p.browY * 0.5 + p.browIn * 0.5, '#33261f', 6); }
    box(c, -46, -58, 92, 34, 9, '#2a1d18'); c.strokeStyle = '#ffb84a'; c.lineWidth = 3.4; c.beginPath(); for (i = 0; i <= 20; i++) { var u = i / 10 - 1, y = -41 + p.mc * (0.5 - u * u) * 13 + Math.sin(i * 1.7 + A.t * 30) * v * 13 * (1 - u * u); if (i) c.lineTo(u * 40, y); else c.moveTo(-40, y); } c.stroke();
    c.restore();
  }

  // =================================================================== painted surfaces: brushed planes instead of outlines and smooth fills
  function cool(col, k) { return mix(col, '#2a1238', k); }
  function warm(col, k) { return mix(col, '#ffdf9c', k); }
  function dabS(c, x, y, len, w, a, col) {          // one tapered stroke
    var ca = Math.cos(a), sa = Math.sin(a), l = len / 2, h = w / 2; c.fillStyle = col; c.beginPath(); c.moveTo(x - ca * l, y - sa * l); c.lineTo(x - ca * l * 0.5 - sa * h, y - sa * l * 0.5 + ca * h); c.lineTo(x + ca * l * 0.7 - sa * h * 0.8, y + sa * l * 0.7 + ca * h * 0.8); c.lineTo(x + ca * l, y + sa * l); c.lineTo(x + ca * l * 0.4 + sa * h, y + sa * l * 0.4 - ca * h); c.lineTo(x - ca * l * 0.7 + sa * h * 0.7, y - sa * l * 0.7 - ca * h * 0.7); c.closePath(); c.fill();
  }
  var smallCv = null;
  // reads a finished drawing and paints it once more with strokes in its own colours: along the edges, elsewhere along a slow flow. Only for cached pictures.
  function repaint(cv, o) {
    var W = cv.width, H2 = cv.height, q = Math.min(1, 900 / Math.max(W, H2)), w = Math.max(8, Math.round(W * q)), h = Math.max(8, Math.round(H2 * q)), d, i, g, c = cv.getContext('2d'), x, y, p, gx, gy, m, a, le, r, u, j, R, G, B, L, seed = num(o.seed, 1), k = 0;
    if (!smallCv) smallCv = mkCanvas(w, h); smallCv.width = w; smallCv.height = h; g = smallCv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = true; g.drawImage(cv, 0, 0, w, h);
    try { d = g.getImageData(0, 0, w, h).data; } catch (e) { return; }
    function lum(X, Y) { X = X < 0 ? 0 : (X >= w ? w - 1 : X); Y = Y < 0 ? 0 : (Y >= h ? h - 1 : Y); var z = (Y * w + X) * 4; return d[z + 3] < 40 ? -30 : d[z] * 0.3 + d[z + 1] * 0.59 + d[z + 2] * 0.11; }
    function far(X, Y, z0) { X = Math.round(X); Y = Math.round(Y); if (X < 0 || Y < 0 || X >= w || Y >= h) return false; var z = (Y * w + X) * 4; return Math.abs(d[z] - d[z0]) + Math.abs(d[z + 1] - d[z0 + 1]) + Math.abs(d[z + 2] - d[z0 + 2]) > 54; }
    function crosses(X, Y, an, l2, z0) { var ca = Math.cos(an) * l2, sa = Math.sin(an) * l2, nx = -Math.sin(an) * l2 * 0.2, ny = Math.cos(an) * l2 * 0.2; return far(X + ca, Y + sa, z0) || far(X - ca, Y - sa, z0) || far(X + ca / 2, Y + sa / 2, z0) || far(X - ca / 2, Y - sa / 2, z0) || far(X + nx, Y + ny, z0) || far(X - nx, Y - ny, z0); }
    function rnd() { k++; var s = Math.sin(k * 12.9898 + seed * 78.233) * 43758.5453; return s - Math.floor(s); }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop';
    for (i = 0; i < o.n; i++) {
      x = Math.floor(rnd() * w); y = Math.floor(rnd() * h); p = (y * w + x) * 4; if (d[p + 3] < 120) continue;
      gx = lum(x + 2, y) - lum(x - 2, y); gy = lum(x, y + 2) - lum(x, y - 2); m = Math.sqrt(gx * gx + gy * gy); u = i / o.n;
      a = m > 16 ? Math.atan2(gx, -gy) : num(o.dir, -0.25) + Math.sin(x * 0.021 + seed) * 0.5 + Math.cos(y * 0.027 + seed * 2) * 0.4; a += (rnd() - 0.5) * 0.4;
      le = o.len * (0.5 + rnd() * 1.1) * (1.25 - u * 0.6) * (m > 40 ? 0.6 : 1);
      for (j = 0; j < 5 && crosses(x, y, a, le * q * 0.5, p); j++) le *= 0.55;            // a stroke never runs over a border of colour
      if (j > 4) continue; r = le * (0.1 + rnd() * 0.13) * (j ? 1.3 : 1);
      L = (rnd() - 0.5) * num(o.light, 26); j = (rnd() - 0.5) * num(o.hue, 16); R = clamp(d[p] + L + j, 0, 255) | 0; G = clamp(d[p + 1] + L * 0.95, 0, 255) | 0; B = clamp(d[p + 2] + L * 0.8 - j, 0, 255) | 0;
      dabS(c, x / q, y / q, le, r, a, 'rgba(' + R + ',' + G + ',' + B + ',' + (0.45 + rnd() * 0.45).toFixed(2) + ')');
    }
    c.restore();
  }
  // a dark brushed frame close to the lens (corners and lower edge), so that the picture has a near, a middle and a far
  var frameCv = null, frameKey = '';
  function drawFrame(c, W, seed, a) {
    var kk = Math.round(W) + '|' + seed, i, u, g, x, y, an; if (frameKey !== kk) {
      frameKey = kk; if (!frameCv) frameCv = mkCanvas(8, 8); frameCv.width = Math.round(W / 2); frameCv.height = 360; g = frameCv.getContext('2d'); g.scale(0.5, 0.5);
      for (i = 0; i < 260; i++) { u = hash(i * 1.7 + seed); var side = i % 4, dp = Math.pow(hash(i * 3.1 + seed), 2.2); if (side === 0) { x = dp * W * 0.16; y = u * 720; an = 1.35; } else if (side === 1) { x = W - dp * W * 0.16; y = u * 720; an = 1.8; } else if (side === 2) { x = u * W; y = 720 - dp * 110 * (0.35 + Math.abs(u - 0.5) * 1.8); an = 0.05; } else { x = u * W; y = dp * 90 * Math.abs(u - 0.5) * 2.2; an = -0.05; } dabS(g, x, y, 120 + hash(i) * 150, 22 + hash(i * 5) * 40, an + (hash(i * 7) - 0.5) * 0.5, i % 5 ? 'rgba(14,8,18,.2)' : 'rgba(46,22,24,.2)'); }
    }
    c.save(); c.globalAlpha = a; c.drawImage(frameCv, -W * 0.02, -14, W * 1.04, 748); c.restore();
  }

  // ------------------------------------------------------------------ torso: a cached painted picture per figure and turn
  var bodies = [], BQ = 4;
  function bodySprite(f, id, bt, tall) {
    var key = [id, bt, f.top, f.accent, f.outfit, f.build, tall].join(), i, cv, c, B = f.build || 1, shY = -208 * tall, hipY = -104 * tall, h = -shY, wide = Math.cos(bt * 1.05), shW = 53 * B * (0.82 + 0.18 * tall) * (0.18 + 0.82 * wide), x, y;
    for (i = 0; i < bodies.length; i++) if (bodies[i].key === key) { if (i) { var hit = bodies.splice(i, 1)[0]; bodies.unshift(hit); } return bodies[0]; }
    cv = mkCanvas(240 * BQ, (h + 40) * BQ); c = cv.getContext('2d'); c.setTransform(BQ, 0, 0, BQ, 120 * BQ, (h + 24) * BQ); c.lineCap = 'round'; c.lineJoin = 'round';
    drawBody(c, f, 0, shY, hipY, shW, B, { bt: bt, t: 0, ax: 0 });
    var top = f.top || '#666666', lit = warm(top, 0.42), dk = cool(top, 0.62), R = shW + 8, H1 = hipY - shY, cx = bt * shW * 0.4;
    c.globalCompositeOperation = 'source-atop';
    // key light from the upper left, shadow as a shape
    poly(c, [cx + 16, shY - 10, R + 20, shY - 10, R + 26, hipY + 150, cx + 4, hipY + 150, cx + 12, hipY - 10, cx + 2, shY + H1 * 0.62, cx + 19, shY + H1 * 0.36], rgba(dk, 0.46)); poly(c, [R * 0.62, shY + 4, R + 20, shY - 4, R + 26, hipY + 150, R * 0.5, hipY + 150, R * 0.42, shY + H1 * 0.7], rgba(dk, 0.42));
    poly(c, [-R - 6, shY + 12, -R * 0.42, shY - 6, -R * 0.2, shY + 11, -R * 0.52, shY + 30, -R - 8, shY + 42], rgba(lit, 0.55)); poly(c, [-R - 8, shY + 44, -R * 0.62, shY + 37, -R * 0.5, shY + H1 * 0.66, -R - 6, shY + H1 * 0.8], rgba(lit, 0.26));
    for (i = 0; i < 9; i++) { x = (hash(i * 3.3 + 1) - 0.5) * R * 1.7; y = shY + 30 + hash(i * 5.1) * (H1 - 26); var l2 = 16 + hash(i) * 26, s2 = x < cx ? 1 : -1; poly(c, [x, y, x + s2 * l2, y + 7 + hash(i * 7) * 9, x + s2 * l2 * 0.9, y + 12 + hash(i * 7) * 9], rgba(dk, 0.42)); poly(c, [x, y - 1.6, x + s2 * l2 * 0.86, y + 4 + hash(i * 7) * 8, x + s2 * l2 * 0.5, y + 1], rgba(lit, 0.3)); }
    poly(c, [-R - 20, hipY - 6, R + 20, hipY - 3, R + 20, hipY + 7, -R - 20, hipY + 3], rgba(dk, 0.34));
    repaint(cv, { n: 2600, len: 13 * BQ, seed: id.length + 3, dir: 1.25, light: 30, hue: 18 });
    c.globalCompositeOperation = 'source-atop'; for (i = 0; i < 26; i++) dabS(c, (hash(i * 2.3) - 0.5) * R * 2, shY + hash(i * 3.7) * (H1 + 20), 2 + hash(i) * 4, 0.9 + hash(i * 9), hash(i * 4) * 3, i % 3 ? rgba(warm(top, 0.6), 0.5) : rgba(dk, 0.7));       // dust and wear
    var o = { key: key, cv: cv, shW: shW, shY: shY, hipY: hipY, h: h }; bodies.unshift(o); if (bodies.length > 14) { var z = bodies.pop(); z.cv.width = z.cv.height = 1; } return o;
  }
  function turnStep(bt) { var a = Math.abs(bt), q = a < 0.2 ? 0 : (a < 0.48 ? 0.36 : 0.62); return bt < 0 ? -q : q; }
  function paintedBody(c, A, lean, shY, hipY, shW, B, tall) {
    var o = bodySprite(A.c, A.id, turnStep(A.bt), tall), kx = shW / o.shW, ky = (shY - 0) / o.shY, L = o.h + 24;
    c.save(); c.translate(0, hipY); c.transform(1, 0, -lean / (hipY - shY), 1, 0, 0); c.scale(kx, 1); c.translate(0, -hipY);      // leaning = shearing around the hip; the hem stays
    c.scale(1, ky); c.drawImage(o.cv, -120, -L, 240, o.cv.height / BQ); c.restore();
  }

  // ------------------------------------------------------------------ limbs of two flat-shaded parts, strokes along the form
  function limb(c, x0, y0, x1, y1, w0, w1, col, seed, n) {
    var dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy) || 1, a = Math.atan2(dy, dx), nx = -dy / l, ny = dx / l, up = nx * -0.6 + ny * -0.8 > 0 ? 1 : -1, i, u, v, dk = cool(shade(col, -0.18), 0.42), li = warm(col, 0.34); nx *= up; ny *= up; w0 /= 2; w1 /= 2;
    function P(t, k) { var w = lerp(w0, w1, t); return [x0 + dx * t + nx * w * k, y0 + dy * t + ny * w * k]; }
    function Q(list, fill) { var r = []; list.forEach(function (q) { var p = P(q[0], q[1]); r.push(p[0], p[1]); }); poly(c, r, fill); }
    Q([[-0.03, 0.9], [0.3, 1.04], [0.7, 0.98], [1.02, 0.94], [1.03, -0.9], [0.6, -1.05], [0.25, -1], [-0.04, -0.92]], col);
    Q([[-0.03, -0.25], [0.35, -0.42], [0.62, -0.12], [1.03, -0.3], [1.03, -0.92], [0.6, -1.05], [0.25, -1], [-0.04, -0.94]], dk);
    Q([[0.02, 0.9], [0.3, 1.02], [0.72, 0.96], [0.94, 0.9], [0.8, 0.5], [0.4, 0.6], [0.12, 0.42]], li);
    for (i = 0; i < n; i++) { u = hash(seed + i * 1.7); v = hash(seed + i * 2.9) * 1.7 - 0.85; var p = P(u, v), tone = v > 0.35 ? li : (v < -0.3 ? dk : col); dabS(c, p[0], p[1], 7 + hash(seed + i) * 11, 1.8 + hash(seed + i * 5) * 2.6, a + (hash(seed + i * 7) - 0.5) * 0.5, rgba(shade(tone, (hash(seed + i * 11) - 0.5) * 0.3), 0.7)); }
  }
  function paintedArm(c, f, x0, y0, x1, y1, sg, shape, ks, out) {
    var U = 61 * ks, F = 59 * ks, dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy) || 1, mx = U + F - 1; if (d > mx) { x1 = x0 + dx / d * mx; y1 = y0 + dy / d * mx; dx = x1 - x0; dy = y1 - y0; d = mx; } d = Math.max(6, d);
    var a = Math.atan2(dy, dx), q = Math.acos(clamp((U * U + d * d - F * F) / (2 * U * d), -1, 1)), e1 = [x0 + Math.cos(a + q) * U, y0 + Math.sin(a + q) * U], e2 = [x0 + Math.cos(a - q) * U, y0 + Math.sin(a - q) * U], k = out ? 0 : 0.6, e = (e1[0] * sg * 1.1 + e1[1] * k) > (e2[0] * sg * 1.1 + e2[1] * k) ? e1 : e2;
    var bare = f.outfit === 'overalls' || f.outfit === 'apron' || f.outfit === 'dress' || f.outfit === 'shirt', sl = f.top || '#666666', w = 27 * (0.7 + 0.3 * (f.build || 1)) * ks, sd = (f.id || f.outfit || 'x').length + sg * 3 + 5, i, m = [lerp(x0, e[0], 0.8), lerp(y0, e[1], 0.8)], ang = Math.atan2(y1 - e[1], x1 - e[0]), sk = f.skin;
    if (bare) { limb(c, x0, y0, e[0], e[1], w * 0.8, w * 0.7, sk, sd, 8); limb(c, e[0], e[1], x1, y1, w * 0.72, w * 0.5, sk, sd + 40, 12); limb(c, x0, y0, m[0], m[1], w * 1.14, w * 1.2, sl, sd + 80, 13); limb(c, lerp(x0, e[0], 0.7), lerp(y0, e[1], 0.7), lerp(x0, e[0], 0.86), lerp(y0, e[1], 0.86), w * 1.26, w * 1.28, shade(sl, -0.12), sd + 9, 4); }
    else {
      limb(c, x0, y0, e[0], e[1], w * 1.16, w * 1.0, sl, sd, 13); limb(c, e[0], e[1], x1, y1, w * 1.04, w * 0.76, sl, sd + 40, 13);
      for (i = -1; i < 2; i++) dabS(c, e[0] + i * 3, e[1] + i * 2.5, w * 0.9, 3, ang + 1.2 + i * 0.35, rgba(cool(shade(sl, -0.3), 0.5), 0.75));         // folds at the elbow
      if (f.outfit === 'stripes') for (i = 1; i < 6; i++) { var u = i / 6, far = i > 3, p = far ? [lerp(e[0], x1, (i - 3) / 3), lerp(e[1], y1, (i - 3) / 3)] : [lerp(x0, e[0], i / 3.4), lerp(y0, e[1], i / 3.4)], an = (far ? ang : Math.atan2(e[1] - y0, e[0] - x0)) + PI / 2; dabS(c, p[0], p[1], w * (1.14 - u * 0.3), 7, an, rgba(f.accent, 0.9)); }
      limb(c, lerp(e[0], x1, 0.74), lerp(e[1], y1, 0.74), lerp(e[0], x1, 0.93), lerp(e[1], y1, 0.93), w * 0.94, w * 0.98, f.outfit === 'uniform' ? f.accent : shade(sl, -0.24), sd + 70, 5);
    }
    var hf = f; if (f.gloves && f.bareHand !== (sg < 0 ? 'l' : 'r')) hf = f._gl || (f._gl = copyOf(f, { skin: f.gloves }));
    if (shape !== 'none') paintedHand(c, x1, y1, ang, sg, shape, hf, ks);
  }
  function paintedHand(c, x, y, ang, sg, shape, f, ks) {
    var sk = f.scarf ? '#5a4330' : (f.outfit === 'armor' ? shade(f.top, 0.04) : f.skin), dk = cool(shade(sk, -0.16), 0.4), li = warm(sk, 0.36), i;
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(ks * 1.16, ks * 1.16 * (sg > 0 ? 1 : -1)); c.lineCap = 'round';
    // a finger = two tapered segments with a lit and a dark side; b = how much it bends
    function finger(bx, by, a, len, w, b) {
      var x1 = bx + Math.cos(a) * len * 0.55, y1 = by + Math.sin(a) * len * 0.55, a2 = a + b, x2 = x1 + Math.cos(a2) * len * 0.5, y2 = y1 + Math.sin(a2) * len * 0.5, h = w / 2, n = [-Math.sin(a), Math.cos(a)], m = [-Math.sin(a2), Math.cos(a2)];
      poly(c, [bx + n[0] * h, by + n[1] * h, x1 + n[0] * h * 1.05, y1 + n[1] * h * 1.05, x2 + m[0] * h * 0.62, y2 + m[1] * h * 0.62, x2 + Math.cos(a2) * 2.4, y2 + Math.sin(a2) * 2.4, x2 - m[0] * h * 0.62, y2 - m[1] * h * 0.62, x1 - n[0] * h * 1.05, y1 - n[1] * h * 1.05, bx - n[0] * h, by - n[1] * h], sk);
      poly(c, [bx + n[0] * h, by + n[1] * h, x1 + n[0] * h * 1.05, y1 + n[1] * h * 1.05, x2 + m[0] * h * 0.62, y2 + m[1] * h * 0.62, x2 + m[0] * h * 0.05, y2 + m[1] * h * 0.05, x1 + n[0] * h * 0.2, y1 + n[1] * h * 0.2, bx + n[0] * h * 0.1, by + n[1] * h * 0.1], dk);
      line(c, bx - n[0] * h * 0.6, by - n[1] * h * 0.6, x1 - n[0] * h * 0.62, y1 - n[1] * h * 0.62, li, 1.5);
    }
    function palm(l, w, bend) { poly(c, [-7, -w * 0.72, 4, -w, l * 0.82, -w * 0.94, l, -w * 0.4, l * 0.98, w * 0.5, l * 0.72, w, 0, w * 0.86, -7, w * 0.62], sk); poly(c, [-7, w * 0.05, 5, w * 0.24, l * 0.6, w * 0.02, l, w * 0.3, l * 0.72, w, 0, w * 0.86, -7, w * 0.62], dk); poly(c, [-2, -w * 0.78, 5, -w * 0.98, l * 0.8, -w * 0.9, l * 0.6, -w * 0.42, 3, -w * 0.36], li); for (var j = 0; j < 7; j++) dabS(c, hash(j + 3) * l, (hash(j * 5) - 0.5) * w * 1.4, 7, 1.7, (hash(j) - 0.5) * 0.8, rgba(shade(sk, (hash(j * 9) - 0.5) * 0.5), 0.55)); }
    var held = HOLD[shape];
    if (held || shape === 'wrench' || shape === 'spoon' || shape === 'phone') {
      c.save(); if (sg < 0) c.scale(1, -1); c.rotate(-ang);
      if (held) held(c, f); else if (shape === 'wrench') { c.translate(12, -34); c.rotate(0.35); c.scale(0.95, 0.95); PROPS.wrench(c, 0); } else if (shape === 'spoon') { c.translate(10, -36); c.rotate(0.25); PROPS.spoon(c, 0); } else { poly(c, [-9, -30, 9, -32, 10, 11, -8, 12], '#1d2126'); poly(c, [-9, -30, -5, -30.5, -4, 11.6, -8, 12], '#59626c'); }
      c.restore(); shape = held && /mug|bowl|part|goggles/.test(shape) ? 'cup' : 'fist';
    }
    if (shape === 'open') { finger(2, -9, -1.12, 19, 8, 0.5); for (i = 0; i < 4; i++) finger(16 - Math.abs(i - 1.4) * 1.6, -8.4 + i * 5.7, -0.34 + i * 0.22, 25 - Math.abs(i - 1.2) * 3.4, 6.6, 0.12); palm(19, 12.4); }
    else if (shape === 'point') { palm(18, 11.6); finger(15, -7, -0.03, 32, 7.2, 0.04); for (i = 1; i < 4; i++) finger(16, -7 + i * 5.6, 0.5, 9, 6.6, 1.7); finger(3, -9, -0.5, 15, 7, 0.8); }
    else if (shape === 'cup') { palm(17, 12); for (i = 0; i < 4; i++) finger(14, -8.5 + i * 5.6, -0.2 + i * 0.1, 20 - Math.abs(i - 1.3) * 2, 6.8, 0.9); finger(2, -9, -0.8, 16, 7.6, 0.7); }
    else if (shape === 'fist') { palm(18, 12.4); for (i = 0; i < 4; i++) { finger(13, -9 + i * 5.9, 0.05, 11, 7, 2.4); } finger(3, 7, -0.55, 17, 7.6, -0.5); }
    else if (shape === 'back') { palm(19, 13); finger(2, -10, -0.9, 19, 8.4, 0.5); }
    else { palm(17, 10.6); for (i = 0; i < 4; i++) finger(14, -7.4 + i * 4.9, -0.06 + i * 0.07, 19 - Math.abs(i - 1.2) * 2.6, 6.2, 0.55); finger(3, -8, -0.5, 15, 7, 0.75); }
    c.restore();
  }
  // sitting: thighs come forward (the way the body faces), shins hang from the knee
  function sittingLegs(c, f, hipY, B, bt) {
    var col = f.bottom || '#333333', long = f.outfit === 'dress' || f.outfit === 'robe' || (f.outfit === 'apron' && f.fem), d = bt < 0 ? -1 : 1, fw = 26 + 30 * Math.min(1, Math.abs(bt) * 1.6), i;
    for (i = -1; i <= 1; i += 2) {
      var far = i * d < 0, hx = i * 13 * B, kx = i * 12 * B + d * fw, ky = hipY + 9 + (far ? -3 : 2), fx = kx + d * 3, k2 = far ? cool(col, 0.26) : col;
      if (long && !far) { poly(c, [hx - d * 22, hipY - 6, kx + d * 12, ky - 13, kx + d * 17, -20, hx - d * 4, -16], col); poly(c, [hx - d * 10, hipY + 16, kx + d * 4, ky + 6, kx + d * 17, -20, hx - d * 4, -16], cool(shade(col, -0.2), 0.3)); }
      else if (!long) { limb(c, kx, ky, fx, -14, 25 * B, 21 * B, k2, 31 + i, 9); limb(c, hx, hipY + 4, kx, ky, 31 * B, 27 * B, k2, 11 + i, 10); }
      c.save(); c.translate(fx, -4); c.scale(d, 1); poly(c, [-13, 2, -14, -16, 7, -17, 11, -12, 24, -8, 29, 2], '#33241c'); poly(c, [-13, 2, -14, -4, 29, -3, 29, 2], '#17100e'); poly(c, [-12, -15, 2, -16, 5, -11, 17, -7, 8, -5, -9, -8], '#5d4433'); c.restore();
    }
  }
  // the head from behind: hair, hat, nothing of the face
  function headBehind(c, f) {
    var h = f.hairStyle === 'bald' ? shade(f.skin || '#c08a60', -0.04) : f.hair || '#3a2a20', sk = f.skin || '#c08a60', a = f.accent || '#8a5a3a', ht = f.hat, hc = f.hatCol || f.top || a; poly(c, [-22, 30, -20, 70, 22, 70, 24, 28], shade(sk, -0.16)); poly(c, [2, 34, 3, 70, 22, 70, 24, 28], cool(shade(sk, -0.2), 0.45));
    poly(c, [-54, 6, -60, 0, -58, 18, -48, 24], shade(sk, -0.05)); poly(c, [52, 6, 58, 0, 56, 18, 46, 24], cool(sk, 0.4));
    poly(c, [-46, 34, -53, 2, -48, -34, -26, -56, 6, -60, 34, -50, 50, -22, 52, 8, 42, 36, 18, 48, -20, 48], h); poly(c, [4, 48, 12, 0, 6, -60, 34, -50, 50, -22, 52, 8, 42, 36, 18, 48], cool(shade(h, -0.2), 0.4)); poly(c, [-47, 4, -42, -32, -24, -50, -4, -54, -20, -36, -32, -8, -34, 24], warm(shade(h, 0.12), 0.25));
    for (var i = 0; i < 14; i++) dabS(c, -40 + i * 6.2, -10 + hash(i) * 30, 34, 3.4, 1.5 + (i - 7) * 0.03, rgba(i % 2 ? shade(h, 0.22) : cool(h, 0.5), 0.5));
    if (f.hairStyle === 'long') poly(c, [-50, 20, -58, 96, -20, 112, 30, 108, 56, 92, 50, 18, 0, 40], cool(h, 0.18)); if (f.hairStyle === 'bun') { oval(c, 2, -58, 24, 20, h); oval(c, 9, -54, 15, 15, cool(h, 0.35)); }
    if (ht === 'tophat') { poly(c, [-40, -40, -38, -126, 40, -128, 42, -42], '#4a3058'); poly(c, [6, -41, 8, -127, 40, -128, 42, -42], '#281636'); poly(c, [-40, -40, -40, -56, 42, -58, 42, -42], a); poly(c, [-72, -36, -40, -46, 42, -48, 74, -38, 46, -26, -44, -24], '#573a66'); poly(c, [0, -25, 46, -26, 74, -38, 42, -42], '#241431'); }
    else if (ht === 'captain' || ht === 'cap') { poly(c, [-56, -18, -62, -48, -30, -70, 26, -72, 62, -48, 56, -18], shade(hc, 0.1)); poly(c, [6, -18, 10, -71, 26, -72, 62, -48, 56, -18], cool(hc, 0.45)); poly(c, [-56, -18, 56, -20, 56, -30, -57, -28], ht === 'captain' ? a : cool(hc, 0.3)); }
    else if (ht === 'straw') { poly(c, [-40, -30, -30, -68, 28, -70, 42, -32], '#ecca7c'); poly(c, [-96, -20, -40, -40, 44, -42, 98, -22, 50, -10, -48, -8], '#d9b25e'); poly(c, [4, -9, 50, -10, 98, -22, 44, -42, 10, -38], '#8d5d3c'); }
    else if (ht === 'helmet' || f.id === 'rider') {          // leather cap: three panels, a seam, the strap of the goggles with its buckle
      var lt = f.capCol || '#8a5c34', l3 = cool(shade(lt, -0.22), 0.4); poly(c, [-54, 34, -58, -6, -54, -38, -28, -66, 6, -70, 38, -58, 57, -26, 56, 10, 48, 38, 20, 46, -24, 46], lt); poly(c, [-54, 34, -58, -6, -54, -38, -28, -66, -8, -69, -24, -34, -28, 44], warm(shade(lt, 0.16), 0.3)); poly(c, [20, 46, 26, -30, 12, -69, 38, -58, 57, -26, 56, 10, 48, 38], l3);
      for (i = 0; i < 12; i++) dabS(c, -38 + i * 7, -44 + hash(i * 3) * 70, 24, 3, 1.4 + (i - 6) * 0.04, rgba(i % 2 ? shade(lt, 0.2) : cool(shade(lt, -0.2), 0.4), 0.45)); line(c, -25, -64, -27, 44, l3, 2.4); line(c, 13, -68, 23, 44, shade(l3, -0.3), 2.4);
      poly(c, [-59, -22, 0, -12, 58, -20, 58, -4, 0, 5, -58, -6], '#3a2418'); poly(c, [-59, -22, 0, -12, 58, -20, 58, -16, 0, -8, -59, -18], '#7a5230'); box(c, -12, -17, 24, 24, 3, '#c9a04c'); box(c, -6, -11, 12, 12, 2, '#3a2418');
    }
    else if (ht) { poly(c, [-52, 0, -52, -36, -26, -62, 8, -66, 38, -54, 54, -24, 54, 2], a); poly(c, [6, 0, 10, -66, 38, -54, 54, -24, 54, 2], cool(shade(a, -0.2), 0.4)); }
  }
  function paintedLegs(c, f, hipY, wk, air, B, bt) {
    var col = f.bottom || '#333333', long = f.outfit === 'dress' || f.outfit === 'robe' || (f.outfit === 'apron' && f.fem), i, k;
    for (i = -1; i <= 1; i += 2) {
      var fx = i * 19 * B + i * wk * 18, fy = -4 - Math.max(0, i * wk) * 14 + air * 10, kx = i * 19 * B + i * air * 12, ky = (hipY + fy) / 2;
      if (long) limb(c, fx, fy - 40, fx, fy - 9, 15, 13, shade(f.skin, -0.12), 7 + i, 4);
      else { limb(c, i * 15 * B, hipY - 4, kx, ky, 33 * B, 26 * B, i * (bt || -1) > 0 ? cool(col, 0.24) : col, 11 + i, 11); limb(c, kx, ky, fx, fy - 10, 27 * B, 23 * B, i * (bt || -1) > 0 ? cool(col, 0.24) : col, 31 + i, 10); dabS(c, kx, ky + 3, 20 * B, 3, 0.3, rgba(cool(shade(col, -0.3), 0.4), 0.7)); }
      c.save(); c.translate(fx, fy); c.scale(bt < -0.05 || (Math.abs(bt || 0) <= 0.05 && i < 0) ? -1 : 1, 1); poly(c, [-13, 2, -14, -20, 7, -21, 11, -12, 24, -8, 29, 2], '#33241c'); poly(c, [-13, 2, -14, -4, 29, -3, 29, 2], '#17100e'); poly(c, [-12, -19, 2, -20, 5, -11, 17, -7, 8, -5, -9, -8], '#5d4433'); for (k = 0; k < 3; k++) line(c, -1 + k * 3, -17 + k * 4, 7 + k * 3, -16 + k * 4, '#1a110e', 1.6); c.restore();
    }
  }
  function paintedScarf(c, A, lean, shY) {
    var ac = A.c.accent, R = A.rope || [], i, dk = cool(shade(ac, -0.2), 0.45), li = warm(ac, 0.28); c.save(); c.translate(lean - 14, shY - 4);
    if (R.length) { for (i = 1; i < R.length; i++) limb(c, R[i - 1][0], R[i - 1][1], R[i][0], R[i][1], 21 - i, 20 - i, i % 2 ? ac : shade(ac, -0.07), i * 9, 6); var e = R[R.length - 1], q = R[R.length - 2], an = Math.atan2(e[1] - q[1], e[0] - q[0]); for (i = -3; i <= 3; i++) dabS(c, e[0] + Math.cos(an) * 6 - Math.sin(an) * i * 2.4, e[1] + Math.sin(an) * 6 + Math.cos(an) * i * 2.4, 20 + (i % 2) * 6, 3, an + i * 0.05, i % 2 ? dk : ac); }
    c.restore(); c.save(); c.translate(lean + A.bt * 4, shY);
    poly(c, [-38, -16, -22, -24, 20, -24, 37, -15, 41, 4, 26, 16, -4, 21, -30, 14, -42, 2], ac); poly(c, [4, -8, 37, -15, 41, 4, 26, 16, -4, 21, -30, 14, -10, 8, 18, 4], dk); poly(c, [-38, -16, -22, -24, 6, -23, -6, -13, -30, -5, -40, -2], li);
    for (i = 0; i < 20; i++) { var u = hash(i * 1.9), v = hash(i * 3.3), x = -36 + u * 72, y = -20 + v * 34 + Math.sin(u * PI) * 6; dabS(c, x, y, 14 + hash(i) * 14, 2.2 + hash(i * 7) * 2, 0.34 - u * 0.62, rgba(shade(x > 6 && v > 0.4 ? dk : (v < 0.3 ? li : ac), (hash(i * 5) - 0.5) * 0.34), 0.72)); }
    poly(c, [-36, -4, -6, 5, 34, -5, 38, -2, -4, 10, -39, 0], rgba(dk, 0.75)); c.restore();
  }

  // close-ups of things: the drawing once as a painted picture (things that move by themselves stay live)
  var propPics = [];
  function propSprite(c, id, px) {
    if (painted(id) || SCENIC[id]) return false;
    id = propId(id); if (cur && cur.sh && cur.sh.hour != null && /^(clock|watch)$/.test(id)) return false;
    var i, p = PROPS[id], o, cv, g, q = low ? 2.5 : (px || 5) > 3 ? 5 : ((px || 5) > 1.4 ? 3 : 1.6), R = 105; if (!p || id === 'bike' || /[(,]\s*t\s*[,)]|\bt [*+]/.test(String(p).replace(/^function[^{]*/, ''))) return false;
    for (i = 0; i < propPics.length; i++) if (propPics[i].id === id && propPics[i].q === q) o = propPics[i];
    if (!o) {
      cv = mkCanvas(R * 2 * q, R * 2 * q); g = cv.getContext('2d'); g.setTransform(q, 0, 0, q, R * q, R * q); g.lineCap = 'round'; g.lineJoin = 'round'; drawProp(g, id, 0.6, {}); g.globalCompositeOperation = 'source-atop';
      poly(g, [6, -R, R, -R, R, R, -20, R, 12, 34, -4, 8, 16, -24], 'rgba(42,18,56,.2)'); poly(g, [34, -R, R, -R, R, R, 14, R, 30, 26, 22, -10], 'rgba(42,18,56,.2)'); poly(g, [-R, -R, -6, -R, -18, -30, -40, -6, -R, 14], 'rgba(255,223,156,.24)');
      repaint(cv, { n: 3600, len: 15 * q, seed: id.length * 3 + 1, dir: 0.7, light: 26, hue: 16 }); o = { id: id, q: q, cv: cv }; propPics.unshift(o); if (propPics.length > 14) { var z = propPics.pop(); z.cv.width = z.cv.height = 1; }
    }
    c.drawImage(o.cv, -R, -R, R * 2, R * 2); return true;
  }

  // =================================================================== props (origin = middle, about 100 units big)
  function gearShape(c, x, y, r, n, col, rot, hole) {
    c.save(); c.translate(x, y); c.rotate(rot || 0); c.fillStyle = col; c.beginPath();
    for (var i = 0; i < n; i++) { var a = i / n * TAU, w = PI / n; c.lineTo(Math.cos(a - w * 0.55) * r * 0.8, Math.sin(a - w * 0.55) * r * 0.8); c.lineTo(Math.cos(a - w * 0.36) * r, Math.sin(a - w * 0.36) * r); c.lineTo(Math.cos(a + w * 0.36) * r, Math.sin(a + w * 0.36) * r); c.lineTo(Math.cos(a + w * 0.55) * r * 0.8, Math.sin(a + w * 0.55) * r * 0.8); }
    c.closePath(); c.moveTo(r * (hole || 0.3), 0); c.arc(0, 0, r * (hole || 0.3), 0, TAU, true); c.fill('evenodd');
    if (r > 20) { c.strokeStyle = shade(col, -0.35); c.lineWidth = r * 0.045; c.beginPath(); c.arc(0, 0, r * 0.62, 0, TAU); c.stroke(); }
    c.restore();
  }
  function anchorShape(c, x, y, s, col) { c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = 11; c.beginPath(); c.arc(0, -40, 9, 0, TAU); c.moveTo(0, -30); c.lineTo(0, 42); c.moveTo(-22, -16); c.lineTo(22, -16); c.moveTo(-38, 14); c.quadraticCurveTo(-30, 44, 0, 44); c.quadraticCurveTo(30, 44, 38, 14); c.stroke(); poly(c, [-48, 22, -38, 0, -26, 20], col); poly(c, [48, 22, 38, 0, 26, 20], col); c.restore(); }
  function clockFace(c, x, y, r, t, o) {
    o = o || {}; disc(c, x, y, r, o.rim || '#b8863a'); disc(c, x, y, r * 0.88, o.face || '#f4e8c8'); var i;
    for (i = 0; i < 12; i++) { var a = i * PI / 6; line(c, x + Math.sin(a) * r * 0.7, y - Math.cos(a) * r * 0.7, x + Math.sin(a) * r * 0.81, y - Math.cos(a) * r * 0.81, '#3a2614', r * (i % 3 ? 0.03 : 0.065)); }
    var m = o.m == null ? t * 0.9 : o.m, h = o.h == null ? t * 0.075 + 4 : o.h, hr = cur && cur.sh && cur.sh.hour; if (hr != null && o.set !== 1) { hr = num(hr, 0); h = hr * PI / 6; m = (hr % 1) * TAU + (calm() ? 0 : Math.sin(t * 7) * 0.012); } c.lineCap = 'round';
    line(c, x, y, x + Math.sin(h) * r * 0.46, y - Math.cos(h) * r * 0.46, '#2a1a10', r * 0.085); line(c, x, y, x + Math.sin(m) * r * 0.68, y - Math.cos(m) * r * 0.68, '#2a1a10', r * 0.055); disc(c, x, y, r * 0.07, '#a11d22');
  }
  function wheelS(c, x, y, r, rot, col) { c.strokeStyle = '#17130f'; c.lineWidth = r * 0.2; c.beginPath(); c.arc(x, y, r * 0.9, 0, TAU); c.stroke(); c.strokeStyle = col || '#a3a8aa'; c.lineWidth = r * 0.07; c.beginPath(); c.arc(x, y, r * 0.75, 0, TAU); c.stroke(); for (var i = 0; i < 7; i++) line(c, x, y, x + Math.cos(rot + i * TAU / 7) * r * 0.75, y + Math.sin(rot + i * TAU / 7) * r * 0.75, col || '#a3a8aa', r * 0.035); disc(c, x, y, r * 0.13, col || '#a3a8aa'); }
  // the light of a headlamp: many cones inside each other, so that every edge fades out
  function beam(c, x, y, a) {
    c.save(); c.globalCompositeOperation = 'lighter'; c.translate(x, y); c.rotate(0.06); c.fillStyle = rg(c, 0, 0, 0, 470, [0, rgba('#ffe6ae', 0.12 * a), 0.25, rgba('#ffd898', 0.07 * a), 0.6, rgba('#ffce88', 0.025 * a), 1, rgba('#ffc878', 0)]);
    for (var i = 1; i <= 9; i++) { var w = 0.034 * i; c.beginPath(); c.moveTo(-6, 0); c.arc(0, 0, 470, -w, w); c.closePath(); c.fill(); } c.restore();
  }
  // the bike: origin on the ground between the wheels, 2 × 155 wide; o.rider = the hero in the saddle
  function drawBike(c, t, o) {
    o = o || {}; var rot = o.spin || 0, r = 48, G = '#6d7d3b', lw = 9;
    c.lineCap = 'round'; c.lineJoin = 'round';
    wheelS(c, -78, -r, r, rot); wheelS(c, 78, -r, r, rot);
    var BB = [-10, -48], SE = [-31, -118], HE = [54, -114], BAR = [48, -146];
    [[BB, [-78, -48]], [SE, [-78, -48]], [BB, SE], [SE, HE], [BB, [50, -94]], [HE, [78, -48]]].forEach(function (q) { line(c, q[0][0], q[0][1], q[1][0], q[1][1], '#2e3718', lw + 3); }); [[BB, [-78, -48]], [SE, [-78, -48]], [BB, SE], [SE, HE], [BB, [50, -94]], [HE, [78, -48]]].forEach(function (q) { line(c, q[0][0], q[0][1], q[1][0], q[1][1], G, lw); });
    disc(c, 8, -116, 4, '#8a5226'); disc(c, 22, -72, 4, '#8a5226'); box(c, -108, -128, 50, 22, 4, '#1d1d1f', '#000000', 1.5); disc(c, -66, -117, 2.6, '#7dff6a');
    line(c, SE[0], SE[1], SE[0] - 3, SE[1] - 13, '#2a2a2a', 5); box(c, SE[0] - 23, SE[1] - 21, 40, 10, 5, '#161616'); line(c, HE[0], HE[1], BAR[0], BAR[1], '#3a3a3a', 5); line(c, BAR[0], BAR[1], BAR[0] - 20, BAR[1] - 3, '#17130f', 7);
    ['#d8342a', '#2a6fd8', '#f2c230'].forEach(function (w, i) { c.strokeStyle = w; c.lineWidth = 2; c.beginPath(); c.moveTo(BAR[0] - 3, BAR[1] + 3 + i * 2); c.bezierCurveTo(48, -128 + i * 3, 10, -134 + i * 4 + Math.sin(t * 6 + i) * 1.5, -66, -120 + i * 2); c.stroke(); });
    box(c, 82, -106, 34, 18, 4, '#121212'); if (o.light) { glow(c, 100, -128, 60, '#fff0b8', 0.9); if (o.light !== 'lamp') beam(c, 96, -126, 1); }
    if (!o.rider) return;
    var hip = [-28, -140], bob = Math.sin(t * 9) * 1.5, sh = [8, -196 + bob], hd = [22, -232 + bob], ped = o.spin ? rot * 0.4 : 0.4, f1 = [BB[0] + Math.cos(ped) * 20, BB[1] + Math.sin(ped) * 20], f2 = [BB[0] - Math.cos(ped) * 20, BB[1] - Math.sin(ped) * 20];
    [[f2, '#222d3a'], [f1, '#2f3d4d']].forEach(function (q) { var kx = (hip[0] + q[0][0]) / 2 + 24, ky = (hip[1] + q[0][1]) / 2 - 8; c.strokeStyle = q[1]; c.lineWidth = 17; c.beginPath(); c.moveTo(hip[0], hip[1]); c.lineTo(kx, ky); c.lineTo(q[0][0], q[0][1]); c.stroke(); box(c, q[0][0] - 7, q[0][1] - 5, 21, 10, 4, '#2a201b'); });
    c.strokeStyle = '#c8372d'; c.lineWidth = 12; c.beginPath(); c.moveTo(sh[0], sh[1] - 6); c.bezierCurveTo(-28, sh[1] - 16 + Math.sin(t * 9) * 7, -56, sh[1] + Math.sin(t * 9 + 1) * 10, -88, sh[1] - 8 + Math.sin(t * 9 + 2) * 13); c.stroke();
    line(c, hip[0], hip[1], sh[0], sh[1], '#5e4328', 33); line(c, hip[0], hip[1], sh[0], sh[1], '#7a5a38', 29); c.strokeStyle = '#69492c'; c.lineWidth = 13; c.beginPath(); c.moveTo(sh[0], sh[1] + 4); c.quadraticCurveTo(22, -158, 34, -149); c.stroke(); disc(c, 34, -149, 7, '#3a2c22');
    line(c, sh[0] - 8, sh[1] - 8, sh[0] + 14, sh[1] - 6, '#c8372d', 15); oval(c, hd[0], hd[1], 19, 21, '#e0ae7e'); c.fillStyle = '#5d6b3a'; c.beginPath(); c.arc(hd[0], hd[1] - 4, 23, PI * 0.98, PI * 2.02); c.closePath(); c.fill(); box(c, hd[0] - 21, hd[1] - 9, 42, 6, 2, '#2b1f19'); oval(c, hd[0] + 13, hd[1] - 5, 10, 8.5, '#241a15'); oval(c, hd[0] + 14, hd[1] - 5, 7.4, 6, '#6fdbe8');
  }
  var PROPS = {
    wrench: function (c) { c.lineCap = 'round'; line(c, 0, 44, 0, -22, '#4c5359', 17); line(c, 0, 44, 0, -22, '#b4bcc2', 12); c.strokeStyle = '#4c5359'; c.lineWidth = 17; c.beginPath(); c.arc(0, -36, 16, PI * 0.8 - PI * 1.05, PI * 1.25); c.stroke(); c.strokeStyle = '#c6ced4'; c.lineWidth = 12; c.stroke(); disc(c, 0, 44, 11, '#b4bcc2'); disc(c, 0, 44, 5, '#4c5359'); },
    key: function (c) { c.strokeStyle = '#7a4f1a'; c.lineCap = 'round'; c.lineWidth = 16; function k() { c.beginPath(); c.arc(0, -32, 19, 0, TAU); c.moveTo(0, -12); c.lineTo(0, 46); c.moveTo(2, 30); c.lineTo(20, 30); c.moveTo(2, 45); c.lineTo(16, 45); c.stroke(); } k(); c.strokeStyle = '#d9a441'; c.lineWidth = 10; k(); c.strokeStyle = '#ffe2a0'; c.lineWidth = 2.5; c.beginPath(); c.arc(-1, -33, 19, PI * 1.05, PI * 1.6); c.stroke(); },
    letter: function (c, t, o) { c.save(); c.rotate(-0.06); box(c, -58, -38, 116, 78, 4, '#eadcb8', '#8a744a', 2.5); poly(c, [-58, -38, 58, -38, 0, 10], '#d9c799'); line(c, -58, -38, 0, 10, '#8a744a', 2.2); line(c, 58, -38, 0, 10, '#8a744a', 2.2); disc(c, 0, 9, 12, '#a3231f'); disc(c, -2, 7, 8, '#c9372f'); c.restore(); },
    photo: function (c, t) { c.save(); c.rotate(0.07); box(c, -46, -54, 92, 108, 3, '#f5efe0', '#a89a7a', 2); rect(c, -38, -46, 76, 72, '#c9a878'); rect(c, -38, -14, 76, 40, '#8a6a45'); disc(c, 20, -30, 9, '#f2dfae'); c.fillStyle = '#4a3422'; disc(c, -14, -14, 9, '#4a3422'); rect(c, -23, -5, 18, 31, '#4a3422'); disc(c, 11, -8, 8, '#4a3422'); rect(c, 3, 0, 16, 26, '#4a3422'); line(c, -38, -30, -10, -46, 'rgba(255,255,255,.45)', 5); c.restore(); },
    pot: function (c, t) { oval(c, 0, 44, 52, 8, 'rgba(0,0,0,.3)'); c.fillStyle = lg(c, -50, 0, 50, 0, [0, '#c8573a', 0.35, '#e2775a', 1, '#7d2a1a']); c.beginPath(); c.moveTo(-50, -10); c.quadraticCurveTo(-52, 44, -30, 44); c.lineTo(30, 44); c.quadraticCurveTo(52, 44, 50, -10); c.closePath(); c.fill(); oval(c, 0, -10, 50, 13, '#5a1d12'); oval(c, 0, -9, 43, 9.5, '#d99a2e'); for (var i = 0; i < 4; i++) { var b = (t * 1.3 + i * 0.27) % 1; disc(c, -26 + i * 17, -9 - b * 4, 5 * (1 - b) + 1, '#f2c65a'); } line(c, -58, 4, -50, 4, '#3a1a12', 9); line(c, 58, 4, 50, 4, '#3a1a12', 9); steam(c, 0, -22, t, 3); },
    jackfruit: function (c) { c.save(); c.rotate(0.25); oval(c, 0, 4, 40, 50, '#5c6b1f'); oval(c, -3, 1, 36, 46, '#93a63a'); for (var y = -4; y <= 4; y++) for (var x = -3; x <= 3; x++) { var px = x * 11 + (y % 2) * 5.5 - 3, py = y * 10 + 2; if (px * px / 1200 + py * py / 1950 < 0.92) { disc(c, px, py, 4, '#6e7f26'); disc(c, px - 1, py - 1.4, 2.5, '#c6d267'); } } line(c, 0, -46, 6, -62, '#5a4424', 8); c.restore(); },
    radio: function (c, t) { c.save(); c.translate(0, 48); c.scale(0.68, 0.68); if (!PROPS._r) PROPS._r = new Actor('radio', CAST.radio); PROPS._r.t = t; PROPS._r.mo = 0.3 + 0.3 * Math.sin(t * 13); drawRadio(c, PROPS._r); c.restore(); },
    map: function (c) { c.save(); c.rotate(-0.05); poly(c, [-60, -38, -20, -46, 20, -38, 60, -46, 60, 38, 20, 46, -20, 38, -60, 46], '#e6d3a0'); poly(c, [-20, -46, 20, -38, 20, 46, -20, 38], '#d6c088'); c.fillStyle = '#7fae9c'; c.beginPath(); c.ellipse(12, 6, 27, 15, 0.45, 0, TAU); c.fill(); c.beginPath(); c.ellipse(-31, -19, 15, 8, 0.35, 0, TAU); c.fill(); c.setLineDash([6, 5]); c.strokeStyle = '#a8322a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-34, -18); c.quadraticCurveTo(-8, -16, 4, 2); c.lineTo(24, 14); c.stroke(); c.setLineDash([]); line(c, 19, 9, 30, 20, '#a8322a', 4); line(c, 30, 9, 19, 20, '#a8322a', 4); c.restore(); },
    clock: function (c, t) { clockFace(c, 0, 0, 52, t); }, watch: function (c, t) { c.strokeStyle = '#c99a3a'; c.lineWidth = 4; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(0, -48); c.quadraticCurveTo(40, -74, 62, -34); c.stroke(); c.setLineDash([]); disc(c, 0, -47, 8, '#a87828'); clockFace(c, 0, 2, 42, t, { rim: '#d9a441' }); poly(c, [-24, -20, -10, -28, 14, 28, 4, 32], 'rgba(255,255,255,.28)'); },
    gear: function (c, t) { c.save(); c.rotate(t * 0.3); var ob = obDraw(c, 'gear', 1.02, cur && cur.set && cur.set.tm); c.restore(); if (ob) return; gearShape(c, 0, 3, 52, 10, '#5f4a2c', t * 0.7); gearShape(c, 0, 0, 50, 10, '#c98f3c', t * 0.7); },
    cup: function (c, t) { c.strokeStyle = '#efe6d2'; c.lineWidth = 9; c.beginPath(); c.arc(34, 4, 15, -PI / 2, PI / 2); c.stroke(); c.fillStyle = lg(c, -34, 0, 34, 0, [0, '#ffffff', 1, '#cbbfa6']); c.beginPath(); c.moveTo(-36, -20); c.quadraticCurveTo(-32, 34, -14, 34); c.lineTo(14, 34); c.quadraticCurveTo(32, 34, 36, -20); c.closePath(); c.fill(); oval(c, 0, -20, 36, 9, '#d8ccb2'); oval(c, 0, -19, 31, 7, '#4a2a18'); oval(c, 0, 38, 52, 8, '#e3d8c0'); steam(c, 0, -32, t, 2); },
    lantern: function (c, t) { var f = 0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.7) * 0.07; glow(c, 0, 4, 120, '#ffb84a', 0.6 * f); c.strokeStyle = '#3a322c'; c.lineWidth = 5; c.beginPath(); c.arc(0, -40, 19, PI, TAU); c.stroke(); poly(c, [-24, -26, 24, -26, 16, -40, -16, -40], '#4a4038'); box(c, -22, -26, 44, 58, 7, 'rgba(255,214,120,.45)', '#4a4038', 5); c.fillStyle = '#fff3c4'; c.beginPath(); c.moveTo(0, -16 * f); c.quadraticCurveTo(13, 6, 0, 18); c.quadraticCurveTo(-13, 6, 0, -16 * f); c.fill(); box(c, -27, 30, 54, 12, 4, '#4a4038'); },
    phone: function (c, t) { box(c, -28, -52, 56, 104, 10, '#14181d', '#59626c', 3); box(c, -23, -42, 46, 80, 3, '#9fe0ff'); box(c, -17, -32, 30, 14, 6, '#ffffff'); box(c, -9, -12, 27, 14, 6, '#8df08a'); disc(c, 0, 45, 3.5, '#59626c'); },
    coin: function (c, t) { var k = Math.abs(Math.cos(t * 2.2)) * 0.9 + 0.1; oval(c, 4 * k, 3, 45 * k, 45, '#8a5f1a'); oval(c, 0, 0, 45 * k, 45, '#e2b341'); oval(c, 0, 0, 36 * k, 36, '#f4d27a'); c.save(); c.scale(k, 1); poly(c, [-20, -20, 0, -6, 20, -20, 6, 0, 20, 20, 0, 6, -20, 20, -6, 0], '#b8862a'); c.restore(); },
    chain: function (c) { for (var i = -2; i <= 2; i++) { c.save(); c.translate(i * 23, Math.abs(i) * -7); c.rotate(i * 0.22); c.strokeStyle = '#3d3833'; c.lineWidth = 12; c.beginPath(); c.ellipse(0, 0, 16, i % 2 ? 5 : 10, 0, 0, TAU); c.stroke(); c.strokeStyle = '#a89f94'; c.lineWidth = 7; c.stroke(); c.restore(); } },
    compass: function (c, t) { disc(c, 0, 0, 50, '#a8772c'); disc(c, 0, 0, 42, '#f3ead2'); for (var i = 0; i < 8; i++) { var a = i * PI / 4; line(c, Math.cos(a) * 32, Math.sin(a) * 32, Math.cos(a) * 39, Math.sin(a) * 39, '#4a3a22', i % 2 ? 2 : 4); } c.save(); c.rotate(0.6 + Math.sin(t * 2.3) * 0.25 + Math.sin(t * 5) * 0.06); poly(c, [-8, 0, 0, -34, 8, 0], '#c0312a'); poly(c, [-8, 0, 0, 34, 8, 0], '#3a4650'); c.restore(); disc(c, 0, 0, 5, '#a8772c'); },
    book: function (c) { c.save(); c.rotate(-0.08); box(c, -44, -52, 88, 104, 5, '#5c1f1a', '#2f0d0a', 2.5); rect(c, -36, -48, 78, 96, '#efe3c6'); box(c, -46, -52, 82, 100, 5, '#8d3128', '#2f0d0a', 2.5); rect(c, -40, -52, 9, 100, '#6b221c'); c.strokeStyle = '#e2b341'; c.lineWidth = 3; rr(c, -24, -40, 50, 76, 4); c.stroke(); gearShape(c, 1, -2, 18, 8, '#e2b341', 0.2); c.restore(); },
    crate: function (c) { box(c, -50, -42, 100, 88, 4, '#9a6a38', '#4a2f16', 4); for (var i = -1; i <= 1; i++) line(c, -48, i * 28 + 2, 48, i * 28 + 2, '#6d4722', 3); line(c, -44, -36, 44, 40, '#7d5429', 13); box(c, -50, -42, 14, 88, 2, '#855a2d'); box(c, 36, -42, 14, 88, 2, '#855a2d'); [[-43, -34], [43, -34], [-43, 38], [43, 38]].forEach(function (q) { disc(c, q[0], q[1], 3, '#d8c9a8'); }); },
    flower: function (c, t) { c.strokeStyle = '#4c7a38'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 52); c.quadraticCurveTo(10, 20, 0, -12); c.stroke(); oval(c, 16, 24, 16, 6, '#5d9444', -0.6); for (var i = 0; i < 7; i++) { var a = i / 7 * TAU + Math.sin(t) * 0.05; oval(c, Math.cos(a) * 19, -18 + Math.sin(a) * 19, 15, 9, i % 2 ? '#e4664f' : '#d14b3a', a); } disc(c, 0, -18, 11, '#f2c14e'); },
    bottle: function (c) { c.save(); c.rotate(0.12); c.fillStyle = lg(c, -22, 0, 22, 0, [0, '#8fc9a4', 0.4, '#4a8a66', 1, '#234a36']); c.beginPath(); c.moveTo(-9, -52); c.lineTo(9, -52); c.lineTo(9, -26); c.quadraticCurveTo(24, -16, 24, 2); c.lineTo(24, 50); c.lineTo(-24, 50); c.lineTo(-24, 2); c.quadraticCurveTo(-24, -16, -9, -26); c.closePath(); c.fill(); box(c, -8, -62, 16, 14, 3, '#b98a56'); box(c, -14, -2, 28, 36, 2, '#eadcb8'); line(c, -8, 8, 8, 8, '#8a744a', 2.5); line(c, -8, 16, 8, 16, '#8a744a', 2.5); line(c, -8, 24, 2, 24, '#8a744a', 2.5); line(c, -17, 0, -17, 42, 'rgba(255,255,255,.4)', 4); c.restore(); },
    rope: function (c) { for (var i = 0; i < 4; i++) { c.strokeStyle = '#6d4e28'; c.lineWidth = 15; c.beginPath(); c.ellipse(0, 28 - i * 15, 44 - i * 2, 13, 0, 0, TAU); c.stroke(); c.strokeStyle = '#c69c5e'; c.lineWidth = 10; c.stroke(); } c.beginPath(); c.moveTo(38, -14); c.quadraticCurveTo(62, -34, 46, -52); c.stroke(); },
    anchor: function (c) { anchorShape(c, 2, 4, 1, '#22282d'); anchorShape(c, 0, 0, 1, '#77828b'); },
    helmet: function (c) { c.save(); c.translate(0, 38); var A = PROPS._h || (PROPS._h = new Actor('rider', CAST.rider)); A.turn = 0.2; drawHat(c, A, 50); drawGlasses(c, A); c.restore(); },
    medal: function (c) { poly(c, [-24, -54, -4, -54, 10, -6, -8, -2], '#2f5474'); poly(c, [24, -54, 4, -54, -10, -6, 8, -2], '#c8372d'); disc(c, 0, 20, 32, '#8a5f1a'); disc(c, 0, 18, 30, '#e8bd4e'); var p = [], i; for (i = 0; i < 10; i++) { var a = -PI / 2 + i * PI / 5, r = i % 2 ? 9 : 21; p.push(Math.cos(a) * r, 18 + Math.sin(a) * r); } poly(c, p, '#fff0b8'); },
    candle: function (c, t) { var f = Math.sin(t * 11) * 2 + Math.sin(t * 17) * 1.4; glow(c, 0, -34, 100, '#ffc24a', 0.6); box(c, -15, -14, 30, 60, 5, '#f1e6cc'); oval(c, 0, -14, 15, 4, '#ddcfa9'); oval(c, 0, 48, 34, 7, '#8a6a3a'); c.fillStyle = '#ffb02e'; c.beginPath(); c.moveTo(f, -54); c.quadraticCurveTo(15, -28, 0, -18); c.quadraticCurveTo(-15, -28, f, -54); c.fill(); oval(c, 0, -27, 4.6, 9, '#fff8dc'); },
    battery: function (c, t) { box(c, -46, -28, 92, 66, 8, '#25292e', '#000000', 3); box(c, -34, -42, 18, 15, 3, '#b8863a'); box(c, 16, -42, 18, 15, 3, '#9aa3aa'); rect(c, -46, -10, 92, 26, '#e0a52e'); poly(c, [4, -20, -14, 8, -1, 8, -6, 30, 15, 0, 2, 0], '#25292e'); },
    tyre: function (c, t) { wheelS(c, 0, 0, 52, t * 0.5); }, wheel: function (c, t) { wheelS(c, 0, 0, 52, t * 0.5); },
    spring: function (c, t) { var k = 1 + Math.sin(t * 5) * 0.12; c.lineCap = 'round'; for (var j = 0; j < 2; j++) { c.strokeStyle = j ? '#b9c1c7' : '#3f474d'; c.lineWidth = j ? 7 : 12; c.beginPath(); for (var i = 0; i <= 60; i++) { var u = i / 60, x = Math.cos(u * TAU * 5) * 27, y = (50 - u * 100) * k; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); } },
    scarf: function (c, t) { c.strokeStyle = '#7d1d17'; c.lineCap = 'round'; c.lineWidth = 29; function s() { c.beginPath(); c.moveTo(-46, -22); c.bezierCurveTo(-10, -50 + Math.sin(t * 2) * 5, 6, 30, 46, 8 + Math.sin(t * 2 + 1) * 6); c.stroke(); } s(); c.strokeStyle = '#c8372d'; c.lineWidth = 23; s(); for (var i = -2; i <= 2; i++) line(c, 52, 8 + i * 5 + Math.sin(t * 2 + 1) * 6, 66, 10 + i * 7 + Math.sin(t * 2 + 1) * 6, '#e2705f', 3); },
    bread: function (c) { oval(c, 0, 8, 54, 32, '#7a4a1e'); oval(c, 0, 3, 52, 30, '#c98a44'); oval(c, -8, -6, 34, 15, '#dfa85f'); for (var i = -1; i <= 1; i++) { c.strokeStyle = '#f2ddae'; c.lineWidth = 6; c.beginPath(); c.moveTo(i * 22 - 7, 9); c.quadraticCurveTo(i * 22, -4, i * 22 + 9, -14); c.stroke(); } },
    fish: function (c, t) { var w = Math.sin(t * 6) * 0.18; c.save(); c.rotate(w * 0.4 - 0.1); c.save(); c.translate(40, 0); c.rotate(w); poly(c, [-6, 0, 26, -24, 18, 0, 26, 24], '#2f6f86'); c.restore(); c.fillStyle = lg(c, 0, -26, 0, 26, [0, '#3f8aa6', 0.5, '#8fc7d6', 1, '#eef6f2']); c.beginPath(); c.ellipse(-4, 0, 50, 25, 0, 0, TAU); c.fill(); poly(c, [-10, -22, 12, -40, 18, -19], '#2f6f86'); disc(c, -32, -6, 7, '#ffffff'); disc(c, -33, -6, 3.6, '#15100c'); c.strokeStyle = '#2f6f86'; c.lineWidth = 2.6; c.beginPath(); c.arc(-14, 0, 17, -0.9, 0.9); c.stroke(); for (var i = 0; i < 3; i++) { c.beginPath(); c.arc(4 + i * 10, 0, 9, -0.8, 0.8); c.stroke(); } c.restore(); },
    ticket: function (c) { c.save(); c.rotate(-0.12); box(c, -56, -28, 112, 56, 6, '#e8cf8e', '#8a6a2a', 2.5); c.setLineDash([5, 5]); line(c, 24, -28, 24, 28, '#8a6a2a', 2.5); c.setLineDash([]); for (var i = 0; i < 3; i++) line(c, -44, -12 + i * 12, 8 - i * 12, -12 + i * 12, '#8a3a22', 4); disc(c, 40, 0, 8, '#8a3a22'); c.restore(); },
    bell: function (c, t) { c.save(); c.translate(0, -44); c.rotate(Math.sin(t * 5) * 0.2); disc(c, Math.sin(t * 5 - 0.6) * -10, 88, 10, '#6b4a16'); c.fillStyle = lg(c, -40, 0, 40, 0, [0, '#f4d27a', 0.4, '#d9a441', 1, '#83591a']); c.beginPath(); c.moveTo(-10, 0); c.quadraticCurveTo(-28, 10, -28, 44); c.quadraticCurveTo(-30, 70, -46, 82); c.lineTo(46, 82); c.quadraticCurveTo(30, 70, 28, 44); c.quadraticCurveTo(28, 10, 10, 0); c.closePath(); c.fill(); line(c, -36, 72, 36, 72, '#8a5f1a', 4); c.restore(); },
    shell: function (c) { c.fillStyle = '#f0c9a8'; c.beginPath(); c.moveTo(0, 44); for (var i = 0; i <= 8; i++) { var a = PI * 1.05 + i / 8 * PI * 0.9; c.quadraticCurveTo(Math.cos(a - 0.17) * 62, 14 + Math.sin(a - 0.17) * 62, Math.cos(a) * 54, 14 + Math.sin(a) * 54); } c.closePath(); c.fill(); c.strokeStyle = '#a8684a'; c.lineWidth = 3; c.stroke(); for (i = 1; i < 8; i++) { a = PI * 1.05 + i / 8 * PI * 0.9; line(c, 0, 42, Math.cos(a) * 52, 14 + Math.sin(a) * 52, '#d59a78', 3); } },
    feather: function (c, t) { c.save(); c.rotate(0.6 + Math.sin(t * 1.6) * 0.08); oval(c, 0, -6, 15, 48, '#dfe9ee'); oval(c, 5, -6, 9, 44, '#b4c8d2'); line(c, 0, -52, 0, 58, '#6d7f8a', 3); for (var i = 0; i < 5; i++) line(c, 0, -30 + i * 15, -14, -40 + i * 15, '#9fb4bf', 2); c.restore(); },
    hourglass: function (c, t) { var u = (t * 0.12) % 1; box(c, -36, -56, 72, 11, 3, '#8a5a2a'); box(c, -36, 45, 72, 11, 3, '#8a5a2a'); c.fillStyle = 'rgba(200,230,240,.4)'; c.beginPath(); c.moveTo(-28, -45); c.quadraticCurveTo(-28, -10, -4, 0); c.quadraticCurveTo(-28, 10, -28, 45); c.lineTo(28, 45); c.quadraticCurveTo(28, 10, 4, 0); c.quadraticCurveTo(28, -10, 28, -45); c.closePath(); c.fill(); c.strokeStyle = '#dff2f6'; c.lineWidth = 2.5; c.stroke(); poly(c, [-22 + u * 12, -30 + u * 16, 22 - u * 12, -30 + u * 16, 0, -2], '#e2b341'); poly(c, [-26, 45, 26, 45, 0, 42 - u * 26], '#e2b341'); line(c, 0, -2, 0, 42, '#e2b341', 2.4); },
    bolt: function (c) { poly(c, [-28, -40, 0, -52, 28, -40, 28, -16, 0, -4, -28, -16], '#6d757b'); poly(c, [-24, -39, 0, -49, 24, -39, 24, -20, 0, -9, -24, -20], '#aeb7bd'); rect(c, -13, -8, 26, 56, '#8a9298'); for (var i = 0; i < 5; i++) line(c, -15, 2 + i * 10, 15, 7 + i * 10, '#565e64', 4); },
    boat: function (c, t) { c.save(); c.rotate(Math.sin(t * 1.6) * 0.05); c.fillStyle = '#2f7fb0'; c.beginPath(); c.moveTo(-60, -10); c.quadraticCurveTo(-46, 32, -26, 32); c.lineTo(28, 32); c.quadraticCurveTo(50, 30, 64, -18); c.quadraticCurveTo(0, 4, -60, -10); c.fill(); c.strokeStyle = '#e8c23a'; c.lineWidth = 6; c.beginPath(); c.moveTo(-60, -8); c.quadraticCurveTo(0, 8, 63, -15); c.stroke(); c.strokeStyle = '#c8372d'; c.beginPath(); c.moveTo(-54, 3); c.quadraticCurveTo(0, 19, 59, -3); c.stroke(); oval(c, 45, 6, 8, 5, '#ffffff'); disc(c, 46, 6, 3, '#15100c'); box(c, -34, -36, 32, 28, 3, '#f1e6cc', '#8a744a', 2); rect(c, -28, -30, 11, 10, '#5b93a8'); c.restore(); },
    flag: function (c, t) { line(c, -36, 56, -36, -56, '#6b5236', 6); c.fillStyle = '#b8322a'; c.beginPath(); c.moveTo(-34, -52); c.quadraticCurveTo(-6, -64 + Math.sin(t * 5) * 6, 14, -50 + Math.sin(t * 5 + 1) * 5); c.quadraticCurveTo(34, -40 + Math.sin(t * 5 + 2) * 6, 52, -50 + Math.sin(t * 5 + 2) * 6); c.lineTo(48, 0 + Math.sin(t * 5 + 2) * 6); c.quadraticCurveTo(20, 12, 4, 0 + Math.sin(t * 5 + 1) * 5); c.quadraticCurveTo(-14, -8, -34, 2); c.closePath(); c.fill(); gearShape(c, 8, -24 + Math.sin(t * 5 + 1) * 3, 16, 8, '#f3e3c0', t * 0.2); },
    bone: function (c) { c.save(); c.rotate(-0.5); [['#8a7a58', 24, 15], ['#efe5cc', 18, 12]].forEach(function (q) { line(c, -34, 0, 34, 0, q[0], q[1]); [[-40, -10], [-40, 10], [40, -10], [40, 10]].forEach(function (z) { disc(c, z[0], z[1], q[2], q[0]); }); }); c.restore(); },
    stone: function (c) { poly(c, [-50, 34, -42, -10, -12, -38, 28, -32, 50, 2, 44, 36], '#8d8064'); poly(c, [-42, -10, -12, -38, 28, -32, 6, -10], '#c3b590'); poly(c, [6, -10, 28, -32, 50, 2, 44, 36, 12, 36], '#6f6450'); c.strokeStyle = '#5a4c34'; c.lineWidth = 4; c.beginPath(); c.arc(-14, 12, 11, 0, PI * 1.6); c.arc(-9, 12, 5, PI * 1.6, PI * 0.4, true); c.stroke(); },
    toolbox: function (c) { c.strokeStyle = '#3a3a3a'; c.lineWidth = 8; c.beginPath(); c.moveTo(-22, -22); c.lineTo(-22, -42); c.lineTo(22, -42); c.lineTo(22, -22); c.stroke(); poly(c, [-54, -6, -42, -26, 42, -26, 54, -6], '#e2574a'); box(c, -54, -8, 108, 50, 4, '#b8322a', '#5a120e', 3); box(c, -10, -14, 20, 16, 3, '#d9c08a'); },
    magnet: function (c) { c.lineWidth = 27; c.lineCap = 'butt'; c.strokeStyle = '#c8372d'; c.beginPath(); c.moveTo(-30, 44); c.lineTo(-30, -4); c.arc(0, -4, 30, PI, TAU); c.lineTo(30, 44); c.stroke(); c.strokeStyle = '#dfe4e8'; c.beginPath(); c.moveTo(-30, 44); c.lineTo(-30, 24); c.moveTo(30, 44); c.lineTo(30, 24); c.stroke(); c.lineCap = 'round'; },
    heart: function (c, t) { heart(c, 0, 4, 38 + Math.sin(t * 5) * 3, '#d92d4a'); oval(c, -20, -20, 9, 6, 'rgba(255,255,255,.55)', -0.6); },
    cannonball: function (c, t) { c.fillStyle = rg(c, -14, -16, 3, 54, [0, '#8a9096', 0.4, '#3a3e42', 1, '#101214']); c.beginPath(); c.arc(0, 4, 42, 0, TAU); c.fill(); },
    spoon: function (c) { line(c, 0, 48, 0, -18, '#5a3a1a', 10); line(c, 0, 48, 0, -18, '#b98a4a', 7); oval(c, 0, -32, 15, 20, '#5a3a1a'); oval(c, 0, -32, 13, 18, '#c99a5a'); oval(c, 1, -30, 8, 12, '#93672f'); },
    glove: function (c) { drawHand(c, -4, 20, -PI / 2, 1, 'open', CAST.rider, 1.7); }, 
    engine: function (c, t) { var j = Math.sin(t * 40) * 1.4; c.save(); c.translate(j, 0); box(c, -48, -6, 96, 48, 8, '#4c545a', '#1d2226', 3); box(c, -26, -48, 52, 46, 4, '#79838a', '#1d2226', 3); for (var i = 0; i < 5; i++) line(c, -32, -42 + i * 9, 32, -42 + i * 9, '#c3cbd0', 4); disc(c, -20, 18, 16, '#22282c'); gearShape(c, -20, 18, 13, 8, '#c98f3c', t * 4); line(c, 44, 10, 66, 24, '#8a5226', 14); disc(c, 24, 16, 8, '#c8372d'); c.restore(); }
  };
  // the bike of the ride (js/render.js) with the parts that are fitted; the own drawing only stays when that file is missing
  var myBike = null, myBikeKey = '';
  function fitted() {
    var lo = RB.save && RB.save.equipped || {}, k = ''; for (var n in lo) k += n + ':' + lo[n] + ';';
    if (!myBike || k !== myBikeKey) { myBikeKey = k; myBike = {}; try { var P = RB.parts, f = P && (P.computeStats || P.stats); myBike = f ? f.call(P, lo) || {} : {}; } catch (e) { log(e); } }
    return myBike;
  }
  function gameBike(c, t, o) {
    var R = RB.render, st, r, m = 138, wb, rot = num(o.spin, 0); if (!R || !R.drawBike) return false;
    try {
      st = fitted(); r = clamp(num(st.wheelRadius, 0.35), 0.2, 0.6); wb = num(st.wheelBase, 0);
      var pose = { x: 0, y: -r * m, r: r, wa: [-rot, -rot], t: t, throttle: rot > 0.5 ? 0.5 : 0, speed: rot > 0.5 && !o.frozen ? 7 : 0, vx: rot > 0.5 && !o.frozen ? 7 : 0, rider: !!o.rider, angle: 0, upgrades: st.upgrades || null, colors: st.colors || null };
      if (wb) pose.wb = wb; R.drawBike(c, st.visual, pose, m); return true;
    } catch (e) { log(e); return false; }
  }
  PROPS.bike = function (c, t, o) {
    o = o || {}; if (!gameBike(c, t, o)) { drawBike(c, t, o); return; }
    if (o.light) { glow(c, 92, -112, 60, '#fff0b8', 0.8); if (o.light !== 'lamp') beam(c, 92, -112, 1); }
  };
  var FLOOR = { bike: 1 };                                             // drawn from the ground up
  function steam(c, x, y, t, n) { c.lineCap = 'round'; for (var i = 0; i < n; i++) { var u = (t * 0.45 + i / n) % 1, px = x + (i - (n - 1) / 2) * 17; c.strokeStyle = 'rgba(255,250,240,' + (0.5 * Math.sin(u * PI)).toFixed(2) + ')'; c.lineWidth = 5 + u * 4; c.beginPath(); c.moveTo(px, y - u * 34); c.quadraticCurveTo(px + 9 * Math.sin(t * 2 + i), y - 12 - u * 34, px + 3, y - 25 - u * 34); c.stroke(); } }
  // name of the painted picture in js/stage-props.js for this thing in this shot, or null
  function painted(id) { var S = RB.stageProps; if (cur && cur.sh && cur.sh.hour != null && /^watch$/.test(id)) return null; if (!S || !S.resolve) return null; try { return S.resolve(id, run ? String(run.id).replace('r_', '') : null, cur ? cur.sh : null) || null; } catch (e) { return null; } }
  // painted pieces that belong to a thing or to the ground (art-src/place): the wall round the gate, tyre tracks, the neck below the big goat head. They take the light of the hour
  var SCENIC = { gatewall: 'place/gate_wall', tyretrack: 'place/tyre_track', goatneck: 'place/goat_neck' }, SCENIC_K = { gatewall: 1 / 2, tyretrack: 1 / 2.6, goatneck: 1 / 2.4 };
  function scenic(c, id, hour) { var tm = cur && cur.set && cur.set.tm, k = hour && tm ? clamp(num(tm.aa, 0) * 1.1, 0, 0.45) : 0; try { return !!(RB.paint && RB.paint.drawArt && RB.paint.drawArt(c, SCENIC[id], 0, 0, k > 0.03 ? { scale: SCENIC_K[id], tint: mix(tm.amb, '#1a1024', 0.25), tintA: k } : { scale: SCENIC_K[id] })); } catch (e) { log(e); return false; } }
  function radioStand(c, L) {                   // L like drawStands; outside it is the top of the old painted wall
    if (!L.length) return; if (cur.set && cur.set.inside || !RB.artIndex || !RB.artIndex[SCENIC.gatewall]) { drawStands(c, L, 770); return; }
    L.forEach(function (z) { var k = z.w * 1.35 / 168; c.save(); c.beginPath(); c.rect(z.x - z.w, z.y - 3, z.w * 2, 400); c.clip(); c.translate(z.x - 15 * k, z.y + 86 * k); c.scale(k, k); scenic(c, 'gatewall', 1); c.restore(); });
  }
  function drawProp(c, id, t, o) {
    o = o || {}; var q = painted(id); if (o.insert && q === 'sp_goat_head') scenic(c, 'goatneck', 0); if (q) try { if (RB.stageProps.draw(c, q, 0, 0, 100, t, { calm: calm(), still: calm(), frozen: !!o.frozen, open: o.open, insert: !!o.insert, px: o.px })) return; } catch (e) { log(e); }
    id = propId(id);
    if (SCENIC[id]) { scenic(c, id, 1); return; }
    if (PROPS[id]) { c.save(); try { PROPS[id](c, t, o); } catch (e) { log(e); } c.restore(); return; }
    c.save(); c.font = '84px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; c.fillText(id, 0, 4); c.restore();
  }

  // =================================================================== light (time of day)
  // top/mid/hor = sky, sun = [x, y, r, colour], haze = colour of the distance, amb = tint on the people, rim = edge light
  var TIME = {
    dawn: { top: '#33456e', mid: '#c98a8a', hor: '#ffd2a0', sun: [0.72, 0.6, 34, '#fff0c8'], haze: '#d8a898', amb: '#c98a9a', aa: 0.2, rim: '#ffd0a0', land: 0.72 },
    day: { top: '#2f7fc4', mid: '#7fbfe4', hor: '#d9eef0', sun: [0.76, 0.17, 38, '#fffbe6'], haze: '#b9d6e0', amb: '#ffffff', aa: 0.02, rim: '#fff6da', land: 1 },
    golden: { top: '#3d4f86', mid: '#e08a52', hor: '#ffd88a', sun: [0.7, 0.55, 46, '#fff3c4'], haze: '#e6a467', amb: '#e8853a', aa: 0.17, rim: '#ffd27a', land: 0.8 },
    dusk: { top: '#1a1d44', mid: '#6d3f72', hor: '#ee8464', sun: [0.27, 0.64, 32, '#ffb184'], haze: '#6e4a70', amb: '#5a3a7a', aa: 0.3, rim: '#ff9a78', land: 0.5, stars: 0.4, lamps: 1 },
    night: { top: '#060b20', mid: '#12224a', hor: '#2f4a78', sun: [0.74, 0.19, 27, '#eef3ff'], haze: '#1d3058', amb: '#1c2f66', aa: 0.38, rim: '#9fc4ff', land: 0.3, stars: 1, lamps: 1 },
    overcast: { top: '#626e7a', mid: '#8f9aa2', hor: '#c6cac8', haze: '#a4adb2', amb: '#7d8a96', aa: 0.2, rim: '#e4ecf0', land: 0.68, clouds: 1 },
    storm: { top: '#151b28', mid: '#38465a', hor: '#7d8684', haze: '#46525f', amb: '#26384e', aa: 0.35, rim: '#cfe2f2', land: 0.4, clouds: 2, lamps: 1 },
    dark: { top: '#0b0808', mid: '#1f1512', hor: '#3a2419', haze: '#2a1a14', amb: '#4a2414', aa: 0.32, rim: '#ffb060', land: 0.5, lamps: 1 }
  };
  // big story things as painted pictures (sets/ob_…), tinted with the hour once and kept; false = the own drawing stays
  var obs = [];
  function obDraw(c, id, k, tm, far) {
    var e = null, i, o, cv, g, q, dark, key; var aid = id.indexOf('/') < 0 ? 'sets/ob_' + id : id; if (!RB.artIndex || !RB.artIndex[aid] || !RB.paint || !RB.paint.art) return false; try { e = RB.paint.art(aid); } catch (x) { log(x); } if (!e || !e.ready || !e.img) return false;
    tm = tm || {}; key = id + '|' + tm.amb + tm.aa + tm.land; for (i = 0; i < obs.length; i++) if (obs[i].key === key) o = obs[i];
    if (!o) {
      q = (low ? 0.8 : 1.5) * (id === 'gear' ? 2.4 : 1); cv = mkCanvas(Math.round(e.w * q), Math.round(e.h * q)); g = cv.getContext('2d'); g.scale(q, q); g.drawImage(e.img, 0, 0, e.w, e.h); g.globalCompositeOperation = 'source-atop'; dark = id === 'pool' ? 0 : clamp(1 - num(tm.land, 1), 0, 0.72);
      if (dark > 0.02) { g.fillStyle = 'rgba(14,12,34,' + dark.toFixed(2) + ')'; g.fillRect(0, 0, e.w, e.h); } if (tm.aa > 0.03 && id !== 'pool') { g.fillStyle = rgba(tm.amb, tm.aa * 0.7); g.fillRect(0, 0, e.w, e.h); } if (far && tm.haze) { g.fillStyle = rgba(tm.haze, far * 0.6); g.fillRect(0, 0, e.w, e.h); }
      o = { key: key, cv: cv }; obs.unshift(o); if (obs.length > 4) { var z = obs.pop(); z.cv.width = z.cv.height = 1; }
    }
    c.save(); c.scale(k, k); c.imageSmoothingEnabled = true; c.drawImage(o.cv, -e.px, -e.py, e.w, e.h); c.restore(); return true;
  }
  function land(col, tm, far) { return mix(tm.land >= 1 ? col : mix('#0c0a14', col, tm.land), tm.haze, far); }      // atmospheric perspective

  // ------------------------------------------------------------------ painting kit (all static, painted once per set and plane)
  function pSky(c, W, tm, seed) {
    rect(c, 0, -80, W, 900, lg(c, 0, -80, 0, 600, [0, tm.top, 0.55, tm.mid, 1, tm.hor]));
    var i;
    if (tm.stars) for (i = 0; i < 150; i++) { var y = hash(seed + i * 3) * 430 - 40; c.fillStyle = 'rgba(255,250,230,' + (tm.stars * (0.2 + 0.75 * hash(i * 7 + seed)) * (1 - y / 480)).toFixed(2) + ')'; var r = hash(i * 5) > 0.93 ? 2.3 : 1.1; c.beginPath(); c.arc(hash(seed + i) * W, y, r, 0, TAU); c.fill(); }
    if (tm.sun) { var s = tm.sun, sx = s[0] * W, sy = s[1] * 720; glow(c, sx, sy, 420, s[3], 0.42); glow(c, sx, sy, 150, s[3], 0.6); disc(c, sx, sy, s[2], s[3]); if (tm === TIME.night) { disc(c, sx - 8, sy - 5, 6, 'rgba(150,170,205,.4)'); disc(c, sx + 9, sy + 7, 4, 'rgba(150,170,205,.4)'); } }
    var n = tm.clouds ? 20 : 6;
    for (i = 0; i < n; i++) cloud(c, hash(seed + i * 11) * W, 30 + hash(seed + i * 13) * (tm.clouds ? 270 : 300), 120 + hash(seed + i * 17) * 230, tm.clouds === 2 ? shade(tm.mid, -0.3 + hash(i) * 0.25) : mix(tm.mid, tm.hor, 0.5 + hash(i) * 0.4), tm.clouds ? 0.6 : 0.42);
  }
  function cloud(c, x, y, w, col, a) { for (var i = 0; i < 7; i++) { var u = i / 6 - 0.5; oval(c, x + u * w, y + Math.abs(u) * 14 - hash(i + x) * 12, w * 0.2 * (1.1 - Math.abs(u)), w * 0.075 * (1.2 - Math.abs(u)), rgba(col, a * 0.55)); } oval(c, x, y + 8, w * 0.55, w * 0.045, rgba(col, a)); }
  function pHills(c, W, y, amp, seed, col, col2) { c.fillStyle = col2 ? lg(c, 0, y - amp, 0, y + 200, [0, col, 1, col2]) : col; c.beginPath(); c.moveTo(0, 900); for (var x = 0; x <= W + 40; x += 40) c.lineTo(x, y - amp * (0.5 + 0.5 * Math.sin(x * 0.0043 + seed)) * (0.7 + 0.3 * Math.sin(x * 0.013 + seed * 2)) - hash(Math.floor(x / 40) + seed) * 7); c.lineTo(W + 40, 900); c.closePath(); c.fill(); }
  function pSea(c, W, y, tm, col) { rect(c, 0, y, W, 900 - y, lg(c, 0, y, 0, y + 260, [0, mix(col || '#2a6f8c', tm.hor, 0.5), 0.3, land(col || '#2a6f8c', tm, 0.2), 1, shade(land(col || '#1f5470', tm, 0.05), -0.3)])); var i, sx = tm.sun ? tm.sun[0] * W : -999; for (i = 0; i < 110; i++) { var yy = y + 3 + Math.pow(hash(i * 3.3), 1.6) * 230, k = (yy - y) / 230; c.fillStyle = 'rgba(255,255,255,' + (0.05 + 0.13 * hash(i)).toFixed(2) + ')'; c.fillRect(hash(i * 1.7) * W, yy, 26 + k * 90, 1.4 + k * 2.4); } if (tm.sun) for (i = 0; i < 60; i++) { yy = y + 2 + i * 3.6; c.fillStyle = rgba(tm.sun[3], 0.55 * (1 - i / 64)); var w = 14 + hash(i) * (30 + i * 1.6); c.fillRect(sx - w / 2 + (hash(i * 9) - 0.5) * (14 + i), yy, w, 2); } }
  function house(c, x, y, w, h, col, tm, far, seed) {
    var a = land(col, tm, far), d = shade(a, -0.2), i, j, lit = tm.lamps; rect(c, x, y - h, w, h, a); rect(c, x + w * 0.8, y - h, w * 0.2, h, d); rect(c, x - 2, y - h - 5, w + 4, 6, shade(a, 0.12));
    var cols = Math.max(1, Math.floor(w / 32)), rows = Math.max(1, Math.floor(h / 46)); var bal = ['#2f6f52', '#a83a2a', '#2f5f8c', '#b8862a'][Math.floor(hash(seed) * 4)];
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      var wx = x + 8 + i * ((w - 12) / cols), wy = y - h + 14 + j * 46, on = lit ? hash(seed + i * 3 + j * 7) > 0.5 : (tm.candles && hash(seed * 7 + i * 5 + j * 11) > 0.95);
      if (hash(seed * 3 + i * 5 + j) > 0.72 && far < 0.45) { box(c, wx - 3, wy - 2, 23, 30, 2, on ? mix(land(bal, tm, far), '#ffcf7a', 0.35) : land(bal, tm, far)); rect(c, wx + 1, wy + 3, 6, 12, on ? (lit ? '#ffe2a0' : '#d8944a') : shade(land(bal, tm, far), -0.4)); rect(c, wx + 10, wy + 3, 6, 12, on ? (lit ? '#ffe2a0' : '#d8944a') : shade(land(bal, tm, far), -0.4)); }
      else { rect(c, wx, wy, 13, 20, on ? (lit ? '#ffd98a' : '#d8944a') : shade(a, -0.45)); if (far < 0.3) { rect(c, wx - 2, wy + 20, 17, 3, shade(a, 0.1)); } }
    }
  }
  function town(c, W, y, tm, far, seed, o) {
    o = o || {}; var x = o.x0 || 0, x1 = o.x1 || W, i = 0, sc = o.s || 1, cols = ['#dcc08c', '#e8d2a2', '#cfae78', '#d9b98a', '#e3c694'];
    while (x < x1) { var w = (56 + hash(seed + i) * 80) * sc, h = (70 + hash(seed + i * 2.3) * 130) * sc; house(c, x, y + 4, w, h, cols[i % 5], tm, far, seed + i); if (hash(seed + i * 5) > 0.75) { var a = land('#c98a5a', tm, far); line(c, x + w * 0.5, y - h, x + w * 0.5, y - h - 26 * sc, shade(a, -0.4), 2); } x += w + (hash(seed + i * 7) > 0.8 ? 14 : 0); i++; }
  }
  function dome(c, x, y, r, tm, far, col) { var a = land(col || '#d9b98a', tm, far), d = shade(a, -0.25); rect(c, x - r * 1.15, y - r * 0.9, r * 2.3, r * 2.4, a); c.fillStyle = lg(c, x - r, 0, x + r, 0, [0, shade(a, 0.14), 0.6, a, 1, d]); c.beginPath(); c.ellipse(x, y - r * 0.85, r, r * 1.15, 0, PI, TAU); c.fill(); for (var i = -2; i <= 2; i++) { c.strokeStyle = rgba(d, 0.6); c.lineWidth = 2; c.beginPath(); c.ellipse(x, y - r * 0.85, Math.abs(i) * r * 0.4 + 0.1, r * 1.15, 0, i < 0 ? PI : -PI / 2, i < 0 ? PI * 1.5 : 0); c.stroke(); } rect(c, x - r * 0.14, y - r * 2.3, r * 0.28, r * 0.35, a); line(c, x, y - r * 2.3, x, y - r * 2.65, d, 3); for (i = -1; i <= 1; i++) rect(c, x + i * r * 0.6 - r * 0.1, y - r * 0.6, r * 0.2, r * 0.45, tm.lamps ? '#ffd98a' : shade(a, -0.45)); }
  function tower(c, x, y, w, h, tm, far, col) { var a = land(col || '#cfae78', tm, far), i; poly(c, [x - w * 0.6, y, x - w * 0.5, y - h, x + w * 0.5, y - h, x + w * 0.6, y], a); poly(c, [x + w * 0.2, y, x + w * 0.18, y - h, x + w * 0.5, y - h, x + w * 0.6, y], shade(a, -0.2)); for (i = -2; i <= 2; i++) rect(c, x + i * w * 0.24 - w * 0.08, y - h - w * 0.16, w * 0.16, w * 0.18, a); rect(c, x - w * 0.09, y - h * 0.72, w * 0.18, h * 0.14, tm.lamps ? '#ffcf7a' : shade(a, -0.5)); }
  function rock(c, x, y, w, h, col, seed) { var p = [x, y], n = 7, i; for (i = 0; i <= n; i++) { var u = i / n; p.push(x + w * (0.08 + u * 0.84) + (hash(seed + i) - 0.5) * w * 0.1, y - h * (0.55 + 0.45 * Math.sin(u * PI)) * (0.75 + 0.35 * hash(seed + i * 3))); } p.push(x + w, y); poly(c, p, col); poly(c, [p[4], p[5], p[6], p[7], p[8], p[9], x + w * 0.45, y], shade(col, 0.1)); poly(c, [p[12], p[13], p[14], p[15], x + w, y, x + w * 0.62, y], shade(col, -0.2)); }
  function cliff(c, x, y, w, h, tm, far, side, seed) { var a = land('#c9a26a', tm, far), i, p = side > 0 ? [x + w, y, x + w, y - h] : [x, y, x, y - h]; for (i = 0; i <= 8; i++) { var u = i / 8, px = side > 0 ? x + w - u * w : x + u * w; p.push(px + (hash(seed + i) - 0.5) * 26, y - h * (1 - Math.pow(u, 3) * 0.9) + hash(seed + i * 3) * 16); } p.push(side > 0 ? x : x + w, y); poly(c, p, a); for (i = 1; i < 7; i++) { c.strokeStyle = rgba(shade(a, i % 2 ? -0.25 : 0.12), 0.6); c.lineWidth = 4 + hash(i) * 5; c.beginPath(); c.moveTo(side > 0 ? x + w : x, y - h * i / 7.5); c.lineTo(side > 0 ? x + w * (0.02 + 0.13 * i / 7) + 20 : x + w * (0.93 - 0.1 * i / 7) - 20, y - h * i / 7.5 + 10); c.stroke(); } }
  function trilithon(c, x, y, s, tm, far) { var a = land('#c8ac78', tm, far), d = shade(a, -0.22); [[-1, 0.02], [1, -0.03]].forEach(function (q) { c.save(); c.translate(x + q[0] * 52 * s, y); c.rotate(q[1]); box(c, -20 * s, -150 * s, 40 * s, 156 * s, 9 * s, a); rect(c, 6 * s, -140 * s, 13 * s, 142 * s, d); for (var i = 0; i < 16; i++) disc(c, (-12 + (i % 4) * 7) * s, (-130 + Math.floor(i / 4) * 34 + (i % 2) * 9) * s, 1.8 * s, d); c.restore(); }); box(c, x - 88 * s, y - 190 * s, 176 * s, 44 * s, 10 * s, shade(a, 0.07)); rect(c, x - 82 * s, y - 158 * s, 164 * s, 11 * s, d); }
  function pillar(c, x, y0, y1, w, col) { c.fillStyle = lg(c, x - w / 2, 0, x + w / 2, 0, [0, shade(col, 0.15), 0.5, col, 1, shade(col, -0.35)]); c.fillRect(x - w / 2, y0, w, y1 - y0); rect(c, x - w * 0.7, y0, w * 1.4, w * 0.3, shade(col, 0.05)); rect(c, x - w * 0.7, y1 - w * 0.3, w * 1.4, w * 0.3, shade(col, -0.1)); }
  function pCave(c, W, col, seed, y) { var i, x; c.fillStyle = col; c.beginPath(); c.moveTo(0, -80); for (x = 0; x <= W + 60; x += 60) { i = x / 60; c.lineTo(x, 60 + hash(seed + i) * 70); c.lineTo(x + 26, 80 + hash(seed + i * 2) * (hash(seed + i * 5) > 0.6 ? 230 : 90)); } c.lineTo(W + 60, -80); c.closePath(); c.fill(); if (y) { c.beginPath(); c.moveTo(0, 900); for (x = 0; x <= W + 60; x += 60) { i = x / 60; c.lineTo(x, y + hash(seed + i * 3) * 24); c.lineTo(x + 30, y - hash(seed + i * 4) * (hash(seed + i * 6) > 0.66 ? 130 : 24)); } c.lineTo(W + 60, 900); c.closePath(); c.fill(); } }
  function lampS(c, x, y, h, tm) { line(c, x, y, x, y - h, '#1c1916', 6); line(c, x, y - h, x + 24, y - h, '#1c1916', 5); box(c, x + 15, y - h, 19, 25, 4, tm.lamps ? '#ffe2a0' : '#6d6a5c', '#1c1916', 3); if (tm.lamps) glow(c, x + 24, y - h + 12, 120, '#ffc25a', 0.55); }
  function pGround(c, W, y, col, tm, seed, o) { o = o || {}; var a = land(col, tm, 0.04), i; rect(c, 0, y, W, 900 - y, lg(c, 0, y, 0, y + 170, [0, shade(a, 0.08), 0.35, a, 1, shade(a, -0.45)])); rect(c, 0, y, W, 5, shade(a, 0.25)); if (o.road) { rect(c, 0, y + 34, W, 78, land('#4a4540', tm, 0.03)); for (i = 0; i < W; i += 130) rect(c, i, y + 70, 64, 5, land('#d9cfa8', tm, 0.05)); } else for (i = 0; i < 70; i++) { var yy = y + 9 + hash(seed + i) * 140; oval(c, hash(seed + i * 2.1) * W, yy, 5 + hash(i) * 16 * (0.4 + (yy - y) / 120), 2 + hash(i) * 3, rgba(shade(a, i % 2 ? -0.3 : 0.2), 0.55)); } }
  function plant(c, x, y, s, col) { for (var i = -3; i <= 3; i++) { c.strokeStyle = shade(col, i % 2 ? 0.1 : -0.12); c.lineWidth = 5 * s; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + i * 9 * s, y - 34 * s, x + i * 19 * s, y - (54 - Math.abs(i) * 8) * s); c.stroke(); } }
  function isle(c, x, y, w, tm, far, seed, extra) { var a = land('#8a6a48', tm, far), g = land('#8aa04e', tm, far), i, p = [x - w / 2, y]; for (i = 0; i <= 6; i++) p.push(x - w / 2 + w * i / 6 + (hash(seed + i) - 0.5) * w * 0.06, y + w * 0.42 * Math.sin(PI * (0.12 + i / 6 * 0.76)) * (0.7 + 0.5 * hash(seed + i * 2))); p.push(x + w / 2, y); poly(c, p, a); poly(c, [x, y, x + w / 2, y, p[14], p[15], p[12], p[13], p[10], p[11]], shade(a, -0.22)); oval(c, x, y, w / 2, w * 0.055, g); if (extra) extra(x, y); }
  function gearsBG(c, W, tm, far, seed, n, col, y0, y1, r0, r1) { for (var i = 0; i < n; i++) gearShape(c, hash(seed + i) * W, lerp(y0, y1, hash(seed + i * 3)), lerp(r0, r1, hash(seed + i * 7)), 10 + Math.floor(hash(seed + i * 11) * 9), land(col, tm, far + hash(i) * 0.1), hash(i) * 3, 0.24); }
  function wallS(c, W, col, tm, y0, y1, o) { o = o || {}; var a = land(col, tm, 0.03), i, j, bw = o.bw || 74, bh = o.bh || 38; rect(c, 0, y0, W, y1 - y0, a); for (j = 0; j * bh < y1 - y0; j++) for (i = -1; i * bw < W; i++) { var k = hash(i * 7 + j * 13); c.fillStyle = rgba(shade(a, k > 0.5 ? 0.09 : -0.1), 0.75); c.fillRect(i * bw + (j % 2) * bw / 2 + 2, y0 + j * bh + 2, bw - 4, bh - 4); } }
  function shelf(c, x, y, w, items) { rect(c, x, y, w, 10, '#5a3a1f'); rect(c, x, y + 10, w, 4, '#2f1d0f'); items.forEach(function (q, i) { c.save(); c.translate(x + (i + 0.5) * w / items.length, y - 30); c.scale(0.55, 0.55); drawProp(c, q, i * 1.3, {}); c.restore(); }); }
  function windowS(c, x, y, w, h, tm) { box(c, x - 10, y - 10, w + 20, h + 20, 5, '#6b4526'); rect(c, x, y, w, h, lg(c, 0, y, 0, y + h, [0, tm.top, 0.6, tm.mid, 1, tm.hor])); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); glow(c, x + w * 0.65, y + h * 0.55, w * 0.7, tm.hor, 0.7); town(c, x + w, y + h, tm, 0.45, 3, { x0: x - 10, x1: x + w, s: 0.42 }); c.restore(); line(c, x + w / 2, y, x + w / 2, y + h, '#6b4526', 7); line(c, x, y + h * 0.45, x + w, y + h * 0.45, '#6b4526', 7); }

  // ------------------------------------------------------------------ sets: planes [parallax depth, painter(c, W, time)]; g = ground line; time = default
  function P5(sky, far, mid, near, fg) { return [[0.04, sky], [0.16, far], [0.4, mid], [1, near], [1.7, fg]]; }
  function skyOf(s) { return function (c, W, tm) { pSky(c, W, tm, s); }; }
  function fgStone(c, W, tm) { var a = shade(land('#4a3a2a', tm, 0), -0.55); rock(c, -60, 830, 260, 150, a, 3); rock(c, W - 210, 840, 300, 180, a, 8); plant(c, 190, 760, 1.6, shade(a, 0.05)); plant(c, W - 250, 770, 1.8, shade(a, 0.05)); }
  var SETS = {
    coast: { time: 'golden', planes: P5(skyOf(5), function (c, W, tm) { pSea(c, W, 430, tm); cliff(c, W * 0.7, 470, W * 0.3, 210, tm, 0.55, 1, 3); town(c, W, 446, tm, 0.6, 21, { x0: 0, x1: W * 0.3, s: 0.45 }); dome(c, W * 0.2, 420, 26, tm, 0.6); }, function (c, W, tm) { [0.35, 0.56, 0.8].forEach(function (x, i) { c.save(); c.translate(W * x, 510 + i * 14); c.scale(0.8 + i * 0.2, 0.8 + i * 0.2); if (tm.land < 0.6) c.filter = 'none'; drawProp(c, 'boat', i * 2, {}); c.restore(); }); }, function (c, W, tm) { pGround(c, W, 590, '#d3b27a', tm, 4); rect(c, 0, 556, W, 10, land('#e8dcc0', tm, 0.05)); for (var x = 20; x < W; x += 66) { rect(c, x, 556, 9, 40, land('#d9cba8', tm, 0.05)); } }, fgStone) },
    city: { time: 'golden', planes: P5(skyOf(9), function (c, W, tm) { town(c, W, 480, tm, 0.62, 11, { s: 0.9 }); dome(c, W * 0.62, 380, 74, tm, 0.55); tower(c, W * 0.3, 470, 46, 250, tm, 0.58); }, function (c, W, tm) { town(c, W, 575, tm, 0.3, 37, { s: 1.35 }); }, function (c, W, tm) { house(c, -30, 600, 190, 560, '#d9b57c', tm, 0.03, 5); house(c, W - 200, 600, 230, 520, '#e0c08a', tm, 0.03, 9); pGround(c, W, 590, '#b79a6a', tm, 2, { road: 1 }); lampS(c, W * 0.24, 592, 250, tm); lampS(c, W * 0.74, 592, 250, tm); }, function () { }) },
    night: { time: 'night', planes: P5(skyOf(14), function (c, W, tm) { town(c, W, 500, tm, 0.5, 51, { s: 1.1 }); dome(c, W * 0.34, 400, 60, tm, 0.45); pSea(c, W, 500, tm); }, function (c, W, tm) { town(c, W, 575, tm, 0.2, 71, { s: 1.1 }); }, function (c, W, tm) { pGround(c, W, 590, '#8a7458', tm, 3, { road: 1 }); lampS(c, W * 0.2, 592, 270, tm); lampS(c, W * 0.52, 592, 270, tm); lampS(c, W * 0.84, 592, 270, tm); }, fgStone) },
    harbour: { time: 'dusk', planes: P5(skyOf(19), function (c, W, tm) { town(c, W, 440, tm, 0.55, 61, { s: 0.8 }); dome(c, W * 0.48, 350, 58, tm, 0.5); pSea(c, W, 440, tm); }, function (c, W, tm) { var k = land('#7a3f2a', tm, 0.25); [0.2, 0.72].forEach(function (u) { var x = W * u; line(c, x, 560, x, 170, k, 15); line(c, x - 60, 210, x + 210, 170, k, 11); line(c, x, 130, x + 200, 172, k, 4); line(c, x, 130, x - 56, 210, k, 4); line(c, x, 172, x, 130, k, 9); line(c, x + 176, 176, x + 176, 330, k, 3); rect(c, x + 150, 330, 52, 34, land('#4a5a62', tm, 0.25)); }); [0.4, 0.93].forEach(function (x, i) { c.save(); c.translate(W * x, 530); c.scale(1.4, 1.4); drawProp(c, 'boat', i, {}); c.restore(); }); }, function (c, W, tm) { pGround(c, W, 590, '#8d7a60', tm, 7); for (var i = 0; i < 6; i++) { box(c, W * (0.05 + i * 0.18), 566, 26, 32, 6, '#2b2724'); } c.save(); c.translate(W * 0.12, 548); drawProp(c, 'crate', 0); c.restore(); c.save(); c.translate(W * 0.9, 552); drawProp(c, 'rope', 0); c.restore(); }, fgStone) },
    cliffs: { time: 'day', planes: P5(skyOf(23), function (c, W, tm) { pSea(c, W, 420, tm); cliff(c, W * 0.62, 470, W * 0.4, 300, tm, 0.5, 1, 4); }, function (c, W, tm) { cliff(c, 0, 620, W * 0.36, 330, tm, 0.22, -1, 9); }, function (c, W, tm) { pGround(c, W, 590, '#c2a56e', tm, 9); for (var i = 0; i < 9; i++) plant(c, hash(i * 3) * W, 594, 0.6 + hash(i) * 0.5, land('#7d8a45', tm, 0.05)); rock(c, W * 0.82, 600, 150, 80, land('#b39563', tm, 0.05), 6); }, fgStone) },
    desert: { time: 'golden', planes: P5(skyOf(31), function (c, W, tm) { pHills(c, W, 480, 90, 2, land('#c98f55', tm, 0.55)); tower(c, W * 0.75, 470, 50, 130, tm, 0.55); }, function (c, W, tm) { pHills(c, W, 560, 80, 5, land('#c98a4a', tm, 0.25), land('#8a5a30', tm, 0.1)); for (var i = 0; i < 4; i++) { var x = W * (0.12 + i * 0.25); gearShape(c, x, 548, 44, 11, land('#7a4a2a', tm, 0.25), i, 0.35); } }, function (c, W, tm) { pGround(c, W, 590, '#d39a58', tm, 12); }, fgStone) },
    temple: { time: 'dawn', planes: P5(skyOf(37), function (c, W, tm) { pSea(c, W, 450, tm); pHills(c, W, 500, 40, 7, land('#b59a62', tm, 0.5)); }, function (c, W, tm) { trilithon(c, W * 0.24, 592, 1.25, tm, 0.25); trilithon(c, W * 0.76, 592, 1.5, tm, 0.22); trilithon(c, W * 0.5, 588, 0.9, tm, 0.4); }, function (c, W, tm) { pGround(c, W, 590, '#c9ab72', tm, 15); rock(c, W * 0.02, 606, 150, 130, land('#c0a26c', tm, 0.04), 2); for (var i = 0; i < 7; i++) plant(c, hash(i * 5 + 2) * W, 594, 0.6, land('#8a9450', tm, 0.05)); }, fgStone) },
    storm: { time: 'storm', planes: P5(skyOf(41), function (c, W, tm) { pSea(c, W, 430, tm, '#2c4a5a'); cliff(c, W * 0.66, 480, W * 0.36, 270, tm, 0.5, 1, 14); }, function (c, W, tm) { tower(c, W * 0.18, 600, 86, 330, tm, 0.25); }, function (c, W, tm) { pGround(c, W, 590, '#8f8062', tm, 17); }, fgStone) },
    mine: { time: 'dark', planes: P5(function (c, W, tm) { rect(c, 0, -80, W, 900, lg(c, 0, -80, 0, 800, [0, '#0a0706', 1, '#33201a'])); glow(c, W * 0.55, 440, 420, '#c9702e', 0.35); }, function (c, W) { pCave(c, W, '#2c1c16', 5, 540); }, function (c, W) { for (var i = 0; i < 5; i++) { var x = W * (0.06 + i * 0.23); rect(c, x, 130, 26, 480, '#4a3020'); rect(c, x + 18, 130, 8, 480, '#2f1d12'); line(c, x - 40, 148, x + 230, 148, '#4a3020', 26); line(c, x + 20, 230, x + 74, 160, '#3a2417', 15); box(c, x + 116, 162, 20, 28, 4, '#ffdf9a', '#1c120c', 3); glow(c, x + 126, 178, 150, '#ffb04a', 0.55); } }, function (c, W, tm) { pGround(c, W, 590, '#6a4a34', tm, 21); for (var x = 0; x < W; x += 44) rect(c, x, 612, 26, 9, '#2f1d12'); rect(c, 0, 606, W, 5, '#8a8f92'); rect(c, 0, 624, W, 6, '#a3a8aa'); }, function (c, W) { pCave(c, W, '#0c0706', 9, 0); }) },
    cave: { time: 'dark', planes: P5(function (c, W) { rect(c, 0, -80, W, 900, lg(c, 0, -80, 0, 800, [0, '#07090f', 1, '#1d3440'])); glow(c, W * 0.6, 430, 460, '#3fa0a8', 0.4); }, function (c, W) { pCave(c, W, '#1b2b36', 15, 540); }, function (c, W) { pCave(c, W, '#14202a', 25, 590); for (var i = 0; i < 12; i++) { var x = hash(i * 3) * W; poly(c, [x - 9, 586, x, 540 - hash(i) * 34, x + 9, 586], '#5fe0d8'); glow(c, x, 560, 60, '#5fe0d8', 0.4); } }, function (c, W, tm) { pGround(c, W, 590, '#4a5a5c', tm, 25); }, function (c, W) { pCave(c, W, '#05080b', 33, 0); }) },
    hypogeum: { time: 'dark', planes: P5(function (c, W) { rect(c, 0, -80, W, 900, lg(c, 0, -80, 0, 800, [0, '#140a08', 1, '#5a3220'])); glow(c, W * 0.5, 380, 420, '#e08a4a', 0.4); }, function (c, W) { for (var i = 0; i < 5; i++) { var x = W * (0.1 + i * 0.2); c.fillStyle = '#7a4a30'; c.fillRect(x - 100, 120, 200, 480); c.fillStyle = '#2a140e'; c.beginPath(); c.moveTo(x - 58, 600); c.lineTo(x - 50, 330); c.quadraticCurveTo(x, 240, x + 50, 330); c.lineTo(x + 58, 600); c.fill(); glow(c, x, 520, 90, '#ffa04a', 0.4); } }, function (c, W) { [0.02, 0.34, 0.67, 0.98].forEach(function (u, i) { pillar(c, W * u, -60, 610, 78, '#a8683f'); for (var j = 0; j < 4; j++) { c.strokeStyle = 'rgba(150,30,20,.6)'; c.lineWidth = 5; c.beginPath(); for (var a = 0; a < 16; a++) c.lineTo(W * u + Math.cos(a * 0.8) * a * 1.7, 150 + j * 110 + Math.sin(a * 0.8) * a * 1.7); c.stroke(); } }); }, function (c, W, tm) { pGround(c, W, 590, '#a06a44', tm, 31); }, function (c, W) { pCave(c, W, '#0d0604', 41, 0); }) },
    isole: { time: 'day', planes: P5(skyOf(43), function (c, W, tm) { isle(c, W * 0.2, 330, 200, tm, 0.5, 2, function (x, y) { town(c, W, y + 2, tm, 0.5, 3, { x0: x - 60, x1: x + 50, s: 0.4 }); }); isle(c, W * 0.78, 250, 260, tm, 0.42, 5, function (x, y) { dome(c, x, y - 26, 26, tm, 0.42); }); isle(c, W * 0.5, 420, 130, tm, 0.55, 8); }, function (c, W, tm) { for (var i = 0; i < 9; i++) cloud(c, hash(i * 3 + 1) * W, 500 + hash(i) * 90, 330, '#ffffff', 0.75 * Math.max(0.35, tm.land)); }, function (c, W, tm) { pGround(c, W, 590, '#8ba04f', tm, 33); line(c, 0, 640, W, 640, land('#8a6a48', tm, 0.02), 60); for (var i = 0; i < 9; i++) plant(c, hash(i * 7) * W, 594, 0.7, land('#7d9a45', tm, 0.03)); }, function (c, W, tm) { for (var i = 0; i < 4; i++) cloud(c, W * (0.05 + i * 0.32), 790, 460, '#ffffff', 0.55 * Math.max(0.3, tm.land)); }) },
    tempesta: { time: 'storm', planes: P5(skyOf(47), function (c, W, tm) { for (var i = 0; i < 12; i++) cloud(c, hash(i * 5) * W, 360 + hash(i * 3) * 160, 420, shade(tm.mid, 0.12), 0.7); isle(c, W * 0.74, 330, 190, tm, 0.45, 12); }, function (c, W, tm) { for (var i = 0; i < 9; i++) cloud(c, hash(i * 9) * W, 520 + hash(i) * 70, 420, shade(tm.top, 0.18), 0.85); }, function (c, W, tm) { rect(c, 0, 590, W, 300, '#3a2a20'); for (var x = 0; x < W; x += 52) { rect(c, x, 592, 48, 28, land('#8a6240', tm, 0.02)); } line(c, 0, 500, W, 500, '#5a4028', 9); for (x = 0; x < W; x += 104) line(c, x, 500, x, 594, '#5a4028', 9); }, fgStone) },
    arca: { time: 'dark', planes: P5(function (c, W) { rect(c, 0, -80, W, 900, lg(c, 0, -80, 0, 800, [0, '#150c0a', 1, '#4a2416'])); glow(c, W * 0.5, 330, 460, '#ff7a2a', 0.4); }, function (c, W, tm) { gearsBG(c, W, tm, 0.1, 5, 9, '#8a5030', 120, 470, 60, 150); }, function (c, W) { for (var i = 0; i < 6; i++) { var x = W * (0.02 + i * 0.19); pillar(c, x, -60, 600, 40, '#6d3f28'); for (var j = 0; j < 7; j++) { disc(c, x - 12, 10 + j * 84, 4, '#c98a5a'); disc(c, x + 12, 10 + j * 84, 4, '#c98a5a'); } } line(c, 0, 210, W, 236, '#8a4a28', 24); line(c, 0, 290, W, 276, '#5a3220', 16); [0.28, 0.66].forEach(function (u) { disc(c, W * u, 400, 48, '#3a1d12'); disc(c, W * u, 400, 38, '#ff9a3a'); disc(c, W * u, 400, 24, '#ffe2a0'); glow(c, W * u, 400, 170, '#ff8a2a', 0.5); }); }, function (c, W, tm) { rect(c, 0, 590, W, 300, lg(c, 0, 590, 0, 760, [0, '#7a4a30', 1, '#1d0f0a'])); for (var x = 0; x < W; x += 62) { line(c, x, 594, x - 60, 740, '#3a2015', 4); disc(c, x + 14, 604, 3.6, '#d9a47a'); } }, function (c, W) { rect(c, -10, -80, 60, 900, '#0b0504'); rect(c, W - 50, -80, 60, 900, '#0b0504'); }) },
    assedio: { time: 'dusk', planes: P5(skyOf(53), function (c, W, tm) { pSea(c, W, 450, tm); for (var i = 0; i < 6; i++) { var x = W * (0.08 + i * 0.17), a = land('#4a2f22', tm, 0.45); poly(c, [x - 36, 446, x + 36, 446, x + 26, 464, x - 28, 464], a); line(c, x, 446, x, 384, a, 4); c.fillStyle = land('#c9a88a', tm, 0.45); c.beginPath(); c.moveTo(x + 2, 386); c.quadraticCurveTo(x + 40, 414, x + 2, 440); c.fill(); } }, function (c, W, tm) { var a = land('#c49a62', tm, 0.2); poly(c, [0, 610, 0, 330, W * 0.3, 350, W * 0.38, 610], a); poly(c, [W, 610, W, 290, W * 0.72, 320, W * 0.62, 610], a); for (var x = 0; x < W * 0.3; x += 44) rect(c, x, 312 + x * 0.06, 26, 30, a); for (x = W * 0.73; x < W; x += 44) rect(c, x, 322 - (x - W * 0.72) * 0.1 - 24, 26, 30, a); tower(c, W * 0.15, 340, 54, 100, tm, 0.2); [0.44, 0.55].forEach(function (u, i) { glow(c, W * u, 540, 90, '#ff7a2a', 0.6); }); }, function (c, W, tm) { pGround(c, W, 590, '#a98455', tm, 37); [0.1, 0.88].forEach(function (u) { c.save(); c.translate(W * u, 566); for (var i = 0; i < 3; i++) { c.save(); c.translate(-34 + i * 34, 14); c.scale(0.4, 0.4); drawProp(c, 'cannonball', 0); c.restore(); } c.translate(0, -16); c.scale(0.4, 0.4); drawProp(c, 'cannonball', 0); c.restore(); }); }, fgStone) },
    serra: { time: 'night', inside: 1, planes: P5(function (c, W, tm) { rect(c, 0, -80, W, 900, lg(c, 0, -80, 0, 620, [0, '#151a44', 0.6, '#3b2a66', 1, '#7a4470'])); for (var i = 0; i < 22; i++) { var x = hash(i * 3) * W, h = 120 + hash(i * 5) * 250, w = 40 + hash(i) * 46, n = ['#37e0ff', '#ff6fb0', '#ffd27a'][i % 3]; rect(c, x, 480 - h, w, h + 90, mix('#1b2150', '#3a3070', hash(i * 7))); for (var j = 0; j < h / 26; j++) if (hash(i * 9 + j) > 0.55) rect(c, x + 7, 490 - h + j * 26, w - 14, 4, rgba(n, 0.5)); } },
      function (c, W) { var i, a, x; for (i = 0; i < 7; i++) { x = W * (i - 0.3) / 6; poly(c, [x, 560, x + 26, 60, x + 90, -60, x + 150, -60, x + 70, 90, x + 60, 560], 'rgba(170,225,235,.07)'); } for (i = 0; i <= 6; i++) { x = W * i / 6; a = W / 2 + (x - W / 2) * 0.7; poly(c, [x - 5, 580, x - 4, 70, a - 4, -80, a + 5, -80, x + 6, 72, x + 7, 580], i % 2 ? '#3a5a5e' : '#2c4550'); line(c, x - 4, 560, x - 3, 74, 'rgba(180,235,225,.45)', 2); } [70, 230, 390].forEach(function (y, k) { rect(c, 0, y, W, k ? 6 : 9, '#2c4550'); rect(c, 0, y, W, 2, 'rgba(180,235,225,.4)'); }); },
      function (c, W) { for (var k = 0; k < 2; k++) { var y = 400 + k * 104, i; for (i = 0; i * 74 < W + 60; i++) { var x = i * 74 + k * 30, id = ['fern', 'palm', 'flowerpot', 'fern'][(i * 3 + k) % 4], s = 0.7 + hash(i * 3 + k) * 0.35; c.save(); c.translate(x, y - 40 * s); c.scale(s, s); MORE[id](c, 0.6); c.restore(); } box(c, -10, y + 3, W + 20, 16, 2, '#4a6a70'); rect(c, 0, y + 3, W, 3, '#a8d8d0'); rect(c, 0, y + 19, W, 6, '#1c2438'); for (i = 0; i < W / 150; i++) glow(c, 70 + i * 150, y + 30, 70, i % 2 ? '#ff6fb0' : '#7ae0d8', 0.22); } line(c, W * 0.62, -80, W * 0.62, 150, '#241a26', 3); poly(c, [W * 0.62 - 26, 172, W * 0.62 - 9, 148, W * 0.62 + 9, 148, W * 0.62 + 26, 172], '#a8492f'); disc(c, W * 0.62, 176, 11, '#fff0c4'); glow(c, W * 0.62, 184, 240, '#ffb84a', 0.62); },
      function (c, W, tm) { pGround(c, W, 590, '#4a4654', tm, 23); poly(c, [W * 0.4, 640, W * 0.52, 596, W * 0.74, 596, W * 0.9, 640], 'rgba(255,190,100,.22)'); [[0.05, 1.9, 'fern'], [0.93, 2.1, 'palm'], [0.82, 1.3, 'fern']].forEach(function (q) { c.save(); c.translate(W * q[0], 612 - 46 * q[1]); c.scale(q[1], q[1]); MORE[q[2]](c, 0.6); c.restore(); }); },
      function (c) { c.save(); c.translate(-10, 700); c.scale(3.6, 3.6); many(7, function (i, a) { leafS(c, 0, 30, 60 + a * 30, -1.5 + i * 0.24, 7, i % 2 ? '#17303a' : '#1e3c3c'); }); c.restore(); }) },
    futuro: { time: 'night', planes: P5(skyOf(59), function (c, W, tm) { for (var i = 0; i < 26; i++) { var x = hash(i * 3) * W, h = 170 + hash(i * 5) * 330, w = 44 + hash(i) * 50, n = ['#37e0ff', '#ff4fb0', '#ffd24a'][i % 3]; rect(c, x, 520 - h, w, h, mix('#101a3a', '#2a3a70', hash(i * 7))); for (var j = 0; j < h / 22; j++) if (hash(i * 9 + j) > 0.45) rect(c, x + 6, 530 - h + j * 22, w - 12, 5, rgba(n, 0.55)); line(c, x + w / 2, 520 - h, x + w / 2, 490 - h, n, 2); } pSea(c, W, 510, tm, '#1a3a6a'); }, function (c, W) { for (var i = 0; i < 7; i++) { var x = W * i / 6.5, h = 260 + hash(i * 4) * 160; c.fillStyle = lg(c, x, 0, x + 110, 0, [0, '#1d2a55', 1, '#0d142e']); rr(c, x, 600 - h, 104, h + 20, 34); c.fill(); var n = i % 2 ? '#ff4fb0' : '#37e0ff'; rect(c, x + 12, 630 - h, 6, h - 60, n); glow(c, x + 15, 600 - h / 2, 110, n, 0.3); } c.strokeStyle = 'rgba(120,230,255,.6)'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 330); c.bezierCurveTo(W * 0.3, 260, W * 0.7, 420, W, 300); c.stroke(); }, function (c, W) { rect(c, 0, 590, W, 300, lg(c, 0, 590, 0, 760, [0, '#2a3a70', 1, '#080c1e'])); rect(c, 0, 590, W, 4, '#37e0ff'); glow(c, W * 0.5, 592, W * 0.4, '#37e0ff', 0.22); for (var x = 0; x < W; x += 120) line(c, x + 60, 600, x - 30, 780, 'rgba(90,200,255,.35)', 3); }, function () { }) },
    orologio: { time: 'dusk', planes: P5(function (c, W) { rect(c, 0, -80, W, 900, lg(c, 0, -80, 0, 800, [0, '#120a24', 0.6, '#4a2350', 1, '#b0623a'])); clockFace(c, W * 0.55, 330, 250, 3, { rim: '#6a4530', face: '#c9a070', m: 5.98, h: 6.2, set: 1 }); glow(c, W * 0.55, 330, 420, '#ffb45a', 0.35); }, function (c, W, tm) { gearsBG(c, W, tm, 0.3, 3, 10, '#8a5a34', 60, 560, 40, 130); }, function (c, W, tm) { gearsBG(c, W, tm, 0.05, 13, 6, '#6a3f24', 380, 640, 80, 170); [0.06, 0.92].forEach(function (u) { pillar(c, W * u, -60, 610, 54, '#5a3a2e'); }); line(c, W * 0.3, -80, W * 0.3, 330, '#8a6a3a', 7); disc(c, W * 0.3, 350, 40, '#d9a441'); disc(c, W * 0.3 - 8, 342, 22, '#f4d27a'); }, function (c, W) { rect(c, 0, 590, W, 300, lg(c, 0, 590, 0, 760, [0, '#9a6a3a', 1, '#1f1018'])); for (var x = 0; x < W; x += 40) rect(c, x, 582, 22, 12, '#b8863a'); }, function (c, W, tm) { gearShape(c, 40, 790, 170, 14, '#140a14', 0.3, 0.3); gearShape(c, W - 40, 60, 150, 14, '#140a14', 0.7, 0.3); }) },
    officina: { time: 'golden', inside: 1, planes: P5(function (c, W, tm) { wallS(c, W, '#a07c52', tm, -80, 900); windowS(c, W * 0.6, 130, 210, 190, tm); }, function (c, W) { rect(c, W * 0.08, 90, W * 0.34, 210, '#6a4a2c'); c.strokeStyle = '#3f2a17'; c.lineWidth = 6; c.strokeRect(W * 0.08, 90, W * 0.34, 210); ['wrench', 'spoon', 'wrench', 'gear', 'wrench', 'chain', 'key'].forEach(function (p, i) { c.save(); c.translate(W * 0.08 + 40 + (i % 4) * W * 0.082, 145 + Math.floor(i / 4) * 95); c.scale(0.62, 0.62); c.rotate(i * 0.3 - 0.4); drawProp(c, p, 1); c.restore(); }); }, function (c, W) { shelf(c, W * 0.44, 210, W * 0.13, ['battery', 'toolbox']); shelf(c, W * 0.83, 260, W * 0.17, ['tyre', 'bottle', 'gear']); line(c, W * 0.5, -80, W * 0.5, 66, '#1c1512', 4); poly(c, [W * 0.5 - 46, 96, W * 0.5 + 46, 96, W * 0.5 + 18, 60, W * 0.5 - 18, 60], '#2f5f52'); glow(c, W * 0.5, 104, 330, '#ffd27a', 0.55); oval(c, W * 0.5, 99, 26, 9, '#fff6d8'); }, function (c, W, tm) { pGround(c, W, 590, '#7a6450', tm, 51); box(c, W * 0.03, 482, W * 0.26, 18, 3, '#8a5c30', '#3a2412', 3); rect(c, W * 0.05, 500, 16, 100, '#5a3a1c'); rect(c, W * 0.26, 500, 16, 100, '#5a3a1c'); c.save(); c.translate(W * 0.1, 456); c.scale(0.62, 0.62); drawProp(c, 'engine', 0); c.restore(); c.save(); c.translate(W * 0.2, 450); c.scale(0.55, 0.55); drawProp(c, 'radio', 0); c.restore(); for (var i = 0; i < 3; i++) { c.save(); c.translate(W * 0.93, 570 - i * 24); c.scale(1, 0.32); wheelS(c, 0, 0, 58, 0, '#4a4a4a'); c.restore(); } oval(c, W * 0.55, 640, 120, 12, 'rgba(20,14,12,.4)'); }, function () { }) },
    cucina: { time: 'golden', inside: 1, planes: P5(function (c, W, tm) { rect(c, 0, -80, W, 900, lg(c, 0, 0, 0, 600, [0, land('#e2bc7c', tm, 0.06), 1, land('#c9925a', tm, 0.06)])); for (var y = 0; y < 5; y++) for (var x = 0; x * 46 < W; x++) { box(c, x * 46 + 2, 330 + y * 46, 42, 42, 3, (x + y) % 2 ? land('#f0e6d0', tm, 0.05) : land('#5b93a8', tm, 0.05)); } windowS(c, W * 0.12, 90, 190, 170, tm); c.save(); c.beginPath(); c.rect(W * 0.12, 90, 190, 170); c.clip(); drawTree(c, W * 0.12 + 62, 262, 150, tm); c.restore(); }, function (c, W) { shelf(c, W * 0.42, 190, W * 0.26, ['jackfruit', 'cup', 'bottle', 'bread']); shelf(c, W * 0.76, 170, W * 0.2, ['pot', 'cup', 'flower']); shelf(c, W * 0.2, 306, W * 0.6, []); drawShelf(c, W * 0.21, 306, W * 0.58); for (var i = 0; i < 6; i++) { var x = W * 0.44 + i * 38; line(c, x, 214, x, 236, '#5a3a1f', 3); for (var j = 0; j < 4; j++) disc(c, x + (j % 2 ? 6 : -6), 242 + j * 11, 8, '#c8372d'); } }, function (c, W, tm) { box(c, W * 0.66, 424, W * 0.4, 190, 8, land('#3a3a40', tm, 0.05), '#17171a', 4); box(c, W * 0.7, 480, W * 0.12, 90, 6, '#1a1210'); glow(c, W * 0.76, 530, 100, '#ff8a2a', 0.75); c.save(); c.translate(W * 0.76, 380); drawProp(c, 'pot', 1); c.restore(); }, function (c, W, tm) { pGround(c, W, 590, '#a8663f', tm, 61); for (var x = 0; x < W; x += 74) line(c, x, 594, x - 60, 780, 'rgba(60,25,15,.35)', 3); drawTable(c, W); }, function () { }) },
    cafe: { time: 'dusk', inside: 1, planes: P5(function (c, W, tm) { wallS(c, W, '#8a4a34', tm, -80, 900, { bw: 58, bh: 26 }); windowS(c, W * 0.08, 120, 230, 210, tm); }, function (c, W) { shelf(c, W * 0.46, 170, W * 0.44, ['cup', 'bottle', 'cup', 'bottle', 'cup', 'book']); shelf(c, W * 0.46, 270, W * 0.44, ['bottle', 'cup', 'flower', 'cup', 'bottle', 'cup']); }, function (c, W) { [0.3, 0.5, 0.7, 0.9].forEach(function (u) { line(c, W * u, -80, W * u, 74, '#1c1210', 3); disc(c, W * u, 88, 15, '#fff0c4'); glow(c, W * u, 88, 190, '#ffb84a', 0.5); }); }, function (c, W, tm) { pGround(c, W, 590, '#6a4230', tm, 71); box(c, W * 0.44, 452, W * 0.62, 150, 6, '#5a3320', '#2a150c', 4); box(c, W * 0.43, 436, W * 0.64, 20, 5, '#8a5a34'); c.save(); c.translate(W * 0.88, 404); c.scale(0.7, 0.7); drawProp(c, 'engine', 0); c.restore(); }, function () { }) },
    mare: { time: 'day', planes: P5(skyOf(67), function (c, W, tm) { pSea(c, W, 420, tm); town(c, W, 424, tm, 0.65, 4, { x0: W * 0.6, x1: W, s: 0.32 }); }, function () { }, function (c, W, tm) { c.fillStyle = land('#2f7fb0', tm, 0.03); c.beginPath(); c.moveTo(0, 584); c.quadraticCurveTo(W * 0.5, 616, W, 560); c.lineTo(W, 900); c.lineTo(0, 900); c.fill(); c.strokeStyle = land('#e8c23a', tm, 0.02); c.lineWidth = 15; c.beginPath(); c.moveTo(0, 590); c.quadraticCurveTo(W * 0.5, 622, W, 566); c.stroke(); c.strokeStyle = land('#c8372d', tm, 0.02); c.lineWidth = 11; c.beginPath(); c.moveTo(0, 612); c.quadraticCurveTo(W * 0.5, 644, W, 588); c.stroke(); }, function () { }) },
    strada: { time: 'golden', planes: P5(skyOf(71), function (c, W, tm) { pHills(c, W, 480, 80, 3, land('#b99a62', tm, 0.55)); town(c, W, 470, tm, 0.6, 9, { x0: W * 0.55, x1: W * 0.8, s: 0.4 }); }, function (c, W, tm) { pHills(c, W, 565, 50, 9, land('#a88a55', tm, 0.25)); for (var i = 0; i < 9; i++) { var x = i * W / 8; rect(c, x, 480, 7, 100, land('#4a3524', tm, 0.2)); line(c, x - 22, 490, x + 30, 490, land('#4a3524', tm, 0.2), 5); } }, function (c, W, tm) { pGround(c, W, 590, '#a88a58', tm, 81, { road: 1 }); for (var x = 0; x < W; x += 90) box(c, x, 566, 80, 30, 6, land('#c9ab78', tm, 0.05)); }, fgStone) },
    cielo: { time: 'day', planes: P5(skyOf(83), function (c, W, tm) { for (var i = 0; i < 9; i++) cloud(c, hash(i * 7) * W, 300 + hash(i * 3) * 280, 380, mix(tm.hor, '#ffffff', 0.5), 0.7 * Math.max(0.3, tm.land)); }, function (c, W, tm) { for (var i = 0; i < 8; i++) cloud(c, hash(i * 5 + 2) * W, 560 + hash(i) * 110, 470, mix(tm.hor, '#ffffff', 0.6), 0.85 * Math.max(0.3, tm.land)); }, function () { }, function () { }) },
    chiesa: { time: 'golden', inside: 1, planes: P5(function (c, W, tm) { rect(c, 0, -80, W, 900, lg(c, 0, -80, 0, 700, [0, '#3a2a30', 1, '#8a6a4a'])); [0.3, 0.5, 0.7].forEach(function (u, i) { var x = W * u; c.fillStyle = tm.hor; c.beginPath(); c.moveTo(x - 34, 330); c.lineTo(x - 34, 170); c.quadraticCurveTo(x, 100, x + 34, 170); c.lineTo(x + 34, 330); c.fill(); ['#c8372d', '#2f7fb0', '#e2a72e', '#5c9a4a'].forEach(function (q, j) { rect(c, x - 30 + (j % 2) * 31, 186 + Math.floor(j / 2) * 70, 28, 64, rgba(q, 0.6)); }); c.fillStyle = lg(c, x, 200, x - 200, 640, [0, rgba(tm.hor, 0.4), 1, rgba(tm.hor, 0)]); c.beginPath(); c.moveTo(x - 34, 180); c.lineTo(x + 34, 180); c.lineTo(x - 60, 640); c.lineTo(x - 270, 640); c.fill(); }); }, function (c, W) { for (var i = 0; i < 4; i++) { var x = W * (0.12 + i * 0.25); c.strokeStyle = '#8a6a52'; c.lineWidth = 26; c.beginPath(); c.arc(x + W * 0.125, 190, W * 0.125, PI, TAU); c.stroke(); } }, function (c, W) { [0.0, 0.25, 0.75, 1].forEach(function (u) { pillar(c, W * u, -60, 610, 64, '#b99470'); }); [0.38, 0.62].forEach(function (u) { c.save(); c.translate(W * u, 540); c.scale(0.9, 0.9); drawProp(c, 'candle', 0); c.restore(); }); }, function (c, W, tm) { pGround(c, W, 590, '#8a705a', tm, 91); for (var x = 0; x < W; x += 80) rect(c, x, 600, 40, 14, 'rgba(40,24,20,.4)'); }, function () { }) },
    nero: { time: 'dark', inside: 1, planes: P5(function (c, W) { rect(c, 0, -80, W, 900, '#050407'); glow(c, W / 2, 300, 520, '#5a4a66', 0.5); }, function () { }, function (c, W) { c.fillStyle = lg(c, 0, -80, 0, 620, [0, 'rgba(255,240,210,.3)', 1, 'rgba(255,240,210,.04)']); c.beginPath(); c.moveTo(W / 2 - 40, -80); c.lineTo(W / 2 + 40, -80); c.lineTo(W / 2 + 270, 640); c.lineTo(W / 2 - 270, 640); c.fill(); }, function (c, W) { oval(c, W / 2, 620, 290, 40, 'rgba(255,240,210,.14)'); }, function () { }) }
  };

  // the colossal thing of a wide shot: never completely visible, always moving a little
  var COLOSSI = {
    arca: function (c, W, t, tm) { c.save(); c.translate(W * 0.6 - t * 5, 330 + Math.sin(t * 0.4) * 5); if (obDraw(c, 'sets/s_ark', 0.78, tm, 0.45)) { c.restore(); return; } c.restore(); var a = land('#8a4a2a', tm, 0.35), y = 210 + Math.sin(t * 0.4) * 5, x = W * 0.62 - t * 5; c.fillStyle = a; c.beginPath(); c.moveTo(x - 560, y - 20); c.quadraticCurveTo(x - 430, y + 130, x - 160, y + 142); c.lineTo(x + 480, y + 142); c.lineTo(x + 640, y - 40); c.closePath(); c.fill(); rect(c, x - 420, y - 74, 900, 60, shade(a, 0.08)); for (var i = 0; i < 9; i++) { rect(c, x - 380 + i * 96, y - 150 - hash(i) * 70, 54, 90 + hash(i) * 70, shade(a, -0.1)); disc(c, x - 330 + i * 92, y + 46, 11, '#ffc25a'); glow(c, x - 330 + i * 92, y + 46, 40, '#ff9a3a', 0.6); } for (i = 0; i < 4; i++) gearShape(c, x - 260 + i * 200, y + 128, 62, 12, shade(a, -0.25), t * (i % 2 ? 0.4 : -0.4), 0.3); glow(c, x - 100, y + 190, 300, '#ff7a2a', 0.3); },
    clock: function (c, W, t, tm) { clockFace(c, W * 0.6, 262, 212, t, { rim: land('#b8863a', tm, 0.35), face: land('#e8d6a8', tm, 0.35), m: t * 0.35 + 5.6, h: 5.9 }); gearShape(c, W * 0.6 - 268, 402, 104, 16, land('#8a5a34', tm, 0.35), t * 0.25, 0.3); },
    cannon: function (c, W, t, tm) { var a = land('#4a4640', tm, 0.22); c.save(); c.translate(W * 0.68, 500); c.rotate(-0.42); rr(c, -420, -80, 640, 160, 70); c.fillStyle = lg(c, 0, -80, 0, 80, [0, shade(a, 0.25), 1, shade(a, -0.4)]); c.fill(); for (var i = 0; i < 5; i++) rect(c, -400 + i * 130, -90, 26, 180, shade(a, -0.15)); oval(c, -424, 0, 36, 86, shade(a, -0.6)); c.restore(); gearShape(c, W * 0.76, 560, 130, 14, shade(a, -0.2), t * 0.2, 0.28); },
    eye: function (c, W, t) { var o = clamp(Math.sin(t * 0.7) * 3 + 2, 0.06, 1); oval(c, W * 0.55, 240, 270, 130 * o, '#0c0508'); oval(c, W * 0.55, 240, 250, 112 * o, '#ff8a2a'); oval(c, W * 0.55, 240, 220, 100 * o, '#ffc25a'); oval(c, W * 0.55 + Math.sin(t * 0.9) * 40, 240, 34, 100 * o, '#17070a'); glow(c, W * 0.55, 240, 420, '#ff7a2a', 0.4); },
    ship: function (c, W, t, tm) { var a = land('#4a3a36', tm, 0.3), x = W * 0.66 + Math.sin(t * 0.3) * 8, r = Math.sin(t * 0.6) * 0.012; c.save(); c.translate(x, 480); c.rotate(r); if (obDraw(c, 'ship', 1, tm, 0.3)) { c.restore(); return; } poly(c, [-330, -60, 330, -100, 270, 80, -240, 80], a); poly(c, [-330, -60, 330, -100, 326, -80, -322, -42], shade(a, 0.25)); [-150, 40, 200].forEach(function (m, i) { line(c, m, -70, m, -430, shade(a, -0.2), 11); c.fillStyle = land('#b9a48a', tm, 0.28); c.beginPath(); c.moveTo(m - 72, -390); c.quadraticCurveTo(m + 46, -290, m - 66, -170); c.lineTo(m + 74, -165); c.quadraticCurveTo(m + 120, -290, m + 68, -390); c.fill(); }); c.restore(); },
    giant: function (c, W, t, tm) { var a = land('#6d6250', tm, 0.35), x = W * 0.64, b = Math.sin(t * 0.9) * 6; c.fillStyle = a; c.beginPath(); c.moveTo(x - 270, 640); c.quadraticCurveTo(x - 290, 250 + b, x - 90, 210 + b); c.lineTo(x + 90, 210 + b); c.quadraticCurveTo(x + 290, 250 + b, x + 270, 640); c.fill(); box(c, x - 96, 24 + b, 192, 210, 70, a); [-1, 1].forEach(function (s) { oval(c, x + s * 40, 116 + b, 17, 10, '#ffd27a'); glow(c, x + s * 40, 116 + b, 70, '#ffb04a', 0.8); }); },
    storm: function (c, W, t, tm) { for (var i = 0; i < 26; i++) { var u = i / 25, y = 560 - u * 640, w = 50 + u * u * 520; c.strokeStyle = rgba(mix('#5a4a44', '#b0917a', hash(i)), 0.5); c.lineWidth = 34; c.beginPath(); c.ellipse(W * 0.64 + Math.sin(t * 1.4 + u * 5) * 26 * (1 - u * 0.4), y, w, 26 + u * 40, 0, t * 2.4 + i, t * 2.4 + i + 4.2); c.stroke(); } }
  };
  // =================================================================== more things (planes, no outlines; bottom at y = 46, light from the left)
  function many(n, f) { for (var i = 0; i < n; i++) f(i, hash(i * 3.7 + 1), hash(i * 5.3 + 2)); }
  function hatShape(c, x, y, s) { c.save(); c.translate(x, y); c.scale(s, s); poly(c, [-52, 10, -30, 0, 32, -2, 54, 8, 40, 18, 4, 23, -38, 19], '#d9b25e'); poly(c, [-38, 19, 4, 23, 40, 18, 54, 8, 20, 13, -20, 13], '#8d5d3c'); poly(c, [-27, 6, -25, -18, -12, -30, 12, -31, 26, -18, 28, 5, 4, 11], '#ecca7c'); poly(c, [6, 10, 10, -31, 26, -18, 28, 5], '#b08142'); poly(c, [-27, 6, -27, -4, 2, 2, 28, -5, 28, 5, 4, 11], '#b23a35'); poly(c, [4, 11, 3, 2, 28, -5, 28, 5], '#73242f'); many(9, function (i, a, b) { line(c, -20 + a * 38, -24 + b * 14, -21 + a * 40, -12 + b * 12, i % 2 ? 'rgba(255,236,180,.6)' : 'rgba(110,60,50,.4)', 1.3); }); c.restore(); }
  function benchShape(c) {
    [-42, 34].forEach(function (x, i) { poly(c, [x, -2, x + 8, -2, x + 10, 46, x - 1, 46], i ? '#4a2b2e' : '#6a4032'); poly(c, [x + 1, -44, x + 7, -45, x + 8, 0, x, 0], '#5a3530'); });
    many(3, function (i) { var y = -44 + i * 13; poly(c, [-52, y, 51, y - 2, 52, y + 8, -51, y + 10], i % 2 ? '#3f8f86' : '#4aa396'); poly(c, [-52, y, 51, y - 2, 51, y + 1, -52, y + 3], '#a5dcb8'); poly(c, [20, y, 51, y - 2, 52, y + 8, 14, y + 9], 'rgba(42,18,56,.25)'); });
    poly(c, [-54, -4, 50, -5, 57, 4, -57, 5], '#5cb5a2'); poly(c, [-57, 5, 57, 4, 56, 11, -56, 12], '#2a5f66'); line(c, -50, -1, 48, -2, '#bfe9c4', 1.6); [[-30, -38], [18, -26], [-8, 2], [36, -13]].forEach(function (q) { poly(c, [q[0], q[1], q[0] + 9, q[1] - 1, q[0] + 7, q[1] + 3, q[0] + 1, q[1] + 3], '#8a5a3c'); });
  }
  function hullShape(c, col, dk) { poly(c, [-96, 8, -84, 12, 70, 12, 98, -2, 84, 30, 66, 44, -70, 44, -88, 28], col); poly(c, [0, 12, 70, 12, 98, -2, 84, 30, 66, 44, 10, 44], dk); poly(c, [-92, 18, 92, 16, 90, 21, -90, 23], '#e8c86a'); }
  function leafS(c, x, y, len, a, w, col) { var ca = Math.cos(a), sa = Math.sin(a), mx = x + ca * len * 0.5, my = y + sa * len * 0.5; poly(c, [x, y, mx - sa * w, my + ca * w, x + ca * len, y + sa * len], col); poly(c, [x, y, mx + sa * w, my - ca * w, x + ca * len, y + sa * len], shade(col, 0.22)); }
  function potShape(c) { poly(c, [-27, 8, 27, 7, 21, 46, -19, 46], '#c06a42'); poly(c, [6, 8, 27, 7, 21, 46, 5, 46], '#7c3838'); poly(c, [-31, -2, 31, -3, 30, 10, -30, 11], '#d98352'); poly(c, [8, -2, 31, -3, 30, 10, 8, 11], '#8f4440'); poly(c, [-25, -2, 25, -3, 18, -7, -17, -7], '#3b2230'); line(c, 0, -5, 1, -27, '#5f8f3e', 4); leafS(c, 0, -20, 24, -2.7, 6, '#6fa544'); leafS(c, 1, -24, 25, -0.55, 6, '#5a9040'); leafS(c, 1, -26, 14, -1.5, 5, '#a8cf62'); }
  function printS(c, x, y, r) { c.save(); c.translate(x, y); c.rotate(r); poly(c, [-9, 22, -11, 4, -9, -14, -2, -24, 7, -20, 10, -6, 6, 6, 8, 20, 2, 27], 'rgba(40,52,84,.62)'); poly(c, [-6, 18, -8, 2, -5, -12, 0, -17, -2, 0, -3, 20], 'rgba(190,220,230,.55)'); c.restore(); }
  function leverShape(c, a, b, hi) { poly(c, [-62, -16, -30, -24, -20, -8, -28, 12, -60, 6], shade(a, -0.3)); poly(c, [-44, -4, -20, -8, -28, 12, -60, 6], b); disc(c, -34, -4, 9, hi); disc(c, -34, -4, 4, '#3a2a3c'); poly(c, [-26, -14, 24, -8, 62, 14, 78, 34, 70, 40, 50, 24, 16, 6, -26, 4], a); poly(c, [-26, 0, 16, 2, 50, 20, 72, 38, 70, 40, 50, 24, 16, 6, -26, 4], b); poly(c, [-22, -12, 24, -6, 58, 13, 24, -1, -22, -7], hi); line(c, -62, -4, -96, -12, '#2c2030', 6); }
  var MORE = {
    bench: function (c) { c.scale(1.65, 1); benchShape(c); },
    chair: function (c) { [[-22, 46, -20, 6], [22, 46, 18, 6], [-14, 40, -12, 4], [27, 38, 24, 4]].forEach(function (q, i) { line(c, q[0], q[1], q[2], q[3], i % 2 ? '#5a3030' : '#8a5636', 6); }); poly(c, [-20, 6, -22, -50, -15, -50, -13, 6], '#9a6440'); poly(c, [15, 4, 15, -52, 22, -52, 23, 4], '#5d3434'); [-46, -32, -18].forEach(function (y) { poly(c, [-20, y, 21, y - 2, 21, y + 6, -20, y + 8], '#b07a4c'); poly(c, [4, y - 1, 21, y - 2, 21, y + 6, 4, y + 7], '#74443c'); }); poly(c, [-27, 4, 25, 2, 31, 10, -25, 13], '#e0b970'); poly(c, [-25, 13, 31, 10, 30, 15, -24, 18], '#8d5d3c'); many(8, function (i) { line(c, -22 + i * 6, 5, -20 + i * 6.4, 11, 'rgba(120,70,50,.45)', 1.4); }); },
    benchcase: function (c) {
      poly(c, [-88, 36, 88, 34, 94, 46, -94, 46], '#5b4a78'); poly(c, [0, 35, 88, 34, 94, 46, 0, 46], '#33244c'); poly(c, [-88, 36, 88, 34, 86, 30, -86, 31], '#a89bc4'); c.save(); c.translate(0, -8); c.save(); c.scale(1.36, 0.92); benchShape(c); c.restore(); hatShape(c, 22, -11, 0.5); c.restore();
      poly(c, [-86, -78, 86, -80, 86, 31, -86, 32], 'rgba(150,215,235,.13)'); poly(c, [-86, -78, -72, -86, 76, -88, 86, -80], 'rgba(220,245,250,.45)'); poly(c, [-74, -78, -46, -79, -78, 24, -86, 30, -86, -40], 'rgba(255,255,255,.24)'); poly(c, [30, -79, 42, -80, 4, 31, -4, 31], 'rgba(255,255,255,.15)'); poly(c, [62, -80, 86, -80, 86, 31, 70, 31], 'rgba(42,18,70,.3)');
      [[-86, -78, -86, 32], [86, -80, 86, 31], [-86, -78, 86, -80]].forEach(function (q) { line(c, q[0], q[1], q[2], q[3], '#d8f0f2', 2.2); }); poly(c, [-20, 37, 20, 37, 20, 44, -20, 44], '#f0dca0');
    },
    hat: function (c) { hatShape(c, 0, 8, 1); },
    tophat: function (c) { poly(c, [-30, 22, -26, -44, 26, -46, 30, 22], '#4a3058'); poly(c, [6, 24, 8, -45, 26, -46, 30, 22], '#281636'); poly(c, [-26, -44, 26, -46, 18, -51, -18, -50], '#7d5f88'); poly(c, [-30, 22, -29, 9, 29, 8, 30, 22], '#a8492f'); poly(c, [-54, 24, -30, 17, 30, 16, 55, 22, 34, 35, -32, 36], '#573a66'); poly(c, [-54, 24, -32, 36, 34, 35, 55, 22, 10, 30], '#241431'); },
    ship: function (c) { hullShape(c, '#a8452f', '#5d2434'); poly(c, [-70, 12, -66, -14, 20, -16, 28, 12], '#efe2c4'); poly(c, [-10, 12, -8, -15, 20, -16, 28, 12], '#a88f98'); poly(c, [-52, -14, -48, -36, 4, -37, 8, -15], '#dccba6'); poly(c, [-20, -14, -18, -36, 4, -37, 8, -15], '#927888'); poly(c, [-38, -36, -34, -64, -14, -65, -12, -36], '#e0a13c'); poly(c, [-26, -36, -24, -64, -14, -65, -12, -36], '#8c4a35'); poly(c, [-35, -56, -34, -64, -14, -65, -13, -57], '#2f2438'); line(c, 52, 10, 50, -60, '#5d4638', 4); line(c, 50, -56, 18, -16, '#4b3a40', 1.6); line(c, 50, -56, 90, 0, '#4b3a40', 1.6); poly(c, [50, -60, 74, -55, 51, -47], '#d9553f'); many(6, function (i) { box(c, -60 + i * 13, -6, 7, 8, 1, i % 3 ? '#38506a' : '#ffd27a'); }); many(7, function (i) { disc(c, -72 + i * 22, 30, 3, i % 2 ? '#2c1a2c' : '#ffd27a'); }); poly(c, [82, 8, 90, 5, 88, 14, 82, 16], '#e8c86a'); },
    ferry: function (c) { hullShape(c, '#e9e0cc', '#968aa2'); poly(c, [-82, 12, -76, -16, 62, -18, 70, 12], '#f6efdc'); poly(c, [-62, -16, -58, -36, 40, -38, 48, -17], '#ddd2c0'); poly(c, [10, 12, 12, -17, 62, -18, 70, 12], '#a79ab0'); poly(c, [-30, -37, -27, -58, -8, -59, -6, -37], '#c8432f'); poly(c, [-15, -37, -14, -59, -8, -59, -6, -37], '#742a38'); many(9, function (i) { box(c, -70 + i * 14, -8, 9, 9, 2, i % 4 === 1 ? '#ffd27a' : '#34506c'); }); many(6, function (i) { box(c, -52 + i * 15, -31, 9, 7, 2, '#34506c'); }); poly(c, [-92, 26, 90, 24, 84, 32, -87, 33], '#2f6f9a'); },
    gull: function (c) { poly(c, [-10, 26, -7, 26, -6, 44, -14, 46, -9, 42], '#e0913a'); poly(c, [6, 26, 9, 26, 10, 44, 1, 46, 7, 42], '#b0642c'); poly(c, [-28, -6, -14, -22, 14, -12, 52, 14, 30, 22, 8, 30, -16, 27, -28, 12], '#f2ede0'); poly(c, [-6, 28, 8, 30, 30, 22, 52, 14, 20, 12, -10, 18], '#a596b0'); poly(c, [-10, -8, 14, -10, 56, 14, 36, 18, 10, 14], '#8d93a8'); poly(c, [30, 8, 62, 14, 50, 19, 34, 17], '#2f2a3c'); poly(c, [-28, 0, -34, -26, -26, -42, -10, -44, 0, -32, -4, -10], '#fbf7ea'); poly(c, [-12, -8, -10, -44, 0, -32, -4, -10], '#c5b8c8'); poly(c, [-33, -34, -56, -27, -54, -22, -31, -25], '#e9b13c'); poly(c, [-55, -24, -54, -20, -31, -25], '#a8622c'); disc(c, -21, -33, 4.4, '#e8c86a'); disc(c, -22, -33, 2.2, '#1c1420'); },
    plate: function (c) { oval(c, 3, 12, 78, 40, 'rgba(30,14,40,.35)'); oval(c, 0, 4, 78, 40, '#c9bcb8'); oval(c, -1, 0, 76, 38, '#f4ecd8'); oval(c, 0, 2, 52, 24, '#c8bab8'); oval(c, 0, 4, 50, 22, '#e9dfcb'); poly(c, [-70, -8, -48, -26, -10, -36, -14, -31, -44, -20, -62, -4], '#fffaf0'); poly(c, [66, 10, 44, 26, 10, 34, 16, 28, 44, 18, 60, 6], '#9b88a4'); many(14, function (i) { var a = i / 14 * TAU; oval(c, Math.cos(a) * 64, Math.sin(a) * 31, 3.4, 2, '#3a78a8', a); }); },
    footprints: function (c) { printS(c, -20, 22, -0.12); printS(c, 18, -20, 0.12); many(7, function (i, a, b) { oval(c, -36 + a * 72, -40 + b * 80, 2.6, 1.8, 'rgba(150,190,215,.6)'); }); },
    pawprints: function (c) { [[-24, 28, 0.9], [18, 8, 0.8], [-14, -22, 0.7]].forEach(function (q) { c.save(); c.translate(q[0], q[1]); c.scale(q[2], q[2]); poly(c, [-15, 14, -17, 2, -6, -7, 8, -6, 17, 4, 13, 15, 0, 11], 'rgba(46,26,46,.68)'); [[-19, -9, -0.5], [-7, -20, -0.15], [8, -20, 0.15], [20, -8, 0.5]].forEach(function (z) { oval(c, z[0], z[1], 5, 8, 'rgba(46,26,46,.68)', z[2]); }); c.restore(); }); },
    lever: function (c) { leverShape(c, '#d8d0c4', '#5b4d68', '#fff6e2'); poly(c, [8, 2, 18, 3, 12, 9], '#b0562f'); poly(c, [44, 14, 54, 20, 48, 20], '#b0562f'); },
    levernew: function (c) { leverShape(c, '#f4eee2', '#8a7fa8', '#ffffff'); glow(c, 10, -8, 46, '#fff4d0', 0.4); poly(c, [18, -26, 21, -14, 30, -12, 21, -9, 18, 3, 15, -9, 6, -12, 15, -14], '#fffdf2'); },
    flowerpot: potShape,
    bellpot: function (c) { potShape(c); poly(c, [-27, -2, -30, -44, -20, -66, 0, -73, 20, -66, 30, -45, 27, -3], 'rgba(170,225,235,.2)'); poly(c, [-22, -6, -25, -42, -16, -61, -9, -64, -16, -42, -14, -6], 'rgba(255,255,255,.42)'); poly(c, [14, -4, 18, -44, 12, -68, 20, -66, 30, -45, 27, -3], 'rgba(60,40,100,.28)'); c.strokeStyle = '#d6f1f0'; c.lineWidth = 2; c.beginPath(); c.moveTo(-27, -2); c.lineTo(-30, -44); c.lineTo(-20, -66); c.lineTo(0, -73); c.lineTo(20, -66); c.lineTo(30, -45); c.lineTo(27, -3); c.stroke(); disc(c, 0, -78, 5, '#e6f6f2'); poly(c, [-33, -2, 33, -3, 32, 3, -32, 4], '#b8a58a'); line(c, 11, -18, 14, -24, '#fffef2', 1.8); line(c, 14, -24, 12, -28, '#fffef2', 1.5); line(c, 14, -24, 18, -27, '#fffef2', 1.2); },
    screen: function (c) { poly(c, [-92, -56, 90, -60, 94, 42, -90, 44], '#4b4468'); poly(c, [10, -58, 90, -60, 94, 42, 10, 43], '#292044'); poly(c, [-84, -49, 82, -52, 86, 35, -83, 37], '#0e1c34'); poly(c, [-84, -49, -20, -50, -60, 36, -83, 37], 'rgba(90,190,220,.14)'); many(5, function (i, a) { box(c, -74, -40 + i * 15, 30 + a * 28, 6, 1, i === 2 ? '#ffd27a' : '#5fd2dc'); box(c, 4, -40 + i * 15, 38 + a * 26, 6, 1, i === 2 ? '#ffd27a' : '#3f93ac'); }); poly(c, [-10, 43, 12, 43, 16, 60, -14, 60], '#3a3052'); },
    sign: function (c) { poly(c, [-5, 10, 6, 10, 8, 46, -6, 46], '#6a4030'); poly(c, [-50, -36, 46, -42, 52, 6, -46, 14], '#c89058'); poly(c, [4, -39, 46, -42, 52, 6, 8, 10], '#925c44'); poly(c, [-50, -36, 46, -42, 46, -37, -49, -31], '#eec488'); line(c, -44, -11, 46, -17, 'rgba(80,40,40,.5)', 2); [[-42, -28], [40, -34], [-39, 6], [45, 0]].forEach(function (q) { disc(c, q[0], q[1], 2.4, '#4a3038'); }); },
    stopsign: function (c) { poly(c, [-4, 6, 4, 6, 5, 46, -5, 46], '#8a8494'); var p = [], q = []; for (var i = 0; i < 8; i++) { var a = (i + 0.5) / 8 * TAU; p.push(Math.cos(a) * 40, -14 + Math.sin(a) * 40); q.push(Math.cos(a) * 35, -14 + Math.sin(a) * 35); } poly(c, p, '#f3ead6'); poly(c, q, '#c23a30'); poly(c, [4, -47, q[12], q[13], q[14], q[15], q[0], q[1], q[2], q[3], 4, 19], 'rgba(70,14,50,.4)'); c.fillStyle = '#fbf3e0'; c.font = '900 24px Arial'; c.textAlign = 'center'; c.fillText('STOP', 0, -5); },
    disc: function (c) { disc(c, 2, 3, 43, '#6d3a34'); disc(c, 0, 0, 42, '#d9a441'); poly(c, [0, -42, 30, -30, 42, 0, 30, 30, 0, 42, 12, 8], '#a86a38'); poly(c, [-40, -10, -28, -31, -6, -41, -10, -34, -28, -20, -34, -4], '#ffe9a8'); c.strokeStyle = '#8a4f34'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.stroke(); },
    cheese: function (c) { poly(c, [-46, 14, 34, -28, 48, 10, 46, 38, -44, 40], '#e6b23e'); poly(c, [-46, 14, 48, 10, 46, 38, -44, 40], '#c98432'); poly(c, [-46, 14, 34, -28, 48, 10], '#f8d878'); [[-20, 26, 7], [12, 24, 9], [34, 30, 5], [16, -4, 6]].forEach(function (q) { oval(c, q[0], q[1], q[2], q[2] * 0.75, '#8d5030'); }); },
    window: function (c) { poly(c, [-34, -46, 34, -47, 36, 44, -35, 46], '#7a4c38'); poly(c, [-28, -40, 28, -41, 29, 36, -28, 38], '#ffc86a'); poly(c, [-28, -40, 4, -40, -18, 38, -28, 38], '#ffe6a4'); poly(c, [-2, -41, 3, -41, 3, 38, -2, 38], '#6a3e34'); poly(c, [-28, -4, 29, -5, 29, 0, -28, 1], '#6a3e34'); poly(c, [-40, 42, 41, 40, 42, 47, -41, 49], '#b98a5a'); },
    net: function (c) { poly(c, [-48, 40, -34, 4, -6, -18, 22, -10, 44, 14, 50, 42], 'rgba(120,96,70,.5)'); many(7, function (i) { line(c, -46 + i * 15, 42, -14 + i * 5, -16, '#d2b888', 2); line(c, -48 + i * 4, 40 - i * 8, 50 - i * 5, 42 - i * 8, '#9a7a5c', 2); }); many(5, function (i) { disc(c, -38 + i * 20, 40 - Math.abs(2 - i) * 2, 5, i % 2 ? '#d9553f' : '#a4382f'); }); },
    pickaxe: function (c) { poly(c, [-34, 42, -28, 46, 26, -28, 20, -33], '#9a6440'); poly(c, [-31, 44, -28, 46, 26, -28, 23, -30], '#54303a'); poly(c, [-20, -44, 12, -42, 36, -20, 46, 14, 40, 14, 28, -10, 6, -30, -21, -38], '#b4aeb4'); poly(c, [12, -36, 36, -14, 46, 14, 40, 14, 28, -10, 6, -30], '#5a4c66'); },
    suitcase: function (c) { poly(c, [-14, -26, -12, -40, 14, -41, 16, -27, 10, -27, 9, -35, -7, -35, -8, -26], '#4a2c34'); poly(c, [-50, -24, 48, -28, 52, 40, -47, 46], '#a5643c'); poly(c, [6, -26, 48, -28, 52, 40, 10, 43], '#6a3638'); poly(c, [-50, -24, 48, -28, 48, -23, -50, -18], '#dba06a'); [-32, 26].forEach(function (x) { poly(c, [x, -25, x + 8, -26, x + 10, 43, x + 2, 44], '#4a2c34'); poly(c, [x + 1, 4, x + 9, 4, x + 9, 12, x + 2, 12], '#e8c86a'); }); poly(c, [-14, 0, 12, -3, 14, 14, -12, 17], '#e9dcc0'); line(c, -8, 6, 8, 4, '#8a3f3a', 2); },
    backpack: function (c) { poly(c, [-32, 40, -36, -8, -24, -38, 0, -46, 24, -38, 36, -8, 34, 40, 0, 46], '#4f8088'); poly(c, [6, 46, 8, -45, 24, -38, 36, -8, 34, 40], '#2c4258'); poly(c, [-30, -12, -20, -36, 0, -42, 20, -36, 30, -12, 0, -2], '#79aca4'); poly(c, [-24, 8, 24, 6, 26, 36, -22, 38], '#d08a44'); poly(c, [4, 7, 24, 6, 26, 36, 5, 37], '#85463c'); line(c, -10, -44, 8, -45, '#2a1c30', 5); poly(c, [-5, -6, 5, -6, 5, 12, -5, 12], '#e8c86a'); },
    hut: function (c) { poly(c, [-44, 46, -42, -4, 38, -6, 42, 45], '#c09468'); poly(c, [4, 46, 4, -5, 38, -6, 42, 45], '#7d4e4a'); poly(c, [-56, 2, -30, -36, 26, -42, 58, -2, 0, 2], '#8d5a3a'); poly(c, [0, 2, -4, -39, 26, -42, 58, -2], '#54303c'); many(8, function (i) { line(c, -46 + i * 12, 0, -28 + i * 7.4, -36, 'rgba(240,190,120,.45)', 2); }); poly(c, [-12, 46, -11, 12, 8, 11, 9, 46], '#2c1a2c'); poly(c, [-34, 12, -20, 12, -20, 26, -34, 26], '#ffc86a'); },
    megaphone: function (c) { poly(c, [-20, -10, 44, -40, 48, 30, -18, 12], '#d9553f'); poly(c, [-18, 2, 48, -4, 48, 30, -18, 12], '#7c2838'); oval(c, 46, -5, 8, 36, '#f0dcb4'); oval(c, 47, -5, 5, 28, '#54303c'); poly(c, [-40, -8, -20, -10, -18, 12, -38, 10], '#e9dcc0'); poly(c, [-12, 12, -2, 14, 2, 38, -8, 40], '#3a2838'); },
    fire: function (c, t) { var i, w; glow(c, 0, 6, 88, '#ff8a2a', 0.45); for (i = 0; i < 5; i++) { w = Math.sin(t * 7 + i * 2.1) * 5; poly(c, [-34 + i * 13, 44, -38 + i * 14, 12 - w, -24 + i * 12 + w, -20 - hash(i) * 26 + w, -20 + i * 14, 14, -8 + i * 12, 44], ['#b8382a', '#e2662c', '#f08a30', '#d84f2a', '#a8302e'][i]); } poly(c, [-16, 44, -18, 20, -4 + Math.sin(t * 9) * 4, -14, 12, 18, 14, 44], '#ffd27a'); poly(c, [-40, 40, 38, 36, 42, 45, -38, 48], '#4a2830'); },
    blast: function (c, t) { var p = [], q = []; for (var i = 0; i < 22; i++) { var a = i / 22 * TAU, r = i % 2 ? 30 + hash(i) * 10 : 50 + hash(i * 3) * 24 + Math.sin(t * 20 + i) * 3; p.push(Math.cos(a) * r, Math.sin(a) * r); q.push(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62); } glow(c, 0, 0, 100, '#ffb84a', 0.7); poly(c, p, '#e2662c'); poly(c, q, '#ffd98a'); disc(c, 0, 0, 14, '#fff6dc'); },
    barrel: function (c) { poly(c, [-28, -42, -36, -10, -36, 16, -28, 46, 28, 46, 36, 16, 36, -10, 28, -43], '#8a5a3c'); poly(c, [6, -43, 28, -43, 36, -10, 36, 16, 28, 46, 6, 46], '#4c2a36'); [-24, -10, 6, 20].forEach(function (x) { line(c, x, -40, x * 1.2, 2, 'rgba(50,22,34,.6)', 2); line(c, x * 1.2, 2, x, 44, 'rgba(50,22,34,.6)', 2); }); [-28, 26].forEach(function (y) { poly(c, [-35, y, 35, y - 1, 35, y + 8, -35, y + 9], '#8f8a96'); poly(c, [8, y, 35, y - 1, 35, y + 8, 8, y + 9], '#4a4158'); }); poly(c, [-28, -42, 28, -43, 20, -48, -20, -48], '#b98a5a'); },
    barreleyes: function (c, t) { MORE.barrel(c); oval(c, -2, 0, 20, 15, '#160c18'); var b = Math.sin(t * 0.9) > 0.96 ? 0.15 : 1; [-9, 6].forEach(function (x) { oval(c, x, 0, 5, 6 * b, '#f4ecd8'); oval(c, x + Math.sin(t * 0.7) * 2, 1, 2.2, 3 * b, '#1c1420'); }); },
    hook: function (c) { c.lineCap = 'butt'; c.strokeStyle = '#8f8a96'; c.lineWidth = 12; c.beginPath(); c.moveTo(0, -46); c.lineTo(0, 6); c.arc(-18, 14, 20, -0.4, 2.9); c.stroke(); c.strokeStyle = '#d8d0c4'; c.lineWidth = 3; c.beginPath(); c.moveTo(-4, -44); c.lineTo(-4, 6); c.stroke(); poly(c, [-44, 20, -36, -2, -28, 18], '#8f8a96'); poly(c, [-10, -46, 10, -46, 8, -34, -8, -34], '#4a4158'); },
    donkey: function (c) { [-26, -14, 26, 38].forEach(function (x, i) { poly(c, [x - 5, 12, x + 6, 12, x + 4, 46, x - 4, 46], i % 2 ? '#8b7a78' : '#54434f'); }); poly(c, [-34, -10, 36, -12, 46, 2, 42, 18, -26, 20, -38, 6], '#9a8880'); poly(c, [-26, 20, 42, 18, 46, 2, 10, 8, -30, 10], '#5e4b5a'); poly(c, [-34, -8, -44, -34, -58, -32, -74, -18, -72, -8, -56, -10, -40, 8], '#a8968a'); poly(c, [-74, -18, -72, -8, -62, -9, -62, -20], '#e9dcc8'); poly(c, [-46, -32, -50, -60, -42, -56, -38, -30], '#6e5b62'); poly(c, [-54, -31, -62, -56, -54, -54, -46, -32], '#b3a094'); disc(c, -58, -24, 2.6, '#1c1420'); line(c, -40, -32, -30, -10, '#3e2c38', 5); poly(c, [-16, -14, 14, -15, 18, 8, -14, 9], '#c8432f'); poly(c, [2, -14, 14, -15, 18, 8, 4, 8], '#742a38'); line(c, 46, 0, 52, 24, '#4e3c48', 4); },
    goat: function (c) { [-22, -10, 20, 30].forEach(function (x, i) { poly(c, [x - 4, 14, x + 5, 14, x + 3, 46, x - 3, 46], i % 2 ? '#cfc0ac' : '#75606a'); }); poly(c, [-28, -8, 28, -10, 40, 2, 34, 20, -22, 22, -32, 8], '#efe4cc'); poly(c, [-22, 22, 34, 20, 40, 2, 8, 12, -26, 13], '#a08e98'); poly(c, [-28, -4, -34, -30, -46, -34, -62, -20, -58, -12, -46, -14, -34, 8], '#f6eeda'); poly(c, [-40, -33, -36, -56, -24, -60, -30, -52, -33, -32], '#7a6258'); poly(c, [-54, -14, -48, -13, -50, 2], '#c9b8ac'); poly(c, [-36, -28, -22, -26, -34, -20], '#b3a094'); oval(c, -48, -25, 2.8, 2, '#d9a441'); oval(c, -48, -25, 1.4, 1.2, '#1c1420'); poly(c, [38, -2, 48, -12, 44, 4], '#efe4cc'); },
    van: function (c) { poly(c, [-54, 32, -56, 8, -44, 2, -34, -22, 50, -26, 54, 32], '#3f8a9a'); poly(c, [4, 32, 6, -24, 50, -26, 54, 32], '#27506a'); poly(c, [-40, 2, -31, -17, -12, -18, -12, 2], '#c8e6e2'); poly(c, [-6, 2, -6, -18, 16, -19, 16, 1], '#7fb0ba'); poly(c, [-56, 12, 54, 8, 54, 14, -56, 18], '#f0dca0'); [-32, 32].forEach(function (x) { disc(c, x, 34, 13, '#241a26'); disc(c, x, 34, 6, '#b4aeb4'); }); disc(c, -52, 14, 4, '#ffe6a4'); },
    mic: function (c) { poly(c, [-6, 10, 6, 10, 7, 38, -7, 38], '#4a4158'); poly(c, [-26, 38, 26, 37, 30, 46, -30, 46], '#6e6478'); poly(c, [-20, -30, -8, -46, 10, -46, 20, -30, 20, -2, 8, 12, -8, 12, -20, -2], '#b4aeb4'); poly(c, [4, -46, 10, -46, 20, -30, 20, -2, 8, 12, 4, 12], '#5a4c66'); many(5, function (i) { line(c, -17, -30 + i * 7, 17, -31 + i * 7, '#3a2c40', 2.4); }); poly(c, [-22, 0, 22, -1, 22, 5, -22, 6], '#d9a441'); },
    wave: function (c) { poly(c, [-60, 46, -56, 16, -34, -14, -6, -30, 20, -26, 32, -10, 22, -14, 8, -8, 8, 10, 26, 24, 60, 30, 62, 46], '#2f7f98'); poly(c, [-20, 46, -12, 10, 8, -8, 8, 10, 26, 24, 60, 30, 62, 46], '#234a6c'); poly(c, [-56, 16, -34, -14, -6, -30, 20, -26, 32, -10, 20, -18, -4, -20, -28, -4], '#e8f2ea'); many(7, function (i, a, b) { poly(c, [18 + a * 24, -20 + b * 16, 23 + a * 24, -18 + b * 16, 19 + a * 24, -14 + b * 16], '#fbfff4'); }); },
    salt: function (c) { poly(c, [-22, 46, -18, -16, 18, -17, 23, 45], 'rgba(205,228,232,.75)'); poly(c, [-20, 45, -19, 10, 20, 6, 22, 45], '#f8f2e4'); poly(c, [4, 45, 4, 8, 20, 6, 22, 45], '#c0b2c0'); poly(c, [-20, -16, -14, -38, 14, -39, 20, -17], '#b4aeb4'); poly(c, [4, -16, 4, -39, 14, -39, 20, -17], '#5a4c66'); [-6, 0, 6].forEach(function (x) { disc(c, x, -33, 1.8, '#2c2030'); }); },
    fireworks: function (c, t) { [[0, -8, 1, '#ffd27a'], [-46, 20, 0.6, '#e8705a'], [48, 14, 0.65, '#8fd0d8']].forEach(function (q, j) { var u = 0.55 + 0.45 * ((t * 0.5 + j * 0.3) % 1); glow(c, q[0], q[1], 70 * q[2], q[3], 0.4); for (var i = 0; i < 16; i++) { var a = i / 16 * TAU, r = (26 + hash(i + j) * 40) * q[2] * u; line(c, q[0] + Math.cos(a) * r * 0.4, q[1] + Math.sin(a) * r * 0.4, q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r + u * u * 8, q[3], 2.6); } }); },
    crystal: function (c) { [[-22, 46, 13, 48, -0.18], [22, 46, 12, 42, 0.22], [0, 46, 19, 88, 0]].forEach(function (q) { c.save(); c.translate(q[0], q[1]); c.rotate(q[4]); var w = q[2], h = q[3]; poly(c, [-w, 0, -w, -h * 0.7, 0, -h, w, -h * 0.72, w, 0], '#4d8fc0'); poly(c, [-w, 0, -w, -h * 0.7, 0, -h, -w * 0.2, -h * 0.62, -w * 0.3, 0], '#a8e0ec'); poly(c, [w * 0.35, 0, w * 0.4, -h * 0.62, 0, -h, w, -h * 0.72, w, 0], '#3a3f86'); c.restore(); }); },
    rust: function (c) { poly(c, [-34, 4, -20, -24, 8, -34, 34, -14, 30, 16, 6, 32, -24, 26], '#a8552f'); poly(c, [2, 30, 6, -4, 34, -14, 30, 16, 6, 32], '#5e2a34'); poly(c, [-34, 4, -20, -24, 8, -34, 0, -20, -18, -8], '#e0935a'); many(8, function (i, a, b) { disc(c, -22 + a * 46, -18 + b * 40, 2 + a * 2, i % 2 ? '#7a3830' : '#d07a44'); }); },
    spider: function (c, t) { line(c, 0, -300, 0, -14, 'rgba(230,220,210,.5)', 1.4); for (var i = 0; i < 8; i++) { var g = i < 4 ? -1 : 1, k = i % 4, a = Math.sin(t * 3 + i) * 3; line(c, g * 8, -2 + k * 3, g * (30 + k * 3), -26 + k * 14 + a, '#3a2838', 4); line(c, g * (30 + k * 3), -26 + k * 14 + a, g * (40 + k * 2), -4 + k * 14, '#241724', 3); } poly(c, [-16, 6, -12, -14, 4, -20, 17, -8, 17, 12, 0, 22], '#4e3648'); poly(c, [2, 22, 4, -20, 17, -8, 17, 12], '#271828'); [-5, 5].forEach(function (x) { disc(c, x, 14, 2.6, '#ffc86a'); }); },
    drop: function (c) { poly(c, [0, -40, 14, -8, 20, 14, 10, 32, -8, 33, -20, 16, -14, -6], '#6fb8d0'); poly(c, [2, -36, 14, -8, 20, 14, 10, 32, 0, 33, 6, 8], '#33608c'); poly(c, [-10, 0, -4, -14, -4, 12, -10, 18], '#e4f8f4'); },
    elephant: function (c, t) {
      var b = Math.sin((t || 0) * 0.9) * 0.8; [[-22, 1], [-6, 0], [24, 1], [38, 0]].forEach(function (q) { poly(c, [q[0] - 8, 6, q[0] + 8, 6, q[0] + 7, 46, q[0] - 8, 46], q[1] ? '#8d7a6a' : '#4b3b4a'); poly(c, [q[0] - 9, 40, q[0] + 9, 40, q[0] + 9, 46, q[0] - 9, 46], q[1] ? '#b08a5a' : '#5d4444'); });
      poly(c, [-34, -8, -18, -34 - b, 14, -39 - b, 42, -26, 52, 0, 44, 18, -26, 20], '#9c8772'); poly(c, [-26, 20, 44, 18, 52, 0, 42, -26, 20, -4, -8, 8], '#5b4854'); poly(c, [-18, -34 - b, 14, -39 - b, 34, -31, 6, -27, -20, -22], '#d2b48a');
      poly(c, [-32, 8, -56, 4, -66, -16, -58, -36, -38, -42, -20, -30, -18, -4], '#a8937c'); poly(c, [-60, -8, -66, 12, -62, 34, -70, 42, -62, 46, -52, 36, -52, 14, -46, 0], '#8a7566'); poly(c, [-56, -4, -54, 14, -54, 36, -62, 46, -52, 36, -50, 14, -46, 0], '#4b3b4a'); poly(c, [-34, -36, -14, -32, -8, -10, -20, 8, -32, -4], '#75616a'); poly(c, [-34, -36, -22, -33, -26, -6, -32, -4], '#c4a883'); poly(c, [-50, 4, -46, 2, -58, 20], '#f0e4c8');
      disc(c, -51, -20, 3.2, '#ffb84a'); glow(c, -51, -20, 12, '#ff9a3a', 0.5); [[-20, -14], [0, -30], [20, -20], [34, -4], [-2, 4], [-44, -32]].forEach(function (q) { disc(c, q[0], q[1], 1.6, '#2f2230'); }); line(c, 4, -38, 8, 18, 'rgba(47,34,48,.6)', 1.6); line(c, 51, -4, 58, 14, '#4b3b4a', 3); poly(c, [22, -26, 32, -23, 28, -14, 20, -16], '#b0562f');
    },
    moon: function (c) { disc(c, 0, 0, 42, '#f2e3b8'); poly(c, [4, 42, 30, 29, 42, 0, 30, -29, 10, -41, 22, -12, 18, 18], '#a890a4'); [[-16, -10, 8], [-6, 18, 6], [8, -18, 5]].forEach(function (q) { oval(c, q[0], q[1], q[2], q[2] * 0.8, 'rgba(150,120,130,.55)'); }); },
    sock: function (c) { poly(c, [-14, -46, 14, -48, 14, 8, 38, 22, 40, 38, 26, 46, -4, 34, -14, 18], '#e9dcc0'); poly(c, [2, -47, 14, -48, 14, 8, 38, 22, 40, 38, 26, 46, 14, 26, 2, 12], '#a08e98'); [-36, -20, -4].forEach(function (y) { poly(c, [-14, y, 14, y - 1, 14, y + 7, -14, y + 8], '#c8432f'); }); poly(c, [28, 18, 38, 22, 40, 38, 26, 46, 24, 32], '#c8432f'); poly(c, [-14, 18, -4, 34, 6, 32, -6, 12], '#8f3336'); },
    tree: function (c) { poly(c, [-9, 46, -6, 14, -14, -6, -4, -2, 0, -12, 6, 0, 16, -8, 8, 16, 12, 46], '#7a4c38'); poly(c, [3, 46, 2, 12, 6, 0, 16, -8, 8, 16, 12, 46], '#432634'); many(26, function (i, a, b) { var an = a * TAU, r = b * 34, x = Math.cos(an) * r * 1.25, y = -18 + Math.sin(an) * r * 0.8; poly(c, [x - 14, y + 3, x - 5, y - 9, x + 9, y - 8, x + 14, y + 4, x + 1, y + 9], x + y * 0.6 < -18 ? '#a8b45e' : (x > 12 || y > -4 ? '#3f5440' : '#6f8a48')); }); many(5, function (i, a) { oval(c, -26 + i * 13, 2 + a * 8, 5, 7, '#d9c04a'); oval(c, -24 + i * 13, 4 + a * 8, 3, 5, '#8f8436'); }); },
    plane: function (c) { poly(c, [-24, -30, 26, -33, 34, -27, -18, -24], '#a2a884'); poly(c, [-62, -2, -56, -12, 30, -16, 54, -8, 56, 4, 30, 12, -20, 10], '#8b9270'); poly(c, [-62, -2, -20, 10, 30, 12, 56, 4, 54, 0, 0, 2], '#4b4a56'); poly(c, [-60, -8, -72, -34, -58, -34, -40, -11], '#6e7558'); line(c, -10, -25, -14, 4, '#54434f', 2.4); line(c, 22, -29, 20, 4, '#54434f', 2.4); poly(c, [-28, 4, 30, 2, 38, 9, -20, 13], '#6d7357'); poly(c, [-20, 13, 38, 9, 30, 2, 6, 7], '#3e3f4c'); poly(c, [-6, -14, 0, -22, 12, -22, 16, -15], '#a9d3d6'); disc(c, -38, -3, 7, '#e9dfc4'); disc(c, -38, -3, 3.4, '#b23a35'); poly(c, [55, -4, 63, -3, 63, 1, 56, 2], '#3a3038'); oval(c, 63, -1, 3, 27, 'rgba(230,220,200,.45)'); disc(c, 24, 22, 6, '#241a26'); line(c, 18, 9, 24, 21, '#54434f', 2.4); },
    teapot: function (c) { poly(c, [-30, 38, -38, 10, -24, -14, 20, -15, 34, 8, 28, 38], '#d8c8b0'); poly(c, [4, 38, 6, -15, 20, -15, 34, 8, 28, 38], '#937c90'); poly(c, [-34, 12, -58, -14, -50, -16, -30, -2], '#c4b39c'); c.strokeStyle = '#8a7488'; c.lineWidth = 7; c.beginPath(); c.arc(34, 8, 16, -1.5, 1.5); c.stroke(); poly(c, [-22, -14, 18, -15, 12, -23, -14, -23], '#f2e8d2'); disc(c, -1, -27, 5, '#c8432f'); poly(c, [-24, 8, -8, 2, 6, 12, -8, 24], '#3a78a8'); },
    teastream: function (c) { c.save(); c.translate(34, -44); c.rotate(-0.62); c.scale(0.72, 0.72); MORE.teapot(c); c.restore(); poly(c, [-9, -40, -3, -44, 0, -30, -6, -12, -8, 6, -14, 14, -17, 4, -13, -14], '#b8662c'); poly(c, [-9, -40, -6, -42, -7, -22, -13, 2, -15, 6, -13, -14], '#f0b062'); [[-14, 23, 4], [-19, 30, 2.6], [-9, 29, 2]].forEach(function (q) { poly(c, [q[0], q[1] - q[2] * 1.6, q[0] + q[2], q[1], q[0], q[1] + q[2], q[0] - q[2], q[1]], '#d08a44'); }); poly(c, [-44, 48, 16, 46, 8, 80, -36, 81], '#e9dcc8'); poly(c, [-10, 47, 16, 46, 8, 80, -10, 81], '#9a86a0'); oval(c, -14, 47, 30, 6, '#fbf3e0'); oval(c, -14, 48, 26, 4, '#8a4a2c'); },
    carpet: function (c) { poly(c, [-96, 40, 92, 38, 100, 46, -104, 46], '#a8302e'); poly(c, [0, 39, 92, 38, 100, 46, 0, 46], '#641e36'); poly(c, [-98, 43, 96, 42, 98, 44, -101, 45], '#e8c86a'); },
    parachute: function (c) { poly(c, [-50, -8, -42, -36, -16, -52, 16, -53, 42, -36, 50, -8, 30, -14, 12, -8, -12, -8, -30, -14], '#e9dcc0'); poly(c, [-30, -14, -16, -52, 0, -53, -12, -8], '#c8432f'); poly(c, [12, -8, 6, -53, 16, -53, 30, -14], '#742a38'); poly(c, [30, -14, 16, -53, 42, -36, 50, -8], '#9a86a0'); [-50, -12, 12, 50].forEach(function (x) { line(c, x, -8, 0, 30, '#54434f', 1.8); }); poly(c, [-12, 28, 12, 27, 13, 46, -12, 46], '#9a6440'); },
    airship: function (c) { poly(c, [-78, -8, -58, -32, -14, -44, 30, -42, 66, -24, 80, -6, 60, 10, 14, 20, -38, 16, -66, 4], '#c08a54'); poly(c, [-78, -8, 80, -6, 60, 10, 14, 20, -38, 16, -66, 4], '#6b3a42'); poly(c, [-70, -18, -58, -32, -14, -44, 30, -42, 56, -29, 10, -34, -38, -27], '#edc48a'); [-40, -4, 34].forEach(function (x) { line(c, x, -37 + Math.abs(x) * 0.05, x - 5, 16, 'rgba(60,28,44,.6)', 2.4); }); poly(c, [-66, -12, -94, -34, -90, -8, -94, 14, -64, 2], '#8f4a3c'); poly(c, [-66, -6, -90, -8, -94, 14, -64, 2], '#4f2836'); [-26, 26].forEach(function (x) { line(c, x, 16, x * 0.8, 28, '#3a2838', 2.4); }); poly(c, [-32, 27, 32, 25, 24, 43, -24, 44], '#7a4c38'); poly(c, [2, 26, 32, 25, 24, 43, 2, 44], '#432634'); many(4, function (i) { box(c, -24 + i * 12, 30, 7, 6, 1, '#ffd27a'); }); },
    hatch: function (c) { oval(c, 0, 40, 62, 13, '#8a5a3c'); oval(c, 0, 41, 54, 10, '#120a14'); oval(c, 8, 38, 40, 5, '#2c1a2c'); poly(c, [36, 36, 66, 6, 78, 10, 58, 42], '#a5744c'); poly(c, [44, 40, 74, 8, 78, 10, 58, 42], '#54303c'); },
    stump: function (c) { poly(c, [-34, 46, -28, 0, 28, -2, 38, 46], '#7a4c38'); poly(c, [6, 46, 6, -1, 28, -2, 38, 46], '#432634'); poly(c, [-34, 46, -48, 48, -28, 30], '#6a4032'); poly(c, [38, 46, 54, 48, 28, 26], '#3a2030'); oval(c, 0, 0, 29, 11, '#dcb07a'); oval(c, 0, 0, 20, 7, '#b98350'); oval(c, 1, 0, 11, 4, '#dcb07a'); many(6, function (i) { line(c, -26 + i * 9, 12, -30 + i * 11, 44, 'rgba(40,18,34,.5)', 2); }); },
    balloon: function (c) { poly(c, [-34, -8, -30, -34, -12, -50, 12, -50, 30, -34, 34, -8, 16, 18, -16, 18], '#d9853f'); poly(c, [6, 18, 14, -10, 8, -50, 12, -50, 30, -34, 34, -8, 16, 18], '#7c3440'); poly(c, [-10, 18, -14, -12, -8, -50, 4, -50, 2, -12, 2, 18], '#f0dcb4'); line(c, -14, 18, -8, 32, '#54434f', 2); line(c, 14, 18, 8, 32, '#54434f', 2); poly(c, [-10, 31, 10, 30, 8, 46, -8, 46], '#9a6440'); poly(c, [2, 31, 10, 30, 8, 46, 2, 46], '#54303a'); },
    pod: function (c) { poly(c, [-52, 10, -44, -12, -8, -24, 34, -16, 62, 6, 34, 16, -40, 17], '#dfe6ea'); poly(c, [-52, 10, 62, 6, 34, 16, -40, 17], '#5d5c88'); poly(c, [-14, -20, 14, -20, 36, -4, -10, 0], '#1d2a55'); poly(c, [-14, -20, 2, -21, -4, -1, -10, 0], '#5fd2dc'); poly(c, [-54, -4, -96, 0, -54, 8], 'rgba(95,210,220,.6)'); },
    barrier: function (c) { [-38, 38].forEach(function (x) { poly(c, [x - 4, -6, x + 4, -6, x + 8, 46, x - 8, 46], '#54434f'); }); [-28, -2].forEach(function (y) { poly(c, [-56, y, 56, y - 2, 56, y + 15, -56, y + 17], '#f0e4c8'); many(5, function (i) { var x = -52 + i * 23; poly(c, [x + 8, y, x + 18, y, x + 8, y + 16, x - 2, y + 16], '#c8432f'); }); poly(c, [10, y - 1, 56, y - 2, 56, y + 15, 10, y + 16], 'rgba(42,18,56,.3)'); }); disc(c, -38, -36, 6, '#ffb84a'); disc(c, 38, -37, 6, '#ffb84a'); },
    fern: function (c) { many(13, function (i, a) { var an = -PI / 2 + (i - 6) * 0.23, L = 62 + a * 26, x = Math.cos(an) * 5, k; line(c, x, 46, Math.cos(an) * L * 0.6, 46 + Math.sin(an) * L * 0.8, i % 2 ? '#4a7a3c' : '#34583e', 2.4); for (k = 2; k < 7; k++) { var u = k / 7, px = Math.cos(an) * L * 0.62 * u, py = 46 + Math.sin(an) * L * 0.84 * u; leafS(c, px, py, 17 * (1.2 - u), an - 0.9, 3, i % 3 ? '#5f9644' : '#3f6c42'); leafS(c, px, py, 17 * (1.2 - u), an + 0.9, 3, i % 3 ? '#7db050' : '#4e8046'); } }); },
    palm: function (c) { poly(c, [-6, 46, -3, 6, 3, -20, 9, -19, 6, 8, 7, 46], '#8a5a3c'); poly(c, [2, 46, 3, 6, 6, -19, 9, -19, 6, 8, 7, 46], '#4a2a36'); many(6, function (i) { line(c, -5 + i * 1.3, 40 - i * 10, 6 + i * 0.6, 38 - i * 10, 'rgba(40,18,34,.5)', 2); }); many(10, function (i, a) { var an = -PI + i / 9 * PI, ex = 6 + Math.cos(an) * 42, ey = -20 + Math.sin(an) * 22, k; for (k = 0; k < 5; k++) { var u = k / 5; leafS(c, lerp(6, ex, u), lerp(-20, ey, u) + u * u * 8, 22, an + (k % 2 ? 0.45 : -0.2) + (Math.cos(an) > 0 ? 0.35 : -0.35), 4, i % 3 ? '#5f9644' : '#3f6c42'); } }); },
    pill: function (c) { c.save(); c.rotate(-0.35); poly(c, [-44, -10, -32, -19, 0, -19, 0, 19, -32, 19, -44, 10], '#d9453a'); poly(c, [0, -19, 32, -19, 44, -10, 44, 10, 32, 19, 0, 19], '#f6efdc'); poly(c, [-44, 4, 44, 4, 44, 10, 32, 19, -32, 19, -44, 10], 'rgba(60,24,70,.38)'); poly(c, [-36, -13, 34, -13, 34, -8, -36, -8], 'rgba(255,255,255,.65)'); c.restore(); },
    glass: function (c) { poly(c, [-24, -42, 24, -43, 18, 46, -17, 46], 'rgba(200,228,232,.35)'); poly(c, [-21, -16, 21, -18, 17, 42, -16, 42], '#f6efdc'); poly(c, [4, -17, 21, -18, 17, 42, 4, 42], '#b8a8bc'); oval(c, 0, -17, 21, 5, '#fffaf0'); poly(c, [-18, -38, -11, -38, -10, 38, -14, 38], 'rgba(255,255,255,.6)'); line(c, -24, -42, 24, -43, '#d8f0f2', 2); },
    boots: function (c) { [-30, 14].forEach(function (x) { poly(c, [x - 12, -44, x + 14, -45, x + 14, 6, x + 34, 18, x + 38, 38, x - 14, 40], '#8a5636'); poly(c, [x + 2, -45, x + 14, -45, x + 14, 6, x + 34, 18, x + 38, 38, x + 14, 30, x + 2, 10], '#4c2a36'); poly(c, [x - 16, 38, x + 40, 36, x + 40, 45, x - 16, 46], '#2c1a26'); poly(c, [x - 13, -44, x + 15, -45, x + 15, -38, x - 13, -36], '#b98a5a'); many(3, function (i) { line(c, x + 4, -20 + i * 12, x + 17, -18 + i * 12, '#e9dcc0', 2.4); }); }); many(30, function (i, a, b) { oval(c, -50 + a * 104, 46 - b * b * 44, 5 + b * 4, 2.2, 'rgba(226,190,130,' + (0.75 - b * 0.4).toFixed(2) + ')', a - 0.5); }); },
    door: function (c) { poly(c, [-52, -96, 52, -98, 53, 46, -53, 46], '#22141f'); poly(c, [-52, -96, -20, -96, -30, 46, -53, 46], 'rgba(255,190,110,.16)'); poly(c, [-66, -108, -50, -108, -50, 46, -68, 46], '#a06a42'); poly(c, [-56, -108, -50, -108, -50, 46, -56, 46], '#5a3434'); poly(c, [50, -108, 66, -110, 69, 46, 51, 46], '#8a5638'); poly(c, [59, -109, 66, -110, 69, 46, 60, 46], '#472a34'); poly(c, [-72, -110, 72, -113, 72, -94, -72, -92], '#b98050'); poly(c, [-72, -98, 72, -100, 72, -94, -72, -92], '#643c38'); },
    bat: function (c, t) { var w = Math.sin(t * 9) * 16; poly(c, [-6, -4, -30, -20 - w, -58, -10 - w, -44, 0 - w * 0.4, -34, 8, -20, 2, -10, 12], '#3e2c44'); poly(c, [6, -4, 30, -20 - w, 58, -10 - w, 44, 0 - w * 0.4, 34, 8, 20, 2, 10, 12], '#2a1c32'); poly(c, [-9, 12, -10, -10, -7, -22, -2, -13, 3, -13, 8, -22, 10, -10, 8, 14, 0, 22], '#5a4258'); disc(c, -4, -6, 1.8, '#ffc86a'); disc(c, 4, -6, 1.8, '#ffc86a'); },
    bubble: function (c) { disc(c, 0, 0, 40, 'rgba(208,120,70,.32)'); poly(c, [0, 40, 24, 32, 40, 4, 34, -18, 26, 8, 8, 28], 'rgba(90,36,52,.5)'); poly(c, [-32, -10, -22, -28, -4, -36, -8, -28, -20, -18, -26, -4], 'rgba(255,236,196,.75)'); c.strokeStyle = 'rgba(255,214,160,.7)'; c.lineWidth = 2.4; c.beginPath(); c.arc(0, 0, 40, 0, TAU); c.stroke(); },
    watchback: function (c, t) { poly(c, [-7, -48, 7, -48, 8, -36, -8, -36], '#a86a38'); c.strokeStyle = '#d9a441'; c.lineWidth = 5; c.beginPath(); c.arc(0, -52, 9, 0, TAU); c.stroke(); disc(c, 1, 5, 44, '#6d3a34'); disc(c, 0, 3, 43, '#d9a441'); poly(c, [-42, -4, -30, -28, -6, -39, -10, -32, -28, -20, -35, 0], '#ffe9a8'); disc(c, 0, 3, 35, '#f4e8c8'); for (var i = 0; i < 12; i++) { var a = i / 12 * TAU; line(c, Math.sin(a) * 28, 3 - Math.cos(a) * 28, Math.sin(a) * 32, 3 - Math.cos(a) * 32, '#54303c', i % 3 ? 1.6 : 3.4); } var s = -Math.floor(t * 2) / 60 * TAU * 5, m = -t * 0.9; line(c, 0, 3, Math.sin(m / 12 + 5) * 16, 3 - Math.cos(m / 12 + 5) * 16, '#3a2430', 5); line(c, 0, 3, Math.sin(m) * 25, 3 - Math.cos(m) * 25, '#3a2430', 3.4); line(c, 0, 3, Math.sin(s) * 28, 3 - Math.cos(s) * 28, '#c8432f', 1.6); disc(c, 0, 3, 3.4, '#c8432f'); }
  };
  for (var mk in MORE) if (!PROPS[mk]) PROPS[mk] = MORE[mk];
  Object.keys(SCENIC).forEach(function (k) { PROPS[k] = function (c, t) { scenic(c, k, t >= 0); }; });
  // emoji ids in older episode files: the painted thing that stands for them
  var STAND = { '🍲': 'pot', '🪧': 'sign', '🥖': 'bread', '🛑': 'stopsign', '🟡': 'disc', '⛴️': 'ship', '🧀': 'cheese', '🪟': 'window', '🥅': 'net', '⛏️': 'pickaxe', '🧳': 'suitcase', '🐦': 'gull', '🕊️': 'gull', '🎒': 'backpack', '🛖': 'hut', '📣': 'megaphone', '🔥': 'fire', '📦': 'crate', '💥': 'blast', '🛢️': 'barrel', '🪝': 'hook', '🐴': 'donkey', '🚙': 'van', '🎙️': 'mic', '🌊': 'wave', '🐐': 'goat', '🧂': 'salt', '🪑': 'chair', '🎆': 'fireworks', '🐾': 'pawprints', '💎': 'crystal', '🟤': 'rust', '🕷️': 'spider', '🎩': 'tophat', '💧': 'drop', '🐘': 'elephant', '🌙': 'moon', '🧦': 'sock', '🌳': 'tree', '👒': 'hat', '🛩️': 'plane', '🫖': 'teapot', '🟥': 'carpet', '🪂': 'parachute', '🛸': 'airship', '🕳️': 'hatch', '🪵': 'stump', '🎈': 'balloon', '👣': 'footprints', '🍽️': 'plate', '🚀': 'pod', '🚧': 'barrier', '🖥️': 'screen', '🌿': 'fern', '🌴': 'palm', '🪴': 'flowerpot', '💊': 'pill', '🥛': 'glass', '🥾': 'boots', '🦇': 'bat', '🫧': 'bubble' };
  var STAND_IN = { cirkewwa: { '⛴️': 'ferry' }, st_julians: { '⛴️': 'ferry' }, marsa: { '🛢️': 'barreleyes' }, arca_hangar: { '🪑': 'bench' }, sliema_3000: { '🪑': 'benchcase' }, serra_robot: { '🪴': 'bellpot' } };
  // how big a thing is next to a person (s = 1 in the episode file means this size)
  var NAT = { bench: 1.75, benchcase: 1.75, chair: 1.6, stump: 1.35, elephant: 2.6, barrel: 1.4, donkey: 1.7, goat: 1.3, van: 2, tree: 1.15, ship: 1.3, ferry: 1.6, hatch: 1.5, carpet: 1.6, barrier: 1.3, airship: 1.4, wave: 1.6, stopsign: 1.3, sign: 1.3, hut: 1.5, teapot: 1.15, gull: 1.5, hat: 1.5, door: 2.35, balloon: 1.3 };
  function propId(id) { if (PROPS[id]) return id; var own = run && STAND_IN[String(run.id).replace('r_', '')]; return (own && own[id]) || STAND[id] || id; }

  var DIFFS = { easy: 'facile', normal: 'normale', hard: 'difficile', extreme: 'estremo' };

  // =================================================================== saved decisions: flags, bonds, conditions
  var lastRide = 'first', rideHp = 1, crashes = 0;            // how the last ride ended (for {last:…} variants)
  function storySave() { var s = RB.save || (RB.save = {}); if (!s.story || typeof s.story !== 'object') s.story = {}; if (!s.story.flags) s.story.flags = {}; if (!s.story.bonds) s.story.bonds = {}; return s.story; }
  function persist() { try { if (RB.store && RB.store.save) RB.store.save(); } catch (e) { } }
  function book() { return shadow || storySave(); }            // a replay works on a copy, so the saved choice never changes
  var shadow = null;
  // No choices any more (STORY-SIMPLE 00): the story goes one way, which is always the first answer. The flags are set when the episode of the level ends; old saved answers read as this one, too.
  var CANON = { mellieha: ['guze_secret', 'asked'], ta_qali: ['ticket', 'kept'], blue_grotto: ['cable', 'public'], comino: ['mila_truth', 'told'], xlendi: ['guze_guilt', 'forgiven'], scuola_guida: ['cheese', 'shared'], aula_francesco: ['letter', 'original'],
    rifugi_birgu: ['captain', 'invited'], ruggine_madre: ['last_word', 'scusa'], arca_torrette: ['offer', 'refused'], cuore_arca: ['admiral', 'chair'], birgu_1565: ['promise', 'promised'], gozo_cupola: ['watch', 'refused'], cuore_tempo: ['hour', 'returned'] }, CANON_BY = {};
  Object.keys(CANON).forEach(function (l) { CANON_BY[CANON[l][0]] = CANON[l][1]; });
  function canon(id) {                          // writes the way of this level and straightens old answers, so that every other file reads the same
    var f = book().flags, c = CANON[id], ch = 0; if (c && f[c[0]] !== c[1]) { f[c[0]] = c[1]; ch = 1; }
    Object.keys(CANON_BY).forEach(function (k) { if (f[k] !== undefined && f[k] !== CANON_BY[k]) { f[k] = CANON_BY[k]; ch = 1; } });
    // friendship grows by itself: one point per finished episode for each of the four who speaks at least twice in it (levels of old saves count, too)
    var E = RB.save && RB.save.episodes || {}, had = ',' + (typeof f.friends === 'string' ? f.friends : '') + ',', add = [];
    Object.keys(E).filter(function (k) { return E[k]; }).concat(id || []).forEach(function (k) { if (had.indexOf(',' + k + ',') >= 0 || !RB.storyEpisodes[k]) return; had += k + ','; add.push(k); var b = book().bonds; friendsOf(episodeOf(k)).forEach(function (w) { b[w] = clamp(num(b[w], 0) + 1, -5, 5); }); });
    if (add.length) { f.friends = (f.friends ? f.friends + ',' : '') + add.join(','); ch = 1; } if (ch && !shadow) persist();
  }
  var FRIENDS = [['nonna', /^(nonna|nr)$/, /NONNA(?! 3000)/], ['guze', /^(guze|gr|v_guze)$/, /ĠUŻÈ/], ['melita', /^melita$/, /MELITA/], ['capitano', /^(capitano|v_cap)$/, /CAPITANO/]];
  function friendsOf(ep) {
    var n = {}; (ep && ep.shots || []).forEach(function (s) { ['who', 'who2'].forEach(function (k, i) {
      if (!s[k] || !s[i ? 'line2' : 'line']) return; var c = ep.cast && ep.cast[s[k]], nm = c && c.name && (c.name.it || c.name.L && '') || ''; FRIENDS.forEach(function (q) { if (q[1].test(s[k]) && s[k] !== 'n3000' || nm && q[2].test(nm)) n[q[0]] = (n[q[0]] || 0) + 1; }); }); });
    return FRIENDS.map(function (q) { return q[0]; }).filter(function (k) { return n[k] >= 2; });
  }
  function flag(k) { var v = book().flags[k]; return v !== undefined && CANON_BY[k] ? CANON_BY[k] : v; }
  function setFlag(k, v) { book().flags[k] = v; if (!shadow) persist(); }
  function bond(id) { return num(book().bonds[id], 0); }
  function addBond(id, n) { var b = book().bonds; b[id] = clamp(Math.round(num(b[id], 0) + num(n, 0)), -5, 5); if (!shadow) persist(); return b[id]; }
  function cmp(a, op, b) { return op === '>=' ? a >= b : op === '>' ? a > b : op === '<=' ? a <= b : op === '<' ? a < b : a === b; }
  function test(q) {
    if (!q) return true;
    for (var k in q) {
      var v = q[k], ok;
      if (k === 'bond') ok = cmp(bond(v[0]), v[1], v[2]);
      else if (k === 'bonds') ok = v.every(function (z) { return cmp(bond(z[0]), z[1], z[2]); });
      else if (k === 'chose') ok = flag('c_' + v[0]) === v[1];
      else if (k === 'last') ok = [].concat(v).indexOf(lastRide) >= 0;
      else if (k === 'diff') ok = [].concat(v).some(function (d) { return (DIFFS[d] || d) === (settings().difficulty || 'normale'); });
      else if (k === 'bike') { var bk = RB.save && (RB.save.bike || (RB.save.equipped && RB.save.equipped.frame)); ok = [].concat(v).indexOf(bk) >= 0; }
      else if (k === 'not') ok = !test(v);
      else if (k === 'any') ok = v.some(test);
      else if (k === 'flag') ok = typeof v === 'string' ? !!flag(v) : test(v);
      else ok = v === false ? !flag(k) : (v === true ? !!flag(k) : flag(k) === v);
      if (!ok) return false;
    }
    return true;
  }
  // a shot with its fitting variant laid over it
  function variant(sh) {
    if (sh.choice) { var o = {}, k; for (k in sh) if (k !== 'choice') o[k] = sh[k]; for (k in sh.choice) o[k] = sh.choice[k]; o.type = 'choice'; sh = o; }
    if (!sh.vars || !sh.vars.length) return sh;
    var hit = null, free = [sh], i;
    for (i = 0; i < sh.vars.length && !hit; i++) { if (sh.vars[i]['if']) { if (test(sh.vars[i]['if'])) hit = sh.vars[i]; } else free.push(sh.vars[i]); }
    if (!hit) hit = free[Math.floor(Math.random() * free.length)];
    if (hit === sh) return sh;
    var r = {}, q; for (q in sh) if (q !== 'vars') r[q] = sh[q]; for (q in hit) if (q !== 'if') r[q] = hit[q];
    return r;
  }
  function episodeOf(id) {
    var e = RB.storyEpisodes[id]; if (!e) return null;
    if (!Array.isArray(e)) return e['if'] && !test(e['if']) ? null : e;
    for (var i = 0; i < e.length; i++) if (test(e[i]['if'])) return e[i];
    return e[e.length - 1] || null;
  }

  // =================================================================== the set: planes are painted once and kept for two sets
  var setCache = [];
  // Malta has no power until the great harbour is won (level 30); the ship, the clock, 1565 and the future have their own light
  var OWN_LIGHT = { futuro: 1, assedio: 1, arca: 1, orologio: 1, mine: 1, cave: 1, hypogeum: 1, nero: 1 };
  function lightsOn(name) { if (OWN_LIGHT[name] || String(name).charAt(0) === '_') return true; var n = levelNo('grand_harbour'); return n < 0 || levelNow() > n; }
  function unlit(tm, on) { if (on || !tm.lamps) return tm; var r = {}, k; for (k in tm) r[k] = tm[k]; r.lamps = 0; r.candles = 1; return r; }
  function setCall(fn) { var P = RB.stageSets; if (!P || !P[fn]) return null; try { return P[fn].apply(P, [].slice.call(arguments, 1)); } catch (e) { log(e); return null; } }      // painted sets: js/stage-sets.js, may be missing
  function getSet(name, time, W, q) {
    var S = SETS[name] || (name.charAt(0) === '_' ? flatSet(name) : SETS.cielo), key = name + '|' + time + '|' + Math.round(W) + '|' + q + (name === 'cucina' ? kitchenKey() : '') + (skyAt ? skyAt.join() : '') + (lightsOn(name) ? '' : 'x') + (setCall('key', name) || ''), i;
    for (i = 0; i < setCache.length; i++) if (setCache[i].key === key) { var hit = setCache.splice(i, 1)[0]; setCache.push(hit); return hit; }
    for (i = 0; i < setCache.length && setCache.length > 2;) { if (inUse(setCache[i])) i++; else dropSet(setCache.splice(i, 1)[0]); }
    var PW = Math.round(W * 1.3), on = lightsOn(name), tm = unlit(skyLight(TIME[time] || TIME[S.time] || TIME.day, W, PW), on), po = { time: TIME[time] ? time : (S.time || 'day'), W: W, story: { lights: on, plates: plates(), tree: treeNow(), bench: !past('arca_hangar'), shelf: function (c2, x2, y2, w2) { drawShelf(c2, x2, y2, w2); } } }, o = { key: key, tm: tm, W: W, PW: PW, planes: [], inside: !!S.inside };
    for (i = 0; i < S.planes.length; i++) {
      var cv = mkCanvas(PW * q, 880 * q), c = cv.getContext('2d'); c.setTransform(q, 0, 0, q, 0, 80 * q); c.lineCap = 'round'; c.lineJoin = 'round'; c.save(); var tk = tm; if (!i && tm.sun && (OUTSIDE[name] || /^(isole|cielo|mare|tempesta)$/.test(name))) { tk = {}; for (var kk in tm) tk[kk] = tm[kk]; tk.sun = null; o.sun = tm.sun; } var done = setCall('paint', c, name, i, PW, tk, po); c.restore();
      if (done) { o.planes.push({ d: S.planes[i][0], cv: cv }); continue; }
      try { S.planes[i][1](c, PW, tk); } catch (e) { log(e); }
      repaint(cv, { n: Math.round((i ? 2600 : 3400) * (PW / 1500)), len: (i ? 34 : 74) * q * 1.4, seed: i * 3 + name.length, dir: i ? (S.inside ? 0.9 : 0.06) : -0.18, light: S.inside ? 17 : 15, hue: 13 });
      o.planes.push({ d: S.planes[i][0], cv: cv });
    }
    // the same picture out of focus, for close shots
    if (setCall('key', name)) { var sf = mkCanvas(Math.round(PW / 2.5), 352), sc = sf.getContext('2d'); if (setCall('soft', sc, name, sf.width, sf.height, tm, po)) { o.blur = sf; setCache.push(o); return o; } sf.width = sf.height = 1; }
    var sw = Math.round(PW / 5), sh = 176, a = mkCanvas(sw, sh), b = mkCanvas(sw / 3, sh / 3), x = a.getContext('2d'), y = b.getContext('2d');
    for (i = 0; i < Math.min(4, o.planes.length); i++) x.drawImage(o.planes[i].cv, 0, 0, sw, sh);
    y.imageSmoothingEnabled = true; y.drawImage(a, 0, 0, b.width, b.height); x.globalAlpha = 0.72; x.imageSmoothingEnabled = true; x.drawImage(b, 0, 0, sw, sh); o.blur = a;
    setCache.push(o); return o;
  }
  function inUse(s) { return (cur && (cur.set === s || cur.set2 === s)) || sessions.some(function (q) { var c = q._st.cur; return c && (c.set === s || c.set2 === s); }); }
  function dropSet(s) { if (!s) return; s.planes.forEach(function (p) { p.cv.width = p.cv.height = 1; }); if (s.blur) s.blur.width = 1; }
  function freeSets() { while (setCache.length) dropSet(setCache.pop()); vFree(); placeFree(); setCall('release'); }
  // the moon or sun of a shared picture takes the place of the one in the sky
  var skyAt = null;
  function skyLight(tm, W, PW) { if (!skyAt || !tm.sun) return tm; var r = {}, k; for (k in tm) r[k] = tm[k]; r.sun = [(PW / 2 + (skyAt[0] - 0.5) * W) / PW, skyAt[1], 0.1, tm.sun[3]]; return r; }
  function plane(c, cv, x, y, w, h, W) { c.drawImage(cv, x, y, w, h); if (x > 0) { c.save(); c.translate(x + 1, y); c.scale(-1, 1); c.drawImage(cv, 0, 0, w, h); c.restore(); } if (x + w < W) { c.save(); c.translate(x + w * 2 - 1, y); c.scale(-1, 1); c.drawImage(cv, 0, 0, w, h); c.restore(); } }
  // whole figures inside a room: people about half the picture high, feet above the subtitles; the room is cropped for it.
  // x = the place of the room in the middle of the picture (shot field room: 0.3 window or bench, 0.4 table, 0.6 stove)
  var ROOM = { cucina: 0.4, officina: 0.42, cafe: 0.5 }, ROOM_Z = 1.3, ROOM_LINE = 556, ROOM_FEET = 598;
  function roomOf(sh, n) {
    var nm = sh.set || run.ep.set; if (sh.type !== 'wide' || ROOM[nm] == null || (sh.size && sh.size !== 'ws') || sh['in'] || sh.out || sh.lake || sh.colossus) return null;
    return { x: clamp(num(sh.room, ROOM[nm]), 0.3, 0.7), k: view.pt ? (n > 2 ? 1.12 : 1.34) : (n > 5 ? 1.3 : 1.55) };
  }
  function softSun(c, S, x0, y0, k) {           // place in the sky plane (PW x 720 units, 80 above)
    var s = S.sun; if (!s || s[2] < 1) return; var x = x0 + s[0] * S.PW * k, y = y0 + (s[1] * 720 + 80) * k, R = s[2] * k, m = S.tm.stars > 0.6; c.save(); c.globalCompositeOperation = 'lighter'; sunGlow(c, x, y, (m ? 330 : 640) * k, mix(s[3], S.tm.hor, 0.4), m ? 0.34 : 0.44); c.restore(); c.fillStyle = rg(c, x, y, R * 0.8, R * 1.1, [0, s[3], 1, rgba(s[3], 0)]); c.beginPath(); c.arc(x, y, R * 1.1, 0, TAU); c.fill();
  }
  function drawSet(c, S, W, panX, panY, zoom, focus, hor) {
    var i, z, d, rm = cur && cur.room; hor = hor || 0;
    if (rm && !focus && S === cur.set) {
      for (i = 0; i < S.planes.length; i++) { d = S.planes[i].d; z = ROOM_Z * (1 + (zoom - 1) * (0.25 + d * 0.75)); plane(c, S.planes[i].cv, clamp(W / 2 - rm.x * S.PW * z - panX * d * 90, W - S.PW * z, 0), ROOM_LINE - 670 * z - panY * d * 50, S.PW * z, 880 * z, W); if (!i) softSun(c, S, clamp(W / 2 - rm.x * S.PW * z - panX * d * 90, W - S.PW * z, 0), ROOM_LINE - 670 * z - panY * d * 50, z); }
      return;
    }
    if (focus) {
      z = 1.45 * zoom; var w = S.PW * z, h = 880 * z; c.imageSmoothingEnabled = true; plane(c, S.blur, (W - w) / 2 - panX * 150, 360 - h * 0.5 - panY * 40 + 20 + hor * 420, w, h, W); return;
    }
    for (i = 0; i < S.planes.length; i++) {
      d = S.planes[i].d; z = (1 + (zoom - 1) * (0.25 + d * 0.75)) * (1 + Math.abs(hor) * 0.9); var pw = S.PW * z, ph = 880 * z;
      if (i === 4 && cur && cur.colossus && COLOSSI[cur.colossus]) { /* the near plane stays in front of the colossus */ }
      plane(c, S.planes[i].cv, (W - pw) / 2 - panX * d * 90, 360 + (-80 - 360) * z - panY * d * 50 + (i === 3 && cur && kindOf(cur.cam.size) === 'full' ? Math.min(hor * H, 650 - (360 + 260 * z)) : hor * H * (0.35 + 0.65 * Math.min(1, d))), pw, ph, W); if (!i) softSun(c, S, (W - pw) / 2 - panX * d * 90, 360 - 440 * z - panY * d * 50 + hor * H * 0.35, z);
      if (i === 1 && cur && cur.colossus && COLOSSI[cur.colossus]) { c.save(); c.translate(-panX * 24, 0); if (cur.colossus === 'arca') { if (view.pt) { c.translate(W * 0.14, 150); c.scale(0.7, 0.7); } else { c.translate(W * 0.07, 62); c.scale(0.86, 0.86); } } else if (cur.sh.cs) { c.translate(num(cur.sh.cx, 0.5) * W - W * 0.62 * cur.sh.cs, num(cur.sh.cy, 200) - 262 * cur.sh.cs); c.scale(cur.sh.cs, cur.sh.cs); } try { COLOSSI[cur.colossus](c, W, cur.t + 2, S.tm, cur.sh); } catch (e) { log(e); } c.restore(); c.fillStyle = lg(c, 0, 250, 0, 600, [0, rgba(S.tm.haze, 0), 1, rgba(S.tm.haze, 0.55)]); c.fillRect(0, 250, W, 350); }
    }
  }

  // =================================================================== weather in the picture
  function weather(c, kind, W, t) {
    var i, x, y, u; if (!kind || kind === 'clear') return;
    var few = calm() ? 0.4 : 1;
    if (kind === 'rain' || kind === 'storm') { c.strokeStyle = 'rgba(205,225,240,.42)'; c.lineWidth = 2; c.beginPath(); for (i = 0; i < 90 * few; i++) { u = (t * (1.5 + hash(i) * 0.9) + hash(i * 3)) % 1; x = hash(i * 7) * (W + 200) - u * 130; y = u * 820 - 60; c.moveTo(x, y); c.lineTo(x - 7, y + 34); } c.stroke(); }
    if (kind === 'lightning' || kind === 'storm') { u = (t * 0.31) % 1; var a = u < 0.02 ? 0.75 : (u > 0.035 && u < 0.06 ? 0.5 : 0); if (a && !calm()) rect(c, 0, 0, W, H, 'rgba(225,238,255,' + a + ')'); }
    if (kind === 'dust') { for (i = 0; i < 46 * few; i++) { u = (t * (0.16 + hash(i) * 0.3) + hash(i * 3)) % 1; oval(c, W + 120 - u * (W + 260), hash(i * 7) * 700 + Math.sin(t + i) * 20, 22 + hash(i) * 70, 1.5 + hash(i * 5) * 3, 'rgba(236,196,130,' + (0.1 + hash(i) * 0.24).toFixed(2) + ')'); } c.fillStyle = 'rgba(214,150,80,.13)'; c.fillRect(0, 0, W, H); }
    if (kind === 'ash' || kind === 'snow' || kind === 'snowash') for (i = 0; i < 70 * few; i++) { u = (t * (0.06 + hash(i) * 0.08) + hash(i * 3)) % 1; disc(c, hash(i * 7) * W + Math.sin(t * 0.9 + i) * 40, u * 780 - 30, 1.4 + hash(i) * 3.4, kind === 'snow' ? 'rgba(255,255,255,.8)' : 'rgba(205,195,190,.6)'); }
    if (kind === 'embers') for (i = 0; i < 46 * few; i++) { u = (t * (0.1 + hash(i) * 0.17) + hash(i * 3)) % 1; x = hash(i * 7) * W + Math.sin(t * 1.6 + i) * 46; y = 760 - u * 800; disc(c, x, y, 1.6 + hash(i) * 3, 'rgba(255,' + Math.round(130 + hash(i) * 90) + ',50,' + (0.95 * Math.sin(u * PI)).toFixed(2) + ')'); }
    if (kind === 'leaves') for (i = 0; i < 20 * few; i++) { u = (t * (0.09 + hash(i) * 0.1) + hash(i * 3)) % 1; oval(c, W + 60 - u * (W + 160), hash(i * 7) * 520 + Math.sin(t * 2 + i) * 50 + u * 120, 9, 4 * Math.abs(Math.sin(t * 3 + i)) + 1, ['#b8862a', '#a8452c', '#7d8a45'][i % 3], t * 2 + i); }
    if (kind === 'fog') { var fc = mix((cur && cur.set && cur.set.tm.haze) || '#c8ccd0', '#e8dfd0', 0.3); for (i = 0; i < 24; i++) { x = ((hash(i) + t * 0.01 * (i % 2 ? 1 : -1)) % 1 + 1) % 1; var fy = 380 + hash(i * 3) * 290, fw = 260 + hash(i * 7) * 320; c.save(); c.translate(x * (W + 500) - 250, fy); c.scale(1, 0.085 + hash(i * 5) * 0.05); c.fillStyle = rg(c, 0, 0, 0, fw, [0, rgba(fc, 0.2), 0.6, rgba(fc, 0.12), 1, rgba(fc, 0)]); c.beginPath(); c.arc(0, 0, fw, 0, TAU); c.fill(); c.restore(); } }
  }
  // the listener from behind, dark and out of focus (over-the-shoulder shot)
  // somebody near the lens from behind: only a dark, soft shape of head and shoulder, painted tiny and enlarged (out of focus)
  var backs = {};
  function backOf(f, rim, side) {
    var B0 = RB.stageBodies, real = !!(B0 && B0.back && f.id && bodyReady({ id: f.id, c: f })), key = [real ? f.id + (side || 1) : '', f.hat, f.hairStyle, f.build, f.scarf, f.accent, f.top, f.hair, rim].join(), cv = backs[key]; if (cv) return cv;
    var w = 200, q = 0.25, B = f.build || 1, i, ink = mix(shade(f.top || '#333333', -0.8), '#0c0a14', 0.55), hd = mix(shade(f.hat ? f.accent : (f.hair || '#333333'), -0.82), '#0c0a14', 0.5), one = mkCanvas(w, w), g = one.getContext('2d');
    function shape(c, body, head) {
      c.fillStyle = body; c.beginPath(); c.moveTo(-190 * B, 420); c.bezierCurveTo(-186 * B, 190, -132 * B, 118, -44, 86); c.lineTo(-30, 24); c.lineTo(32, 24); c.lineTo(46, 86); c.bezierCurveTo(128 * B, 112, 182 * B, 180, 190 * B, 420); c.closePath(); c.fill();
      if (f.scarf) { c.beginPath(); c.moveTo(-60, 92); c.quadraticCurveTo(-58, 44, 0, 48); c.quadraticCurveTo(60, 44, 62, 90); c.quadraticCurveTo(0, 116, -60, 92); c.fill(); }
      c.fillStyle = head; c.beginPath(); c.moveTo(-30, 50); c.bezierCurveTo(-50, 26, -58, -8, -52, -38); c.bezierCurveTo(-44, -74, -18, -84, 4, -83); c.bezierCurveTo(36, -82, 55, -56, 54, -24); c.bezierCurveTo(54, 6, 46, 32, 30, 52); c.closePath(); c.fill();
      if (f.hairStyle === 'bun') { c.beginPath(); c.ellipse(4, -92, 26, 22, 0.2, 0, TAU); c.fill(); } if (f.hairStyle === 'long' || f.hat === 'hood') { c.beginPath(); c.moveTo(-54, -34); c.quadraticCurveTo(-78, 70, -58, 150); c.lineTo(60, 156); c.quadraticCurveTo(78, 70, 54, -30); c.fill(); }
      if (f.hairStyle === 'curly' && !f.hat) for (i = 0; i < 9; i++) { c.beginPath(); c.arc(Math.cos(i * 0.5 + 2.6) * 52, -24 + Math.sin(i * 0.5 + 2.6) * 54, 17, 0, TAU); c.fill(); } if (f.hairStyle === 'spiky' && !f.hat) for (i = 0; i < 7; i++) poly(c, [-44 + i * 12, -50, -34 + i * 12 + (i - 3) * 5, -98 + Math.abs(i - 3) * 8, -20 + i * 12, -52], head);
      if (f.hat === 'helmet') { c.beginPath(); c.moveTo(-58, -20); c.quadraticCurveTo(-62, -92, 4, -94); c.quadraticCurveTo(66, -92, 60, -18); c.lineTo(52, 40); c.lineTo(30, 46); c.lineTo(-30, 46); c.lineTo(-52, 40); c.closePath(); c.fill(); }
      if (f.hat === 'bandana') poly(c, [-46, -40, -98, -14, -84, 8, -60, -4, -70, 40, -44, 6], head); if (f.hat === 'knight') poly(c, [-58, 40, -60, -40, -30, -92, 2, -112, 36, -92, 62, -40, 58, 40], head); if (f.hat === 'crown') poly(c, [-50, -56, -60, -112, -30, -84, 0, -122, 30, -84, 60, -112, 52, -56], head);
      if (f.hat === 'tophat') { rect(c, -44, -190, 90, 130, head); oval(c, 1, -62, 78, 13, head); } if (f.hat === 'straw') oval(c, 0, -46, 104, 20, head, -0.06); if (f.hat === 'captain' || f.hat === 'cap') oval(c, 2, -62, 66, 24, head);
    }
    g.scale(q, q); g.translate(400, 330);
    if (real) {                                // the painted back view, darkened and out of focus
      g.save(); try { real = B0.back(g, f, f.id, { side: side || 1, head: function (h) { headBehind(h, f); } }); } catch (e0) { log(e0); real = false; } g.restore();
      if (real) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(16,8,26,.5)'; g.fillRect(-400, -330, 800, 800); g.globalCompositeOperation = 'source-over'; return (backs[key] = softened(one)); }
      g.clearRect(-400, -330, 800, 800);
    }
    shape(g, ink, hd);
    if (f.hat === 'helmet' || f.id === 'rider') {                  // the back of the leather cap: seams, the strap of the goggles with its buckle, the scarf below
      var lt = mix(f.capCol || '#8a5c34', '#120a14', 0.52), l2 = shade(lt, 0.2), l3 = shade(lt, -0.4); g.save(); g.beginPath(); g.moveTo(-56, -18); g.quadraticCurveTo(-60, -90, 4, -92); g.quadraticCurveTo(64, -90, 58, -16); g.lineTo(50, 38); g.lineTo(-50, 38); g.closePath(); g.clip();
      rect(g, -80, -110, 160, 170, lt); poly(g, [-60, 40, -62, -50, -30, -96, -6, -96, -26, -50, -30, 40], l2); poly(g, [22, 40, 26, -50, 14, -96, 70, -80, 66, 40], l3); line(g, -20, -96, -24, 40, l3, 2.4); line(g, 20, -96, 24, 40, l3, 2.4);
      poly(g, [-70, -40, 0, -30, 70, -38, 70, -18, 0, -10, -70, -20], mix('#3a2418', '#120a14', 0.3)); poly(g, [-70, -40, 0, -30, 70, -38, 70, -34, 0, -26, -70, -36], mix('#8a6238', '#120a14', 0.4)); box(g, -13, -34, 26, 27, 3, mix('#c9a04c', '#120a14', 0.42)); box(g, -7, -28, 14, 15, 2, l3); g.restore();
    }
    if (f.scarf) { var sc = mix(f.accent, '#120a14', 0.45); poly(g, [-62, 92, -58, 58, -30, 40, 0, 46, 34, 40, 60, 56, 64, 90, 30, 108, -24, 110], sc); poly(g, [-62, 92, -58, 58, -30, 40, -6, 46, -30, 66, -50, 94], shade(sc, 0.18)); line(g, -50, 74, 54, 68, shade(sc, -0.35), 4); }
    var edge = mkCanvas(w, w), e = edge.getContext('2d'); e.scale(q, q); e.translate(400, 330); shape(e, rim, rim); e.globalCompositeOperation = 'destination-out'; e.translate(-9, 6); shape(e, '#000', '#000'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.6; g.drawImage(edge, 0, 0);
    return (backs[key] = softened(one));
  }
  function softened(one) {
    var w = one.width, i, cv = mkCanvas(w, w), g = cv.getContext('2d'); for (i = 0; i < 16; i++) { g.globalAlpha = 1 / (i + 1); g.drawImage(one, Math.cos(i * 2.4) * Math.sqrt(i) * 0.62, Math.sin(i * 2.4) * Math.sqrt(i) * 0.62); }
    return cv;
  }
  function fromBehind(c, f, x, y, s, rim, side) { var k = s * 0.92; c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(backOf(f, rim || '#ffc890', side), x - 400 * k, y - 330 * k, 800 * k, 800 * k); c.restore(); }
  // =================================================================== the big wide pictures (vista): story-room/VISTA.md
  RB.vistas = RB.vistas || {};                 // filled by js/stage-vistas.js
  // sky · far land · dunes · ground with the riders · near ridge, each at its own speed; between them sun, haze and blowing sand.
  var OUTSIDE = { coast: 1, city: 1, night: 1, harbour: 1, cliffs: 1, desert: 1, temple: 1, storm: 1, assedio: 1, strada: 1, futuro: 1 }, V_FAR = 0.14, V_MID = 0.36, V_NEAR = 1.5, vCache = [], puffs = null, puffT = {};
  function sunU(tm) { var V = cur.vis; if (cur.sh.sunX != null && !(V && V.pic && V.D.sun)) return cur.sh.sunX; return V && V.pic && V.D.sun && !(V.sky) ? V.D.sun[0] : tm.sun[0]; }
  function rideOf(sh) { var r = sh.ride; if (!r) return null; if (r === true || r === 1) r = { x: -0.12, on: 1 }; else if (r === -1) r = { x: 0.12, on: -1 }; return r; }
  var TOPS = { dome: 396 }, FLOORS = { slab: '#8f7b66', rock: '#6d665f', grass: '#928c62', steel: '#7d6858' };      // height of the painted top over the horizon; colour of the floors
  // the panorama of this shot or null; hor = shift of the horizon by the camera angle (low: big sky, high: endless ground)
  function vistaOf(sh, cam, hor) {
    var near = sh.ride && /^(fs|mws|ms)$/.test(cam.size) && sh.type !== 'insert'; if (sh.type !== 'wide' && !near || sh.vista === 0 || sh.vista === false || sh.colossus && !sh.vista || /^(top|aerial)$/.test(cam.angle)) return null;
    var name = typeof sh.vista === 'string' ? sh.vista : (sh.vista && sh.vista.name) || '', set = sh.set || run.ep.set, D = name && RB.vistas && RB.vistas[name] || {}, pic = !!name && !cliffsOf(sh).length && vWhole(name), mono = monoOf(sh), pl = pic || cliffsOf(sh).length || !(name || cam.size === 'ews' || sh.ride || sh.land) ? null : placeOf(sh);
    if (!pic && !pl && !OUTSIDE[set] && !(mono && !NOWHERE[set] && !/^(mine|cave|hypogeum|arca)$/.test(set)) || !name && cam.size !== 'ews' && !sh.ride && !sh.titans && !(sh.land && pl)) return null;
    var hy = hor >= 0 ? 452 + hor * 500 : 452 + hor * 1480, under = !!pl && roomy(pl), v = { name: name, D: D, pic: pic, pl: pl, under: under, HY: hy, GY: hor < 0 ? lerp(578, 486, clamp(-hor / 0.16, 0, 1)) : 578 + hor * 60, inside: !!D.inside || !!under || pl && pl.id === 'arca_hangar', seed: 3 + String(run.id).length * 7 + num(run.n, 0) * 3, col: D.dust || (under ? '#8a7460' : /^arca_|^cuore_arca/.test(pl && pl.id || '') ? '#7c5a44' : pl && pl.world === 3 ? '#a8977c' : set === 'futuro' ? '#8c8478' : '#e0a463') };
    v.floor = pl ? floorOf(pl) : null; if (pic && TOPS[name]) v.HY = Math.max(v.HY, Math.min(486, num(D.top, TOPS[name]) + 66)); if (v.floor) v.col = FLOORS[v.floor];
    if (cliffsOf(sh).length) { v.HY = 400; v.GY = 486; }
    if (under) { v.HY = clamp(v.HY, 430, 500); v.GY = Math.max(564, v.HY + 70); }
    if (!under && !pic && (pl || /^(city|coast|harbour|night|temple|assedio|futuro)$/.test(set))) v.HY = Math.max(v.HY, 330);      // the town keeps its towers when the camera looks down
    if (pic) v.HY = Math.max(v.HY, 364);        // painted layers are 900 high: they must still reach the lower edge
    if (near) { v.HY = Math.min(520, hy + 40); v.GY = 644; } v.near = near; v.sky = [cur.linkIn, cur.linkOut].filter(function (l) { return l && /^(sun|moon)$/.test(shapeOf(l) || ''); })[0] || null; v.GY = Math.max(v.GY, v.HY + 34); return v;
  }
  // a rider on the bike prop out in the open is the same picture as `ride`: dust, long shadow and light come with it
  function asRide(sh, type) {
    var gi = [].concat(sh.titans || []).filter(function (q) { return q && /^(head|figure|watch|hand)$/.test(q.id); }).length; if (gi && vHas('giants', 'far')) sh = copyOf(sh, { vista: type === 'wide' || sh.ride ? (sh.vista && vHas(sh.vista, 'far') ? sh.vista : 'giants') : null, titans: [].concat(sh.titans).filter(function (q) { return q && /^(arch|cliff)$/.test(q.id); }) });
    if (gi && sh.titans && !sh.titans.length) sh.titans = null;
    if (type === 'wide' && sh.size === 'ews' && /^(top|aerial)$/.test(sh.angle || '') && (sh.vista || OUTSIDE[sh.set || run.ep.set] || (sh.set || run.ep.set) === 'isole')) sh = copyOf(sh, { angle: 'high', props: (sh.props || []).map(function (p) { return p.id === 'bike' && p.y ? copyOf(p, { y: null, go: p.go ? { x: p.go.x } : null }) : p; }) });
    if (sh.ride || !/^(ews|ws|fs)$/.test(sh.size || '') || type === 'insert' || type === 'split' || sh.vista === 0 || sh.colossus || !OUTSIDE[sh.set || run.ep.set] && !sh.vista || /^(top|aerial)$/.test(sh.angle || '')) return sh;
    var b = (sh.props || []).filter(function (p) { return p.id === 'bike'; }), p = b[0], g; if (b.length !== 1 || !p.rider || p.by || p['if'] || p.y) return sh;
    g = p.go && p.go.x != null; return copyOf(sh, { props: sh.props.filter(function (o) { return o !== p; }), ride: g ? { from: num(p.x, 0), to: p.go.x, s: num(p.s, 1), light: p.light } : { x: num(p.x, 0), still: 1, dir: p.flip ? 'left' : null, s: num(p.s, 1), light: p.light } });
  }
  function vId(n, l) { return 'vista/' + n + '_' + l; }
  function vArt(n, l) { if (!n || !RB.artIndex || !RB.artIndex[vId(n, l)] || !RB.paint || !RB.paint.art) return null; try { return RB.paint.art(vId(n, l)); } catch (e) { log(e); return null; } }
  function vReady(n, l) { var e = vArt(n, l); return !!(e && e.ready && e.img); }
  function vIds(ep) { var tx = JSON.stringify(ep.shots || []); return Object.keys(RB.artIndex || {}).filter(function (k) { return k.indexOf('vista/') === 0 && tx.indexOf('"' + k.slice(6).replace(/_(sky|far|mid|near|light)$/, '') + '"') >= 0; }); }
  var LAYERS = ['sky', 'far', 'mid', 'near', 'light'], DARK = { rain: 1, heart: 1, neon: 1 };      // DARK: painted as night, so the night tint is weak
  function vHas(n, l) { return !!(RB.artIndex && RB.artIndex[vId(n, l)]); }
  function vWhole(n) { return ['far', 'mid'].some(function (l) { return vHas(n, l); }) && LAYERS.every(function (l) { var e; if (!vHas(n, l)) return true; e = vArt(n, l); return !!(e && (e.ready && e.img || e.failed)); }) && (vReady(n, 'far') || vReady(n, 'mid')); }      // all layers or none
  function shotPics(sh) {
    if (!sh || sh.type === 'black' || !RB.artIndex) return []; var type = shotType(sh), s = asRide(sh, type), tx = JSON.stringify(s), l = vIds({ shots: [s] }), set = s.set || run.ep.set;
    if (!l.length && landOf(s)) try { l = RB.renderPlaces.pictures(landOf(s)); } catch (e) { log(e); } if (!l.length && (type === 'wide' || s.ride)) l = s.set && s.set !== run.ep.set || !placeDef() ? setPlaceIds([set]) : placeIds();
    return l.concat(['sets/s_ark', 'sets/hb_boat'].filter(function (k, i) { return tx.indexOf(['"arca"', '"boat"'][i]) >= 0 && RB.artIndex[k]; }), closeIds(tx));
  }
  // every painted thing a shot shows: landscape or room, people (body and head), things. A cut waits until all of them are there, so the old drawings never show
  function needs(sh) {
    var l = shotPics(sh), ep = run.ep, B = RB.stageBodies, P = RB.stageProps, F = RB.face, who = {}, lv = String(run.id || '').replace('r_', ''), I = RB.artIndex; if (!sh || sh.type === 'black' || !I) return l;
    function add(q) { q = q && q.id || q; if (typeof q === 'string' && q !== 'radio') who[q] = 1; } function pic(id) { if (SCENIC[id]) l.push(SCENIC[id]); if (id === '🐐' && sh.type === 'insert') l.push(SCENIC.goatneck); if (!id || typeof id !== 'string' || !P || !P.resolve) return; try { var n = P.resolve(id, lv, sh); if (n) l = l.concat(P.files(n)); } catch (e) { log(e); } }
    if (typeof sh.vista !== 'string' || sh.vista === 'place' || shotType(sh) !== 'wide') [sh.set || ep.set, sh.otherSet].forEach(function (s) { if (s) l = l.concat(setCall('ids', s) || []); });
    [sh.who, sh.who2, sh.other, sh.over].concat(sh.chars || []).forEach(add); if (sh.type === 'over') add('rider');
    Object.keys(who).forEach(function (w) { var c = castOf(ep, w); if (!c || c.rig) return; try { if (B && B.pieces) l = l.concat(B.pieces(w, c)); if (F && F.files) l = l.concat(F.files(ep.cast && ep.cast[w] ? c : w)); } catch (e) { log(e); } });
    if (shotType(sh) !== 'wide' && Object.keys(who).concat((sh.chars || []).map(function (q) { return q.id || q; })).some(function (w) { var c = castOf(ep, w); return c && c.rig === 'radio'; })) l.push(SCENIC.gatewall);
    pic(sh.prop); if (sh.prop2) pic(sh.prop2.id || sh.prop2); (sh.props || []).forEach(function (p) { pic(p.id || p); }); [sh['in'], sh.out].forEach(function (q) { if (q && q.prop) pic(q.prop); });
    if (sh.boss && RB.bossArt && RB.bossArt.artIds) [].concat(sh.boss).forEach(function (q) { l = l.concat(RB.bossArt.artIds(q.type)); });
    return l.filter(function (k, i) { return I[k] && l.indexOf(k) === i; });
  }
  function picsReady(l) { return l.every(function (k) { var e; try { e = RB.paint.art(k); } catch (x) { return true; } return !e || e.ready || e.failed; }); }
  function ahead(n) {                          // the next n shots that will really be shown
    var o = [], i, s; for (i = Math.max(0, run.i + 1); i < run.steps.length && o.length < n; i++) { s = run.steps[i]; if (s && !(s['if'] && !test(s['if']))) o.push(s); } return o;
  }
  function keepPics() { if (!run || !RB.paint || !RB.paint.art) return; try { (run.pics || []).concat(run.pics1 || []).forEach(function (k) { RB.paint.art(k); }); } catch (e) { log(e); } }
  function planPics(sh) { if (!RB.paint || !RB.paint.art) return; try { var a = ahead(3); if (!sh) { a.forEach(function (s) { needs(s).forEach(function (k) { RB.paint.art(k); }); }); return; } run.pics = needs(sh); run.pics1 = a[0] ? needs(a[0]) : []; keepPics(); a.slice(1).forEach(function (s) { needs(s).forEach(function (k) { RB.paint.art(k); }); }); } catch (e) { log(e); } }
  function vKeep(key, make) { for (var i = 0; i < vCache.length; i++) if (vCache[i].key === key) { var h = vCache.splice(i, 1)[0]; vCache.push(h); return h.cv; } var cv = make(); vCache.push({ key: key, cv: cv }); if (vCache.length > 9) { var z = vCache.shift(); z.cv.width = z.cv.height = 1; } return cv; }
  function vFree() { vCache.forEach(function (z) { z.cv.width = z.cv.height = 1; }); vCache = []; }
  function tmKey(tm) { return [tm.top, tm.amb, tm.aa, tm.land].join(); }
  function vq() { return low ? 0.7 : clamp(view.k * view.dpr, 0.8, 1.3); }
  // a painted layer with the hour on it
  function vLayer(V, l, tm) {
    var e, i, kk = 'p' + V.name + l + tmKey(tm); for (i = 0; i < vCache.length; i++) if (vCache[i].key === kk) return vKeep(kk); e = vArt(V.name, l); if (!e || !e.ready || !e.img) return null;
    return vKeep('p' + V.name + l + tmKey(tm), function () { var q = low ? 0.6 : 0.85, cv = mkCanvas(2400 * q, 900 * q), g = cv.getContext('2d'), dn = DARK[V.name] || V.D.dark, dk = clamp(1 - num(tm.land, 1), 0, 0.75) * (dn ? 0.16 : V.D.inside ? 0.4 : 1), aa = tm.aa * (dn ? 0.25 : V.D.inside ? 0.4 : 0.8); g.scale(q, q); g.drawImage(e.img, -num(e.px, 0), -num(e.py, 0), e.w || 2400, e.h || 900); if (V.name === 'ramp' && l === 'mid') { i = e.img.width / 2048; g.drawImage(e.img, 712 * i, 473 * i, 98 * i, 32 * i, 887 * 2400 / 2048, 433 * 2400 / 2048, 78 * 2400 / 2048, 76 * 2400 / 2048); } g.globalCompositeOperation = 'source-atop'; if (dk > 0.02) { g.fillStyle = 'rgba(14,12,34,' + dk.toFixed(2) + ')'; g.fillRect(0, 0, 2400, 900); } if (aa > 0.02) { g.fillStyle = rgba(tm.amb, aa); g.fillRect(0, 0, 2400, 900); } return cv; });
  }
  // one row of dunes: long lit backs, a sharp crest and the dark side turned to the viewer
  function duneRow(g, PW, yb, amp, len, seed, lit, dark, foot) {
    var x = -len * (0.3 + hash(seed) * 0.5), i = 0; g.fillStyle = foot; g.fillRect(0, yb, PW, 900 - yb); while (x < PW + len) {
      var w = len * (0.75 + hash(seed + i * 3.1) * 0.7), a = amp * (0.45 + hash(seed + i * 5.7) * 0.65), px = x + w * (0.38 + hash(seed + i * 2.3) * 0.16), py = yb - a, e = x + w, j;
      g.fillStyle = lg(g, 0, py, 0, yb + amp * 0.35, [0, shade(lit, 0.1), 0.45, lit, 1, foot]); g.beginPath(); g.moveTo(x, yb + 2); g.bezierCurveTo(x + w * 0.16, yb - a * 0.1, px - w * 0.1, py + a * 0.16, px, py); g.bezierCurveTo(px + w * 0.14, py + a * 0.12, e - w * 0.2, yb - a * 0.12, e, yb + 2); g.lineTo(e, yb + amp * 0.4); g.lineTo(x, yb + amp * 0.4); g.closePath(); g.fill();
      g.fillStyle = lg(g, 0, py, 0, yb + amp * 0.3, [0, dark, 0.6, mix(dark, foot, 0.3), 1, rgba(foot, 0)]); g.beginPath(); g.moveTo(px, py); g.bezierCurveTo(px + w * 0.02, py + a * 0.4, px + w * 0.15, yb - a * 0.42, px + w * 0.05, yb - a * 0.1); g.bezierCurveTo(px - w * 0.03, yb + amp * 0.16, px + w * 0.06, yb + amp * 0.22, px - w * 0.05, yb + amp * 0.3); g.lineTo(x, yb + amp * 0.1); g.bezierCurveTo(x + w * 0.16, yb - a * 0.1, px - w * 0.1, py + a * 0.16, px, py); g.closePath(); g.fill();
      g.lineCap = 'round'; for (j = 0; j < 9; j++) { var u = j / 9, ry = lerp(py, yb, 0.25 + u * 0.7); g.strokeStyle = rgba(j % 2 ? shade(lit, 0.2) : dark, 0.11); g.lineWidth = 1 + amp * 0.02; g.beginPath(); g.moveTo(px + w * (0.08 + u * 0.05), ry); g.quadraticCurveTo(px + w * 0.24, ry + a * 0.1, Math.min(e, px + w * (0.2 + u * 0.32)), ry + a * 0.12); g.stroke(); }
      g.strokeStyle = rgba(shade(lit, 0.45), 0.55); g.lineWidth = 1 + amp * 0.018; g.beginPath(); g.moveTo(px - w * 0.1, py + a * 0.13); g.quadraticCurveTo(px - w * 0.03, py + a * 0.02, px, py); g.quadraticCurveTo(px + w * 0.06, py + a * 0.04, px + w * 0.14, py + a * 0.14); g.stroke();
      x += w * (0.62 + hash(seed + i) * 0.2); i++; }
  }
  function sandCol(V, tm, k, far) { return mix(land(shade(V.col, k), tm, far), tm.amb, tm.aa * 0.55); }
  function vBuild(V, l, W, tm) {               // own sky and dunes, as long as there is no picture; drawn for a horizon at y 540, 900 high
    var PW = Math.round(W * 1.5), sunL = tm.sun && num(cur.sh.sunX, tm.sun[0]) < 0.5; return vKeep('d' + l + V.seed + (sunL ? 'l' : 'r') + Math.round(W) + V.col + tmKey(tm) + (V.floor || '') + (l === 'ground' ? Math.round(V.GY - V.HY) : ''), function () {
      var hh = l === 'ground' ? 1260 : 900, q = vq(), cv = mkCanvas(PW * q, hh * q), g = cv.getContext('2d'), n = 1300, i, x, y, u, w; g.setTransform(q, 0, 0, q, 0, 0); if (sunL) { g.translate(PW, 0); g.scale(-1, 1); }
      if (l === 'sky') {                       // no sun in it: broad strokes from dark above to bright at the horizon, long flat clouds
        g.fillStyle = lg(g, 0, 0, 0, 560, [0, tm.top, 0.5, tm.mid, 0.93, tm.hor, 1, tm.hor]); g.fillRect(0, 0, PW, 900);
        if (tm.stars) for (i = 0; i < 190; i++) { y = hash(i * 3 + V.seed) * 420; g.fillStyle = 'rgba(255,250,230,' + (tm.stars * (0.2 + 0.7 * hash(i * 7)) * (1 - y / 470)).toFixed(2) + ')'; g.beginPath(); g.arc(hash(i + V.seed) * PW, y, hash(i * 5) > 0.93 ? 2 : 1, 0, TAU); g.fill(); }
        g.lineCap = 'round'; for (i = 0; i < (tm.clouds ? 46 : 20); i++) { u = hash(i * 2.9 + V.seed); y = 90 + u * 400; x = hash(i * 5.1 + V.seed) * PW; w = 240 + hash(i * 3) * 620; for (var j = 0; j < 9; j++) { g.strokeStyle = rgba(j % 2 ? mix(tm.mid, tm.hor, 0.4 + 0.5 * u) : mix(tm.top, tm.mid, 0.3 + 0.6 * u), tm.clouds ? 0.13 : 0.08); g.lineWidth = (4 + hash(i + j) * 18) * (1.2 - u * 0.8); var ox = (hash(i * 7 + j) - 0.5) * w * 0.5, oy = (hash(i * 11 + j) - 0.5) * 26; g.beginPath(); g.moveTo(x + ox - w * 0.3, y + oy); g.quadraticCurveTo(x + ox, y + oy - 10, x + ox + w * 0.3, y + oy + 3); g.stroke(); } } n = 2600;
      }
      else if (l === 'mid') { duneRow(g, PW, 548, 34, 420, V.seed, sandCol(V, tm, 0.02, 0.5), sandCol(V, tm, -0.36, 0.42), sandCol(V, tm, -0.04, 0.46)); duneRow(g, PW, 572, 66, 760, V.seed + 9, sandCol(V, tm, 0.08, 0.26), sandCol(V, tm, -0.46, 0.2), sandCol(V, tm, -0.05, 0.24)); }
      else if (l === 'ground' && V.floor) { drawFloor(g, PW, hh, V, tm); n = V.floor === 'grass' ? 900 : 420; }
      else if (l === 'ground') {
        var y0 = 540 + (V.GY - V.HY) * 0.42, a = sandCol(V, tm, 0.12, 0.08), b = sandCol(V, tm, -0.1, 0.03); g.fillStyle = lg(g, 0, y0 - 20, 0, 900 + (V.HY < 452 ? 452 - V.HY : 0), [0, sandCol(V, tm, 0.2, 0.16), 0.25, a, 0.6, b, 1, sandCol(V, tm, -0.5, 0)]); g.beginPath(); g.moveTo(0, hh); for (i = 0; i <= 40; i++) g.lineTo(PW * i / 40, y0 + Math.sin(i * 0.33 + V.seed) * 9 + Math.sin(i * 0.11 + V.seed * 2) * 14); g.lineTo(PW, hh); g.closePath(); g.fill(); if (V.GY - V.HY > 150) { duneRow(g, PW, y0 + 36, 40, 620, V.seed + 21, sandCol(V, tm, 0.16, 0.14), sandCol(V, tm, -0.4, 0.1), a); duneRow(g, PW, y0 + 104, 58, 1050, V.seed + 33, sandCol(V, tm, 0.14, 0.06), sandCol(V, tm, -0.42, 0.04), b); g.fillStyle = lg(g, 0, y0 + 120, 0, 900 + Math.max(0, 452 - V.HY), [0, rgba(b, 0), 0.25, b, 1, sandCol(V, tm, -0.5, 0)]); g.fillRect(0, y0 + 120, PW, hh); }
        g.lineCap = 'round'; for (i = 0; i < 230; i++) { u = Math.pow(hash(V.seed + i * 1.9), 1.5); y = y0 + 18 + u * 330; x = hash(V.seed + i * 4.3) * PW; w = 40 + u * 260 * (0.5 + hash(i)); g.strokeStyle = rgba(i % 3 ? sandCol(V, tm, -0.42, 0) : sandCol(V, tm, 0.36, 0), 0.1 + 0.1 * hash(i * 7)); g.lineWidth = 1 + u * 5; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + w * 0.3, y - 5 - u * 9, x + w * 0.6, y + 5 + u * 8, x + w, y - 1); g.stroke(); } n = 1700; }
      else { var k = sandCol(V, tm, -0.62, 0); g.fillStyle = lg(g, 0, 760, 0, 900, [0, shade(k, 0.1), 0.4, k, 1, shade(k, -0.5)]); g.beginPath(); g.moveTo(0, 900); for (i = 0; i <= 60; i++) { u = i / 60; g.lineTo(PW * u, 836 - 46 * Math.sin(PW * u * 0.0021 + V.seed * 1.7) - 13 * Math.sin(PW * u * 0.0057 + V.seed * 3)); } g.lineTo(PW, 900); g.closePath(); g.fill(); n = 420; }
      try { repaint(cv, { n: Math.round(n * PW / 1500), len: (l === 'mid' ? 30 : l === 'sky' ? 90 : 62) * q, seed: V.seed, dir: l === 'mid' || l === 'sky' ? -0.12 : 0.03, light: l === 'sky' ? 6 : 9, hue: 7 }); } catch (e) { log(e); } return cv; });
  }
  // x-shift and zoom of a depth; d = 0.667 is the ground on which people stand (render moves them by itself in the same way)
  function vPut(c, cv, W, pw, top, d, f, z, pX, pY, go, dy, hh) { var s = 1 + (z - 1) * f, w = pw * s, x = W / 2 - w / 2 - pX * d * 90 * s - go * s; x = ((x + w) % (2 * w) + 2 * w) % (2 * w) - w; c.imageSmoothingEnabled = true; plane(c, cv, x, 330 + (top - 330) * s - pY * d * 45 + (dy || 0), w, (hh || 900) * s, W); }
  function vHalf() { var t = cur.t, v; cur.t = cur.dur / 2; v = vMotion(); cur.t = t; return v; }      // the painted land is mirrored at its ends: a ride stays around its middle
  function upTo(top, d, f, z, pY) { return Math.min(0, -10 - (330 + (top - 330) * (1 + (z - 1) * f) - pY * d * 45)); }      // how far a layer moves up so that no line of the one behind it is left along the upper edge
  function vMotion() { var r = rideOf(cur.sh), k = cur.cam.size === 'ews' ? 52 : 190; return r && r.on && !r.still ? r.on * k * num(r.speed, 1) * cur.t : 0; }
  function walled(V) { return V.name === 'clock' || V.inside && V.pic; }      // rooms: the wall is painted up to the upper edge of its picture
  function hazeBand(c, W, y0, y1, y2, col, a) { c.fillStyle = lg(c, 0, y0, 0, y2, [0, rgba(col, 0), clamp((y1 - y0) / (y2 - y0), 0.05, 0.95), rgba(col, a), 1, rgba(col, 0)]); c.fillRect(-60, y0, W + 120, y2 - y0); }
  // light around the sun: one smooth fall-off without any visible ring
  function sunGlow(c, x, y, r, col, a) { var st = [], i, u; for (i = 0; i <= 14; i++) { u = i / 14; st.push(u, rgba(col, a * Math.max(0, (Math.exp(-5.5 * u) - 0.00409) / 0.99591) * (1 - u * u * u))); } c.fillStyle = rg(c, x, y, 0, r, st); c.fillRect(x - r, y - r, r * 2, r * 2); }
  function drawVista(c, W, pX, pY, z) {        // everything behind the people
    var V = cur.vis, S = cur.set, tm = S.tm, sh = cur.sh, HY = V.HY, top = HY - 540, go = vMotion() - vHalf(), k, cv, sx, sy, sc, R = tm.stars > 0.6 ? 30 : 54, lowSun = tm.sun && tm.sun[1] > 0.4, on = !V.inside && (sh.sun != null ? sh.sun : tm.mono || V.pic && !V.D.sun && !V.sky ? 0 : lowSun || V.sky) && (tm.sun || V.sky), warm = mix(tm.haze, tm.hor, 0.45);
    cv = V.pic && vLayer(V, 'sky', tm); if (V.inside && !cv) { k = S.PW; plane(c, S.planes[0].cv, (W - k) / 2 - pX * 3, HY - 660 - pY * 2, k, 880, W); } else { if (!cv) cv = vBuild(V, 'sky', W, tm); vPut(c, cv, W, V.pic && vReady(V.name, 'sky') ? 2400 : Math.round(W * 1.5), top, 0.03, 0.08, z, pX, pY, 0, upTo(top, 0.03, 0.08, z, pY)); if (top > 0) { c.fillStyle = tm.top; c.fillRect(-60, -80, W + 120, Math.max(0, top + 78)); } }
    if (on) { sx = W * (V.sky ? num(sh.sunX, V.sky.x) : sunU(tm)) - pX * 4; sy = V.sky ? Math.min(V.sky.y * H, HY - 34, tm.sun && tm.sun[1] < 0.4 ? 150 : 999) : HY - num(sh.sunY, tm.stars > 0.3 ? 96 : V.D.sun ? V.D.sun[1] : 74); sc = tm.sun ? tm.sun[3] : mix(tm.hor, '#ffffff', 0.5); if (V.D.sunR && V.pic) R = V.D.sunR; if (V.sky) R = clamp(V.sky.s * H * 0.3, 34, 74); c.save(); c.globalCompositeOperation = 'screen'; sunGlow(c, sx, sy, 900, mix(sc, tm.hor, 0.6), 0.5); c.restore(); if (tm.mono) { sunGlow(c, sx, sy - 60, 300, sc, 0.85); } else { c.fillStyle = rg(c, sx, sy, R * 0.8, R * 1.12, [0, rgba(sc, 1), 1, rgba(sc, 0)]); c.beginPath(); c.arc(sx, sy, R * 1.12, 0, TAU); c.fill(); } }
    var ST = V.pl && placeStrips(V.pl, tm, V), AT = 1220 + [0, -210, 170, -90, 90][run.n % 5] * (view.pt ? 0.4 : 1) + num(sh.at, 0), kk = 1; if (tm.mono && sh.rain || !tm.mono && !V.pic && (sh.set || run.ep.set) === 'futuro') litRows(c, W, HY, tm, pX);
    cv = V.pic && vLayer(V, 'far', tm); if (ST) { kk = (V.under ? clamp((HY + 60) / ST.L[0].line, 0.82, 1.3) : clamp((HY - 40) / 400, 0.7, 1.08)) * (1 + (z - 1) * 0.3); if (V.under) { c.fillStyle = lg(c, 0, HY - 40, 0, HY + 160, [0, sandCol(V, tm, -0.7, 0), 1, sandCol(V, tm, -0.2, 0)]); c.fillRect(-60, HY - 40, W + 120, 760 - HY); } strip(c, W, ST.L[0], AT, HY + (V.under ? 30 : 12) - pY * 6, kk, pX * V_FAR * 90 + go * 0.08); if (V.under && !calm()) (ST.L[0].fires || []).forEach(function (f, i) { var fx = W / 2 + (f[0] / ST.L[0].q - AT) * kk - pX * V_FAR * 90 - go * 0.08; c.save(); c.globalCompositeOperation = 'lighter'; sunGlow(c, fx, HY + 30 + (f[1] / ST.L[0].q - ST.L[0].line) * kk, 120, '#ff9a40', 0.3 + 0.07 * Math.sin(cur.t * 3 + i * 2)); c.restore(); }); } else if (cv) vPut(c, cv, W, 2400, top, V_FAR, 0.3, z, pX, pY, go * 0.05, walled(V) || V.name === 'storm' ? upTo(top, V_FAR, 0.3, z, pY) : 0); else if (S.planes[1]) { k = (view.pt ? 0.86 : 0.8) * (1 + (z - 1) * 0.3); var w = S.PW * k, x = (W - w) / 2 - pX * V_FAR * 90 - go * 0.05; c.save(); c.beginPath(); c.rect(-60, -60, W + 120, HY + 86); c.clip(); plane(c, S.planes[1].cv, x, HY + 8 - 550 * k - pY * 6, w, 880 * k, W); c.restore(); }
    cv = V.pic && vArt(V.name, 'light'); if (cv && cv.ready && cv.img) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.8; c.drawImage(cv.img, (W - 2400) / 2 + (calm() ? 0 : Math.sin(cur.t * 0.22 + 0.6) * 260), top, 2400, 900); c.restore(); }
    if (sh.titans) titans(c, W, HY, z, pX, go);
    hazeBand(c, W, HY - 190, HY + 6, HY + 90, warm, V.inside ? 0.12 : tm.mono ? (V.pic ? 0.45 : 0.9) : ST ? 0.4 : 0.62); if (tm.mono) hazeBand(c, W, HY - 330, HY + 40, HY + 260, warm, V.pic ? 0.3 : 0.6);
    if (on) { c.save(); c.globalCompositeOperation = 'screen'; sunGlow(c, sx, sy + 10, 560, mix(sc, tm.hor, 0.3), 0.2); c.restore(); }
    if (sh.storm && RB.renderWeather && RB.renderWeather.storm && !low) { c.save(); c.beginPath(); c.rect(-60, -60, W + 120, HY + 90); c.clip(); try { RB.renderWeather.storm(c, W, H, { t: cur.t + 4, k: num(sh.storm, 0.9), horizon: (HY + 30) / H, flip: sh.dir === 'left', night: tm.stars ? 1 : 0, over: true }); } catch (e) { log(e); } c.restore(); }
    cv = V.pic ? vLayer(V, 'mid', tm) : null; if (cv) { if (sh.convoy) convoy(c, W, HY + 4, sh.convoy, tm); vPut(c, cv, W, 2400, top, 0.667, 1, z, pX, pY, go, walled(V) ? upTo(top, 0.667, 1, z, pY) : 0); } else if (cliffsOf(sh).length) cliffs(c, W, V, tm, z, pX); else { if (ST && ST.L[1]) strip(c, W, ST.L[1], AT + 300, HY + 22 - pY * 14, 1.05 * (1 + (z - 1) * 0.6), pX * V_MID * 90 + go * 0.34); else if (!V.under && !V.floor) vPut(c, vBuild(V, 'mid', W, tm), W, Math.round(W * 1.5), top, V_MID, 0.6, z, pX, pY, go * 0.34); if (sh.convoy) convoy(c, W, HY + 24, sh.convoy, tm); hazeBand(c, W, HY - 40, HY + 30, HY + 120, warm, 0.34); vPut(c, vBuild(V, 'ground', W, tm), W, Math.round(W * 1.5), top, 0.667, 1, z, pX, pY, go, 0, 1260); }
    if (on && lowSun) { c.save(); c.globalCompositeOperation = 'lighter'; c.translate(sx, HY + 40); c.scale(1, 0.2); sunGlow(c, 0, 0, 1000, mix(sc, tm.hor, 0.5), 0.17); c.restore(); }
    if (sh.shade) { var q = sh.shade, ex = W / 2 + lerp(num(q.from, -1.2), num(q.to, 0.4), clamp(cur.t / cur.dur, 0, 1)) * W / 2; c.save(); c.translate(ex, (HY + 720) / 2); c.scale(1, clamp((720 - HY) / (W * 0.95), 0.1, 0.6)); c.fillStyle = rg(c, 0, 0, 0, W * 0.52, [0, 'rgba(16,10,26,.6)', 0.5, 'rgba(16,10,26,.52)', 0.75, 'rgba(16,10,26,.28)', 1, 'rgba(16,10,26,0)']); c.beginPath(); c.arc(0, 0, W * 0.52, 0, TAU); c.fill(); c.restore(); }
    if (!V.inside && !V.floor) drift(c, W, HY, tm);
  }
  // soft sand puffs, painted once with short brush strokes, then coloured
  function puff(i) {
    if (!puffs) puffs = [0, 1, 2, 3].map(function (n) { var cv = mkCanvas(200, 110), g = cv.getContext('2d'); g.lineCap = 'round'; for (var j = 0; j < 90; j++) { var an = hash(n * 9 + j) * TAU, r = Math.sqrt(hash(n * 5 + j * 3)), x = 100 + Math.cos(an) * r * 70, y = 60 + Math.sin(an) * r * 32, w = 10 + hash(j) * 30; g.strokeStyle = 'rgba(255,255,255,' + (0.2 * (1 - r * 0.75)).toFixed(3) + ')'; g.lineWidth = 7 + hash(j * 7) * 14; g.beginPath(); g.moveTo(x - w / 2, y + 3); g.quadraticCurveTo(x, y - 6, x + w / 2, y + hash(j * 2) * 6); g.stroke(); } return cv; });
    return puffs[((i % 4) + 4) % 4];
  }
  function puffOf(i, col) { var k = (i & 3) + col, cv = puffT[k], g; if (!cv) { if (Object.keys(puffT).length > 24) puffT = {}; cv = puffT[k] = mkCanvas(200, 110); g = cv.getContext('2d'); g.drawImage(puff(i), 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, 200, 110); } return cv; }
  function dustCol(tm, V) { return mix(mix(V && V.col || '#e0b078', tm.hor, 0.55), tm.stars > 0.6 ? '#7f92c8' : '#fff4dc', tm.stars > 0.6 ? 0.6 : 0.5); }
  // the dust behind a wheel: starts thin at the wheel, grows, rises and is blown away
  function trail(c, x, y, s, dir, len, tm, V, k) {
    var col = dustCol(tm, V), dk = shade(col, -0.28), n = low ? 26 : 64, i; c.save(); for (i = 0; i < n; i++) {
      var u = (hash(i * 3.7) + cur.t * (0.3 + 0.1 * hash(i * 5))) % 1, g = Math.pow(u, 0.7), w = (60 + g * 330) * s, h = (34 + g * 190) * s, a = 0.5 * Math.min(1, u * 14) * Math.pow(1 - u, 1.3) * k; if (a < 0.01) continue;
      c.globalAlpha = a; c.drawImage(puffOf(i, i % 3 ? col : dk), x - dir * u * len * s - w / 2, y - h * (0.62 + 0.28 * hash(i * 9) * g) , w, h); } c.restore();
  }
  // sand that runs over the ground; the nearer, the longer and faster
  function drift(c, W, HY, tm) {
    var V = cur.vis, t = calm() ? 2 : cur.t + 5, col = shade(dustCol(tm, V), 0.08), i, n = low ? 26 : 60, wind = cur.sh.dir === 'left' ? 1 : -1, wx = (cur.sh.weather || run.ep.weather) === 'dust' ? 1.6 : 1; c.save(); c.lineCap = 'round';
    for (i = 0; i < n; i++) { var u = Math.pow(hash(i * 3.7 + 2), 1.4), y = HY + 24 + u * (706 - HY), sp = 40 + u * 330, w = 60 + u * 420 * (0.5 + hash(i)), x = ((hash(i * 9.1) * (W + 900) + wind * t * sp) % (W + 900) + W + 900) % (W + 900) - 450, a = (0.07 + 0.13 * hash(i * 5)) * wx * (0.6 + 0.4 * Math.sin(t * 1.3 + i)); c.strokeStyle = rgba(col, a); c.lineWidth = 1 + u * 5.5; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + w * 0.3, y - 5 - u * 12, x + w * 0.65, y + 6 + u * 9, x + w, y - 3); c.stroke(); }
    for (i = 0; i < (low ? 3 : 7); i++) { var v = hash(i * 4.1), yy = HY + 40 + v * (640 - HY), ww = 520 + v * 700, xx = ((hash(i * 8.3) * (W + 1400) + wind * t * (30 + v * 130)) % (W + 1400) + W + 1400) % (W + 1400) - 1000; c.globalAlpha = 0.13 * wx; c.drawImage(puffOf(i, col), xx, yy - 40, ww, 70 + v * 60); } c.restore();
  }
  // in front of the people: the near ridge; `reveal` starts with it high and lets it sink
  function cloudFront(c, W, pX, z) {
    var e = null, tm = cur.set.tm, cv, x, w, k = 1.25 * z; try { e = RB.paint.art('sets/s_clouds'); } catch (x1) { log(x1); } if (!e || !e.ready || !e.img) return;
    cv = vKeep('cf' + tmKey(tm), function () { var o = mkCanvas(e.w * 0.6, e.h * 0.6), g = o.getContext('2d'); g.drawImage(e.img, 0, 0, o.width, o.height); g.globalCompositeOperation = 'source-atop'; g.fillStyle = rgba(mix(tm.haze, tm.hor, 0.5), 0.35 + 0.4 * clamp(1 - num(tm.land, 1), 0, 1)); g.fillRect(0, 0, o.width, o.height); return o; });
    w = e.w * k; x = -((pX * 110 + 700 + vMotion() * 1.6 + (calm() ? 0 : cur.t * 14)) % w + w) % w; c.save(); c.globalAlpha = 0.94; for (; x < W + 60; x += w) c.drawImage(cv, x, 654 - e.py * k + (view.pt ? 24 : 0), w + 1, e.h * k); c.restore();
  }
  function vistaFront(c, W, pX, pY, z) {
    if (cliffsOf(cur.sh).length) return; if (cur.vis.floor) { if (cur.vis.floor === 'grass') cloudFront(c, W, pX, z); return; } var V = cur.vis, tm = cur.set.tm, go = vMotion(), cv = V.pic && vLayer(V, 'near', tm), dy = 0, e = clamp(cur.t / Math.max(1, cur.dur * 0.7), 0, 1); if (cur.sh.reveal) dy = -430 * (1 - e * e * (3 - 2 * e)); if (V.pic && !cv) return;
    vPut(c, cv || vBuild(V, 'near', W, tm), W, cv ? 2400 : Math.round(W * 1.5), -140 + (view.pt ? 0 : 22), V_NEAR, 2.2, z, pX, pY, go * 2.4, dy); if (dy) { c.fillStyle = sandCol(V, tm, -0.8, 0); c.fillRect(-60, 778 + dy, W + 120, 900); }
  }
  // a small limestone house, painted once per hour; s = 1 is about 75 high
  function cottage(c, x, y, s, tm, V, flip) {
    var cv = vKeep('cot' + V.col + tmKey(tm), function () {
      var k = mkCanvas(420, 300), g = k.getContext('2d'), a = mix(land('#e2c496', tm, 0.3), tm.amb, tm.aa * 0.4), b = shade(a, -0.3), l = tm.land < 0.8 ? '#ffce73' : shade(a, -0.62), i; g.scale(2, 2);
      poly(g, [22, 132, 24, 74, 92, 70, 94, 132], a); poly(g, [92, 70, 126, 78, 128, 132, 94, 132], b); poly(g, [20, 76, 20, 69, 92, 64, 128, 73, 128, 79, 92, 71], shade(a, 0.16)); poly(g, [92, 64, 128, 73, 128, 79, 92, 71], shade(b, 0.1));      // main house
      poly(g, [60, 72, 61, 40, 98, 37, 99, 71], shade(a, 0.05)); poly(g, [98, 37, 116, 42, 117, 76, 99, 71], shade(b, -0.05)); poly(g, [58, 42, 58, 36, 98, 32, 118, 38, 118, 44, 98, 38], shade(a, 0.2));      // upper room
      poly(g, [128, 132, 128, 100, 172, 104, 172, 132], shade(b, 0.12)); poly(g, [126, 101, 128, 96, 174, 101, 174, 106], shade(a, -0.1));      // annexe
      poly(g, [48, 132, 48, 100, 56, 94, 64, 100, 64, 132], l); poly(g, [30, 104, 30, 88, 41, 87, 41, 104], l); poly(g, [74, 104, 74, 87, 85, 86, 85, 104], l); poly(g, [72, 62, 72, 49, 82, 48, 82, 62], l); poly(g, [104, 63, 104, 50, 110, 51, 110, 65], shade(l, -0.25)); line(g, 100, 36, 100, 12, shade(b, -0.3), 1.6); line(g, 92, 17, 108, 15, shade(b, -0.3), 1.2);
      try { repaint(k, { n: 380, len: 17, seed: 5, dir: 0.05, light: 12, hue: 8 }); } catch (e) { log(e); } return k; });
    if (tm.land < 0.8) { c.save(); c.globalCompositeOperation = 'lighter'; sunGlow(c, x - 40 * s * (flip ? -1 : 1), y - 30 * s, 190 * s, '#ffb64e', 0.4); c.restore(); }
    c.save(); c.translate(x, y); c.scale(flip ? -s : s, s); c.fillStyle = 'rgba(24,12,26,.3)'; c.beginPath(); c.ellipse(-12, 1, 100, 7, 0, 0, TAU); c.fill(); c.drawImage(cv, -100, -132, 210, 150); c.restore();
    if (tm.land < 0.8) { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = lg(c, 0, y, 0, y + 70 * s, [0, 'rgba(255,190,96,.3)', 0.6, 'rgba(255,190,96,.1)', 1, 'rgba(255,190,96,0)']); var q = x + (flip ? 44 : -44) * s; c.beginPath(); c.moveTo(q - 9 * s, y); c.lineTo(q + 9 * s, y); c.lineTo(q + 52 * s, y + 70 * s); c.lineTo(q - 70 * s, y + 70 * s); c.closePath(); c.fill(); c.restore(); }
  }
  function wreck(c, x, V, k, flip) {           // an old fishing boat, tilted, its keel in the sand
    var tm = cur.set.tm, y = V.HY + (V.GY - V.HY) * 0.72; c.save(); c.translate(x, y + 5 * k); c.scale(1, 0.13); c.fillStyle = rg(c, 0, 0, 20, 210 * k, [0, 'rgba(40,24,30,.5)', 1, 'rgba(40,24,30,0)']); c.beginPath(); c.arc(0, 0, 210 * k, 0, TAU); c.fill(); c.restore(); c.save(); c.beginPath(); c.rect(x - 400 * k, y - 400 * k, 800 * k, 400 * k + 2); c.clip(); c.translate(x, y + 40 * k); c.rotate(flip ? 0.2 : -0.2); c.scale(flip ? -1 : 1, 1); if (!obDraw(c, 'sets/hb_boat', k, tm, 0.3)) { c.scale(1.5 * k, 1.5 * k); c.translate(0, -30); drawProp(c, 'boat', 0.4, {}); } c.restore();
    c.fillStyle = sandCol(V, tm, 0.1, 0.1); c.beginPath(); c.moveTo(x - 170 * k, y + 8 * k); c.quadraticCurveTo(x - 90 * k, y - 20 * k, x - 10 * k, y - 5 * k); c.quadraticCurveTo(x + 80 * k, y - 14 * k, x + 170 * k, y + 8 * k); c.closePath(); c.fill();
  }
  // a light in the distance: a house with a lit window, standing on the sand
  function farLight(c, x, y) { var V = cur.vis, yy = clamp(y, V.HY + 20, Math.max(V.HY + 20, V.GY + 30)), s = 0.32 + 0.62 * clamp((yy - V.HY) / 270, 0, 1); cottage(c, x, yy, s, cur.set.tm, V, x > view.W * 0.5); }
  function convoy(c, W, y, q, tm) {
    if (typeof q !== 'object') q = {}; var n = num(q.n, 5), u = clamp(cur.t / cur.dur, 0, 1), x = W / 2 + lerp(num(q.from, 0.9), num(q.to, 0.6), u) * W / 2, dir = num(q.to, 0.6) < num(q.from, 0.9) ? -1 : 1, i, col = mix(mix('#1c1218', tm.haze, 0.22), tm.amb, tm.aa * 0.4), s = num(q.s, 1), dc = dustCol(tm, cur.vis);
    c.save(); for (i = 0; i < 46; i++) { var v = i / 46; c.globalAlpha = 0.75 * (1 - v) + 0.06; c.drawImage(puffOf(i, dc), x - dir * (v * 620 + n * 20) * s - 60 * s, y - (18 + v * 46 + Math.sin(i * 3 + cur.t * 0.6) * 4) * s, (90 + v * 150) * s, (22 + v * 54) * s); } c.restore();
    for (i = 0; i < n; i++) { var X = x - dir * i * (44 + hash(i) * 16) * s, b = Math.sin(cur.t * 9 + i * 2) * 0.7, m = hash(i * 3) * 5, f = 22 + hash(i) * 6; c.save(); c.translate(X, y + b); c.scale(dir * s, s); poly(c, [-15, 0, -16, -8, -7, -9 - m, 3, -10 - m, 7, -7, 15, -6, 15, 0], col); rect(c, -12, -f, 1.6, 14, col); poly(c, [-11, -f, -26, 3 - f, -11, 7 - f], col); disc(c, -9, 1, 4.4, col); disc(c, 9, 1, 4.4, col); c.restore(); }
  }
  // long shadow on the sand, away from the sun
  function longShadow(c, x, y, h, w) {
    var tm = cur.set.tm, sx = tm.sun ? view.W * sunU(tm) : x + 200, lowS = tm.sun && tm.sun[1] > 0.4, L = h * (lowS ? 2.6 : 0.9), dx = clamp((x - sx) / 520, -1, 1) * L, dy = L * 0.3; c.save(); c.fillStyle = lg(c, x, y, x + dx, y + dy, [0, 'rgba(24,12,26,.52)', 0.5, 'rgba(24,12,26,.3)', 1, 'rgba(24,12,26,0)']); c.beginPath(); c.moveTo(x - w * 0.5, y); c.quadraticCurveTo(x + dx * 0.5 - w * 0.55, y + dy * 0.5, x + dx - w * 0.3, y + dy); c.lineTo(x + dx + w * 0.3, y + dy); c.quadraticCurveTo(x + dx * 0.5 + w * 0.55, y + dy * 0.5, x + w * 0.5, y); c.closePath(); c.fill(); c.restore();
  }
  // the rider on the bike of the game: shot field `ride`
  function rideAt() {
    var r = rideOf(cur.sh); if (!r) return null; var z = cur.cam.size, u = clamp(cur.t / cur.dur, 0, 1), s = { ews: 0.25, ws: 0.62, fs: 1.75, mws: 2, ms: 2.3 }[z] || 0.62, a = r.from != null ? r.from : num(r.x, 0), b = r.to != null ? r.to : a, x = px(lerp(a, b, u)), dir = r.on || (r.dir === 'left' || b < a ? -1 : 1), y = cur.vis ? cur.vis.GY : gyOf(), mv = !r.still, lk = linkNow(); if (cur.room) s *= cur.room.k; s *= num(r.s, 1); if (lk && lk.l.prop === 'bike') { var tl = lk.l.whole ? 260 : (TALL.bike || 100), ls = lk.l.s * H / tl; x = lerp(x, lk.l.x * view.W, lk.w); y = lerp(y, lk.l.y * H + tl / 2 * ls, lk.w); s = lerp(s, ls, lk.w); }
    return { x: x, y: y + (mv ? Math.sin(cur.t * 5.3) * 2.2 * s : 0), s: s, dir: dir, mv: mv, k: num(r.dust, 1), light: r.light };
  }
  function drawRide(c, g) {                    // shadow and dust on the picture, bike and rider on the canvas of the people (same light)
    var R = rideAt(), tm; if (!R) return; tm = cur.set.tm; if (!cur.set.inside && !(cur.vis && cur.vis.inside)) longShadow(c, R.x, R.y - 1, 190 * R.s, 150 * R.s); oval(c, R.x, R.y + 1, 104 * R.s, 7 * R.s, 'rgba(20,10,14,.45)');
    if (R.mv && cur.sh.type !== 'wide' && !cur.set.inside) rush(c, view.W, R.y, R.dir, 1); if (R.mv) trail(c, R.x - R.dir * 70 * R.s, R.y + 5 * R.s, R.s * (cur.cam.size === 'ews' ? 1.5 : 1), R.dir, cur.cam.size === 'ews' ? 1000 : 760, tm, cur.vis, R.k * (cur.vis && cur.vis.floor ? 0.25 : 1));
    var nt = R.light === 0 || R.light === false ? false : tm.land < 0.56 && !tm.mono || R.light; if (nt) { c.save(); c.translate(R.x, R.y); c.scale(R.s * R.dir, R.s); beam(c, 92, -112, 1.3); c.restore(); c.save(); c.globalCompositeOperation = 'screen'; c.save(); c.translate(R.x + R.dir * 250 * R.s, R.y + 8 * R.s); c.scale(1, 0.2); sunGlow(c, 0, 0, 640 * R.s, '#ffdfa8', 1); sunGlow(c, -60 * R.s, 0, 300 * R.s, '#fff0cc', 0.8); c.restore(); sunGlow(c, R.x, R.y - 70 * R.s, 420 * R.s, tm.stars > 0.6 ? '#8fb0ff' : tm.hor, 0.3); c.restore(); }
    g.save(); g.translate(R.x, R.y); g.scale(R.s * R.dir, R.s); PROPS.bike(g, cur.t + 0.4, { rider: true, spin: R.mv ? cur.t * 11 : 0.4, frozen: !!cur.sh.frozen, light: nt ? 'lamp' : 0 }); g.restore();
  }
  // the ground rushes past under a close bike
  function rush(c, W, gy, dir, k) {
    if (calm()) return; var tm = cur.set.tm, col = dustCol(tm, cur.vis), dk = shade(col, -0.6), i, t = cur.t; c.save(); c.lineCap = 'round'; for (i = 0; i < (low ? 24 : 54); i++) { var v = hash(i * 3.3), y = gy + 6 + v * (740 - gy), sp = (900 + v * 2600) * k, w = (120 + v * 520), x = ((hash(i * 7.7) * (W + 1200) - dir * t * sp) % (W + 1200) + W + 1200) % (W + 1200) - 600; c.strokeStyle = rgba(i % 3 ? dk : col, 0.1 + 0.16 * hash(i)); c.lineWidth = 2 + v * 9; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke(); } c.restore();
  }
  // =================================================================== the painted places of the ride (js/render-places.js) as far land of the films: the film ends where the ride begins
  var placeC = null, NOWHERE = { chiesa: 1, serra: 1, officina: 1, cucina: 1, cafe: 1, nero: 1 };
  function placeDef() { var id = String(run.id || '').replace('r_', ''), d = run.def; if (!d && RB.levels && RB.levels.get) try { d = RB.levels.get(id); } catch (e) { log(e); } return d && RB.renderPlaces && RB.renderPlaces.has(d.id) ? d : null; }
  function placeIds() { var d = placeDef(); try { return d ? RB.renderPlaces.pictures(d) : []; } catch (e) { log(e); return []; } }
  var SET_PLACE = { cave: 'grotta_blu', mine: 'galleria_mdina', hypogeum: 'ipogeo_superiore', cielo: 'cielo_1940' };
  function setPlace(set) { var id = SET_PLACE[set], d = null; try { d = id && RB.renderPlaces && RB.renderPlaces.has(id) && RB.levels && RB.levels.get(id); } catch (e) { log(e); } return d || null; }
  function setPlaceIds(sets) { var l = []; sets.forEach(function (s) { var d = setPlace(s); if (d) try { l = l.concat(RB.renderPlaces.pictures(d)); } catch (e) { log(e); } }); return l; }
  function landOf(sh) { var d = null; try { d = sh.land && RB.renderPlaces && RB.renderPlaces.has(sh.land) && RB.levels && RB.levels.get(sh.land); } catch (e) { log(e); } return d || null; }      // land: 'level' = the painted place of any level
  function placeOf(sh) { var set = sh.set || run.ep.set, d = landOf(sh); if (d) try { return RB.renderPlaces.ready(d) ? d : null; } catch (e) { log(e); return null; } if (sh.place === 0 || NOWHERE[set]) return null; d = sh.set && sh.set !== run.ep.set ? setPlace(set) : placeDef() || setPlace(set); try { return d && RB.renderPlaces.ready(d) && !(OUTSIDE[set] && roomy(d)) ? d : null; } catch (e) { log(e); return null; } }
  function roomy(d) { return /^sets\/r_/.test(String(RB.renderPlaces.pictures(d)[0])); }
  // a room stands on stone slabs, a cave on wet rock, the ship on steel plates, a flying island on grass
  function floorOf(d) { var p = String(RB.renderPlaces.pictures(d)[0]).replace('sets/', ''), id = d.id; if (/^arca_|^cuore_arca/.test(id)) return 'steel'; if (/^r_/.test(p)) return /grott|lake|windows|bones|mother/.test(p) ? 'rock' : 'slab'; return d.world === 3 ? 'grass' : null; }
  function drawFloor(g, PW, hh, V, tm) {       // 1260 high, horizon at y 540
    var k = V.floor, y0 = 540 + Math.max(16, (V.GY - V.HY) * 0.3), a = sandCol(V, tm, 0.02, 0.06), b = sandCol(V, tm, -0.5, 0), i, j, x, y, w, u, y1, y2, vx = PW / 2, vy = 330, sd = V.seed;
    if (k === 'grass') {                       // the back of a floating rock: an uneven edge, tufts, stones
      g.fillStyle = lg(g, 0, y0 - 20, 0, 960, [0, sandCol(V, tm, 0.3, 0.2), 0.3, a, 0.7, sandCol(V, tm, -0.25, 0), 1, b]); g.beginPath(); g.moveTo(0, hh); for (i = 0; i <= 90; i++) g.lineTo(PW * i / 90, y0 + Math.sin(i * 0.21 + sd) * 10 + Math.sin(i * 0.07 + sd) * 12 + hash(i + sd) * 5); g.lineTo(PW, hh); g.closePath(); g.fill();
      for (i = 0; i < 90; i++) { u = i / 90; y = y0 + 14 + Math.pow(u, 1.5) * 300; x = hash(i * 4.3 + sd) * PW; w = 30 + u * 170 * (0.5 + hash(i)); j = 4 + u * 20; var gr = i % 5 > 1; g.fillStyle = rgba(gr ? mix(sandCol(V, tm, -0.1, 0), land('#6f8040', tm, 0), 0.55) : shade(land('#a99878', tm, 0.05), (hash(i * 3) - 0.6) * 0.4), gr ? 0.5 : 0.8); poly(g, [x - w, y, x - w * 0.5, y - j * 0.8, x + w * 0.2, y - j, x + w, y - j * 0.2, x + w * 0.5, y + j * 0.7, x - w * 0.6, y + j * 0.6], g.fillStyle); }
      for (i = 0; i < 260; i++) { u = Math.pow(hash(i * 2.3 + sd), 1.4); y = y0 + 10 + u * 300; x = hash(i * 7.9 + sd) * PW; w = 5 + u * 20; g.strokeStyle = rgba(i % 2 ? shade(land('#5f6c34', tm, 0), -0.2) : land('#a8a55c', tm, 0), 0.75); g.lineWidth = 1 + u * 2.6; for (j = -1; j < 2; j++) { g.beginPath(); g.moveTo(x + j * 2, y); g.quadraticCurveTo(x + j * w * 0.3, y - w * 0.6, x + j * w * 0.7, y - w); g.stroke(); } } return;
    }
    g.fillStyle = lg(g, 0, y0, 0, 960, [0, sandCol(V, tm, -0.46, 0), 0.12, sandCol(V, tm, -0.1, 0), 0.4, a, 1, b]); g.fillRect(0, y0, PW, hh); g.lineJoin = 'round';
    if (k === 'rock') {                        // broad wet plates, no pattern
      for (i = 0; i < 150; i++) { u = i / 150; y = y0 + 6 + Math.pow(u, 1.5) * 470; x = hash(i * 4.7 + sd) * PW; w = 60 + u * 300 * (0.6 + hash(i)); j = 5 + u * 26; g.fillStyle = rgba(sandCol(V, tm, (hash(i * 3) - 0.62) * 0.5 - u * 0.2, 0), 0.85); g.beginPath(); g.moveTo(x - w, y); g.lineTo(x - w * 0.5, y - j * (0.6 + hash(i * 5))); g.lineTo(x + w * 0.3, y - j * (0.7 + hash(i * 9) * 0.6)); g.lineTo(x + w, y - j * 0.1); g.lineTo(x + w * 0.4, y + j); g.lineTo(x - w * 0.6, y + j * 0.9); g.closePath(); g.fill(); g.strokeStyle = rgba(sandCol(V, tm, 0.36, 0.1), 0.3); g.lineWidth = 1 + u * 2.4; g.beginPath(); g.moveTo(x - w * 0.5, y - j * (0.6 + hash(i * 5))); g.lineTo(x + w * 0.3, y - j * (0.7 + hash(i * 9) * 0.6)); g.stroke(); }
      for (i = 0; i < 14; i++) { u = hash(i * 2.7 + sd); y = y0 + 30 + u * 250; x = hash(i * 6.1 + sd) * PW; w = 70 + u * 200; g.fillStyle = lg(g, 0, y - w * 0.1, 0, y + w * 0.1, [0, rgba(tm.hor, 0.3), 1, rgba(tm.mid, 0.1)]); g.beginPath(); g.ellipse(x, y, w, w * 0.1, 0, 0, TAU); g.fill(); } return;
    }
    var row = k === 'steel' ? 1.5 : 1.36, h = k === 'steel' ? 20 : 13, step = k === 'steel' ? 330 : 190; for (y1 = y0, j = 0; y1 < hh; j++) {     // rows of slabs that run to one point
      y2 = y1 + h; var s1 = (y1 - vy) / (y0 - vy), s2 = (y2 - vy) / (y0 - vy), n = Math.ceil(PW / 2 / (step * s1)) + 2, off = k === 'steel' ? 0 : (j % 2) * 0.5; for (i = -n; i <= n; i++) {
        var A = (i + off) * step, B = A + step, q = hash(i * 7.3 + j * 3.1 + sd), dk = clamp((y1 - y0) / 420, 0, 1); poly(g, [vx + A * s1, y1, vx + B * s1, y1, vx + B * s2, y2, vx + A * s2, y2], sandCol(V, tm, 0.1 + (q - 0.5) * (k === 'steel' ? 0.26 : 0.44) - dk * 0.3 - (y1 - y0 < 30 ? 0.16 : 0), 0));
        g.strokeStyle = rgba(sandCol(V, tm, -0.75, 0), 0.85); g.lineWidth = 1.4 + dk * 4.5; g.beginPath(); g.moveTo(vx + A * s1, y1); g.lineTo(vx + A * s2, y2); g.lineTo(vx + B * s2, y2); g.stroke(); g.strokeStyle = rgba(sandCol(V, tm, 0.3, 0), 0.32); g.lineWidth = 0.8 + dk * 2; g.beginPath(); g.moveTo(vx + A * s1 + 3, y1 + 1.4 + dk * 2); g.lineTo(vx + B * s1 - 3, y1 + 1.4 + dk * 2); g.stroke();
        if (k === 'steel') for (var e = 0; e < 5; e++) { x = vx + (A + step * (e + 0.5) / 5) * s2; disc(g, x, y2 - h * 0.2, 1.2 + dk * 3, sandCol(V, tm, 0.2, 0)); }
      } y1 = y2; h *= row; }
  }
  function placeStrips(d, tm, V) {             // { far: {cv, w, h, line}, mid, open }; sizes in units of the picture
    var q = low ? 0.7 : 1.15, key = d.id + tmKey(tm) + q, o, i; if (placeC && placeC.key === key) return placeC; placeFree();
    try { o = RB.renderPlaces.build(d, { W: 1600 * q, H: 720 * q, hz: 440 * q, band: 0, P: { skyBottom: mix(tm.haze, tm.hor, 0.5), sun: tm.sun ? tm.sun[3] : '#fff0d8', ground: V.col }, under: !tm.sun && tm.land < 0.6 && !tm.clouds, night: tm.stars > 0.6, storm: tm.clouds === 2, mk: mkCanvas, c2d: function (cv) { return cv.getContext('2d'); }, free: function (cv) { cv.width = cv.height = 1; }, rgba: rgba, mix: mix, shade: shade }); } catch (e) { log(e); }
    if (!o || !o.layers || !o.layers[0]) return null; placeC = { key: key, L: o.layers.map(function (l) { return { cv: l.cv, w: l.w / q, h: l.h / q, line: l.byPx / q, fires: l.fires, q: q, below: l.below }; }) }; return placeC;
  }
  function placeFree() { if (placeC) { placeC.L.forEach(function (l) { l.cv.width = l.cv.height = 1; }); placeC = null; } }
  // the strips have no seam: laid side by side; at = the place of the strip that stands in the middle of the picture
  function strip(c, W, L, at, y, k, shift) { var w = L.w * k, x = W / 2 - at * k - shift; x = ((x % w) + w) % w - w; for (; x < W + 60; x += w) if (x + w > -60) c.drawImage(L.cv, x, y - L.line * k, w + 1, L.h * k); }

  // =================================================================== one colour for a whole picture (`mono`) and the colossal stone figures (`titans`)
  var MONO = {
    orange: { top: '#8f3f14', mid: '#c4651f', hor: '#eb9c4a', haze: '#d9853a', amb: '#c9692a', land: 0.74, sc: '#ffdca6' }, grey: { top: '#59636a', mid: '#848d90', hor: '#b7bdbb', haze: '#a1a9aa', amb: '#78868c', land: 0.7, sc: '#eef0ea' },
    teal: { top: '#0b2b33', mid: '#1a505c', hor: '#3f858c', haze: '#2c6a73', amb: '#1b5862', land: 0.5, sc: '#bfe6e2' }, red: { top: '#470d0e', mid: '#852019', hor: '#c84e36', haze: '#9f3526', amb: '#87281f', land: 0.6, sc: '#ffc0a0' },
    gold: { top: '#7f5120', mid: '#bd8a38', hor: '#efc682', haze: '#d6a45c', amb: '#bf8a42', land: 0.8, sc: '#fff0c4' } };
  function monoOf(sh) { return MONO[sh.mono] || null; }
  function monoSet(S, m, k) { var o = {}, t = {}, i; for (i in S) o[i] = S[i]; for (i in S.tm) t[i] = S.tm[i]; t.top = m.top; t.mid = m.mid; t.hor = m.hor; t.haze = m.haze; t.amb = m.amb; t.aa = 0.46; t.rim = m.sc; t.land = m.land; t.stars = 0; t.clouds = 0; t.lamps = 0; t.sun = [0.5, 0.5, 40, m.sc]; t.mono = k; o.tm = t; return o; }
  function monoOver(c, W) {                    // hue of everything becomes one, the steps of brightness stay
    var m = monoOf(cur.sh), i; if (!m) return; c.save(); c.globalCompositeOperation = 'color'; c.fillStyle = m.mid; c.fillRect(-90, -90, W + 180, H + 180); c.globalCompositeOperation = 'soft-light'; c.globalAlpha = 0.5; c.fillStyle = m.hor; c.fillRect(-90, -90, W + 180, H + 180); c.restore();
    if (!cur.vis || cur.vis.inside && !cur.vis.pic) {          // light of moving water on the walls
      var t = calm() ? 3 : cur.t + 3; c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; for (i = 0; i < 16; i++) { var x = W * (hash(i * 3.1) * 1.2 - 0.1) + Math.sin(t * 0.33 + i * 1.7) * 90, y = 90 + hash(i * 5.3) * 330 + Math.sin(t * 0.27 + i * 2.3) * 26, w = 120 + hash(i * 7) * 220; c.strokeStyle = rgba(m.sc, 0.05 + 0.05 * Math.sin(t * 0.5 + i)); c.lineWidth = 10 + hash(i) * 20; c.beginPath(); c.moveTo(x - w, y + 14); c.bezierCurveTo(x - w * 0.4, y - 26, x + w * 0.3, y + 30, x + w, y - 8); c.stroke(); } c.restore(); }
  }
  // far towers with rows of dim windows, for the rain in the year 3000
  function litRows(c, W, HY, tm, pX) {
    var i, j, k, x, w, h, dusky = tm.mono || tm.stars > 0.3, a = tm.mono ? mix(tm.haze, tm.top, 0.42) : dusky ? mix(mix(tm.haze, tm.top, 0.6), '#05070f', 0.42) : mix(tm.haze, tm.top, 0.42); for (i = 0; i < 22; i++) { w = 46 + hash(i * 3) * 70; h = 120 + hash(i * 5.1) * 300; x = (i / 21 * 1.16 - 0.08) * W - pX * (6 + 10 * hash(i)); var d = 0.25 + hash(i * 9) * 0.5; c.fillStyle = lg(c, 0, HY - h, 0, HY + 20, [0, rgba(a, dusky && !tm.mono ? 0.94 : 0.75 * d + 0.2), 1, rgba(dusky && !tm.mono ? a : tm.haze, dusky && !tm.mono ? 0.8 : 0.1)]); c.fillRect(x, HY - h, w, h + 30); if (!dusky) continue;
      for (j = 0; j < h / 17 - 2; j++) for (k = 0; k < w / 12 - 1; k++) if (hash(i * 31 + j * 7 + k * 3) > 0.62) { c.fillStyle = rgba(tm.mono ? tm.sun[3] : ['#ffd28a', '#ffd28a', '#7fe0ea', '#ff9ac4'][i % 4], (tm.mono ? 0.16 : 0.4) * (1 + 2 * hash(i + j * 3 + k)) * d * (1 - j / (h / 15))); c.fillRect(x + 6 + k * 12, HY - h + 12 + j * 17, 5.5, 8); } }
  }
  var TITAN = {                                // 700 x 700, the sand line at y 660; a = stone, b = shadow, l = light
    head: function (g, a, b, l) {
      poly(g, [90, 700, 120, 600, 214, 560, 236, 500, 470, 500, 492, 562, 590, 606, 626, 700], a); poly(g, [360, 510, 470, 500, 492, 562, 590, 606, 626, 700, 380, 700], b);      // shoulders, neck
      poly(g, [214, 540, 176, 430, 168, 270, 190, 160, 250, 84, 352, 52, 446, 78, 512, 156, 534, 270, 526, 424, 486, 536, 410, 604, 350, 616, 290, 604], a);
      poly(g, [420, 66, 446, 78, 512, 156, 534, 270, 526, 424, 486, 536, 410, 604, 380, 612, 440, 500, 420, 430, 452, 330, 420, 200], b); poly(g, [366, 54, 420, 66, 420, 200, 452, 330, 420, 430, 440, 500, 380, 612, 352, 616, 372, 470, 356, 420, 392, 300, 372, 220], mix(a, b, 0.5));
      poly(g, [186, 206, 214, 126, 280, 74, 352, 56, 356, 120, 270, 140, 222, 208], l);
      for (var i = 0; i < 7; i++) { g.strokeStyle = i > 3 ? shade(b, -0.25) : shade(a, -0.28); g.lineWidth = 9; g.beginPath(); g.arc(206 + i * 48, 116 + Math.abs(i - 3) * 20, 21, 0.4, 5.4); g.stroke(); }      // coiled hair as on the temple figures
      poly(g, [206, 268, 262, 240, 326, 262, 322, 282, 262, 264, 212, 288], shade(a, -0.24)); poly(g, [398, 262, 456, 242, 506, 270, 502, 288, 456, 264, 402, 282], shade(b, -0.3));      // brows
      poly(g, [216, 316, 262, 290, 320, 314, 316, 338, 262, 348, 222, 336], shade(a, 0.1)); poly(g, [220, 334, 262, 347, 318, 337, 314, 350, 262, 360, 226, 348], shade(a, -0.5)); poly(g, [400, 314, 456, 292, 500, 316, 494, 338, 456, 348, 404, 338], shade(b, 0.1)); poly(g, [404, 337, 456, 347, 494, 337, 490, 350, 456, 360, 408, 350], shade(b, -0.45));      // heavy half-closed lids
      poly(g, [340, 270, 372, 268, 398, 436, 372, 456, 326, 448, 318, 430], shade(a, 0.08)); poly(g, [372, 268, 398, 436, 372, 456, 360, 450], shade(b, -0.2)); poly(g, [294, 508, 332, 494, 358, 502, 384, 494, 424, 508, 384, 530, 330, 530], shade(a, -0.3)); poly(g, [294, 508, 358, 512, 424, 508, 358, 517], shade(a, -0.55)); poly(g, [140, 300, 172, 280, 178, 420, 150, 400], shade(a, -0.15));
      g.strokeStyle = shade(b, -0.35); g.lineWidth = 6; g.beginPath(); g.moveTo(470, 120); g.lineTo(448, 210); g.lineTo(480, 268); g.lineTo(462, 380); g.stroke(); poly(g, [168, 420, 150, 470, 204, 540, 214, 520], b); },
    watch: function (g, a, b, l) { TITAN.figure(g, a, b, l); },
    figure: function (g, a, b, l) {
      function e(x, y, rx, ry, c1, r) { g.fillStyle = c1; g.beginPath(); g.ellipse(x, y, rx, ry, r || 0, 0, TAU); g.fill(); }
      e(262, 600, 120, 90, a); e(450, 600, 116, 92, b); for (var i = 0; i < 12; i++) poly(g, [180 + i * 30, 470, 206 + i * 30, 470, 216 + i * 32, 612, 176 + i * 32, 616], i > 5 ? (i % 2 ? b : shade(b, 0.12)) : (i % 2 ? a : shade(a, 0.14)));
      e(356, 430, 212, 118, a); e(430, 446, 150, 104, b, 0.1); e(352, 288, 142, 118, a); e(412, 300, 90, 104, b); e(292, 300, 66, 58, l); e(406, 306, 60, 54, shade(b, 0.14)); e(196, 330, 50, 112, a, 0.5); e(512, 336, 48, 112, b, -0.5); e(270, 404, 90, 30, l, 0.16); e(436, 408, 84, 28, shade(b, 0.16), -0.16);
      poly(g, [312, 184, 330, 158, 356, 170, 380, 152, 404, 186, 400, 214, 314, 214], shade(a, -0.3)); g.strokeStyle = shade(b, -0.35); g.lineWidth = 7; g.beginPath(); g.moveTo(180, 470); g.quadraticCurveTo(356, 520, 536, 468); g.stroke(); },
    hand: function (g, a, b, l) {
      poly(g, [226, 700, 214, 560, 190, 440, 210, 356, 300, 330, 440, 336, 506, 380, 500, 500, 470, 590, 466, 700], a); poly(g, [380, 336, 440, 336, 506, 380, 500, 500, 470, 590, 466, 700, 372, 700, 400, 520], b);
      [[214, 372, 66, 250, -0.1], [288, 344, 66, 300, -0.03], [362, 342, 64, 290, 0.05], [434, 364, 58, 226, 0.14]].forEach(function (f, i) { g.save(); g.translate(f[0] + f[2] / 2, f[1] + 20); g.rotate(f[4]); poly(g, [-f[2] / 2, 0, -f[2] / 2 + 3, -f[3] * 0.86, -f[2] * 0.24, -f[3], f[2] * 0.26, -f[3], f[2] / 2 - 2, -f[3] * 0.84, f[2] / 2, 0], a); poly(g, [f[2] * 0.12, 0, f[2] * 0.1, -f[3], f[2] * 0.26, -f[3], f[2] / 2 - 2, -f[3] * 0.84, f[2] / 2, 0], b); line(g, -f[2] / 2, -f[3] * 0.36, f[2] / 2, -f[3] * 0.34, shade(b, -0.2), 5); line(g, -f[2] / 2, -f[3] * 0.64, f[2] / 2, -f[3] * 0.62, shade(b, -0.2), 5); g.restore(); });
      poly(g, [200, 560, 150, 470, 92, 392, 104, 346, 150, 356, 214, 430, 250, 500], a); poly(g, [104, 346, 150, 356, 214, 430, 206, 446, 140, 384], l); g.strokeStyle = shade(b, -0.25); g.lineWidth = 7; g.beginPath(); g.moveTo(246, 420); g.quadraticCurveTo(350, 470, 470, 430); g.moveTo(262, 560); g.quadraticCurveTo(300, 470, 260, 396); g.stroke(); },
    arch: function (g, a, b, l) {
      poly(g, [70, 700, 86, 260, 100, 170, 210, 158, 222, 260, 230, 700], a); poly(g, [166, 162, 210, 158, 222, 260, 230, 700, 176, 700], b); poly(g, [500, 700, 508, 330, 520, 250, 616, 262, 628, 700], a); poly(g, [580, 258, 616, 262, 628, 700, 586, 700], b);
      poly(g, [84, 196, 100, 128, 160, 74, 262, 44, 372, 52, 402, 88, 376, 122, 402, 150, 352, 166, 300, 150, 246, 164, 212, 206], a); poly(g, [212, 206, 246, 164, 300, 150, 352, 166, 402, 150, 396, 176, 340, 192, 290, 176, 250, 196, 222, 260], b); poly(g, [104, 128, 160, 74, 262, 44, 372, 52, 366, 66, 262, 62, 170, 92, 116, 144], l); poly(g, [520, 250, 540, 216, 566, 232, 590, 206, 616, 262], shade(a, 0.06));
      for (var i = 0; i < 8; i++) { line(g, 78, 260 + i * 56, 226, 256 + i * 56, shade(b, -0.12), 5); if (i > 1) line(g, 504, 250 + i * 56, 626, 254 + i * 56, shade(b, -0.12), 5); } poly(g, [300, 700, 318, 640, 390, 622, 430, 700], b); }
  };
  function titans(c, W, HY, z, pX, go) {
    var tm = cur.set.tm, V = cur.vis; [].concat(cur.sh.titans).forEach(function (q, i) {
      if (!q || !TITAN[q.id]) return; var wa = null; if (/^(head|figure|watch)$/.test(q.id) && RB.artIndex && RB.artIndex['sets/h_watch'] && RB.paint) try { wa = RB.paint.art('sets/h_watch'); } catch (e0) { log(e0); } if (wa && !(wa.ready && wa.img)) wa = null; var hz = clamp(num(q.haze, 0.55), 0, 1), s = num(q.s, 1), k = 0.8 * H * s / 610 * (1 + (z - 1) * 0.45), x = px(num(q.x, 0)) - pX * 90 * (0.16 + s * 0.1) - go * 0.07, cv = vKeep('ti' + (wa ? 'W' : q.id) + hz + tmKey(tm) + V.col, function () {
        if (wa) { var ow = mkCanvas(wa.w, wa.h), h = ow.getContext('2d'), hc = mix(tm.haze, tm.hor, 0.5); h.drawImage(wa.img, 0, 0, wa.w, wa.h); h.globalCompositeOperation = 'source-atop'; h.fillStyle = rgba(tm.amb, tm.aa * 0.8); h.fillRect(0, 0, wa.w, wa.h); h.fillStyle = lg(h, 0, 0, 0, wa.h, [0, rgba(hc, hz * 0.72), 0.45, rgba(hc, hz * 0.86), 0.85, rgba(hc, 0.97), 1, rgba(hc, 1)]); h.fillRect(0, 0, wa.w, wa.h); return ow; }
        var o = mkCanvas(700, 700), g = o.getContext('2d'), a = mix(land(V.inside ? '#a08e78' : '#c8a880', tm, 0.1), tm.amb, tm.aa * 0.7); TITAN[q.id](g, a, shade(a, -0.42), shade(a, 0.2)); try { repaint(o, { n: 1500, len: 40, seed: 7 + i, dir: 0.5, light: 12, hue: 5 }); } catch (e) { log(e); }
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = lg(g, 0, 40, 0, 660, [0, rgba(mix(tm.haze, tm.hor, 0.4), hz * 0.8), 0.6, rgba(mix(tm.haze, tm.hor, 0.5), Math.min(0.94, hz * 0.95 + 0.1)), 1, rgba(mix(tm.haze, tm.hor, 0.55), Math.min(0.98, hz + 0.24))]); g.fillRect(0, 0, 700, 700); return o; });
      c.save(); c.translate(x, HY + 34); c.scale(q.flip ? -k : k, k); c.imageSmoothingEnabled = true; if (wa) { var fw = Math.min(0.6, (HY - 26) / (1080 * k) * Math.max(1, s)); c.scale(fw, fw); c.drawImage(cv, -wa.px, -wa.py + 30); } else c.drawImage(cv, -350, -660); c.restore(); });
  }
  // rock walls with a flat top that break off at x; the ground between them is missing, only haze far below
  function cliffsOf(sh) { return [].concat(sh.titans || []).filter(function (q) { return q && q.id === 'cliff'; }); }
  function cliffs(c, W, V, tm, z, pX) {
    c.fillStyle = lg(c, 0, V.HY - 20, 0, 760, [0, rgba(mix(tm.haze, tm.hor, 0.5), 0), 0.12, mix(tm.haze, tm.hor, 0.4), 0.55, tm.haze, 1, mix(tm.haze, tm.top, 0.7)]); c.fillRect(-90, V.HY - 20, W + 180, 860);
    cliffsOf(cur.sh).slice().sort(function (a, b) { return num(a.s, 1) - num(b.s, 1); }).forEach(function (q, i) {
      var big = Math.max.apply(null, cliffsOf(cur.sh).map(function (o) { return num(o.s, 1); })), s = clamp(num(q.s, 1), 0.1, 1.4), hz = clamp(num(q.haze, 0.3), 0, 1), top = lerp(V.HY - 4, V.GY - 6, Math.pow(Math.min(1, s / big), 1.6)), x = px(num(q.x, 0)) - pX * 60 * s, a = mix(sandCol(V, tm, -0.02, 0.05), mix(tm.haze, tm.hor, 0.4), hz), b = shade(a, -0.4 * (1 - hz * 0.7)), cv = vKeep('cl' + q.id + s + hz + V.col + tmKey(tm), function () {
        var o = mkCanvas(1400, 560), g = o.getContext('2d'), j, p; p = [0, 12, 700, 8, 1300, 6, 1392, 10, 1384, 60, 1396, 130, 1376, 220, 1388, 330, 1362, 460, 1370, 560, 0, 560]; poly(g, p, b); poly(g, [0, 10, 1300, 5, 1392, 10, 1388, 24, 1290, 30, 900, 24, 400, 34, 0, 26], shade(a, 0.14));
        for (j = 0; j < 46; j++) { var X = hash(j * 3.1) * 1360, w = 14 + hash(j) * 46, h = 120 + hash(j * 7) * 400; poly(g, [X, 28 + hash(j * 5) * 30, X + w, 26, X + w * 0.8, 26 + h, X + w * 0.2, 40 + h * 0.8], rgba(j % 2 ? a : shade(b, -0.2), 0.42)); } try { repaint(o, { n: 1500, len: 44, seed: 11 + i, dir: 1.45, light: 10, hue: 6 }); } catch (e) { log(e); }
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = lg(g, 0, 40, 0, 560, [0, rgba(tm.haze, hz * 0.3), 0.5, rgba(tm.haze, 0.45 + hz * 0.4), 1, rgba(mix(tm.haze, tm.top, 0.5), 0.98)]); g.fillRect(0, 0, 1400, 560); return o; });
      var k = Math.max(0.5, s) * z; c.save(); c.translate(x, 330 + (top - 330) * z); c.scale(q.flip ? -k : k, k); c.drawImage(cv, -1392, -8); if (x > 1392 * k || q.flip && x + 1392 * k < W) c.drawImage(cv, -2780, -8); c.restore(); });
    c.fillStyle = lg(c, 0, 600, 0, 760, [0, rgba(mix(tm.haze, tm.top, 0.5), 0), 1, rgba(mix(tm.haze, tm.top, 0.7), 0.8)]); c.fillRect(-90, 600, W + 180, 200);
  }

  // =================================================================== the stage: shot → people, props, camera
  var PMX = 72, PMY = 40;                      // the canvas of the people is larger than the picture: the camera moves it a little, and its edge must never be seen
  var dom = null, cur = null, run = null, raf = 0, lastT = 0, low = false, slowN = 0, people = null, rimCv = null, nearCv = null, nearUp = null, grain = null;
  var view = { cw: 0, ch: 0, k: 1, W: 1280, sh: 0, dpr: 1, pt: false };
  var TONE_SCORE = { funny: 'comic', warm: 'home', eerie: 'mystery', sad: 'grief', triumph: 'triumph', tense: 'dread' };
  var TONE_TINT = { funny: ['#ffd27a', 0.05], warm: ['#ffb45a', 0.08], eerie: ['#3a7a78', 0.13], sad: ['#3a5080', 0.15], triumph: ['#ffc24a', 0.1], tense: ['#8a2a1a', 0.11] };
  function scoreApi() { return RB.audio && RB.audio.score; }
  function hit(k) { var s = scoreApi(); try { if (k && s && s.hit) s.hit(k); else if (k) cue('hit'); } catch (e) { } }
  function mood(m, sec) { var s = scoreApi(); if (!m || !run) return; try { if (s && s.start) { if (!run.mood) s.start(m); else if (run.mood !== m) (s.to || s.start).call(s, m, sec || 1.4); } } catch (e) { log(e); } run.mood = m; }

  function fit() {
    if (run && run.film) { var fw = dom.cv.width; if (run.o.panel) { if (view.cw === fw && view.ch === dom.cv.height) return false; view.cw = fw; view.ch = dom.cv.height; view.k = view.ch / H; view.W = fw / view.k; view.sh = H; view.dpr = 1; view.pt = false; return true; } if (view.cw === fw && view.ch === dom.cv.height) return false; view.cw = fw; view.ch = dom.cv.height; view.k = fw / 1280; view.W = 1280; view.sh = H; view.dpr = 1; view.pt = false; return true; }
    var cw = dom.el.clientWidth || root.innerWidth || 844, ch = dom.el.clientHeight || root.innerHeight || 390, dpr = low ? 1 : Math.min(2, root.devicePixelRatio || 1), pt = cw < ch * 0.95;
    view.cw = cw; view.ch = ch; view.pt = pt; view.dpr = dpr; view.sh = pt ? Math.round(ch * 0.55) : ch; view.k = view.sh / H; view.W = cw / view.k;
    if (view.W < 560) { view.W = 560; view.k = cw / 560; view.sh = Math.min(view.sh, Math.round(H * view.k)); }
    var w = Math.round(cw * dpr), h = Math.round(view.sh * dpr);
    if (dom.cv.width !== w || dom.cv.height !== h) { dom.cv.width = w; dom.cv.height = h; dom.cv.style.height = view.sh + 'px'; dom.el.classList.toggle('pt', pt); if (dom.el.style.setProperty) dom.el.style.setProperty('--scene', view.sh + 'px'); return true; }
    return false;
  }
  function px(x) { return view.W / 2 + x * Math.min(view.W * 0.5, 600); }
  function actor(id) {
    if (!id) return null; if (run.actors[id]) return run.actors[id];
    var c = castOf(run.ep, id); if (!c) return null;
    return (run.actors[id] = new Actor(id, c));
  }
  function nameOf(id) { var c = castOf(run && run.ep, id); return c ? T(c.name).main : ''; }
  function colOf(id) { var c = castOf(run && run.ep, id); return (c && c.col) || '#ffd27a'; }

  var SIDE = { words: 1, rule: 1, check: 1, choice: 1 };
  function kindOf(size, type) { if (size) return /^(ecu|cu|mcu)$/.test(size) ? 'close' : (/^(fs|ws|ews)$/.test(size) ? 'full' : 'medium'); return type === 'wide' ? 'full' : (type === 'close' || type === 'reaction' ? 'close' : 'medium'); }
  // places everybody for one shot
  function place(sh) {
    var W = view.W, m = clamp(W / 1100, 0.76, 1), type = sh.type, list = [], ids = {}, base = sh.chars || [], N = cur.cam, hor = cur.hor * H, given = !!sh.size;
    base.forEach(function (q) { if (typeof q === 'string') q = { id: q }; if (q && q.id && actor(q.id) && (!q['if'] || test(q['if']))) { list.push(q); ids[q.id] = 1; } });
    function only(id) { list = list.filter(function (q) { return q.id === id; }); ids = {}; list.forEach(function (q) { ids[q.id] = 1; }); }
    function need(id) { if (id && !ids[id] && actor(id)) { list.push({ id: id }); ids[id] = 1; } }
    if (type === 'over' || type === 'close' || type === 'reaction') { only(sh.who); need(sh.who); }
    else if (type === 'split') { list = []; ids = {}; need(sh.who); need(sh.other); }
    else if (SIDE[type]) { only(sh.who); need(sh.who || 'guze'); }
    else if (type === 'wide' || sh.voice) { if (sh.who && !sh.colossus && !sh.voice && sh.who !== 'radio' && castOf(run.ep, sh.who).rig !== 'radio') need(sh.who); }      // a radio voice (or voice:true) is only heard: nobody is added to the picture
    else if (type !== 'insert' && type !== 'black') { need(sh.who); need(sh.who2); }
    var n = list.length, rm = cur.room = roomOf(sh, n), out = [], old = { wide: sh.colossus ? 0.4 : 0.66, medium: 2.05, two: 2.3, pov: 1.6, over: 2.2 };
    list.forEach(function (q, j) {
      var holds = false, a = actor(q.id), f = a.c, s, x, y, hk = 1, up = headUp(f), S = SCALE[N.size] || 2.05;
      a.kind = kindOf(N.size, type); a.behind = !!(q.behind || (f.unseen && type !== 'over')); a.body = bodyReady(a);
      if (type === 'close' || type === 'reaction') {
        s = (given ? S : (type === 'close' ? 3.25 : 3.85)) * (view.pt && N.size !== 'ecu' ? 0.92 : 1) * (f.rig ? 1.05 : 1) * (f.hat === 'tophat' && N.size !== 'ecu' ? 0.86 : 1);
        x = px(num(q.x, N.size !== 'ecu' ? (view.pt ? 0.1 : (type === 'close' ? 0.22 : 0.12)) * -facing(q.id) : 0)); y = (N.size === 'ecu' ? (sh.detail === 'mouth' ? 330 - 36 * s : 330 + 3 * s) : (type === 'close' ? 322 : 360)) + up * s;
      }
      else if (type === 'split') { s = view.pt ? 1.8 : 2.9; x = W * (view.pt ? (j ? 0.82 : 0.12) : j ? 0.775 : 0.222); y = 330 + up * s; }
      else if (SIDE[type]) { hk = f.rig ? 1 : headK(a); s = 2.35 * (view.pt ? 0.95 : 1) * (hk < 1 ? 0.94 / hk : 1); x = view.pt ? W / 2 : W * 0.235; y = 330 + (f.rig ? up : Math.max(up, 235)) * s; }
      else {
        var stand = type === 'wide' || N.size === 'fs'; s = (given ? S : old[type] || 2.05) * (stand ? 1 : m) * num(q.s, 1); if (!stand && n > 2) s *= 0.86; var dep = !stand && n === 2 && q.s == null && !f.rig ? ((j === 0) === (hash(run.n * 5.1 + 2) > 0.5) ? 1 : -1) : 0; s *= 1 + dep * 0.09;
        x = q.x != null ? px(q.x) : px(n === 1 ? (type === 'over' ? (N.dir < 0 ? -0.26 : (sh.dir == null ? -0.26 * facing(q.id) : 0.26)) : (type === 'pov' ? 0 : (type === 'wide' ? -0.3 : -0.27) * facing(q.id))) : (n === 2 ? (j ? 0.44 : -0.44) : -0.62 + j * 1.24 / (n - 1)));
        hk = f.rig ? 1 : headK(a); if (rm) s *= rm.k; if (cur.vis && N.size === 'ews') s *= 0.72;
        if (hk < 1) { holds = (sh.props || []).some(function (p) { return p.by && ids[p.by]; }); if (a.kind === 'medium') s *= (holds ? 0.65 : 0.92) / hk; else if (N.size === 'fs') s = Math.min(s * 0.86, 520 / (eyesUp(a) + 84 * hk)); }      // painted bodies: smaller heads, so the camera goes closer
        y = rm ? ROOM_FEET : stand ? gyOf() : (type === 'pov' ? 330 : 300) + (n === 1 && !f.rig ? up : 280) * s + hor * 0.35 + dep * 26;
        if (stand && !cur.vis && !f.rig && type !== 'pov') y = Math.max(y, 56 + (eyesUp(a) + (f.hat ? 84 : 66) * hk) * s);      // very big people: the feet leave the picture, never the eyes
        if (f.rig && !stand) y = type === 'over' ? 330 + up * s : Math.min(y, 600);
      }
      if (!f.rig && !(type === 'wide' || N.size === 'fs')) y += (eyesUp(a) - up) * s;
      if (hk < 1 && a.kind === 'medium' && type !== 'pov' && !SIDE[type] && type !== 'split' && N.size !== 'ecu' && !q.y) y = (holds ? 232 : 270) + clamp((268 - up) * s * 0.6, -40, 110) + eyesUp(a) * s;      // what somebody holds stays above the subtitles
      if (q.pose === 'lie' && !(type === 'wide' || N.size === 'fs')) y = 560 + 36 * s; a.sit = !!q.sit; a.vis = q.visor != null ? q.visor : (sh.visor != null && q.id === sh.who ? sh.visor : (a.vis || 0)); a.behind = !!(q.behind || (f.unseen && type !== 'over')); a.frozen = !!(q.frozen != null ? q.frozen : (sh.frozen && [].concat(sh.awake || []).indexOf(q.id) < 0));
      out.push({ a: a, q: q, x: x, y: y, s: s, enter: q.enter, exit: q.exit });
    });
    return out;
  }
  // after a cut every person is drawn once into a tiny canvas: head inside the picture, hands beside the text
  var probeCv = null;
  function probe(a) {
    if (!probeCv) probeCv = mkCanvas(4, 4); var g = probeCv.getContext('2d'), al = a.a; g.setTransform(1, 0, 0, 1, 0, 0); a.spot = null; a.probe = true; a.a = 1;
    try { a.draw(g); } catch (e) { log(e); } a.probe = false; a.a = al; return a.spot;
  }
  function headBox(a) { var h = a.spot, f = a.c, up = f.hat === 'tophat' ? 108 : f.hat === 'crown' || f.hat === 'knight' ? 122 : f.hairStyle === 'bun' ? 108 : 94; return h && { x0: h.x - 58 * h.k, x1: h.x + 58 * h.k, y0: h.y - up * h.k, y1: h.y + 62 * h.k, k: h.k }; }
  function settle(p, again) {
    var a = p.a, sh = cur.sh, type = sh.type, size = cur.cam.size, stand = type === 'wide' || size === 'fs', b, i, top = 58, W = view.W, side = SIDE[type] && !view.pt, lim;
    a._sb = null; a.sitK = null;               // measured in the pose of this shot, not in the swing out of the last one
    if (a.c.rig || type === 'split' || type === 'close' || type === 'reaction' || /^(cu|ecu)$/.test(size || '')) return;
    if (!stand && /^(up|wave)$/.test(a.pose) && cur.people.some(function (o) { return o !== p && !o.a.behind && Math.abs(o.x - p.x) < 200 * p.s; })) a.setPose('heart', !again);
    if (!stand && view.pt && /^(point|spoon)$/.test(a.pose) && cur.people.some(function (o) { return o !== p && !o.a.behind && Math.abs(o.x - p.x) < 200 * p.s; })) a.setPose(a.pose === 'spoon' ? 'stir' : 'heart', !again);      // no raised hand behind the head of the neighbour
    if (size === 'mcu') top = 52; a.x = p.x; a.y = p.y; a.s = p.s;
    if (!again || !p.plan) p.plan = { x: p.x, y: p.y - eyesUp(a) * p.s };      // where the eyes were planned: later poses of the shot go back to it
    if (!stand && a.pose !== 'lie' && a.pose !== 'sit' && !a.sit && !p.q.y && probe(a)) {      // stooped or leaning people: the head comes to the planned place
      p.y = a.y = a.y + p.plan.y - a.spot.y; if (!p.enter && !p.exit) p.x = a.x = a.x + (p.plan.x - a.spot.x) * (side ? 1 : 0.6);
    }
    for (i = 0; i < 4; i++) {
      probe(a); b = headBox(a); if (!b) return;
      if (b.y0 >= top - 1 && (stand || a.pose === 'lie' || b.y1 <= 632) && b.x0 >= 8 && b.x1 <= W - 8) break;
      if (b.y0 < top) { if (stand && p.y > 300) p.s = a.s = a.s * Math.max(0.5, (p.y - top - 2) / (p.y - b.y0)); else p.y = a.y = a.y + top - b.y0; } else if (!stand && a.pose !== 'lie' && b.y1 > 632) p.y = a.y = a.y - Math.min(b.y1 - 630, b.y0 - top);
      if (!p.enter && !p.exit) { if (b.x0 < 8) p.x = a.x = a.x + 10 - b.x0; else if (b.x1 > W - 8) p.x = a.x = a.x - (b.x1 - W + 10); }
    }
    if (!side) return; lim = W * 0.42;           // words, rule, question: the text stands on the right, arms stay on the left
    for (i = 0; i < 7; i++) {
      probe(a); b = headBox(a); if (!b) return; var r = reach(a) - lim, room = b.x0 - 80; if (r <= 0) return;
      if (!i && !p.calmArms) { a.setPose('idle', true); a._sb = null; p.calmArms = 1; if (probe(a)) p.x = a.x = a.x + W * 0.235 - a.spot.x; }
      else if (room > 4) p.x = a.x = a.x - Math.min(r, room);
      else { var ey = a.spot.y; p.s = a.s = a.s * 0.94; probe(a); if (a.spot) p.y = a.y = a.y + ey - a.spot.y; }
    }
  }
  // arms never lie over the face or the scarf of somebody else and never come out behind him: a calmer pose instead; who holds a thing steps aside
  var CALMER = { point: 'heart', reach: 'hold', wrench: 'fix', fix: 'hips', spoon: 'stir', stir: 'hips', fist: 'hips', scared: 'pray', pray: 'behind', wave: 'heart', up: 'heart', shrug: 'heart', heart: 'hips', hold: 'heart', letter: 'heart', mug: 'hips', hips: 'behind', salute: 'behind' };
  function armOver(p) {
    var a = p.a, B = RB.stageBodies, P = B && B._P && B._P[a.pose], g, k, hit = false; if (!P || a.c.rig || !a.body || !probe(a)) return false; g = a._sb && a._sb.g; if (!g || !g.k) return false; k = (B.KIND && B.KIND[a.kind || 'medium'] || g.k[0]) * a.s;
    cur.people.forEach(function (o) {
      var b, dir, cx; if (o === p || o.a.behind || hit || !probe(o.a)) return; b = headBox(o.a); dir = o.a.x > a.x ? 1 : -1; cx = o.a.spot.x;
      [['n', 'ne', P.n], ['f', 'fe', P.f]].forEach(function (q) {
        var h = g[q[0]], e = g[q[1]], i, u, x, y; if (!h || !e || q[2][2] === 'none') return;
        for (i = 1; i <= 6; i++) { u = i / 5; x = a.x + (e[0] + (h[0] - e[0]) * u) * g.k[1] * k; y = a.y + (e[1] + (h[1] - e[1]) * u) * k; if (x > b.x0 - 4 && x < b.x1 + 4 && y > b.y0 && y < b.y1 + 34 * b.k || (x - cx) * dir > 0 && y > b.y0) hit = true; }
        if (/^(wrench|spoon)$/.test(q[2][2])) for (i = 1; i <= 3; i++) { y = a.y + (h[1] - i * 50) * k; x = a.x + (h[0] + i * (q[2][2] === 'spoon' ? 12 : 16)) * g.k[1] * k; if (x > b.x0 - 12 && x < b.x1 + 12 && y > b.y0 && y < b.y1 + 34 * b.k) hit = true; }
      });
    });
    return hit;
  }
  function clearArms(p, soft) {
    var a = p.a, sh = cur.sh, i, n, W = view.W, keep = a._sb, holds, b; if (sh.type === 'wide' || /^(fs|cu|ecu)$/.test(cur.cam.size || '') || cur.people.length < 2 || sh.type === 'split' || a.c.rig || a.pose === 'lie' || a.pose === 'sit' || a.sit || p.q.touch) return;
    holds = cur.props.some(function (q) { return q.by === a.id; }); a._sb = null;
    for (i = 0; i < 5 && armOver(p); i++) {
      if (holds) { n = cur.people.filter(function (o) { return o !== p; })[0]; b = headBox(a); if (!b || p.enter || p.exit) break; var d = n.a.x > a.x ? -1 : 1, room = d < 0 ? b.x0 - 24 : W - 24 - b.x1; if (room < 6) { n.x = n.a.x = n.a.x - d * 26; if (i > 3) break; } p.x = a.x = a.x + d * Math.min(44, Math.max(0, room)); }
      else if (CALMER[a.pose]) { a.setPose(CALMER[a.pose], !soft); a._sb = null; } else break;
    }
    if (keep && soft) a._sb = keep;
  }
  function reach(a) { var n = handOf(a, 'n'), f = handOf(a, 'f'); return Math.max(n ? n.x : 0, f ? f.x : 0) + (a.pose === 'idle' ? 30 : 58) * a.s * headK(a); }
  // a new pose within the shot (gets up, sits down): the same check, then a short glide
  function resettle(a, from) {
    var p = cur.people.filter(function (q) { return q.a === a; })[0], o, sb = a._sb, sk = a.sitK; if (!p || linkNow() || SIDE[cur.sh.type] && p.calmArms) { if (p && p.calmArms) a.setPose('idle'); return; }
    o = [p.x, p.y, p.s]; a._sb = null; a.sitK = null; a.x = p.x; a.y = p.y; a.s = p.s;
    if (from === 'lie' && cur.sh.type !== 'wide' && cur.cam.size !== 'fs' && probe(a)) p.y += 285 - a.spot.y;
    settle(p, 1); clearArms(p, 1); if (from === 'lie') return; a._sb = sb; a.sitK = sk; p.glide = { t: cur.t, d: [o[0] - p.x, o[1] - p.y, o[2] - p.s] };
  }
  function lookAt(a, target, hard) {
    var x = 0, y = 0;
    if (target === 'left') x = -1; else if (target === 'right') x = 1; else if (target === 'up') y = -1; else if (target === 'down') y = 1; else if (target === 'away') x = a.x < view.W / 2 ? -1 : 1;
    else if (target && target !== 'cam') {
      var o = null; cur.people.forEach(function (p) { if (p.a.id === target) o = p; }); var pr = null; cur.props.forEach(function (p) { if (p.id === target) pr = p; });
      if (o && o.a !== a) { x = clamp((o.x - a.x) / 260, -0.95, 0.95); y = clamp(((o.y - eyesUp(o.a) * o.s) - (a.y - eyesUp(a) * a.s)) / 420, -0.7, 0.7); }
      else if (pr) { x = clamp((propX(pr, 0) - a.x) / 260, -0.95, 0.95); y = 0.4; }
    }
    a.look(x, y, hard);
  }
  // the side a figure keeps during the whole scene (the line between two people is not crossed): 1 = stands left and looks right
  function facing(id) {
    var A = run.axis || (run.axis = {}), sh = cur && cur.sh, l = run.last; if (sh && sh.dir && sh.who === id && cur.cam && !/^(ots|hip|dirty)$/.test(cur.cam.frame)) return sh.dir === 'left' || sh.dir < 0 ? -1 : 1;
    if (!id) return 1; if (!A[id]) A[id] = l && l !== id && A[l] ? -A[l] : (id === 'rider' ? 1 : (A.rider ? -A.rider : -1)); return A[id];
  }
  function gazeAll(hard) {
    var t = cur.sh.type, sp = cur.speaker;
    cur.people.forEach(function (p) {
      var a = p.a, l = p.look || p.q.look;
      var tu = p.q.turn != null ? p.q.turn : (a.id === cur.sh.who ? cur.sh.turn : null);
      if (tu != null) { tu = tu === 'front' ? 0 : (tu === 'left' ? -0.75 : (tu === 'right' ? 0.75 : clamp(num(tu, 0), -1, 1))); if (l) lookAt(a, l, hard); else a.look(tu, 0, hard); a.tturn = tu; a.tbt = tu * 0.8; if (hard) { a.turn = tu; a.bt = a.tbt; } return; }
      if (l) { lookAt(a, l, hard); return; }
      if (t === 'split') { a.look(a.id === cur.sh.who ? 0.55 : -0.55, 0, hard); return; }
      if (t === 'over') { a.look(a.x > view.W / 2 ? -0.75 : 0.75, 0.05, hard); return; }
      if (t === 'pov') { a.look(0, 0, hard); return; }
      if (SIDE[t]) { a.look(view.pt ? 0.5 * facing(a.id) : 0.68, view.pt ? 0.22 : 0.04, hard); return; }
      if (t === 'close' || t === 'reaction') { a.look(num(cur.sh.lookX, 0.72 * facing(a.id)), 0, hard); return; }
      if (sp && sp !== a.id && actor(sp)) lookAt(a, sp, hard);
      else { var o = null; cur.people.forEach(function (q) { if (q !== p) o = o || q; }); if (o) lookAt(a, o.a.id, hard); else a.look(0.72 * facing(a.id), 0, hard); }
    });
  }
  function handOf(a, side) {                   // the place of a hand on the stage; painted bodies tell it themselves
    if (side === 'chest') { probe(a); return a.spot ? { x: a.spot.x, y: a.spot.y + 128 * a.spot.k } : null; }
    var B = RB.stageBodies, h = null; if (B && B.hand && !a.c.rig) try { h = B.hand(a, { kind: a.kind || 'medium', side: side || null }); } catch (e) { log(e); }
    var S = a._sb, b = S && S.b, k = headK(a);      // no such function yet: from the shoulder and arm of the painted body itself
    if (!h && a.body && b && b.sN && b.neck && S.v) {
      var H = eyesUp(a) / k + b.neck[1] + b.eyes[1], ca = Math.cos(S.v[8]), sa = Math.sin(S.v[8]), one = function (z, j) { var x = z[0] * ca - z[1] * sa + S.v[j], y = z[0] * sa + z[1] * ca + S.v[j + 1], d = Math.sqrt(S.v[j] * S.v[j] + S.v[j + 1] * S.v[j + 1]) || 1; return [S.v[6] + x + S.v[j] / d * 26, -H + S.v[12] + y + S.v[j + 1] / d * 26]; };
      var n = one(b.sN, 0), g = one(b.sF, 2), m = side === 'n' ? n : side === 'f' ? g : [(n[0] + g[0]) / 2, (n[1] + g[1]) / 2]; h = { x: m[0] * k * S.side, y: m[1] * k };
    }
    if (!h && k === 1 && a.hl) { var l = side === 'f' ? a.hr : a.hl, r = a.hr, ks = 0.72 + 0.28 * num(a.c.tall, 1), sw = 50 * num(a.c.build, 1), sy = -192 * num(a.c.tall, 1); h = side ? { x: (side === 'f' ? sw + l[0] * ks : -sw - l[0] * ks), y: sy + l[1] * ks } : { x: ((sw + r[0] * ks) + (-sw - l[0] * ks)) / 2, y: sy + (l[1] + r[1]) / 2 * ks }; }
    return h ? { x: a.x + h.x * a.s, y: a.y - a.hop * a.s + h.y * a.s } : null;
  }
  // a thing nobody holds stands on something: a table indoors, a block of stone outside, a post for a lamp. on: 1 = the scenery carries it, air: 1 = it flies
  var FLIES = /^(moon|sun|feather|cannonball|balloon|gull|airship|plane|kite|star|heart|☁|💧|🐦|🪂|🎈|🔥|💥|✨|🍂|💣|🚁|✈|🎆|🌙|⭐|🌊|💨|⚡|🕊|🌫|🌧|🌪|🎇|🪁|🛩|🛸|🪰|🦋|🐝)/, SCENE = /^(boat|bike|🟡|⛴|🌳|🌴|🌿|🏰|⛪|🗿|🏚|🪟|🐐|🐴|🪨|💎|🪵|🚪|door|hatch|hut|tree|wave)/;
  function bare(p, wide) { return !(p.by || p.on || p.air || p.go || p['in'] || num(p.s, 1) >= 3 || FLIES.test(p.id) || SCENE.test(p.id)) && num(p.y, wide ? 0 : 0.12) > (wide ? 0.055 : -0.05); }
  var stands = [];
  function standPic(kind, w, h, tm) {
    w = Math.max(20, Math.round(w / 20) * 20); h = Math.max(16, Math.round(h / 20) * 20); var key = kind + w + '|' + h + '|' + tm.amb + tm.aa, i, o, cv, g, q = low ? 1 : 1.6, a, b, d; for (i = 0; i < stands.length; i++) if (stands[i].key === key) return stands[i];
    cv = mkCanvas((w + 40) * q, (h + 24) * q); g = cv.getContext('2d'); g.setTransform(q, 0, 0, q, (w / 2 + 20) * q, 12 * q); g.lineCap = 'round'; g.lineJoin = 'round'; var x = w / 2;
    if (kind === 'post') { box(g, -6, 0, 12, h, 2, '#4a3428'); rect(g, 1, 0, 5, h, '#2c1c1e'); box(g, -20, -3, 40, 9, 2, '#6a4a34'); poly(g, [-18, h, -8, h - 16, 8, h - 16, 18, h], '#5a4034'); }
    else if (kind === 'table') {
      a = '#8a5c38'; b = '#5c3826'; d = '#35202a'; if (h < 90 || w > 150) { for (i = -1; i <= 1; i += 2) { poly(g, [i * (x - 14) - 9, 10, i * (x - 14) + 9, 10, i * (x - 20) + 7, h, i * (x - 20) - 7, h], i < 0 ? b : d); } rect(g, -x + 14, 12, w - 28, Math.min(20, h * 0.3), d); } else { for (i = -1; i <= 1; i++) poly(g, [i * (x - 14) - 6, 10, i * (x - 14) + 6, 10, i * (x - 6) + 6, h, i * (x - 6) - 6, h], i < 1 ? b : d); line(g, -x + 12, h * 0.6, x - 12, h * 0.6, b, 7); }
      poly(g, [-x - 8, -4, x + 8, -6, x + 10, 12, -x - 9, 13], a); poly(g, [-x - 8, -4, x + 8, -6, x + 6, 1, -x - 5, 3], '#b98350'); poly(g, [x * 0.2, 2, x + 9, 0, x + 10, 12, x * 0.1, 13], b);
    } else { a = '#b59a72'; b = '#8d7258'; d = '#5a4450'; poly(g, [-x, 4, -x + 10, -5, x - 6, -6, x + 4, 5, x + 2, h, -x - 2, h], a); poly(g, [x * 0.25, 2, x + 4, 5, x + 2, h, x * 0.1, h], b); poly(g, [x * 0.7, 4, x + 4, 5, x + 2, h, x * 0.62, h], d); poly(g, [-x, 4, -x + 10, -5, x - 6, -6, x + 4, 5, x * 0.2, 8], '#dcc69a'); for (i = 1; i * 46 < h; i++) line(g, -x, i * 46 + hash(i) * 8, x, i * 46 + hash(i + 3) * 8, rgba(d, 0.7), 2.4); }
    g.globalCompositeOperation = 'source-atop'; if (tm.aa > 0.03) { g.fillStyle = rgba(tm.amb, tm.aa * 0.7); g.fillRect(-w, -40, w * 2, h + 80); } g.fillStyle = lg(g, 0, 0, 0, h, [0, 'rgba(16,8,24,0)', 1, 'rgba(16,8,24,.5)']); g.fillRect(-w, -40, w * 2, h + 80); g.globalCompositeOperation = 'source-over';
    repaint(cv, { n: 1500, len: 16 * q, seed: w + h, dir: kind === 'stone' ? 0.1 : 0.04, light: 18, hue: 12 }); o = { key: key, cv: cv, w: w + 40, h: h + 24 }; stands.unshift(o); if (stands.length > 8) { var z = stands.pop(); z.cv.width = z.cv.height = 1; } return o;
  }
  function drawStands(c, L, foot) {              // L: [{ x, y, w }] = middle, underside and width of the things; neighbours share one
    var tm = cur.set && cur.set.tm, lk = linkNow(), i, m = [], r, kind, o, inn; if (!L.length || !tm) return; inn = cur.set.inside && !/^(cave|hypogeum|mine|temple)$/.test(cur.sh.set || run.ep.set);
    L.sort(function (a, b) { return a.x - b.x; }).forEach(function (q) { var p = m[m.length - 1]; if (p && !p.post && !q.post && q.x - q.w / 2 - (p.x1 + 0) < Math.max(p.w, q.w) * 1.7 && Math.abs(p.y - q.y) < 26) { p.x1 = q.x + q.w / 2; p.y = Math.max(p.y, q.y); p.w = Math.max(p.w, q.w); } else m.push({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, y: q.y, w: q.w, post: q.post }); });
    c.save(); c.globalAlpha = lk ? 1 - lk.w : 1; for (i = 0; i < m.length; i++) { r = m[i]; if (foot - r.y < 10) continue; kind = r.post && foot - r.y > 70 ? 'post' : inn ? 'table' : 'stone'; o = standPic(kind, (r.x1 - r.x0) * 1.15 + r.w * 0.2, foot - r.y, tm); c.drawImage(o.cv, (r.x0 + r.x1) / 2 - o.w / 2, r.y - 12, o.w, foot - r.y + 24); } c.restore();
  }
  // closer shots: what lies in front of the people lies on a table (indoors) or on a wall (outside), from edge to edge along the lower side of the picture
  function drawLedge(c, L) {
    var tm = cur.set && cur.set.tm, lk = linkNow(), y = 0, i, x, h, w = view.W + 2 * PMX, q, key, o, cv, g, inn; if (!tm) return; L.forEach(function (z) { y = Math.max(y, z.y); }); inn = cur.set.inside && !/^(cave|hypogeum|mine|temple)$/.test(cur.sh.set || run.ep.set); h = 190; q = low ? 0.6 : 1; key = 'ledge' + inn + w + tm.amb + tm.aa;
    for (i = 0; i < stands.length; i++) if (stands[i].key === key) o = stands[i];
    if (!o) {
      cv = mkCanvas(w * q, h * q); g = cv.getContext('2d'); g.setTransform(q, 0, 0, q, 0, 0); g.lineCap = 'round';
      if (inn) { rect(g, 0, 6, w, h, '#4a2c22'); poly(g, [0, 4, w, 2, w, 30, 0, 32], '#a8764a'); poly(g, [0, 4, w, 2, w, 9, 0, 12], '#c4905c'); poly(g, [0, 32, w, 30, w, 50, 0, 53], '#7a4c30'); rect(g, 0, 52, w, 7, '#2c1a1c'); for (i = 0; i < 5; i++) line(g, i * w / 4 - 60, 18 + hash(i) * 8, i * w / 4 + 150, 17 + hash(i) * 8, 'rgba(92,56,38,.55)', 2.2); }
      else { rect(g, 0, 6, w, h, '#8d7258'); poly(g, [0, 6, w * 0.3, 3, w * 0.7, 6, w, 3, w, 30, 0, 32], '#cdb488'); poly(g, [0, 6, w * 0.3, 3, w * 0.7, 6, w, 3, w, 10, 0, 13], '#e2cfa4'); rect(g, 0, 32, w, 7, '#5a4450'); for (i = 0; i < 9; i++) { x = (i + 0.3 + hash(i + 2) * 0.4) * w / 9; line(g, x, 38, x - 3 + hash(i) * 6, h, 'rgba(90,68,80,.75)', 3); if (i % 3 === 1) line(g, x + 40, 7, x + 34, 30, 'rgba(120,96,80,.6)', 2.4); } }
      if (tm.aa > 0.03) { g.fillStyle = rgba(tm.amb, tm.aa * 0.7); g.fillRect(0, 0, w, h); } g.globalCompositeOperation = 'source-atop'; g.fillStyle = lg(g, 0, 20, 0, h, [0, 'rgba(16,8,24,0)', 1, 'rgba(16,8,24,.6)']); g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
      repaint(cv, { n: 2600, len: 22 * q, seed: 7, dir: 0.03, light: 18, hue: 12 }); o = { key: key, cv: cv, w: w, h: h }; stands.unshift(o); if (stands.length > 8) { g = stands.pop(); g.cv.width = g.cv.height = 1; }
    }
    c.save(); c.globalAlpha = lk ? 1 - lk.w : 1; c.drawImage(o.cv, -PMX, y - 18, w, h); L.forEach(function (z) { oval(c, z.x + 6, z.y - 1, z.w * 0.52, 7, 'rgba(24,10,20,.34)'); }); c.restore();
  }
  // where the picture of a thing really begins and ends in its box of 100 (top, bottom, left, right): measured once from the drawn picture
  var spans = {}, spanCv = null, SPAN0 = { t: -46, b: 46, l: -46, r: 46 };
  function spanOf(id, px) {
    var pp = painted(id), key = pp || propId(id), g, d, x, y, o, ok; if (spans[key]) return spans[key]; if (id === 'bike' || key === 'sp_none') return SPAN0;
    try {
      if (!spanCv) spanCv = mkCanvas(110, 110); g = spanCv.getContext('2d', { willReadFrequently: true }); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 110, 110); g.setTransform(0.5, 0, 0, 0.5, 55, 55);
      if (pp) ok = RB.stageProps.draw(g, pp, 0, 0, 100, 0.4, { still: true }); else { if (!propSprite(g, id, px)) drawProp(g, id, 0.4, { frozen: true }); ok = true; } if (!ok) return SPAN0;
      d = g.getImageData(0, 0, 110, 110).data; o = { t: 99, b: -99, l: 99, r: -99 }; for (y = 0; y < 110; y++) for (x = 0; x < 110; x++) if (d[(y * 110 + x) * 4 + 3] > 190) { o.t = Math.min(o.t, y); o.b = Math.max(o.b, y); o.l = Math.min(o.l, x); o.r = Math.max(o.r, x); }
      if (o.b < o.t) return SPAN0; return (spans[key] = { t: (o.t - 55) * 2, b: (o.b - 54) * 2, l: (o.l - 55) * 2, r: (o.r - 54) * 2 });
    } catch (e) { return (spans[key] = SPAN0); }
  }
  // the free room between the heads of two people, for the thing that lies in front of them
  function gapOf() {
    var L = cur.people.filter(function (p) { return !p.a.behind && p.a.a > 0.5; }).sort(function (a, b) { return a.x - b.x; }), a, b, s0, s1; if (cur.gap !== undefined) return cur.gap; cur.gap = null; if (L.length !== 2) return null;
    a = probe(L[0].a) && headBox(L[0].a); b = probe(L[1].a) && headBox(L[1].a); if (a && b && b.x0 - a.x1 > 40) cur.gap = { x: (a.x1 + b.x0) / 2, w: b.x0 - a.x1 }; return cur.gap;
  }
  function propX(p, u) { var g = p.go; return px(lerp(num(p.x, 0), g && g.x != null ? g.x : num(p.x, 0), u)); }
  function drawProps(c, front) {
    var sh = cur.sh, wide = sh.type === 'wide', u0 = clamp(cur.t / cur.dur, 0, 1), stand = wide || cur.cam.size === 'fs', fig = sh.size ? (SCALE[sh.size] || 2.05) * (stand ? 1 : clamp(view.W / 1100, 0.76, 1)) : (wide ? (sh.colossus ? 0.4 : 0.66) : 2.05 * clamp(view.W / 1100, 0.76, 1)); fig = Math.min(fig, 2.6); if (cur.room) fig *= cur.room.k; if (cur.vis && cur.cam.size === 'ews') fig *= 0.72; var big = !stand && cur.people.some(function (q) { return !q.a.c.rig && headK(q.a) < 0.9; }) ? 1.3 : 1;
    for (var pass = 0; pass < 2; pass++) { var under = []; cur.props.forEach(function (p) {
      if (!!(p.front || p.by) !== front || (!pass && !bare(p, stand))) return;
      var g = p.go || {}, nat = NAT[propId(p.id)] || 1, u = p.id === 'bike' ? u0 : ease(u0), pp = painted(p.id), pl = pp && RB.stageProps.place ? RB.stageProps.place(pp, p, sh) : null, fl = !pl && !!FLOOR[p.id], py = pl && pl.y != null ? pl.y : p.y, s = (pl ? pl.s : num(p.s, 1) * nat) * fig * (fl ? 1.02 : 0.62), gy = (cur.room ? ROOM_FEET : stand ? 640 : 300 + 280 * fig) + cur.hor * H * (stand ? 1 : 0.35); if (cur.vis) gy = cur.vis.GY; if (stand) gy = Math.min(gy, 684);
      s *= p.id === 'bike' && stand && RB.stageBodies ? 1.3 : big; if (g.s != null) s *= lerp(1, g.s / num(p.s, 1), u); if (cur.vis && cur.cam.size === 'ews' && p.id !== 'bike' && !p.by) s *= /^(van|🚙|🚗|🚂|🚃|ferry|ship|elephant|🛩️|⛴️)$/.test(p.id) ? 1.25 : p.id === 'boat' ? 4 : p.id === 'crystal' ? 0.8 : 2;
      var sp = fl ? SPAN0 : spanOf(p.id, s * view.k * view.dpr), y0 = fl || wide && !FLIES.test(p.id) ? 0 : 0.12, ledge = front && !stand && !p.by && bare(p, stand), gp = ledge && num(py, 0) <= 0.12 ? gapOf() : null; if (ledge) s = Math.min(s, 176 / (sp.b - sp.t), gp ? Math.max(gp.w * 1.15, 90) / (sp.r - sp.l) : 9);
      var x = gp && Math.abs(num(p.x, 0)) < 0.2 ? gp.x : propX(p, u), yv = lerp(num(py, y0), g.y != null ? g.y : num(py, y0), u), y = ledge ? 604 - Math.max(0, yv - 0.12) * 520 - sp.b * s : (wide ? gy : (fl ? gy : 560)) - yv * 520 - (fl || !wide ? 0 : sp.b * s), r = lerp(num(p.rot, 0), g.rot != null ? g.rot : num(p.rot, 0), u), al = 1, e = clamp((cur.t - num(p.at, 0)) / 0.5, 0, 1);
      if (p.id === 'crystal' && cur.vis && cur.cam.size === 'ews') return;
      if (cur.vis && propId(p.id) === 'boat' && cur.vis.pl !== null && !cur.vis.inside || cur.vis && propId(p.id) === 'boat' && OUTSIDE[sh.set || run.ep.set]) { if (pass) wreck(c, x, cur.vis, cur.cam.size === 'ews' ? 0.95 : 1.4, x > view.W * 0.6); return; }
      if (cur.vis && propId(p.id) === 'hut') { if (pass) cottage(c, x, cur.vis.HY + (cur.vis.GY - cur.vis.HY) * (cur.cam.size === 'ews' ? 0.6 : 0.42), num(p.s, 1) * (cur.cam.size === 'ews' ? 0.62 : 0.66), cur.set.tm, cur.vis, x > view.W * 0.5); return; }
      if (cur.vis && !fl && !pl && !p.by && p.y == null && g.y == null) y = gy - sp.b * s;
      if (p.enter === 'pop') s *= Math.max(0.01, back(e)); else if (p.enter === 'drop') y -= (1 - e * e) * 760; else if (p.enter === 'left') x -= (1 - easeOut(e)) * view.W; else if (p.enter === 'right') x += (1 - easeOut(e)) * view.W; else if (p.enter === 'fade') al = e;
      var lk = linkNow(); if (lk && lk.l.prop === p.id) { var tl = lk.l.whole ? 260 : (TALL[p.id] || 100), ls = lk.l.s * H / tl; x = lerp(x, lk.l.x * view.W, lk.w); y = lerp(y, lk.l.y * H + (fl ? tl / 2 * ls : 0), lk.w); s = lerp(s, ls, lk.w); al = lerp(al, 1, lk.w); }
      if (p.by && actor(p.by) && !(lk && lk.l.prop === p.id)) { var hp = handOf(actor(p.by), p.hand); if (hp) { x = hp.x + num(p.dx, 0) * 100 * s; y = hp.y + num(p.dy, /^(hold|letter)$/.test(actor(p.by).pose) && !p.hand ? -0.2 : 0) * 100 * s; } }      // somebody holds it: { id, by: 'rider', hand: 'n' | 'f' }
      if (!pass) { under.push({ x: x + (sp.l + sp.r) / 2 * s, y: y + sp.b * s, w: (sp.r - sp.l) * 0.92 * s, post: /^(lantern|bell|flag|🛑|sign|stopsign)$/.test(p.id) && stand }); return; }
      var mv = g.x != null ? (g.x - num(p.x, 0)) : 0;
      var tracks = wide && /^(👣|🐾|footprints|pawprints)$/.test(p.id); c.save(); c.globalAlpha = al; if (!tracks && !SCENIC[p.id] && !(pl && RB.stageProps.size && py === 0) && (wide || fl) && !p.by) { var gap = fl || lk ? 0 : Math.max(0, gy - y - sp.b * s); if (gap < 90) oval(c, x + (sp.l + sp.r) / 2 * s, (lk && lk.l.prop === p.id && groundLink() ? y : gy) + 3, (fl ? 125 : Math.min(60, (sp.r - sp.l) * 0.5)) * s * (1 - gap / 260), 9 * s, 'rgba(20,10,14,' + (0.32 * (1 - gap / 90)).toFixed(3) + ')'); }      // the shadow belongs to what stands on the ground; far above it there is none
      c.translate(x, y + (tracks ? sp.b * s * 0.7 : 0) + (fl && mv ? Math.abs(Math.sin(cur.t * 13)) * -3 * s : 0)); c.rotate(r); c.scale(s * ((pl ? pl.flip : p.flip || mv < 0) ? -1 : 1), s * (tracks ? 0.4 : 1));      // tracks lie on the ground
      if (p.rider || !propSprite(c, p.id, s * view.k * view.dpr)) drawProp(c, p.id, sh.frozen ? 0.4 : cur.t + 0.4, { frozen: !!sh.frozen, open: p.open, px: s * view.k * view.dpr, rider: p.rider, spin: mv ? Math.min(cur.t, cur.dur) * 9 : 0.4, light: p.light || (cur.set && cur.set.tm.lamps && p.id === 'bike') });
      c.restore();
      if (fl && mv && !calm() && cur.t < cur.dur) trail(c, x - (mv > 0 ? 1 : -1) * 70 * s, gy + 4 * s, s * (cur.cam.size === 'ews' ? 1.5 : 1), mv > 0 ? 1 : -1, cur.cam.size === 'ews' ? 1000 : 760, cur.set.tm, cur.vis, 1);
    }); if (!pass) { if (front && !stand && under.length) drawLedge(c, under); else drawStands(c, under, stand ? gyOf(fig) : 760); } }
  }
  function gyOf() { return cur.vis ? cur.vis.GY : cur.room ? ROOM_FEET : Math.min(640 + cur.hor * H, 684); }
  function movePeople(dt) {
    var sh = cur.sh, outU = clamp((cur.t / cur.dur - 0.8) / 0.2, 0, 1);
    cur.people.forEach(function (p) {
      var a = p.a, e = clamp(cur.t / 0.7, 0, 1), x = p.x, y = p.y, al = 1; a.walk = 0; a.s = p.s;
      if (p.glide) { var gk = 1 - ease(clamp((cur.t - p.glide.t) / 0.55, 0, 1)); x += p.glide.d[0] * gk; y += p.glide.d[1] * gk; a.s += p.glide.d[2] * gk; if (!gk) p.glide = null; }
      if (p.enter && e < 1) { if (p.enter === 'left' || p.enter === 'right') { x += (p.enter === 'left' ? -1 : 1) * (1 - easeOut(e)) * (view.W * 0.6); a.walk = 1; } else if (p.enter === 'pop') y += (1 - back(e)) * 420 * Math.min(1, p.s); else if (p.enter === 'drop') y -= (1 - e * e) * 800; else al = e; }
      if (p.enter === 'drop' && e >= 1 && !p.landed) { p.landed = 1; a.v.sq += 3; cur.shake = Math.max(cur.shake, 0.25); }
      if (p.exit && outU > 0) { if (p.exit === 'left' || p.exit === 'right') { x += (p.exit === 'left' ? -1 : 1) * outU * outU * view.W * 0.7; a.walk = 1; a.look(p.exit === 'left' ? -1 : 1, 0); } else if (p.exit === 'fade') al = 1 - outU; else y += outU * outU * 700; }
      var lk = linkNow(); if (lk && lk.l.who === a.id) { var hs = lk.l.s * H / 130 / headK(a); x = lerp(x, lk.l.x * view.W, lk.w); y = lerp(y, lk.l.y * H + eyesUp(a) * hs, lk.w); a.s = lerp(a.s, hs, lk.w); al = lerp(al, 1, lk.w); }
      var pn = lk && lk.l.pin; if (pn && pn.who === a.id) { var pk = lk.l.s * H / pn.r; x = lerp(x, lk.l.x * view.W - pn.x * pk, lk.w); y = lerp(y, lk.l.y * H + (eyesUp(a) - pn.y) * pk, lk.w); a.s = lerp(a.s, pk, lk.w); }      // one point of a face (an eye, a monocle) sits at x, y of the link: pin { who, x, y, r } in units of the figure, measured from the eyes
      var gl = !(lk && lk.l.who === a.id) && groundLink(); if (gl) { y = lerp(y, gl.y, gl.w); a.s = lerp(a.s, Math.min(a.s, gl.s * 1.05), gl.w); x = lerp(x, Math.max(x, view.W * 0.32), gl.w); }
      a.x = x; a.y = y; a.a = al; a.wind = cur.set && cur.set.inside ? 6 : (sh.weather === 'dust' || sh.weather === 'storm' ? 190 : 60);
      a.talk = (cur.speaker === a.id && cur.voice) ? 0.12 : 0;
      a.step(dt);
    });
  }
  function light(c, W, q, tm) {        // one drawing of all people on their own canvas: tint of the scene + light along the edge
    var g = people.getContext('2d'); g.save(); g.globalCompositeOperation = 'source-atop'; g.setTransform(1, 0, 0, 1, 0, 0);
    var wd = cur.sh.type === 'wide' || cur.sh.size === 'fs', rm = cur.room || (wd && ROOM[cur.sh.set || run.ep.set]), night = tm.stars > 0.3 || tm.land < 0.55, dk = rm && night, moon = wd && !rm && night; if (tm.aa > 0.03) { g.fillStyle = rgba(tm.amb, tm.aa * (rm ? (dk ? 0.3 : 0.45) : moon ? 0.45 : 1)); g.fillRect(0, 0, people.width, people.height); }
    g.fillStyle = lg(g, 0, people.height * 0.45, 0, people.height, [0, 'rgba(10,6,20,0)', 1, rm || moon ? 'rgba(10,6,20,.2)' : 'rgba(10,6,20,.42)']); g.fillRect(0, 0, people.width, people.height);
    if (rm) { g.fillStyle = lg(g, 0, 0, people.width * 0.25, people.height, [0, 'rgba(255,205,130,' + (dk ? 0.34 : 0.16) + ')', 0.7, 'rgba(255,170,90,.06)', 1, 'rgba(40,16,60,.12)']); g.fillRect(0, 0, people.width, people.height); } g.restore();      // indoors the lamp lights the people from the upper left
    var sil = num(cur.sh.sil, tm.mono ? 0.85 : cur.vis && cur.cam.size === 'ews' ? (tm.stars > 0.6 ? 0.3 : cur.vis.floor && cur.vis.inside ? 0.12 : 0.62) : cur.vis && !cur.vis.near ? (night ? 0.4 : 0.22) : 0), tiny = cur.vis && cur.cam.size === 'ews'; if (sil > 0) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = rgba(mix('#160c14', tm.amb, 0.12), sil); g.fillRect(0, 0, people.width, people.height); g.restore(); }
    var nb = cur.lens ? cur.lens.near : 0, G2, lq = linkNow(); if (lq && lq.l.who) nb *= 1 - 0.92 * lq.w;
    if (nb > 0.02) { var bw = 128, bh = Math.round(128 * people.height / people.width); if (!nearCv) nearCv = mkCanvas(bw, bh); nearCv.width = bw; nearCv.height = bh; G2 = nearCv.getContext('2d'); G2.imageSmoothingEnabled = true; G2.imageSmoothingQuality = 'high'; G2.drawImage(people, 0, 0, bw, bh); if (!nearUp) nearUp = mkCanvas(512, 288); nearUp.width = 512; nearUp.height = Math.round(512 * people.height / people.width); G2 = nearUp.getContext('2d'); G2.imageSmoothingEnabled = true; G2.imageSmoothingQuality = 'high'; G2.globalAlpha = 0.25; for (var bx = 0; bx < 4; bx++) G2.drawImage(nearCv, (bx % 2 ? 3 : -3), (bx > 1 ? 3 : -3), nearUp.width, nearUp.height); c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.globalAlpha = 1 - nb * 0.92; c.drawImage(people, -PMX, -PMY, W + 2 * PMX, H + 2 * PMY); c.globalAlpha = nb; c.drawImage(nearUp, -PMX, -PMY, W + 2 * PMX, H + 2 * PMY); c.restore(); if (nb > 0.5) return; }
    else c.drawImage(people, -PMX, -PMY, W + 2 * PMX, H + 2 * PMY);
    if (low || (cur.sh.type === 'wide' && !rm && !moon && !(sil > 0.1))) return;
    var w = Math.round(people.width / 2), h = Math.round(people.height / 2); if (!rimCv) rimCv = mkCanvas(w, h); if (rimCv.width !== w || rimCv.height !== h) { rimCv.width = w; rimCv.height = h; }
    var r = rimCv.getContext('2d'), sd = rm || (tm.sun && num(cur.sh.sunX, tm.sun[0]) < 0.5) ? -1 : 1, o = h / (H + 2 * PMY) * (tiny ? (tm.stars > 0.6 || cur.vis.inside ? 2.6 : night ? 2.1 : 1.8) : moon || cur.vis ? 4 : 7); r.globalCompositeOperation = 'source-over'; r.clearRect(0, 0, w, h); r.drawImage(people, 0, 0, w, h);
    r.globalCompositeOperation = 'source-in'; r.fillStyle = rm ? (dk ? '#ffb868' : '#ffc684') : moon || cur.vis && night && !tm.mono ? '#c4d6ff' : tm.rim; r.fillRect(0, 0, w, h); r.globalCompositeOperation = 'destination-out'; r.drawImage(people, -sd * o, o * 0.8, w, h);
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = cur.vis && (night || tm.mono || cur.vis.inside) && tiny ? (tm.stars > 0.6 || cur.vis.inside ? 1 : 0.8) : moon || dk ? 0.72 : 0.5; c.drawImage(rimCv, -PMX, -PMY, W + 2 * PMX, H + 2 * PMY); c.restore();
  }
  function closeArt(n) { var e = null, k = 'close/' + n; if (!RB.artIndex || !RB.artIndex[k] || !RB.paint || !RB.paint.art) return null; try { e = RB.paint.art(k); } catch (x) { log(x); } return e && e.ready && e.img ? e : null; }
  var ADDED = {};                              // pictures of the things added with addArt: name → ids
  function closeIds(tx) { var l = []; [['photo', ['photo']], ['wheel', ['wheelf', 'fork']], ['pedal', ['wheelb', 'pedal']]].forEach(function (q) { if (tx.indexOf('"prop":"' + q[0] + '"') >= 0) l = l.concat(q[1]); }); if (tx.indexOf('"hand":"') >= 0) l.push('hand', 'thumb'); l = l.map(function (n) { return 'close/' + n; }); for (var k in ADDED) if (tx.indexOf('"' + k + '"') >= 0) l = l.concat(ADDED[k]); return l.filter(function (k) { return RB.artIndex && RB.artIndex[k]; }); }
  function closePut(c, e, k, rot) { c.save(); if (rot) c.rotate(rot); c.scale(k, k); c.imageSmoothingEnabled = true; c.drawImage(e.img, -e.px, -e.py, e.w, e.h); c.restore(); }
  function closeProp(c, pid) {                 // units of the props (100 = height of a thing); true = drawn
    var a, b, t = calm() ? 0.4 : cur.t; if (pid === 'photo' && (a = closeArt('photo'))) { closePut(c, a, 0.27); return true; }
    if (pid === 'wheel' && (a = closeArt('wheelf')) || pid === 'pedal' && (a = closeArt('wheelb'))) { closePut(c, a, 0.17, t * 2.4); b = closeArt(pid === 'wheel' ? 'fork' : 'pedal'); if (b) closePut(c, b, 0.17); return true; }
    return false;
  }
  function insertShot(c, W) {
    var sh = cur.sh, u = clamp(cur.t / cur.dur, 0, 1), x = W / 2, y = view.pt ? 350 : 320, s = (sh.prop === 'bike' ? 2.3 : 4) * num(sh.s, 1) * (view.pt ? 0.85 : 1), e = back(clamp(cur.t / 0.45, 0, 1));
    var lk = linkNow(), own = lk && insertLink(lk.l), w0 = own ? 1 - lk.w : 1; if (insertLink(cur.linkIn)) e = 1;
    if (own) { var ls = lerp(1, num(lk.l.fit, lk.l.s) * H / (TALL[sh.prop] || 100) / s, lk.w); c.translate(lerp(x, lk.l.x * W, lk.w), lerp(y, lk.l.y * H, lk.w)); c.scale(ls, ls); c.translate(-x, -y); }
    glow(c, x, y, 420, cur.set ? cur.set.tm.rim : '#ffd27a', 0.45);
    if (sh.trickle) {                          // sand runs out below the thing
      var tq, ti, tw = clamp((cur.t - 0.5) / 0.6, 0, 1); poly(c, [x - 13, y + 60, x + 13, y + 60, x + 9, y + 60 + 900 * tw, x - 9, y + 60 + 900 * tw], '#e8c98a'); poly(c, [x - 7, y + 60, x - 1, y + 60, x - 2, y + 60 + 900 * tw, x - 6, y + 60 + 900 * tw], '#f7e3b4');
      for (ti = 0; ti < 40; ti++) { tq = (hash(ti) + cur.t * 0.7) % 1; if (tq < tw) disc(c, x + (hash(ti * 3) - 0.5) * (26 + tq * 40), y + 60 + tq * 700, 2 + hash(ti * 5) * 3.4, ti % 3 ? '#e8c98a' : '#fbeecb'); }
    }
    if (!calm()) { c.save(); c.translate(x, y); c.rotate(cur.t * 0.06); for (var i = 0; i < 12; i++) { c.rotate(TAU / 12); poly(c, [0, 0, -46, -760, 46, -760], 'rgba(255,240,205,.045)'); } c.restore(); }
    if (sh.belt) {                              // a conveyor belt runs under the thing
      var bw = 300, bx = -((cur.t * (calm() ? 0 : 60)) % 110), k; poly(c, [-80, y - bw / 2, W + 80, y - bw / 2 - 8, W + 80, y + bw / 2 + 8, -80, y + bw / 2], '#3b3358'); poly(c, [-80, y - bw / 2, W + 80, y - bw / 2 - 8, W + 80, y - bw / 2 + 16, -80, y - bw / 2 + 24], '#a9a2c4'); poly(c, [-80, y + bw / 2 - 20, W + 80, y + bw / 2 - 12, W + 80, y + bw / 2 + 8, -80, y + bw / 2], '#231a3c');
      for (k = -1; k * 110 < W + 200; k++) { poly(c, [bx + k * 110, y - bw / 2 + 24, bx + k * 110 + 5, y - bw / 2 + 24, bx + k * 110 + 5, y + bw / 2 - 18, bx + k * 110, y + bw / 2 - 18], 'rgba(20,12,40,.55)'); poly(c, [bx + k * 110 + 8, y - bw / 2 + 24, bx + k * 110 + 34, y - bw / 2 + 24, bx + k * 110 + 20, y + bw / 2 - 18, bx + k * 110 + 8, y + bw / 2 - 18], 'rgba(190,180,230,.08)'); }
    }
    c.save(); c.translate(x + Math.sin(cur.t * 1.1) * 5 * w0, y + Math.sin(cur.t * 1.7) * 7 * w0 + (1 - e) * 130 + (sh.prop === 'bike' ? 75 * s : 0));
    var f = sh.hand && castOf(run.ep, sh.hand);
    var ha = f && closeArt('hand'); if (ha) closePut(c, ha, 1); else if (f) { var sl = f.top || '#666666', bare = f.outfit === 'overalls' || f.outfit === 'apron' || f.outfit === 'dress' || f.outfit === 'shirt'; c.lineCap = 'round'; c.save(); c.scale(4, 4); limb(c, 88, 138, 31, 50, 36, bare ? 27 : 33, bare ? f.skin : sl, 21, 26); if (!bare) limb(c, 40, 64, 28, 46, 35, 33, shade(sl, -0.25), 71, 8); c.restore(); c.save(); c.translate(80, 146); paintedHand(c, 0, 0, -2.2, 1, 'back', f, 5.6); c.restore(); }
    var pid = sh.frozen && sh.prop === 'cup' && !painted('cup') ? 'teastream' : sh.prop || 'letter', p2 = sh.prop2; if (typeof p2 === 'string') p2 = { id: p2 }; if (pid === 'teastream') c.translate(0, -70);
    if (p2) {                                   // a second thing slides in beside the first: { id, at, from: 'right'|'left'|'top', x, y, s } (x, y in widths of the first)
      var u2 = easeOut(clamp((cur.t / cur.dur - num(p2.at, 0.4)) / 0.22, 0, 1)), sd = num(p2.x, 1.05), far = p2.from === 'left' ? -1 : 1;
      c.translate(-u2 * sd * 50 * s * 0.5, 0); if (u2 > 0) { c.save(); c.translate(sd * 100 * s + (p2.from === 'top' ? 0 : far * (1 - u2) * W), num(p2.y, 0.1) * 100 * s - (p2.from === 'top' ? (1 - u2) * 700 : 0)); c.scale(s * num(p2.s, 0.7), s * num(p2.s, 0.7)); if (!propSprite(c, p2.id)) drawProp(c, p2.id, cur.t + 0.6, { insert: true }); c.restore(); }
    }
    c.rotate(num(sh.rot, 0) + (sh.frozen ? 0 : Math.sin(cur.t * 0.9) * 0.025)); c.scale(s, s); if (closeProp(c, pid)) { } else if (sh.rider || sh.light || !propSprite(c, pid)) drawProp(c, pid, sh.frozen ? 0.6 : cur.t + 0.6, { frozen: !!sh.frozen, insert: true, open: sh.open, px: s * view.k * view.dpr, rider: sh.rider, light: sh.light });
    c.restore();
    if (ha && (ha = closeArt('thumb'))) { c.save(); c.translate(x + Math.sin(cur.t * 1.1) * 5 * w0, y + Math.sin(cur.t * 1.7) * 7 * w0 + (1 - e) * 130); closePut(c, ha, 1); c.restore(); } else if (f) { c.save(); c.translate(x + 74, y + 142); c.rotate(-0.5); var sk = f.scarf ? '#5a4330' : f.skin; for (i = 0; i < 4; i++) { c.save(); c.translate(-34 + i * 33, 40 + Math.abs(i - 1) * 6); c.scale(4.6, 4.6); limb(c, 7, 13, 0, 1, 8.4, 7.6, sk, 5 + i, 6); limb(c, 0.6, 2, -6.4, -6.4 + i * 0.7, 7.4, 5.4, sk, 15 + i, 5); c.restore(); } c.restore(); }
    if (sh.label) { var tx = plain(T(sh.label).main), pxs = 44, ll = sh.prop === 'letter' ? num(sh.s, 1) : 1; c.save(); c.translate(x - (p2 ? u2 * sd * 50 * s * 0.5 : 0), y + (sh.prop === 'letter' ? -88 * ll : 6)); c.rotate(-0.06); c.scale(ll, ll); c.font = '700 ' + pxs + 'px Georgia,"Times New Roman",serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; var w = c.measureText(tx).width; if (w > 380) c.scale(380 / w, 380 / w); c.globalAlpha = clamp((cur.t - 0.4) / 0.5, 0, 1); if (sh.prop !== 'letter' && sh.prop !== 'book') box(c, -w / 2 - 18, -34, w + 36, 66, 6, '#f3e6c4', '#6b4a22', 3); c.fillStyle = '#3a1f10'; c.fillText(tx, 0, 0); c.restore(); }
  }
  // a boss of the ride in the picture: shot field `boss` { type, x (-1..1), to (where it goes), m: pixels per metre, up: metres above the ground, down: beaten, flip, sil: 0..1 dark in the haze }
  var bossCv = null;
  function drawBossIn(c, W) {
    if (Array.isArray(cur.sh.boss)) { var all = cur.sh.boss; all.forEach(function (z) { cur.sh.boss = z; try { drawBossIn(c, W); } catch (e) { log(e); } }); cur.sh.boss = all; return; }
    var q = cur.sh.boss, B = RB.cine, tm = cur.set && cur.set.tm, u, x, y, k, w, h, g, m, sil, a; if (!q || !B || !B.drawBoss || !tm || !RB.bossArt) return;
    u = clamp(cur.t / cur.dur, 0, 1); u = u * u * (3 - 2 * u); k = view.pt || W < 900 ? 0.72 : 1; m = num(q.m, 40) * k * lerp(1, num(q.grow, 1.03), u); x = W / 2 + lerp(num(q.x, 0.3), num(q.to, num(q.x, 0.3)), u) * Math.min(W * 0.5, 640); y = gyOf() + num(q.dy, 0); sil = num(q.sil, 0);
    a = Math.min(1.25, view.k * view.dpr); w = Math.round(W * a); h = Math.round(H * a); if (!bossCv) bossCv = mkCanvas(w, h); if (bossCv.width !== w || bossCv.height !== h) { bossCv.width = w; bossCv.height = h; }
    g = bossCv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h); g.setTransform(a, 0, 0, a, 0, 0);
    if (q.flip) { g.translate(2 * x, 0); g.scale(-1, 1); } B.drawBoss(g, q.type, x, y - num(q.up, 0) * m + (q.up ? Math.sin(cur.t * 1.3) * 7 : 0), m, calm() ? 2 : cur.t, !!q.down, true, q.form);
    g.setTransform(a, 0, 0, a, 0, 0); g.globalCompositeOperation = 'source-atop'; if (tm.aa > 0.03) { g.fillStyle = rgba(tm.amb, tm.aa * 0.5); g.fillRect(0, 0, W, H); } if (sil) { g.fillStyle = rgba(mix('#1c1016', tm.haze, 0.3), sil); g.fillRect(0, 0, W, H); }
    g.fillStyle = lg(g, 0, y - 150, 0, y + 20, [0, 'rgba(14,8,16,0)', 1, 'rgba(14,8,16,.34)']); g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    if (sil > 0.3) { c.save(); c.globalCompositeOperation = 'screen'; sunGlow(c, x, y - 190, 560, tm.sun ? tm.hor : '#ff9a5a', 0.3); c.restore(); }
    if (!q.up) { oval(c, x, y + 4, num(q.foot, 5) * m * 1.05, 17, 'rgba(16,8,12,.2)'); oval(c, x, y + 3, num(q.foot, 5) * m * 0.92, 12, 'rgba(16,8,12,.26)'); oval(c, x, y + 2, num(q.foot, 5) * m * 0.76, 7, 'rgba(16,8,12,.3)'); }
    c.drawImage(bossCv, 0, 0, W, H); if (!calm() && !cur.room) { c.save(); for (var i = 0; i < 7; i++) { var v = (hash(i * 3.1) + cur.t * 0.09) % 1; c.globalAlpha = 0.34 * Math.sin(v * PI); c.drawImage(puffOf(i, dustCol(tm, cur.vis)), x + (hash(i * 7) - 0.5) * 11 * m - 150 + v * 60, y - 52 - v * 26, 300, 92); } c.restore(); }
  }
  function drawPeople(only) {
    var W = view.W, q = Math.min(low ? 0.9 : 1.6, view.k * view.dpr), w = Math.round((W + 2 * PMX) * q), h = Math.round((H + 2 * PMY) * q);
    if (!people) people = mkCanvas(w, h); if (people.width !== w || people.height !== h) { people.width = w; people.height = h; }
    var g = people.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(q, 0, 0, q, PMX * q, PMY * q); return g;
  }
  function render(dt) {
    var c = dom.cv.getContext('2d'), W = view.W, sh = cur.sh, base = view.dpr * view.k, u = clamp(cur.t / cur.dur, 0, 1), still = calm(), type = sh.type;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = '#050407'; c.fillRect(0, 0, dom.cv.width, dom.cv.height); c.setTransform(base, 0, 0, base, 0, 0); c.lineCap = 'round'; c.lineJoin = 'round';
    if (type === 'black') { grade(c, W, u); return; }
    // camera
    var N = cur.cam, v = cur.lens = camApi().at(N, cur.t, cur.dur, { reduced: still, tone: sh.tone || run.ep.tone }), z = v.z, pX = cur.pan0 + v.x, pY = v.y, rot = v.rot, bz = v.bz, flat = N.angle === 'top' || N.angle === 'aerial';
    if (N.move === 'track') pX -= cur.pan0;
    var lk = linkNow(); if (lk) { z = 1 + (z - 1) * (1 - lk.w); bz = 1 + (bz - 1) * (1 - lk.w); pX *= 1 - lk.w; pY *= 1 - lk.w; rot *= 1 - lk.w; }
    if (cur.shake > 0) { cur.shake = Math.max(0, cur.shake - dt); if (!still) { pX += (Math.random() - 0.5) * cur.shake * 0.3; pY += (Math.random() - 0.5) * cur.shake * 0.5; rot += (Math.random() - 0.5) * cur.shake * 0.02; } }
    var shx = cur.shake && !still ? (Math.random() - 0.5) * cur.shake * 34 : 0, focus = v.far >= 0.99, bgz = z * bz * (N.size === 'ews' || N.size === 'ws' ? 1 : (/^(fs|mws|cowboy)$/.test(N.size) ? 1.12 : (N.focus === 'deep' || N.focus === 'split' || N.focus === 'rack' ? 1.4 : 1.16)));
    c.save(); c.translate(W / 2 + shx, 330); c.rotate(rot); c.translate(-W / 2, -330);
    if (type === 'split') { drawSplit(c, W, dt, z); c.restore(); grade(c, W, u); return; }
    if (flat) { drawSet(c, cur.set, W, pX, pY, z, false); if (type === 'insert') { c.save(); insertShot(c, W); c.restore(); } else drawFlat(c, W, z, N.angle === 'aerial'); weather(c, sh.weather || run.ep.weather, W, cur.t + 3); linkShape(c, true); linkShape(c, false); c.restore(); lensAfter(c, W, N, v); grade(c, W, u); return; }
    if (cur.vis) drawVista(c, W, pX, pY, z); else drawSet(c, cur.set, W, pX, pY, focus ? z * bz : bgz, focus, cur.hor);
    if (sh.storm && !cur.vis && RB.renderWeather && RB.renderWeather.storm && !low) { c.save(); try { RB.renderWeather.storm(c, W, H, { t: cur.t + 4, k: num(sh.storm, 0.9), horizon: cur.vis ? cur.vis.HY / H : 0.72 + cur.hor, flip: sh.dir === 'left', night: cur.set.tm.stars ? 1 : 0, over: true }); } catch (e) { log(e); } c.restore(); }
    if (v.far > 0.02 && !focus) { c.save(); c.globalAlpha = v.far; drawSet(c, cur.set, W, pX, pY, bgz / 1.3, true, cur.hor); c.restore(); }
    if (!(cur.vis && (sh.weather || run.ep.weather) === 'dust')) weather(c, sh.weather || run.ep.weather, W, cur.t + 3);      // the wide pictures have their own sand
    linkShape(c, true);
    if (type === 'insert') { c.save(); insertShot(c, W); c.restore(); }
    else {
      c.save(); c.translate(W / 2, 330); c.scale(z, z); c.translate(-W / 2 - pX * 60, -330 - pY * 30);
      if (sh.lake && type === 'wide' && cur.set) lakeBand(c, W, sh.lake); if (cur.vis && cur.vis.inside && (cur.set.tm.mono || cur.vis.floor) && !sh.ride) { var fx = cur.people[0] && cur.people[0].a && cur.people[0].a.x || W / 2; c.save(); c.translate(fx, cur.vis.GY - 20); c.scale(1.5, 0.7); sunGlow(c, 0, 0, 420, cur.set.tm.mono ? cur.set.tm.sun[3] : '#ffe2b0', cur.set.tm.mono ? 0.62 : 0.34); c.restore(); }
      var gg = groundLink(); if (gg && gg.w > 0.01 && cur.set) { c.save(); c.globalAlpha = Math.min(1, gg.w * 1.4); pGround(c, W, lerp(H + 40, gg.y - 7, gg.w), cur.set.tm.stars ? '#6a5a58' : '#8d7a60', cur.set.tm, 31); c.restore(); }
      if (sh.boss) drawBossIn(c, W);
      drawProps(c, false);
      if (type !== 'wide' && N.size !== 'fs' && !/^(cu|ecu)$/.test(N.size)) radioStand(c, cur.people.filter(function (p) { return p.a.c.rig === 'radio' && p.a.a > 0.5 && !p.enter && !p.exit; }).map(function (p) { return { x: p.a.x, y: p.a.y, w: 190 * p.a.s }; }));      // a radio that speaks stands on a wall or a table
      var g = drawPeople(); if (type === 'wide' || N.size === 'fs') cur.people.forEach(function (p) { if (cur.vis && !cur.vis.inside) longShadow(c, p.a.x, p.y, 330 * p.s, 74 * p.s); oval(c, p.a.x, p.y + 2, 46 * p.s, 9 * p.s, 'rgba(20,10,14,.35)'); });
      if (sh.ride && type !== 'insert') drawRide(c, g);
      var ice = cur.people.filter(function (p) { return p.a.frozen; });
      function one(p) { p.a.turn += v.turn; p.a.draw(g); p.a.turn -= v.turn; }
      if (ice.length) { ice.forEach(one); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(112,134,160,.62)'; g.fillRect(0, 0, people.width, people.height); g.restore(); }
      cur.people.forEach(function (p) { if (!p.a.frozen) one(p); }); light(c, W, 1, cur.set.tm);
      if (ice.length || sh.frozen) hangingDust(c, W);
      var ov = (type === 'over' || N.frame === 'dirty') && castOf(run.ep, sh.over || 'rider'), dx = Math.sin(cur.t * 1.2) * 3; if (ov) { if (N.frame === 'hip') hipShape(c, ov, W, N.dir); else { var dd = N.dir < 0 || (sh.dir == null && facing(sh.who) > 0) ? -1 : 1; fromBehind(c, ov, (N.frame === 'dirty' ? W * (dd < 0 ? 1.0 : 0) : W * (view.pt ? (dd < 0 ? 0.92 : 0.08) : (dd < 0 ? 0.83 : 0.17))) + dx, N.frame === 'dirty' ? 520 : 400, view.pt ? 2.9 : 3.5, cur.set.tm.rim, dd); } }
      drawProps(c, true);
      c.restore();
    }
    if (cur.vis) vistaFront(c, W, pX, pY, z);
    if (sh.mono) monoOver(c, W); if (sh.rain && type === 'wide') weather(c, 'rain', W, cur.t + 3);
    if (!low && type === 'wide' && !cur.linkIn && !cur.linkOut && !cur.vis && (cur.set.inside || /^(mine|cave|hypogeum|nero)$/.test(sh.set || run.ep.set))) drawFrame(c, W, 3 + run.n % 3, 0.9);
    linkShape(c, false);
    if (type === 'pov') { c.save(); goggleMask(c, W); line(c, W * 0.2, 130, W * 0.3, 60, 'rgba(255,255,255,.22)', 9); line(c, W * 0.61, 150, W * 0.72, 70, 'rgba(255,255,255,.18)', 9); c.restore(); }
    c.restore();
    if (sh.frozen && type === 'insert') hangingDust(c, W);
    var fk = sh.flicker != null ? sh.flicker : (!sh.set || sh.set === run.ep.set ? run.ep.flicker : 0); if (fk) flicker(c, W, num(fk, 1));
    lensAfter(c, W, N, v);
    grade(c, W, u);
  }
  // a lamp that is dying: soft dips of the light (two to three in a second at most, never a strobe); reduced motion = one steady dim
  function flicker(c, W, k) { var t = cur.t, n = Math.floor(t * 2.6), d = calm() ? 0.25 : (hash(n * 7 + 3) > 0.45 ? Math.sin(((t * 2.6) % 1) * PI) * (0.3 + hash(n) * 0.4) : 0) + 0.06; rect(c, -60, -60, W + 120, H + 120, 'rgba(10,6,24,' + clamp(d * k, 0, 0.7).toFixed(3) + ')'); }
  function goggleMask(c, W) {          // one wide lens with the bridge of the nose, dirt at the edge
    var l = W * (view.pt ? 0.03 : 0.07), r = W - l, m = W / 2, t = 52, b = 612;
    c.beginPath(); c.rect(-40, -40, W + 80, H + 80); c.moveTo(l + 150, t); c.quadraticCurveTo(l, t, l, t + 170); c.lineTo(l + 14, b - 190); c.quadraticCurveTo(l + 30, b, l + 210, b); c.quadraticCurveTo(m - 90, b, m - 46, b - 74); c.quadraticCurveTo(m, b - 128, m + 46, b - 74); c.quadraticCurveTo(m + 90, b, r - 210, b); c.quadraticCurveTo(r - 30, b, r - 14, b - 190); c.lineTo(r, t + 170); c.quadraticCurveTo(r, t, r - 150, t); c.closePath();
    c.fillStyle = 'rgba(18,11,9,.96)'; c.fill('evenodd'); c.strokeStyle = '#6d4a2a'; c.lineWidth = 9; c.stroke(); c.strokeStyle = 'rgba(255,214,150,.35)'; c.lineWidth = 2.5; c.stroke();
    poly(c, [l + 60, t + 60, l + 190, t + 26, l + 120, t + 190, l + 50, t + 230], 'rgba(255,255,255,.07)'); poly(c, [m + 120, t + 24, m + 210, t + 24, m + 70, t + 330, m + 20, t + 330], 'rgba(255,255,255,.05)');
    for (var i = 0; i < 46; i++) { var a = hash(i) * TAU, u = 0.78 + hash(i + 9) * 0.2; oval(c, m + Math.cos(a) * (m - l) * u, (t + b) / 2 + Math.sin(a) * (b - t) / 2 * u, 1.5 + hash(i * 3) * 6, 1 + hash(i * 5) * 3, 'rgba(190,150,100,.22)', a); }
  }
  function drawSplit(c, W, dt, z) {
    var sh = cur.sh, i, sk = 46;
    for (i = 0; i < 2; i++) {
      var p = cur.people[i]; if (!p) continue;
      c.save(); c.beginPath(); if (i === 0) { c.moveTo(-60, -60); c.lineTo(W / 2 + sk, -60); c.lineTo(W / 2 - sk, H + 60); c.lineTo(-60, H + 60); } else { c.moveTo(W / 2 + sk, -60); c.lineTo(W + 60, -60); c.lineTo(W + 60, H + 60); c.lineTo(W / 2 - sk, H + 60); } c.closePath(); c.clip();
      drawSet(c, i ? cur.set2 : cur.set, W, i ? 0.6 : -0.6, 0, z, true); c.fillStyle = rgba(colOf(p.a.id), 0.13); c.fillRect(0, 0, W, H);
      var g = drawPeople(); p.a.draw(g); light(c, W, 1, (i ? cur.set2 : cur.set).tm);
      if (sh.radio && i === (sh.radioSide === 'other' ? 1 : 0)) { for (var y = 0; y < H; y += 7) rect(c, 0, y + (cur.t * 40) % 7, W, 2, 'rgba(0,0,0,.18)'); if (!calm()) for (y = 0; y < 5; y++) rect(c, 0, hash(Math.floor(cur.t * 12) + y) * H, W, 3 + hash(y) * 5, 'rgba(255,255,255,.1)'); }
      c.restore();
    }
    line(c, W / 2 + sk, -60, W / 2 - sk, H + 60, '#120b0a', 17); line(c, W / 2 + sk, -60, W / 2 - sk, H + 60, '#f2c65a', 5);
  }
  function grade(c, W, u) {
    var tn = TONE_TINT[cur.sh.tone || run.ep.tone]; if (tn) { c.save(); c.globalCompositeOperation = 'soft-light'; c.fillStyle = rgba(tn[0], tn[1] * 4); c.fillRect(0, 0, W, H); c.restore(); }
    if (run.o.panel) { if (cur.flash > 0.01) { rect(c, 0, 0, W, H, 'rgba(255,248,230,' + clamp(cur.flash, 0, 1).toFixed(3) + ')'); cur.flash *= 0.86; } return; }      // the other player brings its own lens
    c.fillStyle = rg(c, W / 2, 340, 260, W * 0.72, [0, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,.55)']); c.fillRect(0, 0, W, H);
    if (!view.pt) { c.fillStyle = lg(c, 0, 480, 0, H, [0, 'rgba(0,0,0,0)', 1, cur.room ? 'rgba(0,0,0,.46)' : 'rgba(0,0,0,.62)']); c.fillRect(0, 480, W, H - 480); }
    if (!low && !calm()) { if (!grain) { grain = mkCanvas(160, 160); var g = grain.getContext('2d'), d = g.createImageData && g.createImageData(160, 160), i; if (d && d.data) for (i = 0; i < d.data.length; i += 4) { var v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 9; } if (d && d.data) g.putImageData(d, 0, 0); } var ox = -Math.random() * 160, oy = -Math.random() * 160; for (var x = ox; x < W; x += 320) for (var y = oy; y < H; y += 320) c.drawImage(grain, x, y, 320, 320); }
    if (cur.flash > 0.01) { rect(c, 0, 0, W, H, 'rgba(255,248,230,' + clamp(cur.flash, 0, 1).toFixed(3) + ')'); cur.flash *= 0.86; }
    if (run.film) return;
    var bars = (view.pt ? 14 : 34) * (run.n === 0 ? easeOut(cur.t / 0.8) : 1); rect(c, 0, 0, W, bars, '#000000'); if (!view.pt) rect(c, 0, H - bars, W, bars, '#000000');
    var f = run.n === 0 ? clamp(1 - cur.t / 0.7, 0, 1) : (cur.sh.type === 'wide' || cur.sh.type === 'black' ? clamp(1 - cur.t / 0.22, 0, 1) : 0); if (f > 0) rect(c, 0, 0, W, H, 'rgba(0,0,0,' + f.toFixed(3) + ')');
  }

  // =================================================================== camera fields of a shot (w4/SHOTS.md) → layout and lens
  function camApi() { var q = RB.cine && RB.cine.cam; return q && q.norm && q.at ? q : CAM; }
  var SCALE = { ews: 0.24, ws: 0.62, fs: 1.66, mws: 1.88, cowboy: 2.04, ms: 2.2, mcu: 2.6, cu: 3.4, ecu: 7.6 };      // scale of the figure rig (345 units high)
  // a shot without type finds its own; a size that contradicts the type wins
  function shotType(sh) {
    var t = sh.type, z = sh.size, f = sh.frame; if (t && (SIDE[t] || t === 'black' || t === 'split' || t === 'insert' || t === 'reaction')) return t;
    if (f === 'insert') return 'insert'; if (f === 'pov') return 'pov'; if (f === 'ots' || f === 'hip') return 'over'; if (f === 'two' && z !== 'ews' && z !== 'ws') return 'two';
    if (z === 'ews' || z === 'ws') return 'wide'; if ((z === 'cu' || z === 'ecu') && t !== 'two' && t !== 'over') return 'close';
    if (z) return !t || t === 'wide' || t === 'close' ? 'medium' : t;
    return t || (sh.prop && !sh.who && !sh.chars ? 'insert' : (sh.chars ? 'medium' : (sh.who ? 'close' : 'wide')));
  }
  var FLAT = { coast: '#b99a66', city: '#a08c70', night: '#5d5a68', harbour: '#8d7c68', cliffs: '#a89468', desert: '#c89a58', temple: '#b59a6c', storm: '#6f6a64', mine: '#4d4038', cave: '#5a4c44', hypogeum: '#7a4030', isole: '#8f9a68', tempesta: '#5f6670', arca: '#6a4a3a', assedio: '#a27e52', futuro: '#4a5268', orologio: '#8a6238', officina: '#5e5248', cucina: '#a8663f', cafe: '#6a4230', mare: '#2c6f8e', strada: '#9a7e54', chiesa: '#6e5a50', nero: '#15101a' };
  // the ground straight from above ('top') or an island and its coast from high up ('aerial')
  function flatSet(name) {
    var q = name.split(':'), air = q[0] === '_aerial', base = FLAT[q[1]] || '#b08a58';
    return { time: (SETS[q[1]] || {}).time || 'day', planes: [[0.04, function (c, W, tm) {
      var i, a, x, y, k, col = land(base, tm, 0.04);
      if (!air) {
        rect(c, 0, -80, W, 900, col);
        for (i = 0; i < 240; i++) { x = hash(i * 3) * W; y = hash(i * 7) * 900 - 80; k = hash(i * 11); oval(c, x, y, 14 + k * 90, 4 + k * 16, rgba(shade(col, (hash(i) - 0.5) * 0.34), 0.34), 0.35 + hash(i * 2) * 0.3); }
        if (q[1] !== 'mare') for (k = 0; k < 2; k++) for (i = 0; i < 70; i++) { x = W * i / 69; y = 420 + k * 20 + Math.sin(i * 0.09) * 60; c.save(); c.translate(x, y); c.rotate(Math.cos(i * 0.09) * 0.3); rect(c, -5, -4, 7, 8, rgba(shade(col, -0.42), 0.55)); c.restore(); }
        for (i = 0; i < 46; i++) { x = hash(i * 5 + 1) * W; y = hash(i * 9 + 2) * 860 - 60; k = 3 + hash(i) * 13; oval(c, x + k * 0.5, y + k * 0.4, k * 1.2, k * 0.8, 'rgba(20,10,20,.35)'); poly(c, [x - k, y, x - k * 0.2, y - k * 0.8, x + k, y - k * 0.2, x + k * 0.6, y + k * 0.7, x - k * 0.6, y + k * 0.6], shade(col, 0.16 + hash(i) * 0.12)); }
      } else {
        var sea = land('#1f6480', tm, 0.12); rect(c, 0, -80, W, 900, sea);
        for (i = 0; i < 130; i++) { x = hash(i * 3) * W; y = hash(i * 7) * 900 - 80; line(c, x, y, x + 30 + hash(i) * 60, y - 6, rgba(shade(sea, 0.3), 0.3), 1.6); }
        function isle2(cx, cy, r, s) { var P = []; for (i = 0; i < 44; i++) { a = i / 44 * TAU; k = r * (0.72 + 0.34 * hash(Math.floor(i / 2) * 3.3 + s) + 0.1 * hash(i * 1.7 + s)); P.push(cx + Math.cos(a) * k * 1.75, cy + Math.sin(a) * k * 0.82); } return P; }
        [[0.46, 420, 285, 3], [0.9, 120, 90, 9], [0.76, 210, 34, 5]].forEach(function (z) {
          var P = isle2(W * z[0], z[1], z[2], z[3]), O = P.map(function (v, j) { return j % 2 ? z[1] + (v - z[1]) * 1.07 : W * z[0] + (v - W * z[0]) * 1.05; }); poly(c, O, rgba(shade(sea, 0.45), 0.6)); poly(c, P.map(function (v, j) { return j % 2 ? v + 10 : v + 6; }), shade(col, -0.5)); poly(c, P, col);
          c.save(); c.beginPath(); for (i = 0; i < P.length; i += 2) c.lineTo(P[i], P[i + 1]); c.closePath(); c.clip();
          for (i = 0; i < 90; i++) { x = W * z[0] + (hash(i * 3 + z[3]) - 0.5) * z[2] * 3.6; y = z[1] + (hash(i * 7 + z[3]) - 0.5) * z[2] * 1.7; poly(c, [x, y, x + 34, y - 7, x + 42, y + 15, x + 5, y + 21], rgba(i % 3 ? shade(col, (hash(i) - 0.5) * 0.4) : land('#7d8a4a', tm, 0.1), 0.6)); }
          for (i = 0; i < 80; i++) { x = W * z[0] + (hash(i * 13) - 0.4) * z[2] * 1.4; y = z[1] + (hash(i * 17) - 0.5) * z[2] * 0.8; k = 3 + hash(i) * 6; rect(c, x + 2, y + 3, k, k, 'rgba(20,10,20,.4)'); rect(c, x, y, k, k, tm.lamps && hash(i * 5) > 0.5 ? '#ffd27a' : land('#efdcb2', tm, 0.08)); }
          line(c, W * z[0] - z[2] * 1.5, z[1] + 20, W * z[0] + z[2] * 1.4, z[1] - 40, rgba(shade(col, 0.35), 0.8), 4); c.restore();
        });
      }
    }]] };
  }
  function topPerson(c, a, x, y, s) {
    var f = a.c, col = f.top || '#555555', h = f.hat === 'helmet' ? '#5d6b3a' : (f.hat && f.hat !== 'none' ? f.accent : (f.hair || f.skin)); c.save(); c.translate(x, y); c.scale(s, s);
    oval(c, 46, 34, 74, 30, 'rgba(16,8,20,.4)', 0.6); oval(c, 0, 0, 54 * (f.build || 1), 27, shade(col, -0.25)); oval(c, -2, -3, 50 * (f.build || 1), 23, col); if (f.scarf) { c.strokeStyle = f.accent; c.lineWidth = 13; c.beginPath(); c.moveTo(0, 6); c.quadraticCurveTo(-30, 30 + Math.sin(a.t * 3) * 5, -64, 26 + Math.sin(a.t * 3 + 1) * 9); c.stroke(); }
    disc(c, 2, 3, 28, shade(h, -0.35)); disc(c, 0, 0, 27, h); oval(c, -8, -9, 11, 8, shade(h, 0.22)); c.restore();
  }
  function drawFlat(c, W, z, air) {
    c.save(); c.translate(W / 2, 360); c.scale(z, z); c.translate(-W / 2, -360); var k = air ? 0.12 : 0.62;
    cur.props.forEach(function (p) { var g = p.go || {}, u = clamp(cur.t / cur.dur, 0, 1), x = px(lerp(num(p.x, 0), num(g.x, num(p.x, 0)), u)), y = 420 - lerp(num(p.y, 0), num(g.y, num(p.y, 0)), u) * 380, s = num(p.s, 1) * (air ? 0.2 : 0.9), lk = linkNow(), lw = 0; if (lk && lk.l.prop === p.id) { lw = lk.w; x = lerp(x, lk.l.x * W, lw); y = lerp(y, (lk.l.y + (p.id === 'bike' ? lk.l.s / 2 : 0)) * H, lw); s = lerp(s, lk.l.s * H / (TALL[p.id] || 100), lw); if (p.id === 'bike' && lw > 0.03) { c.save(); c.globalAlpha = Math.min(1, lw * 1.6); c.translate(x, y); c.scale(s, s); drawProp(c, 'bike', cur.t, { rider: p.rider, spin: cur.t * 9 }); c.restore(); if (lw > 0.6) return; } }
      c.save(); if (p.id === 'bike') c.globalAlpha = 1 - lw; c.translate(x, y); c.scale(s, s); if (p.id === 'bike') oval(c, 14, 14, 52, 46, 'rgba(16,8,20,.3)'); else oval(c, 5, 30, 46, 13, 'rgba(16,8,20,.32)'); if (p.id === 'bike') { box(c, -92, -9, 184, 18, 8, '#1a1512'); rect(c, -40, -13, 84, 26, '#7a3226'); line(c, 44, -44, 44, 44, '#26201c', 9); } else drawProp(c, p.id, cur.t, {}); c.restore(); });
    cur.people.forEach(function (p, i) { topPerson(c, p.a, px(num(p.q.x, -0.2 + i * 0.4)), 400 - num(p.q.y, 0) * 380, num(p.q.s, 1) * k * 1.4); }); c.restore();
  }
  function hipShape(c, f, W, d) {        // somebody close to the camera, from behind, cut at the hip; the hand hangs free
    var B = f.build || 1, k = shade(f.top || '#333333', -0.76), b = shade(f.bottom || '#222222', -0.8), sk = shade(f.skin, -0.62); c.save(); if (d < 0) { c.translate(W, 0); c.scale(-1, 1); } c.translate(W * 0.13, 0); c.scale(B, 1);
    c.fillStyle = b; c.beginPath(); c.moveTo(-190, 260); c.lineTo(112, 260); c.quadraticCurveTo(150, 520, 122, 800); c.lineTo(-200, 800); c.closePath(); c.fill();
    c.fillStyle = k; c.beginPath(); c.moveTo(-230, -40); c.lineTo(112, -40); c.quadraticCurveTo(86, 140, 128, 330); c.quadraticCurveTo(0, 380, -230, 346); c.closePath(); c.fill(); rect(c, -200, 236, 300, 26, shade(k, -0.4));
    c.strokeStyle = shade(k, 0.12); c.lineWidth = 74; c.beginPath(); c.moveTo(112, -30); c.quadraticCurveTo(206, 130, 188, 330); c.stroke(); oval(c, 186, 384, 34, 46, sk, 0.12); for (var i = 0; i < 4; i++) line(c, 166 + i * 14, 404, 170 + i * 15 + Math.sin(cur.t * 2 + i) * 3, 446 - Math.abs(i - 1.5) * 6, sk, 14); c.restore();
  }
  var tiny = null;
  function smallCopy() { var w = 160, h = Math.round(160 * dom.cv.height / dom.cv.width); if (!tiny) tiny = mkCanvas(w, h); if (tiny.width !== w || tiny.height !== h) { tiny.width = w; tiny.height = h; } var g = tiny.getContext('2d'); g.globalCompositeOperation = 'copy'; g.imageSmoothingEnabled = true; g.drawImage(dom.cv, 0, 0, w, h); return tiny; }
  function lensAfter(c, W, n, v) {       // soft memory, toy-like focus, whip smear: all from one tiny copy of the frame
    if (low && !v.smear) return; var t, i;
    if (v.soft > 0.02) { t = smallCopy(); c.save(); c.globalAlpha = v.soft * 0.75; c.drawImage(t, 0, 0, W, H); c.globalCompositeOperation = 'screen'; c.globalAlpha = v.soft * 0.35; c.drawImage(t, 0, 0, W, H); c.restore(); }
    if (n.focus === 'tilt') { t = smallCopy(); [[0, 0.2, 1], [0.2, 0.32, 0.55], [0.7, 0.82, 0.55], [0.82, 1, 1]].forEach(function (q) { c.save(); c.globalAlpha = q[2]; c.drawImage(t, 0, q[0] * t.height, t.width, (q[1] - q[0]) * t.height, 0, q[0] * H, W, (q[1] - q[0]) * H); c.restore(); }); }
    if (v.smear > 0.05) { c.save(); for (i = 1; i < 7; i++) { c.globalAlpha = 0.34 * v.smear; c.drawImage(dom.cv, 0, 0, dom.cv.width, dom.cv.height, -i * 40 * v.smear * n.dir, 0, W, view.k * view.dpr ? dom.cv.height / (view.k * view.dpr) : H); } c.restore(); }
  }
  function hangingDust(c, W) { for (var i = 0; i < 70; i++) { var x = hash(i * 3 + 1) * W, y = 60 + hash(i * 7) * 560, r = 1.2 + hash(i) * 3.4; oval(c, x, y, r * 1.5, r, 'rgba(214,224,236,' + (0.22 + hash(i * 5) * 0.4).toFixed(2) + ')', hash(i) * 3); } c.fillStyle = 'rgba(120,150,180,.08)'; c.fillRect(0, 0, W, H); }
  // camera advice for the writers, separate from real mistakes
  function advice(ep, bad) {
    var plan = filmPlan(ep), A = camApi(), N = plan.map(function (s) { var t = shotType(s), n = A.norm(copyOf(s, { type: t })); n.t = t; n.s = s; return n; }), i, mv = 0, ecu = 0, wide = 0;
    N.forEach(function (n, j) {
      if (n.size === 'ews' || n.size === 'ws') wide++; if (n.t === 'close' && n.size === 'ecu') ecu++; if (n.move !== 'static' && n.s.move) mv++;
      if (j > 1 && n.t !== 'black' && n.size === N[j - 1].size && n.size === N[j - 2].size) bad('shots ' + (j - 2) + '-' + j + ' (film order): three times ' + n.size);
      if (n.t === 'pov') { var f = function (q) { return q && (q.size === 'cu' || q.size === 'ecu' || q.t === 'reaction' || q.t === 'close'); }; if (!f(N[j - 1]) || !f(N[j + 1])) bad('pov (film order ' + j + ') needs a face before and after'); }
      if (n.angle === 'dutch' && !/^(tense|eerie)$/.test(n.s.tone || ep.tone) && !n.s.why) bad('dutch without a reason (why)');
    });
    var front = 0, ids = {}, talk = [];
    function flat2(q) { return q && (q.look === 'cam' || q.turn === 0 || q.turn === 'front'); }
    N.forEach(function (n, j) {
      var s = n.s, L = (s.chars || []).map(function (q) { return typeof q === 'string' ? { id: q } : q; }), f = L.filter(flat2).length + (flat2(s) && !L.some(function (q) { return q.id === s.who && flat2(q); }) ? 1 : 0), b = N[j - 1];
      [s.who, s.who2, s.over, s.other].concat(L.map(function (q) { return q.id; })).forEach(function (q) { if (q && q !== 'radio') ids[q] = 1; });
      if (f || n.t === 'pov') front++; if (f > 1) bad('shot ' + j + ' (film order): ' + f + ' figures look into the camera');
      if (b && !SIDE[n.t] && n.t !== 'black' && n.t !== 'insert' && n.t === b.t && n.size === b.size && s.who === b.s.who && JSON.stringify(s.chars || 0) === JSON.stringify(b.s.chars || 0) && (s.set || '') === (b.s.set || '')) bad('shots ' + (j - 1) + '-' + j + ' (film order): the same arrangement twice');
      if (s.line && s.who && s.who !== 'radio' && !s.look && s.turn == null && L.length < 2 && !s.over) talk.push(j);
    });
    if (front > 1) bad(front + ' frontal shots (at most 1)'); if (Object.keys(ids).length < 2 && talk.length) bad('shot ' + talk[0] + ' (film order): speaks to nobody (look:)');
    if (!wide) bad('no ws or ews'); if (ecu > 2) bad(ecu + ' ecu (at most 2)'); if (N.length && mv / N.length > 0.6) bad(Math.round(mv / N.length * 100) + ' % of the shots move (at most 60)');
  }

  // =================================================================== overlay
  var CSS = [
    '.sl{position:fixed;inset:0;z-index:41;display:none;background:#050407;color:#fff;font-family:var(--f-body,Rubik,system-ui,sans-serif);touch-action:manipulation;-webkit-user-select:none;user-select:none;cursor:pointer;overflow:hidden}',
    '.sl.on{display:block}.sl-cv{position:absolute;left:0;top:0;width:100%;height:100%;display:block}',
    '.sl button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}.sl button:focus-visible{outline:3px solid #7df9ff;outline-offset:2px}',
    '.sl .sl-skip{position:absolute;right:max(10px,env(safe-area-inset-right));top:max(8px,env(safe-area-inset-top));z-index:5;min-height:40px;padding:6px 14px;border-radius:20px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.35);font-size:14px}',
    '.sl-dots{position:absolute;left:max(14px,env(safe-area-inset-left));top:max(18px,env(safe-area-inset-top));display:flex;gap:5px;z-index:4;pointer-events:none}.sl-dots i{width:14px;height:3px;border-radius:2px;background:rgba(255,255,255,.28)}.sl-dots i.on{background:#ffd27a}.sl-dots i.done{background:rgba(255,210,122,.6)}',
    '.sl-title{position:absolute;left:0;right:0;top:calc(var(--scene,100vh)*.3);text-align:center;pointer-events:none;opacity:0;padding:0 16px}.sl-title.show{animation:slTitle 3.6s ease forwards}.sl-title small{display:block;font-size:clamp(11px,1.6vh + .4vw,16px);letter-spacing:.42em;text-indent:.42em;color:#ffd27a;text-transform:uppercase}.sl-title b{display:block;margin-top:.2em;font-family:var(--f-ui,"Russo One",sans-serif);font-weight:400;font-size:clamp(25px,3.2vh + 2.4vw,60px);letter-spacing:.07em;line-height:1.08;text-shadow:0 2px 18px rgba(0,0,0,.8)}.sl-title span{display:block;margin-top:.4em;font-size:clamp(13px,1.9vh + .3vw,19px);opacity:.85}.sl-title.lt{text-align:left;right:62%;left:4%;padding:0}.sl-title.lt b{font-size:clamp(20px,2.6vh + 1.7vw,46px)}.sl.pt .sl-title.lt{top:calc(var(--scene,100vh)*.1);left:0;right:0;text-align:center}',
    '@keyframes slTitle{0%{opacity:0;letter-spacing:.2em}18%{opacity:1}78%{opacity:1}100%{opacity:0}}',
    '.sl-panel{position:absolute;left:50%;transform:translateX(-50%);bottom:max(8px,env(safe-area-inset-bottom));width:min(94vw,980px);z-index:3;text-align:center}',
    '.sl.side:not(.pt) .sl-panel{left:auto;right:max(14px,env(safe-area-inset-right));transform:none;bottom:auto;top:52px;width:53%;max-width:760px;max-height:calc(100% - 62px);overflow-y:auto;text-align:left}',
    '.sl.pt .sl-panel{left:0;transform:none;width:100%;top:var(--scene);bottom:0;box-sizing:border-box;padding:12px 14px max(12px,env(safe-area-inset-bottom));overflow-y:auto;background:linear-gradient(#0d0a10,#17101a);border-top:2px solid rgba(255,210,122,.35)}',
    '.sl-far .sl-main,.sl-far .sl-who{color:#a9adb2!important;font-weight:500}.sl-far .sl-main{letter-spacing:.02em}.sl-ride{position:fixed;left:50%;top:max(17vh,84px);transform:translateX(-50%);z-index:30;max-width:min(560px,78vw);text-align:center;pointer-events:none;font-family:var(--f-body,Rubik,sans-serif);color:#b4b8bd;text-shadow:0 1px 4px #000,0 0 14px rgba(0,0,0,.8);opacity:0;transition:opacity .3s}.sl-ride.on{opacity:1}.sl-ride small{display:block;font-size:11px;letter-spacing:.14em;margin-bottom:2px}.sl-ride b{display:block;font-weight:500;font-size:clamp(15px,2.2vh + .3vw,21px);line-height:1.25}.sl-ride i{display:block;font-style:normal;font-size:13px;opacity:.8}'+
    '.sl-sub{display:none}.sl-sub.on{display:block}.sl-who{font-family:var(--f-ui,"Russo One",sans-serif);font-size:clamp(11px,1.5vh + .3vw,15px);letter-spacing:.14em;margin-bottom:3px}.sl-main{font-weight:600;font-size:clamp(18px,2.7vh + .7vw,31px);line-height:1.22;text-shadow:0 2px 8px #000,0 0 2px #000;min-height:1.22em}.sl em{font-style:normal;color:#ffe07a;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.16em;text-decoration-color:rgba(255,224,122,.6)}',
    '.sl-help{margin-top:3px;font-size:clamp(13px,1.8vh + .3vw,18px);line-height:1.3;color:#dcd3c6;text-shadow:0 1px 6px #000;opacity:0;transition:opacity .3s}.sl-help.on{opacity:1}.sl.nohelp .sl-help,.sl.nohelp .sl-h{display:none!important}.sl-long .sl-main{font-size:clamp(16px,2.2vh + .6vw,26px);line-height:1.2}.sl-long .sl-help{font-size:clamp(12px,1.5vh + .3vw,16px);line-height:1.24}',
    '.sl-note{display:none;margin:0 auto 7px;padding:5px 12px;border-radius:14px;background:rgba(20,46,20,.9);border:1px solid #7ed957;font-size:clamp(12px,1.7vh + .2vw,16px);width:fit-content;max-width:92%}.sl-note.on{display:block}',
    '.sl-q{font-size:clamp(13px,1.8vh + .3vw,18px);color:#ffd27a;margin:8px 0 2px;text-align:left}.sl .sl-opt{display:block;width:100%;box-sizing:border-box;margin-top:8px;min-height:48px;padding:8px 14px;text-align:left;border-radius:14px;background:rgba(24,18,28,.92);border:2px solid rgba(255,210,122,.5);font-weight:600;font-size:clamp(16px,2.1vh + .5vw,23px);line-height:1.2;animation:slUp .32s both}.sl-opt .sl-h{display:block;font-weight:400;font-size:.72em;color:#cfc6ba;margin-top:2px}.sl .sl-opt:hover{background:rgba(58,42,40,.95)}.sl .sl-opt.ok{border-color:#7ed957;background:rgba(30,70,30,.95)}.sl .sl-opt.no{border-color:#ff6a5a;background:rgba(84,26,22,.95);animation:slShake .35s}.sl .sl-opt.dim{opacity:.35;animation:none}.sl.big .sl-opt{border-color:#ff9a3a;box-shadow:0 0 18px rgba(255,130,40,.35)}',
    '@keyframes slUp{from{opacity:0;transform:translateY(14px)}}@keyframes slShake{25%{transform:translateX(-7px)}75%{transform:translateX(7px)}}@keyframes slPop{0%{opacity:0;transform:scale(.6)}70%{transform:scale(1.05)}100%{opacity:1;transform:none}}',
    '.sl-cards{display:none;margin-top:9px;gap:8px;grid-template-columns:repeat(auto-fit,minmax(136px,1fr))}.sl-cards.on{display:grid}.sl .sl-card{display:flex;align-items:center;gap:8px;padding:6px 9px;border-radius:13px;background:#f6ecd4;color:#2a1a10;text-align:left;animation:slPop .4s both;box-shadow:0 4px 14px rgba(0,0,0,.45)}.sl-card canvas{width:46px;height:46px;flex:none}.sl-card b{display:block;font-size:clamp(15px,1.8vh + .3vw,20px);line-height:1.12;overflow-wrap:anywhere}.sl-card .sl-h{font-size:12.5px;color:#6b5540;line-height:1.15;display:block}.sl-card.now{outline:3px solid #ffb02e}',
    '.sl-rule{display:none;margin-top:8px}.sl-rule.on{display:block}.sl-ex{margin-top:7px;padding:7px 12px;border-left:4px solid #ffd27a;background:rgba(20,14,24,.85);border-radius:0 11px 11px 0;text-align:left;animation:slUp .35s both}.sl-ex b{font-size:clamp(16px,2.1vh + .4vw,23px);font-weight:600;line-height:1.2}.sl-ex .sl-h{display:block;font-size:clamp(12.5px,1.6vh + .2vw,16px);color:#cfc6ba}',
    '.sl-chip{position:absolute;left:50%;top:max(56px,12%);transform:translateX(-50%);z-index:6;padding:7px 16px;border-radius:20px;background:rgba(20,14,24,.92);border:1px solid #ff7a8a;font-size:15px;opacity:0;pointer-events:none;white-space:nowrap}.sl-chip.on{animation:slChip 2.6s both}@keyframes slChip{0%{opacity:0;margin-top:14px}12%{opacity:1;margin-top:0}80%{opacity:1}100%{opacity:0}}',
    '.sl-facts{position:absolute;inset:0;z-index:6;display:none;overflow-y:auto;padding:max(14px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));background:rgba(8,6,12,.72);cursor:default}.sl-facts.on{display:block}.sl-fin{max-width:880px;margin:0 auto;padding:14px 18px;border-radius:16px;background:linear-gradient(#2a1d18,#1a1216);border:2px solid #a8772c;animation:slUp .4s both}.sl-fin h3{margin:0 0 2px;font-family:var(--f-ui,"Russo One",sans-serif);font-weight:400;font-size:clamp(19px,2.6vh + .8vw,29px);color:#ffd27a}.sl-fin p{margin:7px 0;line-height:1.32;font-size:clamp(14px,1.7vh + .25vw,17px)}.sl-fin .sl-h{color:#cfc0ae;font-size:.88em}',
    '.sl-tags{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.sl-tags>span{padding:4px 11px;border-radius:14px;background:rgba(255,210,122,.14);border:1px solid rgba(255,210,122,.4);font-size:14px}.sl-fw{display:flex;flex-wrap:wrap;gap:6px}.sl .sl-fw button{padding:7px 11px;min-height:40px;border-radius:11px;background:#f6ecd4;color:#2a1a10;font-size:14.5px;text-align:left}.sl-fw .sl-h{color:#6b5540}',
    '.sl-btns{position:sticky;bottom:calc(-1*max(14px,env(safe-area-inset-bottom)));display:flex;gap:10px;margin:12px -18px -14px;padding:16px 18px max(14px,env(safe-area-inset-bottom));border-radius:0 0 14px 14px;background:linear-gradient(rgba(26,18,22,0),#1a1216 14px)}.sl .sl-btns button{flex:1;min-height:50px;border-radius:13px;font-family:var(--f-ui,"Russo One",sans-serif);font-size:clamp(15px,4vw,18px)}.sl .sl-btns .sl-go{background:#e8872a;color:#1a0d06;flex:2}.sl .sl-btns .sl-again{background:#362d32}',
    '@media(prefers-reduced-motion:reduce){.sl *{animation-duration:.01s!important}.sl-title.show,.sl-chip.on{animation-duration:3.6s!important}}'
  ].join('');
  function ensureDOM() {
    if (dom) return dom;
    if (!HAS_DOM || !document.body) return null;
    var st = document.createElement('style'); st.id = 'sl-css'; st.textContent = CSS; (document.head || document.body || document.documentElement).appendChild(st);
    var el = document.createElement('div'); el.id = 'sl-layer'; el.className = 'sl';
    el.innerHTML = '<canvas class="sl-cv"></canvas><div class="sl-dots"></div><div class="sl-title"></div>' +
      '<div class="sl-panel"><div class="sl-sub"><div class="sl-note"></div><div class="sl-who"></div><div class="sl-main"></div><div class="sl-help"></div></div><div class="sl-cards"></div><div class="sl-rule"></div><div class="sl-opts"></div></div>' +
      '<div class="sl-chip"></div><div class="sl-facts"></div><button class="sl-skip" type="button" tabindex="-1"></button>';
    document.body.appendChild(el);
    var d = { el: el };
    ['cv', 'dots', 'title', 'panel', 'sub', 'note', 'who', 'main', 'help', 'cards', 'rule', 'opts', 'chip', 'facts', 'skip'].forEach(function (k) { d[k] = el.querySelector('.sl-' + k); });
    if (!d.cv.getContext || !d.cv.getContext('2d')) { el.parentNode.removeChild(el); return null; }
    dom = d;
    function stop(e) { e.stopPropagation(); }
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach(function (t) { el.addEventListener(t, stop); });
    el.addEventListener('click', function (e) { e.stopPropagation(); if (run) tap(); });
    dom.facts.addEventListener('click', stop);
    dom.skip.addEventListener('click', function (e) { e.stopPropagation(); if (run) finish(); });
    root.addEventListener('keydown', onKey, true);
    root.addEventListener('keyup', function (e) { if (run) e.stopPropagation(); }, true);
    document.addEventListener('visibilitychange', function () { lastT = 0; if (run) scoreDo('pause', !!document.hidden); });
    return dom;
  }
  // the keyboard never skips or hurries a scene; it may only answer (1-3, Tab + Enter) and leave the closing card
  function onKey(e) {
    if (!run) return;
    var k = e.key, t = e.target; e.stopPropagation();
    if (k === 'Tab') return;
    if ((k === 'Enter' || k === ' ') && t && t.tagName === 'BUTTON' && dom.el.contains(t) && t !== dom.skip && !e.repeat) return;
    e.preventDefault();
    if (e.repeat || !cur) return;
    if (cur.ask && /^[1-3]$/.test(k)) { var b = dom.opts.querySelectorAll('.sl-opt')[+k - 1]; if (b) b.click(); }
    else if (cur.sh.type === 'facts' && k === 'Enter' && cur.t > 0.8) { var g = dom.facts.querySelector('.sl-go'); if (g) g.click(); }
  }

  // =================================================================== running an episode
  var UI = {
    skip: L3('Salta', 'Überspringen', 'Saltar'), go: L3('Si parte!', 'Los geht\'s!', '¡En marcha!'), again: L3('Rivedi', 'Nochmal', 'Ver otra vez'), close: L3('Chiudi', 'Schließen', 'Cerrar'),
    here: L3('In questa tappa', 'In dieser Etappe', 'En esta etapa'), reply: L3('Come rispondi?', 'Was antwortest du?', '¿Qué respondes?'), choose: L3('Che cosa fai?', 'Was tust du?', '¿Qué haces?'),
    words: L3('Le parole di oggi', 'Die Wörter von heute', 'Las palabras de hoy'), right: L3('Si dice così:', 'So heißt es richtig:', 'Se dice así:')
  };
  function scoreDo(fn, a, b) { var s = scoreApi(); try { if (run && !run.o.manual && s && s[fn]) s[fn](a, b); } catch (e) { log(e); } }
  function preloadStage(ep) {                // painted sets and bodies of the episode; without the two files nothing happens
    var sets = {}, who = {}, add = function (q) { q = q && q.id || q; if (typeof q === 'string') who[q] = 1; };
    if (ep.set) sets[ep.set] = 1; (ep.cast ? Object.keys(ep.cast) : []).forEach(add);
    (function walk(L) { (L || []).forEach(function (sh) { if (!sh) return; if (sh.set) sets[sh.set] = 1; if (sh.set2) sets[sh.set2] = 1; (sh.chars || []).forEach(add); add(sh.who); add(sh.who2); add(sh.other); add(sh.over); if (sh.type === 'over') add('rider'); walk(sh.then); (sh.options || []).forEach(function (o) { walk(o && o.then); if (o && o.re) walk(o.re.then); }); }); })(ep.shots);
    var tx = JSON.stringify(ep.shots), ob = ['ship', 'gate', 'window', 'pool', 'gear'].filter(function (n) { return tx.indexOf('"' + (n === 'gate' ? 'door' : n) + '"') >= 0 && RB.artIndex && RB.artIndex['sets/ob_' + n]; }).map(function (n) { return 'sets/ob_' + n; }); if (ob.length && RB.paint && RB.paint.preload) try { RB.paint.preload(ob); } catch (e0) { log(e0); }
    if (run && run.steps) { var pi = run.i; run.i = -1; planPics(null); run.i = pi; } setCall('preload', Object.keys(sets)); if (RB.stageBodies && RB.stageBodies.preload) try { RB.stageBodies.preload(Object.keys(who).concat(ep.over || []).map(function (w) { return castOf(ep, w) || w; }).concat('radio')); } catch (e) { log(e); }
  }
  function preloadProps(ep, id) {              // fetches the painted things of the whole episode, branches too
    var S = RB.stageProps, ids = {}, txt, F = RB.face; if (F && F.preload) try { txt = JSON.stringify(ep.shots); txt = Object.keys(CAST).concat(['rider']).filter(function (n) { return n === 'rider' || txt.indexOf('"' + n + '"') >= 0; }); F.preload(txt.filter(function (n) { return !(ep.cast && ep.cast[n]); }).concat(Object.keys(ep.cast || {}).map(function (n) { return castOf(ep, n); }))); } catch (e1) { log(e1); }
    preloadStage(ep);
    if (!S || !S.preload) return;
    (function walk(x, d) { if (!x || typeof x !== 'object' || d > 9) return; if (typeof x.prop === 'string') ids[x.prop] = 1; if (x.prop2) ids[x.prop2.id || x.prop2] = 1; if (Array.isArray(x.props)) x.props.forEach(function (p) { ids[p.id || p] = 1; }); for (var k in x) if (k !== 'props' && k !== 'line') walk(x[k], d + 1); })(ep.shots, 0);
    try { S.preload(Object.keys(ids), String(id || '').replace('r_', '')); } catch (e) { log(e); }
  }
  // the pictures of the first shot before everything else. MAIN may call it when a level is picked, long before the film
  function prepare(id, ep, def) {
    var o = run, sh, l; ep = ep || (RB.storyEpisodes || {})[id]; if (!ep || !ep.shots || !RB.paint || !RB.paint.preload) return; sh = ep.shots.filter(function (s) { return s && s.type !== 'black'; })[0]; if (!sh) return;
    try { run = { id: id, ep: ep, def: def || null, n: 0 }; l = needs(sh); } catch (e) { log(e); } finally { run = o; } if (l && l.length) try { RB.paint.preload(l, { max: 3 }); } catch (e2) { log(e2); }
  }
  function begin(ep, id, done, o) {
    if (!ensureDOM()) return false;
    if (run) finish(true);
    shadow = o.replay ? JSON.parse(JSON.stringify({ flags: storySave().flags, bonds: storySave().bonds })) : null;
    // the scene is a short film; words, rule and check come after it (see lessonAfter). Tests (manual) play the shots as they are written.
    var steps = o.manual || o.lesson ? ep.shots.slice() : filmPlan(ep); if (o.level && (o.manual || o.lesson)) steps.push({ type: 'facts' }); if (!steps.length) steps = [{ type: 'black', d: 0.2 }];
    run = { id: id, ep: ep, def: o.def || null, steps: steps, i: -1, n: -1, clock: 0, actors: {}, done: done, o: o, mood: null, xp: false };
    try { if (RB.input && RB.input.clear) RB.input.clear(); } catch (e) { }
    dom.skip.textContent = plain(T(UI.skip).main) + ' ▸'; dom.el.classList.add('on'); dom.el.classList.toggle('nohelp', !helpOn());
    dom.dots.innerHTML = steps.map(function () { return '<i></i>'; }).join(''); dom.facts.classList.remove('on'); dom.facts.innerHTML = ''; dom.chip.className = 'sl-chip'; dom.sub.classList.remove('on'); dom.main.innerHTML = dom.help.innerHTML = ''; dom.who.textContent = '';
    if (!o.manual) prepare(id, ep, o.def); preloadProps(ep, id); low = !!settings().lowFx; slowN = 0; fit();
    if (!o.manual) { mood(ep.score || TONE_SCORE[ep.tone] || 'mystery'); if (!scoreApi()) cue('drone'); sound('sceneStart', id, ep); }
    if (o.manual) next(); else waitFirst(steps, ep);
    if (run && !o.manual) { lastT = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    return true;
  }
  // the first picture waits (black) until its painted room and people are there, at most about a second
  function waitFirst(steps, ep) {
    var me = run, sh = null, i, l = [], c = dom.cv.getContext('2d'), go = function () { me.ready = true; }; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, dom.cv.width, dom.cv.height);
    for (i = 0; i < steps.length && !sh; i++) if (steps[i] && steps[i].type !== 'black' && !(steps[i]['if'] && !test(steps[i]['if']))) sh = steps[i];
    run.hold = 1.1; run.ready = false; if (!sh) { go(); return; }
    var who = [sh.who, sh.who2, sh.other].concat((sh.chars || []).map(function (q) { return q.id || q; })).filter(function (w) { return typeof w === 'string'; });
    l.push(setCall('preload', [sh.set || ep.set])); var vi = needs(sh); if (vi.length && RB.paint && RB.paint.preload) try { run.hold = 8; l.push(RB.paint.preload(vi, { max: 7.8 })); } catch (e3) { log(e3); } if (RB.stageBodies && RB.stageBodies.preload && who.length) try { l.push(RB.stageBodies.preload(who.map(function (w) { return castOf(ep, w) || w; }))); } catch (e) { log(e); }
    if (RB.face && RB.face.preload && who.length) try { l.push(RB.face.preload(who.map(function (w) { return run.ep && run.ep.cast && run.ep.cast[w] ? castOf(run.ep, w) : w; }))); } catch (e2) { log(e2); }
    var va = voiceAhead(steps, 0, run.id); if (va) { l.push(va); run.hold = Math.max(run.hold, 1.6); }
    l = l.filter(function (q) { return q && q.then; }); if (!l.length || typeof Promise === 'undefined') { go(); return; } Promise.all(l).then(go, go);
  }
  function finish(stop) {
    var r = run; if (!r) return;
    if (!r.o.manual) { try { var s = scoreApi(); if (s && s.stop) s.stop(0.4); } catch (e) { log(e); } }     // always: the ride music waits for this
    if (!r.o.manual) sound('sceneEnd', r.id, { skipped: r.i < r.steps.length && !(r.steps[r.i] && r.steps[r.i].type === 'facts') });
    run = null; cur = null; shadow = null;
    cancelAnimationFrame(raf); hush(); freeSets();
    if (bossCv) { bossCv.width = 1; bossCv = null; } if (people) { people.width = 1; people = null; } if (rimCv) { rimCv.width = 1; rimCv = null; }
    dom.el.classList.remove('on', 'side', 'big'); dom.facts.classList.remove('on'); dom.title.className = 'sl-title';
    try { if (RB.input && RB.input.clear) RB.input.clear(); } catch (e2) { }
    if (r.o.level && !r.o.manual && !r.o.replay) { try { canon(r.id); } catch (e4) { log(e4); } if (stop !== true && !r.o.lesson && lessonAfter(r)) return; }
    if (r.done) { try { r.done(); } catch (e3) { log(e3); } }
  }
  // words, rule and check of a level, as written in the episode (any of them may be missing)
  function lessonData(id) {
    var ep = episodeOf(id), o = {}; if (!ep || !ep.shots) return null;
    ep.shots.forEach(function (s) { if (s.type === 'words' && !o.words) o.words = s.words || ep.words || []; else if ((s.type === 'rule' || s.type === 'check') && !o[s.type]) o[s.type] = s; });
    if (!o.words && ep.words) o.words = ep.words; return o.words || o.rule || o.check ? o : null;
  }
  // after the film (seen or skipped): the lesson of js/lesson.js; without that file the old cards. done runs exactly once.
  function lessonAfter(r) {
    var d = lessonData(r.id), open = 0, once = function () { if (open === 2) return; open = 2; if (r.done) try { r.done(); } catch (e) { log(e); } }; if (!d) return false;
    if (RB.lesson && RB.lesson.open) { try { if (!RB.lesson.open(r.id, d, once)) once(); } catch (e) { log(e); once(); } return true; }
    var sh = r.ep.shots.filter(function (s) { return s.type === 'words' || s.type === 'rule' || s.type === 'check'; }).map(function (s) { return copyOf(s, { 'in': null, out: null }); });
    try { return sh.length ? begin(copyOf(r.ep, { shots: sh, title: null, 'in': null, out: null }), r.id, once, { level: true, lesson: true, def: r.def }) : false; } catch (e2) { return failed(e2) || true; }
  }
  function loop(ts) {
    if (!run) return;
    raf = requestAnimationFrame(loop);
    var dt = lastT ? (ts - lastT) / 1000 : 0.016; lastT = ts; if (run.still) return;                 // the volume panel is open (ui.js)
    if (dt > 0.034) slowN++; else slowN = Math.max(0, slowN - 0.5);
    if (slowN > 40 && !low) { low = true; slowN = 0; }                    // weak device: no edge light, no grain, fewer pixels
    if (run.hold) { run.hold -= Math.min(dt, 0.1); if (run.ready || run.hold <= 0) { run.hold = 0; next(); } return; }
    try { tick(clamp(dt, 0, 0.08)); } catch (e) { log(e); if (run && ++run.err > 30) finish(); if (run && !run.err) run.err = 1; }
  }
  function next() {
    if (!run) return;
    if (run.film && run.ended) return;
    run.hold = 0;
    hush(); line0(); var raw;
    do { run.i++; raw = run.steps[run.i]; } while (raw && raw['if'] && !test(raw['if']));
    if (!raw) { if (run.film) { run.ended = true; run.i = run.steps.length - 1; line0(); return; } finish(); return; }
    enter(variant(raw));
  }
  function insertSteps(list) { run.steps.splice.apply(run.steps, [run.i + 1, 0].concat(list)); }
  function setQ() { return low ? 0.7 : clamp(Math.round(view.k * view.dpr * 10) / 10, 0.6, 1.2); }
  function dots() { var d = dom.dots.children, k = Math.round(run.i / Math.max(1, run.steps.length - 1) * (d.length - 1)); for (var i = 0; i < d.length; i++) d[i].className = i < k ? 'done' : (i === k ? 'on' : ''); }
  function storyEnd() { for (var i = run.steps.length - 1; i >= 0; i--) if (run.steps[i].type !== 'facts') return i; return -1; }
  function loadSets(sh) {
    var ep = run.ep, set = sh.set || ep.set || 'coast', own = SETS[set] && SETS[set].time, time = sh.time || (sh.set && sh.set !== ep.set ? own : null) || ep.time || own || 'day';
    var an = cur && cur.cam ? cur.cam.angle : sh.angle, ln = [cur.linkIn, cur.linkOut].filter(function (l) { return l && /^(moon|sun)$/.test(shapeOf(l)); })[0]; if ((an === 'top' || an === 'aerial') && sh.type !== 'split') set = '_' + an + ':' + set;
    skyAt = ln ? [ln.x, ln.y] : null; try { if (sh.type !== 'black') cur.set = getSet(set, time, view.W, setQ()); } finally { skyAt = null; }
    if (sh.type === 'split') { var s2 = sh.otherSet || set; cur.set2 = getSet(s2, sh.otherTime || (s2 !== set && SETS[s2] ? SETS[s2].time : time), view.W, setQ()); }
    if (sh.type !== 'black' && sh.type !== 'split') { cur.vis = vistaOf(sh, cur.cam, cur.hor); if (cur.set && monoOf(sh)) cur.set = monoSet(cur.set, monoOf(sh), sh.mono); }
  }
  function enter(sh) {
    var ep = run.ep, type = shotType(sh), first = run.n < 0, i; sh = asRide(sh, type);
    sh.type = type; run.n++;
    cur = { sh: sh, t: 0, dur: 3, people: [], props: [], acts: [], text: '', len: 0, typed: 0, lineT: 0, voice: false, tts: false, speaker: null, shake: sh.shake === true ? 0.6 : num(sh.shake, 0), flash: sh.flash === true ? 1 : num(sh.flash, 0), phase: 0, ask: false, pan0: (hash(run.n * 3.7) - 0.5) * 0.5, colossus: sh.colossus, cam: camApi().norm(copyOf(sh, { type: type })), hor: 0, linkIn: sh['in'] || (first && ep['in']) || null, linkOut: sh.out || (ep.out && run.i === storyEnd() && ep.out) || null };
    cur.hor = type === 'insert' ? 0 : camApi().at(cur.cam, 0, 3, {}).horizon || 0; if (/^(top|aerial)$/.test(cur.cam.angle)) cur.hor = 0;
    fit(); planPics(sh); loadSets(sh); cur.born = Date.now(); cur.vWait = !!(sh.land && landOf(sh) && !(cur.vis && cur.vis.pl)) || !!(sh.vista && !(cur.vis && cur.vis.pic) && typeof sh.vista === 'string' && (vHas(sh.vista, 'far') || vHas(sh.vista, 'mid')) && !cliffsOf(sh).length);
    dom.el.classList.toggle('side', !!SIDE[type]); dom.el.classList.toggle('big', !!sh.big);
    dom.cards.className = 'sl-cards'; dom.cards.innerHTML = ''; dom.rule.className = 'sl-rule'; dom.rule.innerHTML = ''; dom.opts.innerHTML = ''; dom.panel.scrollTop = 0; dom.title.className = 'sl-title';
    dots(); scoreDo('sync', run.clock); music(sh);
    if (type === 'facts') { cur.dur = 1e9; showFacts(); return; }
    cur.people = type === 'black' || type === 'insert' ? [] : place(sh);
    cur.props = (sh.props || []).filter(function (p) { return !p['if'] || test(p['if']); });
    cur.acts = (sh.acts || []).filter(function (a) { return !a['if'] || test(a['if']); }).map(function (a) { return { a: a, done: false }; });
    cur.people.forEach(function (p) {
      var a = p.a, q = p.q, ex = q.expr || (a.id === sh.who ? sh.expr : (a.id === sh.other ? sh.otherExpr : null)), po = q.pose || (a.id === sh.who ? sh.pose : null) || 'idle', fresh = !a.seen;
      a.seen = 1; a.px = a.py = null; a.x = p.x; a.y = p.y; a.s = p.s; a.rope = null; a.hop = a.hopV = 0;
      var kk = num(q.k, a.id === sh.other ? num(sh.k2, sh.k) : (a.id === sh.who ? sh.k : null)), me = a.id === 'rider', lone = me && (type === 'close' || type === 'reaction' || type === 'medium');
      if (kk == null || kk !== kk) kk = type === 'reaction' ? 0.9 : 0.8; if (sh.fx && a.id === sh.who) kk = Math.min(1, kk + 0.12);
      if (type === 'reaction') { if (sh.from && sh.from !== sh.expr) { a.setExpr(sh.from, true, 0.5); feel(p, sh.expr || 'shocked', kk); } else a.setExpr(sh.expr || 'shocked', true, kk); }
      else if (ex && !(lone && ex === 'neutral')) { if (fresh || first) a.setExpr(ex, true, kk); else a.setExpr(ex, false, kk); }
      else if (me && sh.oneway) { if (a.expr === 'neutral' || fresh) a.setExpr('determined', fresh, 0.45); }      // does not hear it
      else if (me && sh.who !== 'rider' && sh.who && sh.line) { var li = LISTEN[sh.expr] || LISTEN.neutral; a.setExpr(li[0], fresh, li[1]); }      // the rider listens: one face for the whole shot
      else if (lone && (a.expr === 'neutral' || ex === 'neutral')) a.setExpr(sh.line ? 'determined' : 'tired', fresh, 0.4);
      if (q.goggles || (a.id === 'rider' && sh.goggles)) a.gog = q.goggles || sh.goggles; else if (!a.gog && a.c.gogglesDown) a.gog = 'eyes'; if (q.scarf != null || (a.id === sh.who && sh.scarf != null)) a.scf = q.scarf != null ? q.scarf : sh.scarf;
      if (po === 'idle' && !(q.pose || (a.id === sh.who && sh.pose))) po = habit(a, type);
      a.setPose(po, type === 'close' || type === 'reaction' || fresh);
      a.sitK = null; for (i = 0; i < 26; i++) a.stepRope(0.016);
    });

    dom.note.className = 'sl-note' + (sh.note ? ' on' : ''); dom.note.innerHTML = sh.note ? '<b>' + mark(T(sh.note).main) + '</b> <span class="sl-h">' + mark(T(sh.note).help) + '</span>' : '';
    if (first && ep.title && !run.film) {
      var tt = T(ep.title); dom.title.innerHTML = '<small>' + esc(run.def ? (run.def.place || T(run.def.name).main || '') : '') + '</small><b>' + mark(tt.main) + '</b>' + (helpOn() && tt.help ? '<span>' + mark(tt.help) + '</span>' : '');
      void dom.title.offsetWidth; dom.title.className = 'sl-title show' + (sh.titleAt === 'left' ? ' lt' : '');
    }
    var l1 = sh.line || (type === 'rule' ? sh.rule : null) || (type === 'words' ? UI.words : null);
    var full = shotDur(l1 === sh.line ? sh : copyOf(sh, { line: l1 })); if (sh.lead) { cur.lead = sh.lead; say(null, null, full); cur.dur = full; } else say(l1, sh.who, full, !sh.line && type === 'words');
    if (first && !run.film) cur.dur = Math.max(cur.dur, 3.4);
    cur.base = Math.min(cur.dur, Math.max(first && !run.film ? 3.4 : 0, baseDur(sh)));      // `at` of the acts counts from here, not from the lengthened shot
    if (type === 'words') { cur.words = wordList(sh.words || ep.words, run.def); cur.wi = 0; cur.wt = cur.dur * (sh.line ? 1 : 0.35); }
    if (type === 'rule') { cur.ex = sh.ex || []; cur.wi = 0; cur.wt = cur.dur; }
    if (type === 'check' || type === 'choice') { cur.ask = true; cur.optT = Math.min(2.6, cur.dur * 0.75); }
    gazeAll(true); cur.people.forEach(function (p) { settle(p); p.a.px = p.a.py = null; }); cur.people.forEach(function (p) { clearArms(p); }); if (sh.who && sh.who !== 'radio') run.last = sh.who; sfx(sh.sfx); if (sh.cue) cue(sh.cue);
    if (!run.o.manual && !mute) soundShot(sh, 0);
  }
  // the sound of the place (js/sound-story.js), if it is there
  function sound(f, a, b) { var S = RB.soundStory; if (S && S[f]) try { S[f](a, b); } catch (e) { log(e); } }
  function soundShot(sh, t) { sound('shot', sh, { dur: cur.dur, set: sh.set || run.ep.set, time: sh.time || run.ep.time, weather: sh.weather || run.ep.weather, t: t || 0, last: !run.steps.slice(run.i + 1).some(function (q) { return q.type !== 'facts'; }) }); }
  // what the rider shows while somebody else speaks (less than is felt)
  var LISTEN = { neutral: ['thinking', 0.35], happy: ['happy', 0.35], laugh: ['happy', 0.5], love: ['love', 0.4], proud: ['happy', 0.3], sad: ['worried', 0.5], cry: ['sad', 0.55], worried: ['worried', 0.45], scared: ['worried', 0.6], shocked: ['worried', 0.55], angry: ['determined', 0.5], disgust: ['confused', 0.4], sly: ['confused', 0.45], tired: ['sad', 0.3], determined: ['determined', 0.4], thinking: ['thinking', 0.4], confused: ['thinking', 0.45], deadpan: ['confused', 0.35], wink: ['happy', 0.4], pain: ['worried', 0.6] };
  // One face per shot: a person changes the expression once at most, and every expression stays at least this long.
  var HOLD_FACE = 1.2;
  function feel(p, e, k) {
    if (p.felt || e === p.a.expr || e === 'surprised' && p.a.expr === 'shocked') return; p.felt = 1; p.later = e; p.k = k; p.at = Math.max(cur.t, HOLD_FACE); if (!run.film) cur.dur = Math.max(cur.dur, p.at + HOLD_FACE + 0.1);
  }
  function habit(a, type) {
    var h = HANDS[a.id], s = cur.sh.set || run.ep.set; if (!h || SIDE[type] || type === 'wide' || type === 'split' || a.frozen || /^(cry|shocked|scared|pain|love)$/.test(a.expr)) return 'idle';
    if (a.id === 'nonna' && s !== 'cucina') return 'rag';
    return h[Math.floor(hash(String(s).length * 3.1 + a.id.length) * h.length) % h.length];
  }
  function music(sh) {
    if (run.o.manual) return;
    if (sh.score) mood(sh.score, 1.2);
    var h = sh.hit !== undefined ? sh.hit : (sh.colossus ? 'boom' : (sh.big ? 'heartbeat' : null)); if (h) hit(h);
  }
  // one spoken line: subtitle, voice, mouth, duration
  // spoken film lines without any *highlighting*; only the lesson cards keep it
  function bare_(o) { if (typeof o === 'string') return plain(o); if (!o || typeof o !== 'object') return o; var q = {}, k; for (k in o) q[k] = typeof o[k] === 'string' ? plain(o[k]) : o[k]; return q; }
  function say(o, who, minD, quiet) {
    if (!SIDE[cur.sh.type]) o = bare_(o); var p = T(o), n = plain(p.main).length, me = cur;
    cur.text = p.main; cur.len = n; cur.typed = 0; cur.speaker = who || null; cur.lineT = cur.t; cur.voice = false; cur.tts = false;
    var own = n && !quiet && !SIDE[cur.sh.type] && !run.o.manual ? { who: who || null, ep: run.id } : null;      // words, rule and check keep the neutral voice
    cur.dur = cur.t + Math.max(minD || 0, readTime(p.main), own ? voiceDur(o, own.who, own.ep) : 0); dom.sub.classList.toggle('sl-long', Math.max(n, plain(p.help || '').length) > 78);
    dom.sub.classList.toggle('on', !!n); dom.sub.classList.toggle('sl-far', !!cur.sh.oneway); dom.main.innerHTML = ''; dom.help.innerHTML = mark(p.help); dom.help.className = 'sl-help';
    dom.who.textContent = who && n ? nameOf(who) : ''; dom.who.style.color = who ? colOf(who) : '';
    if (n && !quiet && run.film && run.onLine) { run.lineOn = true; try { run.onLine({ who: who ? { name: nameOf(who), col: colOf(who), id: who } : null, text: o }); } catch (e) { log(e); } }
    if (n && !quiet && !run.o.manual) cur.tts = speak(o, false, function () { me.tts = false; }, own);
    if (own) voiceAhead(run.steps, Math.max(0, run.i), run.id);
  }
  var quick = 0, quickN = 0;                    // tests only: draw every n-th step
  function tick(dt) {
    if (cur && cur.set && cur.sh && cur.sh.type !== 'black' && !(cur.t > 1.2 && !cur.setLate)) { var pk = setCall('key', cur.sh.set || run.ep.set) || ''; if (cur.setKey == null) cur.setKey = pk; if (pk !== cur.setKey) { cur.setKey = pk; loadSets(cur.sh); }
      if (cur.people && cur.people.some(function (p) { return !p.a.body && bodyReady(p.a); }) && !/^(facts|insert)$/.test(cur.sh.type)) { cur.people = place(cur.sh); cur.people.forEach(function (p) { settle(p); }); } }      // the painted room arrives a moment later: put it in at once
    var me = cur, sh = cur.sh, type = sh.type, i, u, b;
    if (cur.late == null) cur.late = (!run.o.manual || !!run.o.panel) && !picsReady(run.pics || []); else if (cur.late && picsReady(run.pics || [])) { cur.late = false; loadSets(sh); if (cur.people.length) { cur.people = place(sh); cur.people.forEach(function (p) { settle(p); }); } }      // entered before its pictures were there: put them in now
    run.clock += dt; run.pt = num(run.pt, 0) - dt; if (run.pt <= 0) { run.pt = 0.8; keepPics(); }
    if (cur.vWait) { if (cur.t > 1.2 && Date.now() - cur.born > 6000 && (!run.film || run.o.panel)) cur.vWait = false; else if (sh.land && !sh.vista ? !!placeOf(sh) : vWhole(sh.vista)) { cur.vWait = false; loadSets(sh); if (cur.people.length) { cur.people = place(sh); cur.people.forEach(function (p) { settle(p); }); } } }      // late picture: in at the start of the shot, never later
    if (fit()) { loadSets(sh); if (type !== 'facts' && type !== 'black' && type !== 'insert') { cur.people = place(sh); cur.people.forEach(function (p) { settle(p); }); } }
    cur.t += dt; if (cur.lead && cur.t >= cur.lead) { var ld = cur.lead; cur.lead = 0; say(sh.line, sh.who, cur.dur - ld); } u = cur.t / cur.dur;
    if (type === 'facts') { b = view.dpr * view.k; var c = dom.cv.getContext('2d'); c.setTransform(b, 0, 0, b, 0, 0); drawSet(c, cur.set, view.W, Math.sin(cur.t * 0.1) * 0.3, 0, 1, true); return; }
    if (cur.len && cur.typed < cur.len) { cur.typed = Math.min(cur.len, cur.typed + dt * Math.max(34, cur.len / 1.6)); dom.main.innerHTML = markCut(cur.text, Math.floor(cur.typed)); if (cur.typed > cur.len * 0.45) dom.help.classList.add('on'); }
    cur.voice = !!cur.speaker && (cur.tts || (cur.len > 0 && (cur.typed < cur.len || cur.t - cur.lineT < Math.min(cur.len / 14, 6))));
    cur.people.forEach(function (p) { if (p.later && cur.t >= p.at) { p.a.setExpr(p.later, false, p.k); if (p.later === 'shocked' || p.later === 'scared') p.a.shake = 0.35; p.later = null; if (!run.film) cur.dur = Math.max(cur.dur, cur.t + HOLD_FACE + 0.1); } });
    for (i = 0; i < cur.acts.length; i++) { var q = cur.acts[i]; if (!q.done && cur.t / (cur.base || cur.dur) >= num(q.a.at, 0.5)) { q.done = true; act(q.a); } }
    if (type !== 'wide') cur.people.forEach(function (p) {      // crying reads as crying only with a tear on the face: whoever starts to cry within the shot gets the time for it
      var F = p.a.fa; if (p.a.expr !== 'cry') p.wet = null; else if (p.wet == null) p.wet = cur.t; else if (!p.wetOk && cur.t > p.wet + 0.2) { p.wetOk = 1; if (!run.film && F && num(F.cryT, 9) < 1) cur.dur = Math.max(cur.dur, p.wet + 2); }
    });
    movePeople(dt); if (!quick || (++quickN % quick) === 0) render(dt);
    if (cur !== me) return;
    if (run.film) { if (run.lineOn && !cur.voice) line0(); if (run.ended || run.o.panel) return; }
    if (cur.ask) { if (!cur.shown && cur.t >= cur.optT) showOptions(); return; }
    if (type === 'words') { if (cur.t >= cur.wt) { if (cur.wi < cur.words.length) addWord(cur.words[cur.wi++]); else if (!cur.tts || cur.t > cur.wt + 4) next(); } return; }
    if (type === 'rule') { if (cur.t >= cur.wt && (!cur.tts || cur.t > cur.wt + 5)) { if (cur.wi < cur.ex.length) addEx(cur.ex[cur.wi++]); else next(); } return; }
    if (cur.t >= cur.dur && !run.o.manual && cur.t < cur.dur + 5 && !picsReady(run.pics1 || [])) return;      // the next picture is not there yet: this one stays a moment longer
    if (cur.t >= cur.dur && (!cur.tts || cur.t > cur.lineT + (cur.dur - cur.lineT) * 1.7 + 2.5)) after();
  }
  function after() {
    var sh = cur.sh, r = sh.react;
    if (cur.phase === 0 && sh.line2) { cur.phase = 1; var a = actor(sh.who2); if (a && sh.expr2) cur.people.forEach(function (p) { if (p.a === a) feel(p, sh.expr2, num(sh.k2, num(sh.k, 0.8))); }); if (a && sh.pose2) a.setPose(sh.pose2); say(sh.line2, sh.who2, 0); gazeAll(false); return; }
    if (r && (!r['if'] || test(r['if']))) insertSteps([reactShot(sh)]);
    next();
  }
  function act(a) {
    var A = a.who ? actor(a.who) : null;
    if (A) {
      if (a.expr) cur.people.forEach(function (p) { if (p.a === A) feel(p, a.expr, a.k); }); if (a.goggles) A.gog = a.goggles; if (a.visor != null) A.vis = a.visor; if (a.scarf != null) A.scf = a.scarf; if (a.pose) { var was = A.pose; A.setPose(a.pose); if (was !== a.pose) resettle(A, was); } if (a.hop) A.jump(420 + 120 * num(a.hop, 1)); if (a.shake) A.shake = num(a.shake, 1) * 0.7;
      if (a.look) cur.people.forEach(function (p) { if (p.a === A) { p.look = a.look; lookAt(A, a.look); } });
    } else if (a.shake) cur.shake = num(a.shake, 1) * 0.6;
    if (A && a.frozen != null && A.frozen !== !!a.frozen) { A.frozen = !!a.frozen; if (!A.frozen) { A.v.hy -= 160; A.blink = 0.1; } }

    if (a.sfx) sfx(a.sfx); if (a.hit && !run.o.manual) hit(a.hit); if (a.flash) cur.flash = 1;
  }
  function tap() { if (!cur || (run && run.hold)) return;
    if (!cur || cur.t < 0.25 || cur.sh.type === 'facts') return;
    var ty = cur.sh.type;
    if (cur.len && cur.typed < cur.len) { cur.typed = cur.len; dom.main.innerHTML = mark(cur.text); dom.help.classList.add('on'); if (cur.ask) cur.optT = 0; return; }
    if (cur.ask) { cur.optT = 0; return; }
    if (ty === 'words' || ty === 'rule') { if (cur.t - num(cur.lastAdd, 0) < 0.3) return; hush(); cur.tts = false; if ((ty === 'words' ? cur.words : cur.ex).length > cur.wi) cur.wt = 0; else next(); return; }
    hush(); cur.tts = false; after();
  }

  // ---- teaching shots
  function wordList(list, def) {
    var all = (RB.data && RB.data.words) || [];
    return (list || []).map(function (w) {
      if (typeof w === 'object') return w;
      var hit = null, i; for (i = 0; i < all.length; i++) if ((all[i].id === w || all[i].it === w) && (!hit || (def && all[i].topic === def.topic))) hit = all[i];
      return hit || { it: w };
    });
  }
  function short(s) { return String(s || '').split(';')[0].trim(); }
  function shortW(w) { return { it: short(w.it), de: short(w.de), es: short(w.es) }; }
  function picOf(w) { var p = run.ep.pics || {}; return w.pic || p[w.it] || p[w.id] || null; }
  function addWord(w) {
    var p = T(w), b = document.createElement('button'), pic = picOf(w), i, me = cur, o = shortW(w), a = cur.people[0];
    for (i = 0; i < dom.cards.children.length; i++) dom.cards.children[i].classList.remove('now');
    b.type = 'button'; b.className = 'sl-card now'; b.innerHTML = '<span><b>' + esc(short(p.main)) + '</b><span class="sl-h">' + esc(p.help) + '</span></span>';
    if (pic) { var cv = mkCanvas(92, 92), c = cv.getContext('2d'); c.translate(46, 46); c.scale(0.72, 0.72); c.lineCap = 'round'; if (FLOOR[pic]) { c.scale(0.42, 0.42); c.translate(0, 92); } drawProp(c, pic, 1, {}); b.insertBefore(cv, b.firstChild); }
    b.addEventListener('click', function (e) { e.stopPropagation(); speak(o, true); });
    dom.cards.classList.add('on'); dom.cards.appendChild(b); dom.panel.scrollTop = 9999; sfx('cardflip');
    if (!run.o.manual) cur.tts = speak(o, false, function () { me.tts = false; });
    cur.lastAdd = cur.t; cur.wt = cur.t + (cur.wi < cur.words.length ? 1.75 : 2.4);
    if (a) { if (view.pt) a.a.setPose(cur.wi % 2 ? 'point' : 'shrug'); a.a.v.hy -= 90; }
  }
  function addEx(x) {
    var p = T(x), d = document.createElement('div'), me = cur, a = cur.people[0];
    d.className = 'sl-ex'; d.innerHTML = '<b>' + mark(p.main) + '</b><span class="sl-h">' + mark(p.help) + '</span>';
    dom.rule.classList.add('on'); dom.rule.appendChild(d); dom.panel.scrollTop = 9999; sfx('cardflip');
    if (!run.o.manual) cur.tts = speak(x, false, function () { me.tts = false; });
    cur.lastAdd = cur.t; cur.lineT = cur.t; cur.len = 0; cur.wt = cur.t + Math.max(1.5 + plain(p.main).length / 14, readTime(p.main) + 0.3);
    if (a) { if (view.pt) a.a.setPose(cur.wi % 2 ? 'point' : 'shrug'); a.a.v.hy -= 80; }
  }
  function showOptions() {
    var sh = cur.sh, opts = (sh.options || []).filter(function (o) { return !o['if'] || test(o['if']); }), order = opts.map(function (o, i) { return i; }), i, j, t, q = T(sh.q || (sh.type === 'check' ? UI.reply : UI.choose));
    cur.shown = true;
    if (sh.type === 'check') for (i = order.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = order[i]; order[i] = order[j]; order[j] = t; }
    dom.opts.innerHTML = '<div class="sl-q">' + mark(q.main) + (q.help ? ' <span class="sl-h">· ' + mark(q.help) + '</span>' : '') + '</div>';
    order.forEach(function (oi, n) {
      var o = opts[oi], p = T(o.t), b = document.createElement('button'); b.type = 'button'; b.className = 'sl-opt'; b.style.animationDelay = (n * 0.08) + 's';
      b.innerHTML = (sh.type === 'check' ? esc(plain(p.main)) : mark(p.main)) + (sh.type === 'choice' && p.help ? '<span class="sl-h">' + mark(p.help) + '</span>' : '');       // in the check the help line would give the answer away
      b.addEventListener('click', function (e) { e.stopPropagation(); if (!cur || cur.picked || cur.sh !== sh) return; cur.picked = true; choose(sh, opts, oi, b); });
      dom.opts.appendChild(b);
    });
    if (view.pt) dom.panel.scrollTop = 9999;
    cur.people.forEach(function (p) { p.look = 'cam'; p.a.look(0, 0); });
  }
  function choose(sh, opts, oi, b) {
    var o = opts[oi], i, k, all = dom.opts.querySelectorAll('.sl-opt'), list; hush();
    function shot(x) { ['set', 'time', 'weather', 'tone'].forEach(function (f) { if (x[f] == null && sh[f] != null) x[f] = sh[f]; }); return x; }
    for (i = 0; i < all.length; i++) if (all[i] !== b) all[i].classList.add('dim');
    if (sh.type === 'check') {
      var good = opts.filter(function (z) { return z.ok; })[0] || opts[0], re = o.re || {}, asker = re.who || sh.who || 'guze';
      b.classList.add(o.ok ? 'ok' : 'no'); sfx(o.ok ? 'correct' : 'wrong');
      var acted = [].concat(o.then || [], re.then || []).map(function (x) { return shot(copyOf(x)); });      // the scene acts on what was really said, before anybody corrects it
      if (o.ok) list = [shot({ type: 'close', who: 'rider', expr: 'happy', line: o.t, note: sh.why }), shot({ type: 'reaction', who: asker, expr: re.expr || 'happy', fx: re.fx, k: re.k, line: re.line, hold: 1.1 })].concat(acted);
      else list = [shot({ type: 'reaction', who: asker, expr: re.expr || 'confused', fx: re.fx, k: re.k, line: re.line, hold: 1.3, cam: 'crash' })].concat(acted, [shot({ type: 'close', who: 'rider', expr: 'determined', line: good.t, note: sh.why || UI.right })]);
    } else {
      b.classList.add('ok'); sfx('click');
      if (shadow) keepReplay(sh, o);
      if (sh.id) setFlag('c_' + sh.id, (sh.options || []).indexOf(o));
      for (k in (o.set || {})) setFlag(k, o.set[k]);
      var chip = ''; for (k in (o.bond || {})) { addBond(k, o.bond[k]); chip += (chip ? '  ·  ' : '') + (o.bond[k] > 0 ? '+ ' : '– ') + nameOf(k); }
      if (chip) { dom.chip.textContent = chip; dom.chip.className = 'sl-chip'; void dom.chip.offsetWidth; dom.chip.className = 'sl-chip on'; }
      if (run.o.level && !shadow && !flag('x_' + run.id)) { setFlag('x_' + run.id, true); try { if (RB.skills && RB.skills.gain) RB.skills.gain(5, 'episode'); } catch (e) { log(e); } }
      list = (o.silent ? [] : [shot({ type: 'close', who: 'rider', expr: o.expr || 'determined', line: o.t })]).concat(o.then || []);
    }
    insertSteps(list); cur.ask = false; cur.tts = false; cur.lineT = cur.t; cur.dur = cur.t + (o.ok || sh.type === 'choice' ? 0.55 : 0.75); cur.phase = 1; cur.sh = Object.assign({}, sh, { react: null });
  }

  // ---- the closing card: what the old briefing said, short and in one place
  function showFacts() {
    var d = run.def || {}, ep = run.ep, br = null, h = '', p, rl = null, i, ws = wordList(ep.words, d), closing = run.o.replay && !run.o.wasFirst;
    dom.sub.classList.remove('on');
    function two(o) { var q = T(o); return '<p>' + mark(q.main) + (q.help ? '<br><span class="sl-h">' + mark(q.help) + '</span>' : '') + '</p>'; }
    function inl(o) { var q = T(o); return '<span>' + mark(q.main) + (q.help && q.help !== q.main ? ' <span class="sl-h">· ' + mark(q.help) + '</span>' : '') + '</span>'; }
    try { br = RB.italian && RB.italian.briefing ? RB.italian.briefing(d) : null; } catch (e) { log(e); }
    p = T(UI.here); h += '<h3>' + esc(p.main) + (d.place ? ' · ' + esc(d.place) : '') + '</h3><div class="sl-tags">';
    if (br) { (br.topics || []).forEach(function (t) { h += inl(t.name); }); (br.grammar || []).forEach(function (t) { h += inl(t.name); }); }
    var wn = RB.weather && RB.weather.NAMES; if (wn && d.weather && wn[d.weather]) h += inl(wn[d.weather]);
    h += '</div>'; ep.shots.forEach(function (s) { if (s.type === 'rule' && !rl) rl = s.rule || s.line; }); if (rl) h += two(rl);
    h += '<div class="sl-fw">' + ws.map(function (w, n) { var q = T(w); return '<button type="button" data-w="' + n + '">🔊 <b>' + esc(short(q.main)) + '</b> <span class="sl-h">' + esc(q.help) + '</span></button>'; }).join('') + '</div>';
    if (d.briefing) h += two(d.briefing); if (br && br.rules) h += two(br.rules);
    h += '<div class="sl-btns"><button type="button" class="sl-again">↺ ' + esc(T(UI.again).main) + '</button><button type="button" class="sl-go">' + esc(T(closing ? UI.close : UI.go).main) + ' ▸</button></div>';
    dom.facts.innerHTML = '<div class="sl-fin">' + h + '</div>'; dom.facts.classList.add('on'); dom.facts.scrollTop = 0;
    dom.facts.querySelector('.sl-go').onclick = function () { sfx('click'); finish(); };
    // watching it again right away counts as a replay: other answers can be tried, the saved choice stays
    dom.facts.querySelector('.sl-again').onclick = function () { var r = run, o = {}, dn = r.done, k; for (k in r.o) o[k] = r.o[k]; o.wasFirst = !closing; o.replay = true; r.done = null; finish(); begin(r.ep, r.id, dn, o); };
    var bs = dom.facts.querySelectorAll('[data-w]'); for (i = 0; i < bs.length; i++) bs[i].onclick = function () { speak(shortW(ws[+this.getAttribute('data-w')]), true); };
  }

  // =================================================================== shared shapes at the first and last picture (joins of the film)
  // in / out = {shape | prop | who, x, y (0..1 of the picture), s (height as a share of the picture), colour}
  var SHAPES = {        // painters around 0,0 with a height of 100 units
    smoke: function (c, col, t) {                // a pillar of smoke, from the ground at 50 to the top at -50
      var k = col || '#8d8a88', i, u, x, r; for (i = 0; i < 15; i++) { u = ((i / 15) + t * 0.035) % 1; r = 3.5 + u * 13; x = Math.sin(u * 5 + 1) * 7 * u + u * 11; c.save(); c.globalAlpha = 0.8 * Math.min(1, (1 - u) * 3) * Math.min(1, u * 9 + 0.35); c.translate(x, 50 - u * 97); c.rotate(i * 1.3 + t * 0.1); poly(c, [-r, -r * 0.3, -r * 0.4, -r, r * 0.6, -r * 0.8, r, r * 0.1, r * 0.4, r * 0.9, -r * 0.6, r * 0.8], shade(k, -0.22 - hash(i) * 0.12)); poly(c, [-r * 0.9, -r * 0.35, -r * 0.35, -r * 0.92, r * 0.3, -r * 0.6, r * 0.1, r * 0.2, -r * 0.6, r * 0.35], shade(k, 0.1 + hash(i * 3) * 0.12)); c.restore(); }
    },
    tower: function (c, col, t) {                // a watch tower: battlements, one lit window, a flag
      var k = col || '#b39a70', d = shade(k, -0.42), i; poly(c, [-17, 50, -13, -26, 13, -26, 17, 50], k); poly(c, [3, 50, 4, -26, 13, -26, 17, 50], d); poly(c, [-17, 50, -13, -26, -10, -26, -12, 50], shade(k, 0.24));
      rect(c, -17, -32, 34, 7, shade(k, 0.08)); rect(c, 4, -32, 13, 7, d); for (i = 0; i < 4; i++) rect(c, -17 + i * 9.6, -39, 5.4, 8, i > 2 ? d : shade(k, 0.12));
      for (i = 0; i < 13; i++) rect(c, -13 + hash(i) * 22, -20 + i * 5.2, 5 + hash(i * 3) * 4, 1.1, rgba(shade(k, -0.5), 0.45)); glow(c, -2, -11, 11, '#ffc766', 0.7); box(c, -4.4, -16, 5, 10, 2, '#ffd98a'); box(c, -4.4, 34, 9, 16, 4, shade(k, -0.68));
      line(c, 0, -36, 0, -50, '#2a211c', 1.5); c.fillStyle = '#a8352a'; c.beginPath(); c.moveTo(0.6, -50); c.quadraticCurveTo(8, -52 + Math.sin(t * 4) * 1.6, 17, -48.6 + Math.sin(t * 4 + 1) * 1.6); c.lineTo(15, -42.6 + Math.sin(t * 4 + 1) * 1.6); c.quadraticCurveTo(8, -45 + Math.sin(t * 4) * 1.6, 0.6, -42.6); c.closePath(); c.fill();
    },
    line: function (c, col) {                    // a beam of light, slanting up to the right
      var k = col || '#f4ecd2', g = c.createLinearGradient(-42, 50, 42, -50); g.addColorStop(0, rgba(k, 0.95)); g.addColorStop(0.5, rgba(k, 0.55)); g.addColorStop(1, rgba(k, 0.12)); poly(c, [-43, 50, -40, 51, 51, -46, 35, -55], g); glow(c, -41, 50, 15, k, 0.9); disc(c, -41, 50, 2.6, '#fffdf4');
    },
    plane: function (c, col, t) {                // a paper plane flying to the right
      var k = col || '#f6f0e0'; c.save(); c.rotate(-0.1 + Math.sin(t * 1.7) * 0.06); poly(c, [-92, -44, 100, -8, -40, 12], k); poly(c, [-40, 12, 100, -8, -22, 50], shade(k, -0.34)); poly(c, [-40, 12, 100, -8, -4, 30], shade(k, -0.16)); line(c, -92, -44, 100, -8, 'rgba(70,50,60,.35)', 2); line(c, -64, -27, 100, -8, 'rgba(70,50,60,.25)', 1.6); c.restore();
    },
    suitcase: function (c, col) {                // an old leather suitcase with a label
      var k = col || '#7c4a28', d = shade(k, -0.5), i; c.strokeStyle = d; c.lineWidth = 7; c.beginPath(); c.moveTo(-15, -37); c.quadraticCurveTo(-15, -50, -6, -47); c.lineTo(6, -47); c.quadraticCurveTo(15, -50, 15, -37); c.stroke();
      box(c, -70, -37, 140, 87, 9, d); box(c, -68, -35, 136, 83, 8, k); poly(c, [-68, -28, 40, -35, 12, 48, -64, 48], rgba(shade(k, 0.3), 0.3)); rect(c, -68, 4, 136, 3, d); for (i = 0; i < 16; i++) line(c, -64 + hash(i) * 122, -30 + hash(i * 3) * 70, -58 + hash(i) * 122, -27 + hash(i * 3) * 70, rgba(hash(i * 5) > 0.5 ? shade(k, 0.35) : d, 0.55), 1.6);
      for (i = -1; i <= 1; i += 2) { rect(c, i * 40 - 6, -36, 12, 85, shade(k, -0.3)); rect(c, i * 40 - 6, -36, 3, 85, shade(k, 0.1)); box(c, i * 40 - 9, -2, 18, 14, 3, '#c39a4c', '#4a3518', 2); }
      c.save(); c.translate(-9, 28); c.rotate(-0.08); box(c, -15, -9, 34, 19, 2, '#e8dabc', '#6b5838', 1.4); for (i = 0; i < 3; i++) line(c, -10, -4 + i * 4.6, 10 - i * 5, -4 + i * 4.6, 'rgba(60,40,30,.65)', 1.4); c.restore();
    },
    tray: function (c, col) {                    // a white tray seen from above, empty but for one pill
      var k = col || '#eef1ee'; poly(c, [-74, -46, -70, -50, 70, -50, 75, -45, 74, 46, 69, 50, -70, 50, -75, 45], shade(k, -0.34)); poly(c, [-72, -45, -68, -48, 68, -48, 72, -44, 70, 42, -70, 42], k); poly(c, [-60, -36, 60, -37, 60, 34, -59, 35], shade(k, -0.13)); poly(c, [-60, -36, 60, -37, 57, -31, -54, -30, -54, 31, -59, 35], shade(k, -0.3)); for (var i = 0; i < 12; i++) line(c, -52 + hash(i) * 80, -26 + hash(i * 3) * 54, -36 + hash(i) * 86, -28 + hash(i * 3) * 54, rgba(shade(k, i % 2 ? 0.4 : -0.26), 0.5), 1.4);
      oval(c, 3, 6, 12, 6.4, 'rgba(30,24,50,.4)', -0.3); c.save(); c.rotate(-0.3); box(c, -11, -5, 22, 10, 5, '#d9453a', '#6a1a22', 1.2); box(c, 0, -5, 11, 10, 5, '#fbf6ea'); line(c, -7, -2.6, 7, -2.6, 'rgba(255,255,255,.7)', 1.5); c.restore();
    },
    moon: function (c, col) { disc(c, 0, 0, 50, col || '#f3ead0'); c.save(); c.beginPath(); c.arc(0, 0, 50, 0, TAU); c.clip(); disc(c, 26, 20, 54, 'rgba(90,80,120,.2)'); oval(c, -14, -12, 13, 9, 'rgba(120,105,110,.28)', 0.4); oval(c, 12, 10, 9, 7, 'rgba(120,105,110,.24)'); oval(c, -20, 18, 7, 5, 'rgba(120,105,110,.22)'); c.restore(); },
    sun: function (c, col) { disc(c, 0, 0, 50, col || '#ffd98a'); disc(c, -4, -4, 41, 'rgba(255,248,220,.55)'); },
    plate: function (c, col) { disc(c, 0, 0, 50, shade(col || '#efe4cc', -0.28)); disc(c, -1, -1.5, 48, col || '#efe4cc'); disc(c, 0, 0, 34, shade(col || '#efe4cc', -0.12)); disc(c, 1, 1.5, 32, shade(col || '#efe4cc', 0.08)); c.strokeStyle = '#4a7f9a'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 42, 0, TAU); c.stroke(); },
    wheel: function (c, col, t) { c.strokeStyle = '#1d1613'; c.lineWidth = 9; c.beginPath(); c.arc(0, 0, 45, 0, TAU); c.stroke(); c.strokeStyle = col || '#b99a6a'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 38, 0, TAU); c.stroke(); for (var i = 0; i < 14; i++) { var a = i / 14 * TAU + t * 0.4; line(c, 0, 0, Math.cos(a) * 38, Math.sin(a) * 38, 'rgba(220,200,170,.75)', 1.6); } disc(c, 0, 0, 7, '#6b5030'); },
    lantern: function (c, col) { glow(c, 0, 0, 120, col || '#ffb84a', 0.75); disc(c, 0, 0, 50, col || '#ffc766'); disc(c, 0, 0, 30, '#fff3cf'); },
    eye: function (c, col, t) { disc(c, 0, 0, 50, '#17100f'); disc(c, 0, 0, 46, shade(col || '#5f7f5c', -0.35)); for (var i = 0; i < 26; i++) { var a = i / 26 * TAU; line(c, Math.cos(a) * 20, Math.sin(a) * 20, Math.cos(a) * 43, Math.sin(a) * 43, shade(col || '#5f7f5c', i % 3 ? 0.1 : 0.4), 3.4); } disc(c, 0, 0, 20, '#0b0808'); poly(c, [-24, -26, -8, -32, -6, -18, -20, -12], '#ffffff'); },
    gear: function (c, col, t) { c.save(); c.rotate(t * 0.3); var ob = obDraw(c, 'gear', 1, cur && cur.set && cur.set.tm); c.restore(); if (!ob) gearShape(c, 0, 0, 50, 12, col || '#8a5a34', t * 0.3, 0.3); },
    ring: function (c, col) { c.strokeStyle = col || '#d9a441'; c.lineWidth = 9; c.beginPath(); c.arc(0, 0, 45, 0, TAU); c.stroke(); },
    disc: function (c, col) { disc(c, 0, 0, 50, col || '#f0dcae'); },
  };
  SHAPES.bar = function (c, col) {                     // a crack in the rock with light behind it
    var k = col || '#ffdf9a', L = [], R = [], i, y, m; for (i = 0; i <= 12; i++) { y = -50 + i * 8.33; m = Math.sin(i / 12 * PI); L.push(-1 - m * (2.6 + hash(i * 3) * 4.4) + (hash(i * 5 + 2) - 0.5) * 2.6, y); R.push(1 + m * (2.2 + hash(i * 7) * 4.2) + (hash(i * 5 + 2) - 0.5) * 2.6, y); }
    function ring(g, dx) { var p = [], j; for (j = 0; j < L.length; j += 2) p.push(L[j] - g + dx, L[j + 1]); for (j = R.length - 2; j >= 0; j -= 2) p.push(R[j] + g + dx, R[j + 1]); return p; }
    c.save(); c.scale(0.5, 1); glow(c, 0, 0, 70, k, 0.42); c.restore(); poly(c, ring(3.4, 0), 'rgba(14,8,20,.72)'); poly(c, ring(0.9, 0), shade(k, -0.35)); poly(c, ring(0, 0.3), k); poly(c, ring(-1.7, -0.5), rgba(shade(k, 0.55), 0.75));
    for (i = 0; i < 9; i++) { var q = i % 2 ? 1 : -1, yy = -42 + i * 10; poly(c, [q * 5, yy, q * (12 + hash(i) * 9), yy - 4 + hash(i * 3) * 8, q * 6, yy + 5], rgba(shade(k, 0.1), 0.28)); }
  };
  SHAPES.door = function (c, col) {                    // a gate of big stones, and what lies behind it: sky and sea
    var k = col || '#c9ae7c', d = shade(k, -0.45), i, a, b, R; c.save(); c.beginPath(); c.moveTo(-24, 50); c.lineTo(-24, -16); c.quadraticCurveTo(-22, -40, 0, -41); c.quadraticCurveTo(22, -40, 24, -16); c.lineTo(24, 50); c.closePath(); c.clip();
    rect(c, -30, -46, 60, 100, lg(c, 0, -44, 0, 20, [0, '#7fb0c4', 0.7, '#f2d9a4', 1, '#ffe9bd'])); disc(c, 8, 6, 5, '#fff6da'); rect(c, -30, 14, 60, 14, '#4f86a0'); for (i = 0; i < 6; i++) rect(c, -20 + hash(i) * 30, 16 + i * 1.9, 9 + hash(i * 3) * 9, 0.8, 'rgba(255,240,205,.6)'); poly(c, [-30, 28, 30, 25, 30, 54, -30, 54], shade(k, -0.12)); poly(c, [-10, 27, 7, 26, 20, 54, -20, 54], shade(k, 0.18));
    poly(c, [24, -30, 24, 54, 14, 54, 15, -20, 10, -34], 'rgba(40,22,52,.5)'); poly(c, [-24, -20, -10, -44, 14, -44, 20, -34, 0, -36, -17, -18, -18, 54, -24, 54], 'rgba(40,22,52,.34)'); c.restore();
    c.save(); c.translate(0, 50); var ob = obDraw(c, 'gate', 0.4, cur && cur.set && cur.set.tm); c.restore();
    if (!ob) { for (i = 0; i < 5; i++) { poly(c, [-39 - hash(i) * 3, 50 - i * 14, -24, 50 - i * 14, -24, 37 - i * 14, -38 - hash(i * 3) * 3, 37 - i * 14], shade(k, 0.02 + hash(i * 5) * 0.2)); poly(c, [24, 50 - i * 14, 39 + hash(i * 7) * 3, 50 - i * 14, 38 + hash(i * 2) * 3, 37 - i * 14, 24, 37 - i * 14], shade(k, -0.3 + hash(i * 9) * 0.12)); }
    for (i = 0; i < 7; i++) { a = PI + (i + 0.06) / 7 * PI; b = PI + (i + 0.94) / 7 * PI; R = 40 + hash(i * 3) * 2; poly(c, [Math.cos(a) * 24, -18 + Math.sin(a) * 23, Math.cos(a) * R, -18 + Math.sin(a) * R * 0.82, Math.cos(b) * R, -18 + Math.sin(b) * R * 0.82, Math.cos(b) * 24, -18 + Math.sin(b) * 23], shade(k, i < 3 ? 0.2 - i * 0.05 : -0.06 - i * 0.045)); } }
    oval(c, 0, 68, 74, 9, 'rgba(24,12,26,.38)'); poly(c, [-44, 50, 44, 50, 47, 57, -47, 57], shade(k, -0.18)); poly(c, [-47, 57, 47, 57, 47, 60, -47, 60], d); poly(c, [-54, 60, 54, 60, 58, 68, -58, 68], shade(k, -0.26)); poly(c, [-58, 68, 58, 68, 58, 71, -58, 71], shade(k, -0.6));      // two steps down to the ground
  };
  SHAPES.window = function (c, col) {                   // an open casement window with shutters, the night outside
    var k = col || '#ffd98a', i, j, w = 44, ob = RB.artIndex && RB.artIndex['sets/ob_window'] && RB.paint && RB.paint.art && (RB.paint.art('sets/ob_window') || {}).ready; if (ob) { c.save(); c.scale(0.83, 1.02); } else for (i = -1; i <= 1; i += 2) { poly(c, [i * w, -49, i * 72, -45, i * 72, 47, i * w, 50], i < 0 ? '#5f7a58' : '#3f5548'); for (j = 0; j < 9; j++) line(c, i * (w + 4), -41 + j * 10, i * 68, -38.5 + j * 9.6, i < 0 ? '#43583f' : '#2c3d36', 2.6); }
    if (!ob) rect(c, -w - 4, -52, w * 2 + 8, 104, '#3a2a26'); rect(c, -w, -48, w * 2, 94, lg(c, 0, -48, 0, 46, [0, shade(k, -0.4), 0.7, k, 1, shade(k, 0.3)])); disc(c, 22, -26, 6.5, 'rgba(255,248,222,.9)'); poly(c, [-w, 46, -w, 26, -30, 17, -14, 25, 6, 13, 24, 24, w, 16, w, 46], shade(k, -0.62)); poly(c, [-31, 46, -29, 8, -25, 8, -24, 46], shade(k, -0.72)); for (i = 0; i < 8; i++) oval(c, -28 + Math.cos(i) * 10, Math.sin(i * 1.7) * 9, 7, 5.5, shade(k, -0.6 - (i % 3) * 0.05), i);
    if (ob) { c.restore(); if (obDraw(c, 'window', 0.47, cur && cur.set && cur.set.tm)) return; }
    line(c, 0, -48, 0, 46, '#4a352c', 5); line(c, -w, -8, w, -8, '#4a352c', 4); poly(c, [-w - 9, 50, w + 9, 50, w + 13, 57, -w - 13, 57], '#8a6a4a'); poly(c, [-w - 9, 50, w + 9, 50, w + 10, 52, -w - 10, 52], '#c9a273');
  };
  SHAPES.horizon = function (c, col) { c.scale(1, 1.5);                 // where sea and sky meet: a clear painted line, lighter above
    var k = col || '#f3e0b4'; rect(c, -9000, -46, 18000, 46, lg(c, 0, -46, 0, 0, [0, rgba(k, 0), 1, rgba(shade(k, 0.35), 0.5)])); rect(c, -9000, -3, 18000, 15, shade(k, 0.3)); rect(c, -9000, 12, 18000, 9, rgba(shade(k, -0.5), 0.6)); for (var i = 0; i < 22; i++) rect(c, -3000 + hash(i) * 6000, 22 + hash(i * 3) * 26, 150 + hash(i * 5) * 400, 4, rgba(shade(k, 0.35), 0.35));
  };
  SHAPES.spot = function (c, col) { var k = col || '#fff0c8'; glow(c, 0, 0, 95, k, 0.6); glow(c, 0, 0, 52, shade(k, 0.35), 0.95); disc(c, 0, 0, 17, rgba(shade(k, 0.6), 0.75)); };
  SHAPES.clock = function (c, col, t) { clockFace(c, 0, 0, 50, t, { rim: '#8a5a24', face: mix('#efe0b4', col || '#efe0b4', 0.35), m: 5.9, h: 6.2 }); poly(c, [-34, 36, 36, -34, 47, 0, 40, 26, 22, 43, 0, 48], 'rgba(60,30,80,.16)'); };
  SHAPES.coin = function (c, col) { var k = col || '#c9973f', i, a; disc(c, 2.5, 3, 49, 'rgba(20,10,20,.4)'); disc(c, 0, 0, 49, shade(k, -0.42)); disc(c, -1, -1.5, 46, k); poly(c, [-40, -14, -22, -38, 8, -44, 34, -28, 10, -20, -14, 6, -34, 18], rgba(shade(k, 0.5), 0.45)); c.strokeStyle = shade(k, -0.3); c.lineWidth = 2.6; c.beginPath(); c.arc(0, 0, 37, 0, TAU); c.stroke(); for (i = 0; i < 28; i++) { a = i / 28 * TAU; disc(c, Math.cos(a) * 41.5, Math.sin(a) * 41.5, 1.4, shade(k, -0.25)); } c.save(); c.rotate(PI / 4); for (i = 0; i < 4; i++) { c.rotate(PI / 2); poly(c, [0, -3, -11, -27, 0, -20, 11, -27], shade(k, i % 2 ? -0.45 : -0.3)); } c.restore(); poly(c, [30, 26, 44, 4, 40, 24, 22, 42, 4, 47], 'rgba(60,22,40,.35)'); };
  SHAPES.puddle = function (c, col, t) { var k = col || '#8794a0', i, a, r, u, p = [], q = []; for (i = 0; i < 26; i++) { a = i / 26 * TAU; r = 46 + Math.sin(a * 3 + 1) * 5 + Math.sin(a * 5) * 3; p.push(Math.cos(a) * r * 1.35, Math.sin(a) * r); q.push(Math.cos(a) * r * 1.28 - 1, Math.sin(a) * r * 0.93 + 1.5); } poly(c, p, 'rgba(18,16,34,.6)'); poly(c, q, lg(c, 0, -46, 0, 46, [0, shade(k, -0.35), 0.6, k, 1, shade(k, 0.3)])); poly(c, [-44, -8, -12, -26, 20, -24, 4, -12, -22, 2], rgba(shade(k, 0.6), 0.35)); for (i = 0; i < 3; i++) { u = ((t || 0) * 0.35 + i / 3) % 1; c.strokeStyle = rgba(shade(k, 0.7), 0.65 * (1 - u)); c.lineWidth = 2.4; c.beginPath(); if (c.ellipse) c.ellipse(4, 2, 8 + u * 40, 6 + u * 29, 0, 0, TAU); c.stroke(); } };
  SHAPES.pool = function (c, col, t) { var k = col || '#3fb4cc', i, m; glow(c, 0, 0, 120, k, 0.35); if (obDraw(c, 'pool', 1, cur && cur.set && cur.set.tm)) { for (i = 0; i < 7; i++) { m = Math.sin((t || 0) * 0.8 + i) * 4; line(c, -66 + hash(i) * 80 + m, -12 + i * 4, -44 + hash(i) * 88 + m, -12 + i * 4, rgba(shade(k, 0.7), 0.4), 1.6); } return; } oval(c, 0, 3, 116, 31, 'rgba(8,14,28,.75)'); oval(c, 0, 0, 108, 26, shade(k, -0.4)); oval(c, -5, 2, 88, 19, k); oval(c, -14, 4, 52, 10, shade(k, 0.35)); for (i = 0; i < 9; i++) { m = Math.sin((t || 0) * 0.8 + i) * 4; line(c, -70 + hash(i) * 90 + m, -14 + i * 3.6, -46 + hash(i) * 100 + m, -14 + i * 3.6, rgba(shade(k, 0.7), 0.6), 1.8); } for (i = 0; i < 6; i++) poly(c, [-104 + i * 40, 20 + hash(i) * 8, -92 + i * 40, 10 + hash(i * 3) * 8, -78 + i * 40, 22 + hash(i) * 8, -90 + i * 40, 31], ['#2b3a4c', '#38485a'][i % 2]); };
  SHAPES.hole = function (c, col) { var i, a, b, r, R, x, y, p = [], q = []; for (i = 0; i < 17; i++) { a = i / 17 * TAU; r = 41 + hash(i * 3) * 9; x = Math.cos(a); y = Math.sin(a); p.push(x * r * 1.02, y * r); q.push(x * (r - 6 - hash(i) * 5), y * (r - 6 - hash(i * 5) * 5)); } poly(c, p, '#7d6a52'); poly(c, q, col || '#0d0908'); for (i = 0; i < 17; i++) { b = (i + 0.5) / 17 * TAU; R = 47 + hash(i * 7) * 5; c.save(); c.translate(Math.cos(b) * R, Math.sin(b) * R); c.rotate(b + hash(i) * 0.8); box(c, -6, -4.5, 12, 9, 1, Math.sin(b + 0.7) < 0 ? '#a08a68' : '#5b4a42'); c.restore(); } poly(c, [-20, -30, 6, -34, 20, -18, -4, -22], 'rgba(120,96,120,.14)'); for (i = 0; i < 8; i++) poly(c, [-44 + i * 12, 50, -38 + i * 12, 41 - hash(i) * 6, -31 + i * 12, 50], i % 2 ? '#8a7458' : '#5b4a42'); };
  SHAPES.drum = function (c, col, t) { var k = col || '#e2c795', b = Math.max(0, Math.sin((t || 0) * 4.2)), i; oval(c, 4, 14, 58, 50, 'rgba(14,8,18,.5)'); poly(c, [-52, -2, 52, -2, 46, 34, 22, 48, -22, 48, -46, 34], '#7a3428'); poly(c, [10, 0, 52, -2, 46, 34, 22, 48, 4, 49], '#54202a'); for (i = 0; i < 7; i++) line(c, -48 + i * 16, 4 + Math.sin(i / 6 * PI) * 20, -40 + i * 13.4, 32 + Math.sin(i / 6 * PI) * 15, '#e0c48a', 2.2); oval(c, 0, -6, 54, 27, '#5d3a26'); oval(c, 0, -8, 50, 24, k); oval(c, -8, -11, 33, 13, shade(k, 0.3)); c.strokeStyle = rgba(shade(k, -0.4), 0.3 + b * 0.4); c.lineWidth = 1.6; c.beginPath(); if (c.ellipse) c.ellipse(0, -8, 12 + b * 26, 6 + b * 12, 0, 0, TAU); c.stroke(); };
  SHAPES.muzzle = function (c) { var i, a; glow(c, 0, 0, 92, '#ff8a3a', 0.25); disc(c, 0, 0, 50, '#241a1e'); poly(c, [-46, -14, -30, -39, 0, -48, 30, -38, 16, -30, -8, -36, -28, -22, -38, 0], '#8a6458'); disc(c, 0, 0, 39, '#3b2a2c'); disc(c, 0, 0, 31, '#0b080a'); poly(c, [-28, 8, -14, 26, 6, 30, 24, 18, 12, 24, -8, 22], 'rgba(255,150,80,.35)'); for (i = 0; i < 10; i++) { a = i / 10 * TAU; disc(c, Math.cos(a) * 44.5, Math.sin(a) * 44.5, 2.6, '#a57a62'); line(c, Math.cos(a) * 20, Math.sin(a) * 20, Math.cos(a + 0.3) * 30, Math.sin(a + 0.3) * 30, 'rgba(140,96,84,.45)', 2); } };
  SHAPES.dome = function (c, col) { var k = col || '#bfe4ee'; c.beginPath(); c.moveTo(-42, 44); c.lineTo(-42, -4); c.bezierCurveTo(-42, -52, 42, -52, 42, -4); c.lineTo(42, 44); c.closePath(); c.fillStyle = lg(c, -40, 0, 40, 0, [0, rgba(shade(k, 0.3), 0.5), 0.45, rgba(k, 0.14), 1, rgba(shade(k, -0.25), 0.45)]); c.fill(); c.strokeStyle = rgba(shade(k, 0.4), 0.85); c.lineWidth = 2; c.stroke(); poly(c, [-35, 34, -35, -6, -29, -24, -18, -34, -26, -18, -29, 0, -29, 34], 'rgba(255,255,255,.6)'); poly(c, [30, 30, 32, 2, 27, -16, 34, 0, 36, 30], 'rgba(255,255,255,.3)'); disc(c, 0, -45, 5, shade(k, 0.2)); oval(c, 0, 45, 48, 6, '#6b4a34'); oval(c, 0, 43.4, 45, 4.4, '#9a7350'); };
  SHAPES.sand = function (c, col, t) { var k = col || '#e8c98a', i, q; c.save(); c.scale(0.4, 1); glow(c, 0, 0, 60, k, 0.3); c.restore(); poly(c, [-6, -50, 6, -50, 3.2, -30, 2.4, 20, 4.4, 38, -4.6, 38, -2.6, 18, -3, -28], k); poly(c, [-2, -50, 0.6, -50, 0.2, 30, -1.6, 30], shade(k, 0.4)); for (i = 0; i < 34; i++) { q = (hash(i) + (t || 0) * 0.55) % 1; disc(c, (hash(i * 3) - 0.5) * (7 + q * 7), -50 + q * 92, 0.7 + hash(i * 5) * 1.1, i % 3 ? k : shade(k, 0.45)); } poly(c, [-30, 50, -14, 41, 0, 35, 12, 40, 30, 50], shade(k, -0.12)); poly(c, [-30, 50, -14, 41, 0, 35, -4, 44, -10, 50], shade(k, 0.2)); };
  SHAPES.torch = function (c, col) { var k = col || '#f2d9a0', i, a, p = []; glow(c, 0, 0, 86, k, 0.35); for (i = 0; i < 22; i++) { a = i / 22 * TAU; p.push(Math.cos(a) * (48 + hash(i * 3) * 4), Math.sin(a) * (48 + hash(i * 3) * 4)); } poly(c, p, rgba(k, 0.42)); disc(c, 0, 0, 40, rgba(shade(k, 0.3), 0.4)); disc(c, -2, -3, 25, rgba(shade(k, 0.6), 0.5)); };      // the round light of a torch or of the moon on a wall
  SHAPES.beacon = function (c, col) { poly(c, [-34, 470, -20, 30, 20, 30, 34, 470], '#2a2036'); poly(c, [6, 30, 20, 30, 34, 470, 10, 470], '#191226'); poly(c, [-30, 340, -27, 250, 27, 250, 30, 340], '#4a2c3c'); rect(c, -32, 24, 64, 9, '#191226'); poly(c, [-24, -26, 0, -58, 24, -26], '#191226'); rect(c, -21, -26, 42, 52, 'rgba(30,20,40,.55)'); glow(c, 0, 0, 170, col || '#fff6dc', 0.8); disc(c, 0, 0, 22, shade(col || '#fff6dc', 0.3)); };      // a lighthouse, its lamp at the point of the link
  var BEHIND = { torch: 1, beacon: 1, hole: 1, pool: 1, puddle: 1, dome: 1, smoke: 1, tower: 1, line: 1, moon: 1, sun: 1, clock: 1, window: 1, door: 1, horizon: 1, spot: 1, disc: 1 };
  var TALL = { bike: 150 };                                        // props that are not about 100 high
  // how strongly the shared picture holds right now: 1 at the cut, 0 in the free part of the shot
  function linkNow() {
    var l = null, w = 0, A = cur.linkIn, B = cur.linkOut, a = A ? 1 - ease(clamp(cur.t / Math.min(1.1, cur.dur * 0.45), 0, 1)) : 0, b = B ? ease(clamp((cur.t - (cur.dur - Math.min(1.3, cur.dur * 0.5))) / Math.min(1.1, cur.dur * 0.42), 0, 1)) : 0;
    if (A && a >= b) { l = A; w = a; } else if (B) { l = B; w = b; }
    return l && w > 0.0005 ? { l: l, w: w } : null;
  }
  function shapeOf(l) { return l && l.shape ? (l.as && SHAPES[l.as] ? l.as : (l.shape === 'disc' && SHAPES[l.link] ? l.link : l.shape)) : null; }
  // the shot already holds the real thing: an insert (the thing itself goes to x, y, s) or a face / a radio in close-up. Then no shape is drawn
  function covered(l) {
    var t = cur.sh.type, n = shapeOf(l); if (!n) return false; if (l.own || l.fit) return true; if (n === 'bar' || n === 'horizon' || n === 'smoke') return false;
    if (t === 'insert') return !(l.s < 0.1 && (n === 'lantern' || n === 'spot'));
    return (t === 'close' || t === 'reaction') && (!!cur.people.length || !!cur.sh.who);
  }
  function insertLink(l) { return !!l && (l.prop ? l.prop === cur.sh.prop : covered(l) && !!(l.own || l.fit || l.s >= 0.15)); }
  function lakeBand(c, W, crack) {             // shot field lake: true | 'crack': a lake of rust from edge to edge behind the people, a shore in front
    var t = cur.t, dy = Math.min(0, num(cur.hor, 0) * H), y0 = 448 + dy, y1 = 566 + dy, i, m, y, u, p = [-80, y0 + 4], q = [-80, y0 + 9]; for (i = 0; i <= 14; i++) { p.push(W * i / 14, y0 - 3 + hash(i * 3) * 8); q.push(W * i / 14, y0 + 5 + hash(i * 3) * 8); } p.push(W + 80, y0 + 2, W + 80, y1 + 40, -80, y1 + 40); q.push(W + 80, y0 + 8, W + 80, y1 + 40, -80, y1 + 40);
    poly(c, p, '#160a12'); poly(c, q, lg(c, 0, y0, 0, y1 + 20, [0, '#c05a28', 0.35, '#96401e', 1, '#4a1a1c'])); glow(c, W * 0.52, y0 + 40, W * 0.34, '#ff8a3c', 0.28);
    for (i = 0; i < 46; i++) { u = hash(i * 7); y = y0 + 12 + u * u * (y1 - y0); m = Math.sin(t * 0.6 + i * 1.7) * (3 + u * 8); var w = 26 + u * 120, x = hash(i) * (W + 100) - 50 + m; line(c, x, y, x + w, y + 0.6, i % 3 ? 'rgba(255,184,112,.36)' : 'rgba(44,12,24,.42)', 1.2 + u * 2.6); }
    for (i = 0; i < 9; i++) { m = (t * 0.25 + hash(i)) % 1; u = hash(i * 5); c.strokeStyle = 'rgba(255,214,150,' + (0.5 * (1 - m)).toFixed(2) + ')'; c.lineWidth = 1.6; c.beginPath(); if (c.ellipse) c.ellipse(W * hash(i * 11), y0 + 22 + u * 76, 6 + m * 34 * (0.5 + u), 2 + m * 8 * (0.5 + u), 0, 0, TAU); c.stroke(); }
    if (crack === 'crack') {
      var n = 30, g = clamp((t - 0.5) / 1.3, 0, 1) * n, X = [], Y = [], f, z; for (i = 0; i <= n; i++) { X.push(-30 + (W + 60) * i / n); Y.push(y0 + 58 + (hash(i * 3 + 1) - 0.5) * 34 + Math.sin(i * 0.6) * 9); }
      for (i = 0; i < g && i < n; i++) { f = Math.min(1, g - i); z = 3 + 5 * Math.sin((i + 0.5) / n * PI); var x2 = lerp(X[i], X[i + 1], f), y2 = lerp(Y[i], Y[i + 1], f); line(c, X[i], Y[i] + 3, x2, y2 + 3, 'rgba(26,8,26,.8)', z * 2); line(c, X[i], Y[i], x2, y2, '#fdf7ea', z); if (hash(i * 7) > 0.5 && g > i + 1) line(c, X[i], Y[i], X[i] + (hash(i * 5) - 0.3) * 70, Y[i] + (hash(i * 9) - 0.5) * 50, '#efe2d2', z * 0.45); }
      if (g < n && g > 0) glow(c, lerp(X[Math.floor(g)], X[Math.min(n, Math.floor(g) + 1)], g % 1), y0 + 58, 120, '#fff4dc', 0.7);
    }
    pGround(c, W, y1, '#5a3a2c', cur.set.tm, 17);
  }
  function groundLink() {                      // a ride on the ground at the cut: the ground and the people come to the wheels
    var lk = linkNow(), p; if (!lk || lk.l.prop !== 'bike' || cur.sh.type !== 'wide' || lk.l.y < 0.7) return null; p = cur.props.filter(function (q) { return q.id === 'bike'; })[0];
    return p && !p.y && !(p.go && p.go.y) ? { w: lk.w, y: (lk.l.y + lk.l.s / 2) * H, s: lk.l.s * H / TALL.bike } : null;
  }
  // a soft sun: warm disc that melts into its light, no rings
  SHAPES.sun = function (c, col) { var k = col || '#ffd98a'; c.save(); c.globalCompositeOperation = 'lighter'; sunGlow(c, 0, 0, 190, k, 0.7); c.restore(); c.fillStyle = rg(c, 0, 0, 0, 52, [0, mix(k, '#fffbe8', 0.75), 0.8, mix(k, '#fff3d0', 0.5), 0.94, k, 1, rgba(k, 0)]); c.beginPath(); c.arc(0, 0, 52, 0, TAU); c.fill(); };
  function linkShape(c, behind) {              // shapes and props the shot does not hold itself: they stand still for the whole shot
    [cur.linkIn, cur.linkOut].forEach(function (l, i) {
      if (!l || (i && cur.linkIn && cur.linkIn.shape === l.shape && cur.linkIn.prop === l.prop)) return;
      var sn = shapeOf(l), own = sn && SHAPES[sn], loose = l.prop && !(l.prop === 'bike' && cur.sh.ride) && !cur.props.some(function (p) { return p.id === l.prop; }) && !(cur.sh.type === 'insert' && cur.sh.prop === l.prop);
      if (!own && !loose) return; if (!!(own && BEHIND[sn]) !== behind || covered(l)) return;
      var x = l.x, y = l.y, s = l.s, B = cur.linkOut;
      if (i === 0 && B && B.shape === l.shape && B.prop === l.prop) { var u = ease(clamp(cur.t / cur.dur, 0, 1)); x = lerp(l.x, B.x, u); y = lerp(l.y, B.y, u); s = lerp(l.s, B.s, u); }
      if (cur.vis && /^(lantern|spot|torch|candle)$/.test(sn || '')) { farLight(c, x * view.W, y * H); return; } if (cur.vis && !/^(smoke|tower|horizon)$/.test(sn || '')) return;      // in the wide pictures only what belongs into a landscape; sun and moon stand in the sky (drawVista)
      c.save(); if (sn === 'horizon') { var lw = linkNow(), wl = lw && lw.l === l ? lw.w : 0; c.globalAlpha = 0.85 * (cur.sh.type === 'wide' ? 0.3 + 0.7 * wl : wl); } c.translate(x * view.W, y * H); var k = s * H / 100; c.scale(k * (l.dir === 'left' && l.shape === 'plane' ? -1 : 1), k); if (own) own(c, /^#[0-9a-f]{3,8}$/i.test(l.colour) ? l.colour : null, cur.t); else drawProp(c, l.prop, cur.t, {}); c.restore();
    });
  }

  // =================================================================== film mode: one scene drawn into a given canvas, no overlay
  function stubEl() { return { className: '', innerHTML: '', textContent: '', children: [], style: { setProperty: function () { } }, classList: { add: function () { }, remove: function () { }, toggle: function () { } }, appendChild: function () { }, insertBefore: function () { }, offsetWidth: 0, scrollTop: 0 }; }
  function filmSource(x) { return x && x.shots ? x : episodeOf(x && x.id ? x.id : x); }
  function copyOf(o, extra) { var r = {}, k; for (k in o) r[k] = o[k]; for (k in extra || {}) r[k] = extra[k]; return r; }
  function reactShot(sh) { var r = sh.react; return { type: 'reaction', who: r.who, expr: r.expr, from: r.from, fx: r.fx, k: r.k, hold: num(r.hold, 0.95), set: sh.set, time: sh.time, cam: r.cam || (r.expr === 'shocked' ? 'crash' : 'push'), sfx: r.sfx, tone: sh.tone, weather: sh.weather, hit: r.hit || null, score: r.score }; }
  function lineTime(o) { return readTime(o ? T(o).main : ''); }
  // long enough for a learner: 0.38 s per word of the learned language + 1.2 s, long words count by their letters
  function readTime(s) { s = plain(s || ''); var w = s.split(/\s+/).filter(function (x) { return /[\wÀ-ɏ]/.test(x); }).length; return s ? Math.max(1.25 + s.length / 13, 1.2 + 0.38 * w) : 0; }
  function shotDur(sh) {                         // with the time a changed or crying face needs (see feel)
    var b = baseDur(sh), d = b, t = sh.type || 'medium';
    if (t === 'reaction' && sh.from && sh.from !== sh.expr) d = Math.max(d, 2 * HOLD_FACE + 0.1);
    (sh.acts || []).forEach(function (a) { if (a.expr && a.who) d = Math.max(d, Math.max(HOLD_FACE, num(a.at, 0.5) * b) + (a.expr === 'cry' && t !== 'wide' ? 2 : HOLD_FACE + 0.1)); });
    if (t !== 'wide' && (sh.expr === 'cry' || (sh.chars || []).some(function (q) { return q.expr === 'cry'; }))) d = Math.max(d, 2);
    return d;
  }
  function baseDur(sh) {                         // the same length for playing, seeking and counting
    var t = sh.type || 'medium', min = t === 'reaction' ? num(sh.hold, num(sh.d, 0.95)) : num(sh.d, sh.line ? 0 : ({ wide: 3.6, insert: 2.4, black: 1.8 }[t] || 2.6));
    return Math.max(min, lineTime(sh.line) + num(sh.lead, 0));
  }
  // everything the film shows, in order: lesson parts left out, choices answered as saved, conditions and variants decided
  function filmPlan(ep) {
    var keep = shadow, out = []; shadow = JSON.parse(JSON.stringify({ flags: storySave().flags, bonds: storySave().bonds }));
    try {
      (function walk(list, ctx) {
        list.forEach(function (raw, n) {
          if (raw['if'] && !test(raw['if'])) return;
          var free = raw.vars && raw.vars.filter(function (v) { return v['if'] && test(v['if']); })[0], sh = raw.choice || free ? variant(raw) : copyOf(raw, { vars: null }), t = sh.type || 'medium';
          ['set', 'time', 'weather', 'tone'].forEach(function (k) { if (ctx && sh[k] == null && ctx[k] != null) sh[k] = ctx[k]; });
          if (t === 'check') { var yes = (sh.options || []).filter(function (o) { return o.ok; })[0]; if (yes) walk([].concat(yes.then || [], (yes.re || {}).then || []), sh); return; }      // the film keeps what the right answer sets in motion
          if (t === 'words' || t === 'rule' || t === 'facts') return;
          if (t === 'choice') {
            var opts = sh.options || [], o = opts[0]; if (!o) return;      // no choices: always the first answer
            if (sh.line) out.push(copyOf(sh, { type: 'close', options: null, react: null }));
            for (var k in (o.set || {})) if (shadow.flags[k] == null) shadow.flags[k] = o.set[k];
            if (!o.silent) out.push({ type: 'close', who: 'rider', expr: o.expr || 'determined', line: o.t, set: sh.set, time: sh.time, weather: sh.weather, tone: sh.tone });
            walk(o.then || [], sh); return;
          }
          out.push(copyOf(sh, { react: null }));
          if (sh.react && (!sh.react['if'] || test(sh.react['if']))) out.push(reactShot(sh));
        });
      })(ep.shots, null);
    } finally { shadow = keep; }
    if (out.length) { var a = out[0], z = out[out.length - 1]; a['in'] = a['in'] || ep['in']; z.out = z.out || ep.out; if (a.type === 'wide' && a.line) a.lead = 1.1; out.forEach(function (s) { if (s !== a) delete s['in']; if (s !== z) delete s.out; }); }
    return out;
  }
  function lineRoom(sh, ep) { return Math.max(shotDur(sh), voiceDur(sh.line, sh.who, ep)) + (sh.line2 ? Math.max(lineTime(sh.line2), voiceDur(sh.line2, sh.who2, ep)) : 0); }
  function filmSeconds(x) { var ep = filmSource(x), s = 0; if (!ep || !ep.shots) return 0; filmPlan(ep).forEach(function (sh) { s += lineRoom(sh, x && x.id || x); }); return Math.round(s * 10) / 10; }
  var sessions = [];
  // o = {canvas (16:9), onLine({who:{name,col}, text} | null), silent, keepScore}
  function film(x, o) {
    o = o || {}; var ep = filmSource(x), steps, offs = [], S, i, total = 0;
    if (!HAS_DOM || !ep || !ep.shots || !o.canvas || !o.canvas.getContext) return null;
    steps = filmPlan(ep); if (!steps.length) return null;
    steps.forEach(function (sh) { offs.push(total); total += o.silent ? shotDur(sh) + (sh.line2 ? lineTime(sh.line2) : 0) : lineRoom(sh, x.id || x); });
    var el = {}; ['el', 'dots', 'title', 'panel', 'sub', 'note', 'who', 'main', 'help', 'cards', 'rule', 'opts', 'chip', 'facts', 'skip'].forEach(function (k) { el[k] = stubEl(); }); el.cv = o.canvas;
    var st = { run: { id: x.id || (typeof x === 'string' ? x : 'scene'), ep: ep, def: null, steps: steps, i: -1, n: -1, clock: 0, actors: {}, done: null, o: { manual: !!o.silent, panel: !!o.panel }, mood: null, film: true, ended: false, offs: offs, onLine: o.onLine }, cur: null, dom: el, view: { cw: 0, ch: 0, k: 1, W: 1280, sh: 0, dpr: 1, pt: false } };
    try { var L = RB.levels && RB.levels.get && RB.levels.get(st.run.id); st.run.def = L || null; } catch (e) { }
    function inside(fn) {                       // the player's own state is put aside while this scene is drawn
      var a = run, b = cur, d = dom, v = view, m = mute, w = low; run = st.run; cur = st.cur; dom = st.dom; view = st.view; mute = !!o.silent; low = false;
      try { return fn(); } catch (e) { log(e); } finally { st.run = run || st.run; st.cur = cur; run = a; cur = b; dom = d; view = v; mute = m; low = w; }
    }
    S = {
      id: st.run.id, dur: Math.round(total * 100) / 100, t: 0, ended: false, _st: st,
      step: function (dt) { if (S.dead) return; inside(function () { tick(clamp(num(dt, 0), 0, 0.1)); }); S.sync(); },
      sync: function () { var r = st.run, c = st.cur; S.ended = r.ended; S.t = Math.min(total, offs[Math.max(0, r.i)] + (c ? Math.min(c.t, c.dur) : 0)); if (S.ended) S.t = S.dur; },
      seek: function (t) {
        if (S.dead) return; t = clamp(num(t, 0), 0, Math.max(0, total - 0.05));
        inside(function () {
          var k = 0, quiet = run.o.manual, m = mute; while (k < offs.length - 1 && offs[k + 1] <= t) k++;
          hush(); line0(); run.ended = false; run.i = k - 1; run.n = k ? k - 1 : -1; run.clock = offs[k]; run.mood = k ? run.mood : null; var sc = null; steps.slice(0, k + 1).forEach(function (q) { sc = q.score || sc; });
          run.o.manual = true; mute = true; next(); var rest = t - offs[k]; while (rest > 0.001) { var h = Math.min(0.05, rest), was = cur; tick(h); rest -= h; if (cur !== was) break; } run.o.manual = quiet; mute = m;
          if (!quiet) mood(sc || ep.score || TONE_SCORE[ep.tone] || 'mystery'); if (!quiet && !mute && cur) { sound('sceneStart', run.id, ep); soundShot(cur.sh, cur.t); }
        }); S.sync();
      },
      // for another player (js/story-side.js): shows shot i at second t, dur = its length there. The shot never ends by itself
      at: function (i, t, dur) {
        if (S.dead) return; inside(function () {
          if (run.i !== i || !cur || t < cur.t - 0.06) { run.ended = false; run.i = i - 1; run.n = i - 1; run.clock = offs[i] || 0; next(); }
          if (!cur || run.i !== i) return; if (dur > 0.1) cur.dur = cur.base = dur; var g = 0; while (t - cur.t > 0.1 && g++ < 400) { quick = 1e9; quickN = 0; tick(0.05); } quick = 0; tick(clamp(t - cur.t, 0, 0.1));
        });
      },
      ready: function () { var ok = true; inside(function () { ok = picsReady(run.pics || []) && !(cur && cur.vWait) && !(cur && cur.people.some(function (p) { return !p.a.body && !p.a.c.rig && RB.stageBodies && RB.stageBodies.has && RB.stageBodies.has(p.a.id, p.a.c); })); }); return ok; },
      nextReady: function () { var ok = true; inside(function () { ok = picsReady(run.pics1 || []); }); return ok; },
      preload: function () { inside(function () { preloadProps(run.ep, run.id); }); },
      pause: function (on) { inside(function () { if (!o.silent) sound('pause', !!on); scoreDo('pause', !!on); if (on) { hush(); cur.tts = false; } }); },
      stop: function () { if (S.dead) return; inside(function () { hush(); line0(); if (!o.silent) sound('sceneEnd', run.id, { skipped: !run.ended }); if (!o.silent && !o.keepScore) { var s = scoreApi(); try { if (s && s.stop) s.stop(0.4); } catch (e) { log(e); } } }); S.dead = true; sessions.splice(sessions.indexOf(S), 1); if (!run && !sessions.length && !o.keepSets) freeSets(); }
    };
    sessions.push(S);
    inside(function () { fit(); if (!o.silent) { mood(ep.score || TONE_SCORE[ep.tone] || 'mystery'); sound('sceneStart', run.id, ep); } next(); });
    if (!st.cur) { S.stop(); return null; }
    S.step(0); return S;
  }
  function line0() { if (run && run.film && run.onLine && run.lineOn) { run.lineOn = false; try { run.onLine(null); } catch (e) { log(e); } } }
  // paints the sets of the first shot ahead of time, while the scene before is still running
  function filmPrepare(x, canvas) {
    var ep = filmSource(x); if (!HAS_DOM || !ep || !ep.shots) return false;
    var p = filmPlan(ep)[0]; if (!p) return false; var a = run, b = cur, v = view, w = low; run = { ep: ep, film: true }; low = false; cur = { sh: p }; view = { W: 1280, k: (canvas && canvas.width ? canvas.width : 1280) / 1280, dpr: 1 };
    try { loadSets(p); return true; } catch (e) { log(e); return false; } finally { run = a; cur = b; view = v; low = w; }
  }

  // =================================================================== the ending (BIBLE 7.5) and what a replay may save
  function endingOf(F, B) {
    var n = F.captain !== 'exposed' ? 1 : 0, w = { mila_truth: 'told', guze_guilt: 'forgiven', offer: 'refused', admiral: 'chair', watch: 'refused' }, k, hour = F.hour || 'returned', b = function (id) { return num(B[id], 0); };
    for (k in w) if (F[k] === w[k]) n++;
    if (hour === 'kept') return 'keeper';
    if (n >= 5 && hour === 'returned' && F.moon_qaws && F.moon_tarxien && F.moon_birgu && b('nonna') >= 3 && b('guze') >= 2) return 'hidden';
    if (n >= 3) return hour === 'shared' ? 'ship' : 'table';
    return 'keeper';
  }
  var ENDS = ['table', 'ship', 'keeper', 'hidden'];
  // called when the last boss falls: works out the ending from the decisions, marks it as seen (end_…), the first one also as `ending`. {peek:true} only looks
  function ending(o) { var s = storySave(), e = endingOf(s.flags, s.bonds); if (!(o && o.peek)) { s.flags['end_' + e] = true; if (ENDS.indexOf(s.flags.ending) < 0) s.flags.ending = e; persist(); } return e; }
  function endings() { var F = storySave().flags; return ENDS.filter(function (e) { return !!F['end_' + e]; }); }
  // a replay saves nothing, except moon choices (always) and, after the first ending, the big choices
  function keepReplay(sh, o) {
    var S = storySave(), i = (sh.options || []).indexOf(o), was = S.flags['c_' + sh.id], k, big = !!sh.big && ENDS.indexOf(S.flags.ending) >= 0, any = false, p;
    for (k in (o.set || {})) if (big || k.indexOf('moon_') === 0) { S.flags[k] = o.set[k]; any = true; }
    if (big && was !== i) {                    // the old answer's bonds are taken back, so that replays cannot pile them up
      p = typeof was === 'number' && sh.options[was]; for (k in ((p && p.bond) || {})) S.bonds[k] = clamp(num(S.bonds[k], 0) - p.bond[k], -5, 5); for (k in (o.bond || {})) S.bonds[k] = clamp(num(S.bonds[k], 0) + o.bond[k], -5, 5);
      if (sh.id) S.flags['c_' + sh.id] = i; any = true;
    }
    if (any) persist();
  }

  // Nonna's kitchen shelf: one object for each big choice, in every later kitchen picture. Nobody mentions it.
  function paperS(c, w, h, col, rows, rot) { c.save(); c.rotate(rot || 0); box(c, -w / 2, -h / 2, w, h, 2, col || '#efe2c2', '#7a5c38', 2.4); for (var i = 0; i < rows; i++) line(c, -w / 2 + 9, -h / 2 + 13 + i * 11, w / 2 - 9 - hash(i + rows) * 22, -h / 2 + 13 + i * 11, 'rgba(70,45,30,.65)', 2.6); c.restore(); }
  function hookS(c) { box(c, -9, -44, 18, 14, 3, '#6b4a2c', '#2f1d0f', 2); c.strokeStyle = '#8c8f94'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, -32); c.lineTo(0, 2); c.arc(-13, 2, 13, 0, PI); c.stroke(); }
  function cupsS(n) { return function (c) { for (var i = 0; i < n; i++) { c.save(); c.translate(n > 1 ? (i ? 30 : -30) : 0, 6); c.scale(0.72, 0.72); PROPS.cup(c, 0, {}); c.restore(); } }; }
  function asProp(id, s, rot) { return function (c) { c.save(); c.rotate(rot || 0); c.scale(s || 0.9, s || 0.9); PROPS[id](c, 0, {}); c.restore(); }; }
  var SHELF = [       // flag, level of the choice, {value: painter around 0,0, about 100 high, standing on y = 48}
    { f: 'ticket', at: 'ta_qali', v: { kept: asProp('ticket', 0.85, -0.12), pawned: function (c) { poly(c, [-24, 48, -18, 4, 18, 4, 24, 48], '#6a5636'); rect(c, -9, -10, 18, 14, '#8a7146'); disc(c, 0, -14, 8, '#a68a55'); line(c, -14, 12, -18, 42, 'rgba(255,235,190,.45)', 4); } } },
    { f: 'cable', at: 'blue_grotto', v: { public: function (c) { paperS(c, 78, 90, '#e4dcc4', 7, 0.05); rect(c, -28, -38, 56, 12, '#3a2c24'); }, secret: function (c) { c.strokeStyle = '#9aa0a6'; c.lineWidth = 6; c.beginPath(); c.moveTo(12, -40); c.lineTo(12, 18); c.arc(-8, 18, 20, 0, PI); c.lineTo(-28, 4); c.stroke(); c.beginPath(); c.arc(12, -45, 6, 0, TAU); c.stroke(); poly(c, [-28, 2, -36, 14, -26, 14], '#9aa0a6'); } } },
    { f: 'mila_truth', at: 'comino', v: { told: function (c) { box(c, -36, -44, 72, 90, 4, '#8a5a2c', '#3a2212', 3); box(c, -27, -35, 54, 72, 2, '#d8c39a'); disc(c, 0, -8, 13, '#7a4a30'); oval(c, 0, -14, 15, 10, '#2f1d16'); c.fillStyle = '#4c7f8c'; c.beginPath(); c.arc(0, 36, 22, PI, TAU); c.fill(); line(c, -22, -28, -6, -32, 'rgba(255,255,255,.5)', 4); }, hidden: function (c) { box(c, -40, 38, 80, 10, 3, '#8a5a2c', '#3a2212', 2.4); line(c, -14, 38, -4, 22, '#5a3a1f', 5); } } },
    { f: 'guze_guilt', at: 'xlendi', v: { forgiven: cupsS(2), later: cupsS(1) } },
    { f: 'captain', at: 'rifugi_birgu', v: { invited: function (c) { c.fillStyle = '#26364f'; c.beginPath(); c.moveTo(-44, 24); c.quadraticCurveTo(-52, -18, 0, -24); c.quadraticCurveTo(52, -18, 44, 24); c.closePath(); c.fill(); rect(c, -44, 14, 88, 14, '#16202f'); c.fillStyle = '#0d1118'; c.beginPath(); c.moveTo(-40, 28); c.quadraticCurveTo(0, 54, 40, 28); c.closePath(); c.fill(); anchorShape(c, 0, 0, 0.3, '#d9a441'); }, protected: function (c) { disc(c, 0, 26, 21, '#7a5520'); disc(c, -1, 24, 18, '#d0a045'); anchorShape(c, 0, 24, 0.24, '#6b4818'); }, exposed: function (c) { paperS(c, 60, 94, '#ede0bf', 8, -0.04); } } },
    { f: 'offer', at: 'arca_torrette', v: { refused: function (c) { poly(c, [-40, 6, -4, -6, 2, 8, -6, 20, 2, 32, -34, 44], '#e9d9b0'); poly(c, [12, -12, 44, -2, 36, 38, 10, 26, 18, 14, 8, 2], '#e0cd9f'); line(c, -30, 18, -12, 14, '#7a4a30', 3); line(c, 22, 8, 36, 12, '#7a4a30', 3); }, boarded: function (c) { c.save(); c.rotate(-0.08); box(c, -44, -4, 88, 46, 5, '#dfe6e8', '#5a6b74', 2.4); rect(c, 18, -4, 3, 46, '#8fa0a8'); rect(c, -38, 2, 50, 9, '#3f6f8c'); for (var i = 0; i < 7; i++) rect(c, -36 + i * 7, 20, hash(i) * 4 + 1, 16, '#26313a'); c.restore(); } } },
    { f: 'admiral', at: 'cuore_arca', v: { chair: asProp('glove', 0.9, 0.1), island: asProp('feather', 0.95, 0.5) } },
    { f: 'promise', at: 'birgu_1565', v: { promised: asProp('bread', 0.8), silent: function (c) { c.save(); c.rotate(1.35); c.scale(0.85, 0.85); PROPS.spoon(c, 0, {}); oval(c, 0, -34, 15, 20, 'rgba(18,12,10,.8)'); c.restore(); } } },
    { f: 'watch', at: 'gozo_cupola', v: { refused: hookS, taken: function (c) { hookS(c); for (var i = 0; i < 9; i++) { c.strokeStyle = '#d0a045'; c.lineWidth = 3.4; c.beginPath(); c.ellipse(-24 + Math.sin(i * 0.5) * 7, 8 + i * 9, 4, 6, i % 2, 0, TAU); c.stroke(); } } } },
    { f: 'hour', at: 'cuore_tempo', v: { shared: asProp('bell', 0.85), kept: function (c) { c.save(); c.translate(0, 26); c.rotate(-0.15); c.strokeStyle = '#17120f'; c.lineWidth = 15; c.lineCap = 'round'; c.beginPath(); c.moveTo(-26, 0); c.quadraticCurveTo(0, -20, 26, 0); c.stroke(); disc(c, -32, 6, 14, '#17120f'); disc(c, 32, 6, 14, '#17120f'); c.restore(); } } }
  ];
  function levelNo(id) { try { var a = RB.levels.all, i; if (typeof a === 'function') a = a(); if (a) for (i = 0; i < a.length; i++) if (a[i].id === id) return i; } catch (e) { } return -1; }
  function levelNow() {                 // the level of this scene (episode, or `at` of a scene), otherwise the furthest episode seen
    var id = run && (run.ep && run.ep.at || run.def && run.def.id), n = id ? levelNo(id) : -1, k, E; if (n >= 0) return n; if (run && run.ep && run.ep.at === 'end') return 1e6;
    E = (RB.save && RB.save.episodes) || {}; for (k in E) if (E[k]) n = Math.max(n, levelNo(k)); return n < 0 ? 0 : n;
  }
  function past(id) { var n = levelNo(id); return n >= 0 && levelNow() >= n; }
  var TABLE = ['mellieha', 'marsaxlokk', 'marsalforn', 'rifugi_birgu', 'sancta_sanctorum', 'pioggia_ta_qali'];      // here one more person sits down
  function plates() { return levelNow() >= 1e6 ? 11 : 2 + TABLE.filter(past).length; }
  function treeNow() { return past('serra_robot') ? 'sprout' : (past('arca_motori') ? 'burnt' : 'tree'); }
  function kitchenKey() { return shelfItems().map(function (z) { return z.f + z.v; }).join('') + '|' + plates() + treeNow() + (past('arca_hangar') ? 's' : ''); }
  function drawTree(c, x, y, h, tm) {          // Ċikku's tree outside the window
    var k = treeNow(), w = land('#4a3020', tm, 0.12), i; c.save(); c.translate(x, y); c.scale(h / 100, h / 100); c.lineCap = 'round';
    if (k === 'tree') { line(c, 0, 0, -3, -48, w, 9); line(c, -3, -40, -22, -62, w, 5); line(c, -3, -44, 18, -66, w, 5); for (i = 0; i < 26; i++) { var a = hash(i) * TAU, r = hash(i * 3) * 30; oval(c, -2 + Math.cos(a) * r * 1.15, -72 + Math.sin(a) * r * 0.8, 9 + hash(i * 5) * 5, 6, land(['#2f5a2a', '#3f7434', '#5c9040'][i % 3], tm, 0.1), a); } for (i = 0; i < 3; i++) oval(c, -16 + i * 15, -52 + (i % 2) * 9, 5.5, 8, land('#9aa83a', tm, 0.05)); }
    else { poly(c, [-9, 0, -7, -26, -2, -20, 1, -31, 5, -19, 8, -24, 10, 0], '#17110f'); if (k === 'burnt') for (i = 0; i < 5; i++) oval(c, i * 3 - 4, -44 - i * 17, 6 + i * 3, 9, 'rgba(90,84,88,' + (0.3 - i * 0.05).toFixed(2) + ')'); else { line(c, 13, 0, 14, -17, '#5c9a3a', 2.6); oval(c, 9, -18, 6, 3, '#6fb344', 0.5); oval(c, 19, -20, 6, 3, '#7fc452', -0.5); } }
    c.restore();
  }
  function drawTable(c, W) {              // the table grows during the story; nobody explains it
    var n = plates(), w = Math.min(W * 0.5, 170 + n * 46), x = W * 0.4 - w / 2, i; if (!past('arca_hangar')) { rect(c, x + 16, 566, w - 32, 9, '#4a2c18'); for (i = 0; i < 3; i++) rect(c, x + 30 + i * (w - 70) / 2, 572, 9, 36, '#3a2212'); }
    rect(c, x + 14, 534, 12, 80, '#4a2a16'); rect(c, x + w - 26, 534, 12, 80, '#4a2a16'); box(c, x, 514, w, 22, 4, '#8a5530', '#3a2010', 3); rect(c, x + 6, 516, w - 12, 5, '#b57a48');
    for (i = 0; i < n; i++) { var u = x + 28 + i * (w - 56) / Math.max(1, n - 1); oval(c, u, 511, 17, 5, '#8f7f66'); oval(c, u, 509.5, 16, 4.4, '#f1e8d2'); oval(c, u, 509, 10, 2.6, i ? '#dccfb2' : '#c8642d'); }
  }
  // the objects standing there at this point of the story (a replay of an early episode shows only what was there then)
  function shelfItems(levelId) {
    var now = levelId ? levelNo(levelId) : (run ? levelNow() : -1);
    return SHELF.filter(function (s) { var v = flag(s.f); if (typeof v !== 'string' || !s.v[v]) return false; return now < 0 || levelNo(s.at) < 0 || levelNo(s.at) < now; }).map(function (s) { return { f: s.f, v: flag(s.f), level: s.at }; });
  }
  function drawShelf(c, x, y, w, levelId) {          // free part of the shelf, y = upper edge of the board
    var it = shelfItems(levelId), step = w / 10; if (!it.length) return 0;
    it.forEach(function (q) { var n = 0, s = null; SHELF.forEach(function (z, i) { if (z.f === q.f) { n = i; s = z; } }); c.save(); c.translate(x + (n + 0.5) * step, y - 27); c.scale(0.56, 0.56); s.v[q.v](c); c.restore(); });
    return it.length;
  }

  // =================================================================== checking the data (for the writers)
  var SHOTS = ['wide', 'medium', 'two', 'close', 'reaction', 'over', 'split', 'insert', 'pov', 'words', 'rule', 'check', 'choice', 'black'];
  var CAMS = ['push', 'pull', 'left', 'right', 'up', 'down', 'still', 'crash', 'tilt', 'hand'];
  var KEYEP = {}; 'ta_qali xlendi rifugi_birgu ruggine_madre occhio_ciclone arca_torrette arca_motori birgu_1565 gozo_cupola clessidra cuore_tempo'.split(' ').forEach(function (k) { KEYEP[k] = 1; });
  // old words for a feeling mark: nothing is drawn any more, they only make the face a little stronger
  var SIGNS = ['exclaim', 'question', 'sweat', 'hearts', 'anger', 'steam', 'sparkle', 'gloom', 'lines', 'stars', 'notes', 'zzz', 'bulb', 'tears', 'dust'];
  var seconds = {};
  function validate(id, scene, warn) {
    var raw = scene || RB.storyEpisodes[id], out = [], list = Array.isArray(raw) ? raw : [raw], def = null;
    if (!raw) return ['no episode ' + id];
    if (!scene && RB.levels && RB.levels.get) { try { def = RB.levels.get(id); } catch (e) { } if (!def) out.push('no level with the id ' + id); }
    if (Array.isArray(raw) && raw[raw.length - 1]['if']) out.push('the last episode variant must have no if');
    list.forEach(function (ep, vi) {
      var C = CAM, pre = list.length > 1 ? '[variant ' + vi + '] ' : '', checks = 0, sec = 0, has = {}, said = '', ws;
      function bad(s) { out.push(pre + s); }
      function text(o, w, max) {
        if (o == null) { bad(w + ': text missing'); return; }
        if (o.L) { ['it', 'de', 'es'].forEach(function (l) { if (!o.L[l]) bad(w + ': L.' + l + ' missing'); else text(o.L[l], w + '.L.' + l, max); }); return; }
        ['it', 'de', 'es'].forEach(function (l) {
          var s = o[l]; if (!s || typeof s !== 'string') { bad(w + ': ' + l + ' missing'); return; }
          if ((s.match(/\*/g) || []).length % 2) bad(w + ': odd number of * in ' + l);
          var n = plain(s).split(/\s+/).filter(function (x) { return /[\wÀ-ɏ]/.test(x); }).length; if (n > (max || 18)) bad(w + ': ' + n + ' words in ' + l + ' (max ' + (max || 18) + ')');
        });
        said += ' ' + plain(o.it || '').toLowerCase();
      }
      function one(set, x, w, what) { if (x && !set[x]) bad(w + ': unknown ' + what + ' ' + x); }
      function who(x, w) { if (x && !castOf(ep, x)) bad(w + ': unknown character ' + x); }
      function fx(x, w) { if (x && SIGNS.indexOf(x) < 0) bad(w + ': unknown fx ' + x); }
      function prop(x, w) { if (!x) bad(w + ': prop missing'); else if (!PROPS[x] && /^[a-z_]+$/i.test(x)) bad(w + ': unknown prop ' + x); }
      function link(l, w) {
        if (!l) return; var n = (l.shape ? 1 : 0) + (l.prop ? 1 : 0) + (l.who ? 1 : 0);
        if (n !== 1) bad(w + ': exactly one of shape, prop, who'); if (l.colour && !/^#[0-9a-f]{3,8}$/i.test(l.colour)) bad(w + ': colour must be #rrggbb'); if (l.as && !SHAPES[l.as]) bad(w + ': unknown shape in as: ' + l.as); if (l.shape && !SHAPES[l.shape]) bad(w + ': unknown shape ' + l.shape); if (l.prop) prop(l.prop, w); who(l.who, w);
        if (!(l.x >= -0.3 && l.x <= 1.3) || !(l.y >= -0.3 && l.y <= 1.3)) bad(w + ': x and y are 0..1 of the picture'); if (!(l.s > 0 && l.s <= 4)) bad(w + ': s = height as a share of the picture');
      }
      function time(o) { return lineTime(o); }
      function shot(s, w, inner) {
        if (s.choice) s = variant({ choice: s.choice });
        var t = shotType(s), ok = 0; [['size', C.sizes], ['frame', C.frames], ['angle', C.angles], ['move', C.moves]].forEach(function (q) { if (s[q[0]] && q[1].indexOf(s[q[0]]) < 0) bad(w + ': unknown ' + q[0] + ' ' + s[q[0]]); }); if (typeof s.focus === 'string' && C.focuses.indexOf(s.focus) < 0) bad(w + ': unknown focus ' + s.focus); if ((s.frame === 'ots' || s.frame === 'hip') && !s.over) bad(w + ': ' + s.frame + ' needs over');
        if (SHOTS.indexOf(t) < 0) { bad(w + ': unknown type ' + t); return; }
        has[t] = 1; if (inner && (t === 'check' || t === 'choice')) bad(w + ': no ' + t + ' inside then');
        one(SETS, s.set, w, 'set'); if (s.vista && (typeof s.vista !== 'string' || t !== 'wide' && !(s.ride && /^(fs|mws|ms)$/.test(s.size || '')))) bad(w + ': vista is a name, for type wide or for a close ride (ride with size fs, mws, ms)'); if (s.mono && !MONO[s.mono]) bad(w + ': unknown mono ' + s.mono); [].concat(s.titans || []).forEach(function (q) { if (!q || q.id !== 'cliff' && !TITAN[q.id]) bad(w + ': unknown titan ' + (q && q.id)); }); if (s.ride && (t === 'insert' || !/^(ews|ws|fs|mws|ms)$/.test(s.size || ''))) bad(w + ': ride needs size ews, ws or fs'); if (s.ride && ((s.chars || []).some(function (q) { return (q.id || q) === 'rider'; }) || (s.props || []).some(function (q) { return q.id === 'bike'; }) || s.who === 'rider' && !s.voice)) bad(w + ': ride draws the rider and the bike: take rider out of chars, bike out of props, or write voice:true'); one(TIME, s.time, w, 'time'); one(COLOSSI, s.colossus, w, 'colossus'); if (s.cam && CAMS.indexOf(s.cam) < 0) bad(w + ': unknown cam ' + s.cam);
        ['who', 'who2', 'other', 'over', 'hand'].forEach(function (k) { who(s[k], w); }); ['expr', 'expr2', 'otherExpr', 'from'].forEach(function (k) { one(EXPR, s[k], w, 'expression'); }); one(POSE, s.pose, w, 'pose'); one(POSE, s.pose2, w, 'pose'); fx(s.fx, w);
        if (s.line) { text(s.line, w); sec += time(s.line); } else if (t !== 'words' && t !== 'rule') sec += t === 'reaction' ? num(s.hold, 0.95) : num(s.d, 2.8);
        if (s.line2) { text(s.line2, w + ' line2'); sec += time(s.line2); if (!s.who2) bad(w + ': who2 missing'); }
        if ((t === 'close' || t === 'reaction' || t === 'over' || t === 'split') && !s.who) bad(w + ': who missing');
        if (t === 'split' && !s.other) bad(w + ': other missing');
        if (t === 'insert') { prop(s.prop, w); if (s.label) text(s.label, w + ' label'); }
        (s.chars || []).forEach(function (q) { if (typeof q === 'string') { who(q, w); return; } who(q.id, w); one(EXPR, q.expr, w, 'expression'); one(POSE, q.pose, w, 'pose'); });
        (s.props || []).forEach(function (q) { prop(q.id, w); });
        (s.acts || []).forEach(function (q) { who(q.who, w); one(EXPR, q.expr, w, 'expression'); one(POSE, q.pose, w, 'pose'); fx(q.fx, w); });
        link(s['in'], w + ' in'); link(s.out, w + ' out');
        if (s.react) { if (!s.react.who) bad(w + ': react.who missing'); who(s.react.who, w); one(EXPR, s.react.expr, w, 'expression'); fx(s.react.fx, w); sec += 0.95; }
        if (t === 'words') sec += 1.75 * (s.words || ep.words || []).length + 1;
        if (t === 'rule') { text(s.rule || s.line, w + ' rule', 22); if (!s.ex || s.ex.length < 2 || s.ex.length > 3) bad(w + ': 2-3 examples needed'); (s.ex || []).forEach(function (x, i) { text(x, w + ' ex ' + i); sec += 3; }); }
        if (t === 'check') {
          checks++; if (!s.options || s.options.length !== 3) bad(w + ': 3 options needed');
          (s.options || []).forEach(function (o, i) { text(o.t, w + ' option ' + i); if (o.ok) ok++; if (!o.re) { bad(w + ' option ' + i + ': re missing'); return; } who(o.re.who, w); one(EXPR, o.re.expr, w, 'expression'); fx(o.re.fx, w); if (o.re.line) text(o.re.line, w + ' option ' + i + ' re'); [].concat(o.then || [], o.re.then || []).forEach(function (x, j) { var keep = sec; shot(x, w + ' option ' + i + ' then ' + j, true); if (!o.ok) sec = keep; }); });
          if (ok !== 1) bad(w + ': exactly one option needs ok:true'); if (s.why) text(s.why, w + ' why', 22); else bad(w + ': why missing');
        }
        if (t === 'choice') {
          if (!s.id) bad(w + ': id missing'); if (!s.options || s.options.length < 2 || s.options.length > 3) bad(w + ': 2-3 options needed'); if (s.q) text(s.q, w + ' q');
          (s.options || []).forEach(function (o, i) { text(o.t, w + ' option ' + i); (o.then || []).forEach(function (x, j) { var keep = sec; shot(x, w + ' option ' + i + ' then ' + j, true); if (i) sec = keep; }); });
        }
        (s.vars || []).forEach(function (v, i) { ['line', 'line2'].forEach(function (k) { if (v[k]) text(v[k], w + ' vars ' + i); }); who(v.who, w); one(EXPR, v.expr, w, 'expression'); });
      }
      if (!ep || !ep.shots) { bad('shots missing'); return; }
      one(SETS, ep.set, 'episode', 'set'); one(TIME, ep.time, 'episode', 'time'); if (!TONE_SCORE[ep.tone]) bad('unknown tone ' + ep.tone);
      if (ep.title) text(ep.title, 'title', 6); else if (!scene) bad('title missing');
      var lf = -1; ep.shots.forEach(function (s, i) { if (!/^(words|rule|check)$/.test(s.type)) lf = i; });
      ep.shots.forEach(function (s, i) { shot(s, 'shot ' + i); if (s['in'] && i) bad('shot ' + i + ': in belongs on the first shot'); if (s.out && i !== lf) bad('shot ' + i + ': out belongs on the last shot of the film (before words, rule, check)'); }); link(ep['in'], 'episode in'); link(ep.out, 'episode out');
      [[ep['in'] || (ep.shots[0] || {})['in'], ep.shots[0], 'in'], [ep.out || (ep.shots[lf] || {}).out, ep.shots[lf], 'out']].forEach(function (z) { var l = z[0], q = z[1] || {}; if (l && l.who && !(q.who === l.who || q.who2 === l.who || q.other === l.who || (q.chars || []).some(function (p) { return (p.id || p) === l.who; }))) bad(z[2] + ': ' + l.who + ' is not in that shot'); if (l && (q.type === 'black' || q.type === 'words' || q.type === 'rule' || q.type === 'check')) bad(z[2] + ': a ' + q.type + ' shot cannot hold the shared picture'); });
      if (warn) { warn.length || 0; try { advice(ep, function (s) { warn.push(pre + 'camera: ' + s); }); } catch (e) { log(e); } }
      (ep.ride || []).forEach(function (q, i) { var w = 'ride ' + i; if (!q.line) bad(w + ': line missing'); else text(q.line, w); if (q.who) who(q.who, w); if (typeof q.at !== 'number' || q.at < 0 || q.at > 1) bad(w + ': at must be 0..1'); });
      if (scene) return;
      if (checks !== 1) bad(checks + ' checks (exactly 1 needed)'); if (!has.words) bad('no words shot'); if (!has.rule) bad('no rule shot');
      ws = wordList(ep.words, def); if (ws.length < 3 || ws.length > 8) bad(ws.length + ' words (3-8 needed)');
      ws.forEach(function (w) {
        if (!w.id) { bad('word not in data-words.js: ' + w.it); return; }
        if (def && w.topic !== def.topic) bad('word of another topic: ' + w.it + ' (' + w.topic + ', level: ' + def.topic + ')');
        if (!(ep.pics && (ep.pics[w.it] || ep.pics[w.id]))) bad('no picture for ' + w.it);
        var stem = short(w.it).toLowerCase().replace(/^(il|lo|la|i|gli|le|un|una)\s+|^(l'|un')/, '');
      });
      seconds[id] = Math.round(sec = filmSeconds(ep)); if (sec > 65) bad('the film is about ' + Math.round(sec) + ' s long (aim for 35-55)');
    });
    return out;
  }

  // =================================================================== API
  function enabled() { return HAS_DOM && !(RB.story && RB.story.enabled === false); }
  function has(d) { var e = episodeOf(d && d.id ? d.id : d); return !!(e && e.shots && e.shots.length); }
  function failed(e) { log(e); if (run) { run.done = null; finish(); } return false; }
  function play(d, done, o) {
    o = o || {}; var id = d && d.id ? d.id : d, ep, def;
    if (!enabled()) return false;
    try {
      ep = episodeOf(id); if (!ep || !ep.shots) return false;
      def = d && d.id ? d : (RB.levels && RB.levels.get ? RB.levels.get(id) : null);
      return begin(ep, id, done, { level: true, def: def, replay: !!o.replay, manual: !!o.manual });
    } catch (e) { return failed(e); }
  }
  // only the given shots, without words, rule, check or closing card (side quests, café)
  function playScene(sc, done, o) {
    o = o || {}; if (!enabled() || !sc || !sc.shots || !sc.shots.length) return false;
    try { return begin(sc, sc.id || 'scene', done, { level: false, replay: !!o.replay, manual: !!o.manual }); } catch (e) { return failed(e); }
  }
  function wire() {
    if (wire.on || !RB.bus || !RB.bus.on) return; wire.on = 1;
    RB.bus.on('crash', function () { crashes++; lastRide = 'crash'; });
    RB.bus.on('screen', function (e) {
      if ((e && (e.name || e.screen || e.to) || e) !== 'results') return;
      var st = null; try { st = RB.game.session.sim.state; } catch (x) { }
      rideHp = st && st.hpMax ? st.hp / st.hpMax : 1; lastRide = crashes > 1 ? 'crash' : (rideHp < 0.3 ? 'narrow' : 'clean'); crashes = 0;
    });
  }
  // the picture stands still while the volume panel is open; a recorded line goes on where it stopped, a line of the browser voice ends
  function still(on) {
    var I = RB.italian; if (!on && I && I.pauseSpeak) I.pauseSpeak(false); if (!run) return false; run.still = !!on;
    if (on && !(I && I.pauseSpeak && I.pauseSpeak(true))) { hush(); if (cur) cur.tts = false; } return true;
  }
  RB.storyLevels = {
    still: still, has: has, play: play, playScene: playScene,
    playing: function () { return run ? run.id : null; }, holding: function () { return !!run; }, waiting: function () { return !!(run && run.hold && !run.ready); }, skip: function () { finish(); },
    preview: function (id, shot, o) { var ok = play(id, null, { replay: true, manual: o && o.manual }); if (ok && shot) { run.i = shot - 1; next(); } return ok; },
    validate: function (id) { return validate(id); }, advice: function (x) { var w = [], sc = x && x.shots ? x : null; validate(sc ? 'scene' : x, sc, w); return w; }, validateScene: function (sc) { return validate('scene', sc); }, seconds: seconds,
    validateAll: function () { var r = {}; Object.keys(RB.storyEpisodes).forEach(function (k) { var w = [], v = validate(k, null, w).concat(w); if (v.length) r[k] = v; }); return r; },
    film: film, filmSeconds: filmSeconds, filmPrepare: filmPrepare, ending: ending, endings: endings, endingOf: endingOf, plates: plates, shelf: shelfItems, drawShelf: drawShelf,
    addArt: function (o) {                     // drawn things from other files: props fn(c, t, o), colossi fn(c, W, t, tm, shot); only names that are still free
      var n = 0, L = RB.storyLevels.lists; [['props', PROPS], ['colossi', COLOSSI]].forEach(function (q) { var x = o && o[q[0]] || {}, k; for (k in x) if (typeof x[k] === 'function' && !q[1][k]) { q[1][k] = x[k]; L[q[0]].push(k); n++; } }); for (var p in o && o.pics || {}) ADDED[p] = [].concat(o.pics[p]); return n; },
    prepare: function (id) { prepare(id); }, flag: flag, lessonData: lessonData, friendsOf: function (id) { return friendsOf(episodeOf(id)); }, setFlag: setFlag, bond: bond, addBond: addBond, test: test,
    lists: { characters: Object.keys(CAST), expressions: Object.keys(EXPR), poses: Object.keys(POSE), sets: Object.keys(SETS), times: Object.keys(TIME), props: Object.keys(PROPS), colossi: Object.keys(COLOSSI), shots: SHOTS, cams: CAMS, fx: SIGNS, shapes: Object.keys(SHAPES), sizes: CAM.sizes, frames: CAM.frames, angles: CAM.angles, focuses: CAM.focuses, moves: CAM.moves },
    _dbg: { quick: function (n) { quick = n || 0; }, tick: function (dt) { if (run) tick(dt); }, cur: function () { return cur; }, run: function () { return run; }, next: next }
  };
  // =================================================================== radio lines during a ride: episode.ride = [{at:0..1 of the way, who, line, oneway:true}]
  // oneway: we hear the friends, the rider does not (grey, quiet, no radio crackle); otherwise the normal radio note of the game
  var ride = null;
  function rideOff() { if (!ride) return; clearInterval(ride.id); if (ride.el && ride.el.parentNode) ride.el.parentNode.removeChild(ride.el); ride = null; }
  function rideText(q) {
    var p = T(q.line), n = plain(p.main).length; if (!n) return 0;
    if (!q.oneway && q.line.it && RB.ui && RB.ui.toast) { RB.ui.toast(q.line.it, q.line.de, { kind: 'radio', speak: q.line.it, es: q.line.es }); return 3.5; }
    if (!ride.el) { ensureDOM(); ride.el = document.createElement('div'); ride.el.className = 'sl-ride'; document.body.appendChild(ride.el); void ride.el.offsetWidth; }
    ride.el.innerHTML = '<small>' + esc(q.who ? nameOf(q.who) : 'RADIO') + '</small><b>' + mark(p.main) + '</b>' + (helpOn() && p.help ? '<i>' + mark(p.help) + '</i>' : ''); ride.el.classList.add('on'); speak(q.line, false, null); return 2 + n / 12;
  }
  function rideTick() {
    try {
      var g = RB.game, s = g && g.session, L; if (!ride || !s || s !== ride.s || g.screen !== 'play' || s.over) return rideOff();
      if (s.paused || s.quiz) { if (ride.el) ride.el.classList.remove('on'); ride.until = 0; return; } ride.t += 0.35;
      if (ride.until && ride.t > ride.until) { ride.until = 0; if (ride.el) ride.el.classList.remove('on'); }
      L = rideLength(s); if (ride.until || !L) return; var q = ride.list[0]; if (q && s.sim.state.x / L >= num(q.at, 0.1)) { ride.list.shift(); ride.until = ride.t + rideText(q); }
    } catch (e) { log(e); rideOff(); }
  }
  function rideLength(s) { var l = s.level || {}; return num(l.finishX, 0) || num(l.length, 0); }
  function rideOn() {
    rideOff(); var s = RB.game && RB.game.session, d = s && (s.def || s.level), ep = d && has(d.id) && episodeOf(d.id), l = ep && ep.ride; if (!l || !l.length) return;
    ride = { s: s, t: 0, until: 0, el: null, list: l.filter(function (q) { return q && q.line && (!q['if'] || test(q['if'])); }).sort(function (a, b) { return num(a.at, 0) - num(b.at, 0); }) }; ride.id = setInterval(rideTick, 350);
  }
  if (typeof document !== 'undefined' && RB.bus && RB.bus.on) RB.bus.on('screen', function (e) { if (e && e.id === 'play') setTimeout(rideOn, 300); else rideOff(); });
  RB.storyLevels._dbg.ride = function () { return ride; };
  RB.storyLevels._reach = function (a) { return reach(a); };
  RB.storyLevels._heads = function () {        // tests: heads outside the picture, hands inside the text
    var o = [], sh = cur && cur.sh, W = view.W, L = cur && cur.lens, z = L ? L.z : 1, px0 = cur ? cur.pan0 + (L ? L.x : 0) : 0, lk = cur && linkNow(); if (!cur || (lk && lk.w > 0.05)) return o; function X(x) { return W / 2 + (x - W / 2 - px0 * 60) * z; } function Y(y) { return 330 + (y - 330 - (L ? L.y : 0) * 30) * z; }
    if (SIDE[sh.type] || !/^(cu|ecu)$/.test(cur.cam.size || '')) cur.people.forEach(function (p) {
      var a = p.a, b, t, r, n, f; if (a.c.rig || a.a < 0.5 || a.walk || sh.type === 'close' || sh.type === 'reaction' || sh.type === 'split') return; if ((p.enter && cur.t < 1) || p.exit) return; probe(a); b = headBox(a); if (!b) return;
      if (Y(b.y0) < 28) o.push(a.id + ' top'); if (Y(b.y1) > 690) o.push(a.id + ' low'); if (X(b.x0) < -6 || X(b.x1) > W + 6) o.push(a.id + ' side');
      if (SIDE[sh.type] && !view.pt) { t = dom.panel.getBoundingClientRect(); r = dom.cv.getBoundingClientRect(); if (reach(a) > (t.left - r.left) / r.width * W) o.push(a.id + ' hand in text'); }
    });
    return o;
  };
  wire();
})();
