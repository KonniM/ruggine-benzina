/* levels.js — RB.levels v2 ("MASSIF"): 30 levels in 3 chapters on Malta, Gozo and Comino, plus the
 * generated ride to the mechanic (RB.levels.trip). NO checkpoints: one crash ends the attempt.
 *
 * Every level is a LevelDef (see CONTRACT.md, VERSION 2). def.build(rng) returns a hand-written PLAN:
 * a list of named segments ({t:'stairs', n:8, rise:0.2, ...}). RB.levels.build(def) seeds RB.util.rng
 * with def.seed, asks the def for its plan and assembles terrain chunks, solids, features and objects.
 * Everything is deterministic from the seed.
 *
 * ---------------------------------------------------------------------------------------------
 * JUMP MATH (every gap is checked against it at build time and again in RB.levels.validate)
 *   Design speed per difficulty (m/s; the bike we expect the player to own by then):
 *     d1-2: 7 (stock bike, 25 km/h)   d3: 7.5   d4: 9   d5: 10.5   d6: 12   d7: 14   d8: 16
 *     d9: 18   d10: 20                (mid bikes reach ~15, top bikes ~30, so this is cautious)
 *   Difficulty by level: 1 | 2 2 | 3 3 | 4 4 | 5 5 5 || 6 6 6 | 7 7 7 | 8 8 8 8 || 9 x5 | 10 x5.
 *   Speed at the lip of a kicker of height H (riders are rarely at top speed; the climb costs
 *   about half of g·H, the motor pays the rest; a boost pad adds 80 % of its power; def.wind
 *   takes off 0.1 m/s per m/s of gusty head wind, at most 1.2 m/s):
 *     vLip = sqrt( (0.85·vDesign + 0.8·pad − wind)^2 − g·H )
 *   Horizontal reach of a projectile launched at angle θ that lands `drop` metres lower:
 *     reach = v·cosθ · ( v·sinθ + sqrt( v²·sin²θ + 2·g·drop ) ) / g
 *   The bike needs reach ≥ w + 0.8 m (wheelbase margin) to land with both wheels. Gaps are
 *   sized as w = frac·reach(vLip) − 0.8 with frac 0.5–0.66, so the minimum lip speed needed
 *   is roughly 75–85 % of vLip. Limits: levels 1–3 never have a gap wider than 2.5 m; later
 *   gaps ≤ 3.6 + 0.9·(d−3) m, with a boost pad up to 10 m, mega ramps (pad + big kicker) up to
 *   26–30 m. Slopes ≤ 18° in levels 1–3, sustained ≤ 25° later; kickers, pit walls, bastion
 *   scarps, quarry walls and the landing faces of cliff dives up to 36° (listed in rt.steep).
 *   Updraft wind zones only ever sit over gaps (they help); head-wind zones only over solid road.
 * SET PIECES (features[] carries one entry each, for render/bots):
 *   'megaramp'  turbo plate + big kicker over a harbour basin / runway        (also a 'gap')
 *   'cliff'     cliff dive: sea inlet, then 15–40 m down a steep landing face  (also a 'gap')
 *   'tunnel'    catacomb / gate / cave: solids with ceiling:true above the road, clearance ≥ 3.2 m
 *   'bastion'   wall-ride up a curved scarp onto the rampart
 *   'quarry'    quarry pit with rubble and a rockfall zone
 *   'trick'     kicker + table + step-down landing built for flips (airTime at design speed)
 *   'arena'     boss arena (boss levels 5/10/15/20/25/30), finish behind it
 *   'bridge' (rickety:true = collapsing-looking planks, deck:'ferry' = the Gozo ferry), 'officina'
 * ---------------------------------------------------------------------------------------------
 * Object y convention: pickups (fuel, scrap, crate, stew) and barrels: y = centre.
 * v14 Fruttivendolo: there are no jackfruit on the road any more (Nonna's stew fruit comes from the greengrocer
 * near Sliema); the former jackfruit spots (the riskiest stunt of every third of the road) carry a big scrap
 * bundle (value 3, stunt:true) instead.
 * Ground-anchored objects (deco, sign, quiz, finish, boost, oil, spikes, rockfall, trickramp):
 * y = ground surface. windzone: x = centre, w = width, y = bottom of the zone, h = height,
 * force = wind speed in m/s (dir 'up' = updraft up/right, 'tail' = pushes right, 'head' = force < 0).
 * Every object also carries gy = ground y at its x (null over a gap / water).
 * Runtime extras: features[], marks{}, arena {x0,x1}|null, steep[], kind, checkpoints = [].
 * LevelDef extras: chapter, chapterIndex, wind, enemies[], boss (lazy getters like length/parTime/radio).
 */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};

  // v15 world 3: G is the gravity of the level being built / validated (9.81 x def.gravity, see withG);
  // all the jump math below (reach, lip speed, flights, turbo, bastion) uses it.
  var G0 = 9.81, G = G0, PI = Math.PI, DEG = PI / 180;
  function gravOf(def) { var g = def && +def.gravity; return g > 0 && g <= 1.5 ? g : 1; }
  function withG(def, fn) {
    var old = G; G = G0 * gravOf(def);
    try { return fn(); } finally { G = old; }
  }
  var BIKE_MARGIN = 0.8;
  var SPEED = [7, 7, 7, 7.5, 9, 10.5, 12, 14, 16, 18, 20];
  var SLOPE_SUST = [10, 10, 12, 14, 16, 18, 20, 22, 23, 24, 25];
  var SLOPE_SHORT = [16, 16, 17, 18, 24, 28, 31, 34, 37, 39, 40];
  var STOCK = { energyMax: 45, energyUse: 1.6, topSpeed: 7 };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function ease(t) { return (1 - Math.cos(PI * t)) / 2; }
  function sin2(a) { var s = Math.sin(a); return s * s; }
  function zero() { return 0; }

  function ctxFor(def) {
    var d = clamp(def.difficulty | 0, 1, 10), rank = def.rank || def.n || 1;
    var gentle = def.gentle != null ? !!def.gentle : rank <= 3;
    var w = def.wind || {};
    // head wind shortens every jump a little: plan with the gusty worst case (see JUMP MATH)
    var head = clamp(0.1 * (-(w.base || 0) + 0.5 * Math.abs(w.gust || 0)), 0, 1.2);
    var shortS = gentle ? Math.min(18, SLOPE_SHORT[d]) : SLOPE_SHORT[d];
    var gk = gravOf(def) < 1 ? r3(1 / Math.sqrt(gravOf(def))) : 1;   // world 3: low gravity allows wider gaps (reach ~ 1/g)
    return {
      diff: d, n: rank, gentle: gentle, v: SPEED[d], head: head, trip: def.kind === 'trip',
      sust: SLOPE_SUST[d], short: shortS,
      gapMax: (gentle ? 2.5 : Math.min(8, 3.6 + (d - 3) * 0.9)) * gk, gapMaxPad: 10 * gk,
      stairAngle: gentle ? 17 : Math.min(28, shortS),
      expect: def.expect || null              // v5: offroad levels plan fuel for a slow, thirsty tracked bike
    };
  }
  function expectedStats(c) {
    if (c.expect) return c.expect;
    if (c.gentle) return STOCK;
    return { energyMax: 45 + 12 * (c.diff - 1), energyUse: 1.6 + 0.1 * (c.diff - 1), topSpeed: c.v };
  }

  // ------------------------------------------------------------------ projectile helpers
  function reach(v, thetaDeg, drop) {
    var th = thetaDeg * DEG, vx = v * Math.cos(th), vy = v * Math.sin(th);
    var disc = vy * vy + 2 * G * drop;
    if (disc < 0) return 0;
    return vx * (vy + Math.sqrt(disc)) / G;
  }
  function minSpeed(thetaDeg, drop, need) {
    var lo = 0.2, hi = 80;
    if (reach(hi, thetaDeg, drop) < need) return Infinity;
    for (var i = 0; i < 50; i++) {
      var m = (lo + hi) / 2;
      if (reach(m, thetaDeg, drop) >= need) hi = m; else lo = m;
    }
    return hi;
  }
  function lipSpeed(c, H, pad) {
    var v0 = 0.85 * c.v + (pad ? 0.8 * pad : 0) - (c.head || 0);
    return Math.sqrt(Math.max(1, v0 * v0 - G * H));
  }
  // trajectory height (relative to launch) at horizontal distance dx
  function trajY(v, thetaDeg, dx) {
    var th = thetaDeg * DEG, vx = v * Math.cos(th);
    var t = dx / vx;
    return v * Math.sin(th) * t - 0.5 * G * t * t;
  }

  // ------------------------------------------------------------------ geometry helpers
  function hull(points) {
    var p = points.map(function (q) { return [r3(q[0]), r3(q[1])]; });
    p.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lower = [], upper = [], i;
    for (i = 0; i < p.length; i++) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p[i]) <= 1e-6) lower.pop();
      lower.push(p[i]);
    }
    for (i = p.length - 1; i >= 0; i--) {
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p[i]) <= 1e-6) upper.pop();
      upper.push(p[i]);
    }
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }
  function interp(p, x) {
    var lo = 0, hi = p.length - 1;
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[hi][0]) return p[hi][1];
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (p[m][0] <= x) lo = m; else hi = m; }
    var a = p[lo], b = p[hi];
    return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
  }
  function polyTop(poly, x) {
    var best = null;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      var x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]);
      if (x < x0 - 1e-9 || x > x1 + 1e-9) continue;
      var y = (Math.abs(b[0] - a[0]) < 1e-9) ? Math.max(a[1], b[1]) : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
      if (best === null || y > best) best = y;
    }
    return best;
  }
  function pointInPoly(poly, x, y) {   // convex CCW
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) <= 0) return false;
    }
    return true;
  }

  // ------------------------------------------------------------------ public ground queries
  function groundY(rt, x) {
    var ch = rt && rt.chunks;
    if (ch && ch.length) {
      var lo = 0, hi = ch.length - 1;
      while (lo <= hi) {
        var mid = (lo + hi) >> 1, p = ch[mid].pts;
        if (x < p[0][0]) hi = mid - 1;
        else if (x > p[p.length - 1][0]) lo = mid + 1;
        else return interp(p, x);
      }
    }
    var f = rt && rt.features;
    if (f) for (var i = 0; i < f.length; i++) {
      if (f[i].type === 'bridge' && x >= f[i].x0 && x <= f[i].x1) return interp(f[i].pts, x);
    }
    return null;
  }
  function surfaceY(rt, x) {
    var g = groundY(rt, x), s = rt.solids || [];
    for (var i = 0; i < s.length; i++) {
      if (s[i].ceiling) continue;
      var bb = s[i]._bb || bbox(s[i].poly);
      if (x < bb[0] || x > bb[2]) continue;
      var t = polyTop(s[i].poly, x);
      if (t !== null && (g === null || t > g)) g = t;
    }
    return g;
  }
  function bbox(poly) {
    var a = [Infinity, Infinity, -Infinity, -Infinity];
    poly.forEach(function (p) { a[0] = Math.min(a[0], p[0]); a[1] = Math.min(a[1], p[1]); a[2] = Math.max(a[2], p[0]); a[3] = Math.max(a[3], p[1]); });
    return a;
  }

  // ------------------------------------------------------------------ builder
  function Builder(def, rng) {
    this.def = def; this.rng = rng; this.c = ctxFor(def);
    this.x = 0; this.y = 0; this.cur = [[0, 0]];
    this.chunks = []; this.solids = []; this.objs = []; this.features = [];
    this.safe = []; this.danger = []; this.tough = []; this.arcs = []; this.marks = {};
    this.jacks = []; this.steep = []; this.nodeco = [];
    this.gzones = [];   // world 3: low-gravity fields {x0, x1, g}
  }
  // what is under a gap: the sea, a chasm, or (world 3, the sky) nothing but clouds
  function overOf(def, o) { return o || (def.sky || def.world === 3 ? 'void' : (def.sea != null ? 'sea' : 'chasm')); }
  var BP = Builder.prototype;
  BP.R = function (a, b) { return a + (b - a) * this.rng(); };
  BP.pt = function (x, y) {
    x = r3(x); y = r3(y);
    var l = this.cur[this.cur.length - 1];
    var dx = x - l[0];
    if (!(dx >= 0.499 && dx <= 2.001) || !isFinite(y)) throw new Error('levels: bad point spacing ' + dx + ' at x=' + x + ' (' + this.def.id + ')');
    this.cur.push([x, y]); this.x = x; this.y = y;
  };
  BP.obj = function (o) { this.objs.push(o); return o; };
  BP.addSolid = function (kind, pts, extra) {
    var poly = hull(pts), s = { kind: kind, poly: poly };
    if (extra) for (var k in extra) s[k] = extra[k];
    this.solids.push(s); return s;
  };
  BP.endChunk = function () {
    if (this.cur && this.cur.length >= 2) this.chunks.push({ pts: this.cur });
    this.cur = null;
  };
  BP.gap = function (w, dy) {
    this.endChunk();
    var x = r3(this.x + w), y = r3(this.y + dy);
    this.cur = [[x, y]]; this.x = x; this.y = y;
  };
  // sample f(t) (t in (0,1], dy relative to start) over len metres
  BP.shape = function (len, f, step) {
    if (!(len >= 0.5)) return;
    step = Math.min(2, step || 1);
    var n = Math.ceil(len / step - 1e-9);
    n = Math.max(1, Math.max(Math.ceil(len / 2 - 1e-9), Math.min(n, Math.floor(len / 0.5 + 1e-9))));
    var x0 = this.x, y0 = this.y;
    for (var i = 1; i <= n; i++) { var t = i / n; this.pt(x0 + len * t, y0 + f(t)); }
  };
  function maxTan(len, f) {
    var N = Math.max(80, Math.ceil(len * 8)), m = 0, prev = f(0);
    for (var i = 1; i <= N; i++) { var v = f(i / N); m = Math.max(m, Math.abs(v - prev) / (len / N)); prev = v; }
    return m;
  }
  BP.limitedShape = function (len, f, limDeg, step) {
    var m = maxTan(len, f), k = m > 0 ? Math.min(1, Math.tan(limDeg * DEG) / m) : 1;
    this.shape(len, function (t) { return f(t) * k; }, step);
    return k;
  };
  BP.level = function (len) { this.shape(len, zero); };
  BP.segTo = function (x1, y1) {
    var x0 = this.x, y0 = this.y, d = x1 - x0;
    var n = Math.max(1, Math.ceil(d / 1.6 - 1e-9));
    for (var i = 1; i <= n; i++) this.pt(x0 + d * i / n, lerp(y0, y1, i / n));
  };
  BP.kicker = function (H, theta) {
    var L = 2 * H / Math.tan(theta * DEG);
    if (L < 0.5) { L = 0.5; }
    var n = Math.max(1, Math.max(Math.ceil(L / 2), Math.min(Math.round(L / 0.7), Math.floor(L / 0.5))));
    var x0 = this.x, y0 = this.y;
    for (var i = 1; i <= n; i++) { var u = i / n; this.pt(x0 + L * u, y0 + H * u * u); }
    return L;
  };
  BP.markDanger = function (x0, x1, kind) { this.danger.push([x0, x1, kind]); };

  // ------------------------------------------------------------------ segments
  var SEG = {};
  SEG.run = function (b, p) {
    var len = p.len, rough = p.rough == null ? 0.06 : p.rough, x0 = b.x;
    var a1 = rough * b.R(0.5, 1), a2 = rough * b.R(0.15, 0.5);
    var k1 = Math.max(1, Math.round(len / b.R(7, 12))), k2 = k1 * 2 + 1;
    var p1 = b.R(0, 2 * PI), p2 = b.R(0, 2 * PI);
    b.limitedShape(len, function (t) {
      return sin2(PI * t) * (a1 * Math.sin(2 * PI * k1 * t + p1) + a2 * Math.sin(2 * PI * k2 * t + p2));
    }, Math.min(8, b.c.sust * 0.6));
    if (rough <= 0.15 && len >= 6 && !p.noSafe) b.safe.push([x0 + 1.5, b.x - 1.5]);
  };
  SEG.level = function (b, p) { var x0 = b.x; b.level(p.len); if (p.len >= 6) b.safe.push([x0 + 1, b.x - 1]); };
  SEG.hills = function (b, p) {
    var rise = p.rise || 0, amp = p.amp, w = p.waves || 2;
    b.limitedShape(p.len, function (t) { return rise * ease(t) + amp * sin2(PI * w * t); }, b.c.sust, p.len / (w * 10) > 1 ? 1 : 0.8);
  };
  SEG.climb = function (b, p) {
    var h = p.h, lim = b.c.sust * 0.95;
    var L = Math.max(p.len || 10, PI * Math.abs(h) / (2 * Math.tan(lim * DEG)));
    b.shape(L, function (t) { return h * ease(t); });
  };
  SEG.descent = function (b, p) { SEG.climb(b, { h: -Math.abs(p.h), len: p.len }); };
  SEG.halfpipe = function (b, p) {
    var c = b.c, lim = c.gentle ? c.sust : (c.sust + c.short) / 2, d = p.depth;
    var L = Math.max(p.len, PI * d / Math.tan(lim * DEG));
    b.shape(L, function (t) { return -d * sin2(PI * t); }, 0.9);
  };
  SEG.whoops = function (b, p) {
    var x0 = b.x, n = p.n, amp = p.amp, L = n * p.wl;
    b.limitedShape(L, function (t) { return amp * sin2(PI * n * t); }, b.c.short * 0.9, Math.max(0.5, p.wl / 6));
    b.markDanger(x0, b.x, 'whoops');
  };
  SEG.stairs = function (b, p) {
    var ang = b.c.stairAngle, rise = p.rise;
    var run = Math.max(0.55, Math.abs(rise) / Math.tan(ang * DEG));
    var x0 = b.x;
    b.level(p.tread);
    for (var i = 0; i < p.n; i++) { b.pt(b.x + run, b.y + rise); b.level(p.tread); }
    b.features.push({ type: 'stairs', x0: x0, x1: b.x, n: p.n, rise: rise, tread: p.tread });
    b.markDanger(x0, b.x, 'stairs');
  };
  SEG.boostpad = function (b, p) {
    var x0 = b.x; b.level(16);
    b.obj({ type: 'boost', x: x0 + 8, power: p.power || 4, w: 2.4 });
    b.markDanger(x0 + 5, x0 + 11, 'boost');
    b.safe.push([x0 + 12, b.x - 0.5]);
  };
  SEG.hop = function (b, p) {
    var c = b.c, x0 = b.x;
    b.level(6);
    var theta = Math.min(p.theta || 14, c.short), H = p.H || 0.45;
    b.kicker(H, theta);
    var landLen = Math.max(p.landLen || 10, PI * H / (2 * Math.tan(c.sust * DEG)));
    b.shape(landLen, function (t) { return -H * Math.sin(PI * t / 2); });
    b.markDanger(x0 + 3, b.x, 'hop');
    var hv = lipSpeed(c, H, 0), hx = x0 + 6 + 2 * H / Math.tan(theta * DEG), hd = Math.min(landLen * 0.5, reach(hv, theta, H * 0.5) * 0.5);
    b.arcs.push({ x0: hx, y0: b.y + H, v: hv, theta: theta, x1: b.x, n: 3 });
    b.jacks.push({ x: r3(hx + hd), y: r3(b.y + H + 0.8 + Math.max(0, trajY(hv * 0.97, theta, hd))), risk: 1 });
  };
  // ramp + gap + landing. p: theta, H, drop, frac, pad, runup, landLen, landDrop, w, over
  SEG.jump = function (b, p) {
    var c = b.c, def = b.def;
    var theta = Math.min(p.theta, p.mega ? Math.max(c.short, 30) : c.short), H = p.H, pad = p.pad || 0, drop = p.drop;
    var runup = Math.max(p.runup || 10, pad ? 16 : 8);
    // world 3: in low gravity a fast bike flies 30-50 m off any bump, so every gap gets a long flat run-up
    // (the rider is back on the wheels before the kicker) and a mega a long landing
    if (def.sky) runup = Math.max(runup, p.mega ? 36 : 30);
    var xr = b.x;
    b.level(runup);
    if (pad) { b.obj({ type: 'boost', x: b.x - 6, power: pad, w: 2.4 }); }
    b.safe.push([xr + 1, xr + Math.min(runup - 6, 6)]);
    b.kicker(H, theta);
    var lipX = b.x, lipY = b.y;
    var vLip = lipSpeed(c, H, pad), R = reach(vLip, theta, drop);
    var wMax = p.mega ? (p.wMax || 26) : (pad ? c.gapMaxPad : c.gapMax);
    var w = p.w ? p.w : (p.frac || 0.62) * R - BIKE_MARGIN;
    w = clamp(w, p.wMin || 1.0, wMax);
    if (w + BIKE_MARGIN > 0.9 * R) w = Math.max(1.0, 0.9 * R - BIKE_MARGIN);
    w = r3(w);
    b.gap(w, -drop);
    var landLen = p.landLen || (p.mega ? (def.sky ? 44 : 24) : 12), landDrop = p.landDrop == null ? (drop < 0 ? 0 : (p.mega ? 3 : 1)) : p.landDrop;
    landDrop = Math.min(landDrop, Math.tan(c.short * 0.8 * DEG) * 2 * landLen / PI);
    b.shape(landLen, function (t) { return -landDrop * Math.sin(PI * t / 2); });
    var over = overOf(def, p.over);
    var f = {
      type: 'gap', x0: lipX, x1: r3(lipX + w), w: w, theta: theta, H: H, drop: drop, lipY: lipY, landY: r3(lipY - drop),
      vLip: r3(vLip), vMin: r3(minSpeed(theta, drop, w + BIKE_MARGIN)), pad: pad, over: over, runupX: xr, wMax: wMax, mega: !!p.mega
    };
    b.features.push(f);
    b.markDanger(xr + runup - 5, b.x, 'jump');
    b.tough.push(xr);
    b.arcs.push({ x0: lipX, y0: lipY, v: vLip, theta: theta, x1: lipX + w + 1.5, n: p.mega ? 7 : (pad ? 5 : 4), gap: f });
    if (p.mega) { b.features.push({ type: 'megaramp', x0: xr, x1: b.x, lipX: lipX, w: w }); b.obj({ type: 'trickramp', x: r3(lipX - 0.6), theta: theta, h: H, mega: true }); }
    if (p.updraft) { var wz = b.obj({ type: 'windzone', x: r3(lipX + w / 2), w: r3(w + 8), force: p.updraft, dir: 'up', h: 16, y: r3(Math.min(lipY, lipY - drop) - 2), fixedY: true }); if (def.sky) wz.fan = true; }
    if (p.jack !== false && w >= 2) { var jd = (w + 1.5) * 0.5; b.jacks.push({ x: r3(lipX + jd), y: r3(lipY + 0.85 + trajY(vLip * 0.97, theta, jd)), risk: p.mega ? 3 : 2 }); }
  };
  SEG.drop = function (b, p) {   // cliff ledge: tiny lip, big drop
    SEG.jump(b, { theta: p.theta || 6, H: 0.2, drop: p.drop, frac: p.frac || 0.6, runup: p.runup || 10, landLen: p.landLen || 14, landDrop: p.landDrop == null ? 1.2 : p.landDrop, over: p.over, updraft: p.updraft, jack: p.jack });
  };
  SEG.bridge = function (b, p) {
    var c = b.c, def = b.def;
    b.level(3);
    var x0 = b.x, y0 = b.y, w = p.w, dy = p.dy || 0, sag = p.sag || 0, th = p.th || 0.32;
    var kind = p.kind || 'bridge';
    b.gap(w, dy);
    var x1 = b.x, y1 = b.y;
    b.level(3);
    var k = Math.max(2, Math.ceil(w / (kind === 'rock' ? 3 : 2)));
    var tops = [];
    for (var i = 0; i <= k; i++) { var u = i / k; tops.push([r3(x0 + w * u), r3(lerp(y0, y1, u) - sag * Math.sin(PI * u) + ((p.rickety && i > 0 && i < k) ? b.R(-0.07, 0.07) : 0))]); }
    for (i = 0; i < k; i++) {
      var xa = tops[i][0], ya = tops[i][1], xb = tops[i + 1][0], yb = tops[i + 1][1];
      if (i === 0) xa = r3(xa - 0.6);
      if (i === k - 1) xb = r3(xb + 0.6);
      var plank = { kind: kind, flush: true, poly: [[xa, r3(ya - th)], [xb, r3(yb - th)], [xb, yb], [xa, ya]] };
      if (p.rickety) plank.rickety = true;
      if (p.deck) plank.deck = p.deck;
      b.solids.push(plank);
    }
    var over = overOf(def, p.over);
    b.features.push({ type: 'bridge', x0: x0, x1: x1, w: w, pts: tops, kind: kind, over: over, rickety: !!p.rickety, deck: p.deck || null });
    b.markDanger(x0 - 2, x1 + 2, 'bridge');
    if (c.diff >= 5) b.tough.push(x0 - 4);
  };
  SEG.rocks = function (b, p) {
    var c = b.c, n = p.n, h = p.h, tanL = Math.tan(c.short * 0.85 * DEG);
    var rxMax = Math.max(2 * h / tanL, 0.7) * 1.25;
    var len = Math.max(p.len, n * (2 * rxMax + 1.6) + 2);
    var x0 = b.x;
    SEG.run(b, { len: len, rough: 0.1, noSafe: true });
    var slot = (len - 2) / n;
    for (var i = 0; i < n; i++) {
      var hh = h * b.R(0.6, 1), rx = Math.max(2 * hh / tanL, 0.7) * b.R(1, 1.25);
      var cx = x0 + 1 + slot * (i + 0.5) + b.R(-1, 1) * Math.max(0, slot / 2 - rx - 0.6);
      var gmin = Infinity;
      for (var s = -rx; s <= rx + 1e-9; s += rx / 6) gmin = Math.min(gmin, groundAtBuild(b, cx + s));
      var base = gmin - 0.12, pts = [[cx - rx, base], [cx + rx, base]];
      for (var k = 0; k <= 8; k++) {
        var u = -1 + 2 * k / 8, jit = (k > 1 && k < 7) ? b.R(-0.02, 0.02) : 0;
        pts.push([cx + u * rx, base + 0.12 + hh * (1 - u * u) + jit]);
      }
      b.addSolid('rock', pts);
      if (i === n - 1) b.jacks.push({ x: r3(cx), dy: 1.0, ground: true, risk: 1 });
    }
    b.markDanger(x0, b.x, 'rocks');
    if (c.diff >= 4) b.tough.push(x0);
  };
  function groundAtBuild(b, x) {
    var pts = b.cur;
    if (pts && pts.length && x >= pts[0][0] && x <= pts[pts.length - 1][0]) return interp(pts, x);
    for (var i = b.chunks.length - 1; i >= 0; i--) {
      var q = b.chunks[i].pts;
      if (x >= q[0][0] && x <= q[q.length - 1][0]) return interp(q, x);
    }
    return b.y;
  }
  // barrel pit (or spike trough) behind a kicker
  SEG.pit = function (b, p) {
    var c = b.c, spikes = !!p.spikes;
    var farDeg = Math.min(c.short, 36), nearDeg = Math.min(40, c.short + 8);
    var D = spikes ? 0.45 : 0.85, H = p.H || 0.45, theta = Math.min(c.short - 2, 24);
    var nb = spikes ? 0 : (p.barrels || 1);
    var xr = b.x;
    b.level(12);
    b.safe.push([xr + 1, xr + 5]);
    b.kicker(H, theta);
    var lipX = b.x, lipY = b.y, rimY = lipY - H, botY = rimY - D;
    var run1 = (H + D) / Math.tan(nearDeg * DEG), run2 = D / Math.tan(farDeg * DEG);
    var vLip = lipSpeed(c, H, 0), R = reach(vLip, theta, H);
    var bottom = spikes ? (p.w || 3) : nb * 1.25 + 0.2;
    var avail = 0.88 * R - BIKE_MARGIN - run1 - run2;
    if (bottom > avail) {
      if (!spikes) { while (nb > 1 && nb * 1.25 + 0.2 > avail) nb--; bottom = nb * 1.25 + 0.2; }
      bottom = Math.max(spikes ? 1.2 : 1.3, Math.min(bottom, avail));
    }
    b.segTo(lipX + Math.max(0.5, run1), botY);
    var bx0 = b.x;
    b.level(bottom);
    var bx1 = b.x;
    b.segTo(b.x + Math.max(0.5, run2), rimY);
    var rimX = b.x;
    b.level(10);
    for (var i = 0; i < nb; i++) b.obj({ type: 'barrel', x: r3(bx0 + (i + 0.5) * (bx1 - bx0) / nb), y: r3(botY + 0.45), r: 0.42, fixedY: true });
    if (spikes) b.obj({ type: 'spikes', x: r3((bx0 + bx1) / 2), w: r3(bx1 - bx0 + 0.6) });
    var w = rimX - lipX;
    var f = { type: 'pit', x0: lipX, x1: rimX, w: r3(w), theta: theta, H: H, drop: H, lipY: lipY, landY: rimY, vLip: r3(vLip), vMin: r3(minSpeed(theta, H, w + BIKE_MARGIN)), barrels: nb, spikes: spikes, runupX: xr };
    b.features.push(f);
    b.markDanger(xr + 6, b.x - 4, 'pit');
    b.tough.push(xr);
    b.arcs.push({ x0: lipX, y0: lipY, v: vLip, theta: theta, x1: rimX + 1, n: 3, gap: f });
    var pm = (bx0 + bx1) / 2;
    b.jacks.push(spikes ? { x: r3(pm), y: r3(botY + 0.8), risk: 3 } : { x: r3(pm), y: r3(Math.max(botY + 1.9, lipY + 0.8 + trajY(vLip * 0.97, theta, pm - lipX))), risk: 3 });
  };
  SEG.oil = function (b, p) {
    var x0 = b.x, len = p.len, h = Math.min(p.drop || 0.8, Math.tan(b.c.sust * 0.8 * DEG) * 2 * len / PI);
    b.shape(len, function (t) { return -h * ease(t); });
    b.obj({ type: 'oil', x: r3(x0 + len / 2), w: r3(len * 0.75) });
    b.markDanger(x0, b.x + 4, 'oil');
  };
  function trapezoid(b, kind, h, frontDeg, backDeg, top, extra) {
    var frontRun = (h + 0.1) / Math.tan(frontDeg * DEG), backRun = (h + 0.1) / Math.tan(backDeg * DEG);
    var total = frontRun + top + backRun;
    b.level(Math.max(0.5, total + 0.6));
    var xs = b.x - total - 0.3, base = b.y - 0.1, T = b.y + h;
    var pts = [[xs, base], [xs + total, base], [xs + frontRun + top, T], [xs + frontRun, T]];
    if (extra && extra.cab) pts.push([xs + frontRun + top * 0.5, T + extra.cab]);
    return b.addSolid(kind, pts);
  }
  SEG.wrecks = function (b, p) {
    var c = b.c, x0 = b.x;
    for (var i = 0; i < p.n; i++) {
      // 10-14 m run-out and gentle 30 deg backs: a bike leaving one wreck lands on flat road, not on the
      // face/roof of the next one (closer, taller rows pitched it onto its head at 10-25 m/s)
      b.level(b.R(10, 14));
      var h = b.R(0.5, 0.8);
      var s = trapezoid(b, 'car_wreck', h, Math.min(c.short, 26), 30, b.R(1.2, 1.9), { cab: b.R(0.15, 0.3) });
      b.features.push({ type: 'wreck', x0: s.poly[0][0], x1: bbox(s.poly)[2] });
    }
    b.level(6);
    b.markDanger(x0, b.x, 'wrecks');
    b.tough.push(x0);
  };
  SEG.blocks = function (b, p) {
    var c = b.c, x0 = b.x;
    for (var i = 0; i < p.n; i++) {
      b.level(b.R(3, 5));
      trapezoid(b, p.kind || 'block', b.R(0.35, p.h || 0.5), Math.min(c.short, 26), Math.min(c.short + 6, 40), b.R(0.9, 1.6));
    }
    b.level(5);
    b.markDanger(x0, b.x, 'blocks');
  };
  SEG.temple = function (b, p) {
    var c = b.c, x0 = b.x;
    SEG.stairs(b, { n: p.steps, rise: p.rise, tread: 2.2 });
    var px0 = b.x;
    b.level(3);
    for (var i = 0; i < (p.stones || 2); i++) {
      trapezoid(b, 'temple_stone', b.R(0.45, 0.65), Math.min(c.short, 30), Math.min(c.short, 30), b.R(1.2, 2.0));
      b.level(b.R(2.5, 4));
    }
    b.obj({ type: 'deco', kind: 'temple', x: r3((px0 + b.x) / 2), scale: 1.2 });
    SEG.stairs(b, { n: p.steps, rise: -p.rise, tread: 2.0 });
    b.features.push({ type: 'temple', x0: x0, x1: b.x });
    b.markDanger(x0, b.x, 'temple');
    b.tough.push(x0);
  };
  SEG.rampSolid = function (b, p) {
    var c = b.c, x0 = b.x;
    b.level(4);
    var th = Math.min(c.short, p.theta || 24), h = p.h || b.R(0.6, 0.9);
    var fr = (h + 0.1) / Math.tan(th * DEG), br = (h + 0.1) / Math.tan(60 * DEG);
    b.level(Math.max(0.5, fr + br + 0.6));
    var xs = b.x - fr - br - 0.3, base = b.y - 0.1;
    b.addSolid('ramp', [[xs, base], [xs + fr + br, base], [xs + fr, base + h + 0.1]]);
    b.level(12);
    b.markDanger(x0 + 2, b.x, 'ramp');
  };
  SEG.sign = function (b, p) {
    var t = p.key === 'boss' ? BOSS_SIGNS[b.def && b.def.bossSrc] : null;     // the arena sign names this level's own boss
    var so = b.obj({ type: 'sign', x: r3(b.x + 1.5), it: t ? t.it : p.it, de: t ? t.de : p.de });
    if (t ? t.es : p.es) so.es = t ? t.es : p.es;
  };
  var BOSS_SIGNS = {
    boss_pescatore: { it: 'Pericolo: il Pescatore Pazzo', de: 'Gefahr: der verrückte Fischer' },
    boss_rottame: { it: 'Pericolo: il Re dei Rottami', de: 'Gefahr: der Schrottkönig' },
    boss_cavaliere: { it: 'Pericolo: il Cavaliere Nero', de: 'Gefahr: der Schwarze Ritter' },
    boss_tempesta: { it: 'Pericolo: la Strega della Tempesta', de: 'Gefahr: die Sturmhexe' },
    boss_gigante: { it: 'Pericolo: il Gigante di Ġgantija', de: 'Gefahr: der Riese von Ġgantija' },
    boss_corsaro: { it: 'Pericolo: il Gran Corsaro', de: 'Gefahr: der Große Korsar' },
    boss_treno: { it: 'Pericolo: il Treno Fantasma', de: 'Gefahr: der Geisterzug', es: 'Peligro: el Tren Fantasma' },
    boss_elefante: { it: 'Pericolo: l\'Elefante di Ferro', de: 'Gefahr: der Eiserne Elefant', es: 'Peligro: el Elefante de Hierro' },
    boss_regina: { it: 'Pericolo: la Regina della Ruggine', de: 'Gefahr: die Königin des Rosts', es: 'Peligro: la Reina del Óxido' },
    boss_gabbiere: { it: 'Pericolo: il Gabbiere dell\'Arca', de: 'Gefahr: der Ausguck der Arche', es: 'Peligro: el Vigía del Arca' },
    boss_gladiatori: { it: 'Pericolo: Fede, Speranza e Carità', de: 'Gefahr: Glaube, Hoffnung und Liebe', es: 'Peligro: Fe, Esperanza y Caridad' },
    boss_ammiraglio: { it: 'Pericolo: l\'Ammiraglio dell\'Arca', de: 'Gefahr: der Admiral der Arche', es: 'Peligro: el Almirante del Arca' }
  };
  SEG.mark = function (b, p) { b.marks[p.name] = b.x; };
  SEG.deco = function (b, p) { b.obj({ type: 'deco', kind: p.kind, x: r3(b.x + (p.dx || 4)), scale: p.scale || 1 }); };

  // ------------------------------------------------------------------ speed model (par time, energy, chase)
  function modelSpeed(v, slopeDeg) {
    var base = 0.72 * v;
    if (slopeDeg > 0) return base * Math.max(0.3, 1 - 1.8 * Math.sin(slopeDeg * DEG));
    return Math.min(v, base * (1 + 0.6 * Math.sin(-slopeDeg * DEG)));
  }
  function timeline(rt, v) {
    var x0 = rt.startX, n = Math.max(2, Math.ceil(rt.finishX - x0) + 1), ts = new Array(n), t = 0;
    var prev = groundY(rt, x0);
    ts[0] = 0;
    for (var i = 1; i < n; i++) {
      var y = groundY(rt, x0 + i), sp;
      if (y === null || prev === null) sp = Math.max(4, 0.8 * v);
      else sp = modelSpeed(v, Math.atan2(y - prev, 1) / DEG);
      t += 1 / sp; ts[i] = t; prev = y;
    }
    return { at: function (x) { return ts[clamp(Math.round(x - x0), 0, n - 1)]; }, total: t };
  }


  // ------------------------------------------------------------------ v2 "massif" set pieces
  function chunkY(b, x) {   // ground under construction, -Infinity over gaps / beyond the built part
    var pts = b.cur;
    if (pts && pts.length && x >= pts[0][0] && x <= pts[pts.length - 1][0]) return interp(pts, x);
    for (var i = b.chunks.length - 1; i >= 0; i--) {
      var q = b.chunks[i].pts;
      if (x >= q[0][0] && x <= q[q.length - 1][0]) return interp(q, x);
    }
    return -Infinity;
  }
  // ballistic flight from a lip until it meets the ground that is already built
  function flight(b, x0, y0, v, thetaDeg) {
    var th = thetaDeg * DEG, vx = v * Math.cos(th), vy = v * Math.sin(th), apex = 0, x = x0, y = y0;
    for (var t = 0.02; t < 9; t += 0.01) {
      x = x0 + vx * t; y = y0 + vy * t - 0.5 * G * t * t;
      if (y - y0 > apex) apex = y - y0;
      if (t > 0.06 && y <= chunkY(b, x)) return { t: t, x: x, y: y, apex: apex, vy: vy - G * t, vx: vx };
      if (y < y0 - 90) break;
    }
    return { t: 9, x: x, y: y, apex: apex, vy: vy - G * 9, vx: vx };
  }
  function padRun(b, pad, len) {
    var x0 = b.x;
    b.level(len);
    if (pad) { b.obj({ type: 'boost', x: r3(b.x - 6), power: pad, w: 2.4 }); b.markDanger(b.x - 9, b.x - 3, 'boost'); }
    b.safe.push([x0 + 1, x0 + Math.min(len - 7, 5)]);
  }

  // Trick ramp: kicker -> table top -> long step-down landing. No gap: slow riders roll over it,
  // fast riders get enough air for a flip (airTime is stored on the feature and validated).
  // p: H, theta, pad, table, drop (landing ends this far below the run-up), dip (bowl in front), jack
  SEG.trick = function (b, p) {
    var c = b.c, pad = p.pad || 0, dip = p.dip || 0, H = p.H || 1.2, xr = b.x;
    var theta = Math.min(p.theta || 28, c.gentle ? 18 : 36);
    padRun(b, pad, pad ? 16 : 10);
    if (dip) {
      var a1 = Math.min((c.sust + c.short) / 2, 28), Ld = Math.max(6, PI * dip / (2 * Math.tan(a1 * DEG)));
      b.shape(Ld, function (t) { return -dip * ease(t); }, 0.9);
      b.level(2);
    }
    b.kicker(H + dip, theta);
    var lipX = b.x, lipY = b.y, vLip = lipSpeed(c, H, pad);
    // table = first 45 % of the flat-ground flight, landing face = the next 75 %: the planned flight
    // always ends on the downslope, slower riders touch down on the table
    var R0 = reach(vLip, theta, 0);
    var T = p.table != null ? p.table : clamp(0.45 * R0, 3, 16);
    b.level(T);
    var a = p.a || (c.gentle ? 13 : Math.min(26, Math.max(c.short, 22)));
    var L = Math.max(6, 0.75 * R0), Hd = L * Math.tan(a * DEG) * 2 / PI;
    var sx0 = b.x;
    b.shape(L, function (t) { return -Hd * Math.sin(PI * t / 2); }, 1);
    b.level(14);
    var fl = flight(b, lipX, lipY, vLip, theta);
    b.features.push({
      type: 'trick', x0: lipX, x1: r3(sx0 + L), theta: theta, H: H, vLip: r3(vLip), airTime: r3(fl.t), landX: r3(fl.x),
      apex: r3(fl.apex), pad: pad, dip: dip, runupX: xr, bowl: !!dip
    });
    b.obj({ type: 'trickramp', x: r3(lipX - 0.6), theta: theta, h: H });
    b.markDanger(xr + (pad ? 5 : 6), sx0 + L + 2, 'trick');
    b.steep.push([lipX - 2 * (H + dip) / Math.tan(theta * DEG) - 1, lipX + 0.5], [sx0 - 0.5, sx0 + L]);
    b.arcs.push({ x0: lipX, y0: lipY, v: vLip, theta: theta, x1: fl.x, n: 4 });
    if (p.jack !== false) {
      var ax = vLip * vLip * Math.sin(theta * DEG) * Math.cos(theta * DEG) / G;
      b.jacks.push({ x: r3(lipX + ax), y: r3(lipY + fl.apex * 0.94 + 0.9), risk: 2 });
    }
    if (c.diff >= 5) b.tough.push(xr);
  };

  // v4 "rampa turbo": a high kicker with a glowing boost strip on its face. The strip is a speed regulator
  // ({type:'boost', ramp:true, vt, vL, lipX, theta}): physics brings every bike to ~vt there and to vL..vL*1.02
  // at the lip, so the flight is the planned one (air ~1.25-1.5 s design, 1.4-1.8 s wheel to wheel) and ends
  // on a long straight downslope. Gas held / hands off: the bike is steered along the arc and lands wheels
  // first; a fresh press flips it. The lip speed follows the level's design speed (fast levels: flatter kicker).
  // p: air (planned air time s), v (lip speed), H (kicker height), runup
  SEG.turbo = function (b, p) {
    var c = b.c, xr = b.x;
    var air = p.air || clamp(1.25 + 0.03 * (c.diff - 1), 1.25, 1.5);
    var D = 1.5 + 1.5 * (air - 1.25), vy0 = (0.5 * G * air * air - D) / air;
    var vL = p.v || clamp(0.8 * c.v + 2, 9, 16);
    var theta = clamp(Math.asin(clamp(vy0 / vL, 0, 0.9)) / DEG, 20, c.gentle ? 34 : 38);
    var th = theta * DEG;
    vL = vy0 / Math.sin(th);
    var path = Math.atan2(G * air - vy0, vL * Math.cos(th)) / DEG;
    var a = clamp(path - 8, 20, c.gentle ? 30 : 34), ta = Math.tan(a * DEG);
    var H = p.H || (c.gentle ? 1.4 : 1.7);
    b.level(p.runup || 12);
    b.safe.push([xr + 1, xr + 5]);
    var kx0 = b.x, ky0 = b.y, L = b.kicker(H, theta);
    var lipX = b.x, lipY = b.y;
    // design flight from the lip: lands D below the lip after `air` seconds
    var xL = vL * Math.cos(th) * air;
    var Kn = 2.4, Kr = 7, K0 = Math.max(1, xL - Kn / 2 - D / ta);
    var Ls = Math.max(6, 1.25 * xL + 3 - (K0 + Kn));
    b.level(K0);
    var sx0 = b.x;
    b.shape(Kn, function (t) { return -ta * Kn * t * t / 2; }, 0.6);
    b.shape(Ls, function (t) { return -ta * Ls * t; }, 1.2);
    b.shape(Kr, function (t) { return -ta * Kr * (t - t * t / 2); }, 0.7);
    var sx1 = b.x;
    b.level(12);
    // the strip sits on the upper kicker face; vt covers the climb still ahead of it
    var u = 0.72, px = kx0 + L * u, py = ky0 + H * u * u;
    var vt = Math.sqrt(vL * vL + 2 * G * (lipY - py)) + 0.6;
    b.obj({ type: 'boost', ramp: true, x: r3(px), power: 0, vt: r3(vt), slope: r3(2 * H * u / L), theta: theta, vL: r3(vL), lipX: r3(lipX), w: 1.8 });
    var fl = flight(b, lipX, lipY, vL, theta);
    b.features.push({
      type: 'trick', turbo: true, x0: lipX, x1: r3(sx1), theta: theta, H: H, vLip: r3(vL), vt: r3(vt), airTime: r3(fl.t),
      landX: r3(fl.x), apex: r3(fl.apex), slope: a, pad: 0, dip: 0, runupX: xr, bowl: false
    });
    b.obj({ type: 'trickramp', x: r3(lipX - 0.6), theta: theta, h: H, turbo: true });
    b.markDanger(xr + 6, sx1 + 2, 'trick');
    b.steep.push([kx0 - 1, lipX + 0.5], [sx0 - 0.5, sx1 + 0.5]);
    b.arcs.push({ x0: lipX, y0: lipY, v: vL, theta: theta, x1: fl.x, n: 4 });
    if (p.jack !== false) {
      var ax = vL * vL * Math.sin(th) * Math.cos(th) / G;
      b.jacks.push({ x: r3(lipX + ax), y: r3(lipY + fl.apex * 0.94 + 0.9), risk: 2 });
    }
    if (c.diff >= 5) b.tough.push(xr);
  };

  // Cliff dive: tiny lip, a sea inlet, then a long steep landing face (20-40 m of descent) with a
  // smooth run-out curve. The straight part of the face is long enough for a rider who arrives
  // `fast` times quicker than planned; whoever is faster than that lands flat and pays for it.
  SEG.dive = function (b, p) {
    var c = b.c, D0 = p.D0 || 2.5, theta = 6, H = 0.2, xr = b.x;
    b.level(p.runup || 12);
    b.safe.push([xr + 1, xr + 5]);
    b.kicker(H, theta);
    var lipX = b.x, lipY = b.y, vLip = lipSpeed(c, H, 0), R = reach(vLip, theta, D0);
    var w = clamp((p.frac || 0.5) * R - BIKE_MARGIN, 1.5, c.gapMax + 1);
    if (w + BIKE_MARGIN > 0.9 * R) w = Math.max(1.0, 0.9 * R - BIKE_MARGIN);
    w = r3(w);
    b.gap(w, -D0);
    var a = Math.min(p.alpha || 30, Math.max(c.short, 24), 34), ta = Math.tan(a * DEG);
    var vf = (p.fast || 1.45) * vLip, k = G / (2 * vf * vf);
    var xf = (ta + Math.sqrt(Math.max(0, ta * ta + 4 * k * (D0 - w * ta)))) / (2 * k);
    var Ht = p.Ht || 7, maxTot = p.maxTotal || 40;
    var Ls = clamp(xf - w + 3, 8, Math.max(8, (maxTot - D0 - Ht) / ta));
    var sx0 = b.x;
    b.segTo(b.x + Ls, b.y - Ls * ta);
    var Lt = Ht * PI / (2 * ta);
    b.shape(Lt, function (t) { return -Ht * Math.sin(PI * t / 2); }, 1.2);
    var ex = b.x;
    b.level(p.runout || 18);
    var over = overOf(b.def, p.over);
    var f = {
      type: 'gap', x0: lipX, x1: r3(lipX + w), w: w, theta: theta, H: H, drop: D0, lipY: lipY, landY: r3(lipY - D0),
      vLip: r3(vLip), vMin: r3(minSpeed(theta, D0, w + BIKE_MARGIN)), pad: 0, over: over, runupX: xr, wMax: c.gapMax + 1, dive: true
    };
    b.features.push(f);
    var fl = flight(b, lipX, lipY, vLip, theta);
    b.features.push({ type: 'cliff', x0: lipX, x1: r3(ex), total: r3(D0 + Ls * ta + Ht), alpha: a, landX: r3(fl.x) });
    b.steep.push([sx0 - 0.5, ex]);
    var dz = b.obj({ type: 'windzone', x: r3(lipX + w / 2 + 3), w: r3(w + 14), force: p.updraft || 4, dir: 'up', h: 18, y: r3(lipY - D0 - 4), fixedY: true });
    if (b.def.sky) dz.fan = true;
    b.markDanger(xr + (p.runup || 12) - 5, ex + 4, 'jump');
    b.tough.push(xr);
    b.arcs.push({ x0: lipX, y0: lipY, v: vLip, theta: theta, x1: fl.x, n: 5, gap: f });
    if (p.jack !== false) { var jd = (fl.x - lipX) * 0.55; b.jacks.push({ x: r3(lipX + jd), y: r3(lipY + 0.9 + trajY(vLip * 0.97, theta, jd)), risk: 3 }); }
  };

  // Tunnel / catacomb: the road runs into the rock. Ceiling = convex solids (ceiling:true) that keep
  // at least `clearance` (>= 3.2 m, the bike with rider is ~1.9 m) above every bit of floor of the
  // last 24 m, so a bike that takes off on a crest can never reach the roof.
  SEG.tunnel = function (b, p) {
    var cl = Math.max(3.2, p.clearance || 3.6), len = p.len, depth = p.depth || 0, fall = p.fall || 0;
    b.level(12);
    var x0 = b.x, y0 = b.y;
    if (depth || fall) b.limitedShape(len, function (t) { return -depth * sin2(PI * t) - fall * ease(t); }, 6, 1.2);
    else b.level(len);
    var x1 = b.x;
    b.level(12);
    var n = Math.max(2, Math.round((x1 - x0) / 3)), xs = [], bs = [], ts = [], i, s;
    for (i = 0; i <= n; i++) {
      var x = x0 + (x1 - x0) * i / n, m = -Infinity;
      for (s = x - 24; s <= x + 2.01; s += 0.5) m = Math.max(m, chunkY(b, clamp(s, x0 - 11, x1 + 11)));
      xs.push(r3(x));
      bs.push(r3(m + cl + ((i > 0 && i < n) ? b.R(0.05, 0.7) : 0.25)));
    }
    for (i = 0; i <= n; i++) {
      var u = i / n;
      ts.push(r3(Math.max(y0 + cl + 2.4 + (p.hill == null ? 3 : p.hill) * Math.sin(PI * u), bs[i] + 1.4)));
    }
    for (i = 0; i < n; i++) {
      b.solids.push({ kind: p.kind || 'rock', ceiling: true, poly: [[xs[i], bs[i]], [xs[i + 1], bs[i + 1]], [xs[i + 1], ts[i + 1]], [xs[i], ts[i]]] });
    }
    b.features.push({ type: 'tunnel', x0: x0, x1: x1, clearance: cl, style: p.style || 'catacomb' });
    b.markDanger(x0 - 8, x1 + 6, 'tunnel');
    b.nodeco.push([x0 - 3, x1 + 3]);
    if (c9(b) >= 6) b.tough.push(x0 - 10);
  };
  function c9(b) { return b.c.diff; }

  // Bastion wall-ride: turbo plate, a steep curved scarp, the rampart on top. The crest throws a
  // fast bike into the air; the rampart is long enough to land on.
  SEG.bastion = function (b, p) {
    var c = b.c, H = p.H || 4, pad = p.pad || 0, xr = b.x;
    padRun(b, pad, 16);
    var beta = Math.min(c.short, 34), L = PI * H / (2 * Math.tan(beta * DEG)), fx0 = b.x;
    b.shape(L, function (t) { return H * ease(t); }, 0.8);
    var v0 = 0.85 * c.v + 0.8 * pad - (c.head || 0), vt = Math.sqrt(Math.max(9, v0 * v0 - G * H));
    // the crest throws the bike off at roughly 0.8 x the scarp angle: the rampart covers that flight
    var top = clamp(Math.max(p.top || 16, vt * vt * Math.sin(1.6 * beta * DEG) / G + 6), 14, 48), tx0 = b.x;
    b.level(top);
    b.features.push({ type: 'bastion', x0: fx0, x1: r3(tx0 + top), faceX1: tx0, H: H, vTop: r3(vt), vIn: r3(v0), pad: pad, runupX: xr });
    b.steep.push([fx0 - 0.5, tx0 + 0.5]);
    b.markDanger(xr + 5, tx0 + Math.min(top - 2, 8), 'bastion');
    b.tough.push(xr);
    b.obj({ type: 'trickramp', x: r3(fx0 + L * 0.5), theta: beta, h: H, wall: true });
    b.jacks.push({ x: r3(tx0 + 2.5), y: r3(b.y + 2.3), risk: 2 });
    b.arcs.push({ x0: tx0 - L * 0.25, y0: b.y - H * 0.15, v: vt, theta: beta * 0.7, x1: tx0 + top * 0.6, n: 3 });
  };

  // Quarry pit: steep roll-in, a floor full of rubble under falling rocks, steep wall out.
  SEG.quarry = function (b, p) {
    var c = b.c, depth = p.depth, x0 = b.x;
    var a1 = Math.min((c.sust + c.short) / 2, 28), L1 = PI * depth / (2 * Math.tan(a1 * DEG));
    b.shape(L1, function (t) { return -depth * ease(t); }, 1);
    var fx0 = b.x;
    if (p.rocks) SEG.rocks(b, { len: p.floor, n: p.rocks, h: p.rockH || 0.4 });
    else SEG.run(b, { len: p.floor, rough: 0.12, noSafe: true });
    var fx1 = b.x;
    if (p.rockfall !== false) b.obj({ type: 'rockfall', x: r3((fx0 + fx1) / 2), w: r3((fx1 - fx0) * 0.8) });
    var a2 = Math.min(c.short, 32), L2 = PI * depth / (2 * Math.tan(a2 * DEG));
    b.shape(L2, function (t) { return depth * ease(t); }, 0.8);
    var ex = b.x;
    b.level(16);
    b.features.push({ type: 'quarry', x0: x0, x1: ex, depth: depth });
    b.steep.push([x0, fx0 + 0.5], [fx1 - 0.5, ex + 0.5]);
    b.markDanger(x0, ex + 8, 'quarry');
    b.tough.push(x0 - 6);
  };

  // Boss arena: 120-200 m, flat-ish, a few low ramps to hop projectiles. Fuel at the gate and in the middle.
  SEG.arena = function (b, p) {
    var len = clamp(p.len || 150, 120, 200), n = p.ramps == null ? 3 : p.ramps;
    b.obj({ type: 'stew', x: r3(b.x - 9) });
    b.level(4);
    var x0 = b.x, seg = (len - n * 9.2) / (n + 1), i;
    b.marks.arena0 = x0;
    for (i = 0; i <= n; i++) {
      SEG.run(b, { len: Math.max(8, seg), rough: 0.05, noSafe: true });
      if (i < n) {
        b.kicker(0.55, 15);
        b.shape(5.09, function (t) { return -0.55 * Math.sin(PI * t / 2); });
      }
    }
    var x1 = b.x;
    b.marks.arena1 = x1;
    b.arena = { x0: r3(x0), x1: r3(x1) };
    b.features.push({ type: 'arena', x0: r3(x0), x1: r3(x1) });
    b.obj({ type: 'fuel', x: r3(x0 + 5), amount: 0.6 });
    b.obj({ type: 'fuel', x: r3(x0 + (x1 - x0) * 0.55), amount: 0.6 });
    b.markDanger(x0 - 14, x1 + 2, 'arena');
    b.level(8);
  };

  SEG.rockfall = function (b, p) {
    var x0 = b.x;
    SEG.run(b, { len: p.len, rough: 0.1, noSafe: true });
    b.obj({ type: 'rockfall', x: r3((x0 + b.x) / 2), w: r3(p.len * 0.8) });
    b.markDanger(x0, b.x, 'rockfall');
  };
  SEG.gust = function (b, p) {
    var x0 = b.x;
    SEG.run(b, { len: p.len, rough: 0.06, noSafe: true });
    b.obj({ type: 'windzone', x: r3((x0 + b.x) / 2), w: r3(p.len), force: p.force, dir: p.force < 0 ? 'head' : 'tail', h: 12 });
    b.markDanger(x0, b.x, 'gust');
  };
  // world 3: a low-gravity field (the Arca's anti-gravity engines) over the next `len` metres of gentle road;
  // g = absolute multiplier there (physics: rt.gravityZones). Whoops inside it make the bike float.
  SEG.lowg = function (b, p) {
    var x0 = b.x;
    b.level(4);
    if (p.whoops) SEG.whoops(b, { n: p.whoops, amp: p.amp || 0.5, wl: p.wl || 5 });
    SEG.run(b, { len: Math.max(8, p.len - (b.x - x0)), rough: 0.04, noSafe: true });
    b.gzones.push({ x0: r3(x0), x1: r3(b.x), g: p.g });
    b.features.push({ type: 'lowg', x0: r3(x0), x1: r3(b.x), g: p.g });
    b.markDanger(x0, b.x, 'lowg');
  };
  SEG.stew = function (b, p) { b.obj({ type: 'stew', x: r3(b.x + (p.dx || 2)) }); };
  SEG.jack = function (b, p) { b.jacks.push({ x: r3(b.x + (p.dx || 0)), dy: p.dy || 1.0, ground: true, risk: 4 }); };

  // ------------------------------------------------------------------ v5 "Fuoristrada": offroad terrain
  // Surface zones {type:'surface', x, w, kind:'rock'|'gravel'|'mud'} set the tyre grip there (physics:
  // stats.surfaceGrip; city tyres slip, knobby / fat / spiked tyres and tank tracks hold). Boulders are convex
  // solids of kind 'boulder' (rock grip, globigerina look). Risers and gully walls are listed in rt.steep.
  function surface(b, kind, x0, x1) {
    if (x1 - x0 < 1) return;
    b.obj({ type: 'surface', kind: kind, x: r3((x0 + x1) / 2), w: r3(x1 - x0) });
  }
  // one boulder: a lopsided dome sunk into the ground, front face never steeper than `front` degrees
  function boulder(b, cx, hh, front, back) {
    var tf = Math.tan(front * DEG), tb = Math.tan(back * DEG);
    var rl = 2 * hh / tf, rr2 = 2 * hh / tb, gmin = Infinity, s;
    for (s = -rl; s <= rr2 + 1e-9; s += (rl + rr2) / 12) gmin = Math.min(gmin, groundAtBuild(b, cx + s));
    var base = gmin - 0.12, pts = [[cx - rl, base], [cx + rr2, base]];
    for (var k = 0; k <= 10; k++) {
      var u = -1 + 2 * k / 10, jit = (k > 1 && k < 9) ? b.R(-0.015, 0.015) : 0;
      pts.push([cx + (u < 0 ? u * rl : u * rr2), base + 0.12 + hh * (1 - u * u) + jit]);
    }
    var so = b.addSolid('boulder', pts);
    so.v = Math.floor(b.R(0, 8));
    return { x0: cx - rl, x1: cx + rr2, top: gmin + hh };
  }
  // boulder field: p.len, p.n boulders of height up to p.h; p.tight packs them so wheels drop in between and
  // a frame without tracks rides up on the tops (hang-ups); p.front = steepest front face (deg, <= 40)
  SEG.boulders = function (b, p) {
    var x0 = b.x, n = p.n, h = p.h, front = Math.min(40, p.front || 34);
    var len = Math.max(p.len || 0, n * (p.tight ? 2.6 : 4.4) * (h / 0.6 + 0.3) + 4);
    SEG.run(b, { len: len, rough: 0.12, noSafe: true });
    var x = x0 + 2.5, top = null;
    for (var i = 0; i < n; i++) {
      var hh = h * b.R(0.62, 1), fr = b.R(front - 6, front), bk = b.R(32, 50);
      var rl = 2 * hh / Math.tan(fr * DEG), rr2 = 2 * hh / Math.tan(bk * DEG);
      var cx = x + rl;
      if (cx + rr2 > b.x - 1.5) break;
      var bo = boulder(b, cx, hh, fr, bk);
      if (!top || bo.top > top.top) top = { x: cx, top: bo.top };
      x = bo.x1 + (p.tight ? b.R(0.3, 1.1) : b.R(1.6, 3.2));
    }
    surface(b, 'gravel', x0, b.x);
    b.markDanger(x0, b.x, 'boulders');
    b.tough.push(x0);
    if (top) b.jacks.push({ x: r3(top.x), dy: 1.15, ground: true, risk: 2 });
  };
  // rock steps cut into the hillside: p.n risers of p.h (34-40 deg), treads of p.tread metres; p.down = going down
  SEG.ledges = function (b, p) {
    var x0 = b.x, dir = p.down ? -1 : 1, i;
    b.level(2);
    for (i = 0; i < p.n; i++) {
      var hh = p.h * b.R(0.72, 1), ang = b.R(p.ang ? p.ang - 4 : 33, p.ang || 39), run = Math.max(0.5, hh / Math.tan(ang * DEG));
      var rx0 = b.x;
      b.pt(b.x + run, b.y + dir * hh);
      b.steep.push([r3(rx0 - 0.05), r3(b.x + 0.05)]);
      var tr = p.tread * b.R(0.8, 1.2), a = b.R(0.03, 0.08);
      b.shape(tr, function (t) { return a * Math.sin(PI * t) - dir * 0.04 * t; }, 0.8);
    }
    b.level(2);
    surface(b, 'rock', x0, b.x);
    b.markDanger(x0, b.x, 'ledges');
    b.tough.push(x0);
    b.jacks.push({ x: r3(b.x - 3), dy: 1.1, ground: true, risk: 1 });
  };
  // scree: a long loose-gravel climb (or descent) at up to p.a degrees with pebbly ripples
  SEG.scree = function (b, p) {
    var h = p.h, a = Math.min(p.a || 28, 36), L = Math.max(p.len || 0, PI * Math.abs(h) / (2 * Math.tan(a * DEG)));
    var x0 = b.x, ph = b.R(0, 6);
    b.limitedShape(L, function (t) { return h * ease(t) + 0.05 * Math.sin(ph + t * L * 1.9) * Math.sin(PI * t); }, a + 3, 0.9);
    b.steep.push([r3(x0 - 0.05), r3(b.x + 0.05)]);
    surface(b, 'gravel', x0 - 1, b.x + 1);
    b.markDanger(x0, b.x, 'scree');
  };
  // gully ("wied"): steep scree drop, a muddy bed with a couple of boulders, a steep rock wall out
  SEG.gully = function (b, p) {
    var d = p.depth, a1 = Math.min(p.a1 || 32, 36), a2 = Math.min(p.a2 || 34, 38), x0 = b.x, out = p.out == null ? d : p.out;
    var L1 = PI * d / (2 * Math.tan(a1 * DEG));
    b.shape(L1, function (t) { return -d * ease(t); }, 0.9);
    var fx0 = b.x;
    b.steep.push([r3(x0 - 0.05), r3(fx0 + 0.05)]);
    surface(b, 'gravel', x0, fx0);
    b.level(2);
    if (p.boulders) SEG.boulders(b, { n: p.boulders, h: p.bh || 0.5, len: 6, front: 32 });
    // the muddy bed right at the foot of the far wall: nobody gets a run-up at it
    var mx0 = b.x;
    b.shape(p.floor || 10, function (t) { return -0.25 * Math.sin(PI * t) + 0.04 * Math.sin(t * 13); }, 0.8);
    surface(b, 'mud', mx0, b.x + 0.6);
    var wx0 = b.x;
    var L2 = PI * out / (2 * Math.tan(a2 * DEG));
    b.shape(L2, function (t) { return out * ease(t); }, 0.8);
    b.steep.push([r3(wx0 - 0.05), r3(b.x + 0.05)]);
    surface(b, 'rock', wx0 + 0.6, b.x);
    b.level(3);
    b.features.push({ type: 'gully', x0: x0, x1: b.x, depth: d });
    b.markDanger(x0, b.x, 'gully');
    b.tough.push(x0);
    b.jacks.push({ x: r3((mx0 + wx0) / 2), dy: 1.2, ground: true, risk: 2 });
  };
  // mud hollow: a shallow dip of sticky clay (city tyres sink, fat tyres float, tracks plough through)
  SEG.mud = function (b, p) {
    var x0 = b.x, dep = p.depth || 0.5, len = p.len, ph = b.R(0, 6);
    b.limitedShape(len, function (t) { return -dep * sin2(PI * t) + 0.05 * Math.sin(ph + t * len * 1.3); }, 12, 0.9);
    surface(b, 'mud', x0 + 0.5, b.x - 0.5);
    b.markDanger(x0, b.x, 'mud');
  };

  // ------------------------------------------------------------------ assembly
  var GROUND_ANCHORED = { deco: 1, sign: 1, quiz: 1, finish: 1, boost: 1, oil: 1, spikes: 1, rockfall: 1, trickramp: 1, surface: 1 };
  var PICKUP = { fuel: 1, scrap: 1, crate: 1, jackfruit: 1, stew: 1 };

  function scrapTarget(c) { return c.trip ? 14 : Math.round(30 + (c.n - 1) * 2.2); }
  function jackTarget(def, c) {
    if (def.jack) return def.jack;
    if (c.trip) return 1 + ((def.tripN || 0) % 2);
    return c.n <= 3 ? 1 : (c.n <= 12 ? 2 : 3);
  }

  function assemble(def) { return withG(def, function () { return assemble0(def); }); }
  function assemble0(def) {
    var rng = RB.util.rng(def.seed || 1);
    var plan = (typeof def.build === 'function' ? def.build(rng) : null);
    if (!plan) throw new Error('levels: ' + def.id + ' has no plan');
    var b = new Builder(def, rng);
    b.level(10);
    for (var i = 0; i < plan.length; i++) {
      var it = plan[i], fn = SEG[it.t];
      if (!fn) throw new Error('levels: unknown segment ' + it.t + ' in ' + def.id);
      fn(b, it);
    }
    SEG.run(b, { len: 16, rough: 0.03 });
    var finishX = r3(b.x - 2);
    b.level(28);
    b.endChunk();

    var minG = Infinity, maxG = -Infinity;
    b.chunks.forEach(function (ch) { ch.pts.forEach(function (p) { minG = Math.min(minG, p[1]); maxG = Math.max(maxG, p[1]); }); });
    var maxS = maxG;
    b.solids.forEach(function (s) { s.poly.forEach(function (p) { if (p[1] > maxS) maxS = p[1]; }); });
    var waterY = def.sea != null ? r3(minG - def.sea) : null;
    var killY = r3(waterY !== null ? waterY - 2 : minG - 14);
    var lastX = b.chunks[b.chunks.length - 1].pts.slice(-1)[0][0];
    var rt = {
      def: def, kind: def.kind || 'level', chunks: b.chunks, solids: b.solids, waterY: waterY, killY: killY, objects: [],
      startX: 5, startY: 0, finishX: finishX, checkpoints: [],
      bounds: { minX: 0, maxX: lastX, minY: r3(killY - 2), maxY: r3(maxS + 30) },
      features: b.features, marks: b.marks, arena: b.arena || null, steep: b.steep
    };
    if (def.gravity != null) rt.gravity = gravOf(def);
    if (b.gzones.length) rt.gravityZones = b.gzones.slice();
    if (def.sky) rt.sky = true;
    if (def.kind === 'trip') { rt.marks.officina = r3(finishX + 10); rt.features.push({ type: 'officina', x0: r3(finishX + 4), x1: r3(finishX + 18) }); }
    rt.startY = r3(groundY(rt, rt.startX) + 1.0);
    place(rt, b);
    return rt;
  }

  // ------------------------------------------------------------------ object placement
  function place(rt, b) {
    var def = rt.def, c = b.c, rng = b.rng, objs = b.objs.slice();
    var startX = rt.startX, finishX = rt.finishX, arena = rt.arena;
    var gapLike = rt.features.filter(function (f) { return f.type === 'gap' || f.type === 'pit'; });
    var launch = rt.features.filter(function (f) { return f.type === 'gap' || f.type === 'pit' || f.type === 'trick' || f.type === 'bastion'; });

    function onChunk(x) {   // real ground (not bridge)
      var ch = rt.chunks;
      for (var i = 0; i < ch.length; i++) { var p = ch[i].pts; if (x >= p[0][0] && x <= p[p.length - 1][0]) return true; }
      return false;
    }
    function dangerKind(x, pad) {
      pad = pad || 0;
      for (var i = 0; i < b.danger.length; i++) { var d = b.danger[i]; if (x >= d[0] - pad && x <= d[1] + pad) return d[2]; }
      return null;
    }
    function inRanges(list, x) { for (var i = 0; i < list.length; i++) if (x >= list[i][0] && x <= list[i][1]) return true; return false; }
    function inArena(x, pad) { return !!arena && x >= arena.x0 - (pad || 0) && x <= arena.x1 + (pad || 0); }
    function beforeJump(x, dist) {
      for (var i = 0; i < launch.length; i++) { var f = launch[i]; if (x >= f.runupX - dist && x <= f.x1 + 6) return true; }
      return false;
    }
    function beforeJumpTight(x) {
      for (var i = 0; i < launch.length; i++) { var f = launch[i]; if (x >= f.runupX + 4 && x <= f.x1 + 3) return true; }
      return false;
    }
    function near(x, d, types) {
      for (var i = 0; i < objs.length; i++) { var o = objs[i]; if ((!types || types[o.type]) && Math.abs(o.x - x) < d) return true; }
      return false;
    }
    function slopeAt(x) {
      var a = groundY(rt, x - 1.5), z = groundY(rt, x + 1.5);
      if (a === null || z === null) return 90;
      return Math.abs(Math.atan2(z - a, 3) / DEG);
    }
    function inSolid(x, y) {
      for (var i = 0; i < rt.solids.length; i++) if (pointInPoly(rt.solids[i].poly, x, y)) return true;
      return false;
    }
    var safeXs = [];
    b.safe.forEach(function (s) { for (var x = Math.ceil(s[0]); x <= s[1]; x++) safeXs.push(x); });
    safeXs.sort(function (a, z) { return a - z; });
    function safeOK(x) { return onChunk(x) && !dangerKind(x, 1) && slopeAt(x) <= 9; }
    function pickSafe(lo, hi, pref, extra) {
      var best = null, bd = Infinity;
      for (var i = 0; i < safeXs.length; i++) {
        var x = safeXs[i];
        if (x < lo || x > hi || !safeOK(x)) continue;
        if (extra && !extra(x)) continue;
        var d = Math.abs(x - pref);
        if (d < bd) { bd = d; best = x; }
      }
      return best;
    }
    var TRIG = { quiz: 1, sign: 1, finish: 1 };

    // --- quiz gates (never in the boss arena, a tunnel or on a run-up)
    var Q = c.trip ? 2 : (c.n <= 2 ? 3 : (c.n <= 14 ? 4 : 5)), quizXs = [];
    var endQ = arena ? arena.x0 - 16 : finishX - 25;
    var qOK = function (x) {
      if (x < startX + 35 || x > endQ || beforeJump(x, 35) || near(x, 8, TRIG)) return false;
      for (var i = 0; i < quizXs.length; i++) if (Math.abs(quizXs[i] - x) < 62) return false;
      return true;
    };
    var spanQ = endQ - startX - 45;
    for (var qi = 0; qi < Q; qi++) {
      var pref = startX + 40 + (qi + 0.5) * spanQ / Q;
      var qx = pickSafe(pref - 70, pref + 70, pref, qOK);
      if (qx === null) {   // relaxed: any calm ground
        for (var dd = 0; dd < 110 && qx === null; dd++) {
          [pref + dd, pref - dd].forEach(function (x) {
            x = Math.round(x);
            if (qx === null && onChunk(x) && !dangerKind(x, 2) && slopeAt(x) < 14 && qOK(x)) qx = x;
          });
        }
      }
      if (qx !== null) { quizXs.push(qx); objs.push({ type: 'quiz', x: qx }); }
    }

    // --- fuel: one tank has to last, there are no checkpoints. Walk the level with the expected bike.
    var st = expectedStats(c), Emax = st.energyMax, use = st.energyUse, amount = c.gentle ? 0.6 : 0.5;
    var tl = timeline(rt, st.topSpeed);
    var NOFUEL = { pit: 1, oil: 1, boost: 1, jump: 1, hop: 1, ramp: 1, trick: 1, bastion: 1, quarry: 1 };
    var fuelOK = function (x) {
      return groundY(rt, x) !== null && onChunk(x) && !beforeJumpTight(x) && !(dangerKind(x) in NOFUEL) && !near(x, 3, PICKUP) && !near(x, 2.5, TRIG);
    };
    var E = Emax, lastFuel = startX, x, s;
    for (x = startX + 1; x <= finishX; x++) {
      E -= use * (tl.at(x) - tl.at(x - 1));
      objs.forEach(function (o) { if (o.type === 'fuel' && o.x > x - 1 && o.x <= x) { E = Math.min(Emax, E + o.amount * Emax); lastFuel = o.x; } });
      if (E < 0.42 * Emax && x < finishX - 10 && !inArena(x, 6)) {
        var fx = null;
        for (s = x; s >= Math.max(lastFuel + 12, x - 30) && fx === null; s--) if (fuelOK(s)) fx = s;
        for (s = x + 1; s <= x + 14 && fx === null; s++) if (fuelOK(s)) fx = s;
        if (fx !== null) {
          objs.push({ type: 'fuel', x: fx, amount: amount });
          lastFuel = fx;
          E = Math.min(Emax, E + amount * Emax);
        }
      }
    }

    // --- crates
    var K = c.trip ? 2 : Math.min(9, 4 + Math.floor((c.n - 1) / 6)), spanK = (arena ? arena.x0 : finishX) - startX - 50;
    var NOCRATE = { pit: 1, jump: 1, boost: 1, hop: 1, trick: 1, bastion: 1 };
    var crateOK = function (x) {
      return groundY(rt, x) !== null && !(dangerKind(x) in NOCRATE) && !beforeJumpTight(x) && !near(x, 4, PICKUP) && !near(x, 3, TRIG) && x > startX + 15 && x < finishX - 6;
    };
    for (var ki = 0; ki < K; ki++) {
      var pk = startX + 25 + (ki + 0.25) * spanK / K, kx = null;
      for (var d2 = 0; d2 < 40 && kx === null; d2++) {
        if (crateOK(Math.round(pk + d2))) kx = Math.round(pk + d2);
        else if (crateOK(Math.round(pk - d2))) kx = Math.round(pk - d2);
      }
      if (kx !== null) objs.push({ type: 'crate', x: kx });
    }

    // --- jackfruit: the riskiest candidate of every third of the road
    var want = jackTarget(def, c), jacks = [];
    var cands = b.jacks.map(function (j) {
      var y = j.y;
      if (j.ground) { var sy = surfaceY(rt, j.x); y = sy === null ? NaN : sy + j.dy; }
      return { x: r3(j.x), y: r3(y), risk: j.risk || 1 };
    }).filter(function (j) {
      if (!isFinite(j.y) || j.x < startX + 30 || j.x > finishX - 15 || inArena(j.x, 10)) return false;
      var sy = surfaceY(rt, j.x);
      if (sy !== null && j.y < sy + 0.6) return false;
      return !inSolid(j.x, j.y) && !inSolid(j.x, j.y + 0.45) && !inSolid(j.x, j.y - 0.45);
    });
    var jEnd = arena ? arena.x0 - 10 : finishX - 15, jSpan = jEnd - startX - 30;
    function farFromJacks(x) { for (var i = 0; i < jacks.length; i++) if (Math.abs(jacks[i].x - x) < 40) return false; return true; }
    for (var ji = 0; ji < want; ji++) {
      var w0 = startX + 30 + jSpan * ji / want, w1 = startX + 30 + jSpan * (ji + 1) / want, bestJ = null;
      cands.forEach(function (j) {
        if (j.x < w0 || j.x > w1 || !farFromJacks(j.x)) return;
        if (!bestJ || j.risk > bestJ.risk) bestJ = j;
      });
      if (!bestJ) cands.forEach(function (j) {
        if (!farFromJacks(j.x)) return;
        var mid = (w0 + w1) / 2;
        if (!bestJ || Math.abs(j.x - mid) < Math.abs(bestJ.x - mid)) bestJ = j;
      });
      if (!bestJ) {   // no stunt nearby: on a bump of the open road, one metre up
        for (var dj = 0; dj < 80 && !bestJ; dj += 2) {
          [(w0 + w1) / 2 + dj, (w0 + w1) / 2 - dj].forEach(function (xx) {
            xx = Math.round(xx);
            if (bestJ || xx < startX + 30 || xx > jEnd || !onChunk(xx) || !farFromJacks(xx) || near(xx, 3, PICKUP)) return;
            var sy = surfaceY(rt, xx);
            if (sy !== null && !inSolid(xx, sy + 1.1)) bestJ = { x: xx, y: r3(sy + 1.1), risk: 0 };
          });
        }
      }
      if (bestJ) jacks.push(bestJ);
    }

    // --- scrap: arcs over jumps, bonuses on wrecks, lines on the road
    var target = scrapTarget(c), scraps = [];
    // the stunt spots (formerly jackfruit) hold a 3-scrap bundle; they come first so the balancing below trims them last
    jacks.forEach(function (j) { scraps.push({ type: 'scrap', x: j.x, y: j.y, value: 3, risk: j.risk, stunt: true, fixedY: true }); });
    function floorAt(x) {
      var g = surfaceY(rt, x);
      if (g !== null) return g;
      return rt.waterY !== null ? rt.waterY : rt.killY;
    }
    b.arcs.forEach(function (a) {
      var n = a.n, span = a.x1 - a.x0;
      for (var i = 0; i < n; i++) {
        var dx = span * (0.15 + 0.7 * (n === 1 ? 0.5 : i / (n - 1)));
        var y = a.y0 + 0.75 + trajY(a.v * 0.97, a.theta, dx), xx = r3(a.x0 + dx), clash = false;
        if (y < floorAt(xx) + 0.5 || inSolid(xx, y)) continue;
        jacks.forEach(function (j) { if (Math.abs(j.x - xx) < 1.3 && Math.abs(j.y - y) < 1.3) clash = true; });
        if (clash) continue;
        scraps.push({ type: 'scrap', x: xx, y: r3(y), value: (c.diff >= 4 && i === Math.floor(n / 2)) ? 2 : 1, fixedY: true });
      }
    });
    if (c.diff >= 5) {
      rt.features.filter(function (f) { return f.type === 'wreck'; }).slice(0, 3).forEach(function (f) {
        scraps.push({ type: 'scrap', x: r3((f.x0 + f.x1) / 2), value: 3 });
      });
    }
    function sumScrap() { return scraps.reduce(function (s, o) { return s + o.value; }, 0); }
    var tries = 0;
    while (sumScrap() < target && tries++ < 600) {
      var n = 4 + Math.floor(rng() * 3), x0 = Math.round(b.R(startX + 12, finishX - 12)), ok = true;
      for (var j = 0; j < n && ok; j++) {
        var xj = x0 + j * 1.6, kd = dangerKind(xj);
        if (groundY(rt, xj) === null || kd === 'pit' || kd === 'jump' || near(xj, 2.5, PICKUP) || near(xj, 2, TRIG)) ok = false;
        for (var q = 0; q < scraps.length && ok; q++) if (Math.abs(scraps[q].x - xj) < 1.2) ok = false;
      }
      if (!ok) continue;
      for (j = 0; j < n; j++) scraps.push({ type: 'scrap', x: r3(x0 + j * 1.6), value: (c.diff >= 5 && rng() < 0.2) ? 2 : 1 });
    }
    var guard2 = 0;
    while (sumScrap() > target && guard2++ < 800) {
      var big = null;
      for (var q2 = scraps.length - 1; q2 >= 0; q2--) if (scraps[q2].value > 1) { big = scraps[q2]; break; }
      if (big && sumScrap() - target >= 1) { big.value--; continue; }
      scraps.pop();
    }
    objs = objs.concat(scraps);

    // --- finish
    objs.push({ type: 'finish', x: finishX });

    // --- deco
    var weights = def.deco || [['palm', 1]], totalW = weights.reduce(function (s, w) { return s + w[1]; }, 0);
    var BIG = { church: 1, tower: 1, windmill: 1, temple: 1, statue: 1 };
    var lastBig = {};
    function pickKind() {
      var r = rng() * totalW;
      for (var i = 0; i < weights.length; i++) { r -= weights[i][1]; if (r <= 0) return weights[i][0]; }
      return weights[0][0];
    }
    var hasLuzzu = weights.some(function (w) { return w[0] === 'luzzu'; });
    rt.features.forEach(function (f) {
      if ((f.type === 'gap' || f.type === 'bridge') && f.over === 'sea' && rt.waterY !== null && hasLuzzu && f.w >= 3) {
        objs.push({ type: 'deco', kind: 'luzzu', x: r3((f.x0 + f.x1) / 2), scale: b.R(0.8, 1.05), onWater: true });
      }
    });
    var step = def.decoStep || 12;
    for (x = 3; x < rt.bounds.maxX - 3; x += b.R(step * 0.6, step * 1.4)) {
      var kind = pickKind(), gx = r3(x), gy = groundY(rt, gx);
      if (gy === null || !onChunk(gx) || inRanges(b.nodeco, gx)) continue;
      var dk = dangerKind(gx, 1);
      if (dk === 'jump' || dk === 'pit' || dk === 'ramp' || dk === 'trick' || dk === 'bastion' || near(gx, 3.5, TRIG) || near(gx, 1.5, { boost: 1 })) continue;
      if (kind === 'luzzu' && (rt.waterY === null || gy - rt.waterY > 3)) kind = weights.some(function (w) { return w[0] === 'palm'; }) ? 'palm' : 'lamp';
      if (BIG[kind]) { if (inArena(gx, 4) || (lastBig[kind] != null && gx - lastBig[kind] < 70)) continue; lastBig[kind] = gx; }
      objs.push({ type: 'deco', kind: kind, x: gx, scale: r3(b.R(0.85, 1.2)) });
    }

    // --- resolve y, sort, ids
    var out = [];
    objs.forEach(function (o) {
      var gy = groundY(rt, o.x);
      if (o.onWater) { o.gy = null; o.y = rt.waterY; delete o.onWater; out.push(o); return; }
      if (gy === null && (GROUND_ANCHORED[o.type])) {
        for (var s = 0.5; s <= 12 && gy === null; s += 0.5) { gy = groundY(rt, o.x - s); if (gy !== null) o.x = r3(o.x - s); }
        if (gy === null) return;
      }
      o.gy = gy === null ? null : r3(gy);
      if (o.fixedY) { delete o.fixedY; }
      else if (GROUND_ANCHORED[o.type]) o.y = o.gy;
      else if (PICKUP[o.type] || o.type === 'barrel') {
        var sy = surfaceY(rt, o.x);
        o.y = r3((sy === null ? (rt.waterY !== null ? rt.waterY : rt.killY) : sy) + (o.type === 'barrel' ? 0.45 : 0.75));
      } else o.y = o.gy === null ? r3(rt.killY) : o.gy;
      out.push(o);
    });
    var order = { finish: 0, quiz: 2, sign: 3, boost: 4, oil: 5, surface: 5.5, spikes: 6, windzone: 6.2, rockfall: 6.4, trickramp: 6.6, barrel: 7, fuel: 8, stew: 8.3, jackfruit: 8.6, crate: 9, scrap: 10, deco: 11 };
    out.sort(function (a, z) { return a.x - z.x || (order[a.type] - order[z.type]); });
    var counters = {};
    rt.objects = out.map(function (o) {
      counters[o.type] = (counters[o.type] || 0) + 1;
      var r = { id: def.id + '-' + o.type + '-' + counters[o.type], type: o.type, x: r3(o.x), y: o.y };
      for (var k in o) if (!(k in r)) r[k] = o[k];
      return r;
    });
  }

  // ------------------------------------------------------------------ validation (used by tests; cheap enough for dev builds)
  var BOSS_AT = { 5: 'boss_pescatore', 10: 'boss_rottame', 15: 'boss_cavaliere', 20: 'boss_tempesta', 25: 'boss_gigante', 30: 'boss_corsaro',
    35: 'boss_treno', 40: 'boss_elefante', 45: 'boss_regina', 50: 'boss_gabbiere', 55: 'boss_gladiatori', 60: 'boss_ammiraglio' };
  var ENEMY_TYPES = { predone: 1, buggy: 1, arpione: 1, kamikaze: 1, cecchino: 1, gabbiano: 1, cavaliere: 1, vespa: 1, motocarro: 1, catapulta: 1, scudiero: 1, zattera: 1,
    talpa: 1, pipistrello: 1, ragno: 1, minatore: 1, spora: 1,    // world 2 (Malta di Sotto)
    zeppelin: 1, aquilone: 1, nembo: 1, arpionista: 1, torretta: 1, paracadutista: 1 };   // world 3 (Malta nel Cielo)

  function validate(rt) { return withG(rt.def, function () { return validate0(rt); }); }
  function validate0(rt) {
    var errors = [], warnings = [], def = rt.def || {}, c = ctxFor(def), trip = def.kind === 'trip';
    function err(m) { errors.push(m); }
    function warn(m) { warnings.push(m); }
    var steepOK = rt.steep || [];
    function inSteep(x) { for (var i = 0; i < steepOK.length; i++) if (x >= steepOK[i][0] - 0.01 && x <= steepOK[i][1] + 0.01) return true; return false; }
    var maxSlope = c.gentle ? 20 : 42, prevEnd = -Infinity, minG = Infinity, steepRun = 0, steepMax = 0;
    rt.chunks.forEach(function (ch, ci) {
      var p = ch.pts;
      if (!p || p.length < 2) { err('chunk ' + ci + ' has < 2 points'); return; }
      if (p[0][0] <= prevEnd) err('chunk ' + ci + ' overlaps previous');
      prevEnd = p[p.length - 1][0];
      steepRun = 0;
      for (var i = 0; i < p.length; i++) {
        if (!isFinite(p[i][0]) || !isFinite(p[i][1])) err('NaN point in chunk ' + ci);
        minG = Math.min(minG, p[i][1]);
        if (i === 0) continue;
        var dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1];
        if (!(dx > 0)) err('x not increasing in chunk ' + ci + ' at ' + p[i][0]);
        if (dx < 0.499 || dx > 2.001) err('spacing ' + dx.toFixed(3) + ' at x=' + p[i][0]);
        var sl = Math.abs(Math.atan2(dy, dx) / DEG);
        if (sl > (inSteep(p[i][0]) ? 42 : maxSlope) + 1e-6) err('slope ' + sl.toFixed(1) + '° at x=' + p[i][0]);   // v4: steep set pieces (rampa turbo) also in gentle levels
        if (sl > 25 && !inSteep(p[i][0])) { steepRun += Math.hypot(dx, dy); steepMax = Math.max(steepMax, steepRun); } else steepRun = 0;
      }
    });
    if (steepMax > 8) err('section steeper than 25° is ' + steepMax.toFixed(1) + ' m long');
    if (rt.waterY !== null && rt.waterY !== undefined && minG < rt.waterY + 0.5) err('ground below water');
    // solids
    var climbLim = c.gentle ? 20 : 42, minClear = Infinity;
    rt.solids.forEach(function (s, si) {
      var P = s.poly, area = 0;
      if (!P || P.length < 3) { err('solid ' + si + ' has < 3 points'); return; }
      for (var i = 0; i < P.length; i++) {
        var a = P[i], b = P[(i + 1) % P.length], d = P[(i + 2) % P.length];
        if (!isFinite(a[0]) || !isFinite(a[1])) err('NaN in solid ' + si);
        area += a[0] * b[1] - b[0] * a[1];
        var cr = (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]);
        if (cr <= 0) err('solid ' + si + ' (' + s.kind + ') not strictly convex/CCW at vertex ' + ((i + 1) % P.length));
        if (s.flush || s.ceiling) continue;
        var ex = b[0] - a[0], ey = b[1] - a[1];
        if (ey < -1e-9) {               // left-facing edge (outward normal x < 0)
          var topP = a[1] > b[1] ? a : b, g = groundY(rt, topP[0]);
          if (g !== null && topP[1] > g + 0.05) {
            if (ex >= -1e-9) err('solid ' + si + ' (' + s.kind + ') has a wall/overhang facing the rider at x=' + topP[0]);
            else {
              var ang = Math.atan2(-ey, -ex) / DEG;
              if (ang > climbLim) err('solid ' + si + ' (' + s.kind + ') front face ' + ang.toFixed(1) + '° at x=' + topP[0]);
            }
          }
        }
      }
      if (area <= 0) err('solid ' + si + ' is not CCW');
      if (s.ceiling) {                  // tunnel roof: lowest point of the solid against the floor below it
        var bb = bbox(P);
        for (var x = bb[0]; x <= bb[2] + 1e-9; x += 0.25) {
          var lo = Infinity;
          for (var e = 0; e < P.length; e++) {
            var p0 = P[e], p1 = P[(e + 1) % P.length];
            if (Math.abs(p1[0] - p0[0]) < 1e-9) { if (Math.abs(p0[0] - x) < 1e-6) lo = Math.min(lo, p0[1], p1[1]); continue; }
            if (x < Math.min(p0[0], p1[0]) - 1e-9 || x > Math.max(p0[0], p1[0]) + 1e-9) continue;
            lo = Math.min(lo, p0[1] + (p1[1] - p0[1]) * (x - p0[0]) / (p1[0] - p0[0]));
          }
          var gf = groundY(rt, x);
          if (gf === null) { err('tunnel roof over a gap at x=' + x.toFixed(1)); break; }
          if (lo - gf < minClear) minClear = lo - gf;
        }
      }
    });
    if (minClear < 2.6) err('tunnel clearance ' + minClear.toFixed(2) + ' m < 2.6 m');
    // a jump inside or right in front of a tunnel would throw the bike into the roof
    rt.features.forEach(function (t) {
      if (t.type !== 'tunnel') return;
      rt.features.forEach(function (f) {
        if ((f.type === 'gap' || f.type === 'pit' || f.type === 'trick' || f.type === 'bastion') && f.x1 > t.x0 - 10 && f.x0 < t.x1 + 2) err('jump at x=' + f.x0 + ' too close to the tunnel at ' + t.x0);
      });
      if (!(t.clearance >= 2.6)) err('tunnel at ' + t.x0 + ' has no clearance');
    });
    // features: jumps
    rt.features.forEach(function (f) {
      if (f.type === 'trick') {
        if (!(f.airTime > 0.25)) err('trick ramp at x=' + f.x0 + ' gives no air');
        if (!c.gentle && c.diff >= 5 && f.airTime < 0.85) err('trick ramp at x=' + f.x0 + ' has only ' + f.airTime + ' s of air (no flip possible)');
        return;
      }
      if (f.type === 'bastion') {
        if (!(f.vIn * f.vIn - G * f.H >= 9)) err('bastion at x=' + f.x0 + ' cannot be climbed at design speed');
        return;
      }
      if (f.type !== 'gap' && f.type !== 'pit') return;
      var rch = reach(f.vLip, f.theta, f.drop);
      if (f.type === 'gap') {
        if (c.gentle && f.w > 2.5) err('gap ' + f.w + ' m in a gentle level');
        if (f.w > (f.wMax || (f.pad ? 10 : c.gapMax)) + 1e-6) err('gap ' + f.w + ' m exceeds limit');
        if (rch < f.w + BIKE_MARGIN) err('gap at x=' + f.x0 + ' not jumpable: reach ' + rch.toFixed(2) + ' < ' + (f.w + BIKE_MARGIN).toFixed(2));
        if (!(f.theta >= 3)) err('gap at x=' + f.x0 + ' has no lip');
      } else if (rch < f.w + BIKE_MARGIN) warn('pit at x=' + f.x0 + ' cannot be cleared at design speed (' + rch.toFixed(2) + ' < ' + (f.w + BIKE_MARGIN).toFixed(2) + ')');
      if (f.vMin > f.vLip * 0.95) err('jump at x=' + f.x0 + ' needs ' + f.vMin + ' m/s at the lip, expected ' + f.vLip);
      if (!f.pad && f.vMin > c.v * 0.95) err('jump at x=' + f.x0 + ' needs ' + f.vMin + ' m/s, design speed ' + c.v);
    });
    // objects
    var ids = {}, cnt = {}, scrap = 0;
    var REQ = { fuel: ['amount'], scrap: ['value'], boost: ['power'], sign: ['it', 'de'], oil: ['w'], spikes: ['w'], surface: ['w', 'kind'], deco: ['kind'], windzone: ['w', 'force'], rockfall: ['w'] };
    rt.objects.forEach(function (o) {
      if (ids[o.id]) err('duplicate id ' + o.id);
      ids[o.id] = 1;
      cnt[o.type] = (cnt[o.type] || 0) + 1;
      if (!isFinite(o.x) || !isFinite(o.y)) err('NaN object ' + o.id);
      (REQ[o.type] || []).forEach(function (k) { if (o[k] === undefined || o[k] === null || o[k] === '') err(o.id + ' missing ' + k); });
      if (o.type === 'scrap') { scrap += o.value; if (o.value < 1 || o.value > 5) err(o.id + ' bad value'); }
      if (o.type === 'checkpoint') err('checkpoint object ' + o.id + ' (v2 has none)');
      if (o.type === 'windzone') { if (!(o.w > 0) || !isFinite(o.force) || o.force === 0) err(o.id + ' bad windzone'); return; }
      var g = groundY(rt, o.x);
      var underBridge = o.type === 'deco' && o.kind === 'luzzu' && o.gy === null && rt.waterY !== null && Math.abs(o.y - rt.waterY) < 1e-6;
      if (g !== null && o.y < g - 0.01 && !underBridge) err(o.id + ' below ground (' + o.y + ' < ' + g.toFixed(3) + ')');
      if (o.type === 'jackfruit') err(o.id + ': no jackfruit on the road any more (they come from the Fruttivendolo)');
      if (g === null && o.type !== 'scrap' && !(o.type === 'deco' && o.kind === 'luzzu')) err(o.id + ' floating over a gap');
      if (o.type in PICKUP || o.type === 'barrel') {
        rt.solids.forEach(function (s) { if (pointInPoly(s.poly, o.x, o.y)) err(o.id + ' inside a solid'); });
      }
      if (rt.arena && (o.type === 'quiz' || o.stunt) && o.x >= rt.arena.x0 - 2 && o.x <= rt.arena.x1 + 2) err(o.id + ' inside the boss arena');
    });
    function between(t, a, b) { var n = cnt[t] || 0; if (n < a || n > b) err(t + ' count ' + n + ' not in ' + a + '..' + b); }
    if (trip) { between('quiz', 1, 2); between('crate', 1, 3); between('sign', 2, 4); }
    else { between('quiz', 3, 5); between('crate', 4, 9); between('sign', 2, 9); between('stew', 0, 2); }
    between('finish', 1, 1); between('fuel', 1, 99);
    if (rt.checkpoints && rt.checkpoints.length) err('runtime has checkpoints');
    var tgt = scrapTarget(c);
    if (scrap < tgt - 6 || scrap > tgt + 8) err('scrap total ' + scrap + ' (target ' + tgt + ')');
    var fin = rt.objects.filter(function (o) { return o.type === 'finish'; })[0];
    if (fin && Math.abs(fin.x - rt.finishX) > 1e-6) err('finish object not at finishX');
    // quiz spacing + not right before a jump
    var qs = rt.objects.filter(function (o) { return o.type === 'quiz'; }).map(function (o) { return o.x; });
    for (var i = 1; i < qs.length; i++) if (qs[i] - qs[i - 1] < 60) err('quiz gates ' + (qs[i] - qs[i - 1]).toFixed(1) + ' m apart');
    rt.features.forEach(function (f) {
      if (f.type !== 'gap' && f.type !== 'pit' && f.type !== 'trick') return;
      qs.forEach(function (q) { if (q >= f.x0 - 25 && q <= f.x1 + 2) err('quiz at ' + q + ' right before jump at ' + f.x0); });
    });
    // stunt scrap bundles must be reachable: on the planned flight path of a stunt or within reach of the saddle
    rt.objects.forEach(function (o) {
      if (!o.stunt) return;
      var sy = surfaceY(rt, o.x);
      if (sy !== null && o.y - sy > 1.4 && !(o.risk >= 1)) err(o.id + ' hangs ' + (o.y - sy).toFixed(1) + ' m above plain road');
    });
    // boss arena
    var wantBoss = !trip ? (BOSS_AT[def.n] || null) : null, boss = def.boss || null;
    if (wantBoss) {
      if (!boss || boss.type !== wantBoss) err('level ' + def.n + ' needs ' + wantBoss);
      if (!rt.arena) err('boss level without arena');
    } else if (boss) err('unexpected boss on level ' + def.n);
    if (rt.arena) {
      var al = rt.arena.x1 - rt.arena.x0, lo2 = Infinity, hi2 = -Infinity, amax = 0;
      if (al < 119.5 || al > 200.5) err('arena length ' + al.toFixed(0));
      if (!(rt.finishX > rt.arena.x1 + 5)) err('finish not after the arena');
      for (var ax = rt.arena.x0; ax <= rt.arena.x1; ax += 0.5) {
        var ay = groundY(rt, ax), ay2 = groundY(rt, Math.min(rt.arena.x1, ax + 0.5));
        if (ay === null || ay2 === null) { err('hole in the arena at ' + ax); break; }
        lo2 = Math.min(lo2, ay); hi2 = Math.max(hi2, ay);
        amax = Math.max(amax, Math.abs(Math.atan2(ay2 - ay, 0.5) / DEG));
      }
      if (hi2 - lo2 > 3.5) err('arena is not flat (' + (hi2 - lo2).toFixed(1) + ' m)');
      if (amax > 24) err('arena ramp ' + amax.toFixed(0) + '°');
      rt.solids.forEach(function (s) { var bb = bbox(s.poly); if (bb[2] > rt.arena.x0 && bb[0] < rt.arena.x1) err('solid inside the arena'); });
      rt.features.forEach(function (f) { if ((f.type === 'gap' || f.type === 'pit') && f.x1 > rt.arena.x0 && f.x0 < rt.arena.x1) err('gap inside the arena'); });
      if (boss && (Math.abs(boss.x0 - rt.arena.x0) > 1e-6 || Math.abs(boss.x1 - rt.arena.x1) > 1e-6)) err('def.boss does not match the arena');
      if (def.chase) err('boss level with a chase');
    }
    // enemies + wind
    var en = def.enemies || [];
    en.forEach(function (e) {
      if (!ENEMY_TYPES[e.type]) err('unknown enemy ' + e.type);
      if (!(e.x > rt.startX + 20 && e.x < rt.finishX - 10)) err('enemy ' + e.type + ' at x=' + e.x + ' outside the road');
      if (!(e.count >= 1 && e.count <= 5) || !(e.gap > 0)) err('enemy ' + e.type + ' bad count/gap');
      if (rt.arena && e.x > rt.arena.x0 - 30) err('enemy ' + e.type + ' spawns in the arena');
      if (groundY(rt, e.x) === null) err('enemy ' + e.type + ' spawns over a gap');
    });
    if (trip && !en.length) err('trip without pirates');
    if (trip && !(def.chase && def.chase.type === 'raiders')) err('trip without raider chase');
    var w = def.wind;
    if (!w || !isFinite(w.base) || !(w.gust >= 0) || !(w.period > 0)) err('def.wind missing');
    // energy reachability (stock bike for the gentle levels; expected bike otherwise → warning)
    var st = expectedStats(c), tl = timeline(rt, st.topSpeed);
    var fuels = rt.objects.filter(function (o) { return o.type === 'fuel'; });
    var E = st.energyMax, minE = E;
    for (var x = rt.startX + 1; x <= rt.finishX; x++) {
      E -= st.energyUse * (tl.at(x) - tl.at(x - 1));
      for (var fi = 0; fi < fuels.length; fi++) if (fuels[fi].x > x - 1 && fuels[fi].x <= x) E = Math.min(st.energyMax, E + fuels[fi].amount * st.energyMax);
      minE = Math.min(minE, E);
      if (E <= 0) { (c.gentle ? err : warn)('energy runs out at x=' + x); break; }
    }
    // chase feasibility (expected bike, model speeds)
    var chaseMargin = null;
    if (def.chase) {
      chaseMargin = chaseCheck(rt, def, c);
      if (chaseMargin < 5) err('chase catches the expected bike (margin ' + chaseMargin.toFixed(1) + ' m)');
    }
    if (def.world === 3) {
      if (!(rt.gravity >= 0.3 && rt.gravity <= 1)) err('world 3 level without rt.gravity');
      if (rt.waterY !== null) err('world 3 level with a sea');
      rt.features.forEach(function (f) { if ((f.type === 'gap' || f.type === 'bridge') && f.over !== 'void') err('world 3 gap at ' + f.x0 + ' is over ' + f.over + ', not the void'); });
      rt.objects.forEach(function (o) { if (o.type === 'windzone' && o.dir === 'up' && !o.fan) err(o.id + ' updraft without a fan'); });
    }
    (rt.gravityZones || []).forEach(function (z) {
      if (!(z.x1 > z.x0) || !(z.g >= 0.3 && z.g <= 1)) err('bad gravity zone ' + JSON.stringify(z));
      if (rt.arena && z.x1 > rt.arena.x0 && z.x0 < rt.arena.x1) err('gravity zone inside the arena');
      rt.features.forEach(function (f) { if ((f.type === 'gap' || f.type === 'trick' || f.type === 'bastion' || f.type === 'tunnel') && f.x1 > z.x0 - 4 && f.x0 < z.x1 + 4) err('gravity zone over the ' + f.type + ' at ' + f.x0); });
    });
    if (groundY(rt, rt.startX) === null) err('no ground at start');
    if (groundY(rt, rt.finishX) === null) err('no ground at finish');
    var len = rt.finishX - rt.startX;
    if (trip) { if (len < 300 || len > 550) err('trip length ' + len.toFixed(0) + ' outside 300..550'); }
    else if (len < 300 || len > 1100) err('length ' + len.toFixed(0) + ' outside 300..1100');
    var airs = rt.features.filter(function (f) { return f.type === 'trick'; }).map(function (f) { return f.airTime; });
    return {
      ok: errors.length === 0, errors: errors, warnings: warnings,
      info: {
        length: Math.round(len), chunks: rt.chunks.length, solids: rt.solids.length, counts: cnt, scrap: scrap, minEnergy: minE,
        chaseMargin: chaseMargin, tunnelClearance: minClear === Infinity ? null : r3(minClear), trickAir: airs,
        gaps: rt.features.filter(function (f) { return f.type === 'gap'; }).length,
        maxGap: rt.features.reduce(function (m, f) { return f.type === 'gap' ? Math.max(m, f.w) : m; }, 0),
        maxDrop: rt.features.reduce(function (m, f) { return f.type === 'cliff' ? Math.max(m, f.total) : m; }, 0),
        arena: rt.arena ? Math.round(rt.arena.x1 - rt.arena.x0) : 0, enemies: en.reduce(function (s, e) { return s + e.count; }, 0)
      }
    };
  }
  // Same rules as physics.js: the chase spawns 12 m behind the start after `delay`, raiders speed up
  // by 0.4 % per second (capped at x1.5) and a 35 m rubber band keeps it near the screen edge. The
  // expected rider is a little quicker than par (model profile scaled to 90 % of the par time).
  function chaseCheck(rt, def, c, par) {
    var tlc = timeline(rt, c.v), margin = Infinity;
    par = par || def.parTime;
    var pace = Math.min(1, 0.9 * par / tlc.total), cx = null, tPrev = 0;
    for (var x = rt.startX; x <= rt.finishX; x++) {
      var t = tlc.at(x) * pace, el = t - def.chase.delay;
      if (el > 0) {
        if (cx === null) { cx = rt.startX - 12; tPrev = def.chase.delay; }
        cx += def.chase.speed * (def.chase.type === 'raiders' ? Math.min(1.5, 1 + 0.004 * el) : 1) * (t - tPrev);
        if (x - cx > 35) cx = x - 35;
        margin = Math.min(margin, x - cx);
      }
      tPrev = t;
    }
    return margin;
  }

  // ------------------------------------------------------------------ lazy per-def meta (length, parTime, radio x, enemies, boss)
  // Par time (2nd star) comes from the speed model: PAR_K x the model time of the design bike, plus
  // an allowance for the boss fight (the finish stays locked while the boss lives).
  // Par times (2nd star), calibrated against test/bot.js riding WITH the pirates, the boss fight (75 % of the
  // word duels won) and the bike a normal player owns at that point (plausibleLoadout): par ≈ 1.3 × that time
  // (Valletta: a little more, so the stock bike of a first-time player can still earn the star),
  // i.e. a good run beats it, a careful one does not. The speed model below stays the fallback (trips, new levels).
  var PAR = {
    // v4: +~1.3 x the extra bot time of the rampe turbo added to the levels
    sliema: 73, valletta: 76, st_julians: 63, mdina: 58, st_pauls_bay: 87, mosta: 60,
    golden_bay: 56, mellieha: 63, anchor_bay: 66, ta_qali: 105, rabat: 60, buskett: 67,
    dingli: 65, hagar_qim: 68, birgu: 93, marsa: 69, blue_grotto: 68, marsaxlokk: 66,
    delimara: 70, hal_far: 119, cirkewwa: 83, comino: 78, chambray: 72, ramla: 71,
    ggantija: 109, marsalforn: 74, victoria: 74, xlendi: 70, dwejra: 66, grand_harbour: 154
  };
  var PAR_K = 0.95, PAR_K_GENTLE = 1.0, BOSS_PAR = { boss_pescatore: 40, boss_cavaliere: 50, boss_gigante: 55, boss_rottame: 60, boss_tempesta: 70, boss_corsaro: 90, boss_treno: 50, boss_elefante: 28, boss_regina: 62,
    boss_gabbiere: 50, boss_gladiatori: 70, boss_ammiraglio: 90 };
  function meta(def) {
    if (def._meta) return def._meta;
    var rt = assemble(def), c = ctxFor(def), tl = timeline(rt, c.v);
    var length = Math.round(rt.finishX - rt.startX);
    var span = rt.finishX - rt.startX;
    function srcX(l) {
      if (l.mark && rt.marks[l.mark] != null) return rt.marks[l.mark] - (l.before == null ? 10 : l.before);
      return rt.startX + (l.f || 0) * span;
    }
    var radio = (def.radioSrc || []).map(function (l) {
      var o = { x: r3(clamp(srcX(l), rt.startX + 3, rt.finishX - 5)), it: l.it, de: l.de };
      if (l.es) o.es = l.es;
      return o;
    }).sort(function (a, z) { return a.x - z.x; });
    for (var i = 1; i < radio.length; i++) if (radio[i].x < radio[i - 1].x + 35) radio[i].x = r3(radio[i - 1].x + 35);
    for (i = radio.length - 1; i >= 0; i--) {
      var lim = (i === radio.length - 1) ? rt.finishX - 5 : radio[i + 1].x - 35;
      if (radio[i].x > lim) radio[i].x = r3(Math.max(rt.startX + 3, lim));
    }
    var hiX = rt.arena ? rt.arena.x0 - 45 : rt.finishX - 30;
    var enemies = (def.enemySrc || []).map(function (e) {
      var x = Math.round(clamp(srcX(e), rt.startX + 40, hiX));
      for (var k = 0; k < 60 && groundY(rt, x) === null; k++) x -= 1;
      return { type: e.type, x: x, count: e.count || 1, gap: e.gap || 8 };
    }).sort(function (a, z) { return a.x - z.x; });
    var boss = (def.bossSrc && rt.arena) ? { type: def.bossSrc, x0: rt.arena.x0, x1: rt.arena.x1 } : null;
    var m = { length: length, parTime: def.par ? def.par : PAR[def.id] && def.kind !== 'trip' ? PAR[def.id] : Math.ceil(tl.total * (c.gentle ? PAR_K_GENTLE : PAR_K) + (boss ? (BOSS_PAR[boss.type] || 50) : 0)), radio: radio, enemies: enemies, boss: boss };
    Object.defineProperty(def, '_meta', { value: m, enumerable: false, configurable: true, writable: true });
    return m;
  }
  function defineLazy(def) {
    ['length', 'parTime', 'radio', 'enemies', 'boss'].forEach(function (k) {
      Object.defineProperty(def, k, { enumerable: true, configurable: true, get: function () { return meta(def)[k]; } });
    });
  }

  // ------------------------------------------------------------------ road signs (real Italian wording)
  var SIGNS = {
    benvenuti_sliema: { it: 'Benvenuti a Sliema', de: 'Willkommen in Sliema' },
    benvenuti_gozo: { it: 'Benvenuti a Gozo', de: 'Willkommen auf Gozo' },
    rallentare: { it: 'Rallentare', de: 'Langsam fahren' },
    zona_pedonale: { it: 'Zona pedonale', de: 'Fußgängerzone' },
    senso_unico: { it: 'Senso unico', de: 'Einbahnstraße' },
    discesa: { it: 'Discesa pericolosa', de: 'Gefährliches Gefälle' },
    salita: { it: 'Salita ripida', de: 'Starke Steigung' },
    silenzio: { it: 'Silenzio, per favore', de: 'Ruhe, bitte' },
    dissestata: { it: 'Strada dissestata', de: 'Schlechte Fahrbahn' },
    scogliera: { it: 'Pericolo – Scogliera', de: 'Gefahr – Steilküste' },
    massi: { it: 'Attenzione: caduta massi', de: 'Achtung: Steinschlag' },
    curva: { it: 'Curva pericolosa', de: 'Gefährliche Kurve' },
    sdrucciolevole: { it: 'Strada sdrucciolevole', de: 'Schleudergefahr' },
    mercato: { it: 'Mercato del pesce', de: 'Fischmarkt' },
    balneazione: { it: 'Divieto di balneazione', de: 'Badeverbot' },
    vento: { it: 'Attenzione: vento forte', de: 'Achtung: starker Wind' },
    accesso: { it: 'Divieto di accesso', de: 'Zufahrt verboten' },
    esplosione: { it: 'Pericolo di esplosione', de: 'Explosionsgefahr' },
    chiusa: { it: 'Strada chiusa', de: 'Straße gesperrt' },
    strettoia: { it: 'Strettoia', de: 'Fahrbahnverengung' },
    lavori: { it: 'Lavori in corso', de: 'Baustelle' },
    victoria: { it: 'Victoria 6 km', de: 'Victoria 6 km' },
    cittadella: { it: 'Cittadella – Salita ripida', de: 'Zitadelle – Starke Steigung' },
    molla_gas: { it: 'Molla il gas in aria!', de: 'In der Luft: Gas loslassen!' },
    // v2
    paceville: { it: 'Paceville – Zona della movida', de: 'Paceville – Ausgehviertel' },
    porto: { it: 'Zona portuale', de: 'Hafengebiet' },
    catacombe: { it: 'Catacombe – Accendere i fari', de: 'Katakomben – Licht einschalten' },
    galleria: { it: 'Galleria – Accendere i fari', de: 'Tunnel – Licht einschalten' },
    cava: { it: 'Cava – Pericolo di caduta', de: 'Steinbruch – Absturzgefahr' },
    pista: { it: 'Pista di decollo', de: 'Startbahn' },
    pirati: { it: 'Attenzione: pirati della strada', de: 'Achtung: Straßenpiraten' },
    officina: { it: 'Officina Ġużè – sempre dritto', de: 'Werkstatt Ġużè – immer geradeaus' },
    saline: { it: 'Saline – Non calpestare il sale', de: 'Salzpfannen – Salz nicht betreten' },
    tempio: { it: 'Area archeologica', de: 'Archäologische Stätte' },
    raffiche: { it: 'Raffiche di vento', de: 'Windböen' },
    bastioni: { it: 'Bastioni – Vietato arrampicarsi', de: 'Bastionen – Klettern verboten' },
    frena: { it: 'Frena prima del salto!', de: 'Vor dem Sprung bremsen!' },
    acrobazie: { it: 'Area acrobazie', de: 'Stunt-Zone' },
    boss: { it: 'Pericolo: capo dei Corsari', de: 'Gefahr: Korsarenboss' },
    spiaggia: { it: 'Spiaggia libera', de: 'Freier Strand' },
    traghetto: { it: 'Imbarco traghetti per Gozo', de: 'Fähranleger nach Gozo' },
    torre: { it: 'Torre di guardia', de: 'Wachturm' }
  };
  function S(key) { var s = SIGNS[key]; return { t: 'sign', key: key, it: s.it, de: s.de }; }
  function rr(rng) { return function (a, b) { return Math.round((a + (b - a) * rng()) * 100) / 100; }; }
  function mix(p, o) { if (o) for (var k in o) p[k] = o[k]; return p; }
  function run(len, rough) { return { t: 'run', len: len, rough: rough == null ? 0.05 : rough }; }
  function mark(name) { return { t: 'mark', name: name }; }
  function deco(kind, dx, scale) { return { t: 'deco', kind: kind, dx: dx, scale: scale }; }
  function hills(len, amp, waves, rise) { return { t: 'hills', len: len, amp: amp, waves: waves || 2, rise: rise || 0 }; }
  function climb(h, len) { return { t: 'climb', h: h, len: len }; }
  function descent(h, len) { return { t: 'descent', h: h, len: len }; }
  function whoops(n, amp, wl) { return { t: 'whoops', n: n, amp: amp, wl: wl }; }
  function stairs(n, rise, tread) { return { t: 'stairs', n: n, rise: rise, tread: tread }; }
  function jump(theta, H, drop, o) { return mix({ t: 'jump', theta: theta, H: H, drop: drop, frac: 0.62 }, o); }
  function mega(theta, H, drop, pad, o) { return mix({ t: 'jump', mega: true, theta: theta, H: H, drop: drop, pad: pad, frac: 0.6 }, o); }
  function drop(d, o) { return mix({ t: 'drop', drop: d, frac: 0.6 }, o); }
  function bridge(w, sag, o) { return mix({ t: 'bridge', w: w, sag: sag }, o); }
  function rickety(w, sag, o) { return mix({ t: 'bridge', w: w, sag: sag, rickety: true }, o); }
  function rocks(len, n, h) { return { t: 'rocks', len: len, n: n, h: h }; }
  function pit(barrels) { return { t: 'pit', barrels: barrels }; }
  function spikepit(w) { return { t: 'pit', spikes: true, w: w }; }
  function oil(len, d) { return { t: 'oil', len: len, drop: d }; }
  function wrecks(n) { return { t: 'wrecks', n: n }; }
  function blocks(n, h) { return { t: 'blocks', n: n, h: h }; }
  function temple(steps, rise, stones) { return { t: 'temple', steps: steps, rise: rise, stones: stones }; }
  function rampSolid() { return { t: 'rampSolid' }; }
  function halfpipe(depth, len) { return { t: 'halfpipe', depth: depth, len: len }; }
  function boostpad(power) { return { t: 'boostpad', power: power }; }
  function trick(H, theta, o) { return mix({ t: 'trick', H: H, theta: theta }, o); }
  function turbo(o) { return mix({ t: 'turbo' }, o); }   // v4 rampa turbo (see SEG.turbo)
  function dive(o) { return mix({ t: 'dive' }, o); }
  function tunnel(len, depth, o) { return mix({ t: 'tunnel', len: len, depth: depth }, o); }
  function bastion(H, o) { return mix({ t: 'bastion', H: H }, o); }
  function quarry(depth, floor, o) { return mix({ t: 'quarry', depth: depth, floor: floor }, o); }
  function arena(len, ramps) { return { t: 'arena', len: len, ramps: ramps }; }
  function rockfall(len) { return { t: 'rockfall', len: len }; }
  function gust(len, force) { return { t: 'gust', len: len, force: force }; }
  function stew() { return { t: 'stew' }; }
  function E(type, at, count, gap) { var e = { type: type, count: count || 1, gap: gap || 8 }; if (typeof at === 'string') { e.mark = at; e.before = 0; } else e.f = at; return e; }
  function W(base, gustV, period, dir) { return { base: base, gust: gustV, period: period, dir: dir }; }

  // ------------------------------------------------------------------ the 30 levels (3 chapters of 10, a boss every 5th)
  var LIST = [
    // ======================================================== CHAPTER I — MALTA DEL NORD
    {
      id: 'sliema', place: 'Sliema', mapPos: { x: 80, y: 58 }, theme: 'coast',
      name: { it: 'Sliema – Il Lungomare', de: 'Sliema – Die Strandpromenade' },
      palette: { skyTop: '#3d8fd6', skyBottom: '#f6d9a8', sun: '#fff1c1', far: '#9fb7c9', mid: '#d9b77e', ground: '#c9a063', groundTop: '#ecd29a', rock: '#a8814f', sea: '#2a8fb5' },
      seed: 1101, difficulty: 1, topic: 'saluti', grammar: 'articoli', sea: 2.5, chase: null, wind: W(-1, 1, 9, 0.1),
      briefing: {
        it: 'Ciao! Ti do il benvenuto a Sliema. Il lungomare è lungo e tranquillo: ci sono il mare, le palme e un po\' di vento. Prova la bici e raccogli le casse con le parole! Attenzione: non ci sono checkpoint. Se cadi, ricominci dall\'inizio.',
        de: 'Hallo! Willkommen in Sliema. Die Strandpromenade ist lang und ruhig: Es gibt das Meer, die Palmen und ein bisschen Wind. Teste das Fahrrad und sammle die Wortkisten ein! Achtung: Es gibt keine Checkpoints. Wenn du stürzt, fängst du von vorn an.'
      },
      recommended: { it: 'Basta la bici originale. In discesa non frenare troppo!', de: 'Das Originalrad reicht völlig. Bergab nicht zu viel bremsen!' },
      radioSrc: [
        { f: 0.02, it: 'Pronto? Sono Nonna Carmela! Premi il gas e vai piano, tesoro.', de: 'Hallo? Hier ist Nonna Carmela! Drück aufs Gas und fahr langsam, Schatz.' },
        { f: 0.2, it: 'Il freno destro è rotto, lo so… Usa il sinistro e prega!', de: 'Die rechte Bremse ist kaputt, ich weiß … Nimm die linke und bete!' },
        { mark: 'boost', it: 'Vedi la piastra turbo? Passa sopra e vai più veloce!', de: 'Siehst du die Turboplatte? Fahr drüber und du wirst schneller!' },
        { mark: 'hop', before: 26, it: 'Il jackfruit per lo stuffat non cresce per strada: passa dal Fruttivendolo qui a Sliema e rispondi bene!', de: 'Die Jackfrucht für den Eintopf wächst nicht auf der Straße: Geh zum Obsthändler hier in Sliema und antworte richtig!', es: 'El jackfruit para el estofado no crece en la calle: ¡pasa por la frutería aquí en Sliema y responde bien!' },
        { f: 0.9, it: 'Che bello, ci sei quasi! Il traguardo è vicino.', de: 'Wie schön, du bist fast da! Das Ziel ist nah.' }
      ],
      enemySrc: [],
      deco: [['palm', 4], ['lamp', 3], ['balcony', 2], ['luzzu', 1], ['church', 0.6], ['statue', 0.4], ['prickly_pear', 0.8]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), S('benvenuti_sliema'), deco('church', 8),
          hills(R(52, 58), 0.9, 2),
          run(18, 0.08), mark('boost'), boostpad(4),
          run(14), whoops(4, 0.22, 3.6),
          run(14), climb(2.2, 30),
          run(14), S('rallentare'), descent(2.2, 28),
          run(14, 0.06), mark('hop'), { t: 'hop', H: 0.45, theta: 14, landLen: 10 },
          run(10), turbo(),
          run(16, 0.06), hills(R(42, 48), 1.0, 2),
          run(24)
        ];
      }
    },
    {
      id: 'valletta', place: 'Valletta', mapPos: { x: 83, y: 62 }, theme: 'city',
      name: { it: 'Valletta – Le strade a scalini', de: 'Valletta – Die Treppengassen' },
      palette: { skyTop: '#4a78c2', skyBottom: '#f5c98a', sun: '#ffe2a0', far: '#c7a77a', mid: '#b98f5c', ground: '#c89b5e', groundTop: '#f0d39b', rock: '#9c7447', sea: '#2c6e9e' },
      seed: 2207, difficulty: 2, topic: 'direzioni', grammar: 'presente', sea: null, chase: null, wind: W(-1, 1.5, 8, 0.2),
      briefing: {
        it: 'Valletta è la capitale di Malta. Le strade salgono e scendono con tanti scalini. Vai sempre dritto fino ai bastioni: ai Giardini della Barrakka c\'è la prima rampa per le acrobazie. Salti, voli e atterri sulle due ruote!',
        de: 'Valletta ist die Hauptstadt von Malta. Die Straßen gehen mit vielen Stufen hinauf und hinunter. Fahr immer geradeaus bis zu den Bastionen: In den Barrakka-Gärten steht die erste Stunt-Rampe. Du springst, fliegst und landest auf beiden Rädern!'
      },
      recommended: { it: 'Bici originale. Sugli scalini tieni una velocità costante.', de: 'Originalrad. Auf den Stufen gleichmäßiges Tempo halten.' },
      radioSrc: [
        { f: 0.03, it: 'Valletta è piena di scalini. Vai piano sui gradini, tesoro!', de: 'Valletta ist voller Stufen. Fahr langsam auf den Treppen, Schatz!' },
        { f: 0.3, it: 'Senti le campane? Sono le campane di San Giovanni.', de: 'Hörst du die Glocken? Das sind die Glocken von St. John.' },
        { mark: 'barrakka', it: 'Alla Barrakka sparano il cannone a mezzogiorno. Non avere paura!', de: 'An der Barrakka wird mittags die Kanone abgefeuert. Keine Angst!' },
        { mark: 'trick', before: 16, it: 'Ecco la rampa! In aria premi il gas e la bici gira all\'indietro.', de: 'Da ist die Rampe! Drück in der Luft aufs Gas und das Rad dreht sich nach hinten.' },
        { f: 0.88, it: 'Io cucino lo stuffat di jackfruit e tu guidi. Va bene così?', de: 'Ich koche den Jackfruit-Eintopf und du fährst. Ist das in Ordnung so?' }
      ],
      enemySrc: [],
      deco: [['balcony', 5], ['lamp', 3], ['church', 1], ['statue', 0.8], ['palm', 0.6], ['tower', 0.4]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.04), S('zona_pedonale'),
          stairs(8, 0.2, 1.3),
          run(22), deco('church', 6),
          whoops(5, 0.18, 3),
          run(14), S('senso_unico'),
          stairs(7, -0.2, 1.4),
          run(16),
          stairs(10, 0.2, 1.2),
          run(16), hills(R(36, 42), 0.7, 1),
          mark('barrakka'), run(20, 0.04), deco('statue', 6),
          jump(13, 0.4, 0.9, { frac: 0.55, landLen: 10, landDrop: 0.6 }),
          run(16), S('acrobazie'), mark('trick'), trick(0.6, 17), turbo(),
          run(12),
          stairs(12, -0.2, 1.1),
          descent(1.5, 22),
          run(18), deco('tower', 5),
          stairs(6, 0.2, 1.4),
          run(22)
        ];
      }
    },
    {
      id: 'st_julians', place: 'San Ġiljan', mapPos: { x: 77, y: 54 }, theme: 'night',
      name: { it: 'San Ġiljan – Paceville di notte', de: 'St. Julian\'s – Paceville bei Nacht' },
      palette: { skyTop: '#0b0a2a', skyBottom: '#4a2a6b', sun: '#ffe9b8', far: '#241c48', mid: '#3a2c5c', ground: '#6b5a70', groundTop: '#a892a0', rock: '#463a55', sea: '#152a55' },
      seed: 3119, difficulty: 2, topic: 'numeri', grammar: 'presente', sea: 2, chase: null, wind: W(-1.5, 1.5, 8, 0.2),
      briefing: {
        it: 'A San Ġiljan la notte non finisce mai: ci sono cento luci, mille turisti e la musica è fortissima. Attraversi la baia di Spinola, dove dormono i luzzu, e provi la rampa di Paceville. Ma attenzione: qui gira il primo Corsaro della Ruggine!',
        de: 'In St. Julian\'s hört die Nacht nie auf: Es gibt hundert Lichter, tausend Touristen und die Musik ist sehr laut. Du überquerst die Spinola-Bucht, wo die Luzzus schlafen, und probierst die Rampe von Paceville aus. Aber Vorsicht: Hier treibt sich der erste Rost-Korsar herum!'
      },
      recommended: { it: 'La bici originale basta ancora. Compra presto il freno destro!', de: 'Das Originalrad reicht noch. Kauf bald die rechte Bremse!' },
      radioSrc: [
        { f: 0.02, it: 'Sono le undici di sera e sei ancora in giro? Allora guida bene, almeno!', de: 'Es ist elf Uhr abends und du bist noch unterwegs? Dann fahr wenigstens gut!' },
        { mark: 'bay', it: 'Questa è la baia di Spinola. Conta i luzzu: uno, due, tre…', de: 'Das ist die Spinola-Bucht. Zähl die Luzzus: eins, zwei, drei …' },
        { mark: 'trick', before: 18, it: 'Una rampa! Fai un salto all\'indietro e i turisti applaudono.', de: 'Eine Rampe! Mach einen Rückwärtssalto und die Touristen klatschen.' },
        { f: 0.6, it: 'Attenzione, un Corsaro! Non farti toccare: costa caro dal meccanico.', de: 'Achtung, ein Korsar! Lass dich nicht berühren: Das wird teuer beim Mechaniker.' },
        { mark: 'festa', it: 'Guarda i fuochi d\'artificio! A Malta c\'è una festa ogni settimana.', de: 'Schau, das Feuerwerk! Auf Malta gibt es jede Woche ein Fest.' }
      ],
      enemySrc: [E('predone', 0.58, 1, 8)],
      deco: [['lamp', 4], ['balcony', 3], ['palm', 2], ['luzzu', 1.5], ['statue', 0.5], ['church', 0.4]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.04), S('paceville'), boostpad(4),
          run(14), whoops(5, 0.2, 3.2),
          run(14), stairs(6, -0.2, 1.3),
          run(12), mark('bay'), bridge(8, 0.2, { over: 'sea' }),
          run(16), hills(R(40, 46), 0.9, 2),
          run(12), S('molla_gas'), mark('trick'), trick(0.65, 18), turbo(),
          run(14), jump(14, 0.45, 0.8, { frac: 0.55, landLen: 10, landDrop: 0.5 }),
          run(16), climb(2, 26),
          run(12), mark('festa'), { t: 'hop', H: 0.45, theta: 14, landLen: 10 },
          run(14), descent(2, 24),
          run(24)
        ];
      }
    },
    {
      id: 'mdina', place: 'Mdina', mapPos: { x: 62, y: 66 }, theme: 'city',
      name: { it: 'Mdina – La Città del Silenzio', de: 'Mdina – Die Stille Stadt' },
      palette: { skyTop: '#6a7fb8', skyBottom: '#f2b980', sun: '#ffd28a', far: '#b99a82', mid: '#a7825c', ground: '#bf9257', groundTop: '#e8c58a', rock: '#8d6a44', sea: null },
      seed: 3313, difficulty: 3, topic: 'citta', grammar: 'passato_prossimo', sea: null, chase: null, wind: W(-2, 2, 8, 0.2),
      briefing: {
        it: 'Mdina è la vecchia capitale di Malta. Ieri i Corsari della Ruggine sono entrati in città e hanno rubato una batteria. Attraversa il ponte, passa sotto la porta e trova la strada tra le mura. Stanotte è caduta qualche pietra: guarda in alto!',
        de: 'Mdina ist die alte Hauptstadt von Malta. Gestern sind die Rost-Korsaren in die Stadt eingedrungen und haben eine Batterie gestohlen. Überquere die Brücke, fahr unter dem Tor durch und finde den Weg zwischen den Mauern. Heute Nacht sind ein paar Steine heruntergefallen: Schau nach oben!'
      },
      recommended: { it: 'La nuova leva del freno destro aiuta molto in discesa.', de: 'Der neue rechte Bremshebel hilft bergab sehr.' },
      radioSrc: [
        { f: 0.03, it: 'Ieri ho mangiato tre pastizzi a Rabat. Va bene, quattro.', de: 'Gestern habe ich in Rabat drei Pastizzi gegessen. Na gut, vier.' },
        { mark: 'bridge', it: 'Il ponte è vecchio e si muove. Vai dritto e non frenare!', de: 'Die Brücke ist alt und wackelt. Fahr geradeaus und brems nicht!' },
        { mark: 'gate', before: -2, it: 'Shh! A Mdina si parla piano. Anche il motore, per favore!', de: 'Pssst! In Mdina spricht man leise. Auch der Motor, bitte!' },
        { f: 0.55, it: 'Ho visto due Corsari vicino alle mura. Poi passa dal Fruttivendolo: mi serve il jackfruit!', de: 'Ich habe zwei Korsaren bei den Mauern gesehen. Geh danach zum Obsthändler: Ich brauche Jackfrucht!', es: 'He visto dos corsarios cerca de las murallas. Luego pasa por la frutería: ¡necesito jackfruit!' },
        { mark: 'rocks', before: 14, it: 'Sono cadute delle pietre dalle mura! Passa veloce.', de: 'Von den Mauern sind Steine heruntergefallen! Fahr schnell durch.' }
      ],
      enemySrc: [E('predone', 0.36, 1, 8), E('predone', 0.72, 2, 8)],
      deco: [['balcony', 3], ['lamp', 3], ['church', 1], ['statue', 0.6], ['tower', 0.5], ['prickly_pear', 1], ['palm', 0.5]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.06), deco('church', 10),
          climb(3, 40),
          run(14, 0.04), S('silenzio'), mark('bridge'),
          rickety(9, 0.15, { over: 'chasm' }),
          mark('gate'), run(8, 0.03), tunnel(12, 0, { clearance: 4.2, hill: 1.5, kind: 'wall', style: 'gate' }),
          whoops(6, 0.15, 2.8),
          run(14),
          stairs(6, 0.2, 1.3),
          run(16),
          jump(14, 0.45, 1.0, { frac: 0.55, landLen: 10, landDrop: 0.6 }),
          run(16, 0.06), S('acrobazie'), trick(0.85, 20), turbo(),
          run(12),
          stairs(8, -0.2, 1.2),
          run(14, 0.04), S('massi'), mark('rocks'), rockfall(18),
          run(12),
          jump(15, 0.5, 1.2, { frac: 0.55, landLen: 10, landDrop: 0.6 }),
          run(14), descent(2.5, R(30, 34)),
          run(24)
        ];
      }
    },
    {
      id: 'st_pauls_bay', place: 'San Pawl il-Baħar', mapPos: { x: 62, y: 48 }, theme: 'harbour',
      name: { it: 'San Pawl il-Baħar – Il Pescatore', de: 'St. Paul\'s Bay – Der Fischer' },
      palette: { skyTop: '#2f9bd8', skyBottom: '#cdeefc', sun: '#fffbe0', far: '#9cc2d0', mid: '#d8b880', ground: '#cfa86d', groundTop: '#f2dcaa', rock: '#a07c4c', sea: '#1f86b8' },
      seed: 5059, difficulty: 3, topic: 'mare', grammar: 'preposizioni', sea: 1.6, chase: null, wind: W(-2.5, 2, 7, 0.2),
      bossSrc: 'boss_pescatore',
      briefing: {
        it: 'Nella baia di San Paolo i pescatori partono dal molo all\'alba. Ma uno di loro lavora per i Corsari: il Pescatore ha messo le ruote sotto il suo luzzu e lancia le reti dalla barca! Salta da un molo all\'altro, arriva in fondo al porto e mandalo a casa.',
        de: 'In der St. Paul\'s Bay fahren die Fischer bei Sonnenaufgang vom Steg los. Aber einer von ihnen arbeitet für die Korsaren: Der Fischer hat Räder unter sein Luzzu geschraubt und wirft vom Boot aus Netze! Spring von Steg zu Steg, fahr bis ans Ende des Hafens und schick ihn nach Hause.'
      },
      recommended: { it: 'Freni buoni per i moli e un motore più forte contro il Pescatore.', de: 'Gute Bremsen für die Stege und ein stärkerer Motor gegen den Fischer.' },
      radioSrc: [
        { f: 0.02, it: 'San Paolo è arrivato a Malta su una nave, nel 60 dopo Cristo. Tu arrivi in bici!', de: 'Der heilige Paulus kam im Jahr 60 nach Christus mit einem Schiff nach Malta. Du kommst mit dem Rad!' },
        { mark: 'oil', it: 'Attenzione all\'olio sul molo! Vicino alle barche si scivola.', de: 'Vorsicht vor dem Öl auf dem Steg! Bei den Booten rutscht man.' },
        { f: 0.45, it: 'Il vento viene dal mare, da nord-ovest: si chiama majjistral.', de: 'Der Wind kommt vom Meer, aus Nordwesten: Er heißt Majjistral.' },
        { mark: 'arena0', before: 26, it: 'Ti ho lasciato una pentola di stuffat davanti al porto. È di jackfruit, senza coniglio!', de: 'Ich habe dir einen Topf Jackfruit-Eintopf vor dem Hafen hingestellt. Er ist aus Jackfrucht, ohne Kaninchen!' },
        { mark: 'arena0', before: -8, it: 'Eccolo, il Pescatore! Salta sopra le reti e rispondi bene alle sue domande!', de: 'Da ist er, der Fischer! Spring über die Netze und beantworte seine Fragen richtig!' }
      ],
      enemySrc: [E('predone', 0.24, 1, 8), E('predone', 0.5, 2, 8)],
      deco: [['luzzu', 4], ['palm', 1.5], ['cart', 2], ['lamp', 2], ['church', 0.5], ['balcony', 1]], decoStep: 10,
      build: function () {
        return [
          run(24, 0.04), S('porto'), deco('church', 12),
          hills(30, 0.5, 1),
          run(12, 0.04), bridge(7, 0.2),
          run(12, 0.04), blocks(3, 0.45),
          run(10, 0.04),
          jump(16, 0.5, 0.3, { frac: 0.6, landLen: 8, landDrop: 0.3 }),
          run(12, 0.04), mark('oil'), S('sdrucciolevole'),
          oil(14, 0.5),
          run(10), trick(0.85, 20, { a: 12 }), turbo(),
          run(10), rickety(9, 0.25),
          run(12, 0.04), whoops(4, 0.22, 3.4),
          run(10, 0.04),
          jump(17, 0.5, 0.4, { frac: 0.6, landLen: 8, landDrop: 0.3 }),
          run(16, 0.04), S('boss'),
          arena(125, 2)
        ];
      }
    },
    {
      id: 'mosta', place: 'Mosta', mapPos: { x: 67, y: 58 }, theme: 'night',
      name: { it: 'Mosta – La Rotonda di notte', de: 'Mosta – Die Rotunde bei Nacht' },
      palette: { skyTop: '#070b22', skyBottom: '#23356b', sun: '#f4f1d0', far: '#1c2547', mid: '#2b3358', ground: '#5b5068', groundTop: '#8b7e8f', rock: '#3e3850', sea: null },
      seed: 10079, difficulty: 4, topic: 'emozioni', grammar: 'comparativi', sea: null, chase: null, wind: W(-1.5, 2, 8, 0.3),
      briefing: {
        it: 'Di notte Mosta è più tranquilla che di giorno. La Rotonda ha una delle cupole più grandi d\'Europa. Nel 1942 una bomba è caduta nella chiesa ma non è esplosa: che fortuna! I carretti kamikaze dei Corsari, invece, esplodono eccome: sono carichi di barili e più veloci di quanto pensi!',
        de: 'Nachts ist Mosta ruhiger als am Tag. Die Rotunde hat eine der größten Kuppeln Europas. 1942 ist eine Bombe in die Kirche gefallen, aber nicht explodiert: Was für ein Glück! Die Kamikaze-Karren der Korsaren dagegen explodieren sehr wohl: Sie sind mit Fässern beladen und schneller, als du denkst!'
      },
      recommended: { it: 'Buoni freni e una forcella a molla: i salti sono più alti di prima.', de: 'Gute Bremsen und eine Federgabel: Die Sprünge sind höher als zuvor.' },
      radioSrc: [
        { f: 0.02, it: 'Di notte la Rotonda è ancora più bella che di giorno.', de: 'Nachts ist die Rotunde noch schöner als am Tag.' },
        { mark: 'rotonda', it: 'Senti i fuochi d\'artificio? A Malta ogni festa è più rumorosa dell\'altra!', de: 'Hörst du das Feuerwerk? Auf Malta ist jedes Fest lauter als das andere!' },
        { mark: 'valley', before: 14, it: 'Sono più nervosa di te… Il ponte sopra la valle si muove tutto!', de: 'Ich bin nervöser als du … Die Brücke über dem Tal wackelt überall!' },
        { mark: 'trick', before: 18, it: 'Questa rampa è più alta di quella di Valletta. Fai un bel salto all\'indietro!', de: 'Diese Rampe ist höher als die in Valletta. Mach einen schönen Rückwärtssalto!' },
        { f: 0.9, it: 'Adesso ho meno paura: ci sei quasi!', de: 'Jetzt habe ich weniger Angst: Du bist fast da!' }
      ],
      enemySrc: [E('predone', 0.25, 2, 8), E('kamikaze', 0.52, 1, 8), E('predone', 0.8, 2, 7)],
      deco: [['lamp', 4], ['balcony', 3], ['church', 0.8], ['statue', 0.6], ['palm', 1], ['prickly_pear', 0.8]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.04), S('zona_pedonale'),
          stairs(8, 0.25, 1.4),
          run(14), whoops(6, 0.3, 3.6),
          mark('rotonda'), run(16, 0.04), deco('church', 4, 1.4),
          blocks(2, 0.45),
          run(12), stairs(8, -0.25, 1.3),
          run(12), S('strettoia'), mark('valley'),
          rickety(13, 0.4),
          run(12),
          jump(20, 0.6, 1.4, { landLen: 12, landDrop: 1 }),
          run(14, 0.06), hills(R(40, 46), 1.6, 2),
          S('acrobazie'), mark('trick'), trick(1.2, 26), turbo(),
          run(10), oil(14, 0.6),
          run(8), climb(3.5, 30),
          run(12),
          jump(20, 0.6, 1.4, { pad: 5, frac: 0.6, landLen: 14, landDrop: 1 }),
          run(12), stairs(8, -0.25, 1.3),
          run(10), halfpipe(2.2, 24),
          run(22)
        ];
      }
    },
    {
      id: 'golden_bay', place: 'Golden Bay', mapPos: { x: 49, y: 57 }, theme: 'coast',
      name: { it: 'Golden Bay e la Torre di Għajn Tuffieħa', de: 'Golden Bay und der Turm von Għajn Tuffieħa' },
      palette: { skyTop: '#2b6ea8', skyBottom: '#ffcf7a', sun: '#fff0b3', far: '#d6a86a', mid: '#e0b46e', ground: '#e2b26a', groundTop: '#f7dba0', rock: '#a97f4b', sea: '#1a7fa8' },
      seed: 9973, difficulty: 4, topic: 'viaggio', grammar: 'futuro', sea: 3, chase: null, wind: W(-3, 3, 7, 0.2),
      briefing: {
        it: 'Domani i turisti arriveranno a Golden Bay, ma oggi la spiaggia è tutta tua. Salirai sulle dune, vedrai la Torre di Għajn Tuffieħa e poi ti tufferai dalla scogliera: la strada scenderà di quindici metri! Il majjistral soffierà contro di te e i gabbiani meccanici dei Corsari ti cercheranno.',
        de: 'Morgen werden die Touristen in die Golden Bay kommen, aber heute gehört der Strand ganz dir. Du wirst auf die Dünen fahren, den Turm von Għajn Tuffieħa sehen und dich dann von der Klippe stürzen: Die Straße wird fünfzehn Meter abfallen! Der Majjistral wird dir entgegenwehen und die mechanischen Möwen der Korsaren werden dich suchen.'
      },
      recommended: { it: 'Gomme tassellate sulla sabbia e sospensioni per il tuffo dalla scogliera.', de: 'Stollenreifen auf dem Sand und Federung für den Sprung von der Klippe.' },
      radioSrc: [
        { f: 0.02, it: 'Che vento! Domani andrò in spiaggia con le mie amiche, se non voleremo via.', de: 'Was für ein Wind! Morgen werde ich mit meinen Freundinnen an den Strand gehen, wenn wir nicht wegfliegen.' },
        { mark: 'tower', before: 30, it: 'Vedrai la torre tra poco: è lì dal 1637.', de: 'Gleich wirst du den Turm sehen: Er steht dort seit 1637.' },
        { mark: 'dive', before: 16, it: 'Dopo la torre la strada cadrà nel vuoto. Frena prima e atterra sulla discesa!', de: 'Nach dem Turm wird die Straße ins Leere fallen. Brems vorher und lande auf dem Abhang!' },
        { mark: 'bay', before: 20, it: 'Prenderai la piastra turbo e volerai sopra la baia!', de: 'Du wirst die Turboplatte nehmen und über die Bucht fliegen!' },
        { f: 0.9, it: 'Stasera mangeremo insieme: farò lo stuffat di jackfruit!', de: 'Heute Abend werden wir zusammen essen: Ich werde Jackfruit-Eintopf machen!' }
      ],
      enemySrc: [E('gabbiano', 0.28, 1, 8), E('predone', 0.5, 2, 8), E('gabbiano', 0.76, 2, 10), E('vespa', 0.62, 2, 5)],
      deco: [['palm', 3], ['prickly_pear', 2], ['luzzu', 1], ['cactus', 1], ['lamp', 0.5], ['tower', 0.3]], decoStep: 12,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), S('spiaggia'),
          hills(R(56, 62), 2, 2),
          run(12), halfpipe(2.5, 28),
          climb(5, 40),
          run(14, 0.04), mark('tower'), deco('tower', 3, 1.3), S('scogliera'),
          run(10, 0.03), S('frena'), mark('dive'),
          dive({ D0: 2.2, Ht: 8, fast: 1.6 }),
          run(12, 0.06), hills(R(46, 52), 2, 3),
          run(12), mark('bay'),
          jump(20, 0.7, 1.5, { pad: 6, frac: 0.6, landLen: 16, landDrop: 1.5, updraft: 3 }),
          run(12), rocks(24, 3, 0.4),
          run(10), whoops(5, 0.4, 4),
          run(10), S('acrobazie'), trick(1.3, 28), turbo(),
          run(22)
        ];
      }
    },
    {
      id: 'mellieha', place: 'Mellieħa', mapPos: { x: 50, y: 44 }, theme: 'cliffs',
      name: { it: 'Mellieħa – La Torre Rossa', de: 'Mellieħa – Der Rote Turm' },
      palette: { skyTop: '#2a6fb5', skyBottom: '#ffd9a0', sun: '#fff3c4', far: '#8fa9b5', mid: '#c98f5e', ground: '#c88a55', groundTop: '#eec08a', rock: '#9a5e3c', sea: '#1c7fa6' },
      seed: 8123, difficulty: 5, topic: 'viaggio', grammar: 'riflessivi', sea: 4, chase: null, wind: W(-3.5, 3, 7, 0.2),
      briefing: {
        it: 'Mellieħa si trova su una collina sopra la baia più grande di Malta. Ti arrampichi fino alla chiesa, ti lanci sul muro della Torre Rossa e ti diverti nel parco delle acrobazie. Alla fine ti tuffi dalla scogliera verso la spiaggia di Għadira. Non ti fermare: i Corsari si svegliano presto!',
        de: 'Mellieħa liegt auf einem Hügel über der größten Bucht Maltas. Du kämpfst dich bis zur Kirche hinauf, wirfst dich auf die Mauer des Roten Turms und tobst dich im Stunt-Park aus. Am Ende stürzt du dich von der Klippe hinunter zum Strand von Għadira. Bleib nicht stehen: Die Korsaren wachen früh auf!'
      },
      recommended: { it: 'Più potenza per il muro della torre e una forcella a molla per gli atterraggi.', de: 'Mehr Kraft für die Turmmauer und eine Federgabel für die Landungen.' },
      radioSrc: [
        { f: 0.02, it: 'Mi sono alzata presto per farti il pranzo. Tu ti sei lavato le mani?', de: 'Ich bin früh aufgestanden, um dir Mittagessen zu machen. Hast du dir die Hände gewaschen?' },
        { mark: 'tower', before: 22, it: 'La Torre Rossa si vede da lontano. Lanciati sul muro con il turbo!', de: 'Den Roten Turm sieht man von Weitem. Wirf dich mit dem Turbo auf die Mauer!' },
        { mark: 'park', before: 14, it: 'Il parco delle acrobazie! Divertiti, ma non ti rompere la testa.', de: 'Der Stunt-Park! Hab Spaß, aber brich dir nicht den Kopf.' },
        { f: 0.62, it: 'I kamikaze si avvicinano da davanti. Saltali o frena, ma non ti addormentare!', de: 'Die Kamikaze kommen von vorn näher. Spring drüber oder brems, aber schlaf nicht ein!' },
        { mark: 'dive', before: 18, it: 'Ecco la scogliera! Ti butti giù e ti ritrovi sulla spiaggia. Facile, no?', de: 'Da ist die Klippe! Du stürzt dich hinunter und findest dich am Strand wieder. Einfach, oder?' }
      ],
      enemySrc: [E('predone', 0.2, 2, 8), E('kamikaze', 0.42, 2, 12), E('gabbiano', 0.6, 2, 9), E('predone', 0.84, 3, 7), E('catapulta', 0.5, 1, 10)],
      deco: [['prickly_pear', 3], ['palm', 1.5], ['church', 0.5], ['balcony', 1.5], ['cactus', 1], ['tower', 0.3], ['skull_rock', 0.8]], decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), S('salita'),
          climb(6, 44),
          run(12), deco('church', 5, 1.3), stairs(8, 0.25, 1.4),
          run(14), mark('tower'), S('bastioni'), deco('tower', 22, 1.4),
          bastion(4, { pad: 5 }),
          run(12, 0.03), drop(3, { landLen: 14 }),
          run(14), rocks(24, 3, 0.4),
          run(10), mark('park'), S('acrobazie'),
          trick(1.2, 28),
          trick(1.4, 30, { dip: 1.2 }), turbo(),
          run(12), whoops(5, 0.4, 4),
          run(10),
          jump(22, 0.7, 1.4, { landLen: 12, landDrop: 1 }),
          run(12), S('scogliera'), run(10, 0.03), S('frena'), mark('dive'),
          dive({ D0: 2.5, Ht: 8 }),
          run(12), hills(R(36, 42), 1.6, 2),
          run(20)
        ];
      }
    },
    {
      id: 'anchor_bay', place: 'Anchor Bay', mapPos: { x: 46, y: 50 }, theme: 'coast',
      name: { it: 'Anchor Bay – Il villaggio di legno', de: 'Anchor Bay – Das Holzdorf' },
      palette: { skyTop: '#1b4f6b', skyBottom: '#f0a46a', sun: '#ffd08a', far: '#3f6f73', mid: '#8a6c4b', ground: '#a8834f', groundTop: '#d4b07a', rock: '#6f5434', sea: '#167a86' },
      seed: 11173, difficulty: 5, topic: 'azione', grammar: 'imperativo', sea: 2.5, chase: null, wind: W(-3.5, 3.5, 6, 0.2),
      briefing: {
        it: 'Anchor Bay è una piccola baia con un vecchio villaggio di legno, costruito per un film. Corri sui ponti che traballano, salta sopra le onde e vola dalla grande rampa sopra la baia! Fai attenzione ai buggy dei Corsari: lanciano bottiglie di fuoco. Non frenare sui ponti!',
        de: 'Anchor Bay ist eine kleine Bucht mit einem alten Holzdorf, das für einen Film gebaut wurde. Fahr über die wackeligen Brücken, spring über die Wellen und flieg von der großen Rampe über die Bucht! Pass auf die Buggys der Korsaren auf: Sie werfen Brandflaschen. Brems nicht auf den Brücken!'
      },
      recommended: { it: 'Potenza e controllo in aria: la rampa sopra la baia non perdona.', de: 'Kraft und Kontrolle in der Luft: Die Rampe über der Bucht verzeiht nichts.' },
      radioSrc: [
        { f: 0.02, it: 'Guarda le case di legno! Sembrano di un\'altra epoca.', de: 'Schau dir die Holzhäuser an! Sie wirken wie aus einer anderen Zeit.' },
        { f: 0.24, it: 'Un buggy! Schiva le bottiglie di fuoco e non fermarti!', de: 'Ein Buggy! Weich den Brandflaschen aus und halt nicht an!' },
        { mark: 'big', before: 24, it: 'Prendi il turbo, tieni il gas e vola sopra la baia! Guarda avanti, non giù!', de: 'Nimm den Turbo, bleib auf dem Gas und flieg über die Bucht! Schau nach vorn, nicht nach unten!' },
        { f: 0.62, it: 'Mangia lo stuffat se la bici fuma! Ripara un po\' il motore.', de: 'Iss Nonnas Jackfruit-Eintopf, wenn das Rad qualmt! Er repariert den Motor ein bisschen.' },
        { f: 0.86, it: 'Fermati un attimo… No, scherzo! Corri!', de: 'Halt mal kurz an … Nein, Spaß! Fahr!' }
      ],
      enemySrc: [E('buggy', 0.22, 1, 10), E('predone', 0.42, 2, 8), E('gabbiano', 0.64, 2, 9), E('buggy', 0.84, 1, 10), E('motocarro', 0.32, 1, 10), E('zattera', 0.72, 1, 10)],
      deco: [['balcony', 2], ['cart', 2], ['wreck', 1], ['luzzu', 2], ['lamp', 1.5], ['prickly_pear', 1.5], ['windmill', 0.4]], decoStep: 10,
      build: function () {
        return [
          run(24), S('curva'),
          descent(3, 30),
          rickety(10, 0.3),
          run(12), blocks(2, 0.5),
          run(10),
          jump(22, 0.8, 1, { landLen: 12, landDrop: 1 }),
          run(14), climb(4, 28),
          run(10), hills(40, 1.8, 2),
          rickety(12, 0.4),
          run(10), mark('big'), S('scogliera'),
          mega(26, 1.6, 2, 7, { frac: 0.58, updraft: 3 }),
          run(14), whoops(6, 0.45, 4),
          oil(14, 0.5),
          run(12), rocks(26, 4, 0.5),
          run(8, 0.04), drop(4, { landLen: 16, landDrop: 1.5 }),
          run(14), S('acrobazie'), trick(1.5, 30), turbo(),
          run(10), rickety(12, 0.4),
          run(10), wrecks(2),
          run(22)
        ];
      }
    },
    {
      id: 'ta_qali', place: 'Ta\' Qali', mapPos: { x: 64, y: 62 }, theme: 'desert',
      name: { it: 'Ta\' Qali – Il Re dei Rottami', de: 'Ta\' Qali – Der Schrottkönig' },
      palette: { skyTop: '#3b2a3f', skyBottom: '#d9773a', sun: '#ff9a4a', far: '#6e4a45', mid: '#7d5a3e', ground: '#8f6a44', groundTop: '#b98d5e', rock: '#5e4632', sea: null },
      seed: 8861, difficulty: 5, topic: 'veicolo', grammar: 'pronomi', sea: null, chase: null, wind: W(-2, 4, 6, 0.4),
      bossSrc: 'boss_rottame',
      briefing: {
        it: 'Ta\' Qali era un aeroporto militare; oggi è il covo dei Corsari della Ruggine. Hanno la tua batteria nuova: riprendila! I barili esplodono, quindi non toccarli. In fondo alla pista ti aspetta il Re dei Rottami con la sua gru: la palla d\'acciaio la vedi arrivare, ma devi schivarla. Guardalo bene e non lasciarti colpire!',
        de: 'Ta\' Qali war früher ein Militärflugplatz; heute ist es das Versteck der Rost-Korsaren. Sie haben deinen neuen Akku: Hol ihn dir zurück! Die Fässer explodieren, also berühr sie nicht. Am Ende der Piste wartet der Schrottkönig mit seinem Kran auf dich: Die Stahlkugel siehst du kommen, aber du musst ihr ausweichen. Schau ihn dir gut an und lass dich nicht treffen!'
      },
      recommended: { it: 'Una corazza contro i barili, un\'arma e almeno uno stuffat per il Re.', de: 'Eine Panzerung gegen die Fässer, eine Waffe und mindestens eine Portion Jackfruit-Eintopf für den König.' },
      radioSrc: [
        { f: 0.02, it: 'Durante la guerra qui c\'era un aeroporto. Oggi ci sono solo rottami e Corsari.', de: 'Im Krieg war hier ein Flugplatz. Heute gibt es hier nur Schrott und Korsaren.' },
        { mark: 'barrels', it: 'Vedi i barili? Saltali, non toccarli!', de: 'Siehst du die Fässer? Spring drüber, berühr sie nicht!' },
        { mark: 'pista', before: 22, it: 'Ecco la vecchia pista! Prendila tutta e decolla dalla rampa.', de: 'Da ist die alte Startbahn! Nimm sie ganz und heb von der Rampe ab.' },
        { mark: 'arena0', before: 28, it: 'Lo stuffat è lì davanti: mangialo adesso, ti servirà!', de: 'Der Jackfruit-Eintopf steht da vorn: Iss ihn jetzt, du wirst ihn brauchen!' },
        { mark: 'arena0', before: -8, it: 'Il Re dei Rottami! Quando alza la palla, allontanati. Poi colpiscilo!', de: 'Der Schrottkönig! Wenn er die Kugel hebt, geh auf Abstand. Dann triff ihn!' }
      ],
      enemySrc: [E('predone', 0.14, 2, 8), E('kamikaze', 0.3, 2, 12), E('buggy', 0.44, 1, 10), E('predone', 0.58, 3, 7)],
      deco: [['wreck', 4], ['skull_rock', 2], ['cactus', 1.5], ['cart', 1], ['windmill', 0.4], ['lamp', 0.6]], decoStep: 10,
      build: function () {
        return [
          run(24, 0.06), S('accesso'),
          wrecks(2),
          run(12), mark('barrels'), pit(1),
          run(12), rampSolid(),
          run(10), S('esplosione'), pit(2),
          run(12, 0.06), whoops(5, 0.4, 3.6),
          oil(14, 0.6),
          run(10), mark('pista'), S('pista'),
          mega(24, 1.4, 1.2, 7, { frac: 0.58, landDrop: 2 }),
          run(12), spikepit(3),
          run(12), S('acrobazie'), trick(1.3, 28), turbo(),
          run(10), wrecks(2),
          run(14), S('boss'),
          arena(170, 3)
        ];
      }
    },
    // ======================================================== CHAPTER II — IL SUD BRUCIATO
    {
      id: 'rabat', place: 'Rabat', mapPos: { x: 57, y: 70 }, theme: 'city',
      name: { it: 'Rabat – Le catacombe', de: 'Rabat – Die Katakomben' },
      palette: { skyTop: '#7a5a9a', skyBottom: '#f4a868', sun: '#ffc978', far: '#a58a84', mid: '#9c7a58', ground: '#b58a54', groundTop: '#dfbb82', rock: '#6f5238', sea: null },
      seed: 11311, difficulty: 6, topic: 'storia', grammar: 'imperfetto', sea: null, chase: null, wind: W(-1.5, 2, 8, 0.2),
      briefing: {
        it: 'Sotto Rabat ci sono chilometri di catacombe. Qui, tanti secoli fa, i primi cristiani seppellivano i loro morti e mangiavano insieme intorno a tavole di pietra. Era buio, faceva fresco e nessuno parlava forte. Oggi invece ci passano i carretti kamikaze dei Corsari. Entra, tieni la testa bassa e non saltare sotto il soffitto!',
        de: 'Unter Rabat liegen kilometerlange Katakomben. Hier begruben vor vielen Jahrhunderten die ersten Christen ihre Toten und aßen gemeinsam an steinernen Tischen. Es war dunkel, es war kühl und niemand sprach laut. Heute dagegen fahren hier die Kamikaze-Karren der Korsaren durch. Fahr hinein, halt den Kopf unten und spring nicht unter der Decke!'
      },
      recommended: { it: 'Freni a disco e una buona luce… cioè, buoni riflessi. Nelle gallerie niente turbo!', de: 'Scheibenbremsen und gutes Licht … also gute Reflexe. In den Tunneln kein Turbo!' },
      radioSrc: [
        { f: 0.02, it: 'Quando ero bambina, giocavo a nascondino nelle catacombe. La mamma non lo sapeva!', de: 'Als ich ein Kind war, spielte ich in den Katakomben Verstecken. Mama wusste das nicht!' },
        { mark: 'cata1', before: 22, it: 'Ecco l\'ingresso! Dentro il soffitto è basso: niente salti, mi raccomando.', de: 'Da ist der Eingang! Drinnen ist die Decke niedrig: keine Sprünge, ich bitte dich.' },
        { f: 0.42, it: 'Una volta qui sotto si nascondeva tutta la città, durante le bombe.', de: 'Früher versteckte sich hier unten die ganze Stadt, während der Bombenangriffe.' },
        { mark: 'cata2', before: 20, it: 'La seconda galleria era la più lunga e la più buia. Un kamikaze ti viene incontro!', de: 'Der zweite Tunnel war der längste und dunkelste. Ein Kamikaze kommt dir entgegen!' },
        { f: 0.88, it: 'Sei fuori! Mentre guidavi, io preparavo lo stuffat di jackfruit.', de: 'Du bist draußen! Während du gefahren bist, habe ich den Jackfruit-Eintopf vorbereitet.' }
      ],
      enemySrc: [E('predone', 0.1, 2, 8), E('kamikaze', 'cata1', 2, 14), E('buggy', 0.5, 1, 10), E('kamikaze', 'cata2', 3, 14), E('predone', 0.9, 2, 7), E('scudiero', 0.7, 1, 10)],
      deco: [['balcony', 3], ['lamp', 3], ['church', 0.8], ['statue', 0.8], ['prickly_pear', 1.5], ['palm', 0.6], ['cart', 1]], decoStep: 10,
      build: function () {
        return [
          run(24, 0.04), S('zona_pedonale'),
          stairs(8, 0.25, 1.3),
          run(14), whoops(5, 0.35, 3.6),
          run(12),
          jump(22, 0.7, 1.4, { landLen: 12, landDrop: 1 }),
          run(18, 0.04), S('catacombe'), mark('cata1'),
          tunnel(70, 3, { clearance: 3.6 }),
          run(10), S('massi'), rockfall(20),
          run(10), S('acrobazie'), trick(1.3, 28),
          run(16, 0.04), S('galleria'), mark('cata2'),
          tunnel(100, 4, { fall: 2, clearance: 3.4 }),
          run(12), pit(2),
          run(12), climb(5, 30),
          run(10), stairs(8, -0.3, 1.3),
          run(10),
          jump(22, 0.8, 1.5, { pad: 6, frac: 0.6, landLen: 14, landDrop: 1 }),
          run(12), halfpipe(3, 26),
          run(10), turbo(),
          run(22)
        ];
      }
    },
    {
      id: 'buskett', place: 'Buskett', mapPos: { x: 62, y: 75 }, theme: 'cliffs',
      name: { it: 'Buskett – Il bosco e la cava', de: 'Buskett – Der Wald und der Steinbruch' },
      palette: { skyTop: '#3f86b8', skyBottom: '#f5dca0', sun: '#fff2c0', far: '#6f9a78', mid: '#7d8f52', ground: '#b58d55', groundTop: '#dcc084', rock: '#806341', sea: null },
      seed: 12517, difficulty: 6, topic: 'tempo', grammar: 'comparativi', sea: null, chase: null, wind: W(-2, 2.5, 8, 0.3),
      briefing: {
        it: 'Buskett è l\'unico bosco di Malta: qui l\'aria è più fresca che in città e gli alberi sono più vecchi dei Cavalieri. Sopra il bosco c\'è il Palazzo Verdala, con un cecchino sulla torre. La cava è più profonda di quanto sembri e i sassi cadono dall\'alto. I solchi nella roccia sono antichi come i templi!',
        de: 'Buskett ist der einzige Wald Maltas: Hier ist die Luft frischer als in der Stadt und die Bäume sind älter als die Ritter. Über dem Wald steht der Verdala-Palast, mit einem Scharfschützen auf dem Turm. Der Steinbruch ist tiefer, als er aussieht, und von oben fallen Steine herunter. Die Rillen im Fels sind so alt wie die Tempel!'
      },
      recommended: { it: 'Sospensioni doppie per la cava e più controllo in aria per il parco.', de: 'Doppelfederung für den Steinbruch und mehr Kontrolle in der Luft für den Park.' },
      radioSrc: [
        { f: 0.02, it: 'Questi solchi nella roccia sono più vecchi di me. E io sono vecchia!', de: 'Diese Rillen im Fels sind älter als ich. Und ich bin alt!' },
        { mark: 'verdala', before: 24, it: 'Il muro del palazzo è più alto di una casa. Con il turbo ci sali!', de: 'Die Palastmauer ist höher als ein Haus. Mit dem Turbo kommst du hinauf!' },
        { mark: 'quarry', before: 16, it: 'La cava! Scendi piano: i sassi sono più duri della tua testa.', de: 'Der Steinbruch! Fahr langsam hinunter: Die Steine sind härter als dein Kopf.' },
        { f: 0.6, it: 'Il rosso del cecchino è il segnale: muoviti prima che spari!', de: 'Das rote Licht des Scharfschützen ist das Signal: Beweg dich, bevor er schießt!' },
        { f: 0.88, it: 'Il mio stuffat è più buono di quello di tutte le altre nonne. È un fatto.', de: 'Mein Jackfruit-Eintopf ist besser als der aller anderen Nonnas. Das ist eine Tatsache.' }
      ],
      enemySrc: [E('predone', 0.12, 2, 8), E('cecchino', 'verdala', 1, 10), E('predone', 0.42, 3, 7), E('buggy', 0.62, 2, 10), E('gabbiano', 0.84, 2, 9), E('vespa', 0.3, 2, 5)],
      deco: [['palm', 5], ['prickly_pear', 2], ['cactus', 1], ['skull_rock', 1], ['windmill', 0.4], ['tower', 0.3], ['cart', 0.6]], decoStep: 8,
      build: function () {
        return [
          run(24), S('dissestata'), whoops(8, 0.3, 3),
          run(12), hills(46, 2, 2),
          run(12), mark('verdala'), S('bastioni'), deco('tower', 26, 1.4),
          bastion(5, { pad: 6 }),
          run(12, 0.03), jump(20, 0.6, 1.5, { frac: 0.6, landLen: 12, landDrop: 1 }),
          run(14), S('cava'), mark('quarry'),
          quarry(7, 30, { rocks: 3, rockH: 0.4 }),
          run(12), S('acrobazie'), trick(1.4, 30),
          trick(1.6, 32, { dip: 1.5, pad: 5 }), turbo(),
          run(12), rocks(26, 4, 0.5),
          run(10), climb(5, 30),
          run(10), drop(4, { landLen: 14 }),
          run(12), whoops(6, 0.45, 4),
          halfpipe(3, 28),
          run(10),
          jump(22, 0.8, 1.4, { pad: 6, frac: 0.6, landLen: 14, landDrop: 1 }),
          run(22)
        ];
      }
    },
    {
      id: 'dingli', place: 'Dingli', mapPos: { x: 55, y: 80 }, theme: 'cliffs',
      name: { it: 'Le scogliere di Dingli', de: 'Die Klippen von Dingli' },
      palette: { skyTop: '#1f5f73', skyBottom: '#f39a4c', sun: '#ffcf73', far: '#5c7f86', mid: '#a37a4f', ground: '#b88a52', groundTop: '#ddb579', rock: '#7f5f3d', sea: '#1d6b7a' },
      seed: 4421, difficulty: 6, topic: 'tempo', grammar: 'passato_prossimo', sea: 8, chase: null, wind: W(-5, 4, 6, 0.2),
      briefing: {
        it: 'Le scogliere di Dingli sono alte più di 200 metri. Stamattina il majjistral ha soffiato fortissimo e la strada è franata in tanti punti. Hai già fatto qualche salto, ma qui il vento ti frena in aria: prendi velocità! Due volte la strada è caduta in mare: lì devi tuffarti dalla scogliera e atterrare sulla discesa.',
        de: 'Die Klippen von Dingli sind über 200 Meter hoch. Heute Morgen hat der Majjistral sehr stark geweht und die Straße ist an vielen Stellen eingebrochen. Du bist schon ein paarmal gesprungen, aber hier bremst dich der Wind in der Luft: Nimm Schwung! Zweimal ist die Straße ins Meer gestürzt: Dort musst du dich von der Klippe stürzen und auf dem Abhang landen.'
      },
      recommended: { it: 'Un motore forte contro il vento, sospensioni lunghe per i tuffi.', de: 'Ein starker Motor gegen den Wind, lange Federwege für die Klippensprünge.' },
      radioSrc: [
        { f: 0.02, it: 'Qui le scogliere sono altissime. Non guardare giù, guarda avanti!', de: 'Hier sind die Klippen riesig hoch. Schau nicht nach unten, schau nach vorn!' },
        { mark: 'gap1', before: 14, it: 'Un salto! Il vento dal basso ti ha aiutato? Tieni il gas.', de: 'Ein Sprung! Hat dir der Wind von unten geholfen? Bleib auf dem Gas.' },
        { mark: 'chapel', it: 'Hai visto la piccola cappella sulla scogliera? È di Santa Maria Maddalena.', de: 'Hast du die kleine Kapelle auf der Klippe gesehen? Sie gehört der heiligen Maria Magdalena.' },
        { mark: 'dive1', before: 18, it: 'La strada è caduta in mare! Frena un po\', salta e atterra sulla discesa.', de: 'Die Straße ist ins Meer gestürzt! Brems ein bisschen, spring und lande auf dem Abhang.' },
        { f: 0.8, it: 'Ha tirato vento tutta la mattina e mi è volato via il cappello. L\'hai visto?', de: 'Den ganzen Morgen hat es gestürmt und mir ist der Hut weggeflogen. Hast du ihn gesehen?' }
      ],
      enemySrc: [E('gabbiano', 0.14, 2, 9), E('cecchino', 0.33, 1, 10), E('gabbiano', 0.54, 3, 8), E('predone', 0.7, 3, 7), E('cecchino', 0.9, 1, 10), E('catapulta', 0.44, 1, 10), E('motocarro', 0.8, 1, 10)],
      deco: [['prickly_pear', 4], ['skull_rock', 1], ['windmill', 0.6], ['church', 0.3], ['cactus', 1], ['tower', 0.3]], decoStep: 12,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.06), S('scogliera'),
          hills(R(42, 48), 1.6, 2),
          run(12), mark('gap1'),
          jump(20, 0.7, 1.6, { frac: 0.6, landLen: 12, landDrop: 0.8, updraft: 4 }),
          mark('chapel'), run(16), deco('church', 6),
          rocks(24, 3, 0.4),
          run(12), S('raffiche'), gust(22, -6),
          run(10), climb(4, 34),
          run(14), S('massi'), rockfall(20),
          run(10, 0.03), S('frena'), mark('dive1'),
          dive({ D0: 2.5 }),
          run(12), climb(6, 36),
          run(12),
          jump(22, 0.8, 1.6, { pad: 6, frac: 0.6, landLen: 14, landDrop: 1, updraft: 4 }),
          run(12), whoops(5, 0.4, 4),
          S('acrobazie'), trick(1.4, 30), turbo(),
          run(10, 0.03), mark('dive2'),
          dive({ D0: 3, Ht: 8 }),
          run(14), hills(R(32, 38), 1.5, 2),
          run(20)
        ];
      }
    },
    {
      id: 'hagar_qim', place: 'Ħaġar Qim', mapPos: { x: 66, y: 87 }, theme: 'temple',
      name: { it: 'Ħaġar Qim e Mnajdra', de: 'Ħaġar Qim und Mnajdra' },
      palette: { skyTop: '#7a2e1a', skyBottom: '#e0803e', sun: '#ffb36b', far: '#a4533a', mid: '#9e6a3f', ground: '#b37a45', groundTop: '#d9a066', rock: '#7a4f2c', sea: null },
      seed: 7759, difficulty: 7, topic: 'storia', grammar: 'imperfetto', sea: null,
      chase: { type: 'storm', delay: 2, speed: 9.5 }, wind: W(5, 5, 5, 0.2),
      briefing: {
        it: 'Più di cinquemila anni fa, gli antichi maltesi costruivano templi enormi con pietre giganti. Qui vivevano, pregavano e guardavano il mare. Oggi però arriva la tempesta di sabbia: il vento ti spinge da dietro e i salti diventano più lunghi. Corri più veloce della sabbia e attenzione al camion con l\'arpione!',
        de: 'Vor mehr als fünftausend Jahren bauten die alten Malteser riesige Tempel aus gigantischen Steinen. Hier lebten und beteten sie und schauten aufs Meer. Heute aber kommt der Sandsturm: Der Wind schiebt dich von hinten und die Sprünge werden länger. Fahr schneller als der Sand und pass auf den Laster mit der Harpune auf!'
      },
      recommended: { it: 'Velocità prima di tutto: la tempesta non aspetta. Freni forti contro l\'arpione!', de: 'Tempo vor allem: Der Sturm wartet nicht. Starke Bremsen gegen die Harpune!' },
      radioSrc: [
        { f: 0.02, it: 'La tempesta arriva da ovest! Corri, tesoro, corri!', de: 'Der Sturm kommt von Westen! Fahr, Schatz, fahr!' },
        { mark: 'temple1', it: 'Queste pietre erano già vecchie quando costruivano le piramidi d\'Egitto!', de: 'Diese Steine waren schon alt, als man die Pyramiden in Ägypten baute!' },
        { f: 0.4, it: 'Se l\'arpione ti prende, frena forte o salta: così la corda si rompe!', de: 'Wenn dich die Harpune erwischt, brems kräftig oder spring: So reißt das Seil!' },
        { mark: 'mnajdra', it: 'A Mnajdra, all\'equinozio, il sole entrava dritto nella porta del tempio.', de: 'In Mnajdra schien die Sonne zur Tagundnachtgleiche genau durch das Tempeltor.' },
        { f: 0.85, it: 'Non fermarti! La sabbia ti segue.', de: 'Halt nicht an! Der Sand folgt dir.' }
      ],
      enemySrc: [E('predone', 0.14, 3, 7), E('arpione', 0.38, 1, 12), E('kamikaze', 0.6, 2, 12), E('buggy', 0.8, 2, 10), E('scudiero', 0.5, 1, 10), E('catapulta', 0.9, 1, 10)],
      deco: [['prickly_pear', 3], ['skull_rock', 2], ['cactus', 2], ['temple', 0.6], ['windmill', 0.3], ['wreck', 0.3]], decoStep: 12,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.06), S('vento'),
          hills(R(42, 48), 1.8, 2),
          run(12), mark('temple1'), S('tempio'),
          temple(5, 0.35, 2),
          run(14), rocks(26, 4, 0.45),
          run(10),
          jump(22, 0.8, 1.4, { landLen: 12, landDrop: 1 }),
          run(12, 0.06), halfpipe(3.5, 28),
          run(10), mark('mnajdra'), S('discesa'),
          descent(6, 40),
          run(12), temple(4, 0.35, 2),
          run(10), S('acrobazie'), trick(1.5, 30), turbo(),
          run(10), whoops(6, 0.45, 4),
          climb(5, 34),
          run(12), gust(20, 7),
          mega(24, 1.6, 1.6, 7, { frac: 0.58 }),
          run(12), rocks(24, 3, 0.5),
          run(10), quarry(6, 24, { rocks: 0 }),
          run(8), turbo(),
          run(20)
        ];
      }
    },
    {
      id: 'birgu', place: 'Birgu', mapPos: { x: 91, y: 69 }, theme: 'harbour',
      name: { it: 'Birgu – Il Cavaliere Nero', de: 'Birgu – Der Schwarze Ritter' },
      palette: { skyTop: '#3a3766', skyBottom: '#f2935a', sun: '#ffc070', far: '#7d6a78', mid: '#a67c58', ground: '#b98c58', groundTop: '#e6c088', rock: '#7c5a3e', sea: '#24506e' },
      seed: 15031, difficulty: 7, topic: 'citta', grammar: 'futuro', sea: 2, chase: null, wind: W(-2.5, 3, 7, 0.3),
      bossSrc: 'boss_cavaliere',
      briefing: {
        it: 'Birgu è la città dei Cavalieri: da qui, nel 1565, hanno difeso Malta. Entrerai dalla porta della città, salirai sui bastioni e volerai sopra il porto delle galee. Nel cortile di Forte Sant\'Angelo ti aspetterà il Cavaliere Nero sulla sua moto corazzata. Caricherà con la lancia: tu salterai, lui passerà sotto. Poi toccherà a te!',
        de: 'Birgu ist die Stadt der Ritter: Von hier aus haben sie 1565 Malta verteidigt. Du wirst durch das Stadttor fahren, auf die Bastionen hinaufsteigen und über den Galeerenhafen fliegen. Im Hof von Fort St. Angelo wird der Schwarze Ritter auf seinem gepanzerten Motorrad auf dich warten. Er wird mit der Lanze angreifen: Du wirst springen, er wird unter dir durchfahren. Dann bist du dran!'
      },
      recommended: { it: 'Motore a scoppio, corazza e un\'arma vera. Senza stuffat sarà dura.', de: 'Verbrennungsmotor, Panzerung und eine richtige Waffe. Ohne Jackfruit-Eintopf wird es hart.' },
      radioSrc: [
        { f: 0.02, it: 'A Birgu troverai più storia che in tutti i miei libri. E più Corsari!', de: 'In Birgu wirst du mehr Geschichte finden als in all meinen Büchern. Und mehr Korsaren!' },
        { mark: 'bastion1', before: 26, it: 'Tra poco vedrai il bastione. Prenderai il turbo e salirai sul muro!', de: 'Gleich wirst du die Bastion sehen. Du wirst den Turbo nehmen und die Mauer hinauffahren!' },
        { mark: 'creek', before: 24, it: 'Volerai sopra il porto delle galee. Non guarderai giù, promesso?', de: 'Du wirst über den Galeerenhafen fliegen. Du wirst nicht nach unten schauen, versprochen?' },
        { mark: 'arena0', before: 28, it: 'Mangerai lo stuffat adesso o dopo? Io dico: adesso!', de: 'Wirst du den Jackfruit-Eintopf jetzt oder später essen? Ich sage: jetzt!' },
        { mark: 'arena0', before: -8, it: 'Il Cavaliere Nero! Quando abbasserà la lancia, salterai. Capito?', de: 'Der Schwarze Ritter! Wenn er die Lanze senkt, wirst du springen. Verstanden?' }
      ],
      enemySrc: [E('predone', 0.08, 2, 8), E('cecchino', 'bastion1', 2, 14), E('kamikaze', 0.36, 3, 12), E('buggy', 0.52, 2, 10), E('vespa', 0.2, 2, 5)],
      deco: [['balcony', 3], ['lamp', 2.5], ['luzzu', 2], ['church', 0.6], ['statue', 0.8], ['tower', 0.5], ['palm', 0.8]], decoStep: 10,
      build: function () {
        return [
          run(24, 0.04), S('porto'),
          bridge(10, 0.3),
          run(12), stairs(8, 0.3, 1.4),
          run(12, 0.03), mark('gate'), tunnel(16, 0, { clearance: 4.2, hill: 2, kind: 'wall', style: 'gate' }),
          S('bastioni'), mark('bastion1'), deco('tower', 28, 1.4),
          bastion(5, { pad: 6 }),
          run(12, 0.03), drop(3.5, { landLen: 14 }),
          run(12), pit(2),
          run(12), mark('creek'),
          mega(26, 2, 2, 8, { frac: 0.58, updraft: 3 }),
          run(12), wrecks(2),
          run(10), mark('angelo'), deco('tower', 30, 1.5),
          bastion(6, { pad: 7 }),
          run(10), S('acrobazie'), trick(1.5, 30), turbo(),
          run(14), S('boss'),
          arena(150, 3)
        ];
      }
    },
    {
      id: 'marsa', place: 'Marsa', mapPos: { x: 81, y: 69 }, theme: 'harbour',
      name: { it: 'Marsa – I cantieri dei Corsari', de: 'Marsa – Die Werften der Korsaren' },
      palette: { skyTop: '#2b2a3a', skyBottom: '#c9713c', sun: '#ff9d52', far: '#5a4a4c', mid: '#6e5645', ground: '#8a6a4c', groundTop: '#b48f66', rock: '#574436', sea: '#23404e' },
      seed: 16057, difficulty: 7, topic: 'veicolo', grammar: 'imperativo', sea: 2,
      chase: { type: 'raiders', delay: 3, speed: 8.6 }, wind: W(2, 3.5, 6, 0.4),
      briefing: {
        it: 'A Marsa c\'erano i cantieri navali; adesso i Corsari ci costruiscono i loro carri da guerra. Attraversa i moli, non scivolare sull\'olio e salta sopra il bacino dalla rampa della gru! Guardati dai cavalieri con la lancia e non fermarti mai: il convoglio ti insegue dall\'inizio alla fine.',
        de: 'In Marsa lagen früher die Werften; jetzt bauen die Korsaren dort ihre Kriegswagen. Überquere die Kais, rutsch nicht auf dem Öl aus und spring von der Kranrampe über das Hafenbecken! Nimm dich vor den Rittern mit der Lanze in Acht und bleib nie stehen: Der Konvoi verfolgt dich von Anfang bis Ende.'
      },
      recommended: { it: 'Gomme larghe per l\'olio, corazza per i cavalieri, turbo per il convoglio.', de: 'Breite Reifen für das Öl, Panzerung für die Ritter, Turbo für den Konvoi.' },
      radioSrc: [
        { f: 0.02, it: 'Non respirare troppo qui: l\'aria sa di benzina e ruggine!', de: 'Atme hier nicht zu tief ein: Die Luft riecht nach Benzin und Rost!' },
        { f: 0.2, it: 'Il convoglio è partito! Accelera e non voltarti!', de: 'Der Konvoi ist losgefahren! Gib Gas und dreh dich nicht um!' },
        { mark: 'crane', before: 24, it: 'Ecco la gru! Prendi il turbo, sali sulla rampa e vola sopra il bacino!', de: 'Da ist der Kran! Nimm den Turbo, fahr die Rampe hoch und flieg über das Hafenbecken!' },
        { f: 0.6, it: 'Un cavaliere con la lancia! Salta, frena, fai qualcosa!', de: 'Ein Ritter mit Lanze! Spring, brems, mach irgendwas!' },
        { f: 0.9, it: 'Esci dal porto e vieni a mangiare. E lavati le mani, sono nere!', de: 'Fahr aus dem Hafen raus und komm essen. Und wasch dir die Hände, sie sind schwarz!' }
      ],
      enemySrc: [E('buggy', 0.12, 2, 10), E('cavaliere', 0.3, 1, 10), E('arpione', 0.48, 1, 12), E('kamikaze', 0.64, 3, 12), E('cavaliere', 0.84, 2, 10), E('zattera', 0.4, 1, 10), E('scudiero', 0.92, 1, 10)],
      deco: [['wreck', 3], ['cart', 2], ['lamp', 2], ['luzzu', 1], ['skull_rock', 0.8], ['windmill', 0.3]], decoStep: 10,
      build: function () {
        return [
          run(24, 0.04), S('porto'),
          blocks(3, 0.5),
          run(12), oil(16, 0.6),
          run(10),
          jump(22, 0.8, 1.2, { landLen: 12, landDrop: 0.8 }),
          run(12), wrecks(3),
          run(10), rickety(14, 0.5),
          run(12), pit(3),
          run(10), S('lavori'), rampSolid(),
          run(10), mark('crane'),
          mega(26, 2.2, 2, 8, { landDrop: 2 }),
          run(14), whoops(6, 0.45, 4.2),
          S('acrobazie'), trick(1.6, 32, { pad: 5 }), turbo(),
          run(10), stairs(8, 0.3, 1.4),
          run(10), drop(4, { landLen: 14 }),
          run(12), spikepit(3.5),
          run(10), blocks(3, 0.5),
          oil(14, 0.6),
          run(10),
          jump(24, 0.9, 1.5, { pad: 7, frac: 0.6, landLen: 14, landDrop: 1 }),
          run(12), rickety(12, 0.4),
          run(20)
        ];
      }
    },
    {
      id: 'blue_grotto', place: 'Wied iż-Żurrieq', mapPos: { x: 73, y: 91 }, theme: 'cliffs',
      name: { it: 'Wied iż-Żurrieq e la Grotta Azzurra', de: 'Wied iż-Żurrieq und die Blaue Grotte' },
      palette: { skyTop: '#1e7fd0', skyBottom: '#bfe6ff', sun: '#ffffff', far: '#7fb0c8', mid: '#c49b63', ground: '#c39456', groundTop: '#ead1a0', rock: '#93704a', sea: '#0f6fb3' },
      seed: 6643, difficulty: 8, topic: 'mare', grammar: 'riflessivi', sea: 6, chase: null, wind: W(-4, 3.5, 6, 0.2),
      briefing: {
        it: 'Da Wied iż-Żurrieq partono le barche per la Grotta Azzurra. Qui la gente si sveglia presto e si tuffa nel mare blu. Oggi ti tuffi anche tu, ma con la bici: due volte la scogliera scende di trenta metri! Non ti distrarre, non ti fermare sull\'arco di roccia e preparati al grande salto sopra la grotta.',
        de: 'Von Wied iż-Żurrieq fahren die Boote zur Blauen Grotte. Hier stehen die Leute früh auf und springen ins blaue Meer. Heute springst du auch, aber mit dem Rad: Zweimal fällt die Klippe dreißig Meter ab! Lass dich nicht ablenken, halt nicht auf dem Felsbogen an und mach dich bereit für den großen Sprung über die Grotte.'
      },
      recommended: { it: 'Sospensioni lunghe per i tuffi, freni forti prima delle scogliere.', de: 'Lange Federwege für die Klippensprünge, starke Bremsen vor den Klippen.' },
      radioSrc: [
        { f: 0.02, it: 'Mi sono svegliata alle cinque per vederti correre!', de: 'Ich bin um fünf aufgewacht, um dich fahren zu sehen!' },
        { mark: 'arch', it: 'Non ti fermare sull\'arco di roccia: è vecchio!', de: 'Halt nicht auf dem Felsbogen an: Er ist alt!' },
        { mark: 'dive1', before: 18, it: 'Qui ci si tuffa! Rallenta, lasciati cadere e raddrizza la bici in aria.', de: 'Hier springt man! Werd langsamer, lass dich fallen und richte das Rad in der Luft gerade.' },
        { mark: 'boostjump', before: 22, it: 'Sotto di te c\'è la Grotta Azzurra. Se cadi, ti asciughi al sole… ma senza bici!', de: 'Unter dir liegt die Blaue Grotte. Wenn du fällst, trocknest du dich in der Sonne … aber ohne Rad!' },
        { f: 0.9, it: 'Mi sono preparata una ftira e a te ho tenuto lo stuffat. Sbrigati!', de: 'Ich habe mir eine Ftira gemacht und dir den Jackfruit-Eintopf aufgehoben. Beeil dich!' }
      ],
      enemySrc: [E('gabbiano', 0.1, 3, 8), E('cecchino', 0.3, 1, 10), E('predone', 0.5, 3, 7), E('gabbiano', 0.7, 3, 8), E('cecchino', 0.88, 2, 14), E('zattera', 0.4, 1, 10), E('vespa', 0.6, 2, 5)],
      deco: [['prickly_pear', 3], ['luzzu', 2], ['skull_rock', 1], ['palm', 1], ['cactus', 1], ['tower', 0.4], ['lamp', 0.6]], decoStep: 12,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.06), S('curva'),
          climb(5, 40),
          run(12), descent(2, 24),
          run(8, 0.03), mark('arch'),
          bridge(12, -0.5, { kind: 'rock', th: 1.6, over: 'sea' }),
          run(14), S('balneazione'),
          rocks(26, 3, 0.45),
          run(10),
          jump(22, 0.8, 1.6, { landLen: 12, landDrop: 1, updraft: 4 }),
          run(14, 0.06), whoops(6, 0.45, 4.2),
          halfpipe(3.5, 28),
          run(10, 0.03), S('frena'), mark('dive1'),
          dive({ D0: 3 }),
          run(12), climb(6, 34),
          run(10), mark('boostjump'),
          mega(26, 2.2, 2.5, 8, { frac: 0.58, updraft: 4 }),
          run(12), S('acrobazie'), trick(1.6, 32), turbo(),
          run(10), S('massi'), rockfall(22),
          hills(R(36, 42), 2, 2),
          run(10, 0.03), mark('dive2'),
          dive({ D0: 3.5, Ht: 8 }),
          run(12), oil(12, 0.5),
          run(20)
        ];
      }
    },
    {
      id: 'marsaxlokk', place: 'Marsaxlokk', mapPos: { x: 89, y: 82 }, theme: 'harbour',
      name: { it: 'Marsaxlokk – Il mercato del pesce', de: 'Marsaxlokk – Der Fischmarkt' },
      palette: { skyTop: '#2f9bd8', skyBottom: '#f9e0b0', sun: '#fff6d0', far: '#9cc2d0', mid: '#d8b880', ground: '#cfa86d', groundTop: '#f2dcaa', rock: '#a07c4c', sea: '#1f86b8' },
      seed: 5531, difficulty: 8, topic: 'cibo', grammar: 'preposizioni', sea: 1.4, chase: null, wind: W(3, 4, 6, 0.3),
      briefing: {
        it: 'Marsaxlokk è un villaggio di pescatori nel sud di Malta. La domenica c\'è il mercato del pesce sul porto, ma oggi tra le bancarelle ci sono i buggy dei Corsari. Salta da un molo all\'altro, sopra le barche colorate, e dalla grande rampa vola fino all\'altra parte del porto. Attenzione all\'olio davanti alle casse di pesce!',
        de: 'Marsaxlokk ist ein Fischerdorf im Süden von Malta. Sonntags gibt es am Hafen den Fischmarkt, aber heute stehen zwischen den Ständen die Buggys der Korsaren. Spring von einem Steg zum anderen, über die bunten Boote hinweg, und flieg von der großen Rampe bis auf die andere Seite des Hafens. Vorsicht vor dem Öl vor den Fischkisten!'
      },
      recommended: { it: 'Tanta potenza e freni precisi: i moli sono corti e i salti sono tanti.', de: 'Viel Kraft und präzise Bremsen: Die Stege sind kurz und die Sprünge zahlreich.' },
      radioSrc: [
        { f: 0.02, it: 'Niente pesce per me, grazie: nel mio stuffat c\'è solo jackfruit. Ma prendimi dei capperi!', de: 'Kein Fisch für mich, danke: In meinem Eintopf ist nur Jackfruit. Aber bring mir Kapern mit!' },
        { f: 0.2, it: 'Le barche colorate si chiamano luzzu. L\'occhio sulla barca protegge i pescatori.', de: 'Die bunten Boote heißen Luzzu. Das Auge auf dem Boot beschützt die Fischer.' },
        { mark: 'oil', it: 'Attenzione all\'olio vicino alle bancarelle! Si scivola.', de: 'Vorsicht vor dem Öl bei den Marktständen! Da rutscht man.' },
        { mark: 'basin', before: 24, it: 'Dalla rampa in fondo al molo voli fino alla chiesa. Tieni il gas!', de: 'Von der Rampe am Ende des Stegs fliegst du bis zur Kirche. Bleib auf dem Gas!' },
        { f: 0.82, it: 'Salta da un molo all\'altro: non è il momento di fare il bagno!', de: 'Spring von Steg zu Steg: Jetzt ist nicht die Zeit zum Baden!' }
      ],
      enemySrc: [E('buggy', 0.1, 2, 10), E('kamikaze', 0.27, 3, 12), E('arpione', 0.44, 1, 12), E('predone', 0.6, 4, 6), E('buggy', 0.78, 2, 10), E('kamikaze', 0.92, 2, 12), E('motocarro', 0.35, 2, 8), E('zattera', 0.7, 1, 10)],
      deco: [['luzzu', 4], ['palm', 1.5], ['cart', 2], ['lamp', 2], ['church', 0.5], ['balcony', 1]], decoStep: 10,
      build: function () {
        var hopJ = { landLen: 10, landDrop: 0.3 };
        return [
          run(26, 0.04), S('mercato'), deco('church', 12),
          hills(30, 0.6, 1),
          run(10, 0.04), rickety(8, 0.2),
          run(10, 0.04), blocks(3, 0.5),
          jump(22, 0.8, 0.4, hopJ),
          run(8, 0.04), jump(22, 0.8, 0.4, hopJ),
          run(10, 0.04), mark('oil'), S('sdrucciolevole'),
          oil(16, 0.6),
          run(8), pit(2),
          run(10), rickety(12, 0.4),
          run(10), whoops(6, 0.4, 4),
          run(8, 0.04), mark('basin'),
          mega(26, 2.2, 0.8, 8, { landDrop: 1 }),
          run(12), blocks(3, 0.55),
          run(8), S('acrobazie'), trick(1.6, 32, { a: 12 }), turbo(),
          run(8),
          jump(24, 0.9, 0.5, { pad: 7, frac: 0.6, landLen: 12, landDrop: 0.4 }),
          run(10), wrecks(2),
          run(8), bridge(10, 0.3),
          run(8), jump(22, 0.8, 0.4, { frac: 0.64, landLen: 10, landDrop: 0.3 }),
          run(10), oil(14, 0.5),
          pit(3),
          run(10), rickety(12, 0.4),
          run(10), jump(24, 0.9, 0.5, { landLen: 10, landDrop: 0.4 }),
          run(22, 0.04)
        ];
      }
    },
    {
      id: 'delimara', place: 'Delimara', mapPos: { x: 94, y: 87 }, theme: 'cliffs',
      name: { it: 'Delimara – Il faro e la piscina di San Pietro', de: 'Delimara – Der Leuchtturm und St. Peter\'s Pool' },
      palette: { skyTop: '#2a86c4', skyBottom: '#eef3d8', sun: '#fffbe6', far: '#a8c4c8', mid: '#d6c9a0', ground: '#d9c79a', groundTop: '#f6ecc8', rock: '#a8966c', sea: '#1aa0b4' },
      seed: 19013, difficulty: 8, topic: 'mare', grammar: 'condizionale', sea: 5, chase: null, wind: W(-5, 5, 5, 0.3),
      briefing: {
        it: 'Delimara è una lingua di roccia bianca tra due mari. Al tuo posto io andrei piano: il vento potrebbe buttarti giù dalla scogliera. Passeresti nel vecchio forte, scenderesti nella cava e ti tufferesti verso la piscina di San Pietro. Alla fine ci sarebbe il faro… e un salto che non consiglierei a nessuno.',
        de: 'Delimara ist eine Zunge aus weißem Fels zwischen zwei Meeren. An deiner Stelle würde ich langsam fahren: Der Wind könnte dich von der Klippe werfen. Du würdest durch das alte Fort fahren, in den Steinbruch hinabsteigen und dich Richtung St. Peter\'s Pool stürzen. Am Ende käme der Leuchtturm … und ein Sprung, den ich niemandem empfehlen würde.'
      },
      recommended: { it: 'Servirebbe tutto: potenza, sospensioni lunghe e una corazza seria.', de: 'Man bräuchte alles: Kraft, lange Federwege und eine ordentliche Panzerung.' },
      radioSrc: [
        { f: 0.02, it: 'Con questo vento non uscirei neanche per comprare il pane!', de: 'Bei diesem Wind würde ich nicht mal zum Brotkaufen rausgehen!' },
        { mark: 'fort', before: 20, it: 'Nel forte è buio. Al tuo posto terrei le ruote per terra.', de: 'Im Fort ist es dunkel. An deiner Stelle würde ich die Räder am Boden lassen.' },
        { mark: 'quarry', before: 16, it: 'Potresti scendere nella cava un po\' più piano? Grazie, tesoro.', de: 'Könntest du etwas langsamer in den Steinbruch hinunterfahren? Danke, Schatz.' },
        { mark: 'pool', before: 20, it: 'Mi piacerebbe fare il bagno alla piscina di San Pietro. Tu però atterra sulla roccia!', de: 'Ich würde gern im St. Peter\'s Pool baden. Du aber landest bitte auf dem Felsen!' },
        { mark: 'faro', before: 24, it: 'Ecco il faro! Vorrei chiudere gli occhi, ma guardo lo stesso. Vola!', de: 'Da ist der Leuchtturm! Ich würde gern die Augen schließen, aber ich schaue trotzdem hin. Flieg!' }
      ],
      enemySrc: [E('gabbiano', 0.1, 3, 8), E('cavaliere', 0.25, 1, 10), E('cecchino', 0.42, 2, 14), E('arpione', 0.6, 2, 14), E('buggy', 0.75, 2, 10), E('cavaliere', 0.9, 2, 10), E('catapulta', 0.5, 1, 10), E('scudiero', 0.66, 1, 10)],
      deco: [['prickly_pear', 3], ['skull_rock', 2], ['cactus', 1.5], ['tower', 0.4], ['luzzu', 1], ['windmill', 0.4]], decoStep: 12,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.06), S('raffiche'),
          hills(R(40, 46), 2, 2),
          run(10), gust(22, -7),
          run(10),
          jump(24, 0.9, 1.6, { landLen: 12, landDrop: 1, updraft: 4 }),
          run(14, 0.04), S('galleria'), mark('fort'),
          tunnel(40, 2, { clearance: 3.6, style: 'fort', kind: 'wall' }),
          run(10), rocks(26, 4, 0.5),
          run(10), S('cava'), mark('quarry'),
          quarry(8, 30, { rocks: 3, rockH: 0.45 }),
          run(10), S('acrobazie'), trick(1.7, 32), turbo(),
          run(10, 0.03), S('scogliera'), run(10, 0.03), S('frena'), mark('pool'),
          dive({ D0: 3 }),
          run(12), climb(6, 34),
          run(10), whoops(7, 0.5, 4.2),
          spikepit(3.5),
          run(10), mark('faro'), deco('tower', 4, 1.5),
          mega(26, 2.2, 2.5, 8, { updraft: 4 }),
          run(12), S('massi'), rockfall(22),
          halfpipe(3.5, 28),
          run(20)
        ];
      }
    },
    {
      id: 'hal_far', place: 'Ħal Far', mapPos: { x: 82, y: 90 }, theme: 'storm',
      name: { it: 'Ħal Far – La Strega della Tempesta', de: 'Ħal Far – Die Sturmhexe' },
      palette: { skyTop: '#23222c', skyBottom: '#9a6a3c', sun: '#e0b070', far: '#4a4446', mid: '#6a5540', ground: '#8a6c4a', groundTop: '#b39468', rock: '#584634', sea: null },
      seed: 20011, difficulty: 8, topic: 'azione', grammar: 'congiuntivo', sea: null, chase: null, wind: W(-3, 8, 4, 0.6),
      bossSrc: 'boss_tempesta',
      briefing: {
        it: 'Ħal Far è un vecchio campo d\'aviazione in mezzo al nulla. Sulla pista ci sono ancora le rampe: credo che siano le più grandi dell\'isola. Il vento cambia direzione ogni momento, quindi è meglio che tu guardi la sabbia prima di saltare. In fondo alla pista vola la Strega della Tempesta con il suo aliante: bisogna che tu la faccia scendere!',
        de: 'Ħal Far ist ein alter Flugplatz mitten im Nirgendwo. Auf der Piste stehen noch die Rampen: Ich glaube, es sind die größten der Insel. Der Wind dreht jeden Moment, also schaust du besser auf den Sand, bevor du springst. Am Ende der Piste fliegt die Sturmhexe mit ihrem Segler: Du musst sie herunterholen!'
      },
      recommended: { it: 'Un\'arma che spara lontano, corazza piena e due pentole di stuffat.', de: 'Eine Waffe mit Reichweite, volle Panzerung und zwei Töpfe Jackfruit-Eintopf.' },
      radioSrc: [
        { f: 0.02, it: 'Spero che tu abbia fatto il pieno: qui non c\'è niente per chilometri.', de: 'Ich hoffe, du hast vollgetankt: Hier gibt es kilometerweit nichts.' },
        { mark: 'mega1', before: 24, it: 'Penso che questa rampa sia abbastanza grande. O troppo. Vai!', de: 'Ich denke, diese Rampe ist groß genug. Oder zu groß. Los!' },
        { f: 0.42, it: 'Sembra che il vento giri di nuovo. Aspetta la raffica giusta!', de: 'Es scheint, dass der Wind wieder dreht. Warte auf die richtige Böe!' },
        { mark: 'mega2', before: 26, it: 'Bisogna che tu prenda tutta la pista: questo è il salto più lungo di Malta!', de: 'Du musst die ganze Piste nehmen: Das ist der längste Sprung von Malta!' },
        { mark: 'arena0', before: -8, it: 'La Strega! Credo che abbia paura delle tue risposte. Schiva le bombe e rispondi!', de: 'Die Hexe! Ich glaube, sie hat Angst vor deinen Antworten. Weich den Bomben aus und antworte!' }
      ],
      enemySrc: [E('predone', 0.08, 4, 6), E('buggy', 0.22, 2, 10), E('gabbiano', 0.36, 3, 8), E('arpione', 0.5, 2, 14), E('kamikaze', 0.62, 3, 12), E('vespa', 0.5, 2, 5)],
      deco: [['wreck', 4], ['skull_rock', 2], ['cactus', 1.5], ['windmill', 0.6], ['lamp', 0.8], ['cart', 0.8]], decoStep: 11,
      build: function () {
        return [
          run(24, 0.04), S('pista'), boostpad(6),
          run(10), wrecks(2),
          run(10), mark('mega1'),
          mega(26, 2.2, 1.5, 8, { landDrop: 2 }),
          run(12), gust(24, 8),
          S('acrobazie'), trick(1.7, 32, { pad: 6 }), turbo(),
          run(10), pit(3),
          run(10), S('raffiche'), gust(22, -8),
          run(10), wrecks(3),
          run(10), mark('mega2'),
          mega(28, 3, 2, 9, { wMax: 30, landDrop: 2.5 }),
          run(14), trick(1.8, 34, { dip: 1.5 }),
          run(10), oil(14, 0.5),
          run(14), S('boss'),
          arena(180, 3)
        ];
      }
    },
    // ======================================================== CHAPTER III — GOZO E IL GRANDE ASSEDIO
    {
      id: 'cirkewwa', place: 'Ċirkewwa', mapPos: { x: 43, y: 43 }, theme: 'coast',
      name: { it: 'Ċirkewwa – Il salto del traghetto', de: 'Ċirkewwa – Der Fährensprung' },
      palette: { skyTop: '#2f7fc0', skyBottom: '#fbd7a0', sun: '#fff3c8', far: '#8fb0c0', mid: '#c9a474', ground: '#c59a60', groundTop: '#ecd09c', rock: '#93724a', sea: '#1b78a8' },
      seed: 21017, difficulty: 9, topic: 'viaggio', grammar: 'futuro', sea: 2.5, chase: null, wind: W(-4.5, 4, 6, 0.2),
      briefing: {
        it: 'A Ċirkewwa finisce Malta: da qui partono i traghetti per Gozo. Peccato che il traghetto sia già partito! Non aspetterai il prossimo: prenderai la rampa del molo, volerai sopra l\'acqua e atterrerai sul ponte della nave. Poi salterai di nuovo, dall\'altra parte. I Corsari controlleranno il porto, quindi non sarà una gita tranquilla.',
        de: 'In Ċirkewwa endet Malta: Von hier fahren die Fähren nach Gozo. Schade, dass die Fähre schon abgelegt hat! Du wirst nicht auf die nächste warten: Du wirst die Rampe am Kai nehmen, über das Wasser fliegen und auf dem Deck des Schiffes landen. Dann wirst du noch einmal springen, auf die andere Seite. Die Korsaren werden den Hafen bewachen, also wird es kein gemütlicher Ausflug.'
      },
      recommended: { it: 'Turbo pieno per il traghetto e sospensioni che reggono un atterraggio sul ferro.', de: 'Voller Turbo für die Fähre und eine Federung, die eine Landung auf Stahl aushält.' },
      radioSrc: [
        { f: 0.02, it: 'Il traghetto partirà senza di te, lo so già. Dovrai volare!', de: 'Die Fähre wird ohne dich ablegen, das weiß ich jetzt schon. Du wirst fliegen müssen!' },
        { f: 0.25, it: 'Il Fruttivendolo di Sliema ha i fichi d\'India di Gozo. I più dolci, te lo prometto!', de: 'Der Obsthändler in Sliema hat Kaktusfeigen aus Gozo. Die süßesten, das verspreche ich dir!', es: 'La frutería de Sliema tiene higos chumbos de Gozo. ¡Los más dulces, te lo prometo!' },
        { mark: 'ferry', before: 28, it: 'Ecco il molo! Prenderai il turbo e atterrerai sul traghetto. Niente paura!', de: 'Da ist der Kai! Du wirst den Turbo nehmen und auf der Fähre landen. Keine Angst!' },
        { mark: 'ferry', before: -40, it: 'Sei a bordo! Il biglietto lo pagherai un\'altra volta. Adesso salta giù!', de: 'Du bist an Bord! Das Ticket wirst du ein andermal bezahlen. Jetzt spring runter!' },
        { f: 0.9, it: 'Tra poco vedrai Comino e, dietro, Gozo. Sarà bellissimo.', de: 'Gleich wirst du Comino sehen und dahinter Gozo. Es wird wunderschön sein.' }
      ],
      enemySrc: [E('predone', 0.08, 4, 6), E('buggy', 0.2, 2, 10), E('cecchino', 0.34, 2, 14), E('arpione', 0.46, 2, 14), E('gabbiano', 0.72, 3, 8), E('cavaliere', 0.88, 2, 10), E('zattera', 0.27, 1, 10), E('vespa', 0.6, 3, 5)],
      deco: [['luzzu', 3], ['lamp', 2], ['palm', 1.5], ['prickly_pear', 2], ['cart', 1], ['tower', 0.4], ['wreck', 0.8]], decoStep: 11,
      build: function () {
        return [
          run(24), S('traghetto'),
          hills(40, 2, 2),
          run(10),
          jump(24, 0.9, 1, { landLen: 12, landDrop: 0.8 }),
          run(12), rocks(26, 4, 0.55),
          run(10), pit(2),
          run(10), whoops(7, 0.5, 4.4),
          run(10), S('acrobazie'), trick(1.8, 34), turbo(),
          run(10), climb(5, 30),
          run(10), drop(4.5, { landLen: 14 }),
          run(12), wrecks(2),
          run(10), mark('ferry'), S('porto'),
          mega(28, 3, 3, 9, { wMax: 30, landLen: 10, landDrop: 0, updraft: 4 }),
          bridge(26, 0, { kind: 'block', th: 1.3, deck: 'ferry', over: 'sea' }),
          jump(24, 1, 1.5, { pad: 8, frac: 0.6, landLen: 14, landDrop: 1 }),
          run(12), hills(40, 2.2, 3),
          run(10),
          jump(26, 1, 1.6, { frac: 0.64, landLen: 12, landDrop: 1 }),
          run(10), S('massi'), rockfall(22),
          halfpipe(4, 30),
          run(10), S('torre'), bastion(5, { pad: 7 }),
          run(12, 0.03), drop(4, { landLen: 14 }),
          run(8), turbo(),
          run(20)
        ];
      }
    },
    {
      id: 'comino', place: 'Comino', mapPos: { x: 41, y: 37 }, theme: 'coast',
      name: { it: 'Comino – La Laguna Blu', de: 'Comino – Die Blaue Lagune' },
      palette: { skyTop: '#2a9be6', skyBottom: '#d4f4ff', sun: '#ffffff', far: '#9ad1d6', mid: '#c9a46b', ground: '#c7a06a', groundTop: '#ecd6a6', rock: '#94764e', sea: '#19c2c9' },
      seed: 14411, difficulty: 9, topic: 'emozioni', grammar: 'imperativo', sea: 2, chase: null, wind: W(-3.5, 3.5, 6, 0.3),
      briefing: {
        it: 'Comino è un\'isola piccolissima tra Malta e Gozo, con pochissimi abitanti. L\'acqua della Laguna Blu è turchese e trasparente. Non avere paura: prendi velocità, salta da uno scoglio all\'altro e lanciati sul muro della Torre di Santa Maria! Guardati dai gabbiani meccanici: qui arrivano a stormi. E divertiti, mi raccomando!',
        de: 'Comino ist eine winzige Insel zwischen Malta und Gozo mit ganz wenigen Einwohnern. Das Wasser der Blauen Lagune ist türkis und klar. Hab keine Angst: Nimm Schwung, spring von einem Felsen zum nächsten und wirf dich auf die Mauer des Santa-Maria-Turms! Nimm dich vor den mechanischen Möwen in Acht: Hier kommen sie in Schwärmen. Und hab Spaß, ich bitte dich!'
      },
      recommended: { it: 'Il turbo è indispensabile per saltare da un\'isola all\'altra.', de: 'Der Turbo ist unverzichtbar, um von Insel zu Insel zu springen.' },
      radioSrc: [
        { f: 0.02, it: 'Che acqua turchese! Non avere paura e salta!', de: 'Was für ein türkises Wasser! Hab keine Angst und spring!' },
        { f: 0.18, it: 'A Comino non ci sono macchine, solo sentieri, scogli e gabbiani di ferro.', de: 'Auf Comino gibt es keine Autos, nur Pfade, Felsen und Möwen aus Eisen.' },
        { mark: 'tower', before: 26, it: 'La Torre di Santa Maria guarda il mare dal 1618. Sali sul muro e saluta il cecchino!', de: 'Der Santa-Maria-Turm bewacht das Meer seit 1618. Fahr die Mauer hoch und grüß den Scharfschützen!' },
        { mark: 'lagoon', before: 24, it: 'La Laguna Blu! Respira, rilassati, accelera e vola!', de: 'Die Blaue Lagune! Atme, entspann dich, gib Gas und flieg!' },
        { f: 0.9, it: 'Sono così orgogliosa di te! Non dirlo a nessuno, però.', de: 'Ich bin so stolz auf dich! Sag es aber niemandem.' }
      ],
      enemySrc: [E('gabbiano', 0.1, 4, 7), E('cecchino', 'tower', 2, 14), E('gabbiano', 0.42, 3, 8), E('kamikaze', 0.58, 3, 12), E('cavaliere', 0.74, 2, 10), E('gabbiano', 0.9, 4, 7), E('catapulta', 0.3, 1, 10), E('motocarro', 0.66, 1, 10)],
      deco: [['prickly_pear', 2], ['skull_rock', 1.5], ['luzzu', 2], ['palm', 0.8], ['cactus', 1], ['tower', 0.2]], decoStep: 12,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(22), S('balneazione'),
          jump(22, 0.8, 0.6, { frac: 0.64, landLen: 12, landDrop: 0.4 }),
          run(10),
          jump(22, 0.8, 0.6, { pad: 6, frac: 0.6, landLen: 12, landDrop: 0.4 }),
          run(12), rocks(28, 4, 0.6),
          climb(4, 28),
          run(12, 0.04), mark('tower'), S('torre'), deco('tower', 28, 1.4),
          bastion(5, { pad: 7 }),
          run(12, 0.03), drop(4, { landLen: 16, landDrop: 1.2 }),
          run(10),
          jump(24, 0.9, 0.8, { frac: 0.64, landLen: 12, landDrop: 0.6 }),
          run(8, 0.06), whoops(8, 0.5, 4),
          run(6, 0.04), mark('lagoon'),
          mega(26, 2.4, 1.5, 8, { landDrop: 1, updraft: 4 }),
          run(10), halfpipe(3.5, 28),
          rocks(26, 4, 0.65),
          run(8, 0.04),
          jump(26, 1, 1, { frac: 0.64, landLen: 12, landDrop: 0.8 }),
          run(10), S('acrobazie'), trick(1.8, 34), turbo(),
          run(8, 0.04),
          jump(22, 0.9, 2, { pad: 8, frac: 0.6, landLen: 16, landDrop: 1 }),
          run(10), hills(R(42, 48), 2.4, 3),
          run(8, 0.04),
          jump(26, 1, 1.2, { frac: 0.64, landLen: 12, landDrop: 0.8 }),
          run(10), whoops(6, 0.5, 4),
          run(8, 0.04),
          jump(22, 0.9, 0.8, { pad: 8, frac: 0.6, landLen: 16, landDrop: 0.8 }),
          run(22)
        ];
      }
    },
    {
      id: 'chambray', place: 'Mġarr (Gozo)', mapPos: { x: 31, y: 29 }, theme: 'harbour',
      name: { it: 'Gozo – Mġarr e Forte Chambray', de: 'Gozo – Mġarr und Fort Chambray' },
      palette: { skyTop: '#3a8ad0', skyBottom: '#fde2b0', sun: '#fff5d0', far: '#a0b8c0', mid: '#cba873', ground: '#c9a062', groundTop: '#f0d6a2', rock: '#96764c', sea: '#2286b4' },
      seed: 23029, difficulty: 9, topic: 'direzioni', grammar: 'pronomi', sea: 2, chase: null, wind: W(-3, 4, 6, 0.3),
      briefing: {
        it: 'Benvenuto a Gozo! Il porto di Mġarr lo vedi subito, e sopra il porto c\'è Forte Chambray: i Cavalieri lo hanno costruito, i Corsari se lo sono preso. Devi attraversarlo: i bastioni li scali con il turbo, la galleria la passi a testa bassa e dalle mura ti butti giù verso il mare. I cavalieri con la lancia ti aspettano dentro: evitali o abbattili!',
        de: 'Willkommen auf Gozo! Den Hafen von Mġarr siehst du sofort, und über dem Hafen liegt Fort Chambray: Die Ritter haben es gebaut, die Korsaren haben es sich genommen. Du musst hindurch: Die Bastionen erklimmst du mit dem Turbo, den Tunnel durchfährst du mit gesenktem Kopf und von den Mauern stürzt du dich hinunter zum Meer. Die Ritter mit der Lanze warten drinnen auf dich: Weich ihnen aus oder leg sie um!'
      },
      recommended: { it: 'Potenza per i bastioni e un\'arma contro i cavalieri: ti servirà.', de: 'Kraft für die Bastionen und eine Waffe gegen die Ritter: Du wirst sie brauchen.' },
      radioSrc: [
        { f: 0.01, it: 'Siamo a Gozo! Scendi dalla rampa e segui la strada: te la indico io.', de: 'Wir sind auf Gozo! Fahr die Rampe hinunter und folge der Straße: Ich zeige sie dir.' },
        { mark: 'fort', before: 26, it: 'Il forte lo vedi? Il muro prendilo veloce, con il turbo!', de: 'Siehst du das Fort? Nimm die Mauer schnell, mit dem Turbo!' },
        { mark: 'gallery', before: 18, it: 'La galleria è stretta. I kamikaze? Lasciali passare… o saltali prima di entrare!', de: 'Der Tunnel ist eng. Die Kamikaze? Lass sie vorbei … oder spring vor der Einfahrt über sie!' },
        { mark: 'dive', before: 20, it: 'Dalle mura al mare: il salto te lo ricorderai per sempre. Frena prima!', de: 'Von den Mauern zum Meer: An den Sprung wirst du dich ewig erinnern. Brems vorher!' },
        { f: 0.9, it: 'Lo stuffat te l\'ho già messo da parte. Vieni a prenderlo!', de: 'Den Jackfruit-Eintopf habe ich dir schon zur Seite gestellt. Komm ihn holen!' }
      ],
      enemySrc: [E('cavaliere', 0.1, 2, 10), E('cecchino', 'fort', 2, 14), E('buggy', 0.36, 3, 9), E('kamikaze', 'gallery', 3, 14), E('arpione', 0.6, 2, 14), E('cavaliere', 0.84, 3, 9), E('zattera', 0.25, 2, 9), E('scudiero', 0.72, 1, 10)],
      deco: [['luzzu', 2], ['balcony', 2], ['lamp', 2], ['prickly_pear', 2], ['church', 0.6], ['tower', 0.5], ['palm', 1]], decoStep: 10,
      build: function () {
        return [
          run(16, 0.0), S('benvenuti_gozo'),
          bridge(4, 0, { dy: -0.5, over: 'sea' }),
          run(16, 0.04), S('salita'),
          climb(6, 40),
          run(10), wrecks(2),
          run(10), S('bastioni'), mark('fort'), deco('tower', 30, 1.4),
          bastion(6, { pad: 7 }),
          run(12, 0.03), jump(24, 1, 1.5, { frac: 0.6, landLen: 14, landDrop: 1, over: 'chasm' }),
          run(14, 0.03), S('galleria'), mark('gallery'),
          tunnel(30, 1.5, { clearance: 3.8, kind: 'wall', style: 'fort' }),
          run(10), pit(3),
          run(10), stairs(10, -0.3, 1.4),
          run(8), S('acrobazie'), trick(1.8, 34), turbo(),
          run(10), bastion(5, { pad: 6 }),
          run(14, 0.03), S('frena'), mark('dive'),
          dive({ D0: 3 }),
          run(12), rocks(28, 4, 0.6),
          run(10),
          mega(26, 2.4, 2, 8, { landDrop: 2 }),
          run(12), whoops(7, 0.5, 4.4),
          climb(5, 30),
          run(10), drop(5, { landLen: 16, landDrop: 1.5 }),
          run(8), turbo(),
          run(22)
        ];
      }
    },
    {
      id: 'ramla', place: 'Ramla (Gozo)', mapPos: { x: 30, y: 14 }, theme: 'coast',
      name: { it: 'Gozo – Ramla, la sabbia rossa', de: 'Gozo – Ramla, der rote Sand' },
      palette: { skyTop: '#2c78b8', skyBottom: '#ffc890', sun: '#ffe9b0', far: '#b08a6a', mid: '#c9774a', ground: '#c46a3c', groundTop: '#eda070', rock: '#8a4a2c', sea: '#1c86a8' },
      seed: 24007, difficulty: 9, topic: 'tempo', grammar: 'comparativi', sea: 3, chase: null, wind: W(-4.5, 4.5, 6, 0.2),
      briefing: {
        it: 'Ramla è la spiaggia più bella di Gozo e la sua sabbia è più rossa del tramonto. Sopra la baia c\'è la grotta di Calipso: secondo la leggenda, la ninfa ha tenuto Ulisse qui per sette anni. Tu resterai molto meno! Le dune sono più alte di quelle di Golden Bay, la grotta è più buia delle catacombe e il salto sopra la baia è il più lungo che tu abbia mai fatto.',
        de: 'Ramla ist der schönste Strand von Gozo und sein Sand ist röter als der Sonnenuntergang. Über der Bucht liegt die Kalypso-Höhle: Der Legende nach hat die Nymphe Odysseus hier sieben Jahre lang festgehalten. Du wirst viel kürzer bleiben! Die Dünen sind höher als die der Golden Bay, die Höhle ist dunkler als die Katakomben und der Sprung über die Bucht ist der längste, den du je gemacht hast.'
      },
      recommended: { it: 'Gomme larghe per la sabbia e il turbo più grosso che trovi.', de: 'Breite Reifen für den Sand und den dicksten Turbo, den du findest.' },
      radioSrc: [
        { f: 0.02, it: 'Questa sabbia è rossa come il sugo del mio stuffat. Quasi.', de: 'Dieser Sand ist so rot wie die Soße von meinem Jackfruit-Eintopf. Fast.' },
        { mark: 'cave', before: 20, it: 'La grotta di Calipso è più stretta di quanto pensi. Giù la testa!', de: 'Die Kalypso-Höhle ist enger, als du denkst. Kopf runter!' },
        { mark: 'dive', before: 20, it: 'Dalla grotta alla spiaggia c\'è il tuffo più alto di Gozo. Frena, poi vola!', de: 'Von der Höhle zum Strand kommt der höchste Klippensprung von Gozo. Brems, dann flieg!' },
        { mark: 'bay', before: 24, it: 'La baia è più larga del porto di Marsaxlokk. Turbo, gas e niente paura!', de: 'Die Bucht ist breiter als der Hafen von Marsaxlokk. Turbo, Gas und keine Angst!' },
        { f: 0.9, it: 'Sei più veloce del vento e più testardo di me. Bravo!', de: 'Du bist schneller als der Wind und sturer als ich. Bravo!' }
      ],
      enemySrc: [E('gabbiano', 0.1, 4, 7), E('predone', 0.26, 4, 6), E('cecchino', 0.44, 2, 14), E('buggy', 0.6, 3, 9), E('arpione', 0.76, 2, 14), E('cavaliere', 0.9, 2, 10), E('motocarro', 0.35, 2, 8), E('vespa', 0.68, 3, 5)],
      deco: [['palm', 3], ['prickly_pear', 2.5], ['cactus', 1.5], ['skull_rock', 1], ['luzzu', 1], ['statue', 0.3]], decoStep: 12,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), S('spiaggia'),
          hills(R(56, 62), 2.8, 2),
          run(10), halfpipe(4, 30),
          climb(6, 40),
          run(14, 0.03), S('galleria'), mark('cave'),
          tunnel(36, 2, { clearance: 3.6, style: 'cave' }),
          run(10), S('massi'), rockfall(20),
          run(10, 0.03), S('frena'), mark('dive'),
          dive({ D0: 3 }),
          run(12), hills(R(52, 58), 2.6, 3),
          run(10), mark('bay'),
          mega(26, 2.4, 1.5, 8, { landDrop: 2, updraft: 4 }),
          run(12), rocks(28, 4, 0.6),
          run(8), S('acrobazie'), trick(1.8, 34, { dip: 1.5 }), turbo(),
          run(10), whoops(7, 0.55, 4.4),
          run(8),
          jump(24, 1, 1.4, { frac: 0.64, landLen: 12, landDrop: 1 }),
          run(10), climb(5, 30),
          spikepit(4),
          run(10), descent(5, 36),
          run(10),
          jump(24, 1, 1.5, { pad: 8, frac: 0.6, landLen: 16, landDrop: 1 }),
          run(22)
        ];
      }
    },
    {
      id: 'ggantija', place: 'Xagħra (Gozo)', mapPos: { x: 25, y: 19 }, theme: 'temple',
      name: { it: 'Gozo – Ġgantija, il Gigante', de: 'Gozo – Ġgantija, der Riese' },
      palette: { skyTop: '#5a2a3a', skyBottom: '#f09048', sun: '#ffc070', far: '#96583e', mid: '#a8703f', ground: '#b8803f', groundTop: '#e0a868', rock: '#74482a', sea: null },
      seed: 25013, difficulty: 9, topic: 'storia', grammar: 'imperfetto', sea: null, chase: null, wind: W(-3, 4, 6, 0.3),
      bossSrc: 'boss_gigante',
      briefing: {
        it: 'Ġgantija è più antica di Stonehenge. La gente di Gozo raccontava che una gigantessa portava le pietre sulla testa mentre teneva il suo bambino in braccio. Era una leggenda… finché non è arrivato il Gigante dei Corsari, che spinge una pietra del tempio grande come una casa. Mentre rotolava verso di te, tu che cosa facevi? Saltavi, spero!',
        de: 'Ġgantija ist älter als Stonehenge. Die Leute auf Gozo erzählten, dass eine Riesin die Steine auf dem Kopf trug, während sie ihr Kind im Arm hielt. Es war eine Legende … bis der Riese der Korsaren kam, der einen Tempelstein so groß wie ein Haus vor sich herschiebt. Während er auf dich zurollte, was hast du da gemacht? Du bist gesprungen, hoffe ich!'
      },
      recommended: { it: 'Tanta aria sotto le ruote: controllo in volo, turbo e una corazza pesante.', de: 'Viel Luft unter den Rädern: Kontrolle im Flug, Turbo und eine schwere Panzerung.' },
      radioSrc: [
        { f: 0.02, it: 'Da bambina credevo ai giganti. Poi ho smesso. Poi ho visto questo qui!', de: 'Als Kind glaubte ich an Riesen. Dann hörte ich damit auf. Dann habe ich den hier gesehen!' },
        { mark: 'temple1', it: 'Queste pietre pesavano cinquanta tonnellate e le spostavano senza ruote!', de: 'Diese Steine wogen fünfzig Tonnen und man bewegte sie ohne Räder!' },
        { mark: 'quarry', before: 16, it: 'Qui tagliavano le pietre del tempio. Mentre scendi, guarda in alto: cadono ancora!', de: 'Hier schnitt man die Steine für den Tempel. Schau beim Hinunterfahren nach oben: Es fallen immer noch welche!' },
        { mark: 'arena0', before: 28, it: 'Una volta i giganti mangiavano fave e miele. Tu mangia lo stuffat, che è meglio!', de: 'Früher aßen die Riesen Bohnen und Honig. Iss du lieber meinen Jackfruit-Eintopf, der ist besser!' },
        { mark: 'arena0', before: -8, it: 'Il Gigante! Quando la pietra rotola, salta dalla rampa. Poi colpiscilo alle spalle!', de: 'Der Riese! Wenn der Stein rollt, spring von der Rampe. Dann triff ihn von hinten!' }
      ],
      enemySrc: [E('predone', 0.08, 4, 6), E('cavaliere', 0.22, 2, 10), E('kamikaze', 0.36, 4, 11), E('cecchino', 0.5, 2, 14), E('buggy', 0.62, 3, 9), E('scudiero', 0.3, 1, 10), E('catapulta', 0.44, 1, 10)],
      deco: [['prickly_pear', 3], ['skull_rock', 2], ['cactus', 2], ['temple', 0.8], ['windmill', 0.4], ['cart', 0.6]], decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.06), S('tempio'),
          hills(R(40, 46), 2, 2),
          run(10), mark('temple1'),
          temple(5, 0.4, 3),
          run(10), rocks(28, 4, 0.6),
          run(8),
          jump(26, 1, 1.5, { frac: 0.64, landLen: 12, landDrop: 1 }),
          run(10), S('acrobazie'), trick(1.8, 34), turbo(),
          run(10), temple(4, 0.4, 2),
          run(10), S('cava'), mark('quarry'),
          quarry(8, 28, { rocks: 3, rockH: 0.5 }),
          run(10),
          mega(26, 2.4, 2, 8, { landDrop: 2 }),
          run(10), whoops(7, 0.5, 4.4),
          trick(2, 34, { dip: 1.5, pad: 6 }),
          run(14), S('boss'),
          arena(160, 3)
        ];
      }
    },
    {
      id: 'marsalforn', place: 'Marsalforn (Gozo)', mapPos: { x: 20, y: 10 }, theme: 'coast',
      name: { it: 'Gozo – Le saline di Marsalforn', de: 'Gozo – Die Salzpfannen von Marsalforn' },
      palette: { skyTop: '#3a90c8', skyBottom: '#f3eedc', sun: '#ffffff', far: '#a9c0c4', mid: '#d8c9a4', ground: '#d6c49c', groundTop: '#f8f0d8', rock: '#a59470', sea: '#2a9ab0' },
      seed: 26003, difficulty: 10, topic: 'cibo', grammar: 'congiuntivo', sea: 1.2, chase: null, wind: W(-5.5, 5, 5, 0.2),
      briefing: {
        it: 'Sulla costa di Marsalforn ci sono centinaia di saline scavate nella roccia: da trecento anni le famiglie di Gozo vi raccolgono il sale. Credo che sia il posto più scivoloso dell\'isola. Bisogna che tu salti da una vasca all\'altra senza frenare sulla salamoia. Spero che il vento non ti porti via: qui soffia più forte che altrove. E penso che i Corsari vogliano il sale tutto per loro!',
        de: 'An der Küste von Marsalforn gibt es Hunderte in den Fels gehauene Salzpfannen: Seit dreihundert Jahren ernten die Familien von Gozo dort das Salz. Ich glaube, es ist der rutschigste Ort der Insel. Du musst von einem Becken zum nächsten springen, ohne auf der Sole zu bremsen. Ich hoffe, der Wind trägt dich nicht davon: Hier weht er stärker als anderswo. Und ich denke, die Korsaren wollen das Salz ganz für sich!'
      },
      recommended: { it: 'Gomme chiodate per la salamoia e nervi d\'acciaio per il vento contrario.', de: 'Spikereifen für die Sole und Nerven aus Stahl für den Gegenwind.' },
      radioSrc: [
        { f: 0.02, it: 'Voglio che tu mi porti un sacchetto di sale di Gozo. Per lo stuffat!', de: 'Ich möchte, dass du mir ein Säckchen Salz aus Gozo mitbringst. Für den Jackfruit-Eintopf!' },
        { f: 0.2, it: 'Mi sembra che tu vada troppo forte sulla salamoia. Non frenare adesso!', de: 'Mir scheint, du fährst zu schnell über die Sole. Brems jetzt nicht!' },
        { mark: 'gust', before: 14, it: 'Temo che arrivi una raffica contraria. Tieniti basso sulla bici!', de: 'Ich fürchte, es kommt eine Böe von vorn. Duck dich tief aufs Rad!' },
        { mark: 'big', before: 24, it: 'È il salto più lungo sulle saline. Bisogna che tu prenda tutto il turbo!', de: 'Das ist der weiteste Sprung über die Salzpfannen. Du musst den ganzen Turbo nehmen!' },
        { f: 0.9, it: 'Non credo che i Corsari ti prendano più. Ma non fermarti lo stesso!', de: 'Ich glaube nicht, dass die Korsaren dich noch kriegen. Aber halt trotzdem nicht an!' }
      ],
      enemySrc: [E('buggy', 0.08, 3, 9), E('gabbiano', 0.2, 4, 7), E('arpione', 0.34, 2, 14), E('kamikaze', 0.48, 4, 11), E('cavaliere', 0.62, 3, 9), E('cecchino', 0.76, 2, 14), E('predone', 0.9, 5, 5), E('scudiero', 0.42, 1, 10), E('zattera', 0.55, 2, 9)],
      deco: [['skull_rock', 2], ['prickly_pear', 2], ['luzzu', 1.5], ['cart', 1.5], ['windmill', 0.6], ['lamp', 0.8]], decoStep: 12,
      build: function () {
        var hopJ = { frac: 0.64, landLen: 10, landDrop: 0.3 };
        return [
          run(24, 0.04), S('saline'), whoops(10, 0.35, 3),
          run(8), spikepit(4),
          run(8), S('sdrucciolevole'), oil(18, 0.5),
          run(8), jump(24, 1, 0.5, hopJ),
          run(8), jump(24, 1, 0.5, hopJ),
          run(8), rickety(12, 0.4),
          run(8), whoops(8, 0.5, 4.2),
          S('acrobazie'), trick(1.9, 34, { a: 12 }), turbo(),
          run(8), S('raffiche'), mark('gust'), gust(22, -9),
          run(8), mark('big'),
          mega(26, 2.6, 1, 9, { landDrop: 1, updraft: 5 }),
          run(10), oil(16, 0.5),
          pit(3),
          run(8), rocks(28, 4, 0.65),
          run(8),
          jump(24, 1, 0.6, { pad: 8, frac: 0.6, landLen: 12, landDrop: 0.4 }),
          run(8), rickety(14, 0.5),
          run(8), spikepit(4),
          whoops(8, 0.5, 4.2),
          run(8), trick(2, 36, { dip: 1.5, a: 12 }),
          run(8), jump(26, 1, 0.6, { frac: 0.66, landLen: 10, landDrop: 0.4 }),
          run(8), oil(14, 0.5),
          jump(24, 1, 0.5, { pad: 8, frac: 0.6, landLen: 12, landDrop: 0.4 }),
          run(22)
        ];
      }
    },
    {
      id: 'victoria', place: 'Victoria (Gozo)', mapPos: { x: 20, y: 21 }, theme: 'city',
      name: { it: 'Gozo – Victoria e la Cittadella', de: 'Gozo – Victoria und die Zitadelle' },
      palette: { skyTop: '#5a9be0', skyBottom: '#f9e3b9', sun: '#fff4cf', far: '#a9b4b8', mid: '#c4a272', ground: '#c79c5e', groundTop: '#efd4a0', rock: '#98744a', sea: null },
      seed: 12281, difficulty: 10, topic: 'numeri', grammar: 'condizionale', sea: null, chase: null, wind: W(-3, 4, 6, 0.3),
      briefing: {
        it: 'Victoria è il cuore di Gozo e sopra la città c\'è la Cittadella. Da Mġarr sono sei chilometri; con i Corsari sulla strada sembrerebbero sessanta. Ti consiglierei di prendere i bastioni con tutto il turbo: sono alti sette metri. Dalla cima potresti vedere tutta l\'isola… se avessi tempo. Poi dovresti buttarti giù dalle mura: venti metri, forse trenta. Io non lo farei, ma tu sì!',
        de: 'Victoria ist das Herz von Gozo und über der Stadt liegt die Zitadelle. Von Mġarr sind es sechs Kilometer; mit den Korsaren auf der Straße würden sie einem wie sechzig vorkommen. Ich würde dir raten, die Bastionen mit vollem Turbo zu nehmen: Sie sind sieben Meter hoch. Von oben könntest du die ganze Insel sehen … wenn du Zeit hättest. Dann müsstest du dich von den Mauern stürzen: zwanzig Meter, vielleicht dreißig. Ich würde das nicht tun, du aber schon!'
      },
      recommended: { it: 'Il motore più forte che hai: i bastioni della Cittadella sono alti sette metri.', de: 'Dein stärkster Motor: Die Bastionen der Zitadelle sind sieben Meter hoch.' },
      radioSrc: [
        { f: 0.02, it: 'Mancano sei chilometri. Vorrei una ftira di Gozo… e tu?', de: 'Noch sechs Kilometer. Ich hätte gern eine Ftira aus Gozo … und du?' },
        { f: 0.2, it: 'Al mercato pagherei due euro e cinquanta per un jackfruit. Dal Fruttivendolo te lo guadagni con le parole!', de: 'Auf dem Markt würde ich zwei Euro fünfzig für eine Jackfrucht bezahlen. Beim Obsthändler verdienst du sie dir mit Wörtern!', es: 'En el mercado pagaría dos euros cincuenta por un jackfruit. ¡En la frutería te lo ganas con palabras!' },
        { mark: 'citadel', before: 26, it: 'Ecco la Cittadella! Dovresti prendere il muro a tutta velocità.', de: 'Da ist die Zitadelle! Du solltest die Mauer mit vollem Tempo nehmen.' },
        { mark: 'dive', before: 20, it: 'Potresti frenare un po\' prima delle mura? Sarebbe gentile verso il mio cuore.', de: 'Könntest du vor den Mauern ein bisschen bremsen? Das wäre nett zu meinem Herzen.' },
        { f: 0.9, it: 'Dalla Cittadella si vedrebbe tutta l\'isola. Un giorno ci torneremo con calma!', de: 'Von der Zitadelle aus würde man die ganze Insel sehen. Eines Tages kommen wir in Ruhe wieder!' }
      ],
      enemySrc: [E('cecchino', 0.1, 2, 14), E('cavaliere', 0.22, 3, 9), E('predone', 0.36, 5, 5), E('buggy', 0.5, 3, 9), E('cecchino', 'citadel', 3, 12), E('arpione', 0.72, 2, 14), E('kamikaze', 0.86, 4, 11), E('vespa', 0.3, 3, 5), E('catapulta', 0.62, 1, 10)],
      deco: [['balcony', 3], ['church', 1], ['lamp', 2], ['prickly_pear', 2], ['windmill', 0.5], ['statue', 0.5], ['palm', 0.8]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(22, 0.04), S('victoria'),
          climb(6, 40),
          hills(R(52, 58), 2.2, 2, 3),
          run(10), pit(2),
          run(10), climb(5, 30),
          run(8), whoops(6, 0.45, 4),
          run(8, 0.04),
          jump(24, 1, 1.5, { frac: 0.64, landLen: 12, landDrop: 1 }),
          run(10), mark('citadel'), S('cittadella'),
          stairs(10, 0.3, 1.5),
          tunnel(28, 0, { clearance: 4, kind: 'wall', style: 'gate', hill: 2 }),
          deco('tower', 30, 1.5),
          bastion(7, { pad: 8 }),
          run(12, 0.03), deco('church', 4, 1.3),
          rickety(10, 0.3, { over: 'chasm' }),
          run(8), stairs(8, -0.3, 1.4),
          run(8, 0.03), S('frena'), mark('dive'),
          dive({ D0: 3, over: 'chasm' }),
          run(12), rocks(26, 4, 0.6),
          run(8, 0.04),
          mega(26, 2.6, 2, 9, { landDrop: 2, over: 'chasm' }),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(8), S('bastioni'), bastion(6, { pad: 8 }),
          run(12, 0.03), drop(5, { landLen: 16, landDrop: 1.5, over: 'chasm' }),
          run(10), whoops(6, 0.4, 4),
          halfpipe(3.5, 28),
          run(20)
        ];
      }
    },
    {
      id: 'xlendi', place: 'Xlendi (Gozo)', mapPos: { x: 13, y: 27 }, theme: 'cliffs',
      name: { it: 'Gozo – Xlendi, la baia tra le scogliere', de: 'Gozo – Xlendi, die Bucht zwischen den Klippen' },
      palette: { skyTop: '#1c5a8a', skyBottom: '#ffb070', sun: '#ffd890', far: '#55788a', mid: '#a8845a', ground: '#b98e58', groundTop: '#e2bc84', rock: '#7c5e3e', sea: '#156a8c' },
      seed: 28001, difficulty: 10, topic: 'emozioni', grammar: 'condizionale', sea: 6, chase: null, wind: W(-5, 4.5, 5, 0.2),
      briefing: {
        it: 'Xlendi è una baia stretta tra due scogliere altissime, quasi un fiordo. Un tempo le monache scendevano al mare da una grotta segreta, la grotta di Carolina. Passeresti di lì anche tu? Dovresti: è l\'unica strada. Poi ci sarebbero due tuffi dalla scogliera, la torre di guardia e il salto sopra la baia. Avrei paura al tuo posto. Tu invece saresti capace di ridere!',
        de: 'Xlendi ist eine schmale Bucht zwischen zwei riesigen Klippen, fast ein Fjord. Früher stiegen die Nonnen durch eine geheime Höhle zum Meer hinab, die Carolina-Höhle. Würdest du auch dort entlangfahren? Du müsstest: Es ist der einzige Weg. Dann kämen zwei Klippensprünge, der Wachturm und der Sprung über die Bucht. Ich hätte an deiner Stelle Angst. Du dagegen wärst imstande zu lachen!'
      },
      recommended: { it: 'Tutto al massimo. E due pentole di stuffat non sarebbero una cattiva idea.', de: 'Alles auf Maximum. Und zwei Töpfe Jackfruit-Eintopf wären keine schlechte Idee.' },
      radioSrc: [
        { f: 0.02, it: 'Sarei più tranquilla se tu andassi a pescare. Ma va bene, corri!', de: 'Ich wäre ruhiger, wenn du angeln gingest. Aber gut, fahr!' },
        { mark: 'cave', before: 20, it: 'La grotta di Carolina! Le monache ci passavano a piedi. Tu abbasseresti la testa?', de: 'Die Carolina-Höhle! Die Nonnen gingen zu Fuß hindurch. Würdest du bitte den Kopf einziehen?' },
        { mark: 'dive1', before: 20, it: 'Che vertigine! Al tuo posto frenerei, salterei e pregherei. In quest\'ordine.', de: 'Mir wird schwindelig! An deiner Stelle würde ich bremsen, springen und beten. In dieser Reihenfolge.' },
        { mark: 'bay', before: 26, it: 'Da qui la baia sembra piccola. Non lo è! Servirebbe tutto il turbo che hai.', de: 'Von hier sieht die Bucht klein aus. Ist sie nicht! Du bräuchtest den ganzen Turbo, den du hast.' },
        { mark: 'dive2', before: 20, it: 'Un ultimo tuffo e poi ti preparerei volentieri una cena da re.', de: 'Ein letzter Klippensprung und dann würde ich dir gern ein königliches Abendessen kochen.' }
      ],
      enemySrc: [E('gabbiano', 0.08, 5, 6), E('cecchino', 0.22, 3, 12), E('cavaliere', 0.36, 3, 9), E('arpione', 0.5, 3, 12), E('buggy', 0.64, 3, 9), E('gabbiano', 0.78, 4, 7), E('kamikaze', 0.9, 4, 11), E('motocarro', 0.42, 2, 8), E('catapulta', 0.58, 1, 10)],
      deco: [['prickly_pear', 3], ['skull_rock', 2], ['luzzu', 1.5], ['cactus', 1], ['tower', 0.3], ['palm', 0.6]], decoStep: 12,
      build: function () {
        return [
          run(24, 0.06), S('curva'),
          descent(4, 30),
          run(10), rocks(28, 4, 0.6),
          run(8, 0.04),
          jump(26, 1, 1.8, { frac: 0.64, landLen: 12, landDrop: 1, updraft: 4 }),
          run(14, 0.03), S('galleria'), mark('cave'),
          tunnel(44, 2.5, { clearance: 3.6, style: 'cave', fall: 1 }),
          run(10), S('massi'), rockfall(22),
          run(8, 0.03), S('frena'), mark('dive1'),
          dive({ D0: 3 }),
          run(12), climb(7, 40),
          run(10), mark('tower'), S('torre'), deco('tower', 28, 1.4),
          bastion(5, { pad: 7 }),
          run(12, 0.03), jump(24, 1, 2, { frac: 0.6, landLen: 14, landDrop: 1 }),
          run(10), whoops(8, 0.55, 4.4),
          run(8, 0.04), mark('bay'),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(12), S('acrobazie'), trick(2, 36),
          run(8), pit(3),
          run(8), climb(6, 34),
          run(8, 0.03), mark('dive2'),
          dive({ D0: 4, Ht: 9, maxTotal: 44 }),
          run(12), halfpipe(3.5, 28),
          run(20)
        ];
      }
    },
    {
      id: 'dwejra', place: 'Dwejra (Gozo)', mapPos: { x: 7, y: 19 }, theme: 'storm',
      name: { it: 'Gozo – Dwejra, dove c\'era la Finestra Azzurra', de: 'Gozo – Dwejra, wo das Azurfenster stand' },
      palette: { skyTop: '#2a2d38', skyBottom: '#7d6a5a', sun: '#c9b79a', far: '#4b4e57', mid: '#6b5a48', ground: '#8b7154', groundTop: '#ad9271', rock: '#5a4a3a', sea: '#2f5560' },
      seed: 13399, difficulty: 10, topic: 'mare', grammar: 'pronomi', sea: 5,
      chase: { type: 'storm', delay: 2, speed: 12.4 }, wind: W(7, 7, 4, 0.4),
      briefing: {
        it: 'Qui c\'era la Finestra Azzurra, un arco di roccia sul mare. Nel 2017 una tempesta l\'ha distrutta. Oggi la tempesta torna: la senti? Ti spinge da dietro e ti allunga i salti, ma se ti raggiunge ti inghiotte. Non lasciarla avvicinare! Il Mare Interno lo attraversi in galleria, lo Scoglio del Fungo lo sorvoli con il turbo. I Corsari? Li porta via il vento.',
        de: 'Hier stand das Azurfenster, ein Felsbogen über dem Meer. 2017 hat ein Sturm es zerstört. Heute kommt der Sturm zurück: Hörst du ihn? Er schiebt dich von hinten und verlängert deine Sprünge, aber wenn er dich einholt, verschluckt er dich. Lass ihn nicht näherkommen! Das Binnenmeer durchquerst du im Tunnel, den Pilzfelsen überfliegst du mit dem Turbo. Die Korsaren? Die trägt der Wind davon.'
      },
      recommended: { it: 'Turbo e corazza: la tempesta e le rocce non perdonano.', de: 'Turbo und Panzerung: Sturm und Felsen verzeihen nichts.' },
      radioSrc: [
        { f: 0.02, it: 'Che tempesta! Il vento soffia a cento chilometri all\'ora e ti spinge!', de: 'Was für ein Sturm! Der Wind weht mit hundert Kilometern pro Stunde und schiebt dich an!' },
        { mark: 'window', it: 'La Finestra Azzurra? È caduta nel 2017. La ricordo bene: l\'ho vista da bambina.', de: 'Das Azurfenster? Es ist 2017 eingestürzt. Ich erinnere mich gut daran: Ich habe es als Kind gesehen.' },
        { mark: 'inland', before: 22, it: 'Il Mare Interno è collegato al mare aperto da una galleria. Attraversala e non saltare!', de: 'Das Binnenmeer ist durch einen Tunnel mit dem offenen Meer verbunden. Fahr hindurch und spring nicht!' },
        { mark: 'fungus', before: 26, it: 'Lo Scoglio del Fungo! I Cavalieri lo sorvegliavano giorno e notte. Tu sorvolalo!', de: 'Der Pilzfelsen! Die Ritter bewachten ihn Tag und Nacht. Du überfliegst ihn einfach!' },
        { f: 0.9, it: 'La tempesta ti segue ancora: non lasciarla vincere proprio adesso!', de: 'Der Sturm verfolgt dich immer noch: Lass ihn nicht ausgerechnet jetzt gewinnen!' }
      ],
      enemySrc: [E('predone', 0.1, 5, 5), E('gabbiano', 0.24, 4, 7), E('arpione', 0.4, 3, 12), E('cavaliere', 0.56, 3, 9), E('buggy', 0.72, 4, 8), E('kamikaze', 0.88, 4, 11), E('scudiero', 0.32, 2, 9), E('catapulta', 0.64, 1, 10), E('zattera', 0.8, 1, 10)],
      deco: [['skull_rock', 3], ['prickly_pear', 1.5], ['tower', 0.4], ['wreck', 0.6], ['cactus', 1], ['luzzu', 0.6]], decoStep: 12,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.06), S('vento'),
          hills(R(42, 48), 2.2, 2),
          rocks(28, 4, 0.6),
          run(10),
          jump(26, 1, 1.6, { frac: 0.64, landLen: 12, landDrop: 1 }),
          run(12), mark('window'), climb(5, 30),
          run(10, 0.04), S('scogliera'), drop(5, { landLen: 16, landDrop: 1.5, updraft: 5 }),
          run(10), S('raffiche'), gust(24, 10),
          run(8), whoops(6, 0.4, 4.4),
          run(14, 0.03), S('galleria'), mark('inland'),
          tunnel(40, 2, { clearance: 3.6, style: 'cave' }),
          run(10),
          jump(24, 1, 2, { pad: 8, frac: 0.6, landLen: 16, landDrop: 1.5 }),
          run(12), rocks(30, 4, 0.6),
          run(8), halfpipe(3, 30),
          run(10, 0.04), bridge(12, -0.6, { kind: 'rock', th: 1.8, over: 'sea' }),
          run(10), climb(4, 26),
          run(8, 0.04), mark('fungus'),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(12), oil(16, 0.8),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), S('massi'), rockfall(22),
          climb(4, 26),
          run(8, 0.03), S('frena'),
          dive({ D0: 3, fast: 1.3 }),
          run(20)
        ];
      }
    },
    {
      id: 'grand_harbour', place: 'Grand Harbour', mapPos: { x: 86, y: 65 }, theme: 'night',
      name: { it: 'Il Grand Harbour – Il Grande Assedio', de: 'Der Grand Harbour – Die Große Belagerung' },
      palette: { skyTop: '#0a0820', skyBottom: '#3a1f4d', sun: '#ffd6a0', far: '#2a2040', mid: '#40304f', ground: '#6a5a5f', groundTop: '#a08a7a', rock: '#4a3d45', sea: '#14284a' },
      seed: 15527, difficulty: 10, topic: 'azione', grammar: 'congiuntivo', sea: 2, chase: null, wind: W(-4, 6, 5, 0.5),
      bossSrc: 'boss_corsaro',
      briefing: {
        it: 'È la notte della festa e i fuochi d\'artificio illuminano il Grand Harbour. Nel 1565 i Cavalieri hanno resistito qui al Grande Assedio; stanotte tocca a te. I Corsari vogliono che tu ti arrenda, ma Nonna Carmela pensa che nessuno sia più forte di te. Attraversa le Tre Città, scala Forte Sant\'Angelo e arriva al molo grande: lì ti aspetta il Gran Corsaro con il suo convoglio da guerra. È ora che Malta torni libera!',
        de: 'Es ist die Festnacht und das Feuerwerk erleuchtet den Grand Harbour. 1565 haben die Ritter hier der Großen Belagerung standgehalten; heute Nacht bist du dran. Die Korsaren wollen, dass du aufgibst, aber Nonna Carmela glaubt, dass niemand stärker ist als du. Durchquere die Drei Städte, erklimme Fort St. Angelo und fahr bis zur großen Mole: Dort wartet der Große Korsar mit seinem Kriegskonvoi auf dich. Es wird Zeit, dass Malta wieder frei wird!'
      },
      recommended: { it: 'Il mezzo migliore che hai: turbo, corazza, arma potenziata e tutto lo stuffat.', de: 'Dein bestes Gefährt: Turbo, Panzerung, aufgerüstete Waffe und Nonnas ganzer Jackfruit-Eintopf.' },
      radioSrc: [
        { f: 0.02, it: 'È la notte della festa! Spero che tu abbia il serbatoio pieno e la pancia anche.', de: 'Es ist die Festnacht! Ich hoffe, dass dein Tank voll ist und dein Bauch auch.' },
        { f: 0.18, it: 'I Corsari sono dappertutto! Bisogna che tu non ti fermi mai.', de: 'Die Korsaren sind überall! Du darfst auf keinen Fall stehen bleiben.' },
        { mark: 'angelo', before: 26, it: 'Ecco Forte Sant\'Angelo! Credo che il muro sia alto, ma tu sei più testardo.', de: 'Da ist Fort St. Angelo! Ich glaube, die Mauer ist hoch, aber du bist sturer.' },
        { mark: 'arena0', before: 30, it: 'Ti ho lasciato l\'ultima pentola. Voglio che tu la mangi tutta, capito?', de: 'Ich habe dir den letzten Topf hingestellt. Ich will, dass du ihn ganz aufisst, verstanden?' },
        { mark: 'arena0', before: -8, it: 'Il Gran Corsaro! Che tu vinca o no, sei il mio eroe. Ma vinci, per favore!', de: 'Der Große Korsar! Ob du gewinnst oder nicht, du bist mein Held. Aber gewinn bitte!' }
      ],
      enemySrc: [E('predone', 0.06, 5, 5), E('buggy', 0.16, 4, 8), E('cecchino', 0.28, 3, 12), E('arpione', 0.38, 3, 12), E('cavaliere', 'angelo', 4, 8), E('kamikaze', 0.58, 5, 10), E('gabbiano', 0.66, 5, 6), E('zattera', 0.3, 1, 9), E('vespa', 0.5, 4, 5), E('scudiero', 0.62, 1, 10)],
      deco: [['lamp', 3], ['luzzu', 2], ['balcony', 2], ['wreck', 1], ['church', 0.6], ['tower', 0.5], ['statue', 0.4]], decoStep: 10,
      build: function () {
        return [
          run(24), S('senso_unico'),
          rickety(14, 0.4),
          run(10),
          mega(26, 2.6, 1.5, 9, { landDrop: 1.5 }),
          run(12), S('lavori'), wrecks(3),
          run(8), stairs(10, 0.3, 1.4),
          run(10, 0.04), deco('tower', 4, 1.2),
          drop(4.5, { landLen: 16, landDrop: 1.5 }),
          run(10, 0.06), whoops(8, 0.45, 4.6),
          pit(3),
          run(10), mark('angelo'), S('bastioni'), deco('tower', 32, 1.5),
          bastion(7, { pad: 8 }),
          run(12, 0.03), jump(26, 1, 2, { frac: 0.64, landLen: 14, landDrop: 1.2 }),
          run(14, 0.03), S('galleria'),
          tunnel(30, 1.5, { clearance: 3.8, kind: 'wall', style: 'fort' }),
          run(8), oil(16, 0.8),
          rocks(28, 4, 0.6),
          S('acrobazie'), trick(2, 36, { pad: 7 }),
          run(8), wrecks(2),
          S('esplosione'),
          mega(28, 3, 2, 9, { wMax: 30, landDrop: 2 }),
          run(14), S('boss'),
          arena(200, 4)
        ];
      }
    }
  ];

  var CHAPTERS = [
    { id: 'nord', n: 1, name: { it: 'Malta del Nord', de: 'Maltas Norden' }, levels: [] },
    { id: 'sud', n: 2, name: { it: 'Il Sud Bruciato', de: 'Der verbrannte Süden' }, levels: [] },
    { id: 'gozo', n: 3, name: { it: 'Gozo e il Grande Assedio', de: 'Gozo und die Große Belagerung' }, levels: [] }
  ];
  var BY_ID = {};
  LIST.forEach(function (d, i) {
    var ch = CHAPTERS[Math.min(CHAPTERS.length - 1, Math.floor(i / 10))];
    d.n = i + 1; d.kind = 'level'; d.chapter = ch.id; d.chapterIndex = ch.n - 1;
    ch.levels.push(d.id);
    BY_ID[d.id] = d;
    defineLazy(d);
  });

  // ------------------------------------------------------------------ WORLD 2 "Malta di Sotto" (underground Malta)
  // After the Gran Corsaro the quay of the Grand Harbour caves in and the bike falls into the tunnels under
  // the island. 15 more levels in 3 chapters (n 31..45, a boss on every 5th), unlocked by grand_harbour.
  // RB.levels.list / chapters stay the 30 levels of world 1; world 2 lives in RB.levels.world2 / chapters2.
  // Physics are the same as above: the cave ceiling of the themes 'mine' / 'cave' / 'hypogeum' is drawn
  // only (render.js); real low roofs are the usual tunnel() solids.
  var PAL_MINE = { skyTop: '#07060a', skyBottom: '#211812', sun: '#ffcf7a', far: '#2a221c', mid: '#3c3026', ground: '#5c4838', groundTop: '#8e7154', rock: '#40332a', sea: null };
  var PAL_CAVE = { skyTop: '#03080d', skyBottom: '#0f2530', sun: '#9ff3ff', far: '#16303c', mid: '#21414c', ground: '#4b5b5c', groundTop: '#7d908b', rock: '#2f3d41', sea: null };
  var PAL_HYPO = { skyTop: '#0a0406', skyBottom: '#2c1110', sun: '#ff7a3a', far: '#3a1b15', mid: '#50261b', ground: '#8a5a3c', groundTop: '#c48c5c', rock: '#5c3121', sea: null };
  function pal(base, o) { var p = {}, k; for (k in base) p[k] = base[k]; if (o) for (k in o) p[k] = o[k]; return p; }
  var DECO_MINE = [['mine_lamp', 3], ['timber', 2.5], ['minecart', 1.2], ['stalagmite', 1], ['bones', 0.4]];
  var DECO_CAVE = [['stalagmite', 3], ['crystal', 2], ['fungus', 2.5], ['bones', 1], ['mine_lamp', 0.6]];
  var DECO_HYPO = [['spiral_stone', 2.5], ['fungus', 1.5], ['crystal', 1], ['stalagmite', 1.5], ['bones', 1], ['temple', 0.5]];
  var UNDER_WIND = W(0.5, 0.6, 9, 0);
  var LIST2 = [
    // ================================================================ Capitolo IV · Le Gallerie della Guerra
    {
      id: 'lascaris', place: 'Valletta – Lascaris', mapPos: { x: 84, y: 60 }, theme: 'mine',
      name: { it: 'Valletta – Le Lascaris War Rooms', de: 'Valletta – Die Lascaris War Rooms', es: 'Valletta – Las Lascaris War Rooms' },
      palette: pal(PAL_MINE), seed: 31011, difficulty: 10, topic: 'sottoterra', grammar: 'passato_prossimo', sea: null, chase: null, wind: UNDER_WIND,
      briefing: {
        it: 'Il molo è crollato e sei caduto sotto Valletta! Qui, nella guerra, hanno scavato le Lascaris War Rooms: stanze segrete nella roccia, con mappe giganti e telefoni. Ġużè ha trovato la tua frequenza: ti ha sentito cadere e ha già acceso la radio. Le gallerie sono buie, ma il tuo faro funziona. Qualcuno ha lasciato la ruggine dappertutto… e brilla.',
        de: 'Die Mole ist eingestürzt und du bist unter Valletta gefallen! Hier hat man im Krieg die Lascaris War Rooms gegraben: geheime Räume im Fels, mit riesigen Karten und Telefonen. Ġużè hat deine Frequenz gefunden: Er hat dich fallen hören und hat schon das Funkgerät eingeschaltet. Die Tunnel sind dunkel, aber dein Scheinwerfer funktioniert. Jemand hat überall Rost hinterlassen … und er leuchtet.',
        es: '¡El muelle se ha derrumbado y has caído debajo de La Valeta! Aquí, durante la guerra, excavaron las Lascaris War Rooms: salas secretas en la roca, con mapas gigantes y teléfonos. Ġużè ha encontrado tu frecuencia: te ha oído caer y ya ha encendido la radio. Los túneles están oscuros, pero tu faro funciona. Alguien ha dejado óxido por todas partes… y brilla.'
      },
      recommended: { it: 'Il tuo mezzo migliore e un\'arma che spara lontano: sotto si vede poco.', de: 'Dein bestes Gefährt und eine Waffe mit Reichweite: Unten sieht man wenig.', es: 'Tu mejor vehículo y un arma de largo alcance: abajo se ve poco.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè! Ti ho sentito cadere fino a Żebbuġ. Sei tutto intero? La bici sì, l\'ho sentita brontolare.', de: 'Hier Ġużè! Ich habe dich bis Żebbuġ fallen hören. Bist du heil? Das Rad schon, ich habe es brummen hören.', es: '¡Aquí Ġużè! Te he oído caer hasta Żebbuġ. ¿Estás entero? La bici sí, la he oído refunfuñar.' },
        { mark: 'rooms', before: 20, it: 'Qui sotto hanno lavorato giorno e notte durante la guerra. Hanno disegnato le mappe a mano!', de: 'Hier unten hat man im Krieg Tag und Nacht gearbeitet. Man hat die Karten von Hand gezeichnet!', es: '¡Aquí abajo trabajaron día y noche durante la guerra. Dibujaron los mapas a mano!' },
        { f: 0.5, it: 'Nonna ha chiamato tre volte. Le ho detto che hai acceso il faro. Ho mentito? Accendilo!', de: 'Nonna hat dreimal angerufen. Ich habe ihr gesagt, dass du den Scheinwerfer eingeschaltet hast. Habe ich gelogen? Schalt ihn ein!', es: 'Nonna ha llamado tres veces. Le he dicho que has encendido el faro. ¿He mentido? ¡Enciéndelo!' },
        { mark: 'map', before: 18, it: 'Hai visto la ruggine che brilla? Non l\'ho mai vista così. Viene da più in basso.', de: 'Hast du den leuchtenden Rost gesehen? So habe ich ihn noch nie gesehen. Er kommt von weiter unten.', es: '¿Has visto el óxido que brilla? Nunca lo he visto así. Viene de más abajo.' },
        { f: 0.9, it: 'Bene, sei uscito dalle stanze. Ora segui i binari: portano al vecchio treno.', de: 'Gut, du bist aus den Räumen raus. Folge jetzt den Gleisen: Sie führen zum alten Zug.', es: 'Bien, has salido de las salas. Ahora sigue las vías: llevan al viejo tren.' }
      ],
      enemySrc: [E('talpa', 0.12, 2, 16), E('pipistrello', 0.26, 3, 3), E('minatore', 0.4, 2, 9), E('spora', 0.52, 4, 9), E('ragno', 0.64, 2, 16), E('vespa', 0.76, 2, 5), E('pipistrello', 0.86, 3, 3)],
      deco: DECO_MINE, decoStep: 11,
      build: function () {
        return [
          run(24), SG('Lascaris War Rooms – Accesso riservato', 'Lascaris War Rooms – Zutritt nur für Befugte', 'Lascaris War Rooms – Acceso restringido'),
          descent(6, 40),
          run(10), stairs(8, -0.3, 1.4),
          run(14, 0.03), S('galleria'), mark('rooms'),
          tunnel(40, 1.5, { clearance: 3.8, kind: 'wall', style: 'fort' }),
          run(10), rocks(26, 4, 0.55),
          run(10),
          jump(24, 1, 1.5, { frac: 0.62, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(10), whoops(6, 0.45, 4.4),
          run(10), S('acrobazie'), trick(1.8, 34), turbo(),
          run(10), wrecks(2),
          run(10), mark('map'), climb(5, 34),
          run(8, 0.03), drop(4.5, { landLen: 16, landDrop: 1.5, over: 'chasm' }),
          run(12), oil(14, 0.7),
          run(10),
          mega(26, 2.4, 2, 8, { landDrop: 2, over: 'chasm' }),
          run(20)
        ];
      }
    },
    {
      id: 'ferrovia_floriana', place: 'Floriana', mapPos: { x: 79, y: 63 }, theme: 'mine',
      name: { it: 'Floriana – Il tunnel della vecchia ferrovia', de: 'Floriana – Der Tunnel der alten Eisenbahn', es: 'Floriana – El túnel del viejo ferrocarril' },
      palette: pal(PAL_MINE, { skyBottom: '#241a12', ground: '#5a4a3c' }), seed: 32021, difficulty: 10, topic: 'sottoterra', grammar: 'imperfetto', sea: null, chase: null, wind: UNDER_WIND,
      briefing: {
        it: 'Dal 1883 al 1931 Malta aveva un treno. Partiva da Valletta, passava in un tunnel sotto Floriana e saliva fino a Mdina. La gente lo chiamava «il treno» e basta: era l\'unico! Oggi i binari dormono nel buio… ma stanotte qualcosa fischiava nella galleria. Ġużè dice che è il vento. Ġużè non ci crede neanche lui.',
        de: 'Von 1883 bis 1931 hatte Malta einen Zug. Er fuhr in Valletta ab, durch einen Tunnel unter Floriana und hinauf bis Mdina. Die Leute nannten ihn einfach „den Zug“: Es war der einzige! Heute schlafen die Gleise im Dunkeln … aber heute Nacht pfiff etwas im Tunnel. Ġużè sagt, es sei der Wind. Ġużè glaubt das selbst nicht.',
        es: 'De 1883 a 1931 Malta tenía un tren. Salía de La Valeta, pasaba por un túnel debajo de Floriana y subía hasta Mdina. La gente lo llamaba «el tren» y ya está: ¡era el único! Hoy las vías duermen en la oscuridad… pero esta noche algo silbaba en el túnel. Ġużè dice que es el viento. Ni el propio Ġużè se lo cree.'
      },
      recommended: { it: 'Freni buoni: le traversine fanno saltare la bici.', de: 'Gute Bremsen: Die Schwellen lassen das Rad hüpfen.', es: 'Buenos frenos: las traviesas hacen saltar la bici.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Mio nonno prendeva questo treno ogni domenica. Andava piano, ma arrivava sempre.', de: 'Hier Ġużè. Mein Großvater nahm diesen Zug jeden Sonntag. Er fuhr langsam, aber er kam immer an.', es: 'Aquí Ġużè. Mi abuelo cogía este tren cada domingo. Iba despacio, pero siempre llegaba.' },
        { mark: 'tunnel', before: 22, it: 'Ecco il tunnel sotto Floriana! Una volta era pieno di fumo e di carbone.', de: 'Da ist der Tunnel unter Floriana! Früher war er voller Rauch und Kohle.', es: '¡Ahí está el túnel debajo de Floriana! Antes estaba lleno de humo y de carbón.' },
        { f: 0.55, it: 'Senti questo fischio? Anch\'io. Non mi piace per niente.', de: 'Hörst du dieses Pfeifen? Ich auch. Es gefällt mir überhaupt nicht.', es: '¿Oyes ese silbido? Yo también. No me gusta nada.' },
        { mark: 'bridge', before: 20, it: 'Il ponte dei binari è marcio. Non fermarti sopra, eh!', de: 'Die Gleisbrücke ist morsch. Bleib nicht darauf stehen, gell!', es: 'El puente de las vías está podrido. ¡No te pares encima, eh!' },
        { f: 0.9, it: 'Nonna dice che il treno fantasma è una storia per bambini. Speriamo che abbia ragione.', de: 'Nonna sagt, der Geisterzug sei eine Geschichte für Kinder. Hoffen wir, dass sie recht hat.', es: 'Nonna dice que el tren fantasma es un cuento para niños. Esperemos que tenga razón.' }
      ],
      enemySrc: [E('minatore', 0.1, 2, 9), E('pipistrello', 0.22, 3, 3), E('spora', 0.34, 4, 8), E('talpa', 0.46, 2, 16), E('minatore', 0.58, 2, 9), E('ragno', 0.7, 2, 16), E('predone', 0.8, 3, 6), E('pipistrello', 0.9, 3, 3)],
      deco: [['timber', 3], ['mine_lamp', 2.5], ['minecart', 2], ['bones', 0.4], ['stalagmite', 0.6]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Stazione di Valletta – Binario 1', 'Bahnhof Valletta – Gleis 1', 'Estación de La Valeta – Vía 1'),
          hills(R(40, 46), 1.6, 2),
          run(10), whoops(8, 0.4, 3.6),
          run(14, 0.03), S('galleria'), mark('tunnel'),
          tunnel(60, 2, { clearance: 3.6, kind: 'wall', style: 'fort' }),
          run(10), S('massi'), rockfall(22),
          run(10),
          jump(26, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(10), rocks(28, 4, 0.6),
          run(10), mark('bridge'), rickety(14, 0.4, { over: 'chasm' }),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), wrecks(2),
          run(8), climb(5, 30),
          run(8, 0.03), S('frena'),
          dive({ D0: 3, over: 'chasm' }),
          run(12), halfpipe(3, 28),
          run(10),
          mega(26, 2.6, 2, 9, { landDrop: 2, over: 'chasm' }),
          run(20)
        ];
      }
    },
    {
      id: 'rifugi_mosta', place: 'Mosta', mapPos: { x: 67, y: 56 }, theme: 'mine',
      name: { it: 'Mosta – I rifugi sotto la Rotonda', de: 'Mosta – Die Schutzräume unter der Rotunde', es: 'Mosta – Los refugios bajo la Rotonda' },
      palette: pal(PAL_MINE, { ground: '#625040', groundTop: '#9a7c5c' }), seed: 33017, difficulty: 10, topic: 'sottoterra', grammar: 'pronomi', sea: null, chase: null, wind: UNDER_WIND,
      briefing: {
        it: 'Sopra di te c\'è la Rotonda di Mosta, con la sua cupola enorme. Nel 1942 una bomba l\'ha bucata, è caduta tra la gente… e non è esplosa. Sotto la città la gente aveva scavato rifugi: corridoi stretti, letti nella roccia, lampade a olio. Oggi ci sono talpe di ferro che li scavano ancora. Le vedi? Loro ti vedono.',
        de: 'Über dir steht die Rotunde von Mosta mit ihrer riesigen Kuppel. 1942 hat eine Bombe sie durchschlagen, ist zwischen die Leute gefallen … und nicht explodiert. Unter der Stadt hatten die Leute Schutzräume gegraben: enge Gänge, Betten im Fels, Öllampen. Heute gibt es eiserne Maulwürfe, die sie immer noch graben. Siehst du sie? Sie sehen dich.',
        es: 'Encima de ti está la Rotonda de Mosta, con su cúpula enorme. En 1942 una bomba la atravesó, cayó entre la gente… y no explotó. Debajo de la ciudad la gente había excavado refugios: pasillos estrechos, camas en la roca, lámparas de aceite. Hoy hay topos de hierro que siguen excavándolos. ¿Los ves? Ellos te ven a ti.'
      },
      recommended: { it: 'Corazza e sospensioni: le talpe sbucano sotto le ruote.', de: 'Panzerung und Federung: Die Maulwürfe tauchen unter den Rädern auf.', es: 'Blindaje y suspensión: los topos asoman bajo las ruedas.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. La talpa scava, tu la vedi e la salti. Facile, no? Dimmelo tu.', de: 'Hier Ġużè. Der Maulwurf gräbt, du siehst ihn und springst drüber. Einfach, oder? Sag du es mir.', es: 'Aquí Ġużè. El topo cava, tú lo ves y lo saltas. Fácil, ¿no? Dímelo tú.' },
        { mark: 'beds', before: 20, it: 'Guarda i letti nella roccia! La gente ci dormiva per settimane. Io non ci dormirei.', de: 'Schau dir die Betten im Fels an! Die Leute schliefen wochenlang darin. Ich würde da nicht schlafen.', es: '¡Mira las camas en la roca! La gente dormía ahí durante semanas. Yo no dormiría ahí.' },
        { f: 0.5, it: 'Nonna ti manda un bacio. Te lo mando io: smack. Ecco, fatto.', de: 'Nonna schickt dir einen Kuss. Ich schicke ihn dir: Schmatz. So, erledigt.', es: 'Nonna te manda un beso. Te lo mando yo: muac. Ya está.' },
        { mark: 'pit', before: 20, it: 'Un pozzo! Saltalo, non guardarci dentro.', de: 'Ein Schacht! Spring drüber, schau nicht hinein.', es: '¡Un pozo! Sáltalo, no mires dentro.' },
        { f: 0.9, it: 'Hai sentito? Qualcuno ha detto il tuo nome nell\'eco. Strano, io non l\'ho detto.', de: 'Hast du das gehört? Jemand hat im Echo deinen Namen gesagt. Seltsam, ich war es nicht.', es: '¿Lo has oído? Alguien ha dicho tu nombre en el eco. Qué raro, yo no lo he dicho.' }
      ],
      enemySrc: [E('talpa', 0.1, 2, 16), E('pipistrello', 0.2, 3, 3), E('talpa', 0.32, 2, 18), E('spora', 0.44, 4, 8), E('minatore', 0.56, 2, 9), E('ragno', 0.68, 2, 16), E('talpa', 0.8, 2, 16), E('vespa', 0.9, 2, 5)],
      deco: DECO_MINE, decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Rifugio antiaereo – Silenzio', 'Luftschutzraum – Ruhe', 'Refugio antiaéreo – Silencio'),
          hills(R(40, 46), 2, 2),
          run(10), stairs(10, 0.3, 1.4),
          run(12, 0.03), mark('beds'), S('galleria'),
          tunnel(48, 2, { clearance: 3.6, style: 'cave' }),
          run(12), whoops(7, 0.5, 4.4),
          run(10), mark('pit'), pit(3),
          run(10), rocks(28, 4, 0.6),
          run(10),
          jump(26, 1, 1.8, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), S('massi'), rockfall(22),
          run(10), descent(5, 34),
          run(10), oil(16, 0.8),
          run(10), bastion(5, { pad: 7 }),
          run(12, 0.03), drop(5, { landLen: 16, landDrop: 1.5, over: 'chasm' }),
          run(20)
        ];
      }
    },
    {
      id: 'rifugi_birgu', place: 'Birgu', mapPos: { x: 90, y: 67 }, theme: 'mine',
      name: { it: 'Birgu – I rifugi della guerra', de: 'Birgu – Die Schutzräume des Krieges', es: 'Birgu – Los refugios de la guerra' },
      palette: pal(PAL_MINE, { skyBottom: '#1e1714', far: '#2c2420' }), seed: 34013, difficulty: 10, topic: 'sottoterra', grammar: 'congiuntivo', sea: null, chase: null, wind: UNDER_WIND,
      briefing: {
        it: 'Sotto Birgu, la città dei Cavalieri, c\'è un labirinto di rifugi. Ġużè vuole che tu prenda la galleria più lunga, perché porta verso Mdina e la vecchia ferrovia. Pensa che il fischio venga da lì. Nonna invece vuole che tu torni a casa. Tu cosa vuoi? Che la bici regga, credo.',
        de: 'Unter Birgu, der Stadt der Ritter, liegt ein Labyrinth aus Schutzräumen. Ġużè will, dass du den längsten Tunnel nimmst, weil er Richtung Mdina und zur alten Eisenbahn führt. Er glaubt, dass das Pfeifen von dort kommt. Nonna dagegen will, dass du nach Hause kommst. Was willst du? Dass das Rad durchhält, glaube ich.',
        es: 'Debajo de Birgu, la ciudad de los Caballeros, hay un laberinto de refugios. Ġużè quiere que tomes el túnel más largo, porque lleva hacia Mdina y el viejo ferrocarril. Cree que el silbido viene de allí. Nonna, en cambio, quiere que vuelvas a casa. ¿Tú qué quieres? Que la bici aguante, creo.'
      },
      recommended: { it: 'Un\'arma veloce contro i pipistrelli e tanta energia.', de: 'Eine schnelle Waffe gegen die Fledermäuse und viel Energie.', es: 'Un arma rápida contra los murciélagos y mucha energía.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Bisogna che tu vada sempre a destra. Cioè avanti. È uguale, vai!', de: 'Hier Ġużè. Du musst immer rechts fahren. Also geradeaus. Ist egal, fahr!', es: 'Aquí Ġużè. Hace falta que vayas siempre a la derecha. O sea, adelante. Es igual, ¡ve!' },
        { mark: 'bats', before: 16, it: 'Pipistrelli! Credo che siano di ferro. I pipistrelli veri non hanno le viti.', de: 'Fledermäuse! Ich glaube, sie sind aus Eisen. Echte Fledermäuse haben keine Schrauben.', es: '¡Murciélagos! Creo que son de hierro. Los murciélagos de verdad no tienen tornillos.' },
        { f: 0.48, it: 'Nonna dice che è meglio che tu mangi qualcosa. Hai lo stuffat? Mangialo!', de: 'Nonna sagt, es sei besser, wenn du etwas isst. Hast du den Eintopf? Iss ihn!', es: 'Nonna dice que es mejor que comas algo. ¿Tienes el stuffat? ¡Cómetelo!' },
        { mark: 'long', before: 20, it: 'Ecco la galleria lunga. Spero che il tuo faro sia carico.', de: 'Da ist der lange Tunnel. Ich hoffe, dein Scheinwerfer ist geladen.', es: 'Ahí está el túnel largo. Espero que tu faro esté cargado.' },
        { f: 0.9, it: 'Il fischio è più forte. Sembra che qualcuno stia scaldando una caldaia.', de: 'Das Pfeifen wird lauter. Es klingt, als ob jemand einen Kessel anheizt.', es: 'El silbido es más fuerte. Parece que alguien esté calentando una caldera.' }
      ],
      enemySrc: [E('pipistrello', 0.08, 3, 3), E('minatore', 0.18, 2, 9), E('spora', 0.3, 5, 7), E('pipistrello', 'bats', 3, 3), E('talpa', 0.5, 2, 16), E('ragno', 0.6, 3, 14), E('scudiero', 0.84, 1, 10), E('pipistrello', 0.92, 3, 3)],
      deco: DECO_MINE, decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Rifugio – Uscita di sicurezza', 'Schutzraum – Notausgang', 'Refugio – Salida de emergencia'),
          stairs(8, -0.3, 1.4),
          run(10), hills(R(36, 42), 1.8, 2),
          run(10), mark('bats'), rocks(28, 4, 0.6),
          run(10),
          jump(26, 1, 1.6, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(10), wrecks(3),
          run(14, 0.03), S('galleria'), mark('long'),
          tunnel(80, 3, { clearance: 3.6, style: 'cave', fall: 1 }),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), whoops(8, 0.55, 4.4),
          run(10), climb(6, 36),
          run(10), bastion(5, { pad: 7 }),
          run(12, 0.03), S('frena'),
          dive({ D0: 3, over: 'chasm' }),
          run(12), pit(3),
          run(10),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, over: 'chasm' }),
          run(20)
        ];
      }
    },
    {
      id: 'galleria_mdina', place: 'Mdina – Stazione', mapPos: { x: 60, y: 65 }, theme: 'mine',
      name: { it: 'Mdina – La galleria del Treno Fantasma', de: 'Mdina – Der Tunnel des Geisterzugs', es: 'Mdina – El túnel del Tren Fantasma' },
      palette: pal(PAL_MINE, { skyBottom: '#1c1a1e', sun: '#c8f5ff', far: '#262330' }), seed: 35029, difficulty: 10, topic: 'sottoterra', grammar: 'passato_prossimo', sea: null, chase: null, wind: UNDER_WIND,
      bossSrc: 'boss_treno',
      briefing: {
        it: 'Sotto Mdina la ferrovia finiva in una galleria. L\'ultimo treno è partito nel 1931… o almeno così dicevano. Stanotte qualcuno ha riacceso la caldaia: una locomotiva di ruggine, verde come un fantasma, sputa vapore e carbone. Ġużè ha controllato i suoi libri: quel treno non è mai tornato in deposito. Forse ti stava aspettando.',
        de: 'Unter Mdina endete die Eisenbahn in einem Tunnel. Der letzte Zug ist 1931 abgefahren … das hat man jedenfalls gesagt. Heute Nacht hat jemand den Kessel wieder angeheizt: eine Lokomotive aus Rost, grün wie ein Gespenst, spuckt Dampf und Kohle. Ġużè hat in seinen Büchern nachgesehen: Dieser Zug ist nie ins Depot zurückgekehrt. Vielleicht hat er auf dich gewartet.',
        es: 'Debajo de Mdina el ferrocarril terminaba en un túnel. El último tren salió en 1931… o eso decían. Esta noche alguien ha vuelto a encender la caldera: una locomotora de óxido, verde como un fantasma, escupe vapor y carbón. Ġużè ha mirado sus libros: ese tren nunca volvió al depósito. Quizá te estaba esperando.'
      },
      recommended: { it: 'Turbo per scappare dai vagoni, corazza contro il carbone.', de: 'Turbo, um den Waggons zu entkommen, Panzerung gegen die Kohle.', es: 'Turbo para escapar de los vagones, blindaje contra el carbón.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Ho preso la chiave inglese più grossa che ho. Non so a cosa serva, ma mi sento meglio.', de: 'Hier Ġużè. Ich habe meinen größten Schraubenschlüssel geholt. Keine Ahnung, wofür, aber ich fühle mich besser.', es: 'Aquí Ġużè. He cogido la llave inglesa más grande que tengo. No sé para qué sirve, pero me siento mejor.' },
        { f: 0.3, it: 'Nonna ha preparato una pentola di stuffat e l\'ha lasciata alla stazione. Non chiedermi come.', de: 'Nonna hat einen Topf Eintopf gekocht und am Bahnhof gelassen. Frag mich nicht, wie.', es: 'Nonna ha preparado una olla de stuffat y la ha dejado en la estación. No me preguntes cómo.' },
        { mark: 'arena0', before: 30, it: 'Il binario finisce qui. Se senti il fischio, non hai sbagliato strada. Purtroppo.', de: 'Das Gleis endet hier. Wenn du das Pfeifen hörst, hast du dich nicht verfahren. Leider.', es: 'La vía termina aquí. Si oyes el silbido, no te has equivocado de camino. Por desgracia.' },
        { mark: 'arena0', before: -8, it: 'Il Treno Fantasma! Quando la caldaia si surriscalda, si ferma: colpiscilo allora!', de: 'Der Geisterzug! Wenn der Kessel überhitzt, bleibt er stehen: Dann triff ihn!', es: '¡El Tren Fantasma! Cuando la caldera se recalienta, se para: ¡golpéalo entonces!' }
      ],
      enemySrc: [E('minatore', 0.08, 2, 9), E('pipistrello', 0.18, 3, 3), E('talpa', 0.3, 2, 16), E('spora', 0.42, 4, 8), E('ragno', 0.54, 2, 16), E('minatore', 0.64, 2, 9)],
      deco: [['timber', 3], ['mine_lamp', 2.5], ['minecart', 2], ['bones', 0.5]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Stazione di Mdina – Capolinea', 'Bahnhof Mdina – Endstation', 'Estación de Mdina – Final de línea'),
          hills(R(36, 42), 1.6, 2),
          run(14, 0.03), S('galleria'),
          tunnel(36, 1.5, { clearance: 3.8, kind: 'wall', style: 'fort' }),
          run(10), rocks(26, 4, 0.55),
          run(10),
          jump(26, 1, 1.6, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), whoops(6, 0.5, 4.4),
          run(10), climb(5, 30),
          run(8, 0.03), drop(4.5, { landLen: 16, landDrop: 1.5, over: 'chasm' }),
          run(14), SG('Pericolo: binario attivo', 'Gefahr: Gleis in Betrieb', 'Peligro: vía en servicio'),
          arena(180, 3)
        ];
      }
    },
    // ================================================================ Capitolo V · Le Grotte Antiche
    {
      id: 'ghar_dalam', place: 'Birżebbuġa – Għar Dalam', mapPos: { x: 88, y: 83 }, theme: 'cave',
      name: { it: 'Għar Dalam – La grotta delle ossa', de: 'Għar Dalam – Die Höhle der Knochen', es: 'Għar Dalam – La cueva de los huesos' },
      palette: pal(PAL_CAVE, { ground: '#5a5650', groundTop: '#958a78', rock: '#3a3632' }), seed: 36011, difficulty: 10, topic: 'sottoterra', grammar: 'imperfetto', sea: null, chase: null, wind: UNDER_WIND,
      briefing: {
        it: 'Għar Dalam vuol dire «la grotta del buio». Migliaia di anni fa a Malta vivevano elefanti piccoli come pony e ippopotami nani. Quando morivano, le loro ossa finivano qui. Oggi le ossa sono nel museo… quasi tutte. Qualcuno le stava rubando per costruire qualcosa di grande. Qualcosa che cammina.',
        de: 'Għar Dalam bedeutet „Höhle der Dunkelheit“. Vor Tausenden von Jahren lebten auf Malta Elefanten, klein wie Ponys, und Zwergflusspferde. Wenn sie starben, landeten ihre Knochen hier. Heute sind die Knochen im Museum … fast alle. Jemand stahl sie, um etwas Großes zu bauen. Etwas, das läuft.',
        es: 'Għar Dalam significa «la cueva de la oscuridad». Hace miles de años en Malta vivían elefantes pequeños como ponis e hipopótamos enanos. Cuando morían, sus huesos acababan aquí. Hoy los huesos están en el museo… casi todos. Alguien los estaba robando para construir algo grande. Algo que camina.'
      },
      recommended: { it: 'Gomme che tengono sulla roccia bagnata e un\'arma contro i ragni.', de: 'Reifen, die auf nassem Fels halten, und eine Waffe gegen die Spinnen.', es: 'Neumáticos que agarren en la roca mojada y un arma contra las arañas.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Da bambino venivo qui con la scuola. La maestra diceva: non toccate le ossa! Io le toccavo.', de: 'Hier Ġużè. Als Kind kam ich mit der Schule hierher. Die Lehrerin sagte: Fasst die Knochen nicht an! Ich fasste sie an.', es: 'Aquí Ġużè. De niño venía aquí con la escuela. La maestra decía: ¡no toquéis los huesos! Yo los tocaba.' },
        { mark: 'bones', before: 20, it: 'Guarda quante ossa! Un tempo qui c\'era un fiume che le portava dentro la grotta.', de: 'Schau, wie viele Knochen! Früher floss hier ein Fluss, der sie in die Höhle trug.', es: '¡Mira cuántos huesos! Antes aquí había un río que los arrastraba dentro de la cueva.' },
        { f: 0.5, it: 'Le gocce cadono dalle stalattiti. Ogni goccia lascia un po\' di roccia. Ci vogliono mille anni!', de: 'Die Tropfen fallen von den Stalaktiten. Jeder Tropfen hinterlässt ein bisschen Stein. Das dauert tausend Jahre!', es: 'Las gotas caen de las estalactitas. Cada gota deja un poco de roca. ¡Hacen falta mil años!' },
        { mark: 'deep', before: 18, it: 'La grotta continua sotto. Più scendi, più la ruggine brilla. Non mi piaceva prima e non mi piace adesso.', de: 'Die Höhle geht unten weiter. Je tiefer du fährst, desto heller leuchtet der Rost. Er gefiel mir vorher nicht und gefällt mir jetzt nicht.', es: 'La cueva sigue por debajo. Cuanto más bajas, más brilla el óxido. Antes no me gustaba y ahora tampoco.' },
        { f: 0.9, it: 'Nonna dice che da giovane era più veloce di un elefante. Le credo.', de: 'Nonna sagt, als junge Frau sei sie schneller gewesen als ein Elefant. Ich glaube ihr.', es: 'Nonna dice que de joven era más rápida que un elefante. La creo.' }
      ],
      enemySrc: [E('ragno', 0.1, 2, 16), E('pipistrello', 0.2, 3, 3), E('spora', 0.32, 5, 7), E('talpa', 0.44, 2, 16), E('ragno', 0.56, 3, 14), E('pipistrello', 0.68, 3, 3), E('spora', 0.8, 4, 8), E('minatore', 0.9, 1, 9)],
      deco: [['stalagmite', 3], ['bones', 2.5], ['fungus', 2], ['crystal', 1], ['mine_lamp', 0.5]], decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Għar Dalam – Museo e grotta', 'Għar Dalam – Museum und Höhle', 'Għar Dalam – Museo y cueva'),
          descent(5, 36),
          run(10), hills(R(40, 46), 2.2, 2),
          run(10), mark('bones'), rocks(28, 4, 0.6),
          run(10),
          jump(26, 1, 1.8, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(10), S('massi'), rockfall(22),
          run(10), halfpipe(3.5, 28),
          run(14, 0.03), S('galleria'), mark('deep'),
          tunnel(44, 2.5, { clearance: 3.6, style: 'cave', fall: 1 }),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), whoops(8, 0.55, 4.4),
          run(10), climb(6, 36),
          run(8, 0.03), S('frena'),
          dive({ D0: 3, over: 'chasm' }),
          run(12), pit(3),
          run(10),
          mega(26, 2.6, 2, 9, { landDrop: 2, over: 'chasm' }),
          run(20)
        ];
      }
    },
    {
      id: 'grotta_blu', place: 'Wied iż-Żurrieq', mapPos: { x: 72, y: 90 }, theme: 'cave',
      name: { it: 'Le grotte del mare – Sotto la Grotta Azzurra', de: 'Die Meereshöhlen – Unter der Blauen Grotte', es: 'Las cuevas del mar – Bajo la Gruta Azul' },
      palette: pal(PAL_CAVE, { skyBottom: '#0b3040', far: '#123848', sea: '#0c5a78' }), seed: 37019, difficulty: 10, topic: 'sottoterra', grammar: 'comparativi', sea: 4, chase: null, wind: W(-1, 1.5, 7, 0.2),
      briefing: {
        it: 'Sopra, le barche portano i turisti alla Grotta Azzurra: l\'acqua è più blu del cielo. Sotto, le grotte del mare continuano nella roccia, più buie e più strette. La luce entra dal mare e accende i cristalli. È il posto più bello che tu abbia mai visto… e il più pericoloso: i ponti di roccia sono più vecchi di Malta stessa.',
        de: 'Oben bringen die Boote die Touristen zur Blauen Grotte: Das Wasser ist blauer als der Himmel. Unten gehen die Meereshöhlen im Fels weiter, dunkler und enger. Das Licht kommt vom Meer herein und lässt die Kristalle leuchten. Es ist der schönste Ort, den du je gesehen hast … und der gefährlichste: Die Felsbrücken sind älter als Malta selbst.',
        es: 'Arriba, las barcas llevan a los turistas a la Gruta Azul: el agua es más azul que el cielo. Abajo, las cuevas del mar siguen dentro de la roca, más oscuras y más estrechas. La luz entra desde el mar y enciende los cristales. Es el lugar más bonito que has visto nunca… y el más peligroso: los puentes de roca son más viejos que la propia Malta.'
      },
      recommended: { it: 'Turbo per i salti sull\'acqua: cadere in mare qui è più freddo che sopra.', de: 'Turbo für die Sprünge übers Wasser: Hier ins Meer zu fallen ist kälter als oben.', es: 'Turbo para los saltos sobre el agua: caer al mar aquí es más frío que arriba.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Senti il mare? Qui sotto è più rumoroso che sopra. E più freddo.', de: 'Hier Ġużè. Hörst du das Meer? Hier unten ist es lauter als oben. Und kälter.', es: 'Aquí Ġużè. ¿Oyes el mar? Aquí abajo hace más ruido que arriba. Y más frío.' },
        { mark: 'arch', before: 22, it: 'Un ponte di roccia! È più stretto della tua bici. Quasi.', de: 'Eine Felsbrücke! Sie ist schmaler als dein Rad. Fast.', es: '¡Un puente de roca! Es más estrecho que tu bici. Casi.' },
        { f: 0.5, it: 'I cristalli brillano più della ruggine. Meno male: almeno vedi dove vai.', de: 'Die Kristalle leuchten heller als der Rost. Zum Glück: So siehst du wenigstens, wohin du fährst.', es: 'Los cristales brillan más que el óxido. Menos mal: al menos ves por dónde vas.' },
        { mark: 'sea', before: 24, it: 'Il salto più lungo della grotta! Più veloce vai, meno ti bagni.', de: 'Der längste Sprung der Höhle! Je schneller du fährst, desto weniger wirst du nass.', es: '¡El salto más largo de la cueva! Cuanto más rápido vayas, menos te mojas.' },
        { f: 0.9, it: 'Nonna dice che il mare di Malta è il più bello del mondo. Anche al buio.', de: 'Nonna sagt, Maltas Meer sei das schönste der Welt. Auch im Dunkeln.', es: 'Nonna dice que el mar de Malta es el más bonito del mundo. Incluso a oscuras.' }
      ],
      enemySrc: [E('pipistrello', 0.08, 3, 3), E('spora', 0.2, 4, 8), E('ragno', 0.32, 2, 16), E('pipistrello', 0.44, 3, 3), E('talpa', 0.56, 2, 16), E('spora', 0.68, 5, 7), E('pipistrello', 0.8, 3, 3), E('gabbiano', 0.9, 3, 6)],
      deco: [['crystal', 3], ['stalagmite', 2.5], ['fungus', 1.5], ['bones', 0.4]], decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Grotta Azzurra – Divieto di balneazione', 'Blaue Grotte – Badeverbot', 'Gruta Azul – Prohibido bañarse'),
          hills(R(40, 46), 2, 2),
          run(10), mark('arch'), bridge(12, -0.6, { kind: 'rock', th: 1.8, over: 'sea' }),
          run(10), rocks(28, 4, 0.6),
          run(10),
          jump(26, 1, 1.6, { frac: 0.64, landLen: 12, landDrop: 1, over: 'sea' }),
          run(14, 0.03), S('galleria'),
          tunnel(40, 2, { clearance: 3.6, style: 'cave' }),
          run(10), whoops(8, 0.5, 4.4),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), climb(5, 30),
          run(8, 0.03), drop(5, { landLen: 16, landDrop: 1.5, updraft: 4 }),
          run(10), halfpipe(3.5, 28),
          run(10), mark('sea'),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(12), oil(16, 0.8),
          run(10), bridge(10, -0.5, { kind: 'rock', th: 1.6, over: 'sea' }),
          run(20)
        ];
      }
    },
    {
      id: 'catacombe_rabat', place: 'Rabat', mapPos: { x: 56, y: 70 }, theme: 'cave',
      name: { it: 'Rabat – Le catacombe di San Paolo', de: 'Rabat – Die Katakomben des heiligen Paulus', es: 'Rabat – Las catacumbas de San Pablo' },
      palette: pal(PAL_CAVE, { skyBottom: '#1c1c1a', far: '#2a2a26', mid: '#3a3a34', ground: '#6a6052', groundTop: '#a89878', rock: '#4a443a', sun: '#ffd08a' }), seed: 38023, difficulty: 10, topic: 'sottoterra', grammar: 'preposizioni', sea: null, chase: null, wind: UNDER_WIND,
      briefing: {
        it: 'Le catacombe di Rabat sono un labirinto di tombe scavate nella roccia, più di mille anni fa. Ci sono tavoli di pietra rotondi, dove le famiglie mangiavano insieme per ricordare i loro cari. Oggi tra le tombe girano ragni di ferro e spore di ruggine. Passa tra le colonne, sotto gli archi e sopra i pozzi. E non svegliare nessuno.',
        de: 'Die Katakomben von Rabat sind ein Labyrinth aus Gräbern, die vor über tausend Jahren in den Fels gehauen wurden. Es gibt runde Steintische, an denen die Familien gemeinsam aßen, um an ihre Lieben zu denken. Heute laufen zwischen den Gräbern eiserne Spinnen und Rostsporen herum. Fahr zwischen den Säulen hindurch, unter den Bögen und über die Schächte. Und weck niemanden auf.',
        es: 'Las catacumbas de Rabat son un laberinto de tumbas excavadas en la roca hace más de mil años. Hay mesas de piedra redondas, donde las familias comían juntas para recordar a sus seres queridos. Hoy entre las tumbas rondan arañas de hierro y esporas de óxido. Pasa entre las columnas, bajo los arcos y por encima de los pozos. Y no despiertes a nadie.'
      },
      recommended: { it: 'Freni forti e un\'arma con la portata: i ragni cadono dall\'alto.', de: 'Starke Bremsen und eine Waffe mit Reichweite: Die Spinnen fallen von oben.', es: 'Frenos fuertes y un arma de alcance: las arañas caen desde arriba.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Nelle catacombe si parla piano. Anche alla radio. Mi senti?', de: 'Hier Ġużè. In den Katakomben spricht man leise. Auch im Funk. Hörst du mich?', es: 'Aquí Ġużè. En las catacumbas se habla bajito. También por la radio. ¿Me oyes?' },
        { mark: 'tables', before: 20, it: 'Vedi i tavoli rotondi di pietra? Si mangiava intorno al tavolo, con tutta la famiglia.', de: 'Siehst du die runden Steintische? Man aß um den Tisch herum, mit der ganzen Familie.', es: '¿Ves las mesas redondas de piedra? Se comía alrededor de la mesa, con toda la familia.' },
        { f: 0.46, it: 'Un ragno sopra di te! Guarda il segno rosso per terra: cade lì.', de: 'Eine Spinne über dir! Schau auf die rote Markierung am Boden: Dort fällt sie hin.', es: '¡Una araña encima de ti! Mira la marca roja en el suelo: cae ahí.' },
        { mark: 'cata', before: 22, it: 'Il soffitto è basso fra le tombe. Niente salti fino all\'uscita, d\'accordo?', de: 'Zwischen den Gräbern ist die Decke niedrig. Keine Sprünge bis zum Ausgang, einverstanden?', es: 'Entre las tumbas el techo es bajo. Nada de saltos hasta la salida, ¿de acuerdo?' },
        { f: 0.9, it: 'Nonna ha acceso una candela per te in chiesa. Dice che con la candela si vede meglio anche qui sotto.', de: 'Nonna hat in der Kirche eine Kerze für dich angezündet. Sie sagt, mit der Kerze sieht man auch hier unten besser.', es: 'Nonna ha encendido una vela por ti en la iglesia. Dice que con la vela también se ve mejor aquí abajo.' }
      ],
      enemySrc: [E('ragno', 0.08, 2, 16), E('spora', 0.18, 4, 8), E('pipistrello', 0.3, 3, 3), E('ragno', 0.42, 3, 14), E('talpa', 0.54, 2, 16), E('spora', 0.66, 4, 8), E('ragno', 0.78, 2, 16), E('pipistrello', 0.9, 3, 3)],
      deco: [['bones', 2.5], ['stalagmite', 1.5], ['mine_lamp', 2], ['fungus', 1.5], ['statue', 0.4]], decoStep: 10,
      build: function () {
        return [
          run(24, 0.04), S('catacombe'),
          stairs(8, -0.3, 1.4),
          run(12), mark('tables'), whoops(6, 0.45, 4),
          run(12),
          jump(24, 1, 1.5, { frac: 0.62, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(16, 0.04), S('galleria'), mark('cata'),
          tunnel(70, 3, { clearance: 3.6 }),
          run(10), S('massi'), rockfall(22),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), temple(4, 0.35, 2),
          run(12), rocks(28, 4, 0.6),
          run(10), climb(5, 30),
          run(8, 0.03), drop(5, { landLen: 16, landDrop: 1.5, over: 'chasm' }),
          run(12), pit(3),
          run(10),
          mega(26, 2.6, 2, 9, { landDrop: 2, over: 'chasm' }),
          run(20)
        ];
      }
    },
    {
      id: 'ghar_hasan', place: 'Għar Ħasan', mapPos: { x: 84, y: 91 }, theme: 'cave',
      name: { it: 'Għar Ħasan – La grotta sulla scogliera', de: 'Għar Ħasan – Die Höhle in der Klippe', es: 'Għar Ħasan – La cueva del acantilado' },
      palette: pal(PAL_CAVE, { skyBottom: '#14262c', ground: '#55605a', groundTop: '#8a988c' }), seed: 39031, difficulty: 10, topic: 'sottoterra', grammar: 'futuro', sea: null, chase: null, wind: W(-2, 2.5, 6, 0.2),
      briefing: {
        it: 'Għar Ħasan è una grotta lunga e stretta che si apre a metà di una scogliera, sopra il mare. Una leggenda racconta di un uomo che si nascondeva qui. Tu non ti nasconderai: entrerai, salterai i pozzi e uscirai dall\'altra parte. Poi scenderai di nuovo verso Għar Dalam, dove qualcosa di enorme ti aspetterà. Ġużè dice che sarà una passeggiata. Ġużè lo dice sempre.',
        de: 'Għar Ħasan ist eine lange, enge Höhle, die sich mitten in einer Klippe über dem Meer öffnet. Eine Legende erzählt von einem Mann, der sich hier versteckte. Du wirst dich nicht verstecken: Du wirst hineinfahren, über die Schächte springen und auf der anderen Seite herauskommen. Dann wirst du wieder Richtung Għar Dalam hinunterfahren, wo etwas Riesiges auf dich warten wird. Ġużè sagt, es wird ein Spaziergang. Das sagt Ġużè immer.',
        es: 'Għar Ħasan es una cueva larga y estrecha que se abre a media altura de un acantilado, sobre el mar. Una leyenda cuenta que un hombre se escondía aquí. Tú no te esconderás: entrarás, saltarás los pozos y saldrás por el otro lado. Luego bajarás otra vez hacia Għar Dalam, donde algo enorme te esperará. Ġużè dice que será un paseo. Ġużè siempre lo dice.'
      },
      recommended: { it: 'Tutto al massimo: sarà la grotta più lunga finora.', de: 'Alles auf Maximum: Es wird die bisher längste Höhle.', es: 'Todo al máximo: será la cueva más larga hasta ahora.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Domani ti cambierò le gomme. Oggi corri con queste. Andrà tutto bene.', de: 'Hier Ġużè. Morgen wechsle ich dir die Reifen. Heute fährst du mit diesen. Alles wird gut.', es: 'Aquí Ġużè. Mañana te cambiaré los neumáticos. Hoy corres con estos. Todo irá bien.' },
        { mark: 'window', before: 18, it: 'Da quella finestra nella roccia vedrai il mare. Non guardarlo troppo!', de: 'Von dem Fenster im Fels aus wirst du das Meer sehen. Schau nicht zu lange hin!', es: 'Desde esa ventana en la roca verás el mar. ¡No lo mires demasiado!' },
        { f: 0.45, it: 'Nonna dice che stasera farà la torta. Se arriverai in tempo, ne avrai due fette.', de: 'Nonna sagt, sie wird heute Abend einen Kuchen backen. Wenn du rechtzeitig ankommst, bekommst du zwei Stücke.', es: 'Nonna dice que esta noche hará tarta. Si llegas a tiempo, tendrás dos trozos.' },
        { mark: 'deep', before: 20, it: 'Questa galleria scenderà parecchio. Ti farà male alle orecchie. Deglutisci!', de: 'Dieser Tunnel wird ziemlich tief hinuntergehen. Dir werden die Ohren wehtun. Schluck!', es: 'Este túnel bajará bastante. Te dolerán los oídos. ¡Traga saliva!' },
        { f: 0.9, it: 'Sento dei passi enormi nelle grotte. Saranno le tue ruote. Speriamo.', de: 'Ich höre riesige Schritte in den Höhlen. Das werden deine Räder sein. Hoffentlich.', es: 'Oigo pasos enormes en las cuevas. Serán tus ruedas. Ojalá.' }
      ],
      enemySrc: [E('pipistrello', 0.08, 3, 3), E('talpa', 0.18, 2, 16), E('ragno', 0.3, 2, 16), E('spora', 0.42, 5, 7), E('minatore', 0.52, 2, 9), E('pipistrello', 0.64, 3, 3), E('ragno', 0.76, 3, 14), E('talpa', 0.88, 2, 16)],
      deco: DECO_CAVE, decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.06), SG('Pericolo – Scogliera', 'Gefahr – Steilküste', 'Peligro – Acantilado'),
          descent(4, 30),
          run(10), rocks(28, 4, 0.6),
          run(8),
          jump(26, 1, 1.8, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(12), mark('window'), hills(R(40, 46), 2.2, 2),
          run(14, 0.03), S('galleria'), mark('deep'),
          tunnel(56, 3, { clearance: 3.6, style: 'cave', fall: 2 }),
          run(10), S('massi'), rockfall(22),
          run(10), whoops(8, 0.55, 4.4),
          run(8, 0.03), S('frena'),
          dive({ D0: 3, over: 'chasm' }),
          run(12), climb(7, 40),
          run(10), bastion(5, { pad: 7 }),
          run(12, 0.03), jump(24, 1, 2, { frac: 0.6, landLen: 14, landDrop: 1, over: 'chasm' }),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), pit(3),
          run(10),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, over: 'chasm' }),
          run(20)
        ];
      }
    },
    {
      id: 'ghar_dalam_fondo', place: 'Għar Dalam – Il fondo', mapPos: { x: 90, y: 86 }, theme: 'cave',
      name: { it: 'Għar Dalam – La sala dell\'Elefante di Ferro', de: 'Għar Dalam – Die Halle des Eisernen Elefanten', es: 'Għar Dalam – La sala del Elefante de Hierro' },
      palette: pal(PAL_CAVE, { skyBottom: '#1a2026', ground: '#5c5448', groundTop: '#9c8c70', rock: '#3c362e', sun: '#ffb46a' }), seed: 40037, difficulty: 10, topic: 'sottoterra', grammar: 'imperativo', sea: null, chase: null, wind: UNDER_WIND,
      bossSrc: 'boss_elefante',
      briefing: {
        it: 'Ecco dove finivano le ossa rubate! Nel fondo di Għar Dalam qualcuno ha costruito un elefante gigante: ossa antiche, ferro e ruggine che brilla. Pesta il terreno e la grotta trema; carica con le zanne; fa cadere ossa dal soffitto. Ascolta Ġużè: guarda i segni rossi, salta le onde, e quando l\'elefante si siede stanco, colpiscilo!',
        de: 'Hier landeten also die gestohlenen Knochen! Am Grund von Għar Dalam hat jemand einen riesigen Elefanten gebaut: uralte Knochen, Eisen und leuchtender Rost. Er stampft auf den Boden und die Höhle bebt; er greift mit den Stoßzähnen an; er lässt Knochen von der Decke fallen. Hör auf Ġużè: Achte auf die roten Markierungen, spring über die Wellen und wenn sich der Elefant müde hinsetzt, triff ihn!',
        es: '¡Aquí acababan los huesos robados! En el fondo de Għar Dalam alguien ha construido un elefante gigante: huesos antiguos, hierro y óxido que brilla. Pisa el suelo y la cueva tiembla; embiste con los colmillos; hace caer huesos del techo. Escucha a Ġużè: mira las marcas rojas, salta las ondas y, cuando el elefante se siente cansado, ¡golpéalo!'
      },
      recommended: { it: 'Corazza pesante, turbo e due pentole di stuffat.', de: 'Schwere Panzerung, Turbo und zwei Töpfe Eintopf.', es: 'Blindaje pesado, turbo y dos ollas de stuffat.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Senti la terra che trema? Non è un terremoto. Respira piano e vai avanti.', de: 'Hier Ġużè. Spürst du, wie die Erde bebt? Das ist kein Erdbeben. Atme ruhig und fahr weiter.', es: 'Aquí Ġużè. ¿Notas cómo tiembla la tierra? No es un terremoto. Respira despacio y sigue.' },
        { f: 0.3, it: 'Prendi lo stuffat che Nonna ti ha lasciato. Mangialo prima della sala, non dopo!', de: 'Nimm den Eintopf, den Nonna dir hingestellt hat. Iss ihn vor der Halle, nicht danach!', es: 'Coge el stuffat que te ha dejado Nonna. ¡Cómetelo antes de la sala, no después!' },
        { mark: 'arena0', before: 30, it: 'La sala è qui davanti. Ricorda: onda bassa, salta; zanne, frena; ossa, scansati!', de: 'Die Halle ist gleich vorne. Denk dran: niedrige Welle, spring; Stoßzähne, brems; Knochen, weich aus!', es: 'La sala está aquí delante. Recuerda: onda baja, salta; colmillos, frena; huesos, ¡apártate!' },
        { mark: 'arena0', before: -8, it: 'L\'Elefante di Ferro! Quando si siede stanco, colpiscilo forte!', de: 'Der Eiserne Elefant! Wenn er sich müde hinsetzt, triff ihn kräftig!', es: '¡El Elefante de Hierro! Cuando se siente cansado, ¡golpéalo fuerte!' }
      ],
      enemySrc: [E('ragno', 0.08, 2, 16), E('pipistrello', 0.2, 3, 3), E('spora', 0.32, 4, 8), E('talpa', 0.44, 2, 16), E('ragno', 0.56, 2, 16), E('pipistrello', 0.66, 3, 3)],
      deco: [['bones', 3], ['stalagmite', 2.5], ['fungus', 1.5], ['crystal', 1]], decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Għar Dalam – Livello inferiore', 'Għar Dalam – Untere Ebene', 'Għar Dalam – Nivel inferior'),
          hills(R(36, 42), 1.8, 2),
          run(10), rocks(26, 4, 0.55),
          run(10),
          jump(26, 1, 1.6, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(14, 0.03), S('galleria'),
          tunnel(36, 2, { clearance: 3.6, style: 'cave' }),
          run(10), S('massi'), rockfall(20),
          run(10), whoops(6, 0.5, 4.4),
          run(10),
          mega(26, 2.4, 2, 8, { landDrop: 2, over: 'chasm' }),
          run(14), S('boss'),
          arena(160, 3)
        ];
      }
    },
    // ================================================================ Capitolo VI · L'Ipogeo
    {
      id: 'tarxien', place: 'Ħal Tarxien', mapPos: { x: 86, y: 70 }, theme: 'hypogeum',
      name: { it: 'Tarxien – I templi delle spirali', de: 'Tarxien – Die Tempel der Spiralen', es: 'Tarxien – Los templos de las espirales' },
      palette: pal(PAL_HYPO, { skyBottom: '#2a1612', ground: '#96683e', groundTop: '#d0a06a' }), seed: 41011, difficulty: 10, topic: 'sottoterra', grammar: 'riflessivi', sea: null, chase: null, wind: UNDER_WIND,
      briefing: {
        it: 'I templi di Tarxien hanno più di cinquemila anni. Sulle pietre ci sono spirali scolpite, animali e altari. Sotto i templi le gallerie si stringono e si colorano di rosso: è l\'ocra, il colore che gli antichi usavano per dipingere. E il rosso si muove. Ġużè si preoccupa, Nonna si arrabbia, tu ti metti il casco e parti.',
        de: 'Die Tempel von Tarxien sind über fünftausend Jahre alt. Auf den Steinen gibt es gemeißelte Spiralen, Tiere und Altäre. Unter den Tempeln werden die Gänge enger und färben sich rot: Das ist der Ocker, die Farbe, mit der die Alten malten. Und das Rot bewegt sich. Ġużè macht sich Sorgen, Nonna ärgert sich, du setzt den Helm auf und fährst los.',
        es: 'Los templos de Tarxien tienen más de cinco mil años. En las piedras hay espirales talladas, animales y altares. Debajo de los templos los túneles se estrechan y se tiñen de rojo: es el ocre, el color que usaban los antiguos para pintar. Y el rojo se mueve. Ġużè se preocupa, Nonna se enfada, tú te pones el casco y sales.'
      },
      recommended: { it: 'Il mezzo più forte che hai: da qui in poi non si scherza.', de: 'Dein stärkstes Gefährt: Ab hier wird nicht mehr gescherzt.', es: 'Tu vehículo más fuerte: a partir de aquí no hay bromas.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Mi sono svegliato alle quattro per questa radio. Non lamentarti delle spirali!', de: 'Hier Ġużè. Ich bin für dieses Funkgerät um vier aufgestanden. Beschwer dich nicht über die Spiralen!', es: 'Aquí Ġużè. Me he levantado a las cuatro por esta radio. ¡No te quejes de las espirales!' },
        { mark: 'temple', before: 18, it: 'Le spirali di Tarxien! Gli antichi si fermavano qui e si mettevano a pregare.', de: 'Die Spiralen von Tarxien! Die Alten blieben hier stehen und fingen an zu beten.', es: '¡Las espirales de Tarxien! Los antiguos se paraban aquí y se ponían a rezar.' },
        { f: 0.5, it: 'Nonna si è seduta vicino alla radio e non si muove più. Ti saluta.', de: 'Nonna hat sich neben das Funkgerät gesetzt und rührt sich nicht mehr vom Fleck. Sie grüßt dich.', es: 'Nonna se ha sentado al lado de la radio y ya no se mueve. Te saluda.' },
        { mark: 'down', before: 20, it: 'La galleria scende verso l\'Ipogeo. Non ti fermare, il rosso si avvicina!', de: 'Der Tunnel führt hinunter zum Hypogäum. Halt nicht an, das Rot kommt näher!', es: 'El túnel baja hacia el hipogeo. ¡No te pares, el rojo se acerca!' },
        { f: 0.9, it: 'Mi ricordo di questi templi: mi sono perso qui da bambino. Tu non perderti!', de: 'Ich erinnere mich an diese Tempel: Ich habe mich hier als Kind verlaufen. Verlauf du dich nicht!', es: 'Me acuerdo de estos templos: me perdí aquí de niño. ¡Tú no te pierdas!' }
      ],
      enemySrc: [E('spora', 0.08, 4, 8), E('pipistrello', 0.18, 3, 3), E('ragno', 0.3, 3, 14), E('talpa', 0.42, 2, 16), E('spora', 0.52, 5, 7), E('minatore', 0.62, 2, 9), E('pipistrello', 0.74, 3, 3), E('cavaliere', 0.84, 2, 10), E('spora', 0.92, 4, 8)],
      deco: [['spiral_stone', 3], ['temple', 0.8], ['stalagmite', 1.5], ['fungus', 1], ['bones', 0.6]], decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.06), S('tempio'),
          hills(R(40, 46), 2, 2),
          run(10), mark('temple'),
          temple(5, 0.4, 3),
          run(10), rocks(28, 4, 0.6),
          run(8),
          jump(26, 1, 1.5, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(10), S('acrobazie'), trick(1.8, 34), turbo(),
          run(10), temple(4, 0.4, 2),
          run(14, 0.03), S('galleria'), mark('down'),
          tunnel(50, 3, { clearance: 3.6, style: 'cave', fall: 2 }),
          run(10), S('massi'), rockfall(22),
          run(10), whoops(8, 0.55, 4.4),
          run(10),
          mega(26, 2.4, 2, 8, { landDrop: 2, over: 'chasm' }),
          run(12), pit(3),
          run(10), halfpipe(3.5, 28),
          run(20)
        ];
      }
    },
    {
      id: 'ipogeo_superiore', place: 'Ħal Saflieni', mapPos: { x: 81, y: 68 }, theme: 'hypogeum',
      name: { it: 'L\'Ipogeo – Il livello superiore', de: 'Das Hypogäum – Die obere Ebene', es: 'El hipogeo – El nivel superior' },
      palette: pal(PAL_HYPO), seed: 42013, difficulty: 10, topic: 'sottoterra', grammar: 'congiuntivo', sea: null, chase: null, wind: UNDER_WIND,
      briefing: {
        it: 'Nel 1902 alcuni operai scavavano una cisterna a Paola e sono caduti… in un tempio sotto terra! È l\'Ipogeo di Ħal Saflieni: tre livelli scavati nella roccia viva, cinquemila anni fa, senza metallo. Credo che tu sia la prima persona che ci entra in bicicletta. Ġużè vuole che tu stia attento alle pareti: sono un patrimonio dell\'umanità. E ti sta guardando tutta l\'umanità.',
        de: '1902 gruben ein paar Arbeiter in Paola eine Zisterne und fielen … in einen unterirdischen Tempel! Das ist das Hypogäum von Ħal Saflieni: drei Ebenen, vor fünftausend Jahren ohne Metall in den gewachsenen Fels gehauen. Ich glaube, du bist der erste Mensch, der mit dem Fahrrad hineinfährt. Ġużè will, dass du auf die Wände aufpasst: Sie sind Welterbe der Menschheit. Und die ganze Menschheit schaut dir zu.',
        es: 'En 1902 unos obreros excavaban una cisterna en Paola y cayeron… ¡en un templo bajo tierra! Es el hipogeo de Ħal Saflieni: tres niveles excavados en la roca viva hace cinco mil años, sin metal. Creo que eres la primera persona que entra en bicicleta. Ġużè quiere que tengas cuidado con las paredes: son patrimonio de la humanidad. Y toda la humanidad te está mirando.'
      },
      recommended: { it: 'Corazza e un\'arma veloce: qui le spore sono ovunque.', de: 'Panzerung und eine schnelle Waffe: Hier sind die Sporen überall.', es: 'Blindaje y un arma rápida: aquí las esporas están por todas partes.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Non credo che qualcuno abbia mai fatto una cosa così stupida. Bravo!', de: 'Hier Ġużè. Ich glaube nicht, dass jemals jemand etwas so Dummes gemacht hat. Bravo!', es: 'Aquí Ġużè. No creo que nadie haya hecho nunca algo tan tonto. ¡Bravo!' },
        { mark: 'hall', before: 20, it: 'Guarda il soffitto: le spirali rosse sembrano che si muovano. Spero che sia solo la luce.', de: 'Schau an die Decke: Die roten Spiralen scheinen sich zu bewegen. Ich hoffe, es ist nur das Licht.', es: 'Mira el techo: parece que las espirales rojas se muevan. Espero que sea solo la luz.' },
        { f: 0.48, it: 'Nonna vuole che tu le porti una pietra rossa. Io no: lascia tutto com\'è!', de: 'Nonna will, dass du ihr einen roten Stein mitbringst. Ich nicht: Lass alles, wie es ist!', es: 'Nonna quiere que le lleves una piedra roja. Yo no: ¡déjalo todo como está!' },
        { mark: 'stairs', before: 18, it: 'Scale scavate nella roccia. Scendi piano, è meglio che tu non voli qui dentro.', de: 'In den Fels gehauene Treppen. Fahr langsam hinunter, es ist besser, wenn du hier drinnen nicht fliegst.', es: 'Escaleras excavadas en la roca. Baja despacio, es mejor que no vueles aquí dentro.' },
        { f: 0.9, it: 'Sento un\'eco che non è la mia voce. Bisogna che tu vada avanti prima che risponda.', de: 'Ich höre ein Echo, das nicht meine Stimme ist. Du musst weiterfahren, bevor es antwortet.', es: 'Oigo un eco que no es mi voz. Hace falta que sigas antes de que responda.' }
      ],
      enemySrc: [E('spora', 0.08, 5, 7), E('pipistrello', 0.18, 3, 3), E('ragno', 0.3, 3, 14), E('spora', 0.42, 5, 7), E('talpa', 0.52, 2, 16), E('pipistrello', 0.64, 3, 3), E('minatore', 0.74, 2, 9), E('ragno', 0.84, 2, 16), E('pipistrello', 0.92, 3, 3)],
      deco: DECO_HYPO, decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Ipogeo di Ħal Saflieni – Patrimonio dell\'umanità', 'Hypogäum von Ħal Saflieni – Welterbe', 'Hipogeo de Ħal Saflieni – Patrimonio de la humanidad'),
          descent(6, 40),
          run(10), mark('hall'), hills(R(40, 46), 2.2, 2),
          run(10), rocks(28, 4, 0.6),
          run(10),
          jump(26, 1, 1.8, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(14, 0.03), S('galleria'),
          tunnel(44, 2, { clearance: 3.6, style: 'cave' }),
          run(10), mark('stairs'), stairs(10, -0.3, 1.4),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), whoops(8, 0.55, 4.4),
          run(10), climb(6, 36),
          run(10), bastion(5, { pad: 7 }),
          run(12, 0.03), S('frena'),
          dive({ D0: 3, over: 'chasm' }),
          run(12), oil(16, 0.8),
          run(10),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, over: 'chasm' }),
          run(20)
        ];
      }
    },
    {
      id: 'sala_oracolo', place: 'Ħal Saflieni – Oracolo', mapPos: { x: 76, y: 73 }, theme: 'hypogeum',
      name: { it: 'L\'Ipogeo – La Sala dell\'Oracolo', de: 'Das Hypogäum – Der Orakelraum', es: 'El hipogeo – La Sala del Oráculo' },
      palette: pal(PAL_HYPO, { skyBottom: '#301014', mid: '#5a2418' }), seed: 43019, difficulty: 10, topic: 'sottoterra', grammar: 'condizionale', sea: null, chase: null, wind: UNDER_WIND,
      briefing: {
        it: 'Nella Sala dell\'Oracolo c\'è una nicchia nella parete: se parli lì dentro con voce bassa, la tua voce rimbomba in tutto l\'Ipogeo. Gli antichi forse ci parlavano con gli dei. Oggi ci parla qualcun altro: una voce di ruggine che ripete il tuo nome. Io non risponderei. Tu passeresti in fretta, vero?',
        de: 'Im Orakelraum gibt es eine Nische in der Wand: Wenn du dort mit tiefer Stimme sprichst, hallt deine Stimme durch das ganze Hypogäum. Die Alten sprachen dort vielleicht mit den Göttern. Heute spricht dort jemand anderes: eine Stimme aus Rost, die deinen Namen wiederholt. Ich würde nicht antworten. Du würdest schnell vorbeifahren, oder?',
        es: 'En la Sala del Oráculo hay un nicho en la pared: si hablas ahí dentro con voz grave, tu voz retumba por todo el hipogeo. Quizá los antiguos hablaban allí con los dioses. Hoy habla otra cosa: una voz de óxido que repite tu nombre. Yo no contestaría. Tú pasarías deprisa, ¿verdad?'
      },
      recommended: { it: 'Turbo e corazza: l\'eco ti spinge e le spore bruciano.', de: 'Turbo und Panzerung: Das Echo schiebt dich und die Sporen brennen.', es: 'Turbo y blindaje: el eco te empuja y las esporas queman.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Se fossi in te, non parlerei ad alta voce. Neanche con me.', de: 'Hier Ġużè. An deiner Stelle würde ich nicht laut sprechen. Nicht einmal mit mir.', es: 'Aquí Ġużè. Yo que tú no hablaría en voz alta. Ni siquiera conmigo.' },
        { mark: 'oracle', before: 20, it: 'Ecco la nicchia dell\'Oracolo. Ascolta… «Ruggine… ruggine…». Preferirei la musica di Nonna.', de: 'Da ist die Nische des Orakels. Hör zu … „Rost … Rost …“. Mir wäre Nonnas Musik lieber.', es: 'Ahí está el nicho del Oráculo. Escucha… «Óxido… óxido…». Preferiría la música de Nonna.' },
        { f: 0.46, it: 'Nonna dice che le piacerebbe vedere l\'Ipogeo. Le ho detto: magari un altro giorno.', de: 'Nonna sagt, sie würde das Hypogäum gern sehen. Ich habe ihr gesagt: vielleicht an einem anderen Tag.', es: 'Nonna dice que le gustaría ver el hipogeo. Le he dicho: quizá otro día.' },
        { mark: 'deep', before: 20, it: 'Più giù ancora? Io mi fermerei qui. Ma tu non sei me.', de: 'Noch tiefer? Ich würde hier anhalten. Aber du bist nicht ich.', es: '¿Más abajo todavía? Yo me pararía aquí. Pero tú no eres yo.' },
        { f: 0.9, it: 'La ruggine viene dal livello più basso. Lì ci sarebbe la sua regina, dice l\'eco.', de: 'Der Rost kommt von der untersten Ebene. Dort sei seine Königin, sagt das Echo.', es: 'El óxido viene del nivel más bajo. Allí estaría su reina, dice el eco.' }
      ],
      enemySrc: [E('pipistrello', 0.08, 3, 3), E('spora', 0.18, 5, 7), E('ragno', 0.28, 3, 14), E('pipistrello', 0.38, 3, 3), E('talpa', 0.48, 2, 16), E('spora', 0.58, 5, 7), E('minatore', 0.68, 2, 9), E('pipistrello', 0.78, 3, 3), E('ragno', 0.88, 3, 14)],
      deco: DECO_HYPO, decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Sala dell\'Oracolo – Parlare piano', 'Orakelraum – Leise sprechen', 'Sala del Oráculo – Hablar bajo'),
          hills(R(40, 46), 2, 2),
          run(10), whoops(6, 0.45, 4.4),
          run(10),
          jump(26, 1, 1.6, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(12), mark('oracle'), temple(4, 0.4, 2),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(10), S('massi'), rockfall(22),
          run(14, 0.03), S('galleria'), mark('deep'),
          tunnel(60, 3, { clearance: 3.6, style: 'cave', fall: 2 }),
          run(10), rocks(28, 4, 0.6),
          run(10), climb(6, 36),
          run(8, 0.03), drop(5, { landLen: 16, landDrop: 1.5, over: 'chasm' }),
          run(10), halfpipe(3.5, 28),
          run(10), pit(3),
          run(10),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, over: 'chasm' }),
          run(20)
        ];
      }
    },
    {
      id: 'sancta_sanctorum', place: 'Ħal Saflieni – Sancta Sanctorum', mapPos: { x: 80, y: 77 }, theme: 'hypogeum',
      name: { it: 'L\'Ipogeo – Il Sancta Sanctorum', de: 'Das Hypogäum – Das Allerheiligste', es: 'El hipogeo – El sanctasanctórum' },
      palette: pal(PAL_HYPO, { skyBottom: '#34100e', ground: '#7e4c32', groundTop: '#b47a4e' }), seed: 44021, difficulty: 10, topic: 'sottoterra', grammar: 'pronomi', sea: null, chase: null, wind: UNDER_WIND,
      briefing: {
        it: 'Il Sancta Sanctorum è la stanza più segreta dell\'Ipogeo: una porta di pietra che sembra quella di un tempio, scavata nella roccia. Dietro di lei, una scala porta al terzo livello, il più profondo. Da lì sale la ruggine che ha arrugginito i Corsari, le strade e le bici di Malta. Ġużè te l\'ha detto mille volte: la ruggine si combatte alla radice. Eccola.',
        de: 'Das Allerheiligste ist der geheimste Raum des Hypogäums: ein Steintor, das wie das eines Tempels aussieht, in den Fels gehauen. Dahinter führt eine Treppe zur dritten Ebene, der tiefsten. Von dort steigt der Rost auf, der die Korsaren, die Straßen und die Fahrräder Maltas hat rosten lassen. Ġużè hat es dir tausendmal gesagt: Rost bekämpft man an der Wurzel. Da ist sie.',
        es: 'El sanctasanctórum es la sala más secreta del hipogeo: una puerta de piedra que parece la de un templo, excavada en la roca. Detrás de ella, una escalera lleva al tercer nivel, el más profundo. De allí sube el óxido que ha oxidado a los Corsarios, las calles y las bicis de Malta. Ġużè te lo ha dicho mil veces: el óxido se combate de raíz. Ahí está.'
      },
      recommended: { it: 'Tutto quello che hai. E portane un po\' anche per me. – Ġużè', de: 'Alles, was du hast. Und bring auch ein bisschen für mich mit. – Ġużè', es: 'Todo lo que tengas. Y trae un poco también para mí. – Ġużè' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè. Te lo dico una volta sola: sono fiero di te. Non dirlo a Nonna, si commuove.', de: 'Hier Ġużè. Ich sage es dir nur einmal: Ich bin stolz auf dich. Sag es Nonna nicht, sie wird sonst rührselig.', es: 'Aquí Ġużè. Te lo digo una sola vez: estoy orgulloso de ti. No se lo digas a Nonna, que se emociona.' },
        { mark: 'gate', before: 20, it: 'La porta del Sancta Sanctorum! Non toccarla. Guardala e passale accanto.', de: 'Das Tor des Allerheiligsten! Fass es nicht an. Schau es an und fahr daran vorbei.', es: '¡La puerta del sanctasanctórum! No la toques. Mírala y pasa a su lado.' },
        { f: 0.46, it: 'Nonna mi ha chiesto il microfono. Gliel\'ho dato. «Tesoro, mangia!» Ecco, te l\'ha detto.', de: 'Nonna hat mich nach dem Mikrofon gefragt. Ich habe es ihr gegeben. „Schatz, iss!“ So, jetzt hat sie es dir gesagt.', es: 'Nonna me ha pedido el micrófono. Se lo he dado. «¡Cariño, come!» Ya está, te lo ha dicho.' },
        { mark: 'stair', before: 20, it: 'La scala del terzo livello. Scendila piano, poi corri come il vento.', de: 'Die Treppe zur dritten Ebene. Fahr sie langsam hinunter, dann flitz wie der Wind.', es: 'La escalera del tercer nivel. Bájala despacio y luego corre como el viento.' },
        { f: 0.9, it: 'La sento. La Regina della Ruggine ti aspetta. E noi ti aspettiamo qui sopra, con il caffè.', de: 'Ich spüre sie. Die Königin des Rosts wartet auf dich. Und wir warten hier oben auf dich, mit Kaffee.', es: 'La noto. La Reina del Óxido te espera. Y nosotros te esperamos aquí arriba, con café.' }
      ],
      enemySrc: [E('spora', 0.06, 5, 7), E('ragno', 0.16, 3, 14), E('pipistrello', 0.26, 3, 3), E('minatore', 0.36, 2, 9), E('talpa', 0.46, 2, 16), E('spora', 0.56, 5, 7), E('pipistrello', 0.66, 3, 3), E('ragno', 0.76, 3, 14), E('cavaliere', 0.84, 2, 10), E('pipistrello', 0.92, 3, 3)],
      deco: DECO_HYPO, decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24, 0.04), SG('Sancta Sanctorum – Vietato entrare', 'Allerheiligstes – Betreten verboten', 'Sanctasanctórum – Prohibido entrar'),
          stairs(8, -0.3, 1.4),
          run(10), rocks(28, 4, 0.6),
          run(10),
          jump(26, 1, 1.8, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(12), mark('gate'), S('tempio'), temple(5, 0.4, 3),
          run(10), whoops(8, 0.55, 4.4),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(14, 0.03), S('galleria'),
          tunnel(44, 2.5, { clearance: 3.6, style: 'cave', fall: 1 }),
          run(10), S('massi'), rockfall(22),
          run(10), climb(7, 40),
          run(10), bastion(5, { pad: 7 }),
          run(12, 0.03), jump(24, 1, 2, { frac: 0.6, landLen: 14, landDrop: 1, over: 'chasm' }),
          run(10), mark('stair'), stairs(10, -0.3, 1.4),
          run(8, 0.03), S('frena'),
          dive({ D0: 3, over: 'chasm' }),
          run(12), pit(3),
          run(10),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, over: 'chasm' }),
          run(20)
        ];
      }
    },
    {
      id: 'ruggine_madre', place: 'Ħal Saflieni – Il fondo', mapPos: { x: 84, y: 75 }, theme: 'hypogeum',
      name: { it: 'Il fondo dell\'Ipogeo – La Ruggine Madre', de: 'Der Grund des Hypogäums – Die Rostmutter', es: 'El fondo del hipogeo – El Óxido Madre' },
      palette: pal(PAL_HYPO, { skyTop: '#0c0204', skyBottom: '#3a0e0a', sun: '#ff5a2a', far: '#40140e', mid: '#5e2014' }), seed: 45053, difficulty: 10, topic: 'sottoterra', grammar: 'congiuntivo', sea: null, chase: null, wind: UNDER_WIND,
      bossSrc: 'boss_regina',
      briefing: {
        it: 'Sotto il terzo livello dell\'Ipogeo non c\'è più roccia: c\'è la Ruggine Madre, un lago rosso che brilla e respira. Da qui la ruggine è salita per anni, nei motori, nelle strade, nei cuori dei Corsari. Sul lago ti aspetta la Regina della Ruggine: canta con l\'eco, sparge spore e chiama i suoi pipistrelli. Bisogna che tu la batta, perché Malta torni a brillare. Nonna e Ġużè sono alla radio. Tutta Malta è con te.',
        de: 'Unter der dritten Ebene des Hypogäums gibt es keinen Fels mehr: Dort ist die Rostmutter, ein roter See, der leuchtet und atmet. Von hier ist der Rost jahrelang aufgestiegen, in die Motoren, in die Straßen, in die Herzen der Korsaren. Auf dem See wartet die Königin des Rosts auf dich: Sie singt mit dem Echo, verstreut Sporen und ruft ihre Fledermäuse. Du musst sie besiegen, damit Malta wieder strahlt. Nonna und Ġużè sind am Funkgerät. Ganz Malta ist bei dir.',
        es: 'Debajo del tercer nivel del hipogeo ya no hay roca: está el Óxido Madre, un lago rojo que brilla y respira. Desde aquí el óxido ha subido durante años, a los motores, a las calles, a los corazones de los Corsarios. Sobre el lago te espera la Reina del Óxido: canta con el eco, esparce esporas y llama a sus murciélagos. Hace falta que la venzas, para que Malta vuelva a brillar. Nonna y Ġużè están en la radio. Toda Malta está contigo.'
      },
      recommended: { it: 'Il meglio del meglio, tutto lo stuffat e un pizzico di coraggio di Nonna.', de: 'Das Beste vom Besten, Nonnas ganzer Eintopf und eine Prise von ihrem Mut.', es: 'Lo mejor de lo mejor, todo el stuffat y una pizca del valor de Nonna.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè… e Nonna. «Tesoro, voglio che tu torni a cena.» Hai sentito? Ordini di Nonna.', de: 'Hier Ġużè … und Nonna. „Schatz, ich will, dass du zum Abendessen nach Hause kommst.“ Gehört? Befehl von Nonna.', es: 'Aquí Ġużè… y Nonna. «Cariño, quiero que vuelvas a cenar.» ¿Lo has oído? Órdenes de Nonna.' },
        { f: 0.3, it: 'Senti il lago che respira? Che schifo. Scusa, Nonna. Che… impressione.', de: 'Spürst du, wie der See atmet? Wie eklig. Entschuldige, Nonna. Wie … beeindruckend.', es: '¿Notas cómo respira el lago? Qué asco. Perdón, Nonna. Qué… impresión.' },
        { mark: 'arena0', before: 30, it: 'L\'ultima pentola di stuffat è qui. Mangiala, prima che la Regina canti.', de: 'Der letzte Topf Eintopf steht hier. Iss ihn, bevor die Königin singt.', es: 'La última olla de stuffat está aquí. Cómetela antes de que la Reina cante.' },
        { mark: 'arena0', before: -8, it: 'La Regina della Ruggine! Quando l\'eco si ferma e lei scende, colpiscila!', de: 'Die Königin des Rosts! Wenn das Echo verstummt und sie herunterkommt, triff sie!', es: '¡La Reina del Óxido! Cuando el eco se calle y ella baje, ¡golpéala!' }
      ],
      enemySrc: [E('spora', 0.06, 5, 7), E('pipistrello', 0.16, 3, 3), E('ragno', 0.28, 3, 14), E('talpa', 0.4, 2, 16), E('spora', 0.5, 5, 7), E('pipistrello', 0.6, 3, 3), E('minatore', 0.68, 2, 9)],
      deco: [['spiral_stone', 3], ['crystal', 1.5], ['fungus', 2], ['bones', 1], ['stalagmite', 1]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Il fondo – Nessuno è mai tornato', 'Der Grund – Niemand ist je zurückgekehrt', 'El fondo – Nadie ha vuelto jamás'),
          descent(5, 36),
          run(10), hills(R(36, 42), 2, 2),
          run(10), rocks(26, 4, 0.55),
          run(10),
          jump(26, 1, 1.6, { frac: 0.64, landLen: 12, landDrop: 1, over: 'chasm' }),
          run(10), S('acrobazie'), trick(2, 36), turbo(),
          run(14, 0.03), S('galleria'),
          tunnel(36, 2, { clearance: 3.6, style: 'cave' }),
          run(10), whoops(6, 0.5, 4.4),
          run(10),
          mega(28, 3, 2, 9, { wMax: 30, landDrop: 2, over: 'chasm' }),
          run(14), S('boss'),
          arena(200, 4)
        ];
      }
    }
  ];
  var CHAPTERS2 = [
    { id: 'gallerie', n: 4, world: 2, name: { it: 'Le Gallerie della Guerra', de: 'Die Kriegstunnel', es: 'Los túneles de la guerra' }, levels: [] },
    { id: 'grotte', n: 5, world: 2, name: { it: 'Le Grotte Antiche', de: 'Die uralten Höhlen', es: 'Las cuevas antiguas' }, levels: [] },
    { id: 'ipogeo', n: 6, world: 2, name: { it: 'L\'Ipogeo', de: 'Das Hypogäum', es: 'El hipogeo' }, levels: [] }
  ];
  LIST2.forEach(function (d, i) {
    var ch = CHAPTERS2[Math.min(CHAPTERS2.length - 1, Math.floor(i / 5))];
    d.n = LIST.length + i + 1; d.kind = 'level'; d.world = 2; d.chapter = ch.id; d.chapterIndex = ch.n - 1;
    ch.levels.push(d.id);
    BY_ID[d.id] = d;
    defineLazy(d);
  });

  // ------------------------------------------------------------------ WORLD 3 "Malta nel Cielo" (Malta in the sky)
  // The Rust Mother's core erupts and blasts the rider up through the island into the sky. L'Arca della Ruggine,
  // a colossal flying rust fortress, has been lifting chunks of Malta into the clouds. 15 levels (n 46..60) in
  // 3 chapters, a boss on every 5th, unlocked by ruggine_madre. Low gravity (def.gravity, 0.72 -> 0.60: the jump
  // math above is built with G x def.gravity, so every gap is fair for that gravity), gaps over the void
  // (feature.over 'void', killY = minG - 14), chain bridges, updraft fans (windzone fan:true), storms (wind
  // gusts) in chapter VIII and anti-gravity fields (rt.gravityZones, segment lowg) on the Arca in chapter IX.
  var PAL_ISOLE = { skyTop: '#3a78c8', skyBottom: '#cde8ff', sun: '#fff2c0', far: '#a3bdd8', mid: '#c9a86e', ground: '#b98f58', groundTop: '#e8cf98', rock: '#8f7050', sea: null, cloud: '#ffffff', cloudDark: '#b7c8dd' };
  var PAL_TEMP = { skyTop: '#151c2a', skyBottom: '#56647a', sun: '#d9e4ff', far: '#334055', mid: '#535a64', ground: '#6b6457', groundTop: '#9a917c', rock: '#4a4741', sea: null, cloud: '#8995a6', cloudDark: '#353e4b' };
  var PAL_ARCA = { skyTop: '#26161b', skyBottom: '#c0623a', sun: '#ffb070', far: '#56322a', mid: '#75462f', ground: '#62463a', groundTop: '#9a6847', rock: '#463027', sea: null, cloud: '#e2aa8a', cloudDark: '#774842' };
  var DECO_ISOLE = [['chain_post', 3], ['flag', 2.5], ['balloon', 1.4], ['gardjola', 0.8], ['crane', 0.6], ['prickly_pear', 1.2], ['lamp', 0.8]];
  var DECO_TEMP = [['lightning_rod', 2.5], ['windsock', 2], ['chain_post', 2.2], ['flag', 1.4], ['hangar_lamp', 1.8]];
  var DECO_ARCA = [['vent', 2.5], ['rust_pipe', 2.5], ['hangar_lamp', 2], ['deck_gun', 1.2], ['propeller', 1], ['flag', 0.8]];
  var SKY_WIND = W(-0.5, 1.5, 7, 0.2), STORM_WIND = W(-1.5, 4.5, 5, 0.5), ARCA_WIND = W(-1, 2.5, 6, 0.3);
  function lowg(len, g, n, amp) { return { t: 'lowg', len: len, g: g, whoops: n || 0, amp: amp || 0.5 }; }
  var LIST3 = [
    // ================================================================ Capitolo VII · Le Isole Volanti
    {
      id: 'bastioni_volanti', place: 'Valletta – nel cielo', mapPos: { x: 12, y: 80 }, theme: 'isole', sky: true, arca: 0.15, storm: false, gravity: 0.72, par: 60,
      name: { it: 'Valletta – I bastioni volanti', de: 'Valletta – Die fliegenden Bastionen', es: 'La Valeta – Los bastiones voladores' },
      palette: pal(PAL_ISOLE), seed: 46061, difficulty: 10, topic: 'cielo', grammar: 'passato_prossimo', sea: null, chase: null, wind: SKY_WIND,
      briefing: {
        it: "La Ruggine Madre è esplosa e ti ha sparato in cielo! Sotto di te non c'è più il mare: ci sono le nuvole. I bastioni di Valletta galleggiano nel vento, legati con catene enormi. Lassù, lontano, una fortezza di ruggine vola e solleva pezzi di Malta: l'Arca della Ruggine. Qui si pesa di meno: i salti sono lunghi. Ma se cadi nel vuoto… nessuno ti prende.",
        de: "Die Rostmutter ist explodiert und hat dich in den Himmel geschossen! Unter dir ist kein Meer mehr: Da sind die Wolken. Die Bastionen von Valletta schweben im Wind, festgebunden mit riesigen Ketten. Weit oben fliegt eine Festung aus Rost und hebt Stücke von Malta hoch: die Rost-Arche. Hier wiegt man weniger: Die Sprünge sind lang. Aber wenn du ins Leere fällst … fängt dich niemand auf.",
        es: "¡El Óxido Madre ha explotado y te ha lanzado al cielo! Debajo de ti ya no está el mar: están las nubes. Los bastiones de La Valeta flotan en el viento, atados con cadenas enormes. Allá arriba, lejos, una fortaleza de óxido vuela y levanta trozos de Malta: el Arca del Óxido. Aquí se pesa menos: los saltos son largos. Pero si caes al vacío… nadie te recoge."
      },
      recommended: { it: 'Freni buoni e un motore che tira: in volo si va lontano, ma bisogna arrivare sul bordo giusto.', de: 'Gute Bremsen und ein kräftiger Motor: In der Luft kommt man weit, aber man muss die richtige Kante treffen.', es: 'Buenos frenos y un motor con fuerza: en el aire se llega lejos, pero hay que caer en el borde correcto.' },
      radioSrc: [
        { f: 0.02, it: "Qui Ġużè! Ti vedo col binocolo… sei SOPRA Valletta? Nonna è svenuta. No, si è solo seduta.", de: "Hier Ġużè! Ich sehe dich mit dem Fernglas … du bist ÜBER Valletta? Nonna ist ohnmächtig geworden. Nein, sie hat sich nur hingesetzt.", es: "¡Aquí Ġużè! Te veo con los prismáticos… ¿estás ENCIMA de La Valeta? Nonna se ha desmayado. No, solo se ha sentado." },
        { mark: 'catene', before: 18, it: "Il ponte di catene si muove un po'. Non frenare sopra: vai dritto!", de: "Die Kettenbrücke wackelt ein bisschen. Bremse nicht darauf: Fahr geradeaus!", es: "El puente de cadenas se mueve un poco. No frenes encima: ¡sigue recto!" },
        { f: 0.42, it: "Qui la gravità è più leggera. Ho lanciato una chiave inglese dalla finestra: è ancora in aria.", de: "Hier ist die Schwerkraft leichter. Ich habe einen Schraubenschlüssel aus dem Fenster geworfen: Er ist immer noch in der Luft.", es: "Aquí la gravedad es más ligera. He tirado una llave inglesa por la ventana: todavía está en el aire." },
        { mark: 'ventola', before: 20, it: "Vedi le ventole sotto i salti? L'aria ti spinge su. Sono dell'Arca, ma oggi lavorano per te.", de: "Siehst du die Ventilatoren unter den Sprüngen? Die Luft drückt dich nach oben. Sie gehören der Arche, aber heute arbeiten sie für dich.", es: "¿Ves los ventiladores debajo de los saltos? El aire te empuja hacia arriba. Son del Arca, pero hoy trabajan para ti." },
        { f: 0.9, it: "Nonna dice: «Se è in cielo, almeno torna per cena con le nuvole.» Non ho capito, ma sbrigati.", de: "Nonna sagt: „Wenn er schon im Himmel ist, soll er wenigstens mit den Wolken zum Abendessen kommen.“ Ich habe es nicht verstanden, aber beeil dich.", es: "Nonna dice: «Si está en el cielo, que por lo menos vuelva con las nubes para cenar.» No lo he entendido, pero date prisa." }
      ],
      enemySrc: [E('gabbiano', 0.1, 3, 9), E('zeppelin', 0.22, 1, 10), E('predone', 0.34, 2, 8), E('aquilone', 0.46, 2, 14), E('gabbiano', 0.58, 3, 9), E('paracadutista', 0.7, 2, 14), E('zeppelin', 0.84, 1, 10)],
      deco: DECO_ISOLE, decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Valletta – Altitudine 1000 metri', 'Valletta – Höhe 1000 Meter', 'La Valeta – Altitud 1000 metros'), deco('gardjola', 8),
          hills(R(36, 42), 1.2, 2),
          run(12), jump(22, 0.9, 1.4, { frac: 0.6, landLen: 12, landDrop: 1, updraft: 4 }),
          run(10), whoops(5, 0.45, 4.4),
          run(12), mark('catene'), bridge(18, 0.7),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(1.8, 32),
          run(10), rocks(22, 3, 0.5),
          run(12), mark('ventola'), jump(24, 1, 1.8, { frac: 0.62, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), bastion(4.5, { pad: 7 }),
          run(10), climb(4, 30), run(8, 0.03), drop(4.5, { landLen: 16, landDrop: 1.5, updraft: 4 }),
          run(12), bridge(14, 0.5),
          run(10), turbo(),
          run(12),
          mega(26, 2.4, 2, 8, { landDrop: 2, updraft: 4 }),
          run(32)
        ];
      }
    },
    {
      id: 'mdina_sospesa', place: 'Mdina – nel cielo', mapPos: { x: 22, y: 70 }, theme: 'isole', sky: true, arca: 0.2, storm: false, gravity: 0.70, par: 57,
      name: { it: 'Mdina – La città sospesa', de: 'Mdina – Die schwebende Stadt', es: 'Mdina – La ciudad suspendida' },
      palette: pal(PAL_ISOLE, { skyBottom: '#d9e6f5', groundTop: '#efd8a6' }), seed: 47071, difficulty: 10, topic: 'cielo', grammar: 'imperfetto', sea: null, chase: null, wind: SKY_WIND,
      briefing: {
        it: "Mdina si chiama «la città silenziosa». Oggi è anche la città sospesa: l'Arca l'ha strappata dalla collina e ora gira lenta tra le nuvole, con le sue mura e i suoi vicoli stretti. Le campane suonano da sole quando passa il vento. Attraversa la città da una porta all'altra e salta da un quartiere volante al prossimo.",
        de: "Mdina nennt man „die stille Stadt“. Heute ist sie auch die schwebende Stadt: Die Arche hat sie vom Hügel gerissen, und jetzt dreht sie sich langsam zwischen den Wolken, mit ihren Mauern und engen Gassen. Die Glocken läuten von allein, wenn der Wind vorbeizieht. Durchquere die Stadt von einem Tor zum anderen und spring von einem fliegenden Viertel zum nächsten.",
        es: "A Mdina la llaman «la ciudad silenciosa». Hoy también es la ciudad suspendida: el Arca la ha arrancado de la colina y ahora gira despacio entre las nubes, con sus murallas y sus callejones estrechos. Las campanas suenan solas cuando pasa el viento. Cruza la ciudad de una puerta a la otra y salta de un barrio volante al siguiente."
      },
      recommended: { it: 'Sospensioni morbide: i vicoli hanno gradini dappertutto.', de: 'Weiche Federung: In den Gassen sind überall Stufen.', es: 'Suspensión blanda: los callejones tienen escalones por todas partes.' },
      radioSrc: [
        { f: 0.02, it: "Quando ero piccolo, a Mdina andavamo a piedi la domenica. Non volava, allora. Ne sono sicuro.", de: "Als ich klein war, sind wir sonntags zu Fuß nach Mdina gegangen. Damals flog es nicht. Da bin ich mir sicher.", es: "Cuando era pequeño, íbamos a Mdina a pie los domingos. Entonces no volaba. Estoy seguro." },
        { mark: 'porta', before: 16, it: "La porta principale! Una volta c'era una guardia. Oggi c'è solo un gabbiano con l'elmetto.", de: "Das Haupttor! Früher stand hier eine Wache. Heute steht hier nur eine Möwe mit Helm.", es: "¡La puerta principal! Antes había un guardia. Hoy solo hay una gaviota con casco." },
        { f: 0.45, it: "Nonna chiede se in cielo ci sono fruttivendoli. Le ho detto di no. Era delusa.", de: "Nonna fragt, ob es im Himmel Obsthändler gibt. Ich habe nein gesagt. Sie war enttäuscht.", es: "Nonna pregunta si en el cielo hay fruterías. Le he dicho que no. Se ha quedado decepcionada." },
        { mark: 'vicoli', before: 18, it: "I vicoli erano stretti per rompere il vento e le frecce. Ora rompono le tue ruote. Piano sui gradini!", de: "Die Gassen waren eng, um den Wind und die Pfeile zu bremsen. Jetzt bremsen sie deine Räder. Langsam auf den Stufen!", es: "Los callejones eran estrechos para frenar el viento y las flechas. Ahora frenan tus ruedas. ¡Despacio en los escalones!" },
        { f: 0.9, it: "Vedo la porta dei Greci. Esci di là e sei fuori dalla città. Che bel panorama, eh?", de: "Ich sehe das Griechentor. Fahr dort raus, und du bist aus der Stadt. Schöne Aussicht, oder?", es: "Veo la puerta de los Griegos. Sal por ahí y estarás fuera de la ciudad. Qué vistas, ¿eh?" }
      ],
      enemySrc: [E('paracadutista', 0.1, 2, 14), E('gabbiano', 0.2, 3, 9), E('aquilone', 0.32, 2, 14), E('zeppelin', 0.44, 1, 10), E('predone', 0.56, 3, 7), E('aquilone', 0.68, 2, 14), E('paracadutista', 0.8, 3, 12), E('gabbiano', 0.9, 3, 9)],
      deco: [['flag', 2.5], ['chain_post', 2.5], ['balcony', 2], ['lamp', 2], ['church', 0.5], ['balloon', 1], ['gardjola', 0.5]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Mdina – Città silenziosa', 'Mdina – Stille Stadt', 'Mdina – Ciudad silenciosa'),
          climb(4, 32),
          run(10), mark('porta'), stairs(8, 0.3, 1.5),
          run(12), jump(24, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 4 }),
          run(10), mark('vicoli'), stairs(10, -0.3, 1.4),
          run(10), whoops(6, 0.45, 4.4),
          run(12), rickety(16, 0.8),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(10), wrecks(2),
          run(12), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), hills(R(34, 40), 1.4, 2),
          run(10), turbo(),
          run(12), bridge(20, 0.9),
          run(12),
          mega(26, 2.4, 2, 8, { landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'finestra_azzurra', place: 'Dwejra – nel cielo', mapPos: { x: 10, y: 58 }, theme: 'isole', sky: true, arca: 0.25, storm: false, gravity: 0.68, par: 58,
      name: { it: 'Dwejra – Le pietre della Finestra Azzurra', de: 'Dwejra – Die Steine des Azurfensters', es: 'Dwejra – Las piedras de la Ventana Azul' },
      palette: pal(PAL_ISOLE, { skyTop: '#2f6fc4', mid: '#c0a070', ground: '#c39a62', groundTop: '#f0d6a0' }), seed: 48081, difficulty: 10, topic: 'cielo', grammar: 'comparativi', sea: null, chase: null, wind: W(-1, 2, 6, 0.3),
      briefing: {
        it: "La Finestra Azzurra di Gozo era un grande arco di pietra sul mare. Nel 2017 una tempesta l'ha fatta cadere. Ma l'Arca ha pescato le pietre dal fondo e ora volano in cielo, una dopo l'altra, come i gradini di una scala rotta. È il percorso più vuoto finora: tra una pietra e l'altra ci sono solo nuvole.",
        de: "Das Azurfenster auf Gozo war ein großer Steinbogen über dem Meer. 2017 hat ein Sturm es einstürzen lassen. Aber die Arche hat die Steine vom Grund gefischt, und jetzt fliegen sie am Himmel, einer nach dem anderen, wie die Stufen einer kaputten Treppe. Es ist die leerste Strecke bisher: Zwischen den Steinen gibt es nur Wolken.",
        es: "La Ventana Azul de Gozo era un gran arco de piedra sobre el mar. En 2017 una tormenta la derribó. Pero el Arca ha pescado las piedras del fondo y ahora vuelan en el cielo, una tras otra, como los peldaños de una escalera rota. Es el recorrido más vacío hasta ahora: entre una piedra y otra solo hay nubes."
      },
      recommended: { it: 'Velocità e coraggio: le pietre sono più lontane delle isole di prima.', de: 'Tempo und Mut: Die Steine liegen weiter auseinander als die Inseln vorher.', es: 'Velocidad y valor: las piedras están más lejos que las islas de antes.' },
      radioSrc: [
        { f: 0.02, it: "La Finestra Azzurra! Ci ho portato Nonna in barca nel 1985. Era più grande di una chiesa.", de: "Das Azurfenster! Ich habe Nonna 1985 mit dem Boot hingebracht. Es war größer als eine Kirche.", es: "¡La Ventana Azul! Llevé a Nonna en barca en 1985. Era más grande que una iglesia." },
        { mark: 'arco', before: 18, it: "Queste pietre sono più vecchie di tutte le case di Malta. Trattale con rispetto. E non cadere.", de: "Diese Steine sind älter als alle Häuser von Malta. Behandle sie mit Respekt. Und fall nicht runter.", es: "Estas piedras son más viejas que todas las casas de Malta. Trátalas con respeto. Y no te caigas." },
        { f: 0.4, it: "Più salti, più vento. Più vento, più ventole. Più ventole… più rumore. Che mal di testa.", de: "Je mehr Sprünge, desto mehr Wind. Je mehr Wind, desto mehr Ventilatoren. Je mehr Ventilatoren … desto mehr Lärm. Was für Kopfweh.", es: "Cuantos más saltos, más viento. Cuanto más viento, más ventiladores. Cuantos más ventiladores… más ruido. Qué dolor de cabeza." },
        { mark: 'scala', before: 16, it: "Ecco la scala rotta: pietra, nuvola, pietra. Dai gas prima del bordo, non sopra!", de: "Da ist die kaputte Treppe: Stein, Wolke, Stein. Gib vor der Kante Gas, nicht darüber!", es: "Ahí está la escalera rota: piedra, nube, piedra. ¡Acelera antes del borde, no encima!" },
        { f: 0.9, it: "Hai visto l'Arca? È più vicina di ieri. Ha un'ombra grande come Gozo.", de: "Hast du die Arche gesehen? Sie ist näher als gestern. Ihr Schatten ist so groß wie Gozo.", es: "¿Has visto el Arca? Está más cerca que ayer. Tiene una sombra tan grande como Gozo." }
      ],
      enemySrc: [E('aquilone', 0.1, 2, 14), E('gabbiano', 0.2, 3, 9), E('zeppelin', 0.3, 1, 10), E('paracadutista', 0.42, 2, 14), E('aquilone', 0.54, 3, 12), E('gabbiano', 0.66, 3, 9), E('zeppelin', 0.78, 2, 14), E('paracadutista', 0.88, 2, 14)],
      deco: [['chain_post', 3], ['flag', 2], ['prickly_pear', 2], ['balloon', 1.2], ['gardjola', 0.6], ['skull_rock', 0.8]], decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Dwejra – Pietre in volo', 'Dwejra – Fliegende Steine', 'Dwejra – Piedras en vuelo'),
          hills(R(30, 36), 1, 2),
          run(10), jump(22, 0.9, 1.2, { frac: 0.6, landLen: 12, landDrop: 0.8, updraft: 4 }),
          run(10), mark('arco'), rocks(22, 3, 0.5),
          run(10), jump(24, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 4 }),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(12), bridge(22, 1),
          run(10), mark('scala'), jump(24, 1, 0.6, { frac: 0.6, landLen: 10, landDrop: 0.6, updraft: 4 }),
          run(8), jump(24, 1, 0.6, { frac: 0.6, landLen: 10, landDrop: 0.6, updraft: 4 }),
          run(8), jump(26, 1.1, 1.2, { frac: 0.62, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), climb(4, 30), run(8, 0.03), drop(5, { landLen: 16, landDrop: 1.5, updraft: 4 }),
          run(10), turbo(),
          run(12),
          mega(28, 2.8, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'gru_del_porto', place: 'Grand Harbour – nel cielo', mapPos: { x: 24, y: 48 }, theme: 'isole', sky: true, arca: 0.3, storm: false, gravity: 0.68, par: 57,
      name: { it: 'Grand Harbour – Le gru volanti', de: 'Grand Harbour – Die fliegenden Kräne', es: 'Grand Harbour – Las grúas voladoras' },
      palette: pal(PAL_ISOLE, { skyBottom: '#f3d3a8', sun: '#ffd38a', far: '#a4a6b8', mid: '#9c8466' }), seed: 49091, difficulty: 10, topic: 'cielo', grammar: 'preposizioni', sea: null, chase: null, wind: W(-1, 2.5, 6, 0.3),
      briefing: {
        it: "Le gru del Grand Harbour hanno caricato navi per cento anni. Ora l'Arca le usa per caricare… Malta. Le banchine volano in fila, legate da catene, e i container pendono sopra il vuoto. I Corsari hanno messo zeppelin dappertutto. Ġużè dice che se riesci a passare il porto, vedrai la coffa del Gabbiere: la vedetta dell'Arca.",
        de: "Die Kräne des Grand Harbour haben hundert Jahre lang Schiffe beladen. Jetzt benutzt die Arche sie, um … Malta zu verladen. Die Kais fliegen in einer Reihe, mit Ketten verbunden, und die Container hängen über dem Abgrund. Die Korsaren haben überall Zeppeline verteilt. Ġużè sagt: Wenn du den Hafen schaffst, siehst du den Mastkorb des Ausgucks: den Späher der Arche.",
        es: "Las grúas del Grand Harbour han cargado barcos durante cien años. Ahora el Arca las usa para cargar… Malta. Los muelles vuelan en fila, atados con cadenas, y los contenedores cuelgan sobre el vacío. Los corsarios han puesto zepelines por todas partes. Ġużè dice que si consigues pasar el puerto, verás la cofa del Vigía: el centinela del Arca."
      },
      recommended: { it: "Un'arma che colpisce in alto: gli zeppelin non scendono a salutare.", de: 'Eine Waffe, die nach oben trifft: Die Zeppeline kommen nicht zum Grüßen herunter.', es: 'Un arma que dispare hacia arriba: los zepelines no bajan a saludar.' },
      radioSrc: [
        { f: 0.02, it: "Il porto! Mio zio lavorava su quella gru, la terza. Salutala da parte sua.", de: "Der Hafen! Mein Onkel hat auf diesem Kran gearbeitet, dem dritten. Grüß ihn von ihm.", es: "¡El puerto! Mi tío trabajaba en esa grúa, la tercera. Salúdala de su parte." },
        { mark: 'banchina', before: 18, it: "Sopra la banchina, sotto la gru, dentro la nuvola. Tu stai in mezzo. Sempre in mezzo!", de: "Über dem Kai, unter dem Kran, in der Wolke. Du bleibst in der Mitte. Immer in der Mitte!", es: "Encima del muelle, debajo de la grúa, dentro de la nube. Tú quédate en medio. ¡Siempre en medio!" },
        { f: 0.4, it: "Zeppelin a ore dodici! Quando vedi il cerchio rosso sulla strada, non starci sopra.", de: "Zeppelin auf zwölf Uhr! Wenn du den roten Kreis auf der Straße siehst, bleib nicht darauf.", es: "¡Zepelín a las doce! Cuando veas el círculo rojo en la carretera, no te quedes encima." },
        { mark: 'container', before: 16, it: "Container rotti! Dentro c'erano pastizzi per tutta Malta. Ora volano. Che spreco.", de: "Kaputte Container! Darin waren Pastizzi für ganz Malta. Jetzt fliegen sie. Was für eine Verschwendung.", es: "¡Contenedores rotos! Dentro había pastizzi para toda Malta. Ahora vuelan. Qué desperdicio." },
        { f: 0.9, it: "La vedo, la coffa del Gabbiere. È in cima a un albero di nave con le gambe. Le gambe!", de: "Ich sehe ihn, den Mastkorb des Ausgucks. Er sitzt oben auf einem Schiffsmast mit Beinen. Beinen!", es: "La veo, la cofa del Vigía. Está en lo alto de un mástil de barco con patas. ¡Con patas!" }
      ],
      enemySrc: [E('zeppelin', 0.08, 1, 10), E('gabbiano', 0.18, 3, 9), E('predone', 0.28, 2, 8), E('paracadutista', 0.38, 3, 12), E('zeppelin', 0.5, 2, 14), E('aquilone', 0.62, 2, 14), E('buggy', 0.72, 1, 10), E('paracadutista', 0.82, 2, 14), E('zeppelin', 0.9, 1, 10)],
      deco: [['crane', 2.5], ['chain_post', 3], ['flag', 2], ['balloon', 1], ['lamp', 1.5], ['wreck', 0.8]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Grand Harbour – Zona portuale', 'Grand Harbour – Hafengebiet', 'Grand Harbour – Zona portuaria'), deco('crane', 6),
          hills(R(30, 36), 0.9, 2),
          run(10), mark('banchina'), bridge(20, 0.8),
          run(10), wrecks(2),
          run(12), jump(24, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 4 }),
          run(10), boostpad(5),
          run(8), mark('container'), blocks(3, 1),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(12), rickety(18, 1),
          run(10), oil(14, 0.7),
          run(10), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), bastion(5, { pad: 7 }),
          run(12), turbo(),
          run(10), bridge(16, 0.6),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'nido_gabbiere', place: 'La coffa', mapPos: { x: 16, y: 36 }, theme: 'isole', sky: true, arca: 0.35, storm: false, gravity: 0.66, par: 99,
      name: { it: 'La coffa del Gabbiere', de: 'Der Mastkorb des Ausgucks', es: 'La cofa del Vigía' },
      palette: pal(PAL_ISOLE, { skyTop: '#2c62b0', skyBottom: '#f6c98e', sun: '#ffc56a', mid: '#a7865c' }), seed: 50101, difficulty: 10, topic: 'cielo', grammar: 'imperativo', sea: null, chase: null, wind: W(-1, 2.5, 6, 0.3),
      bossSrc: 'boss_gabbiere',
      briefing: {
        it: "In cima alle Isole Volanti c'è la coffa del Gabbiere: un vecchio albero di nave arrugginito che cammina su quattro gambe di gru. Lassù il Gabbiere guarda tutto con il suo cannocchiale enorme e avvisa l'Arca. Se lo batti, l'Arca diventa cieca. Attento: con il cannocchiale concentra il sole, lancia ancore e reti, e chiama i suoi gabbiani di latta.",
        de: "Ganz oben auf den schwebenden Inseln ist der Mastkorb des Ausgucks: ein alter, rostiger Schiffsmast, der auf vier Kranbeinen läuft. Von dort beobachtet der Ausguck alles mit seinem riesigen Fernrohr und warnt die Arche. Wenn du ihn besiegst, wird die Arche blind. Vorsicht: Mit dem Fernrohr bündelt er die Sonne, er wirft Anker und Netze und ruft seine Blechmöwen.",
        es: "En lo alto de las Islas Voladoras está la cofa del Vigía: un viejo mástil de barco oxidado que camina sobre cuatro patas de grúa. Desde allí el Vigía lo mira todo con su catalejo enorme y avisa al Arca. Si lo vences, el Arca se queda ciega. Cuidado: con el catalejo concentra el sol, lanza anclas y redes y llama a sus gaviotas de hojalata."
      },
      recommended: { it: 'Armatura e velocità: dove il sole brucia la strada, non fermarti.', de: 'Panzerung und Tempo: Wo die Sonne die Straße verbrennt, halte nicht an.', es: 'Armadura y velocidad: donde el sol quema la carretera, no te pares.' },
      radioSrc: [
        { f: 0.02, it: "Qui Ġużè. Ho portato Nonna in terrazza col binocolo. Dice che il Gabbiere ha la faccia di suo cugino.", de: "Hier Ġużè. Ich habe Nonna mit dem Fernglas auf die Terrasse gebracht. Sie sagt, der Ausguck hat das Gesicht ihres Cousins.", es: "Aquí Ġużè. He llevado a Nonna a la terraza con los prismáticos. Dice que el Vigía tiene la cara de su primo." },
        { f: 0.32, it: "Prendi le ventole, salta lontano e non guardare giù. Giù ci sono solo nuvole. Ok, guarda pure.", de: "Nimm die Ventilatoren mit, spring weit und schau nicht nach unten. Unten sind nur Wolken. Na gut, schau ruhig.", es: "Aprovecha los ventiladores, salta lejos y no mires abajo. Abajo solo hay nubes. Vale, mira si quieres." },
        { mark: 'arena0', before: 30, it: "Ecco lo stuffat di Nonna, l'ha mandato con un piccione. Mangialo prima della coffa!", de: "Da ist Nonnas Eintopf, sie hat ihn mit einer Taube geschickt. Iss ihn vor dem Mastkorb!", es: "Ahí está el stuffat de Nonna, lo ha mandado con una paloma. ¡Cómetelo antes de la cofa!" },
        { mark: 'arena0', before: -8, it: "Il Gabbiere! Quando il cannocchiale si spegne e la coffa scende, colpiscilo!", de: "Der Ausguck! Wenn das Fernrohr erlischt und der Mastkorb herunterkommt, triff ihn!", es: "¡El Vigía! Cuando el catalejo se apague y la cofa baje, ¡golpéalo!" }
      ],
      enemySrc: [E('gabbiano', 0.08, 3, 9), E('aquilone', 0.18, 2, 14), E('zeppelin', 0.28, 1, 10), E('paracadutista', 0.38, 2, 14), E('gabbiano', 0.48, 3, 9), E('aquilone', 0.58, 2, 14), E('zeppelin', 0.66, 1, 10)],
      deco: DECO_ISOLE, decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('La coffa – Vedetta dell\'Arca', 'Der Mastkorb – Späher der Arche', 'La cofa – Vigía del Arca'),
          hills(R(30, 36), 1.1, 2),
          run(10), jump(24, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 4 }),
          run(10), whoops(5, 0.45, 4.4),
          run(12), bridge(20, 0.9),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34), turbo(),
          run(10), rocks(20, 3, 0.5),
          run(12), jump(26, 1.1, 1.8, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(14), S('boss'),
          arena(200, 4)
        ];
      }
    },
    // ================================================================ Capitolo VIII · La Tempesta
    {
      id: 'fronte_temporale', place: 'Il fronte', mapPos: { x: 36, y: 28 }, theme: 'tempesta', sky: true, arca: 0.4, storm: true, gravity: 0.70, par: 54,
      name: { it: 'Il fronte del temporale', de: 'Die Gewitterfront', es: 'El frente de la tormenta' },
      palette: pal(PAL_TEMP), seed: 51111, difficulty: 10, topic: 'cielo', grammar: 'futuro', sea: null, chase: null, wind: STORM_WIND,
      briefing: {
        it: "Il Gabbiere è caduto e l'Arca non vede più bene. Allora si nasconde: ha acceso una tempesta intorno a sé. Davanti a te c'è un muro di nuvole nere, fulmini e vento che cambia ogni secondo. Le raffiche ti spingeranno avanti e indietro. I nembi di ruggine, piccole nuvole cattive, colpiranno la strada con i fulmini: guarda dove si illumina e scappa.",
        de: "Der Ausguck ist gefallen, und die Arche sieht nicht mehr gut. Also versteckt sie sich: Sie hat einen Sturm um sich herum entfacht. Vor dir steht eine Wand aus schwarzen Wolken, Blitzen und Wind, der sich jede Sekunde dreht. Die Böen werden dich vor und zurück schieben. Die Rost-Gewitterwolken, kleine böse Wolken, werden mit Blitzen auf die Straße schlagen: Schau, wo es aufleuchtet, und hau ab.",
        es: "El Vigía ha caído y el Arca ya no ve bien. Así que se esconde: ha encendido una tormenta a su alrededor. Delante de ti hay un muro de nubes negras, rayos y un viento que cambia cada segundo. Las ráfagas te empujarán hacia delante y hacia atrás. Las nubes de óxido, pequeñas nubes malas, golpearán la carretera con rayos: mira dónde se ilumina y escapa."
      },
      recommended: { it: 'Peso e aderenza: le raffiche alzano le bici leggere.', de: 'Gewicht und Grip: Die Böen heben leichte Räder an.', es: 'Peso y agarre: las ráfagas levantan las bicis ligeras.' },
      radioSrc: [
        { f: 0.02, it: "Qui Ġużè… la radio fa krrrr. Se senti krrrr, sono io. Se senti BUM, è un fulmine.", de: "Hier Ġużè … das Funkgerät macht krrrr. Wenn du krrrr hörst, bin ich das. Wenn du BUMM hörst, ist es ein Blitz.", es: "Aquí Ġużè… la radio hace krrrr. Si oyes krrrr, soy yo. Si oyes BUM, es un rayo." },
        { mark: 'raffica', before: 16, it: "Raffica in arrivo! Il vento ti spingerà indietro: tieni il gas e la testa bassa.", de: "Böe im Anmarsch! Der Wind wird dich zurückdrücken: Halt das Gas und den Kopf unten.", es: "¡Llega una ráfaga! El viento te empujará hacia atrás: mantén el gas y la cabeza baja." },
        { f: 0.45, it: "Nonna ha chiuso le finestre e acceso le candele. Dice che domani pioverà ruggine. Ha sempre ragione, purtroppo.", de: "Nonna hat die Fenster zugemacht und Kerzen angezündet. Sie sagt, morgen wird es Rost regnen. Leider hat sie immer recht.", es: "Nonna ha cerrado las ventanas y ha encendido velas. Dice que mañana lloverá óxido. Por desgracia, siempre tiene razón." },
        { mark: 'ponte', before: 18, it: "Il ponte di catene balla col vento. Aspetta la raffica a favore, poi vai!", de: "Die Kettenbrücke tanzt im Wind. Warte auf die Rückenwind-Böe, dann los!", es: "El puente de cadenas baila con el viento. Espera la ráfaga a favor y luego ¡adelante!" },
        { f: 0.9, it: "Oltre il fronte c'è una vecchia pista. Ta' Qali. Lì atterreranno i tuoi pensieri. E tu, spero.", de: "Hinter der Front liegt eine alte Piste. Ta' Qali. Dort werden deine Gedanken landen. Und du, hoffe ich.", es: "Detrás del frente hay una vieja pista. Ta' Qali. Allí aterrizarán tus pensamientos. Y tú, espero." }
      ],
      enemySrc: [E('nembo', 0.1, 1, 12), E('aquilone', 0.2, 2, 14), E('nembo', 0.3, 2, 16), E('arpionista', 0.42, 1, 10), E('gabbiano', 0.52, 3, 9), E('nembo', 0.62, 2, 16), E('aquilone', 0.74, 2, 14), E('arpionista', 0.86, 1, 10)],
      deco: DECO_TEMP, decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Attenzione: fronte temporalesco', 'Achtung: Gewitterfront', 'Atención: frente de tormenta'), deco('lightning_rod', 6),
          hills(R(32, 38), 1, 2),
          run(10), jump(24, 1, 1.4, { frac: 0.6, landLen: 12, landDrop: 1, updraft: 4 }),
          run(10), mark('raffica'), SG('Raffiche di vento', 'Windböen', 'Ráfagas de viento'), gust(46, -4.5),
          run(10), whoops(6, 0.45, 4.4),
          run(12), mark('ponte'), bridge(20, 1),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(10), rocks(24, 4, 0.55),
          run(12), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), gust(40, 5),
          run(10), climb(4, 30), run(8, 0.03), drop(5, { landLen: 16, landDrop: 1.5, updraft: 4 }),
          run(10), turbo(),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'pioggia_ta_qali', place: "Ta' Qali – nel cielo", mapPos: { x: 46, y: 40 }, theme: 'tempesta', sky: true, arca: 0.5, storm: true, gravity: 0.68, par: 54,
      name: { it: "Ta' Qali – La pista nella pioggia", de: "Ta' Qali – Die Piste im Regen", es: "Ta' Qali – La pista bajo la lluvia" },
      palette: pal(PAL_TEMP, { skyBottom: '#5e6c7e', groundTop: '#8e8a80' }), seed: 52121, difficulty: 10, topic: 'cielo', grammar: 'riflessivi', sea: null, chase: null, wind: STORM_WIND,
      briefing: {
        it: "Ta' Qali era un aeroporto durante la guerra, poi un mercato di artigiani e un grande parco. Ora la pista vola in mezzo al temporale, lucida di pioggia. Sull'asfalto bagnato le ruote scivolano e i freni si svegliano tardi. Gli arpionisti dell'Arca ti seguono con le loro scialuppe volanti: se ti agganciano, frena per tagliare la corda.",
        de: "Ta' Qali war im Krieg ein Flugplatz, dann ein Handwerkermarkt und ein großer Park. Jetzt fliegt die Piste mitten im Gewitter, glänzend vom Regen. Auf dem nassen Asphalt rutschen die Räder, und die Bremsen wachen spät auf. Die Harpuniere der Arche folgen dir mit ihren fliegenden Booten: Wenn sie dich einhaken, brems, um das Seil zu kappen.",
        es: "Ta' Qali fue un aeropuerto durante la guerra, luego un mercado de artesanos y un gran parque. Ahora la pista vuela en medio de la tormenta, brillante de lluvia. Sobre el asfalto mojado las ruedas resbalan y los frenos se despiertan tarde. Los arponeros del Arca te siguen con sus esquifes voladores: si te enganchan, frena para cortar la cuerda."
      },
      recommended: { it: 'Gomme che tengono e freni forti: la pista è uno specchio.', de: 'Reifen mit Grip und starke Bremsen: Die Piste ist ein Spiegel.', es: 'Neumáticos que agarren y frenos fuertes: la pista es un espejo.' },
      radioSrc: [
        { f: 0.02, it: "Ta' Qali! Ci compravo i vetri soffiati per Nonna. Ora piove su tutto. Anche su di me, dentro l'officina.", de: "Ta' Qali! Dort habe ich mundgeblasenes Glas für Nonna gekauft. Jetzt regnet es auf alles. Auch auf mich, in der Werkstatt.", es: "¡Ta' Qali! Allí compraba vidrio soplado para Nonna. Ahora llueve sobre todo. También sobre mí, dentro del taller." },
        { mark: 'pista', before: 16, it: "Pista bagnata! Non ti fermare di colpo: ti giri come una trottola.", de: "Nasse Piste! Halte nicht plötzlich an: Du drehst dich wie ein Kreisel.", es: "¡Pista mojada! No te pares de golpe: girarás como una peonza." },
        { f: 0.42, it: "Un arpionista! Se senti lo strappo, frena e la corda si spezza. Poi riparti.", de: "Ein Harpunier! Wenn du den Ruck spürst, brems, und das Seil reißt. Dann fahr wieder los.", es: "¡Un arponero! Si notas el tirón, frena y la cuerda se rompe. Luego arranca otra vez." },
        { mark: 'hangar', before: 18, it: "Un vecchio hangar senza tetto. Lì dentro almeno non ti piove in testa. Per dieci metri.", de: "Ein alter Hangar ohne Dach. Da drin regnet es dir wenigstens nicht auf den Kopf. Für zehn Meter.", es: "Un viejo hangar sin techo. Ahí dentro por lo menos no te llueve en la cabeza. Durante diez metros." },
        { f: 0.9, it: "Nonna si è messa il cappotto per guardarti alla radio. Alla radio! Si emoziona.", de: "Nonna hat sich den Mantel angezogen, um dir im Radio zuzuschauen. Im Radio! Sie ist aufgeregt.", es: "Nonna se ha puesto el abrigo para verte por la radio. ¡Por la radio! Se emociona." }
      ],
      enemySrc: [E('arpionista', 0.1, 1, 10), E('nembo', 0.2, 2, 16), E('aquilone', 0.3, 2, 14), E('predone', 0.4, 3, 7), E('arpionista', 0.5, 1, 10), E('nembo', 0.6, 2, 16), E('zeppelin', 0.7, 1, 10), E('arpionista', 0.8, 2, 12), E('nembo', 0.9, 1, 12)],
      deco: [['windsock', 3], ['hangar_lamp', 2.5], ['lightning_rod', 1.5], ['flag', 1.5], ['chain_post', 1.5], ['wreck', 0.6]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG("Ta' Qali – Pista di decollo", "Ta' Qali – Startbahn", "Ta' Qali – Pista de despegue"), deco('windsock', 6),
          run(30, 0.02), mark('pista'), SG('Pista bagnata – Strada sdrucciolevole', 'Nasse Piste – Schleudergefahr', 'Pista mojada – Calzada resbaladiza'), oil(22, 0.6),
          run(12), boostpad(5),
          run(10), jump(24, 1, 1.4, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 4 }),
          run(10), wrecks(2),
          run(12), mark('hangar'), SG('Hangar – Accendere i fari', 'Hangar – Licht einschalten', 'Hangar – Encender las luces'),
          tunnel(36, 1, { clearance: 3.8, kind: 'wall', style: 'hangar' }),
          run(10), whoops(6, 0.5, 4.4),
          run(12), rickety(18, 1),
          run(10), gust(40, -4),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(12), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), oil(14, 0.7),
          run(10), turbo(),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'occhio_ciclone', place: 'Il ciclone', mapPos: { x: 54, y: 28 }, theme: 'tempesta', sky: true, arca: 0.55, storm: true, gravity: 0.66, par: 57,
      name: { it: "L'occhio del ciclone", de: 'Das Auge des Zyklons', es: 'El ojo del ciclón' },
      palette: pal(PAL_TEMP, { skyTop: '#101626', skyBottom: '#6c7c90', sun: '#e8f0ff', mid: '#4c535d' }), seed: 53131, difficulty: 10, topic: 'cielo', grammar: 'condizionale', sea: null, chase: null, wind: W(-2, 5, 4, 0.6),
      briefing: {
        it: "Al centro della tempesta c'è l'occhio del ciclone: un cerchio di cielo calmo, con il sole, e intorno un muro di vento che gira. Ci entri dal lato dove il vento soffia contro, attraversi la calma e esci dal lato dove ti spinge. Nell'occhio i pezzi di Malta girano in tondo come piatti in una lavatrice. Sarebbe bello… se non fosse pericolosissimo.",
        de: "In der Mitte des Sturms liegt das Auge des Zyklons: ein Kreis aus ruhigem Himmel, mit Sonne, und rundherum eine Wand aus kreisendem Wind. Du fährst auf der Seite hinein, wo der Wind dir entgegenbläst, durchquerst die Ruhe und kommst auf der Seite heraus, wo er dich schiebt. Im Auge drehen sich die Stücke von Malta im Kreis wie Teller in einer Waschmaschine. Es wäre schön … wenn es nicht so gefährlich wäre.",
        es: "En el centro de la tormenta está el ojo del ciclón: un círculo de cielo tranquilo, con sol, y alrededor un muro de viento que gira. Entras por el lado donde el viento sopla en contra, cruzas la calma y sales por el lado donde te empuja. En el ojo los trozos de Malta giran en redondo como platos en una lavadora. Sería bonito… si no fuera tan peligroso."
      },
      recommended: { it: 'Un motore potente: il vento contro ti mangia la velocità.', de: 'Ein starker Motor: Der Gegenwind frisst dir das Tempo.', es: 'Un motor potente: el viento en contra se come tu velocidad.' },
      radioSrc: [
        { f: 0.02, it: "Se fossi in te, terrei il gas fino all'occhio. Se fossi in me, starei a casa. Ma io sono io.", de: "Wenn ich du wäre, würde ich bis zum Auge Gas geben. Wenn ich ich wäre, würde ich zu Hause bleiben. Aber ich bin ja ich.", es: "Si yo fuera tú, mantendría el gas hasta el ojo. Si yo fuera yo, me quedaría en casa. Pero yo soy yo." },
        { mark: 'muro', before: 16, it: "Il muro di vento! Ti spingerebbe giù dall'isola, se lo lasciassi fare. Non lasciarlo fare.", de: "Die Windwand! Sie würde dich von der Insel schieben, wenn du sie ließest. Lass sie nicht.", es: "¡El muro de viento! Te empujaría fuera de la isla, si le dejaras. No le dejes." },
        { mark: 'occhio', before: 12, it: "Silenzio… sei nell'occhio. Senti? Gli uccelli. Anche loro si sono nascosti qui.", de: "Stille … du bist im Auge. Hörst du? Die Vögel. Auch sie haben sich hier versteckt.", es: "Silencio… estás en el ojo. ¿Oyes? Los pájaros. También ellos se han escondido aquí." },
        { f: 0.66, it: "Nonna direbbe: «Ogni tempesta finisce.» Poi direbbe: «Mangia.» Lo dice sempre.", de: "Nonna würde sagen: „Jeder Sturm geht vorbei.“ Dann würde sie sagen: „Iss.“ Das sagt sie immer.", es: "Nonna diría: «Toda tormenta termina.» Luego diría: «Come.» Siempre lo dice." },
        { f: 0.92, it: "Ora il vento ti spinge! Vorrei avere la tua bici. No, non è vero.", de: "Jetzt schiebt dich der Wind! Ich hätte gern dein Rad. Nein, stimmt nicht.", es: "¡Ahora el viento te empuja! Me gustaría tener tu bici. No, no es verdad." }
      ],
      enemySrc: [E('nembo', 0.08, 2, 16), E('aquilone', 0.18, 3, 12), E('arpionista', 0.3, 1, 10), E('nembo', 0.42, 2, 16), E('gabbiano', 0.5, 3, 9), E('zeppelin', 0.6, 1, 10), E('nembo', 0.7, 3, 14), E('aquilone', 0.8, 2, 14), E('arpionista', 0.9, 1, 10)],
      deco: DECO_TEMP, decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Pericolo – Ciclone', 'Gefahr – Zyklon', 'Peligro – Ciclón'),
          hills(R(30, 36), 1, 2),
          run(10), mark('muro'), SG('Attenzione: vento forte', 'Achtung: starker Wind', 'Atención: viento fuerte'), gust(50, -5),
          run(10), jump(24, 1, 1.4, { frac: 0.6, landLen: 12, landDrop: 1, updraft: 5 }),
          run(10), rocks(22, 3, 0.55),
          run(12), bridge(22, 1.1),
          run(10), mark('occhio'), hills(R(40, 46), 1.6, 2),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34), turbo(),
          run(10), whoops(6, 0.5, 4.4),
          run(12), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), gust(50, 5.5),
          run(10), bastion(5, { pad: 7 }),
          run(12), rickety(16, 0.8),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'hal_far_cielo', place: 'Ħal Far – nel cielo', mapPos: { x: 62, y: 42 }, theme: 'tempesta', sky: true, arca: 0.62, storm: true, gravity: 0.66, par: 58,
      name: { it: 'Ħal Far – Gli hangar nella tempesta', de: 'Ħal Far – Die Hangars im Sturm', es: 'Ħal Far – Los hangares en la tormenta' },
      palette: pal(PAL_TEMP, { ground: '#625c52', groundTop: '#8c8475', mid: '#575049' }), seed: 54141, difficulty: 10, topic: 'cielo', grammar: 'pronomi', sea: null, chase: null, wind: STORM_WIND,
      briefing: {
        it: "Ħal Far era un piccolo campo d'aviazione nel sud di Malta. L'Arca l'ha sollevato con tutti gli hangar, e ora i Corsari ci tengono le loro scialuppe volanti. Dentro gli hangar è buio e ci sono arpionisti dappertutto. Fuori il temporale peggiora. Ġużè ha sentito alla radio un vecchio motore che tossisce, lontano. Dice che sono tre. E che non sono dei Corsari.",
        de: "Ħal Far war ein kleiner Flugplatz im Süden von Malta. Die Arche hat ihn mit allen Hangars hochgehoben, und jetzt bewahren die Korsaren dort ihre fliegenden Boote auf. In den Hangars ist es dunkel, und überall sind Harpuniere. Draußen wird das Gewitter schlimmer. Ġużè hat im Funk einen alten Motor husten hören, weit weg. Er sagt, es sind drei. Und dass sie nicht zu den Korsaren gehören.",
        es: "Ħal Far era un pequeño aeródromo en el sur de Malta. El Arca lo ha levantado con todos los hangares, y ahora los corsarios guardan allí sus esquifes voladores. Dentro de los hangares está oscuro y hay arponeros por todas partes. Fuera la tormenta empeora. Ġużè ha oído por la radio un viejo motor que tose, lejos. Dice que son tres. Y que no son de los corsarios."
      },
      recommended: { it: "Fari e un'arma veloce: negli hangar gli arpionisti ti aspettano.", de: 'Scheinwerfer und eine schnelle Waffe: In den Hangars warten die Harpuniere.', es: 'Faros y un arma rápida: en los hangares te esperan los arponeros.' },
      radioSrc: [
        { f: 0.02, it: "Ħal Far. Te lo dico subito: gli hangar sono bui. Accendi il faro. Te lo ripeto: accendilo.", de: "Ħal Far. Ich sag's dir gleich: Die Hangars sind dunkel. Schalt den Scheinwerfer ein. Ich sag's dir noch mal: Schalt ihn ein.", es: "Ħal Far. Te lo digo ya: los hangares están oscuros. Enciende el faro. Te lo repito: enciéndelo." },
        { mark: 'hangar1', before: 18, it: "Primo hangar! Se un arpionista ti aggancia, non lo seguire: frena e lascialo andare.", de: "Erster Hangar! Wenn dich ein Harpunier einhakt, folg ihm nicht: brems und lass ihn ziehen.", es: "¡Primer hangar! Si un arponero te engancha, no lo sigas: frena y déjalo ir." },
        { f: 0.46, it: "Nonna ti ha fatto un amuleto contro i fulmini. È un cucchiaio di legno. Dice che funziona. Le credo.", de: "Nonna hat dir ein Amulett gegen Blitze gemacht. Es ist ein Holzlöffel. Sie sagt, er wirkt. Ich glaube ihr.", es: "Nonna te ha hecho un amuleto contra los rayos. Es una cuchara de madera. Dice que funciona. Yo la creo." },
        { mark: 'hangar2', before: 18, it: "Il secondo hangar è più lungo. Ci sono i motori delle scialuppe: non toccarli, scottano.", de: "Der zweite Hangar ist länger. Da stehen die Motoren der Boote: Fass sie nicht an, sie sind heiß.", es: "El segundo hangar es más largo. Están los motores de los esquifes: no los toques, queman." },
        { f: 0.9, it: "Li senti? Tre motori vecchi, nella nuvola. Li conosco. Li conosceva mio nonno. Preparati.", de: "Hörst du sie? Drei alte Motoren, in der Wolke. Ich kenne sie. Mein Großvater kannte sie. Mach dich bereit.", es: "¿Los oyes? Tres motores viejos, en la nube. Los conozco. Los conocía mi abuelo. Prepárate." }
      ],
      enemySrc: [E('arpionista', 0.08, 1, 10), E('nembo', 0.18, 2, 16), E('predone', 0.28, 3, 7), E('arpionista', 0.4, 2, 12), E('aquilone', 0.5, 2, 14), E('nembo', 0.6, 2, 16), E('arpionista', 0.72, 1, 10), E('zeppelin', 0.82, 1, 10), E('nembo', 0.9, 2, 16)],
      deco: [['hangar_lamp', 3], ['windsock', 2], ['lightning_rod', 2], ['flag', 1], ['chain_post', 1.5], ['wreck', 0.8]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Ħal Far – Aerodromo', 'Ħal Far – Flugplatz', 'Ħal Far – Aeródromo'), deco('hangar_lamp', 6),
          hills(R(30, 36), 0.9, 2),
          run(12), mark('hangar1'), SG('Hangar – Accendere i fari', 'Hangar – Licht einschalten', 'Hangar – Encender las luces'),
          tunnel(40, 1.2, { clearance: 3.8, kind: 'wall', style: 'hangar' }),
          run(10), jump(24, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 4 }),
          run(10), gust(42, -4.5),
          run(10), wrecks(2),
          run(12), bridge(20, 1),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(14), mark('hangar2'),
          tunnel(52, 1.5, { clearance: 3.8, kind: 'wall', style: 'hangar' }),
          run(10), whoops(6, 0.5, 4.4),
          run(12), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), turbo(),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'cielo_1940', place: 'Il cielo del 1940', mapPos: { x: 56, y: 56 }, theme: 'tempesta', sky: true, arca: 0.7, storm: true, gravity: 0.64, par: 129,
      name: { it: 'Il cielo del 1940', de: 'Der Himmel von 1940', es: 'El cielo de 1940' },
      palette: pal(PAL_TEMP, { skyTop: '#1a1f2e', skyBottom: '#8a7a6a', sun: '#ffe0a0', far: '#3e4656' }), seed: 55151, difficulty: 10, topic: 'cielo', grammar: 'congiuntivo', sea: null, chase: null, wind: STORM_WIND,
      bossSrc: 'boss_gladiatori',
      briefing: {
        it: "Nell'estate del 1940 Malta aveva soltanto tre vecchi biplani per difendersi. La gente li chiamava Fede, Speranza e Carità. Volavano ogni giorno, e l'isola non si arrese. L'Arca li ha ripescati dal mare e li ha legati con la ruggine: ora sono tre fantasmi che non ricordano più chi sono. Bisogna che tu li liberi. Non odiarli: aiutali a ricordare.",
        de: "Im Sommer 1940 hatte Malta nur drei alte Doppeldecker, um sich zu verteidigen. Die Leute nannten sie Glaube, Hoffnung und Liebe. Sie flogen jeden Tag, und die Insel gab nicht auf. Die Arche hat sie aus dem Meer gefischt und mit Rost gefesselt: Jetzt sind sie drei Gespenster, die nicht mehr wissen, wer sie sind. Du musst sie befreien. Hasse sie nicht: Hilf ihnen, sich zu erinnern.",
        es: "En el verano de 1940 Malta solo tenía tres viejos biplanos para defenderse. La gente los llamaba Fe, Esperanza y Caridad. Volaban cada día, y la isla no se rindió. El Arca los ha sacado del mar y los ha atado con óxido: ahora son tres fantasmas que ya no recuerdan quiénes son. Hace falta que los liberes. No los odies: ayúdalos a recordar."
      },
      recommended: { it: "Velocità per le loro picchiate e un'arma che colpisce in aria.", de: 'Tempo gegen ihre Sturzflüge und eine Waffe, die in der Luft trifft.', es: 'Velocidad para sus picados y un arma que acierte en el aire.' },
      radioSrc: [
        { f: 0.02, it: "Mio nonno li vedeva volare dal tetto di casa. Diceva che bastava guardarli per non avere paura.", de: "Mein Großvater hat sie vom Hausdach aus fliegen sehen. Er sagte, man musste sie nur anschauen, um keine Angst zu haben.", es: "Mi abuelo los veía volar desde el tejado de casa. Decía que bastaba con mirarlos para no tener miedo." },
        { f: 0.3, it: "Nonna vuole che tu sia gentile con loro. Credo che abbia ragione. Ma schiva le bombe, eh.", de: "Nonna will, dass du nett zu ihnen bist. Ich glaube, sie hat recht. Aber weich den Bomben aus, ja.", es: "Nonna quiere que seas amable con ellos. Creo que tiene razón. Pero esquiva las bombas, eh." },
        { mark: 'arena0', before: 30, it: "L'ultima pentola di stuffat del capitolo. Mangia, poi vai a liberarli.", de: "Der letzte Topf Eintopf in diesem Kapitel. Iss, dann geh und befrei sie.", es: "La última olla de stuffat del capítulo. Come y luego ve a liberarlos." },
        { mark: 'arena0', before: -8, it: "Eccoli, in formazione! Quando uno scende basso e si ferma, colpiscilo: la ruggine si spezza.", de: "Da sind sie, in Formation! Wenn einer tief herunterkommt und stehen bleibt, triff ihn: Der Rost zerbricht.", es: "¡Ahí están, en formación! Cuando uno baje y se pare, golpéalo: el óxido se rompe." }
      ],
      enemySrc: [E('nembo', 0.08, 2, 16), E('arpionista', 0.18, 1, 10), E('aquilone', 0.28, 2, 14), E('nembo', 0.38, 2, 16), E('zeppelin', 0.48, 1, 10), E('arpionista', 0.58, 2, 12), E('nembo', 0.66, 2, 16)],
      deco: [['windsock', 2.5], ['flag', 2], ['lightning_rod', 2], ['hangar_lamp', 1.5], ['chain_post', 1.5]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Malta 1940 – Non si arrende', 'Malta 1940 – Gibt nicht auf', 'Malta 1940 – No se rinde'),
          hills(R(30, 36), 1, 2),
          run(10), jump(24, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 4 }),
          run(10), gust(40, -4.5),
          run(10), bridge(22, 1.1),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34), turbo(),
          run(10), rocks(22, 3, 0.55),
          run(12), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), whoops(6, 0.5, 4.4),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(14), S('boss'),
          arena(200, 4)
        ];
      }
    },
    // ================================================================ Capitolo IX · L'Arca della Ruggine
    {
      id: 'arca_ponte', place: "L'Arca – il ponte", mapPos: { x: 70, y: 64 }, theme: 'arca', sky: true, arca: 1, storm: false, gravity: 0.64, par: 54,
      name: { it: "L'Arca – Il ponte di volo", de: 'Die Arche – Das Flugdeck', es: 'El Arca – La cubierta de vuelo' },
      palette: pal(PAL_ARCA), seed: 56161, difficulty: 10, topic: 'cielo', grammar: 'presente', sea: null, chase: null, wind: ARCA_WIND,
      briefing: {
        it: "I tre biplani sono liberi e ti hanno aperto la strada: sei atterrato sull'Arca della Ruggine! Il ponte di volo è lungo come Sliema, fatto di lamiere, bulloni e catene. Sotto le lamiere girano motori che fanno tremare tutto. Qui e là i motori anti-gravità creano zone dove pesi ancora meno: la bici galleggia. I Corsari arrivano col paracadute. Benvenuto a casa loro.",
        de: "Die drei Doppeldecker sind frei und haben dir den Weg geöffnet: Du bist auf der Rost-Arche gelandet! Das Flugdeck ist so lang wie Sliema, aus Blech, Bolzen und Ketten. Unter dem Blech drehen sich Motoren, die alles zittern lassen. Hier und da erzeugen die Antigravitationsmotoren Zonen, in denen du noch weniger wiegst: Das Rad schwebt. Die Korsaren kommen mit dem Fallschirm. Willkommen bei ihnen zu Hause.",
        es: "Los tres biplanos son libres y te han abierto el camino: ¡has aterrizado en el Arca del Óxido! La cubierta de vuelo es tan larga como Sliema, hecha de chapas, tornillos y cadenas. Debajo de las chapas giran motores que lo hacen temblar todo. Aquí y allá los motores antigravedad crean zonas donde pesas aún menos: la bici flota. Los corsarios llegan en paracaídas. Bienvenido a su casa."
      },
      recommended: { it: "Armatura: sul ponte dell'Arca ti sparano da ogni parte.", de: 'Panzerung: Auf dem Deck der Arche schießt man von überall auf dich.', es: 'Armadura: en la cubierta del Arca te disparan desde todas partes.' },
      radioSrc: [
        { f: 0.02, it: "Sei SULL'Arca? Nonna dice di pulirti le scarpe prima di entrare. Anche se è una fortezza nemica.", de: "Du bist AUF der Arche? Nonna sagt, du sollst dir die Schuhe abputzen, bevor du reingehst. Auch wenn es eine feindliche Festung ist.", es: "¿Estás EN el Arca? Nonna dice que te limpies los zapatos antes de entrar. Aunque sea una fortaleza enemiga." },
        { mark: 'antigrav', before: 16, it: "Zona anti-gravità! La bici galleggia: non dare troppo gas, o voli via come un palloncino.", de: "Antigravitationszone! Das Rad schwebt: Gib nicht zu viel Gas, sonst fliegst du weg wie ein Luftballon.", es: "¡Zona antigravedad! La bici flota: no aceleres demasiado o saldrás volando como un globo." },
        { f: 0.45, it: "Paracadutisti! Atterrano dove vedi il segno rosso. Passa prima o dopo, non durante.", de: "Fallschirmjäger! Sie landen da, wo du das rote Zeichen siehst. Fahr vorher oder nachher vorbei, nicht währenddessen.", es: "¡Paracaidistas! Aterrizan donde ves la marca roja. Pasa antes o después, no durante." },
        { mark: 'lamiere', before: 18, it: "Le lamiere qui sono vecchie come me. Fanno lo stesso rumore delle mie ginocchia.", de: "Das Blech hier ist so alt wie ich. Es macht dasselbe Geräusch wie meine Knie.", es: "Las chapas aquí son tan viejas como yo. Hacen el mismo ruido que mis rodillas." },
        { f: 0.9, it: "In fondo al ponte ci sono le torrette. Le senti girare? Io sì, da qui. Brutto segno.", de: "Am Ende des Decks stehen die Geschütztürme. Hörst du sie sich drehen? Ich schon, von hier aus. Schlechtes Zeichen.", es: "Al fondo de la cubierta están las torretas. ¿Las oyes girar? Yo sí, desde aquí. Mala señal." }
      ],
      enemySrc: [E('paracadutista', 0.08, 2, 14), E('torretta', 0.18, 1, 10), E('zeppelin', 0.28, 1, 10), E('paracadutista', 0.38, 3, 12), E('arpionista', 0.5, 1, 10), E('torretta', 0.6, 1, 10), E('paracadutista', 0.7, 2, 14), E('zeppelin', 0.8, 1, 10), E('predone', 0.9, 3, 7)],
      deco: DECO_ARCA, decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Arca della Ruggine – Ponte di volo', 'Rost-Arche – Flugdeck', 'Arca del Óxido – Cubierta de vuelo'), deco('propeller', 6),
          run(20, 0.02), boostpad(5),
          run(10), jump(24, 1, 1.4, { frac: 0.6, landLen: 12, landDrop: 1, updraft: 4 }),
          run(12), mark('antigrav'), SG('Attenzione: gravità ridotta', 'Achtung: verringerte Schwerkraft', 'Atención: gravedad reducida'), lowg(50, 0.42, 5, 0.5),
          run(10), mark('lamiere'), blocks(3, 1),
          run(12), bridge(20, 0.9),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(10), stairs(8, 0.3, 1.5),
          run(12), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), lowg(40, 0.45, 4, 0.45),
          run(10), turbo(),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'arca_torrette', place: "L'Arca – le torrette", mapPos: { x: 80, y: 54 }, theme: 'arca', sky: true, arca: 1, storm: false, gravity: 0.62, par: 56,
      name: { it: "L'Arca – Le torrette", de: 'Die Arche – Die Geschütztürme', es: 'El Arca – Las torretas' },
      palette: pal(PAL_ARCA, { skyBottom: '#b8582f', mid: '#6e3f2a' }), seed: 57171, difficulty: 10, topic: 'cielo', grammar: 'articoli', sea: null, chase: null, wind: ARCA_WIND,
      briefing: {
        it: "Il fianco dell'Arca è pieno di torrette: cannoni di ruggine che ruotano lenti e sparano granate sulla strada. Ogni granata cade dove vedi il segno: guardalo e cambia velocità. Tra una torretta e l'altra ci sono ponti di catene e passerelle sul vuoto. Ġużè ha contato le torrette col binocolo. Si è fermato a trenta. Poi ha smesso di contare.",
        de: "Die Flanke der Arche ist voller Geschütztürme: Rostkanonen, die sich langsam drehen und Granaten auf die Straße schießen. Jede Granate fällt dorthin, wo du das Zeichen siehst: Schau hin und ändere dein Tempo. Zwischen den Türmen gibt es Kettenbrücken und Laufstege über dem Abgrund. Ġużè hat die Türme mit dem Fernglas gezählt. Bei dreißig hat er aufgehört. Dann hat er nicht mehr weitergezählt.",
        es: "El costado del Arca está lleno de torretas: cañones de óxido que giran despacio y disparan granadas a la carretera. Cada granada cae donde ves la marca: mírala y cambia de velocidad. Entre una torreta y otra hay puentes de cadenas y pasarelas sobre el vacío. Ġużè ha contado las torretas con los prismáticos. Se ha parado en treinta. Luego ha dejado de contar."
      },
      recommended: { it: "Un motore che accelera forte: cambia ritmo e le granate cadono dietro di te.", de: 'Ein Motor, der kräftig beschleunigt: Ändere den Rhythmus, und die Granaten fallen hinter dir.', es: 'Un motor que acelere fuerte: cambia el ritmo y las granadas caerán detrás de ti.' },
      radioSrc: [
        { f: 0.02, it: "Le torrette! Hanno la mira di un piccione miope. Ma i piccioni miopi a volte prendono il bersaglio.", de: "Die Geschütztürme! Sie zielen wie eine kurzsichtige Taube. Aber kurzsichtige Tauben treffen manchmal.", es: "¡Las torretas! Tienen la puntería de una paloma miope. Pero las palomas miopes a veces aciertan." },
        { mark: 'passerella', before: 18, it: "La passerella! Il ponte di catene è stretto. Lo stuffat dentro di te deve restare dentro di te.", de: "Der Laufsteg! Die Kettenbrücke ist schmal. Der Eintopf in dir muss in dir bleiben.", es: "¡La pasarela! El puente de cadenas es estrecho. El stuffat dentro de ti tiene que quedarse dentro de ti." },
        { f: 0.45, it: "Il Fruttivendolo mi ha chiesto di te. Ha messo da parte un fico d'India per quando torni.", de: "Der Obsthändler hat nach dir gefragt. Er hat eine Kaktusfeige für dich zurückgelegt, wenn du zurückkommst.", es: "El frutero me ha preguntado por ti. Ha guardado un higo chumbo para cuando vuelvas." },
        { mark: 'antigrav', before: 16, it: "Un'altra zona leggera. Respira. Galleggia. Poi giù, di nuovo sotto il fuoco.", de: "Noch eine leichte Zone. Atme. Schwebe. Dann runter, wieder unter Beschuss.", es: "Otra zona ligera. Respira. Flota. Luego abajo, otra vez bajo el fuego." },
        { f: 0.9, it: "Sento i motori dell'Arca sotto di te. La sala macchine è vicina. Lì è caldo come d'agosto.", de: "Ich höre die Motoren der Arche unter dir. Der Maschinenraum ist nah. Dort ist es heiß wie im August.", es: "Oigo los motores del Arca debajo de ti. La sala de máquinas está cerca. Allí hace calor como en agosto." }
      ],
      enemySrc: [E('torretta', 0.08, 1, 10), E('paracadutista', 0.16, 2, 14), E('torretta', 0.26, 2, 24), E('zeppelin', 0.36, 1, 10), E('arpionista', 0.46, 1, 10), E('torretta', 0.56, 2, 24), E('paracadutista', 0.66, 3, 12), E('torretta', 0.78, 1, 10), E('zeppelin', 0.88, 1, 10)],
      deco: [['deck_gun', 3], ['vent', 2], ['rust_pipe', 2], ['hangar_lamp', 1.5], ['flag', 1], ['propeller', 0.6]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Arca – Settore torrette', 'Arche – Geschützsektor', 'Arca – Sector de torretas'), deco('deck_gun', 6),
          hills(R(30, 36), 0.8, 2),
          run(10), jump(24, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 4 }),
          run(10), blocks(3, 1.1),
          run(12), mark('passerella'), rickety(20, 1),
          run(10), wrecks(2),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(12), mark('antigrav'), lowg(46, 0.42, 5, 0.5),
          run(34), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),   // room to land after the float before the run-up
          run(10), bastion(5, { pad: 7 }),
          run(12), bridge(18, 0.8),
          run(10), turbo(),
          run(10), oil(14, 0.7),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'arca_motori', place: "L'Arca – i motori", mapPos: { x: 72, y: 42 }, theme: 'arca', sky: true, arca: 1, storm: false, gravity: 0.62, par: 61,
      name: { it: "L'Arca – La sala macchine", de: 'Die Arche – Der Maschinenraum', es: 'El Arca – La sala de máquinas' },
      palette: pal(PAL_ARCA, { skyTop: '#1c0f12', skyBottom: '#9a4426', sun: '#ff8a4a', far: '#4a2620', mid: '#66341f' }), seed: 58181, difficulty: 10, topic: 'cielo', grammar: 'imperfetto', sea: null, chase: null, wind: ARCA_WIND,
      briefing: {
        it: "Dentro l'Arca c'è la sala macchine: un labirinto di tubi rossi, vapore, eliche giganti e motori anti-gravità che ronzano come api. Una volta queste macchine erano di navi normali: l'Arca le ha rubate da tutti i porti del Mediterraneo. Il vapore esce dai tubi all'improvviso, e le eliche spingono l'aria verso l'alto. Corri, e non toccare niente che brilla.",
        de: "In der Arche liegt der Maschinenraum: ein Labyrinth aus roten Rohren, Dampf, riesigen Propellern und Antigravitationsmotoren, die wie Bienen summen. Früher gehörten diese Maschinen normalen Schiffen: Die Arche hat sie aus allen Häfen des Mittelmeers gestohlen. Der Dampf kommt plötzlich aus den Rohren, und die Propeller drücken die Luft nach oben. Fahr und fass nichts an, was leuchtet.",
        es: "Dentro del Arca está la sala de máquinas: un laberinto de tubos rojos, vapor, hélices gigantes y motores antigravedad que zumban como abejas. Antes estas máquinas eran de barcos normales: el Arca las ha robado de todos los puertos del Mediterráneo. El vapor sale de los tubos de repente, y las hélices empujan el aire hacia arriba. Corre y no toques nada que brille."
      },
      recommended: { it: 'Batteria grande: la sala macchine è lunga e il vapore rallenta.', de: 'Großer Akku: Der Maschinenraum ist lang, und der Dampf bremst.', es: 'Batería grande: la sala de máquinas es larga y el vapor frena.' },
      radioSrc: [
        { f: 0.02, it: "Una sala macchine! Il paradiso di un meccanico. Se trovi una chiave del 13, prendila per me.", de: "Ein Maschinenraum! Das Paradies eines Mechanikers. Wenn du einen 13er-Schlüssel findest, nimm ihn für mich mit.", es: "¡Una sala de máquinas! El paraíso de un mecánico. Si encuentras una llave del 13, cógela para mí." },
        { mark: 'tubi', before: 18, it: "Quando ero giovane lavoravo sulle navi. I motori erano così, ma puliti. E non volavano.", de: "Als ich jung war, habe ich auf Schiffen gearbeitet. Die Motoren waren so, aber sauber. Und sie flogen nicht.", es: "Cuando era joven trabajaba en los barcos. Los motores eran así, pero limpios. Y no volaban." },
        { mark: 'antigrav', before: 16, it: "Il ronzio degli anti-gravità! Una volta facevo galleggiare le viti con una calamita. Questo è peggio.", de: "Das Summen der Antigravitation! Früher habe ich Schrauben mit einem Magneten schweben lassen. Das hier ist schlimmer.", es: "¡El zumbido de la antigravedad! Antes hacía flotar los tornillos con un imán. Esto es peor." },
        { f: 0.62, it: "Nonna dice che faceva più caldo nella sua cucina ad agosto. Io non ci credo. Lei sì.", de: "Nonna sagt, in ihrer Küche war es im August heißer. Ich glaube das nicht. Sie schon.", es: "Nonna dice que en su cocina hacía más calor en agosto. Yo no me lo creo. Ella sí." },
        { f: 0.9, it: "Dopo i motori ci sono gli hangar dell'Arca. E dopo gli hangar… il Cuore. Ci siamo quasi.", de: "Nach den Motoren kommen die Hangars der Arche. Und nach den Hangars … das Herz. Wir sind fast da.", es: "Después de los motores están los hangares del Arca. Y después de los hangares… el Corazón. Ya casi estamos." }
      ],
      enemySrc: [E('arpionista', 0.08, 1, 10), E('torretta', 0.18, 1, 10), E('paracadutista', 0.28, 2, 14), E('zeppelin', 0.38, 1, 10), E('torretta', 0.48, 2, 24), E('arpionista', 0.58, 2, 12), E('paracadutista', 0.68, 2, 14), E('nembo', 0.78, 1, 12), E('torretta', 0.88, 1, 10)],
      deco: [['rust_pipe', 3.5], ['vent', 3], ['propeller', 1.5], ['hangar_lamp', 2], ['deck_gun', 0.5]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Sala macchine – Vietato l\'ingresso', 'Maschinenraum – Zutritt verboten', 'Sala de máquinas – Prohibido el paso'), deco('rust_pipe', 6),
          descent(4, 34),
          run(10), mark('tubi'), SG('Hangar – Accendere i fari', 'Hangar – Licht einschalten', 'Hangar – Encender las luces'),
          tunnel(40, 1.5, { clearance: 3.8, kind: 'wall', style: 'hangar' }),
          run(10), jump(24, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 5 }),
          run(10), stairs(8, -0.3, 1.4),
          run(12), mark('antigrav'), lowg(50, 0.4, 6, 0.5),
          run(10), pit(3),
          run(12), bridge(20, 0.9),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(10), rocks(22, 3, 0.55),
          run(12), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), climb(4, 30), run(8, 0.03), drop(5, { landLen: 16, landDrop: 1.5, updraft: 5 }),
          run(10), turbo(),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'arca_hangar', place: "L'Arca – gli hangar", mapPos: { x: 84, y: 30 }, theme: 'arca', sky: true, arca: 1, storm: false, gravity: 0.60, par: 62,
      name: { it: "L'Arca – Gli hangar", de: 'Die Arche – Die Hangars', es: 'El Arca – Los hangares' },
      palette: pal(PAL_ARCA, { skyBottom: '#ad5532', ground: '#5c4236', groundTop: '#93644a' }), seed: 59191, difficulty: 10, topic: 'cielo', grammar: 'passato_prossimo', sea: null, chase: null, wind: ARCA_WIND,
      briefing: {
        it: "Negli hangar dell'Arca i Corsari hanno costruito tutto: gli zeppelin, le scialuppe, i paracadute rattoppati, e i pezzi rubati a Malta, con le etichette. «Mdina, porta». «Valletta, bastione». «Sliema, panchina di Nonna». Questa è troppo. Attraversa gli hangar, apri le porte grandi e arriva al Cuore dell'Arca: lì ti aspetta l'Ammiraglio.",
        de: "In den Hangars der Arche haben die Korsaren alles gebaut: die Zeppeline, die Boote, die geflickten Fallschirme, und dort liegen die von Malta gestohlenen Teile, mit Etiketten. „Mdina, Tor“. „Valletta, Bastion“. „Sliema, Nonnas Bank“. Das ist zu viel. Fahr durch die Hangars, öffne die großen Tore und erreiche das Herz der Arche: Dort wartet der Admiral auf dich.",
        es: "En los hangares del Arca los corsarios lo han construido todo: los zepelines, los esquifes, los paracaídas remendados, y allí están las piezas robadas a Malta, con etiquetas. «Mdina, puerta». «La Valeta, bastión». «Sliema, banco de Nonna». Esto ya es demasiado. Cruza los hangares, abre las puertas grandes y llega al Corazón del Arca: allí te espera el Almirante."
      },
      recommended: { it: "Tutto il meglio che hai: dopo gli hangar non c'è più tempo per tornare in officina.", de: 'Alles Beste, was du hast: Nach den Hangars ist keine Zeit mehr für die Werkstatt.', es: 'Todo lo mejor que tengas: después de los hangares ya no hay tiempo para volver al taller.' },
      radioSrc: [
        { f: 0.02, it: "Hanno rubato la panchina di Nonna! Quella dove si siede a parlare col Fruttivendolo. Ora è personale.", de: "Sie haben Nonnas Bank geklaut! Die, auf der sie sitzt und mit dem Obsthändler redet. Jetzt ist es persönlich.", es: "¡Han robado el banco de Nonna! Ese donde se sienta a hablar con el frutero. Ahora es personal." },
        { mark: 'hangar1', before: 18, it: "Primo hangar: zeppelin in costruzione. Se ne vedi uno con la vernice fresca, non toccarlo.", de: "Erster Hangar: Zeppeline im Bau. Wenn du einen mit frischer Farbe siehst, fass ihn nicht an.", es: "Primer hangar: zepelines en construcción. Si ves uno con la pintura fresca, no lo toques." },
        { f: 0.42, it: "Hai visto quanti pezzi di Malta? Quando hai finito, li rimettiamo a posto. Io porto la colla.", de: "Hast du gesehen, wie viele Stücke von Malta? Wenn du fertig bist, setzen wir sie wieder ein. Ich bringe den Kleber.", es: "¿Has visto cuántos trozos de Malta? Cuando termines, los volvemos a poner en su sitio. Yo llevo el pegamento." },
        { mark: 'antigrav', before: 16, it: "Ultima zona leggera prima del Cuore. Goditi il volo. Poi si fa sul serio.", de: "Letzte leichte Zone vor dem Herzen. Genieß den Flug. Dann wird es ernst.", es: "Última zona ligera antes del Corazón. Disfruta del vuelo. Luego va en serio." },
        { f: 0.9, it: "La porta grande. Dietro c'è una luce rossa che pulsa. Il Cuore. Ci siamo, campione.", de: "Das große Tor. Dahinter pulsiert ein rotes Licht. Das Herz. Wir sind da, Champion.", es: "La puerta grande. Detrás hay una luz roja que late. El Corazón. Ya estamos, campeón." }
      ],
      enemySrc: [E('paracadutista', 0.08, 3, 12), E('arpionista', 0.18, 1, 10), E('torretta', 0.28, 1, 10), E('zeppelin', 0.38, 2, 14), E('paracadutista', 0.48, 2, 14), E('torretta', 0.58, 2, 24), E('arpionista', 0.68, 2, 12), E('zeppelin', 0.78, 1, 10), E('paracadutista', 0.88, 3, 12)],
      deco: [['hangar_lamp', 3], ['vent', 2], ['rust_pipe', 2], ['balloon', 1], ['flag', 1], ['deck_gun', 1]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Hangar – Solo personale dell\'Arca', 'Hangar – Nur Personal der Arche', 'Hangar – Solo personal del Arca'),
          hills(R(30, 36), 0.8, 2),
          run(12), mark('hangar1'), SG('Hangar – Accendere i fari', 'Hangar – Licht einschalten', 'Hangar – Encender las luces'),
          tunnel(44, 1.2, { clearance: 3.8, kind: 'wall', style: 'hangar' }),
          run(10), jump(24, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 5 }),
          run(10), wrecks(2),
          run(12), rickety(20, 1),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(12), mark('antigrav'), lowg(48, 0.4, 5, 0.5),
          run(12), tunnel(36, 1, { clearance: 3.8, kind: 'wall', style: 'hangar' }),
          run(10), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), bastion(5, { pad: 7 }),
          run(10), turbo(),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'cuore_arca', place: "L'Arca – il Cuore", mapPos: { x: 78, y: 16 }, theme: 'arca', sky: true, arca: 1, storm: false, gravity: 0.60, par: 107,
      name: { it: "L'Arca – Il Cuore dell'Arca", de: 'Die Arche – Das Herz der Arche', es: 'El Arca – El Corazón del Arca' },
      palette: pal(PAL_ARCA, { skyTop: '#1a0a0e', skyBottom: '#d0502a', sun: '#ff6a2a', far: '#5a2218', mid: '#7a3420' }), seed: 60201, difficulty: 10, topic: 'cielo', grammar: 'congiuntivo', sea: null, chase: null, wind: ARCA_WIND,
      bossSrc: 'boss_ammiraglio',
      briefing: {
        it: "Il Cuore dell'Arca è un reattore di ruggine rosso e arancione, grande come una chiesa. Batte, e a ogni battito l'Arca sale un po' di più. Davanti al Cuore c'è la torre di comando, che cammina: lì sta l'Ammiraglio, il vero padrone dei Corsari. Spara con i cannoni di bordo, chiama zeppelin e paracadutisti, e quando il Cuore si scopre, la gravità impazzisce. Bisogna che tu lo fermi, perché Malta torni giù. Tutta Malta ti ascolta alla radio.",
        de: "Das Herz der Arche ist ein Rostreaktor, rot und orange, so groß wie eine Kirche. Es schlägt, und mit jedem Schlag steigt die Arche ein bisschen höher. Vor dem Herzen steht der Kommandoturm, und er läuft: Dort ist der Admiral, der wahre Herr der Korsaren. Er schießt mit den Bordkanonen, ruft Zeppeline und Fallschirmjäger, und wenn das Herz frei liegt, spielt die Schwerkraft verrückt. Du musst ihn aufhalten, damit Malta wieder herunterkommt. Ganz Malta hört dir im Radio zu.",
        es: "El Corazón del Arca es un reactor de óxido rojo y naranja, tan grande como una iglesia. Late, y con cada latido el Arca sube un poco más. Delante del Corazón está la torre de mando, que camina: allí está el Almirante, el verdadero amo de los corsarios. Dispara con los cañones de cubierta, llama a zepelines y paracaidistas, y cuando el Corazón queda al descubierto, la gravedad se vuelve loca. Hace falta que lo detengas, para que Malta vuelva a bajar. Toda Malta te escucha por la radio."
      },
      recommended: { it: 'Il meglio del meglio, tutto lo stuffat di Nonna e il cucchiaio di legno contro i fulmini.', de: 'Das Beste vom Besten, Nonnas ganzer Eintopf und der Holzlöffel gegen die Blitze.', es: 'Lo mejor de lo mejor, todo el stuffat de Nonna y la cuchara de madera contra los rayos.' },
      radioSrc: [
        { f: 0.02, it: "Qui Ġużè, Nonna… e il Fruttivendolo, e mezza Sliema. Siamo tutti in officina. Nessuno parla. Vai.", de: "Hier Ġużè, Nonna … und der Obsthändler und halb Sliema. Wir sind alle in der Werkstatt. Keiner sagt etwas. Los.", es: "Aquí Ġużè, Nonna… y el frutero, y medio Sliema. Estamos todos en el taller. Nadie habla. Adelante." },
        { f: 0.3, it: "Nonna vuole che tu sappia una cosa: «Lo stuffat è pronto. Che tu torni presto.» Sta piangendo. Di cipolla.", de: "Nonna will, dass du etwas weißt: „Der Eintopf ist fertig. Komm bald zurück.“ Sie weint. Wegen der Zwiebeln.", es: "Nonna quiere que sepas una cosa: «El stuffat está listo. Que vuelvas pronto.» Está llorando. Por la cebolla." },
        { mark: 'arena0', before: 30, it: "L'ultima pentola di stuffat. L'ultima davvero. Mangiala tutta.", de: "Der letzte Topf Eintopf. Wirklich der letzte. Iss alles auf.", es: "La última olla de stuffat. La última de verdad. Cómetela entera." },
        { mark: 'arena0', before: -8, it: "L'Ammiraglio! Quando la torre si blocca e il Cuore lampeggia, colpisci! Per Malta!", de: "Der Admiral! Wenn der Turm blockiert und das Herz blinkt, schlag zu! Für Malta!", es: "¡El Almirante! Cuando la torre se bloquee y el Corazón parpadee, ¡golpea! ¡Por Malta!" }
      ],
      enemySrc: [E('torretta', 0.06, 1, 10), E('paracadutista', 0.14, 3, 12), E('zeppelin', 0.24, 1, 10), E('arpionista', 0.34, 2, 12), E('torretta', 0.44, 2, 24), E('paracadutista', 0.54, 2, 14), E('nembo', 0.62, 2, 16), E('zeppelin', 0.68, 1, 10)],
      deco: [['vent', 2.5], ['rust_pipe', 2.5], ['propeller', 1.5], ['deck_gun', 1.5], ['hangar_lamp', 2], ['flag', 0.6]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Il Cuore dell\'Arca – Pericolo di morte', 'Das Herz der Arche – Lebensgefahr', 'El Corazón del Arca – Peligro de muerte'),
          hills(R(30, 36), 0.9, 2),
          run(10), jump(24, 1, 1.6, { frac: 0.62, landLen: 12, landDrop: 1, updraft: 5 }),
          run(12), lowg(44, 0.42, 5, 0.5),
          run(10), bridge(22, 1.1),
          run(10), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34), turbo(),
          run(10), blocks(3, 1.1),
          run(12), jump(26, 1.1, 2, { frac: 0.64, landLen: 14, landDrop: 1, updraft: 5 }),
          run(10), whoops(6, 0.5, 4.4),
          run(12),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(14), S('boss'),
          arena(200, 4)
        ];
      }
    }
  ];
  var CHAPTERS3 = [
    { id: 'isole', n: 7, world: 3, name: { it: 'Le Isole Volanti', de: 'Die schwebenden Inseln', es: 'Las Islas Voladoras' }, levels: [] },
    { id: 'tempesta', n: 8, world: 3, name: { it: 'La Tempesta', de: 'Der Sturm', es: 'La Tormenta' }, levels: [] },
    { id: 'arca', n: 9, world: 3, name: { it: 'L\'Arca della Ruggine', de: 'Die Rost-Arche', es: 'El Arca del Óxido' }, levels: [] }
  ];
  LIST3.forEach(function (d, i) {
    var ch = CHAPTERS3[Math.min(CHAPTERS3.length - 1, Math.floor(i / 5))];
    d.n = LIST.length + LIST2.length + i + 1; d.kind = 'level'; d.world = 3; d.chapter = ch.id; d.chapterIndex = ch.n - 1;
    ch.levels.push(d.id);
    BY_ID[d.id] = d;
    defineLazy(d);
  });

  // ------------------------------------------------------------------ the ride to the mechanic
  var OFFICINA = { name: { it: 'L\'Officina di Ġużè', de: 'Ġużès Werkstatt' }, place: 'Żebbuġ', mapPos: { x: 71, y: 71 } };
  var TRIP_LOOKS = [
    { theme: 'desert', wind: W(-2.5, 3.5, 6, 0.4),
      palette: { skyTop: '#4a2c3a', skyBottom: '#e8873f', sun: '#ffb25a', far: '#7a5247', mid: '#8c6440', ground: '#9a7347', groundTop: '#c79a63', rock: '#664b33', sea: null },
      deco: [['wreck', 3], ['cactus', 2], ['prickly_pear', 2], ['skull_rock', 1.5], ['windmill', 0.5], ['cart', 1]] },
    { theme: 'city', wind: W(-1.5, 2, 8, 0.3),
      palette: { skyTop: '#5a86c8', skyBottom: '#f6cf94', sun: '#ffe6a8', far: '#c2a47c', mid: '#b48c5a', ground: '#c4985c', groundTop: '#eccf98', rock: '#987246', sea: null },
      deco: [['balcony', 3], ['lamp', 3], ['prickly_pear', 1.5], ['church', 0.7], ['cart', 1.5], ['palm', 1]] },
    { theme: 'night', wind: W(-2, 3, 7, 0.3),
      palette: { skyTop: '#080a20', skyBottom: '#2c2f63', sun: '#f2efcf', far: '#1d2244', mid: '#2e3157', ground: '#5d5266', groundTop: '#8d808f', rock: '#40394f', sea: null },
      deco: [['lamp', 4], ['wreck', 2], ['balcony', 2], ['cactus', 1], ['church', 0.5], ['cart', 1]] },
    { theme: 'storm', wind: W(4, 6, 4, 0.5),
      palette: { skyTop: '#2c2a33', skyBottom: '#8a6a4e', sun: '#d2b48c', far: '#4f4a4d', mid: '#6e5a45', ground: '#8c7050', groundTop: '#b0946e', rock: '#5c4a38', sea: null },
      deco: [['skull_rock', 3], ['wreck', 2], ['cactus', 2], ['prickly_pear', 1.5], ['windmill', 0.6]] }
  ];
  var TRIP_GRAMMAR = ['imperativo', 'presente', 'passato_prossimo', 'futuro'];
  var TRIP_BRIEF = [
    { it: 'L\'Officina di Ġużè è a Żebbuġ, in mezzo all\'isola. Solo lì puoi comprare, potenziare e riparare. Ma la strada è dei pirati: se cadi, ti rubano i rottami e anche lo stuffat. Arriva intero e non voltarti!',
      de: 'Ġużès Werkstatt liegt in Żebbuġ, mitten auf der Insel. Nur dort kannst du kaufen, aufrüsten und reparieren. Aber die Straße gehört den Piraten: Wenn du stürzt, klauen sie dir den Schrott und auch Nonnas Jackfruit-Eintopf. Komm heil an und dreh dich nicht um!' },
    { it: 'Ġużè ripara tutto: motori, ruote, telai… ma non viene a prenderti. Devi andare tu da lui, con i rottami in tasca e i Corsari alle spalle. Più rottami porti, più rischi. Parti adesso?',
      de: 'Ġużè repariert alles: Motoren, Räder, Rahmen … aber er holt dich nicht ab. Du musst selbst zu ihm fahren, mit dem Schrott in der Tasche und den Korsaren im Nacken. Je mehr Schrott du dabeihast, desto mehr riskierst du. Fährst du jetzt los?' },
    { it: 'La bici fa un rumore strano? Allora è ora di andare a Żebbuġ. I pirati della strada conoscono questa via meglio di te e ti seguono dall\'inizio alla fine. Tieni il gas, salta bene e non fermarti a salutare!',
      de: 'Macht das Rad ein komisches Geräusch? Dann wird es Zeit, nach Żebbuġ zu fahren. Die Straßenpiraten kennen diesen Weg besser als du und verfolgen dich von Anfang bis Ende. Bleib auf dem Gas, spring sauber und halt nicht an, um zu grüßen!' }
  ];
  var TRIP_RADIO = [
    [
      { it: 'Vai da Ġużè? Digli che il suo conto del 1998 è ancora aperto!', de: 'Du fährst zu Ġużè? Sag ihm, dass seine Rechnung von 1998 noch offen ist!' },
      { it: 'I pirati ti seguono! Non perdere i rottami, tesoro.', de: 'Die Piraten verfolgen dich! Verlier den Schrott nicht, Schatz.' },
      { it: 'Tieni stretta la pentola di stuffat: i pirati ne vanno matti!', de: 'Halt den Topf mit Nonnas Jackfruit-Eintopf gut fest: Die Piraten sind verrückt danach!' }
    ], [
      { it: 'Qui Ġużè! Sento il tuo motore da qui. Brutta tosse… portamelo subito.', de: 'Hier Ġużè! Ich höre deinen Motor bis hierher. Übler Husten … bring ihn mir sofort.' },
      { it: 'Un predone dietro di te! Accelera e lascialo nella polvere.', de: 'Ein Räuber hinter dir! Gib Gas und lass ihn im Staub stehen.' },
      { it: 'Qui Ġużè! Ho il caffè pronto e la chiave inglese in mano.', de: 'Hier Ġużè! Der Kaffee ist fertig und den Schraubenschlüssel habe ich schon in der Hand.' }
    ], [
      { it: 'Se cadi adesso, i pirati prendono tutto. Niente pressione, eh!', de: 'Wenn du jetzt stürzt, nehmen die Piraten alles. Kein Druck, gell!' },
      { it: 'Prendi i rottami se puoi, ma la pelle vale di più!', de: 'Sammle den Schrott ein, wenn du kannst, aber deine Haut ist mehr wert!' },
      { it: 'Manca poco a Żebbuġ. Vedi già il campanile?', de: 'Es ist nicht mehr weit bis Żebbuġ. Siehst du schon den Kirchturm?' }
    ], [
      { it: 'Vedo l\'insegna dell\'officina! Ancora cento metri, forza!', de: 'Ich sehe das Schild der Werkstatt! Noch hundert Meter, los!' },
      { it: 'Qui Ġużè! Apro il portone: entra di corsa!', de: 'Hier Ġużè! Ich mache das Tor auf: Fahr schnell rein!' },
      { it: 'Ce l\'hai quasi fatta! I pirati stanno mangiando la tua polvere.', de: 'Du hast es fast geschafft! Die Piraten schlucken deinen Staub.' }
    ]
  ];
  var TRIP_F = [0.03, 0.34, 0.64, 0.9];

  function tripPlan(def) {
    return function (rng) {
      var R = rr(rng), d = def.difficulty, g = !!def.gentle, target = def.targetLength;
      var plan = [run(22), S('pirati')], est = 32, last = '', k = 0, guard = 0;
      var pool = g ? ['hills', 'whoops', 'hop', 'stairs', 'boostpad', 'trick', 'bridge', 'hills']
        : ['hills', 'whoops', 'jump', 'rocks', 'halfpipe', 'trick', 'blocks', 'bridge', 'boostpad', 'rockfall'];
      if (d >= 5) pool = pool.concat(['pit', 'wrecks', 'oil', 'rampSolid', 'quarry', 'trick']);
      if (d >= 7) pool = pool.concat(['padjump', 'drop', 'mega']);
      if (d >= 2) pool = pool.concat(['turbo']);          // v4 rampa turbo
      while (est < target - 34 && guard++ < 200) {
        var t = pool[Math.floor(rng() * pool.length)], it, L;
        if (t === last) continue;
        last = t;
        if (t === 'hills') { L = R(34, 44); it = hills(L, g ? 0.8 : 0.8 + d * 0.15, 2); }
        else if (t === 'whoops') { var wn = 4 + Math.floor(rng() * 3); L = wn * 3.6; it = whoops(wn, g ? 0.2 : 0.25 + d * 0.02, 3.6); }
        else if (t === 'hop') { L = 20; it = { t: 'hop', H: 0.45, theta: 14, landLen: 10 }; }
        else if (t === 'stairs') { L = 14; it = stairs(6, (rng() < 0.5 ? 1 : -1) * (g ? 0.2 : 0.25), 1.3); }
        else if (t === 'boostpad') { L = 16; it = boostpad(g ? 4 : 5); }
        else if (t === 'trick') { L = g ? 38 : 46; it = g ? trick(0.55, 17) : trick(0.8 + d * 0.1, 20 + d * 1.5); }
        else if (t === 'turbo') { L = 52 + d * 3; it = turbo(); }
        else if (t === 'bridge') { L = 15; it = rickety(R(7, 11), 0.25, { over: 'chasm' }); }
        else if (t === 'jump') { L = 32; it = jump(14 + d, 0.4 + d * 0.05, 1, { frac: 0.55 }); }
        else if (t === 'rocks') { L = 22; it = rocks(22, 3, 0.2 + d * 0.04); }
        else if (t === 'halfpipe') { L = 27; it = halfpipe(1 + d * 0.25, 24); }
        else if (t === 'blocks') { L = 19; it = blocks(2, 0.45); }
        else if (t === 'rockfall') { L = 18; it = rockfall(18); }
        else if (t === 'pit') { L = 32; it = pit(1 + Math.floor(rng() * 2)); }
        else if (t === 'wrecks') { L = 32; it = wrecks(2); }
        else if (t === 'oil') { L = 14; it = oil(14, 0.5); }
        else if (t === 'rampSolid') { L = 20; it = rampSolid(); }
        else if (t === 'quarry') { L = 60; it = quarry(3 + d * 0.4, 18, { rocks: 0 }); }
        else if (t === 'padjump') { L = 48; it = jump(20, 0.7, 1.2, { pad: 6, frac: 0.55, landLen: 14 }); }
        else if (t === 'drop') { L = 32; it = drop(3, { frac: 0.55 }); }
        else { L = 62; it = mega(24, 1.6, 1.5, 7, { frac: 0.52 }); }
        var gp = R(10, 15);
        plan.push(it, run(gp));
        est += L + gp;
        if (++k === 3) plan.push(S('officina'));
      }
      plan.push(run(16), S('rallentare'));
      return plan;
    };
  }

  var tripCache = {}, lastTrip = null;
  // RB.levels.trip(n, progressIndex): the n-th ride to the Officina for a player who has cleared
  // progressIndex levels. Deterministic: the same (n, progressIndex) always gives the same road.
  function trip(n, progressIndex) {
    n = Math.max(0, n | 0);
    var p = clamp(progressIndex | 0, 0, LIST.length), key = n + ':' + p;
    if (tripCache[key]) { lastTrip = tripCache[key]; return lastTrip; }
    var next = LIST[Math.min(p, LIST.length - 1)], look = TRIP_LOOKS[n % TRIP_LOOKS.length];
    // one notch easier than the next level: the bike may be limping to the mechanic
    var d = clamp(next.difficulty - (p >= 3 ? 1 : 0), 1, 9);
    var def = {
      id: 'trip', kind: 'trip', n: 0, tripN: n, rank: p + 1, gentle: p < 3, progress: p,
      name: { it: 'Verso l\'Officina di Ġużè', de: 'Auf dem Weg zu Ġużès Werkstatt' },
      place: OFFICINA.place, mapPos: { x: OFFICINA.mapPos.x, y: OFFICINA.mapPos.y }, theme: look.theme, palette: look.palette,
      seed: 770001 + n * 7919 + p * 104729, difficulty: d, topic: 'veicolo', grammar: TRIP_GRAMMAR[n % TRIP_GRAMMAR.length], sea: null,
      wind: look.wind, chase: { type: 'raiders', delay: 3, speed: 4 },
      briefing: TRIP_BRIEF[n % TRIP_BRIEF.length],
      recommended: { it: 'Porta pochi rottami alla volta, oppure fidati della tua guida.', de: 'Nimm nur wenig Schrott auf einmal mit – oder vertrau deinem Fahrkönnen.' },
      radioSrc: TRIP_RADIO.map(function (pool, i) { var l = pool[(n + i) % pool.length]; return { f: TRIP_F[i], it: l.it, de: l.de }; }),
      enemySrc: [E('predone', 0.3, 1 + (p >= 6 ? 1 : 0) + (p >= 16 ? 1 : 0), 7)],
      deco: look.deco, decoStep: 11, targetLength: 340 + Math.min(160, p * 6)
    };
    if (p >= 3) def.enemySrc.push(E('predone', 0.62, 1 + (p >= 10 ? 1 : 0) + (p >= 22 ? 1 : 0), 6));
    if (p >= 8) def.enemySrc.push(E('buggy', 0.47, 1 + (p >= 18 ? 1 : 0), 10));
    if (p >= 14) def.enemySrc.push(E('arpione', 0.78, 1 + (p >= 24 ? 1 : 0), 12));
    def.build = tripPlan(def);
    defineLazy(def);
    // fit the road into 300-550 m, then pick the fastest chase the expected bike still outruns
    var want = def.targetLength, rt = null, len = 0;
    for (var i = 0; i < 6; i++) {
      rt = assemble(def); len = rt.finishX - rt.startX;
      if (len >= 315 && len <= 535 && Math.abs(len - want) <= 45) break;
      def.targetLength = Math.round(def.targetLength * clamp(want / len, 0.6, 1.6));
    }
    var c = ctxFor(def), par = meta(def).parTime, F = [0.62, 0.56, 0.5, 0.45, 0.4, 0.34];
    for (i = 0; i < F.length; i++) {
      def.chase.speed = Math.round(c.v * F[i] * 10) / 10;
      if (chaseCheck(rt, def, c, par) >= 8) break;
    }
    tripCache[key] = def; lastTrip = def;
    return def;
  }

  // ------------------------------------------------------------------ bonus level: Gżira – Nativos Coffee (story.js block)
  // A short, calm side road next door to Sliema that ends in front of the café: the finish gate stands
  // right before the green NATIVO shopfront (object {type:'nativos_cafe', x}, drawn by render.js).
  // NOT part of LIST: the 30 levels, chapters, PAR table, trips and boss numbering stay untouched.
  // Unlocked by finishing def.unlockAfter (core: RB.game.isUnlocked); RB.levels.get('gzira') finds it.
  SEG.cafe = function (b, p) {
    var cx = r3(b.x + 16 + (p.dx || 4));          // the closing run(16) puts the finish at b.x + 14
    b.obj({ type: 'nativos_cafe', x: cx, w: 9 });
    b.nodeco.push([cx - 9, cx + 10]);
  };
  var BONUS = [
    {
      id: 'gzira', n: '☕', rank: 2, bonus: true, unlockAfter: 'sliema',
      place: 'Gżira', mapPos: { x: 78, y: 55 }, theme: 'coast',
      name: { it: 'Gżira – Nativos Coffee', de: 'Gżira – Nativos Coffee', es: 'Gżira – Nativos Coffee' },
      palette: { skyTop: '#3f7fc4', skyBottom: '#ffd59a', sun: '#fff0c0', far: '#a3b9c4', mid: '#dcb47a', ground: '#c99c5e', groundTop: '#efd49c', rock: '#a07a4a', sea: '#2a8fb0' },
      seed: 6006, difficulty: 2, gentle: true, topic: 'cibo', grammar: 'presente', sea: 2.5, chase: null, wind: W(1, 1, 9, 0.1),
      briefing: {
        it: 'Gżira è vicino a Sliema. Davanti c\'è il mare e l\'isola di Manoel. In Triq il-Gżira, al numero 6, c\'è un caffè: Nativos Coffee. È l\'ultimo posto dove la gente si siede e parla. Le armi restano fuori. Vai piano, goditi la strada e arriva al caffè!',
        de: 'Gżira liegt gleich neben Sliema. Davor liegen das Meer und Manoel Island. In der Triq il-Gżira, Hausnummer 6, gibt es ein Café: Nativos Coffee. Es ist der letzte Ort, an dem sich die Leute hinsetzen und reden. Waffen bleiben draußen. Fahr gemütlich, genieß die Strecke und komm am Café an!',
        es: 'Gżira está al lado de Sliema. Delante están el mar y la isla de Manoel. En Triq il-Gżira, número 6, hay un café: Nativos Coffee. Es el último lugar donde la gente se sienta y habla. Las armas se quedan fuera. Ve despacio, disfruta del camino y llega al café.'
      },
      recommended: { it: 'Basta la bici originale. Oggi niente pirati: solo strada, mare e caffè.', de: 'Das Originalrad reicht. Heute keine Piraten: nur Straße, Meer und Kaffee.', es: 'Basta la bici original. Hoy no hay piratas: solo carretera, mar y café.' },
      radioSrc: [
        { f: 0.02, it: 'Vai a Gżira? Brava gente lì. Al Nativos fanno un cortado buonissimo!', de: 'Du fährst nach Gżira? Gute Leute dort. Im Nativos machen sie einen superguten Cortado!', es: '¿Vas a Gżira? Buena gente allí. ¡En Nativos hacen un cortado buenísimo!' },
        { mark: 'boost', it: 'Lo sai? Anche i pirati lasciano le armi fuori dalla porta del caffè.', de: 'Weißt du was? Sogar die Piraten lassen ihre Waffen vor der Tür des Cafés.', es: '¿Sabes? Hasta los piratas dejan las armas fuera de la puerta del café.' },
        { mark: 'manoel', it: 'Guarda a destra: l\'isola di Manoel e il vecchio forte. Che bello il mare oggi!', de: 'Schau nach rechts: Manoel Island und das alte Fort. Wie schön das Meer heute ist!', es: 'Mira a la derecha: la isla de Manoel y el viejo fuerte. ¡Qué bonito está el mar hoy!' },
        { mark: 'trick', before: 16, it: 'Una piccola rampa! Un salto per festeggiare, poi un caffè.', de: 'Eine kleine Rampe! Ein Sprung zum Feiern, dann ein Kaffee.', es: '¡Una pequeña rampa! Un salto para celebrar y luego un café.' },
        { f: 0.9, it: 'Vedi l\'insegna verde? Ci sei! Portami una fetta di torta al pistacchio.', de: 'Siehst du das grüne Schild? Du bist da! Bring mir ein Stück Pistazienkuchen mit.', es: '¿Ves el letrero verde? ¡Ya llegas! Tráeme un trozo de tarta de pistacho.' }
      ],
      enemySrc: [],
      deco: [['palm', 3], ['lamp', 3], ['balcony', 3], ['luzzu', 1], ['church', 0.4], ['prickly_pear', 0.6], ['statue', 0.3]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(22), { t: 'sign', it: 'Benvenuti a Gżira', de: 'Willkommen in Gżira' }, deco('church', 8),
          hills(R(40, 46), 0.8, 2),
          run(16, 0.06), mark('boost'), boostpad(4),
          run(12), whoops(4, 0.2, 3.6),
          run(14), mark('manoel'), climb(1.8, 26),
          run(12), stairs(6, -0.2, 1.4),
          run(14, 0.05), { t: 'hop', H: 0.45, theta: 14, landLen: 10 },
          run(16), S('acrobazie'), mark('trick'), trick(0.5, 16),
          run(14), hills(R(36, 42), 0.7, 1),
          run(14), { t: 'sign', it: 'Nativos Coffee – sempre dritto', de: 'Nativos Coffee – immer geradeaus' },
          run(20, 0.03), { t: 'cafe' }
        ];
      }
    }
  ];

  // ------------------------------------------------------------------ v5 "Fuoristrada": offroad bonus levels
  // Boulder fields, rock ledges, scree, gullies and mud. Nearly impossible on the stock bike (no power, city
  // tyres slip on rock and gravel, the frame hangs up on boulders), fine with knobby / fat tyres and long
  // suspension, best with tank tracks. Unlocked one by one with chapter progress (def.unlockAfter), listed and
  // pinned on the map of their chapter (ui.js). Fuel is planned for a slow, thirsty tracked bike (def.expect).
  function boulders(n, h, o) { return mix({ t: 'boulders', n: n, h: h }, o); }
  function ledges(n, h, tread, o) { return mix({ t: 'ledges', n: n, h: h, tread: tread }, o); }
  function scree(h, a, o) { return mix({ t: 'scree', h: h, a: a }, o); }
  function gully(depth, floor, o) { return mix({ t: 'gully', depth: depth, floor: floor }, o); }
  function mud(len, depth) { return { t: 'mud', len: len, depth: depth }; }
  function SG(it, de, es) { return { t: 'sign', it: it, de: de, es: es }; }
  var OFFROAD_EXPECT = { energyMax: 140, energyUse: 2.9, topSpeed: 7 };
  var OFFROAD_DECO = [['garrigue', 5], ['rubble_wall', 2.5], ['prickly_pear', 1.5], ['skull_rock', 0.5], ['carob', 1]];
  var OFFROAD = [
    {
      id: 'il_qaws', n: '⛰', rank: 9, bonus: true, offroad: true, unlockAfter: 'anchor_bay', chapter: 'nord', chapterIndex: 0,
      place: 'Majjistral', mapPos: { x: 46, y: 55 }, theme: 'cliffs',
      name: { it: 'Il-Qaws – Il parco del Majjistral', de: 'Il-Qaws – Der Majjistral-Park', es: 'Il-Qaws – El parque del Majjistral' },
      palette: { skyTop: '#3b86c4', skyBottom: '#f3dba6', sun: '#fff3c4', far: '#7f9e8a', mid: '#8f9a5a', ground: '#b08a56', groundTop: '#d8bf86', rock: '#9a8466', sea: '#2a85a8' },
      seed: 9101, difficulty: 6, topic: 'direzioni', grammar: 'imperativo', sea: 6, chase: null, wind: W(-2, 3, 8, 0.2),
      expect: OFFROAD_EXPECT, par: 52,
      briefing: {
        it: 'Fuoristrada! Il parco del Majjistral è pieno di sassi, fango e sentieri di ghiaia. Qui non c\'è asfalto. Con le gomme da città scivoli: servono gomme tassellate, sospensioni lunghe… o i cingoli di Ġużè! Sali piano sui massi e non fermarti nel fango.',
        de: 'Gelände! Der Majjistral-Park ist voller Steine, Schlamm und Schotterwege. Hier gibt es keinen Asphalt. Mit Stadtreifen rutschst du: Du brauchst Stollenreifen, lange Federung … oder Ġużès Kettenraupen! Fahr langsam auf die Felsbrocken und bleib nicht im Schlamm stehen.',
        es: '¡Todoterreno! El parque del Majjistral está lleno de piedras, barro y caminos de grava. Aquí no hay asfalto. Con neumáticos de ciudad resbalas: necesitas neumáticos de tacos, suspensión larga… ¡o las orugas de Ġużè! Sube despacio a las rocas y no te pares en el barro.'
      },
      recommended: { it: 'Gomme tassellate o larghe e sospensioni lunghe. Con i cingoli è una passeggiata.', de: 'Stollen- oder Ballonreifen und lange Federung. Mit Kettenraupen ist es ein Spaziergang.', es: 'Neumáticos de tacos o anchos y suspensión larga. Con orugas es un paseo.' },
      radioSrc: [
        { f: 0.02, it: 'Qui comincia lo sterrato. Gas dolce, tesoro: sulla ghiaia la ruota gira a vuoto!', de: 'Hier beginnt die Schotterpiste. Sanft Gas geben, Schatz: Auf Kies dreht das Rad durch!', es: 'Aquí empieza la pista. Acelera suave, cariño: ¡en la grava la rueda patina!' },
        { mark: 'mud1', before: 12, it: 'Fango! Non frenare e non fermarti, altrimenti affondi.', de: 'Schlamm! Nicht bremsen und nicht anhalten, sonst versinkst du.', es: '¡Barro! No frenes y no te pares, o te hundes.' },
        { mark: 'rocks1', before: 14, it: 'Massi di globigerina! Sali piano, una ruota alla volta.', de: 'Globigerina-Felsbrocken! Fahr langsam hoch, ein Rad nach dem anderen.', es: '¡Rocas de globigerina! Sube despacio, una rueda cada vez.' },
        { mark: 'qaws', it: 'Guarda il mare: lì sotto c\'è il ponte di roccia, il Qaws. Bellissimo, vero?', de: 'Schau aufs Meer: Da unten ist die Felsbrücke, der Qaws. Wunderschön, oder?', es: 'Mira el mar: ahí abajo está el puente de roca, el Qaws. Precioso, ¿verdad?' },
        { f: 0.9, it: 'Ce l\'hai fatta! Adesso le tue gomme sono piene di fango. Lavale prima di entrare!', de: 'Geschafft! Jetzt sind deine Reifen voller Schlamm. Wasch sie, bevor du reinkommst!', es: '¡Lo lograste! Ahora tus ruedas están llenas de barro. ¡Lávalas antes de entrar!' }
      ],
      enemySrc: [E('gabbiano', 0.3, 2, 9), E('predone', 0.62, 2, 8)],
      deco: OFFROAD_DECO, decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(18), SG('Parco del Majjistral – Strada sterrata', 'Majjistral-Park – Schotterpiste', 'Parque del Majjistral – Camino de tierra'), deco('rubble_wall', 6),
          hills(R(30, 36), 0.7, 2), run(10, 0.1), mark('mud1'), mud(R(18, 22), 0.6),
          scree(4.5, 28), run(12, 0.1),
          mark('rocks1'), boulders(5, 0.65), run(14, 0.08),
          ledges(3, 0.65, 4.5), run(16), S('dissestata'),
          mud(R(20, 24), 0.7), run(8, 0.1), mark('qaws'), boulders(5, 0.7, { tight: true }),
          run(16), gully(4.5, 18, { a1: 30, a2: 36, out: 5 }), run(18, 0.08),
          scree(-4, 26), run(12), boulders(4, 0.75), run(14), SG('Il-Qaws – Il ponte di roccia', 'Il-Qaws – Die Felsbrücke', 'Il-Qaws – El puente de roca'),
          hills(R(26, 30), 0.6, 1), run(12), mud(16, 0.5), scree(3.5, 28), run(18, 0.05)
        ];
      }
    },
    {
      id: 'dingli_rock', n: '⛰', rank: 13, bonus: true, offroad: true, unlockAfter: 'dingli', chapter: 'sud', chapterIndex: 1,
      place: 'Dingli', mapPos: { x: 52, y: 77 }, theme: 'cliffs',
      name: { it: 'Dingli – Il muro di roccia', de: 'Dingli – Die Felswand', es: 'Dingli – El muro de roca' },
      palette: { skyTop: '#2f6f8c', skyBottom: '#f2c48a', sun: '#ffe0a0', far: '#6d8a86', mid: '#a1835a', ground: '#b48c58', groundTop: '#dcc08a', rock: '#8e7556', sea: '#1d6b7a' },
      seed: 9202, difficulty: 7, topic: 'azione', grammar: 'presente', sea: 9, chase: null, wind: W(-4, 4, 7, 0.25),
      expect: OFFROAD_EXPECT, par: 56,
      briefing: {
        it: 'Sopra le scogliere di Dingli la strada finisce. Davanti a te c\'è un muro di roccia a gradini, poi ghiaia ripida e massi grandi. Le ruote normali si incastrano sui sassi e la bici resta appesa con la pancia. Con i cingoli invece sali come un carro armato!',
        de: 'Über den Klippen von Dingli endet die Straße. Vor dir liegt eine Felswand mit Stufen, dann steiler Schotter und große Felsbrocken. Normale Räder bleiben an den Steinen hängen und das Rad hängt mit dem Bauch auf. Mit Kettenraupen dagegen kletterst du wie ein Panzer!',
        es: 'Sobre los acantilados de Dingli la carretera se acaba. Delante tienes un muro de roca con escalones, luego grava empinada y rocas grandes. Las ruedas normales se atascan en las piedras y la bici se queda colgada de la panza. ¡Con orugas, en cambio, subes como un tanque!'
      },
      recommended: { it: 'Cingoli, oppure gomme chiodate e sospensioni lunghe. Le gomme da città non bastano.', de: 'Kettenraupen oder Spikereifen und lange Federung. Stadtreifen reichen nicht.', es: 'Orugas, o neumáticos con clavos y suspensión larga. Los neumáticos de ciudad no bastan.' },
      radioSrc: [
        { f: 0.02, it: 'Il muro di Dingli! Ogni gradino è alto come un tavolo. Gas costante, non a colpi!', de: 'Die Wand von Dingli! Jede Stufe ist so hoch wie ein Tisch. Gleichmäßig Gas geben, nicht ruckartig!', es: '¡El muro de Dingli! Cada escalón es alto como una mesa. ¡Acelera constante, no a golpes!' },
        { mark: 'wall', before: 10, it: 'Adesso sali! Se la ruota davanti si alza, lascia un attimo il gas.', de: 'Jetzt hoch! Wenn das Vorderrad steigt, lass kurz das Gas los.', es: '¡Ahora sube! Si la rueda delantera se levanta, suelta un momento el gas.' },
        { mark: 'scree', before: 12, it: 'Ghiaia! Qui le gomme lisce girano a vuoto. Le tassellate mordono.', de: 'Schotter! Hier drehen glatte Reifen durch. Stollenreifen beißen sich fest.', es: '¡Grava! Aquí los neumáticos lisos patinan. Los de tacos muerden.' },
        { mark: 'field', it: 'Un campo di massi. Senza cingoli la pancia della bici tocca. Piano piano!', de: 'Ein Feld voller Felsbrocken. Ohne Ketten setzt der Bauch des Rads auf. Ganz langsam!', es: 'Un campo de rocas. Sin orugas, la panza de la bici toca. ¡Poco a poco!' },
        { f: 0.9, it: 'In cima! Da qui vedi Filfla in mezzo al mare. Bravissimo!', de: 'Oben! Von hier siehst du Filfla mitten im Meer. Großartig!', es: '¡Arriba! Desde aquí ves Filfla en medio del mar. ¡Buenísimo!' }
      ],
      enemySrc: [E('gabbiano', 0.22, 2, 9), E('cecchino', 0.5, 1, 10), E('predone', 0.74, 2, 8)],
      deco: OFFROAD_DECO, decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(18), SG('Dingli – Fine della strada', 'Dingli – Ende der Straße', 'Dingli – Fin de la carretera'), deco('rubble_wall', 5),
          hills(R(26, 30), 0.6, 1), run(12, 0.1), boulders(5, 0.75), run(14, 0.08),
          mark('wall'), ledges(5, 0.8, 3.6, { ang: 39 }), run(14), S('salita'),
          mud(18, 0.6), mark('scree'), scree(6.5, 32), run(14, 0.1),
          mark('field'), boulders(6, 0.9, { tight: true }), run(16),
          ledges(3, 0.85, 4.2, { ang: 40 }), run(12, 0.1), gully(5.5, 20, { a1: 32, a2: 37, out: 6, boulders: 1, bh: 0.7 }), run(16, 0.08),
          SG('Pericolo – Scogliera', 'Gefahr – Steilküste', 'Peligro – Acantilado'), boulders(5, 0.9, { tight: true }), run(14),
          scree(-4.5, 30), run(12), ledges(3, 0.7, 4, { down: true }), run(16, 0.06), mud(16, 0.5), scree(4, 30), run(16, 0.05)
        ];
      }
    },
    {
      id: 'wied_babu', n: '⛰', rank: 17, bonus: true, offroad: true, unlockAfter: 'blue_grotto', chapter: 'sud', chapterIndex: 1,
      place: 'Wied Babu', mapPos: { x: 69, y: 89 }, theme: 'cliffs',
      name: { it: 'Wied Babu – La gola dei massi', de: 'Wied Babu – Die Schlucht der Felsbrocken', es: 'Wied Babu – El barranco de las rocas' },
      palette: { skyTop: '#2c6f9a', skyBottom: '#f0cf98', sun: '#fff0bd', far: '#7a8f7a', mid: '#94804f', ground: '#ad8654', groundTop: '#d6b981', rock: '#8a6f50', sea: '#1d708a' },
      seed: 9303, difficulty: 8, topic: 'viaggio', grammar: 'passato_prossimo', sea: 10, chase: null, wind: W(-2, 3, 8, 0.2),
      expect: OFFROAD_EXPECT, par: 61,
      briefing: {
        it: 'Wied Babu è una gola profonda vicino alla Grotta Azzurra. Ci sono grotte, fichi d\'India e massi enormi. La strada scende in fondo alla gola, nel fango, e poi risale su pareti di roccia ripidissime. Con i cingoli e un po\' di coraggio esci dall\'altra parte!',
        de: 'Wied Babu ist eine tiefe Schlucht bei der Blauen Grotte. Es gibt Höhlen, Kaktusfeigen und riesige Felsbrocken. Der Weg führt hinab in den Schlamm am Grund der Schlucht und dann über sehr steile Felswände wieder hinauf. Mit Kettenraupen und etwas Mut kommst du auf der anderen Seite heraus!',
        es: 'Wied Babu es un barranco profundo cerca de la Gruta Azul. Hay cuevas, chumberas y rocas enormes. El camino baja al fondo del barranco, al barro, y luego vuelve a subir por paredes de roca muy empinadas. ¡Con orugas y un poco de valor sales por el otro lado!'
      },
      recommended: { it: 'Cingoli! Oppure gomme chiodate, motore forte e sospensioni lunghe.', de: 'Kettenraupen! Oder Spikereifen, ein starker Motor und lange Federung.', es: '¡Orugas! O neumáticos con clavos, motor fuerte y suspensión larga.' },
      radioSrc: [
        { f: 0.02, it: 'Entri nella gola di Wied Babu. Laggiù è buio e c\'è tanto fango.', de: 'Du fährst in die Schlucht Wied Babu. Da unten ist es dunkel und es gibt viel Schlamm.', es: 'Entras en el barranco de Wied Babu. Allí abajo está oscuro y hay mucho barro.' },
        { mark: 'g1', before: 10, it: 'Giù nella gola! Frena poco, la ghiaia scivola.', de: 'Runter in die Schlucht! Wenig bremsen, der Schotter rutscht.', es: '¡Abajo al barranco! Frena poco, la grava resbala.' },
        { mark: 'wallout', it: 'E adesso su per la parete! I cingoli mordono la roccia come i denti di un cane.', de: 'Und jetzt die Wand hinauf! Die Ketten beißen in den Fels wie die Zähne eines Hundes.', es: '¡Y ahora pared arriba! Las orugas muerden la roca como los dientes de un perro.' },
        { mark: 'g2', before: 12, it: 'Un\'altra gola, più profonda. Coraggio, ci sei quasi!', de: 'Noch eine Schlucht, tiefer. Mut, du hast es fast geschafft!', es: 'Otro barranco, más profundo. ¡Ánimo, ya casi estás!' },
        { f: 0.9, it: 'Fuori dalla gola! Vedi il mare? Laggiù c\'è la Grotta Azzurra.', de: 'Raus aus der Schlucht! Siehst du das Meer? Da unten ist die Blaue Grotte.', es: '¡Fuera del barranco! ¿Ves el mar? Allí abajo está la Gruta Azul.' }
      ],
      enemySrc: [E('gabbiano', 0.18, 2, 9), E('predone', 0.42, 2, 8), E('vespa', 0.66, 2, 9), E('cecchino', 0.84, 1, 10)],
      deco: OFFROAD_DECO, decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(18), SG('Wied Babu – Sentiero della gola', 'Wied Babu – Schluchtpfad', 'Wied Babu – Sendero del barranco'), deco('rubble_wall', 6),
          hills(R(24, 28), 0.6, 1), run(12, 0.1), boulders(5, 0.8, { tight: true }), run(14, 0.08),
          mark('g1'), gully(6.5, 20, { a1: 33, a2: 37, out: 7, boulders: 2, bh: 0.7 }), mark('wallout'), run(16, 0.08),
          S('massi'), boulders(6, 1.0, { tight: true }), run(14), mud(22, 0.7), scree(5, 32), run(12, 0.1),
          ledges(4, 0.85, 3.6, { ang: 40 }), run(14, 0.08),
          mark('g2'), gully(7.5, 22, { a1: 34, a2: 38, out: 8, boulders: 2, bh: 0.8 }), run(16, 0.08),
          SG('Grotta Azzurra 2 km', 'Blaue Grotte 2 km', 'Gruta Azul 2 km'), boulders(5, 1.0), run(12), scree(-5, 30), run(12, 0.08),
          ledges(3, 0.7, 4, { down: true }), run(14), mud(18, 0.6), scree(4, 32), run(18, 0.05)
        ];
      }
    },
    {
      id: 'ta_cenc', n: '⛰', rank: 25, bonus: true, offroad: true, unlockAfter: 'ggantija', chapter: 'gozo', chapterIndex: 2,
      place: 'Ta\' Ċenċ (Għawdex)', mapPos: { x: 22, y: 29 }, theme: 'desert',
      name: { it: 'Ta\' Ċenċ – L\'altopiano dei sassi', de: 'Ta\' Ċenċ – Die Steinhochebene', es: 'Ta\' Ċenċ – La meseta de piedras' },
      palette: { skyTop: '#4a7fb0', skyBottom: '#f6d29a', sun: '#fff0b8', far: '#8d9a86', mid: '#a68b5a', ground: '#b9935c', groundTop: '#e0c68e', rock: '#937a5a', sea: '#2a7fa0' },
      seed: 9404, difficulty: 9, topic: 'storia', grammar: 'imperfetto', sea: 12, chase: null, wind: W(-5, 5, 6, 0.3),
      expect: OFFROAD_EXPECT, par: 62,
      briefing: {
        it: 'L\'altopiano di Ta\' Ċenċ, a Gozo, è una distesa di sassi sopra le scogliere. Qui ci sono antichi solchi nella roccia e dolmen di migliaia di anni fa. Il vento è forte, i massi sono grandi e le gole sono ripide. È la prova finale per i veri fuoristradisti!',
        de: 'Die Hochebene Ta\' Ċenċ auf Gozo ist eine Steinwüste über den Klippen. Hier gibt es uralte Karrenspuren im Fels und Dolmen, Tausende Jahre alt. Der Wind ist stark, die Felsbrocken sind groß und die Schluchten steil. Die Abschlussprüfung für echte Geländefahrer!',
        es: 'La meseta de Ta\' Ċenċ, en Gozo, es un mar de piedras sobre los acantilados. Aquí hay antiguos surcos en la roca y dólmenes de hace miles de años. El viento es fuerte, las rocas son grandes y los barrancos empinados. ¡La prueba final para los verdaderos todoterrenos!'
      },
      recommended: { it: 'Cingoli potenziati e un motore forte. Porta energia: i cingoli consumano tanto!', de: 'Aufgerüstete Kettenraupen und ein starker Motor. Nimm Energie mit: Ketten verbrauchen viel!', es: 'Orugas mejoradas y un motor fuerte. ¡Lleva energía: las orugas gastan mucho!' },
      radioSrc: [
        { f: 0.02, it: 'Benvenuto a Ta\' Ċenċ! Un tempo qui passavano i carri sulla roccia. Oggi passi tu.', de: 'Willkommen in Ta\' Ċenċ! Früher fuhren hier Karren über den Fels. Heute fährst du.', es: '¡Bienvenido a Ta\' Ċenċ! Antes aquí pasaban carros sobre la roca. Hoy pasas tú.' },
        { mark: 'plateau', it: 'L\'altopiano dei sassi. Ogni masso è un piccolo monte: sali, scendi, sali!', de: 'Die Steinhochebene. Jeder Felsbrocken ist ein kleiner Berg: rauf, runter, rauf!', es: 'La meseta de piedras. Cada roca es un pequeño monte: ¡sube, baja, sube!' },
        { mark: 'dolmen', it: 'Guarda, un dolmen! Lo costruivano senza macchine, solo con le braccia.', de: 'Schau, ein Dolmen! Den haben sie ohne Maschinen gebaut, nur mit den Armen.', es: '¡Mira, un dolmen! Lo construían sin máquinas, solo con los brazos.' },
        { mark: 'g1', before: 12, it: 'La gola più profonda di Gozo. Se la pancia tocca, dai gas piano.', de: 'Die tiefste Schlucht von Gozo. Wenn der Bauch aufsetzt, gib sanft Gas.', es: 'El barranco más profundo de Gozo. Si la panza toca, acelera suave.' },
        { f: 0.9, it: 'Sei un vero fuoristradista! Ġużè sarà fiero dei suoi cingoli.', de: 'Du bist ein echter Geländefahrer! Ġużè wird stolz auf seine Ketten sein.', es: '¡Eres un auténtico todoterreno! Ġużè estará orgulloso de sus orugas.' }
      ],
      enemySrc: [E('gabbiano', 0.16, 2, 9), E('buggy', 0.38, 1, 10), E('predone', 0.58, 2, 8), E('catapulta', 0.76, 1, 10), E('vespa', 0.88, 2, 9)],
      deco: [['garrigue', 5], ['rubble_wall', 2], ['skull_rock', 1], ['carob', 0.6], ['prickly_pear', 1]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(18), SG('Ta\' Ċenċ – Altopiano', 'Ta\' Ċenċ – Hochebene', 'Ta\' Ċenċ – Meseta'), deco('rubble_wall', 6),
          hills(R(24, 28), 0.6, 1), run(12, 0.1), mud(16, 0.5), scree(6, 32), run(12, 0.08),
          mark('plateau'), boulders(6, 1.05, { tight: true }), run(14), mud(20, 0.7), run(8, 0.1),
          ledges(5, 0.9, 3.4, { ang: 40 }), run(14), mark('dolmen'), deco('dolmen', 4), run(14, 0.06),
          S('dissestata'), boulders(6, 1.1, { tight: true }), run(14, 0.08),
          mark('g1'), gully(8, 22, { a1: 34, a2: 39, out: 9, boulders: 2, bh: 0.85 }), run(16, 0.08),
          mud(16, 0.6), scree(7, 34), run(12), boulders(5, 1.1), run(14), SG('Pericolo – Scogliera', 'Gefahr – Steilküste', 'Peligro – Acantilado'),
          gully(6, 20, { a1: 33, a2: 38, out: 6.5, boulders: 1, bh: 0.8 }), run(14, 0.08), ledges(4, 0.8, 3.6, { down: true }), run(12),
          mud(18, 0.6), run(18, 0.05)
        ];
      }
    }
  ];
  OFFROAD.forEach(function (d) { BONUS.push(d); });
  BONUS.forEach(function (d) {
    d.kind = 'level'; if (!d.chapter) { d.chapter = 'nord'; d.chapterIndex = 0; }
    if (!BY_ID[d.id]) BY_ID[d.id] = d;
    defineLazy(d);
  });

  // ------------------------------------------------------------------ public API
  RB.levels = {
    bonus: BONUS,
    offroad: OFFROAD,
    list: LIST,
    chapters: CHAPTERS,
    world2: LIST2,                // v12 "Malta di Sotto": 15 more levels (n 31..45), unlocked by grand_harbour
    world3: LIST3,                // v15 "Malta nel Cielo": 15 more levels (n 46..60), unlocked by ruggine_madre
    chapters2: CHAPTERS2,
    chapters3: CHAPTERS3,
    all: LIST.concat(LIST2, LIST3),
    officina: OFFICINA,
    signs: SIGNS,
    bossAt: BOSS_AT,
    get: function (id) { return BY_ID[id] || (id === 'trip' ? lastTrip : null); },
    build: function (def) {
      if (typeof def === 'string') def = BY_ID[def] || (def === 'trip' ? lastTrip : null);
      if (!def) return null;
      if (typeof def.build !== 'function' && def.id && BY_ID[def.id]) def = BY_ID[def.id];
      return assemble(def);
    },
    trip: trip,
    chapterOf: function (id) {
      var d = BY_ID[id];
      if (!d) return null;
      if (d.world === 3) return CHAPTERS3[d.chapterIndex - CHAPTERS.length - CHAPTERS2.length];
      return d.world === 2 ? CHAPTERS2[d.chapterIndex - CHAPTERS.length] : CHAPTERS[d.chapterIndex];
    },
    groundY: groundY,
    surfaceY: surfaceY,
    validate: validate,
    reach: reach,
    minSpeed: minSpeed,
    designSpeed: function (diff) { return SPEED[clamp(diff | 0, 1, 10)]; },
    estimateTime: function (rt, v) { return timeline(rt, v || ctxFor(rt.def).v).total; }
  };
})();
