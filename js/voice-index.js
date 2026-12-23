/* voice-index.js — RB.voiceIndex: which story lines have a recording (audio/voice/<lang>/<key>.m4a) and how many seconds it lasts.
   Written by voice-src/record.js, do not edit by hand. A line that is not in here is spoken by the browser voice. */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};
  RB.voiceIndex = {
    it: {},
    de: {},
    es: {}
  };
})();
