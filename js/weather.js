/* weather.js — RB.weather: the weather of the current ride (simulation only; drawing: render-weather.js, sound: ambience.js).
   def.weather: 'clear' | 'rain' | 'storm' | 'dust' | 'fog' | 'heat' | 'embers' | 'snowash', def.weatherK 0..1 = strength.
   state (read-only for everybody else): type, k (0..1 now; showers come and go), wet (0..1 road wetness), gust (m/s),
   flash (0..1 lightning), t (s), eye (0..1: in the calm middle of the cyclone). Bus: 'lightning' {delay, k} (delay = seconds until the thunder).
   The effect on the ride is small on purpose: at most -8 % grip and light gusts. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var RB = root.RB = root.RB || {};

  // base = strength without def.weatherK, lo = how far a lull goes down, per = seconds of one shower, slip = grip lost at
  // full strength and a soaked road, gust = m/s
  var TYPES = {
    clear:   { base: 0,    lo: 1,    per: 20, wet: 0, slip: 0,    gust: 0 },
    rain:    { base: 0.75, lo: 0.45, per: 26, wet: 1, slip: 0.06, gust: 0.4 },
    storm:   { base: 1,    lo: 0.6,  per: 22, wet: 1, slip: 0.08, gust: 1.4, bolts: 1 },
    dust:    { base: 0.8,  lo: 0.3,  per: 18, wet: 0, slip: 0.03, gust: 1.6 },
    fog:     { base: 0.75, lo: 0.6,  per: 34, wet: 0, slip: 0,    gust: 0 },
    heat:    { base: 0.7,  lo: 0.7,  per: 30, wet: 0, slip: 0,    gust: 0 },
    embers:  { base: 0.75, lo: 0.5,  per: 20, wet: 0, slip: 0,    gust: 0.4 },
    snowash: { base: 0.7,  lo: 0.5,  per: 28, wet: 0, slip: 0.02, gust: 0.5 }
  };
  var NAMES = {
    clear: { it: 'Sereno', de: 'Klar', es: 'Despejado' }, rain: { it: 'Pioggia', de: 'Regen', es: 'Lluvia' },
    storm: { it: 'Temporale', de: 'Gewitter', es: 'Tormenta' }, dust: { it: 'Scirocco', de: 'Schirokko-Staub', es: 'Siroco' },
    fog: { it: 'Nebbia', de: 'Nebel', es: 'Niebla' }, heat: { it: 'Caldo torrido', de: 'Gluthitze', es: 'Calor abrasador' },
    embers: { it: 'Pioggia di scintille', de: 'Funkenregen', es: 'Lluvia de chispas' }, snowash: { it: 'Polvere del tempo', de: 'Zeitstaub', es: 'Polvo del tiempo' }
  };
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }

  var state = { type: 'clear', k: 0, wet: 0, gust: 0, flash: 0, t: 0, eye: 0 };
  var amp = 0, ph = 0, nextBolt = 6, second = 0, eye = null;

  // the calm middle of the cyclone (level mark 'occhio' up to the next wind zone): [x0, x1] or null; ambience.js uses the same stretch
  function eyeOf(L) {
    var m = L && L.marks && L.marks.occhio, x1, i, o, l; if (m == null) return null; x1 = m + 300; l = L.objects || [];
    for (i = 0; i < l.length; i++) { o = l[i]; if (o.type === 'windzone' && !o.fan && o.x > m) x1 = Math.min(x1, o.x - (o.w || 0) / 2); }
    return [m, x1];
  }
  function start(def, level) {
    var type = def && TYPES[def.weather] ? def.weather : 'clear', T = TYPES[type];
    amp = T.base * (def && def.weatherK != null ? clamp(num(def.weatherK, 1), 0, 1) / 0.8 : 1);
    amp = clamp(amp, 0, 1);
    ph = ((num(def && def.seed, 1) * 7) % 628) / 100;
    state.type = type; state.t = 0; state.flash = 0; state.cap = null; state.gust = 0;
    state.k = amp * 0.7; state.wet = T.wet ? 0.5 * amp : 0;
    nextBolt = 4 + (ph % 3); second = 0; eye = eyeOf(level); state.eye = 0;
    return state;
  }
  function update(dt, x) {
    dt = clamp(num(dt, 0), 0, 0.1);
    var T = TYPES[state.type]; if (!T || dt <= 0) return;
    state.t += dt;
    var w = 0.5 + 0.5 * Math.sin(state.t * 6.2832 / T.per + ph), aim = amp * (T.lo + (1 - T.lo) * w);
    if (eye || state.eye) { state.eye += ((eye && x >= eye[0] && x <= eye[1] ? 1 : 0) - state.eye) * Math.min(1, dt * 1.4); aim *= 1 - 0.92 * state.eye; }
    if (state.cap != null) aim = Math.min(aim, state.cap);                 // setpiece.js: clear air after the sandstorm
    state.k += (aim - state.k) * Math.min(1, dt * (state.cap != null ? 4 : state.eye > 0.02 ? 1.4 : 0.6));
    if (T.wet) state.wet = clamp(state.wet + (state.k - state.wet) * dt * (state.k > state.wet ? 0.12 : 0.04), 0, 1);
    var g = Math.sin(state.t * 1.1 + ph) * 0.6 + Math.sin(state.t * 2.7 + ph * 2) * 0.4;
    state.gust = T.gust * state.k * g;
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 3.2);
    if (second > 0) { second -= dt; if (second <= 0) state.flash = Math.max(state.flash, 0.7); }
    if (T.bolts && state.k > 0.4) {
      nextBolt -= dt;
      if (nextBolt <= 0) {
        nextBolt = 5 + Math.random() * 8; state.flash = 1; if (Math.random() < 0.6) second = 0.14;
        if (RB.bus && RB.bus.emit) RB.bus.emit('lightning', { delay: 0.4 + Math.random() * 1.8, k: state.k });
      }
    }
  }
  function grip() { var T = TYPES[state.type]; return 1 - T.slip * (T.wet ? state.wet : state.k); }

  RB.weather = {
    state: state, TYPES: Object.keys(TYPES), NAMES: NAMES,
    name: function (type) { return NAMES[type] || NAMES.clear; },
    start: start, update: update, grip: grip,
    apply: function (sim) { if (sim && sim.setWeather) sim.setWeather({ grip: grip(), gust: state.gust }); },
    stop: function () { start(null); }
  };
})();
