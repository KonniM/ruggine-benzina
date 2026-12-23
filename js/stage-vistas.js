/* stage-vistas.js — RB.vistas: data of the wide pictures in the story films. Pictures: art-src/vista/*.js → img/vista/<name>_sky, _far, _mid, _near
   (2400 x 900, horizon y 540), drawn by js/story-levels.js. sun = [place 0..1, height above the horizon], ground = y where the wheels stand, dust = colour of the sand. */
(function () {
  'use strict';
  var RB = window.RB = window.RB || {}, V = RB.vistas = RB.vistas || {};
  V.dunes = { sun: [0.72, 96], ground: 648, dust: '#e6b46c' };
  V.dome = { sun: [0.74, 90], ground: 648, dust: '#ecc582' };
  V.storm = { sun: [0.86, 70], ground: 652, dust: '#d99a52' };
  // leap, giants: the sun is painted into the sky (as in the ride), so the disc of the engine is switched off with a tiny sunR; its glow stays
  V.leap = { sun: [0.52, 164], sunR: 0.01, ground: 634, dust: '#d8783a' };
  V.giants = { sun: [0.51, 164], sunR: 0.01, ground: 648, dust: '#d8783a' };
  V.wreck = { sun: [0.82, 84], ground: 650, dust: '#ecc582' };
  V.city = { sun: [0.8, 110], ground: 648, dust: '#ecc582' };
  V.convoy = { sun: [0.3, 84], sunR: 90, ground: 648, dust: '#ecc582' };
  V.cliffs = { sun: [0.42, 120], ground: 640, dust: '#ecd2a0' };
  V.ark = { sun: [0.84, 70], ground: 648, dust: '#c98a58' };
  V.rain = { ground: 700, dust: '#5a8a8c' };                       // night city; the light figure stands in the water, no sun
  V.sea = { ground: 640, dust: '#8fa39a' };                        // water instead of sand
  V.hall = { inside: 1, ground: 648, dust: '#8a6040' };            // + vista/hall_light, moves slowly
  V.cathedral = { inside: 1, ground: 648, dust: '#8a8698' };
  V.hangar = { inside: 1, ground: 648, dust: '#c89a62' };          // the ark, hall of the ships
  V.heart = { inside: 1, ground: 648, dust: '#6a90b8' };           // the ark, its heart
  V.temple = { sun: [0.72, 100], ground: 648, dust: '#ecc582' };
  V.islands = { sun: [0.7, 130], ground: 644, dust: '#dab57a' };   // our own island floats too, only haze below its edge
  V.clock = { sun: [0.78, 96], ground: 648, dust: '#ecc582' };
  V.ramp = { sun: [0.62, 90], ground: 648, dust: '#ecd2a0' };      // the ramp ends in the air at x 1250 of 2400
  V.siege = { sun: [0.62, 110], ground: 648, dust: '#ecc582' };
  V.neon = { ground: 646, dust: '#8a90a0' };                       // year 3000, dusk or night
})();
