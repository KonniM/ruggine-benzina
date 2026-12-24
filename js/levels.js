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
 * v16 world 4 "Malta nel Tempo": rt.timeZones [{x0,x1,k}] (k < 1 hostiles slow, > 1 fast), rt.hammers
 *   [{id,x,w,y,h,period,phase,dmg}] (clock hammers over flat road), rt.belts [{x0,x1,v,teeth?}] (moving ground, + = with
 *   the rider), rt.year. Features 'hammers', 'belt', 'timefield', 'teeth', 'dunes'; bridge deck:'chain' = the harbour chain;
 *   surface zones with sand:true = dune sand. def.weather / def.weatherK (0..1) for every level (table WEATHER).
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
    this.tzones = []; this.hammers = []; this.belts = [];   // world 4: time fields {x0,x1,k}, clock hammers, moving ground
    this.lowGrav = !!def.sky || gravOf(def) < 0.95;         // long flat run-ups and landings (bikes fly far)
  }
  // what is under a gap: the sea, a chasm, or (world 3, the sky) nothing but clouds
  function overOf(def, o) { return o || (def.sky || def.world === 3 || (def.world === 4 && def.theme !== 'assedio') ? 'void' : (def.sea != null ? 'sea' : 'chasm')); }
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
  // The great leap (level.leap, once per level): the glass wall of the greenhouse, a long straight run-up, a launch plate that brings every bike
  // to the same speed, a gap from cliff to cliff and a long landing face. Rules: physics.js; show: setpiece.js.
  // p: runup, v (speed at the edge), theta, H (ramp height), w (gap), plate (length before the ramp)
  SEG.leap = function (b, p) {
    var theta = p.theta || 28, v = p.v || 23.2, H = p.H || 2.6, w = p.w || 50, th = theta * DEG, xr, a = 28, ta = Math.tan(a * DEG);
    b.level(8);
    var glassX = b.x; xr = b.x;
    if (p.sign) { b.level(16); SEG.sign(b, { key: 'leap', it: p.sign[0], de: p.sign[1], es: p.sign[2] }); b.level((p.runup || 84) - 16); }      // once, outside
    else b.level(p.runup || 84);
    var strip0 = b.x - (p.plate || 16);
    b.kicker(H, theta);
    var lipX = b.x, lipY = b.y, vx = v * Math.cos(th), t = w / vx, y = v * Math.sin(th) * t - 0.5 * G * t * t, drop = r3(3.5 - y);    // 3.5 m of air above the far edge
    b.gap(w, -drop);
    var sx0 = b.x, sy0 = b.y;
    b.shape(3, function (u) { return -ta * 3 * u * u / 2; }, 0.7);
    b.shape(p.face || 24, function (u) { return -ta * (p.face || 24) * u; }, 1.2);
    b.shape(12, function (u) { return -ta * 12 * (u - u * u / 2); }, 0.9);
    var ex = b.x;
    b.level(p.out || 46);
    var fl = flight(b, lipX, lipY + 0.35, v, theta);
    b.leap = { look: p.look || null, glassX: r3(glassX), strip0: r3(strip0), back: r3(Math.max(glassX + 3, lipX - 58)), x0: lipX, y0: lipY, x1: r3(lipX + w), y1: sy0, seaY: r3(lipY - 60), ledgeY: r3(lipY - 7), v: v, theta: theta, air: r3(fl.t), landX: r3(fl.x), end: r3(b.x), broken: false };
    b.solids.push({ kind: 'rock', ledge: true, poly: [[r3(lipX + 0.3), r3(lipY - 9.4)], [r3(lipX + 3), r3(lipY - 9.2)], [r3(lipX + 8.4), r3(lipY - 7.5)], [r3(lipX + 8.6), r3(lipY - 7)], [r3(lipX + 0.3), r3(lipY - 7.01)]] });
    b.features.push({
      type: 'gap', leap: true, mega: true, x0: lipX, x1: r3(lipX + w), w: w, theta: theta, H: H, drop: drop, lipY: lipY, landY: r3(lipY - drop),
      vLip: v, vMin: r3(minSpeed(theta, drop, w + BIKE_MARGIN)), pad: 1, over: overOf(b.def, p.over), runupX: strip0, wMax: w
    });
    b.steep.push([strip0 + 10, lipX + 0.5], [sx0 - 0.5, ex]);
    b.markDanger(glassX - 6, b.x, 'leap');
    b.tough.push(xr);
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
    if (b.lowGrav) runup = Math.max(runup, p.mega ? 36 : 30);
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
    var landLen = p.landLen || (p.mega ? (b.lowGrav ? 44 : 24) : 12), landDrop = p.landDrop == null ? (drop < 0 ? 0 : (p.mega ? 3 : 1)) : p.landDrop;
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
    if (p.updraft) { var wz = b.obj({ type: 'windzone', x: r3(lipX + w / 2), w: r3(w + 8), force: p.updraft, dir: 'up', h: 16, y: r3(Math.min(lipY, lipY - drop) - 2), fixedY: true }); if (over === 'void') wz.fan = true; }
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
    boss_pescatore: { it: 'Pericolo: il Pescatore', de: 'Gefahr: der Fischer', es: 'Peligro: el Pescador' },
    boss_rottame: { it: 'Pericolo: il Re dei Rottami', de: 'Gefahr: der Schrottkönig', es: 'Peligro: el Rey de la Chatarra' },
    boss_cavaliere: { it: 'Pericolo: il Cavaliere Nero', de: 'Gefahr: der Schwarze Ritter', es: 'Peligro: el Caballero Negro' },
    boss_tempesta: { it: 'Pericolo: la Strega della Tempesta', de: 'Gefahr: die Sturmhexe', es: 'Peligro: la Bruja de la Tormenta' },
    boss_gigante: { it: 'Pericolo: il Gigante di Ġgantija', de: 'Gefahr: der Riese von Ġgantija', es: 'Peligro: el Gigante de Ġgantija' },
    boss_corsaro: { it: 'Pericolo: il Gran Corsaro', de: 'Gefahr: der Große Korsar', es: 'Peligro: el Gran Corsario' },
    boss_treno: { it: 'Pericolo: il Treno Fantasma', de: 'Gefahr: der Geisterzug', es: 'Peligro: el Tren Fantasma' },
    boss_elefante: { it: 'Pericolo: l\'Elefante di Ferro', de: 'Gefahr: der Eiserne Elefant', es: 'Peligro: el Elefante de Hierro' },
    boss_regina: { it: 'Pericolo: la Regina della Ruggine', de: 'Gefahr: die Rostkönigin', es: 'Peligro: la Reina del Óxido' },
    boss_gabbiere: { it: 'Pericolo: la vedetta', de: 'Gefahr: der Ausguck', es: 'Peligro: el vigía' },
    boss_gladiatori: { it: 'Pericolo: Fede, Speranza e Carità', de: 'Gefahr: Glaube, Hoffnung und Liebe', es: 'Peligro: Fe, Esperanza y Caridad' },
    boss_ammiraglio: { it: 'Pericolo: l\'Ammiraglio', de: 'Gefahr: der Admiral', es: 'Peligro: el Almirante' },
    boss_basilisco: { it: 'Pericolo: il Basilisco', de: 'Gefahr: der Basilisk', es: 'Peligro: el Basilisco' },
    boss_nonna3000: { it: 'Pericolo: Nonna 3000', de: 'Gefahr: Nonna 3000', es: 'Peligro: Nonna 3000' },
    boss_orologiaio: { it: 'Pericolo: l\'Orologiaio', de: 'Gefahr: der Uhrmacher', es: 'Peligro: el Relojero' },
    boss_aaron: { it: 'Esame finale: Aaron', de: 'Letzte Prüfung: Aaron', es: 'Examen final: Aaron' },
    boss_francesco: { it: 'Interrogazione: il prof Francesco', de: 'Mündliche Prüfung: Professor Francesco', es: 'Examen oral: el profesor Francesco' }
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
    if (over === 'void') dz.fan = true;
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
  // ---- world 4 "Malta nel Tempo"
  // Clock hammers over flat road (rt.hammers; physics: RB.physics.hammerPos). p: n, gap, w, h, period, phase, dphase, dmg, lead, tail
  SEG.hammers = function (b, p) {
    var n = p.n || 1, gap = Math.max(14, p.gap || 18), w = p.w || 3.2, x0 = b.x, i;
    b.level(Math.max(14 + w / 2, p.lead || 16));
    for (i = 0; i < n; i++) {
      if (i) b.level(gap);
      b.hammers.push({
        x: r3(b.x), w: w, y: r3(b.y), h: p.h || 5, period: p.period || 3.2,
        phase: r3((((p.phase || 0) + i * (p.dphase == null ? 0.37 : p.dphase)) % 1 + 1) % 1), dmg: p.dmg || 0.12
      });
    }
    b.level(Math.max(6, p.tail || 12));
    b.features.push({ type: 'hammers', x0: r3(x0), x1: r3(b.x), n: n });
    b.markDanger(x0, b.x, 'hammer');
    b.jacks.push({ x: r3(b.x - 2), dy: 1.1, ground: true, risk: 1 });
  };
  // moving ground: p.len metres at p.v m/s (+ = with the rider, - = against him)
  SEG.belt = function (b, p) {
    b.level(3);
    var x0 = b.x;
    b.level(Math.max(12, p.len));
    var o = { x0: r3(x0), x1: r3(b.x), v: p.v };
    if (p.teeth) o.teeth = true;
    b.belts.push(o);
    b.level(3);
    b.features.push({ type: 'belt', x0: o.x0, x1: o.x1, v: p.v });
    b.markDanger(x0 - 2, b.x, 'belt');
  };
  // a time field (rt.timeZones: k < 1 = hostiles slowed, k > 1 = faster) over whatever segments it wraps
  SEG.timezone = function (b, p) {
    var x0 = b.x + 1;
    b.level(4);
    p.segs.forEach(function (s) { SEG[s.t](b, s); });
    b.level(4);
    b.tzones.push({ x0: r3(x0), x1: r3(b.x - 1), k: p.k });
    b.features.push({ type: 'timefield', x0: r3(x0), x1: r3(b.x - 1), k: p.k });
  };
  // flat-topped bumps: battlements, gear teeth. p: n, h, w (top width), ang, gap (floor between two teeth)
  SEG.teeth = function (b, p) {
    var x0 = b.x, h = p.h, ang = Math.min(p.ang || 26, b.c.short), run = Math.max(0.5, h / Math.tan(ang * DEG)), i;
    b.level(3);
    for (i = 0; i < p.n; i++) {
      var hh = h * b.R(0.85, 1), y0 = b.y;
      b.segTo(b.x + run, y0 + hh); b.level(p.w); b.segTo(b.x + run, y0); b.level(p.gap || 4);
    }
    b.steep.push([x0, b.x]);
    b.features.push({ type: 'teeth', x0: x0, x1: b.x, n: p.n, h: h });
    b.markDanger(x0, b.x, 'teeth');
    b.tough.push(x0);
  };
  // sand dunes: long windward side, steeper lee side, loose sand under the tyres
  SEG.dunes = function (b, p) {
    var x0 = b.x, i;
    for (i = 0; i < p.n; i++) {
      var h = p.h * b.R(0.75, 1), wl = p.wl * b.R(0.9, 1.1), lim = b.c.sust * 0.95;
      var L1 = Math.max(wl * 0.62, PI * h / (2 * Math.tan(lim * DEG))), L2 = Math.max(wl * 0.38, PI * h / (2 * Math.tan(lim * DEG)));
      b.shape(L1, function (t) { return h * ease(t); });
      b.shape(L2, function (t) { return -h * ease(t); });
    }
    surface(b, 'gravel', x0, b.x);
    b.objs[b.objs.length - 1].sand = true;       // look / sound: sand (the grip is that of loose gravel)
    b.features.push({ type: 'dunes', x0: x0, x1: b.x });
    b.markDanger(x0, b.x, 'dunes');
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
    if (b.tzones.length) rt.timeZones = b.tzones.slice();
    if (b.belts.length) rt.belts = b.belts.slice();
    if (b.hammers.length) rt.hammers = b.hammers.map(function (h, i) { var o = { id: def.id + '-hammer-' + (i + 1) }; for (var k in h) o[k] = h[k]; return o; });
    if (def.year != null) rt.year = def.year;
    if (def.kind === 'trip') { rt.marks.officina = r3(finishX + 10); rt.features.push({ type: 'officina', x0: r3(finishX + 4), x1: r3(finishX + 18) }); }
    rt.startY = r3(groundY(rt, rt.startX) + 1.0);
    if (b.leap) { if (b.leap.look) rt.flight = b.leap; else rt.leap = b.leap; }
    if (b.marks.convoy) { rt.convoy = b.marks.convoy; b.markDanger(rt.convoy - 6, rt.convoy + 100, 'convoy'); }
    var rl = b.leap || null;
    if (rt.def && rt.def.chase && rt.def.chase.scene || b.def.chase && b.def.chase.scene) {      // the sandstorm as a scene: seen at x0, swallows the rider at xi, ends at xb
      rt.storm = { x0: b.marks.storm0, xi: b.marks.stormIn, xb: b.marks.stormOut, lip: null, land: null };
      b.features.forEach(function (f) { if (f.type === 'trick' && f.x0 > rt.storm.xi && f.x0 < rt.storm.xb) { rt.storm.lip = f.x0; rt.storm.land = f.landX; } });
      b.markDanger(rt.storm.x0 - 8, rt.storm.xb + 44, 'storm');                                                            // no word gates while it hunts the rider
    }
    place(rt, b);
    var stC = 0;      // one crate waits behind the storm
    if (rt.storm) rt.objects = rt.objects.filter(function (o) { if (!(o.type === 'crate' && o.x > rt.storm.x0 - 4 && o.x < rt.storm.xb + 8)) return true; if (stC++ || o.fixedY) return false; o.y = r3(o.y - groundY(rt, o.x) + groundY(rt, rt.storm.xb + 16)); o.x = r3(rt.storm.xb + 16); return true; });
    if (rl) rt.objects.forEach(function (o, i) {   // gears from the ramp and the gap lie on the run-up instead
      if (o.type === 'scrap' && !(o.x < rl.strip0 || o.x > rl.landX + 8)) { o.x = r3(rl.glassX + 8 + (i * 1.7) % (rl.strip0 - rl.glassX - 12)); o.y = r3(groundY(rt, o.x) + 0.75); o.risk = 0; }
    });
    if (rl) rt.objects = rt.objects.filter(function (o) { return o.type === 'finish' || o.type === 'scrap' && (o.x < rl.strip0 || o.x > rl.landX + 8) || o.type === 'sign' || o.type === 'fuel' && o.x < rl.strip0 || !(o.x > rl.glassX - 2 && (o.type === 'deco' && !rl.look || o.x < rl.end)); });   // nothing stands around on the run-up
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
      for (var h = 0; h < b.hammers.length; h++) if (Math.abs(b.hammers[h].x - x) < 27) return false;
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
    var NOFUEL = { pit: 1, oil: 1, boost: 1, jump: 1, hop: 1, ramp: 1, trick: 1, bastion: 1, quarry: 1, hammer: 1 };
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
    var NOCRATE = { pit: 1, jump: 1, boost: 1, hop: 1, trick: 1, bastion: 1, hammer: 1 };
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
    var BIG = { church: 1, tower: 1, windmill: 1, temple: 1, statue: 1, siege_tower: 1, giant_gear: 1, broken_dial: 1 };
    var lastBig = {}, GRAB = { fuel: 1, stew: 1, jackfruit: 1, crate: 1 }, DECO = { deco: 1 };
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
      if (dk === 'jump' || dk === 'pit' || dk === 'ramp' || dk === 'trick' || dk === 'bastion' || dk === 'hammer' || near(gx, 3.5, TRIG) || near(gx, 1.5, { boost: 1 })) continue;
      if (kind === 'luzzu' && (rt.waterY === null || gy - rt.waterY > 3)) kind = weights.some(function (w) { return w[0] === 'palm'; }) ? 'palm' : 'lamp';
      if (BIG[kind]) { if (inArena(gx, 4) || (lastBig[kind] != null && gx - lastBig[kind] < 70)) continue; lastBig[kind] = gx; }
      // never right behind a pick-up: there it would hide it. A step aside, where the same rules allow it
      if (near(gx, 1.7, GRAB)) [2.6, -2.6, 3.6, -3.6].some(function (d) {
        var nx = r3(gx + d), ny = groundY(rt, nx), nk = dangerKind(nx, 1);
        if (ny === null || Math.abs(ny - gy) > 1 || !onChunk(nx) || inRanges(b.nodeco, nx) || /^(jump|pit|ramp|trick|bastion|hammer)$/.test(nk || '') || near(nx, 3.5, TRIG) || near(nx, 1.5, { boost: 1 }) || near(nx, 1.7, GRAB) || near(nx, 2, DECO)) return false;
        gx = nx; return true;
      });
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
  var BOSS_BONUS = { scuola_guida: 'boss_aaron', aula_francesco: 'boss_francesco' };   // boss levels outside the numbered worlds
  var BOSS_AT = { 5: 'boss_pescatore', 10: 'boss_rottame', 15: 'boss_cavaliere', 20: 'boss_tempesta', 25: 'boss_gigante', 30: 'boss_corsaro',
    35: 'boss_treno', 40: 'boss_elefante', 45: 'boss_regina', 50: 'boss_gabbiere', 55: 'boss_gladiatori', 60: 'boss_ammiraglio',
    65: 'boss_basilisco', 70: 'boss_nonna3000', 75: 'boss_orologiaio' };
  var ENEMY_TYPES = { predone: 1, buggy: 1, arpione: 1, kamikaze: 1, cecchino: 1, gabbiano: 1, cavaliere: 1, vespa: 1, motocarro: 1, catapulta: 1, scudiero: 1, zattera: 1,
    talpa: 1, pipistrello: 1, ragno: 1, minatore: 1, spora: 1,    // world 2 (Malta di Sotto)
    zeppelin: 1, aquilone: 1, nembo: 1, arpionista: 1, torretta: 1, paracadutista: 1,   // world 3 (Malta nel Cielo)
    automa: 1, bombarda: 1, drone: 1, robocameriere: 1, cucu: 1, paradosso: 1 };   // world 4 (Malta nel Tempo)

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
    var wantBoss = !trip ? (BOSS_AT[def.n] || BOSS_BONUS[def.id] || null) : null, boss = def.boss || null;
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
    if (def.chase && def.chase.scene) { if (!rt.storm || !(rt.storm.x0 < rt.storm.xi && rt.storm.xi < rt.storm.lip && rt.storm.land < rt.storm.xb)) err('storm scene without its marks'); }
    else if (def.chase) {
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
    validateTime(rt, def, err);
    if (WEATHERS.indexOf(def.weather == null ? 'clear' : def.weather) < 0) err('unknown weather ' + def.weather);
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
  var WEATHERS = ['clear', 'rain', 'storm', 'dust', 'fog', 'heat', 'embers', 'snowash'];
  // world 4 objects: time fields, clock hammers, moving ground (see W4 notes at LIST4)
  function validateTime(rt, def, err) {
    var A = rt.arena, qs = rt.objects.filter(function (o) { return o.type === 'quiz'; });
    function hits(x0, x1) { return A && x1 > A.x0 && x0 < A.x1; }
    function flat(x0, x1, lim, name) {
      for (var x = x0; x < x1; x += 0.5) {
        var a = groundY(rt, x), z = groundY(rt, x + 0.5);
        if (a === null || z === null) { err(name + ' over a gap at ' + x.toFixed(1)); return; }
        if (Math.abs(Math.atan2(z - a, 0.5) / DEG) > lim) { err(name + ' on a slope at ' + x.toFixed(1)); return; }
      }
      rt.solids.forEach(function (s) { var bb = bbox(s.poly); if (bb[2] > x0 && bb[0] < x1) err(name + ' touches a solid at ' + bb[0]); });
    }
    if (def.world === 4) {
      if (!(rt.gravity >= 0.3 && rt.gravity <= 1)) err('world 4 level without rt.gravity');
      if (def.theme !== 'assedio') {
        if (rt.waterY !== null) err('chapter XI/XII with a sea');
        rt.features.forEach(function (f) { if ((f.type === 'gap' || f.type === 'bridge') && f.over !== 'void') err('gap at ' + f.x0 + ' is over ' + f.over + ', not the void'); });
      }
      rt.objects.forEach(function (o) { if (o.type === 'windzone' && o.dir === 'up' && def.theme !== 'assedio' && !o.fan) err(o.id + ' updraft without a fan'); });
    }
    var tz = (rt.timeZones || []).slice().sort(function (a, z) { return a.x0 - z.x0; });
    tz.forEach(function (z, i) {
      if (!(z.x1 > z.x0 + 8) || !((z.k >= 0.4 && z.k <= 0.6) || (z.k >= 1.25 && z.k <= 1.5))) err('bad time zone ' + JSON.stringify(z));
      if (hits(z.x0, z.x1)) err('time zone inside the arena');
      if (i && z.x0 < tz[i - 1].x1 + 4) err('time zones overlap at ' + z.x0);
    });
    var bl = (rt.belts || []).slice().sort(function (a, z) { return a.x0 - z.x0; });
    bl.forEach(function (o, i) {
      if (!(o.x1 - o.x0 >= 10) || !(Math.abs(o.v) >= 2 && Math.abs(o.v) <= 6)) err('bad belt ' + JSON.stringify(o));
      if (hits(o.x0, o.x1)) err('belt inside the arena');
      if (i && o.x0 < bl[i - 1].x1 + 3) err('belts too close at ' + o.x0);
      flat(o.x0, o.x1, 8, 'belt');
    });
    var hs = rt.hammers || [];
    hs.forEach(function (h, i) {
      if (!(h.w >= 3 && h.w <= 3.6 && h.h >= 4.5 && h.h <= 6 && h.period >= 2.6 && h.period <= 4 && h.phase >= 0 && h.phase < 1 && h.dmg >= 0.1 && h.dmg <= 0.16)) err('bad hammer ' + JSON.stringify(h));
      if (Math.abs(h.y - (groundY(rt, h.x) || 0)) > 0.05) err(h.id + ' is not on the ground');
      if (i && h.x - hs[i - 1].x < 13.9) err('hammers too close at ' + h.x);
      flat(h.x - 14, h.x + h.w / 2 + 2, 8, 'hammer');
      if (A && h.x > A.x0 - 25 && h.x < A.x1 + 25) err(h.id + ' near the arena');
      qs.forEach(function (q) { if (Math.abs(q.x - h.x) < 25) err(h.id + ' ' + Math.abs(q.x - h.x).toFixed(0) + ' m from a quiz gate'); });
      rt.features.forEach(function (f) {
        if ((f.type === 'gap' || f.type === 'pit') && h.x > f.x0 - 25 && h.x < f.x1 + 25) err(h.id + ' too close to the ' + f.type + ' at ' + f.x0);
        if ((f.type === 'trick' || f.type === 'bastion' || f.type === 'tunnel') && h.x > f.x0 - 8 && h.x < f.x1 + 8) err(h.id + ' at a ' + f.type);
      });
    });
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
    dingli: 65, hagar_qim: 68, birgu: 93, marsa: 71, blue_grotto: 68, marsaxlokk: 66,
    delimara: 70, hal_far: 119, cirkewwa: 83, comino: 78, chambray: 72, ramla: 68,
    ggantija: 109, marsalforn: 74, victoria: 74, xlendi: 70, dwejra: 66, grand_harbour: 154,
    // v16 world 4: test bot with a plausible world-4 bike / 0.72; boss levels: road alone + BOSS_PAR
    sant_elmo_1565: 44, accampamento_marsa: 46, birgu_1565: 52, catena_porto: 42, torre_assedio: 106,
    sliema_3000: 38, autostrada_magnetica: 45, serra_robot: 47, gozo_cupola: 55, cucina_3000: 124,
    due_orologi: 49, sala_ingranaggi: 51, clessidra: 54, ora_zero: 59, cuore_tempo: 158,
    // bonus levels: test bot with the bike at the moment they open / 0.72
    gzira: 44, scuola_guida: 120, aula_francesco: 145, il_qaws: 52, dingli_rock: 56, wied_babu: 61, ta_cenc: 62
  };
  var PAR_K = 0.95, PAR_K_GENTLE = 1.0, BOSS_PAR = { boss_pescatore: 40, boss_cavaliere: 50, boss_gigante: 55, boss_rottame: 60, boss_tempesta: 70, boss_corsaro: 90, boss_treno: 50, boss_elefante: 28, boss_regina: 62,
    boss_gabbiere: 50, boss_gladiatori: 70, boss_ammiraglio: 90,
    boss_basilisco: 60, boss_nonna3000: 80, boss_orologiaio: 105, boss_aaron: 50, boss_francesco: 65 };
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
      // who speaks: the line itself, else its level, else "Qui Ġużè …", else Ġużè from world 2 on and Nonna Carmela before
      o.who = l.who || def.radioWho || (/^…?(Pronto\? )?(Qui )?Ġużè/.test(l.it) || def.world >= 2 ? 'guze' : 'nonna');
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
    benvenuti_sliema: { it: 'Benvenuti a Sliema', de: 'Willkommen in Sliema', es: 'Bienvenidos a Sliema' },
    benvenuti_gozo: { it: 'Benvenuti a Gozo', de: 'Willkommen auf Gozo', es: 'Bienvenidos a Gozo' },
    rallentare: { it: 'Rallentare', de: 'Langsam fahren', es: 'Reduzca la velocidad' },
    zona_pedonale: { it: 'Zona pedonale', de: 'Fußgängerzone', es: 'Zona peatonal' },
    senso_unico: { it: 'Senso unico', de: 'Einbahnstraße', es: 'Sentido único' },
    discesa: { it: 'Discesa pericolosa', de: 'Gefährliches Gefälle', es: 'Bajada peligrosa' },
    salita: { it: 'Salita ripida', de: 'Starke Steigung', es: 'Subida empinada' },
    silenzio: { it: 'Silenzio, per favore', de: 'Ruhe, bitte', es: 'Silencio, por favor' },
    dissestata: { it: 'Strada dissestata', de: 'Schlechte Fahrbahn', es: 'Firme en mal estado' },
    scogliera: { it: 'Pericolo – Scogliera', de: 'Gefahr – Steilküste', es: 'Peligro – Acantilado' },
    massi: { it: 'Attenzione: caduta massi', de: 'Achtung: Steinschlag', es: 'Atención: desprendimientos' },
    curva: { it: 'Curva pericolosa', de: 'Gefährliche Kurve', es: 'Curva peligrosa' },
    sdrucciolevole: { it: 'Strada sdrucciolevole', de: 'Schleudergefahr', es: 'Calzada resbaladiza' },
    mercato: { it: 'Mercato del pesce', de: 'Fischmarkt', es: 'Mercado del pescado' },
    balneazione: { it: 'Divieto di balneazione', de: 'Badeverbot', es: 'Prohibido bañarse' },
    vento: { it: 'Attenzione: vento forte', de: 'Achtung: starker Wind', es: 'Atención: viento fuerte' },
    accesso: { it: 'Divieto di accesso', de: 'Zufahrt verboten', es: 'Prohibido el paso' },
    esplosione: { it: 'Pericolo di esplosione', de: 'Explosionsgefahr', es: 'Peligro de explosión' },
    chiusa: { it: 'Strada chiusa', de: 'Straße gesperrt', es: 'Carretera cortada' },
    strettoia: { it: 'Strettoia', de: 'Fahrbahnverengung', es: 'Estrechamiento' },
    lavori: { it: 'Lavori in corso', de: 'Baustelle', es: 'Obras' },
    victoria: { it: 'Victoria 6 km', de: 'Victoria 6 km', es: 'Victoria 6 km' },
    cittadella: { it: 'Cittadella – Salita ripida', de: 'Zitadelle – Starke Steigung', es: 'Ciudadela – Subida empinada' },
    molla_gas: { it: 'Molla il gas in aria!', de: 'In der Luft: Gas loslassen!', es: '¡Suelta el gas en el aire!' },
    // v2
    paceville: { it: 'Paceville – Zona della movida', de: 'Paceville – Ausgehviertel', es: 'Paceville – Zona de marcha' },
    porto: { it: 'Zona portuale', de: 'Hafengebiet', es: 'Zona portuaria' },
    catacombe: { it: 'Catacombe – Accendere i fari', de: 'Katakomben – Licht einschalten', es: 'Catacumbas – Encienda las luces' },
    galleria: { it: 'Galleria – Accendere i fari', de: 'Tunnel – Licht einschalten', es: 'Túnel – Encienda las luces' },
    cava: { it: 'Cava – Pericolo di caduta', de: 'Steinbruch – Absturzgefahr', es: 'Cantera – Peligro de caída' },
    pista: { it: 'Pista di decollo', de: 'Startbahn', es: 'Pista de despegue' },
    pirati: { it: 'Attenzione: Corsari sulla strada', de: 'Achtung: Korsaren auf der Straße', es: 'Atención: corsarios en la carretera' },
    officina: { it: 'Officina Ġużè – sempre dritto', de: 'Werkstatt Ġużè – immer geradeaus', es: 'Taller Ġużè – todo recto' },
    saline: { it: 'Saline – Non calpestare il sale', de: 'Salzpfannen – Salz nicht betreten', es: 'Salinas – No pisar la sal' },
    tempio: { it: 'Area archeologica', de: 'Archäologische Stätte', es: 'Zona arqueológica' },
    raffiche: { it: 'Raffiche di vento', de: 'Windböen', es: 'Ráfagas de viento' },
    bastioni: { it: 'Bastioni – Vietato arrampicarsi', de: 'Bastionen – Klettern verboten', es: 'Bastiones – Prohibido trepar' },
    frena: { it: 'Frena prima del salto!', de: 'Vor dem Sprung bremsen!', es: '¡Frena antes del salto!' },
    acrobazie: { it: 'Area acrobazie', de: 'Stunt-Zone', es: 'Zona de acrobacias' },
    boss: { it: 'Pericolo: capo dei Corsari', de: 'Gefahr: Korsarenboss', es: 'Peligro: jefe de los Corsarios' },
    spiaggia: { it: 'Spiaggia libera', de: 'Freier Strand', es: 'Playa libre' },
    traghetto: { it: 'Imbarco traghetti per Gozo', de: 'Fähranleger nach Gozo', es: 'Embarque de ferris a Gozo' },
    torre: { it: 'Torre di guardia', de: 'Wachturm', es: 'Torre vigía' }
  };
  function S(key) { var s = SIGNS[key]; return { t: 'sign', key: key, it: s.it, de: s.de, es: s.es }; }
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
  function leap(o) { return mix({ t: 'leap' }, o); }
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
  // world 4
  function hammers(n, o) { return mix({ t: 'hammers', n: n }, o); }
  function belt(len, v, o) { return mix({ t: 'belt', len: len, v: v }, o); }
  function timezone(k, segs) { return { t: 'timezone', k: k, segs: segs }; }
  function timefield(len, k, waves, amp) { return timezone(k, [hills(Math.max(12, len - 8), amp == null ? 0.6 : amp, waves || 2)]); }
  function teeth(n, h, w, o) { return mix({ t: 'teeth', n: n, h: h, w: w }, o); }
  function dunes(n, h, wl) { return { t: 'dunes', n: n, h: h, wl: wl }; }
  function E(type, at, count, gap) { var e = { type: type, count: count || 1, gap: gap || 8 }; if (typeof at === 'string') { e.mark = at; e.before = 0; } else e.f = at; return e; }
  function W(base, gustV, period, dir) { return { base: base, gust: gustV, period: period, dir: dir }; }

  // ------------------------------------------------------------------ the 30 levels (3 chapters of 10, a boss every 5th)
  var LIST = [
    // ======================================================== CHAPTER I — MALTA DEL NORD
    {
      id: 'sliema', place: 'Sliema', mapPos: { x: 80, y: 58 }, theme: 'coast',
      name: { it: 'Sliema – Il Lungomare', de: 'Sliema – Die Strandpromenade', es: 'Sliema – El paseo marítimo' },
      palette: { skyTop: '#3d8fd6', skyBottom: '#f6d9a8', sun: '#fff1c1', far: '#9fb7c9', mid: '#d9b77e', ground: '#c9a063', groundTop: '#ecd29a', rock: '#a8814f', sea: '#2a8fb5' },
      seed: 1101, difficulty: 1, topic: 'saluti', grammar: 'articoli', sea: 2.5, chase: null, wind: W(-1, 1, 9, 0.1),
      briefing: {
        it: 'A Malta non ci sono più né luce né telefono, perché il cavo nel mare è rotto. Il Gran Corsaro ha il pezzo che serve per ripararlo, quindi adesso parti con la bici e lo cerchi. Il lungomare di Sliema è lungo e tranquillo, perfetto per provare la bici. Raccogli per strada le casse con le parole. Se cadi, ricominci dall\'inizio.',
        de: 'Auf Malta gibt es keinen Strom und kein Telefon mehr, weil das Kabel im Meer kaputt ist. Der Große Korsar hat das Teil, mit dem man es reparieren kann, deshalb fährst du jetzt los und suchst ihn. Die Strandpromenade von Sliema ist lang und ruhig, hier kannst du dein Fahrrad gut ausprobieren. Sammle unterwegs die Kisten mit den Wörtern ein. Wenn du stürzt, fängst du wieder von vorn an.',
        es: 'En Malta ya no hay luz ni teléfono, porque el cable del mar está roto. El Gran Corsario tiene la pieza que hace falta para repararlo, así que ahora sales con la bici a buscarlo. El paseo marítimo de Sliema es largo y tranquilo, perfecto para probar la bici. Recoge por el camino las cajas con las palabras. Si te caes, empiezas otra vez desde el principio.'
      },
      recommended: { it: 'Basta la bici originale. In discesa non frenare troppo!', de: 'Das Originalrad reicht völlig. Bergab nicht zu viel bremsen!', es: 'Basta con la bici original. ¡Cuesta abajo no frenes demasiado!' },
      radioSrc: [
        { f: 0.02, it: 'Ciao tesoro, sono Nonna Carmela! Vai pure piano, così impari a conoscere la bici.', de: 'Hallo Schatz, hier ist Nonna Carmela! Fahr ruhig langsam, dann lernst du das Fahrrad kennen.', es: '¡Hola, cariño, soy Nonna Carmela! Ve despacio, así vas conociendo la bici.' },
        { f: 0.2, it: 'Il freno destro è ancora rotto, usa quello sinistro.', de: 'Die rechte Bremse ist noch kaputt, nimm lieber die linke.', es: 'El freno derecho todavía está roto, mejor usa el izquierdo.' },
        { mark: 'boost', it: 'Vedi la piastra luminosa sulla strada? Se ci passi sopra, vai più veloce.', de: 'Siehst du die leuchtende Platte auf der Straße? Wenn du darüberfährst, wirst du schneller.', es: '¿Ves la placa luminosa en la carretera? Si pasas por encima, vas más rápido.' },
        { mark: 'hop', before: 26, it: 'Se hai tempo, passa dal Fruttivendolo: mi serve un jackfruit per lo stufato.', de: 'Wenn du Zeit hast, geh zum Obsthändler: Ich brauche eine Jackfrucht für den Eintopf.', es: 'Si tienes tiempo, pasa por la frutería: necesito un jackfruit para el estofado.' },
        { f: 0.9, it: 'Sei quasi al traguardo. Per essere la prima volta, vai benissimo!', de: 'Du bist fast am Ziel. Für das erste Mal machst du das sehr gut!', es: 'Ya casi llegas a la meta. ¡Para ser la primera vez, lo haces muy bien!' }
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
      name: { it: 'Valletta – Le strade a scalini', de: 'Valletta – Die Treppengassen', es: 'Valletta – Las calles con escalones' },
      palette: { skyTop: '#4a78c2', skyBottom: '#f5c98a', sun: '#ffe2a0', far: '#c7a77a', mid: '#b98f5c', ground: '#c89b5e', groundTop: '#f0d39b', rock: '#9c7447', sea: '#2c6e9e' },
      seed: 2207, difficulty: 2, topic: 'direzioni', grammar: 'presente', sea: null, chase: null, wind: W(-1, 1.5, 8, 0.2),
      briefing: {
        it: 'Nella biblioteca di Valletta c\'è una mappa con tutte le strade dei Corsari, e tu la stai cercando. Le strade della città hanno molti scalini, quindi è meglio andare piano. Se vai sempre dritto, arrivi ai Giardini della Barrakka: lì c\'è la prima rampa per fare un salto mortale.',
        de: 'In der Bibliothek von Valletta gibt es eine Karte mit allen Wegen der Korsaren, und die suchst du jetzt. Die Straßen der Stadt haben viele Stufen, deshalb fährst du besser langsam. Wenn du immer geradeaus fährst, kommst du zu den Barrakka-Gärten: Dort steht die erste Rampe, auf der du einen Salto machen kannst.',
        es: 'En la biblioteca de Valletta hay un mapa con todos los caminos de los corsarios, y tú lo estás buscando. Las calles de la ciudad tienen muchos escalones, así que es mejor ir despacio. Si sigues siempre recto, llegas a los Jardines de la Barrakka: allí está la primera rampa para dar una voltereta.'
      },
      recommended: { it: 'Basta la bici originale. Sugli scalini vai sempre alla stessa velocità.', de: 'Das Originalrad reicht. Fahr auf den Stufen immer gleich schnell.', es: 'Basta con la bici original. En los escalones ve siempre a la misma velocidad.' },
      radioSrc: [
        { f: 0.03, it: 'Le strade di Valletta sono piene di scalini, quindi vai piano, tesoro.', de: 'Die Straßen von Valletta sind voller Stufen, also fahr langsam, Schatz.', es: 'Las calles de Valletta están llenas de escalones, así que ve despacio, cariño.' },
        { f: 0.3, it: 'Senti le campane? È la chiesa di San Giovanni, la più famosa di Valletta.', de: 'Hörst du die Glocken? Das ist die Johanneskirche, die berühmteste Kirche in Valletta.', es: '¿Oyes las campanas? Es la iglesia de San Juan, la más famosa de Valletta.' },
        { mark: 'barrakka', it: 'Ai Giardini della Barrakka sparano un cannone ogni giorno a mezzogiorno. Non ti spaventare!', de: 'In den Barrakka-Gärten schießen sie jeden Mittag eine Kanone ab. Erschrick nicht!', es: 'En los Jardines de la Barrakka disparan un cañón cada mediodía. ¡No te asustes!' },
        { mark: 'trick', before: 16, it: 'Ecco la rampa! Se premi il gas in aria, la bici gira all\'indietro.', de: 'Da ist die Rampe! Wenn du in der Luft Gas gibst, dreht sich das Fahrrad nach hinten.', es: '¡Ahí está la rampa! Si aceleras en el aire, la bici gira hacia atrás.' },
        { f: 0.88, it: 'Quando torni, la cena è pronta. Oggi cucino lo stufato di jackfruit.', de: 'Wenn du zurückkommst, ist das Essen fertig. Heute koche ich Eintopf mit Jackfrucht.', es: 'Cuando vuelvas, la cena estará lista. Hoy cocino estofado de jackfruit.' }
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
      name: { it: 'San Ġiljan – Paceville di notte', de: 'St. Julian\'s – Paceville bei Nacht', es: 'San Ġiljan – Paceville de noche' },
      palette: { skyTop: '#0b0a2a', skyBottom: '#4a2a6b', sun: '#ffe9b8', far: '#241c48', mid: '#3a2c5c', ground: '#6b5a70', groundTop: '#a892a0', rock: '#463a55', sea: '#152a55' },
      seed: 3119, difficulty: 2, topic: 'numeri', grammar: 'presente', sea: 2, chase: null, wind: W(-1.5, 1.5, 8, 0.2),
      briefing: {
        it: 'A San Ġiljan un giovane corsaro chiede cento monete a chi passa. Tu l\'hai aiutato a contare, quindi ti lascia passare gratis. Sul lungomare però ci sono altri Corsari con le moto: non farti toccare! Vai intorno alla baia di Spinola e prova la rampa di Paceville.',
        de: 'In St. Julian\'s verlangt ein junger Korsar hundert Münzen von jedem, der vorbeikommt. Du hast ihm beim Zählen geholfen, deshalb darfst du gratis durch. An der Promenade sind aber noch andere Korsaren mit Motorrädern: Lass dich nicht von ihnen berühren! Fahr um die Spinola-Bucht und probier die Rampe in Paceville aus.',
        es: 'En St. Julian\'s un joven corsario pide cien monedas a todos los que pasan. Tú lo has ayudado a contar, así que te deja pasar gratis. Pero en el paseo hay otros corsarios con motos: ¡no dejes que te toquen! Rodea la bahía de Spinola y prueba la rampa de Paceville.'
      },
      recommended: { it: 'La bici originale basta ancora, ma compra presto il freno destro.', de: 'Das Originalrad reicht noch, aber kauf dir bald die rechte Bremse.', es: 'La bici original todavía basta, pero compra pronto el freno derecho.' },
      radioSrc: [
        { f: 0.02, it: 'Sono già le undici di sera. Guida con prudenza, perché è buio.', de: 'Es ist schon elf Uhr abends. Fahr bitte vorsichtig, weil es dunkel ist.', es: 'Ya son las once de la noche. Conduce con cuidado, porque está oscuro.' },
        { mark: 'bay', it: 'Questa è la baia di Spinola. Quante barche vedi? Io ne conto sempre dieci.', de: 'Das ist die Spinola-Bucht. Wie viele Boote siehst du? Ich zähle immer zehn.', es: 'Esta es la bahía de Spinola. ¿Cuántas barcas ves? Yo siempre cuento diez.' },
        { mark: 'trick', before: 18, it: 'Qui c\'è una rampa. Se fai un salto mortale, i turisti ti applaudono!', de: 'Hier ist eine Rampe. Wenn du einen Salto machst, klatschen die Touristen!', es: 'Aquí hay una rampa. Si das una voltereta, ¡los turistas te aplauden!' },
        { f: 0.6, it: 'Attenzione, arriva un Corsaro! Se ti tocca, la bici si rompe.', de: 'Achtung, da kommt ein Korsar! Wenn er dich berührt, geht dein Fahrrad kaputt.', es: '¡Cuidado, viene un corsario! Si te toca, se te rompe la bici.' },
        { mark: 'festa', it: 'Guarda, i fuochi d\'artificio! In estate a Malta c\'è una festa ogni settimana.', de: 'Schau, ein Feuerwerk! Im Sommer gibt es auf Malta jede Woche ein Fest.', es: '¡Mira, fuegos artificiales! En verano hay una fiesta en Malta cada semana.' }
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
      name: { it: 'Mdina – La Città del Silenzio', de: 'Mdina – Die Stille Stadt', es: 'Mdina – La Ciudad del Silencio' },
      palette: { skyTop: '#6a7fb8', skyBottom: '#f2b980', sun: '#ffd28a', far: '#b99a82', mid: '#a7825c', ground: '#bf9257', groundTop: '#e8c58a', rock: '#8d6a44', sea: null },
      seed: 3313, difficulty: 3, topic: 'citta', grammar: 'passato_prossimo', sea: null, chase: null, wind: W(-2, 2, 8, 0.2),
      briefing: {
        it: 'La notte scorsa i Corsari sono entrati a Mdina. Non hanno preso oro, ma tutte le batterie. Tu segui le loro tracce, che portano verso il mare. Attraversa il ponte, passa sotto la porta e cerca la strada tra le mura. Fai attenzione, perché dalle mura cadono delle pietre.',
        de: 'Letzte Nacht sind die Korsaren in Mdina gewesen. Gold haben sie nicht mitgenommen, aber alle Batterien. Du folgst ihren Spuren, die zum Meer führen. Fahr über die Brücke, dann durch das Tor und such den Weg zwischen den Mauern. Pass auf, denn von den Mauern fallen Steine herunter.',
        es: 'Anoche los corsarios entraron en Mdina. No se llevaron oro, pero sí todas las baterías. Tú sigues sus huellas, que llevan hacia el mar. Cruza el puente, pasa por la puerta y busca el camino entre las murallas. Ten cuidado, porque caen piedras de las murallas.'
      },
      recommended: { it: 'La nuova leva del freno destro aiuta molto in discesa.', de: 'Der neue rechte Bremshebel hilft bergab sehr.', es: 'La nueva palanca del freno derecho ayuda mucho cuesta abajo.' },
      radioSrc: [
        { f: 0.03, it: 'Ieri sono stata qui vicino, a Rabat, e ho mangiato tre pastizzi.', de: 'Gestern war ich hier in der Nähe, in Rabat, und habe drei Pastizzi gegessen.', es: 'Ayer estuve aquí cerca, en Rabat, y me comí tres pastizzi.' },
        { mark: 'bridge', it: 'Il ponte è vecchio e si muove un po\'. Vai dritto e non frenare.', de: 'Die Brücke ist alt und wackelt ein bisschen. Fahr geradeaus und brems nicht.', es: 'El puente es viejo y se mueve un poco. Sigue recto y no frenes.' },
        { mark: 'gate', before: -2, it: 'Adesso passi sotto la porta di Mdina. Fai piano, perché dormono tutti.', de: 'Jetzt fährst du durch das Tor von Mdina. Sei bitte leise, weil alle schlafen.', es: 'Ahora pasas por la puerta de Mdina. No hagas ruido, porque todos duermen.' },
        { f: 0.55, it: 'Attenzione, ho sentito che due Corsari sono rimasti vicino alle mura.', de: 'Pass auf, ich habe gehört, dass zwei Korsaren bei den Mauern geblieben sind.', es: 'Cuidado, he oído que dos corsarios se han quedado cerca de las murallas.' },
        { mark: 'rocks', before: 14, it: 'Qui sono cadute delle pietre dalle mura. Passa in fretta!', de: 'Hier sind Steine von den Mauern gefallen. Fahr schnell weiter!', es: 'Aquí han caído piedras de las murallas. ¡Pasa deprisa!' }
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
      name: { it: 'San Pawl il-Baħar – Il Pescatore', de: 'St. Paul\'s Bay – Der Fischer', es: 'San Pawl il-Baħar – El Pescador' },
      palette: { skyTop: '#2f9bd8', skyBottom: '#cdeefc', sun: '#fffbe0', far: '#9cc2d0', mid: '#d8b880', ground: '#cfa86d', groundTop: '#f2dcaa', rock: '#a07c4c', sea: '#1f86b8' },
      seed: 5059, difficulty: 3, topic: 'mare', grammar: 'preposizioni', sea: 1.6, chase: null, wind: W(-2.5, 2, 7, 0.2),
      bossSrc: 'boss_pescatore',
      briefing: {
        it: 'Il Pescatore blocca la strada nella baia di San Paolo. I Corsari gli hanno promesso del gasolio per la sua barca, per questo lavora per loro. Ti lascia passare solo se lo batti. Salta da un molo all\'altro e arriva in fondo al porto. Quando lancia le reti, saltaci sopra.',
        de: 'In der St. Paul\'s Bay sperrt der Fischer die Straße. Die Korsaren haben ihm Diesel für sein Boot versprochen, deshalb arbeitet er für sie. Er lässt dich nur vorbei, wenn du ihn besiegst. Spring von Steg zu Steg und fahr bis ans Ende des Hafens. Wenn er seine Netze wirft, spring darüber.',
        es: 'En la bahía de San Pablo el Pescador corta la carretera. Los corsarios le han prometido gasóleo para su barca, por eso trabaja para ellos. Solo te deja pasar si lo vences. Salta de un muelle a otro y llega hasta el final del puerto. Cuando lance las redes, salta por encima.'
      },
      recommended: { it: 'Buoni freni per i moli e un motore più forte contro il Pescatore.', de: 'Gute Bremsen für die Stege und ein stärkerer Motor gegen den Fischer.', es: 'Buenos frenos para los muelles y un motor más fuerte contra el Pescador.' },
      radioSrc: [
        { f: 0.02, it: 'Questa baia si chiama così perché San Paolo è arrivato qui con una nave.', de: 'Die Bucht heißt so, weil der heilige Paulus hier mit einem Schiff angekommen ist.', es: 'La bahía se llama así porque San Pablo llegó aquí en un barco.' },
        { mark: 'oil', it: 'Attenzione, sul molo c\'è dell\'olio. Vicino alle barche si scivola facilmente.', de: 'Vorsicht, auf dem Steg ist Öl. Bei den Booten rutscht man leicht aus.', es: 'Cuidado, hay aceite en el muelle. Cerca de las barcas se resbala fácilmente.' },
        { f: 0.45, it: 'Il vento viene dal mare. Tieni forte il manubrio quando salti.', de: 'Der Wind kommt vom Meer. Halt den Lenker gut fest, wenn du springst.', es: 'El viento viene del mar. Sujeta bien el manillar cuando saltes.' },
        { mark: 'arena0', before: 26, it: 'Davanti al porto c\'è una pentola di stufato per te. Mangia, così hai più forza!', de: 'Vor dem Hafen steht ein Topf Eintopf für dich. Iss etwas, dann hast du mehr Kraft!', es: 'Delante del puerto hay una olla de estofado para ti. ¡Come, así tendrás más fuerza!' },
        { mark: 'arena0', before: -8, it: 'Ecco il Pescatore! Salta sopra le reti e rispondi alle sue domande.', de: 'Da ist der Fischer! Spring über die Netze und beantworte seine Fragen.', es: '¡Ahí está el Pescador! Salta por encima de las redes y responde a sus preguntas.' }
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
      name: { it: 'Mosta – La Rotonda di notte', de: 'Mosta – Die Rotunde bei Nacht', es: 'Mosta – La Rotonda de noche' },
      palette: { skyTop: '#070b22', skyBottom: '#23356b', sun: '#f4f1d0', far: '#1c2547', mid: '#2b3358', ground: '#5b5068', groundTop: '#8b7e8f', rock: '#3e3850', sea: null },
      seed: 10079, difficulty: 4, topic: 'emozioni', grammar: 'comparativi', sea: null, chase: null, wind: W(-1.5, 2, 8, 0.3),
      briefing: {
        it: 'A mezzanotte i Corsari passano da Mosta e tu li vuoi seguire. Di notte la città è più tranquilla che di giorno, perciò sentirai bene i loro motori. Attenzione ai carretti carichi di barili: esplodono e sono più veloci di quanto pensi. Passerai anche davanti alla Rotonda, la chiesa con la grande cupola.',
        de: 'Um Mitternacht kommen die Korsaren durch Mosta, und du willst ihnen folgen. Nachts ist die Stadt ruhiger als am Tag, deshalb hörst du ihre Motoren gut. Pass auf die Karren mit den Fässern auf: Sie explodieren und sind schneller, als du denkst. Du kommst auch an der Rotunde vorbei, der Kirche mit der großen Kuppel.',
        es: 'A medianoche los corsarios pasan por Mosta y tú quieres seguirlos. De noche la ciudad es más tranquila que de día, así que oirás bien sus motores. Cuidado con los carros cargados de barriles: explotan y son más rápidos de lo que crees. También pasarás por delante de la Rotonda, la iglesia de la gran cúpula.'
      },
      recommended: { it: 'Buoni freni e una forcella a molla: i salti sono più alti di prima.', de: 'Gute Bremsen und eine Federgabel: Die Sprünge sind höher als zuvor.', es: 'Buenos frenos y una horquilla de muelle: los saltos son más altos que antes.' },
      radioSrc: [
        { f: 0.02, it: 'Di notte Mosta è molto più tranquilla che di giorno. Senti qualche motore?', de: 'Nachts ist Mosta viel ruhiger als am Tag. Hörst du schon Motoren?', es: 'De noche Mosta es mucho más tranquila que de día. ¿Oyes ya algún motor?' },
        { mark: 'rotonda', it: 'Questa è la Rotonda. La sua cupola è una delle più grandi d\'Europa.', de: 'Das ist die Rotunde. Ihre Kuppel ist eine der größten in Europa.', es: 'Esta es la Rotonda. Su cúpula es una de las más grandes de Europa.' },
        { mark: 'valley', before: 14, it: 'Il ponte sulla valle si muove molto. Vai dritto e non fermarti.', de: 'Die Brücke über das Tal wackelt stark. Fahr geradeaus und bleib nicht stehen.', es: 'El puente sobre el valle se mueve mucho. Sigue recto y no te pares.' },
        { mark: 'trick', before: 18, it: 'Questa rampa è più alta di quella di Valletta, quindi salterai più lontano.', de: 'Diese Rampe ist höher als die in Valletta, deshalb springst du weiter.', es: 'Esta rampa es más alta que la de Valletta, así que saltarás más lejos.' },
        { f: 0.9, it: 'Ci sei quasi! Adesso ho meno paura per te.', de: 'Du bist fast da! Jetzt habe ich nicht mehr so viel Angst um dich.', es: '¡Ya casi estás! Ahora tengo menos miedo por ti.' }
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
      name: { it: 'Golden Bay e la Torre di Għajn Tuffieħa', de: 'Golden Bay und der Turm von Għajn Tuffieħa', es: 'Golden Bay y la Torre de Għajn Tuffieħa' },
      palette: { skyTop: '#2b6ea8', skyBottom: '#ffcf7a', sun: '#fff0b3', far: '#d6a86a', mid: '#e0b46e', ground: '#e2b26a', groundTop: '#f7dba0', rock: '#a97f4b', sea: '#1a7fa8' },
      seed: 9973, difficulty: 4, topic: 'viaggio', grammar: 'futuro', sea: 3, chase: null, wind: W(-3, 3, 7, 0.2),
      briefing: {
        it: 'Hai perso di vista i Corsari. Adesso fai una pausa sulla spiaggia di Golden Bay e poi continui il viaggio. Passerai sulle dune fino alla vecchia torre e dopo salterai giù dalla scogliera. Il vento soffierà contro di te, e i gabbiani meccanici dei Corsari ti attaccheranno dall\'alto.',
        de: 'Du hast die Korsaren aus den Augen verloren. Jetzt machst du eine Pause am Strand von Golden Bay, und danach fährst du weiter. Du wirst über die Dünen bis zum alten Turm fahren und danach von der Klippe springen. Der Wind wird von vorn kommen, und die mechanischen Möwen der Korsaren werden dich von oben angreifen.',
        es: 'Has perdido de vista a los corsarios. Ahora haces una pausa en la playa de Golden Bay y después sigues el viaje. Vas a pasar por las dunas hasta la torre vieja y luego vas a saltar desde el acantilado. El viento va a soplar en contra, y las gaviotas mecánicas de los corsarios te van a atacar desde arriba.'
      },
      recommended: { it: 'Gomme tassellate per la sabbia e buone sospensioni per il salto dalla scogliera.', de: 'Stollenreifen für den Sand und eine gute Federung für den Sprung von der Klippe.', es: 'Ruedas de tacos para la arena y buena suspensión para el salto del acantilado.' },
      radioSrc: [
        { f: 0.02, it: 'Oggi c\'è molto vento. In fondo alla spiaggia potrai riposarti un po\'.', de: 'Heute ist es ganz schön windig. Am Ende vom Strand kannst du dich ausruhen.', es: 'Hoy hace mucho viento. Al final de la playa podrás descansar un poco.' },
        { mark: 'tower', before: 30, it: 'Tra poco vedrai la torre. È lì da quasi quattrocento anni.', de: 'Gleich wirst du den Turm sehen. Er steht dort seit fast vierhundert Jahren.', es: 'Pronto verás la torre. Está ahí desde hace casi cuatrocientos años.' },
        { mark: 'dive', before: 16, it: 'Dopo la torre comincia la scogliera. Frena un po\' prima di saltare.', de: 'Nach dem Turm kommt die Klippe. Brems ein bisschen, bevor du springst.', es: 'Después de la torre empieza el acantilado. Frena un poco antes de saltar.' },
        { mark: 'bay', before: 20, it: 'Prendi la piastra turbo, così volerai fino all\'altra parte della baia.', de: 'Nimm die Turboplatte, dann wirst du bis auf die andere Seite der Bucht fliegen.', es: 'Coge la placa turbo y volarás hasta el otro lado de la bahía.' },
        { f: 0.9, it: 'Stasera mangeremo insieme e mi racconterai tutto, va bene?', de: 'Heute Abend essen wir zusammen, und dann wirst du mir alles erzählen, ja?', es: 'Esta noche cenaremos juntos y me lo contarás todo, ¿vale?' }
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
      name: { it: 'Mellieħa – La Torre Rossa', de: 'Mellieħa – Der Rote Turm', es: 'Mellieħa – La Torre Roja' },
      palette: { skyTop: '#2a6fb5', skyBottom: '#ffd9a0', sun: '#fff3c4', far: '#8fa9b5', mid: '#c98f5e', ground: '#c88a55', groundTop: '#eec08a', rock: '#9a5e3c', sea: '#1c7fa6' },
      seed: 8123, difficulty: 5, topic: 'viaggio', grammar: 'riflessivi', sea: 4, chase: null, wind: W(-3.5, 3, 7, 0.2),
      briefing: {
        it: 'Ġużè si è svegliato di notte perché ha sentito dei motori. Dalla Torre Rossa di Mellieħa si vede tutta la costa, quindi vai lassù e guardi dove si nascondono i Corsari. Prima sali fino alla chiesa, poi ti lanci sul muro della torre. Alla fine salti dalla scogliera e arrivi alla spiaggia di Għadira.',
        de: 'Ġużè ist in der Nacht aufgewacht, weil er Motoren gehört hat. Vom Roten Turm in Mellieħa sieht man die ganze Küste, deshalb fährst du dort hinauf und schaust, wo sich die Korsaren verstecken. Zuerst geht es bis zur Kirche, dann mit Schwung die Mauer des Turms hoch. Am Ende springst du von der Klippe und kommst am Strand von Għadira an.',
        es: 'Ġużè se ha despertado por la noche porque ha oído motores. Desde la Torre Roja de Mellieħa se ve toda la costa, así que subes allí y miras dónde se esconden los corsarios. Primero subes hasta la iglesia y luego te lanzas al muro de la torre. Al final saltas por el acantilado y llegas a la playa de Għadira.'
      },
      recommended: { it: 'Più potenza per il muro della torre e una forcella a molla per gli atterraggi.', de: 'Mehr Kraft für die Turmmauer und eine Federgabel für die Landungen.', es: 'Más potencia para el muro de la torre y una horquilla de muelle para aterrizar.' },
      radioSrc: [
        { f: 0.02, it: 'Mi sono alzata presto per prepararti la colazione. Ti è piaciuta?', de: 'Ich bin früh aufgestanden, um dir Frühstück zu machen. Hat es dir geschmeckt?', es: 'Me he levantado pronto para prepararte el desayuno. ¿Te ha gustado?' },
        { mark: 'tower', before: 22, it: 'Ecco la Torre Rossa! Per salire sul muro ti serve il turbo.', de: 'Da ist der Rote Turm! Für die Mauer brauchst du den Turbo.', es: '¡Ahí está la Torre Roja! Para subir el muro necesitas el turbo.' },
        { mark: 'park', before: 14, it: 'Qui ci sono molte rampe. Divertiti, ma non ti fare male!', de: 'Hier gibt es viele Rampen. Hab Spaß, aber tu dir nicht weh!', es: 'Aquí hay muchas rampas. ¡Diviértete, pero no te hagas daño!' },
        { f: 0.62, it: 'Davanti a te si avvicinano dei carretti con i barili. Saltaci sopra!', de: 'Vor dir kommen Karren mit Fässern näher. Spring darüber!', es: 'Por delante se acercan carros con barriles. ¡Salta por encima!' },
        { mark: 'dive', before: 18, it: 'Adesso arriva la scogliera. Frena un po\', poi ti butti giù fino alla spiaggia.', de: 'Jetzt kommt die Klippe. Brems ein bisschen und spring dann zum Strand hinunter.', es: 'Ahora viene el acantilado. Frena un poco y luego te tiras hasta la playa.' }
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
      name: { it: 'Anchor Bay – Il villaggio di legno', de: 'Anchor Bay – Das Holzdorf', es: 'Anchor Bay – El pueblo de madera' },
      palette: { skyTop: '#1b4f6b', skyBottom: '#f0a46a', sun: '#ffd08a', far: '#3f6f73', mid: '#8a6c4b', ground: '#a8834f', groundTop: '#d4b07a', rock: '#6f5434', sea: '#167a86' },
      seed: 11173, difficulty: 5, topic: 'azione', grammar: 'imperativo', sea: 2.5, chase: null, wind: W(-3.5, 3.5, 6, 0.2),
      briefing: {
        it: 'Dalla Torre Rossa hai visto del fumo ad Anchor Bay: lì c\'è l\'accampamento dei Corsari. Ġużè pensa che stiano girando un film, perché il vecchio villaggio di legno è stato costruito per il cinema. In realtà è una trappola con benzina vera, quindi scappa! Passa sui ponti senza frenare e salta dalla grande rampa sopra la baia.',
        de: 'Vom Roten Turm aus hast du Rauch in der Anchor Bay gesehen: Dort ist das Lager der Korsaren. Ġużè glaubt, dass hier ein Film gedreht wird, weil das alte Holzdorf für das Kino gebaut wurde. In Wirklichkeit ist es eine Falle mit echtem Benzin, also nichts wie weg! Fahr über die Brücken, ohne zu bremsen, und spring von der großen Rampe über die Bucht.',
        es: 'Desde la Torre Roja has visto humo en Anchor Bay: allí está el campamento de los corsarios. Ġużè cree que están rodando una película, porque el viejo pueblo de madera se construyó para el cine. En realidad es una trampa con gasolina de verdad, así que ¡escapa! Cruza los puentes sin frenar y salta desde la gran rampa sobre la bahía.'
      },
      recommended: { it: 'Un motore potente e un buon controllo in aria, perché il salto sopra la baia è lungo.', de: 'Ein starker Motor und gute Kontrolle in der Luft, weil der Sprung über die Bucht weit ist.', es: 'Un motor potente y buen control en el aire, porque el salto sobre la bahía es largo.' },
      radioSrc: [
        { f: 0.02, it: 'Guarda queste case di legno! Le hanno costruite tanti anni fa per un film.', de: 'Schau dir die Holzhäuser an! Die hat man vor vielen Jahren für einen Film gebaut.', es: '¡Mira estas casas de madera! Las construyeron hace muchos años para una película.' },
        { f: 0.24, it: 'Attenzione, lanciano bottiglie di fuoco! Scappa e non fermarti!', de: 'Pass auf, sie werfen Brandflaschen! Fahr weiter und bleib nicht stehen!', es: '¡Cuidado, lanzan botellas de fuego! ¡Escapa y no te pares!' },
        { mark: 'big', before: 24, it: 'Prendi il turbo e tieni il gas, così arrivi dall\'altra parte della baia!', de: 'Nimm den Turbo und bleib auf dem Gas, dann kommst du über die Bucht!', es: '¡Coge el turbo y no sueltes el gas, así llegas al otro lado de la bahía!' },
        { f: 0.62, it: 'Se la bici fa fumo, mangia un po\' di stufato: ti aiuta.', de: 'Wenn dein Fahrrad raucht, iss ein bisschen Eintopf: Das hilft.', es: 'Si la bici echa humo, come un poco de estofado: te ayuda.' },
        { f: 0.86, it: 'Continua così, sei quasi fuori dalla trappola!', de: 'Fahr weiter so, du bist fast aus der Falle raus!', es: '¡Sigue así, ya casi has salido de la trampa!' }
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
      name: { it: 'Ta\' Qali – Il Re dei Rottami', de: 'Ta\' Qali – Der Schrottkönig', es: 'Ta\' Qali – El Rey de la Chatarra' },
      palette: { skyTop: '#3b2a3f', skyBottom: '#d9773a', sun: '#ff9a4a', far: '#6e4a45', mid: '#7d5a3e', ground: '#8f6a44', groundTop: '#b98d5e', rock: '#5e4632', sea: null },
      seed: 8861, difficulty: 5, topic: 'veicolo', grammar: 'pronomi', sea: null, chase: null, wind: W(-2, 4, 6, 0.4),
      bossSrc: 'boss_rottame',
      briefing: {
        it: 'Il Re dei Rottami sa dove abita il Gran Corsaro, ma lo dice solo a chi lo batte. Lo trovi in fondo alla vecchia pista di Ta\' Qali. Per strada ci sono dei barili: non li toccare, perché esplodono. Il Re ha una gru con una palla d\'acciaio. Quando la vedi arrivare, schivala, e dopo colpiscilo.',
        de: 'Der Schrottkönig weiß, wo der Große Korsar wohnt, aber er sagt es nur jemandem, der ihn besiegt. Du findest ihn am Ende der alten Landebahn von Ta\' Qali. Unterwegs stehen Fässer: Berühr sie nicht, weil sie explodieren. Der König hat einen Kran mit einer Stahlkugel. Wenn du sie kommen siehst, weich ihr aus und triff ihn danach.',
        es: 'El Rey de la Chatarra sabe dónde vive el Gran Corsario, pero solo se lo dice a quien lo vence. Lo encuentras al final de la vieja pista de Ta\' Qali. Por el camino hay barriles: no los toques, porque explotan. El Rey tiene una grúa con una bola de acero. Cuando la veas venir, esquívala y después golpéalo.'
      },
      recommended: { it: 'Una corazza contro i barili, un\'arma e un po\' di stufato per la gara con il Re.', de: 'Eine Panzerung gegen die Fässer, eine Waffe und etwas Eintopf für den Kampf mit dem König.', es: 'Blindaje contra los barriles, un arma y un poco de estofado para la lucha con el Rey.' },
      radioSrc: [
        { f: 0.02, it: 'Qui durante la guerra c\'era un aeroporto. Adesso ci abita il Re dei Rottami.', de: 'Hier war im Krieg ein Flugplatz. Jetzt wohnt dort der Schrottkönig.', es: 'Durante la guerra aquí había un aeropuerto. Ahora vive ahí el Rey de la Chatarra.' },
        { mark: 'barrels', it: 'Vedi i barili davanti a te? Non toccarli, saltaci sopra!', de: 'Siehst du die Fässer vor dir? Berühr sie nicht, spring darüber!', es: '¿Ves los barriles delante de ti? ¡No los toques, salta por encima!' },
        { mark: 'pista', before: 22, it: 'Questa è la vecchia pista. È lunga, quindi puoi prendere tanta velocità.', de: 'Das ist die alte Landebahn. Sie ist lang, also kannst du viel Schwung holen.', es: 'Esta es la vieja pista. Es larga, así que puedes coger mucha velocidad.' },
        { mark: 'arena0', before: 28, it: 'Lo stufato è davanti a te. Mangialo adesso, prima di incontrare il Re!', de: 'Der Eintopf steht vor dir. Iss ihn jetzt, bevor du zum König kommst!', es: 'El estofado está delante de ti. ¡Cómetelo ahora, antes de encontrarte con el Rey!' },
        { mark: 'arena0', before: -8, it: 'Ecco il Re dei Rottami! Quando alza la palla, allontanati, e dopo colpiscilo!', de: 'Da ist der Schrottkönig! Wenn er die Kugel hebt, fahr weg und triff ihn danach!', es: '¡Ahí está el Rey de la Chatarra! Cuando levante la bola, aléjate y después golpéalo.' }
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
      name: { it: 'Rabat – Le catacombe', de: 'Rabat – Die Katakomben', es: 'Rabat – Las catacumbas' },
      palette: { skyTop: '#7a5a9a', skyBottom: '#f4a868', sun: '#ffc978', far: '#a58a84', mid: '#9c7a58', ground: '#b58a54', groundTop: '#dfbb82', rock: '#6f5238', sea: null },
      seed: 11311, difficulty: 6, topic: 'storia', grammar: 'imperfetto', sea: null, chase: null, wind: W(-1.5, 2, 8, 0.2),
      briefing: {
        it: 'Adesso sai che il Gran Corsaro abita a Gozo, ma la strada è chiusa. Per fortuna si può passare sotto terra, attraverso le catacombe di Rabat. Tanto tempo fa le famiglie venivano qui e mangiavano insieme vicino alle tombe. Nelle gallerie è buio e il soffitto è basso, quindi non saltare. Attenzione ai carretti con i barili!',
        de: 'Jetzt weißt du, dass der Große Korsar auf Gozo wohnt, aber die Straße ist gesperrt. Zum Glück kommt man auch unter der Erde weiter, durch die Katakomben von Rabat. Vor langer Zeit kamen die Familien hierher und aßen zusammen bei den Gräbern. In den Tunneln ist es dunkel und die Decke ist niedrig, also spring nicht. Pass auch auf die Karren mit den Fässern auf!',
        es: 'Ahora sabes que el Gran Corsario vive en Gozo, pero la carretera está cortada. Por suerte se puede pasar bajo tierra, por las catacumbas de Rabat. Hace mucho tiempo las familias venían aquí y comían juntas cerca de las tumbas. En los túneles está oscuro y el techo es bajo, así que no saltes. ¡Cuidado con los carros con barriles!'
      },
      recommended: { it: 'Freni a disco, perché nei tunnel devi frenare in fretta. Lì dentro è meglio non usare il turbo.', de: 'Scheibenbremsen, weil du in den Tunneln schnell bremsen musst. Dort nimmst du besser keinen Turbo.', es: 'Frenos de disco, porque en los túneles tienes que frenar rápido. Allí es mejor no usar el turbo.' },
      radioSrc: [
        { f: 0.02, it: 'Quando ero bambina, giocavo a nascondino qui sotto con i miei fratelli.', de: 'Als ich ein Kind war, habe ich hier unten mit meinen Brüdern Verstecken gespielt.', es: 'Cuando era niña, jugaba aquí abajo al escondite con mis hermanos.' },
        { mark: 'cata1', before: 22, it: 'Ecco l\'ingresso delle catacombe. Il soffitto è basso, quindi non saltare.', de: 'Da ist der Eingang der Katakomben. Die Decke ist niedrig, also spring nicht.', es: 'Ahí está la entrada de las catacumbas. El techo es bajo, así que no saltes.' },
        { f: 0.42, it: 'Durante la guerra la gente si nascondeva qui sotto, perché fuori cadevano le bombe.', de: 'Im Krieg versteckten sich die Leute hier unten, weil draußen Bomben fielen.', es: 'Durante la guerra la gente se escondía aquí abajo, porque fuera caían bombas.' },
        { mark: 'cata2', before: 20, it: 'La seconda galleria è più lunga. Attenzione, ti viene incontro un carretto!', de: 'Der zweite Tunnel ist länger. Vorsicht, dir kommt ein Karren entgegen!', es: 'El segundo túnel es más largo. ¡Cuidado, viene un carro hacia ti!' },
        { f: 0.88, it: 'Sei di nuovo fuori! Mentre guidavi, io cucinavo per te.', de: 'Du bist wieder draußen! Während du gefahren bist, habe ich für dich gekocht.', es: '¡Ya estás fuera! Mientras conducías, yo cocinaba para ti.' }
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
      name: { it: 'Buskett – Il bosco e la cava', de: 'Buskett – Der Wald und der Steinbruch', es: 'Buskett – El bosque y la cantera' },
      palette: { skyTop: '#3f86b8', skyBottom: '#f5dca0', sun: '#fff2c0', far: '#6f9a78', mid: '#7d8f52', ground: '#b58d55', groundTop: '#dcc084', rock: '#806341', sea: null },
      seed: 12517, difficulty: 6, topic: 'tempo', grammar: 'comparativi', sea: null, chase: null, wind: W(-2, 2.5, 8, 0.3),
      briefing: {
        it: 'Nel bosco di Buskett le due nonne, Carmela e Pina, hanno fatto un picnic e litigato: quale stufato è più buono? Ma adesso arrivano i Corsari e sparano, quindi devi andare via. Sali sul muro del palazzo, dove un Corsaro spara dalla torre. Poi attraversa la cava, che è più profonda di quanto sembri.',
        de: 'Im Wald von Buskett haben die beiden Nonnas, Carmela und Pina, gepicknickt und gestritten: Welcher Eintopf ist besser? Aber jetzt kommen die Korsaren und schießen, deshalb musst du weg. Fahr die Mauer am Palast hoch, wo ein Korsar vom Turm schießt. Danach geht es durch den Steinbruch, der tiefer ist, als er aussieht.',
        es: 'En el bosque de Buskett las dos abuelas, Carmela y Pina, han hecho un picnic y han discutido: ¿qué estofado está más rico? Pero ahora llegan los corsarios y disparan, así que tienes que irte. Sube por el muro del palacio, donde un corsario dispara desde la torre. Después cruza la cantera, que es más profunda de lo que parece.'
      },
      recommended: { it: 'Sospensioni doppie per la cava e un buon controllo in aria per i salti.', de: 'Eine doppelte Federung für den Steinbruch und gute Kontrolle in der Luft für die Sprünge.', es: 'Doble suspensión para la cantera y buen control en el aire para los saltos.' },
      radioSrc: [
        { f: 0.02, it: 'In questo bosco fa più fresco che in città, per questo ci vengo volentieri.', de: 'In diesem Wald ist es kühler als in der Stadt, deshalb komme ich gern hierher.', es: 'En este bosque hace más fresco que en la ciudad, por eso me gusta venir.' },
        { mark: 'verdala', before: 24, it: 'Il muro del palazzo è più alto di una casa. Prendi il turbo!', de: 'Die Mauer am Palast ist höher als ein Haus. Nimm den Turbo!', es: 'El muro del palacio es más alto que una casa. ¡Coge el turbo!' },
        { mark: 'quarry', before: 16, it: 'Adesso arriva la cava. Scendi piano, perché cadono dei sassi.', de: 'Jetzt kommt der Steinbruch. Fahr langsam hinunter, weil Steine herunterfallen.', es: 'Ahora viene la cantera. Baja despacio, porque caen piedras.' },
        { f: 0.6, it: 'Quando vedi la luce rossa, il Corsaro sta per sparare. Allora muoviti subito!', de: 'Wenn du das rote Licht siehst, schießt der Korsar gleich. Fahr dann sofort weiter!', es: 'Cuando ves la luz roja, el corsario va a disparar. ¡Muévete enseguida!' },
        { f: 0.88, it: 'Dimmi la verità: il mio stufato è più buono di quello di Pina, vero?', de: 'Sag mal ehrlich: Mein Eintopf ist doch besser als der von Pina, oder?', es: 'Dime la verdad: mi estofado está más rico que el de Pina, ¿verdad?' }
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
      name: { it: 'Le scogliere di Dingli', de: 'Die Klippen von Dingli', es: 'Los acantilados de Dingli' },
      palette: { skyTop: '#1f5f73', skyBottom: '#f39a4c', sun: '#ffcf73', far: '#5c7f86', mid: '#a37a4f', ground: '#b88a52', groundTop: '#ddb579', rock: '#7f5f3d', sea: '#1d6b7a' },
      seed: 4421, difficulty: 6, topic: 'tempo', grammar: 'passato_prossimo', sea: 8, chase: null, wind: W(-5, 4, 6, 0.2),
      briefing: {
        it: 'La tempesta ha rotto la strada di Dingli e ha portato via il cappello di Nonna. Dentro c\'era la foto di suo marito Ċikku, perciò glielo vuoi riportare. Le scogliere sono molto alte e il vento ti frena quando salti, quindi prendi velocità. In due punti la strada è caduta in mare: lì salti giù e atterri sulla discesa.',
        de: 'Der Sturm hat die Straße in Dingli zerstört und Nonnas Hut weggeweht. Darin war das Foto von ihrem Mann Ċikku, deshalb willst du ihn ihr zurückbringen. Die Klippen sind sehr hoch, und der Wind bremst dich beim Springen, also hol gut Schwung. An zwei Stellen ist die Straße ins Meer gestürzt: Dort springst du hinunter und landest auf dem Abhang.',
        es: 'La tormenta ha roto la carretera de Dingli y se ha llevado el sombrero de Nonna. Dentro estaba la foto de su marido Ċikku, por eso quieres devolvérselo. Los acantilados son muy altos y el viento te frena cuando saltas, así que coge velocidad. En dos sitios la carretera se ha caído al mar: allí saltas y aterrizas en la bajada.'
      },
      recommended: { it: 'Un motore forte contro il vento e sospensioni lunghe per i salti dalle scogliere.', de: 'Ein starker Motor gegen den Wind und lange Federwege für die Sprünge von den Klippen.', es: 'Un motor fuerte contra el viento y suspensión larga para los saltos del acantilado.' },
      radioSrc: [
        { f: 0.02, it: 'Qui le scogliere sono altissime. È meglio che non guardi giù.', de: 'Hier sind die Klippen sehr hoch. Schau lieber nicht nach unten.', es: 'Aquí los acantilados son altísimos. Mejor no mires hacia abajo.' },
        { mark: 'gap1', before: 14, it: 'Hai saltato benissimo! Se tieni il gas, il vento non ti frena troppo.', de: 'Das war ein toller Sprung! Wenn du Gas gibst, bremst dich der Wind nicht so stark.', es: '¡Has saltado muy bien! Si no sueltas el gas, el viento no te frena tanto.' },
        { mark: 'chapel', it: 'Vedi la piccola cappella? Lì ci siamo sposati io e il mio Ċikku.', de: 'Siehst du die kleine Kapelle? Dort haben mein Ċikku und ich geheiratet.', es: '¿Ves la capilla pequeña? Allí nos casamos mi Ċikku y yo.' },
        { mark: 'dive1', before: 18, it: 'Qui la strada è caduta in mare. Frena un po\' e poi salta giù.', de: 'Hier ist die Straße ins Meer gestürzt. Brems ein bisschen und spring dann hinunter.', es: 'Aquí la carretera se ha caído al mar. Frena un poco y luego salta.' },
        { f: 0.8, it: 'Hai già trovato il mio cappello? È marrone, con un nastro rosso.', de: 'Hast du meinen Hut schon gefunden? Er ist braun und hat ein rotes Band.', es: '¿Has encontrado ya mi sombrero? Es marrón y tiene una cinta roja.' }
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
      name: { it: 'Ħaġar Qim e Mnajdra', de: 'Ħaġar Qim und Mnajdra', es: 'Ħaġar Qim y Mnajdra' },
      palette: { skyTop: '#7a2e1a', skyBottom: '#e0803e', sun: '#ffb36b', far: '#a4533a', mid: '#9e6a3f', ground: '#b37a45', groundTop: '#d9a066', rock: '#7a4f2c', sea: null },
      seed: 7759, difficulty: 7, topic: 'storia', grammar: 'imperfetto', sea: null,
      chase: { type: 'storm', delay: 2, speed: 9.5 }, wind: W(5, 5, 5, 0.2),
      briefing: {
        it: 'Un vecchio vicino al tempio ti ha raccontato una cosa strana: nella notte in cui è andata via la luce, una grande ombra con delle catene era nel cielo. Nessuno gli credeva, ma tu sì. Adesso arriva una tempesta di sabbia e devi andare via. Il vento ti spinge da dietro, quindi salti più lontano. Attenzione anche al camion che ti vuole prendere con un arpione.',
        de: 'Ein alter Mann am Tempel hat dir etwas Seltsames erzählt: In der Nacht, als das Licht ausging, war ein großer Schatten mit Ketten am Himmel. Niemand glaubte ihm, aber du glaubst ihm. Jetzt kommt ein Sandsturm, und du musst weg. Der Wind schiebt dich von hinten, deshalb springst du weiter. Pass auch auf den Lastwagen auf, der dich mit einer Harpune fangen will.',
        es: 'Un viejo que estaba junto al templo te ha contado algo extraño: la noche en que se fue la luz, había en el cielo una gran sombra con cadenas. Nadie lo creía, pero tú sí. Ahora llega una tormenta de arena y tienes que irte. El viento te empuja por detrás, así que saltas más lejos. Cuidado también con el camión que quiere atraparte con un arpón.'
      },
      recommended: { it: 'Un motore veloce, perché la tempesta ti segue, e freni forti contro l\'arpione.', de: 'Ein schneller Motor, weil dich der Sturm verfolgt, und starke Bremsen gegen die Harpune.', es: 'Un motor rápido, porque la tormenta te sigue, y frenos fuertes contra el arpón.' },
      radioSrc: [
        { f: 0.02, it: 'La tempesta di sabbia è già dietro di te. Vai più veloce, tesoro!', de: 'Der Sandsturm ist schon hinter dir. Fahr schneller, Schatz!', es: 'La tormenta de arena ya está detrás de ti. ¡Ve más rápido, cariño!' },
        { mark: 'temple1', it: 'Questo tempio è più vecchio delle piramidi. La gente ci veniva a pregare.', de: 'Dieser Tempel ist älter als die Pyramiden. Die Leute kamen zum Beten hierher.', es: 'Este templo es más viejo que las pirámides. La gente venía aquí a rezar.' },
        { f: 0.4, it: 'Se l\'arpione ti prende, frena forte, così la corda si rompe.', de: 'Wenn dich die Harpune erwischt, brems kräftig, dann reißt das Seil.', es: 'Si te engancha el arpón, frena fuerte y la cuerda se romperá.' },
        { mark: 'mnajdra', it: 'Questo è un altro tempio, Mnajdra. Io ci andavo sempre con la scuola.', de: 'Das ist noch ein Tempel, Mnajdra. Da war ich früher oft mit der Schule.', es: 'Este es otro templo, Mnajdra. Yo venía siempre con la escuela.' },
        { f: 0.85, it: 'Non fermarti adesso, la tempesta ti segue ancora!', de: 'Bleib jetzt nicht stehen, der Sturm ist noch hinter dir!', es: '¡No te pares ahora, la tormenta todavía te sigue!' }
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
      name: { it: 'Birgu – Il Cavaliere Nero', de: 'Birgu – Der Schwarze Ritter', es: 'Birgu – El Caballero Negro' },
      palette: { skyTop: '#3a3766', skyBottom: '#f2935a', sun: '#ffc070', far: '#7d6a78', mid: '#a67c58', ground: '#b98c58', groundTop: '#e6c088', rock: '#7c5a3e', sea: '#24506e' },
      seed: 15031, difficulty: 7, topic: 'citta', grammar: 'futuro', sea: 2, chase: null, wind: W(-2.5, 3, 7, 0.3),
      bossSrc: 'boss_cavaliere',
      briefing: {
        it: 'Il Cavaliere Nero sorveglia il ponte di Birgu. È molto gentile, ma ti lascerà passare solo se lo batterai. Prima attraverserai la città vecchia e salterai sopra il porto. Poi lo incontrerai nel cortile del forte. Quando arriverà con la lancia, tu salterai, e subito dopo lo potrai colpire.',
        de: 'Der Schwarze Ritter bewacht die Brücke von Birgu. Er ist sehr höflich, aber er wird dich nur vorbeilassen, wenn du ihn besiegst. Zuerst wirst du durch die Altstadt fahren und über den Hafen springen. Dann wirst du ihn im Hof der Festung treffen. Wenn er mit der Lanze kommt, springst du, und gleich danach kannst du ihn treffen.',
        es: 'El Caballero Negro vigila el puente de Birgu. Es muy amable, pero solo te dejará pasar si lo vences. Primero cruzarás la ciudad vieja y saltarás sobre el puerto. Luego lo encontrarás en el patio del fuerte. Cuando llegue con la lanza, saltarás, y justo después podrás golpearlo.'
      },
      recommended: { it: 'Un motore a scoppio, una corazza e una buona arma. Porta anche un po\' di stufato.', de: 'Ein Verbrennungsmotor, eine Panzerung und eine gute Waffe. Nimm auch etwas Eintopf mit.', es: 'Un motor de explosión, blindaje y una buena arma. Lleva también un poco de estofado.' },
      radioSrc: [
        { f: 0.02, it: 'Birgu è una città molto vecchia. Dopo il cancello troverai strade strette.', de: 'Birgu ist eine sehr alte Stadt. Nach dem Tor kommen enge Straßen.', es: 'Birgu es una ciudad muy vieja. Después de la puerta encontrarás calles estrechas.' },
        { mark: 'bastion1', before: 26, it: 'Tra poco arriverà un muro alto. Con il turbo riuscirai a salire.', de: 'Gleich kommt eine hohe Mauer. Mit dem Turbo wirst du es hinauf schaffen.', es: 'Pronto llegarás a un muro alto. Con el turbo conseguirás subir.' },
        { mark: 'creek', before: 24, it: 'Adesso salterai sopra il porto. Tieni il gas fino alla fine della rampa.', de: 'Jetzt springst du über den Hafen. Gib bis zum Ende der Rampe Gas.', es: 'Ahora saltarás sobre el puerto. Acelera hasta el final de la rampa.' },
        { mark: 'arena0', before: 28, it: 'Prendi lo stufato, perché tra poco incontrerai il Cavaliere Nero.', de: 'Nimm den Eintopf, denn gleich wirst du den Schwarzen Ritter treffen.', es: 'Coge el estofado, porque pronto encontrarás al Caballero Negro.' },
        { mark: 'arena0', before: -8, it: 'Ecco il Cavaliere Nero! Quando abbassa la lancia, devi saltare.', de: 'Da ist der Schwarze Ritter! Wenn er die Lanze senkt, musst du springen.', es: '¡Ahí está el Caballero Negro! Cuando baje la lanza, tienes que saltar.' }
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
      name: { it: 'Marsa – I cantieri dei Corsari', de: 'Marsa – Die Werften der Korsaren', es: 'Marsa – Los astilleros de los Corsarios' },
      palette: { skyTop: '#2b2a3a', skyBottom: '#c9713c', sun: '#ff9d52', far: '#5a4a4c', mid: '#6e5645', ground: '#8a6a4c', groundTop: '#b48f66', rock: '#574436', sea: '#23404e' },
      seed: 16057, difficulty: 7, topic: 'veicolo', grammar: 'imperativo', sea: 2,
      chase: { type: 'raiders', delay: 3, speed: 8.6 }, wind: W(2, 3.5, 6, 0.4),
      briefing: {
        it: 'Nel cantiere di Marsa i Corsari caricano benzina su una barca per Gozo. Hai sentito che lì li aspetta il Gran Corsaro, che ha il pezzo mancante. Adesso però ti hanno visto e ti inseguono con i camion. Non fermarti, fai attenzione all\'olio sulle banchine e salta dalla rampa vicino alla gru dall\'altra parte del bacino.',
        de: 'In der Werft von Marsa laden die Korsaren Benzin auf ein Boot nach Gozo. Du hast gehört, dass dort der Große Korsar auf sie wartet, der das fehlende Teil hat. Jetzt haben sie dich aber gesehen und verfolgen dich mit ihren Lastwagen. Bleib nicht stehen, pass auf das Öl auf den Kais auf und spring von der Rampe am Kran über das Hafenbecken.',
        es: 'En el astillero de Marsa los corsarios cargan gasolina en un barco para Gozo. Has oído que allí los espera el Gran Corsario, que tiene la pieza que falta. Pero ahora te han visto y te persiguen con sus camiones. No te pares, ten cuidado con el aceite de los muelles y salta desde la rampa de la grúa al otro lado de la dársena.'
      },
      recommended: { it: 'Gomme larghe per l\'olio, una corazza contro i cavalieri e il turbo per scappare dai camion.', de: 'Breite Reifen für das Öl, eine Panzerung gegen die Ritter und den Turbo, um den Lastwagen zu entkommen.', es: 'Ruedas anchas para el aceite, blindaje contra los caballeros y el turbo para escapar de los camiones.' },
      radioSrc: [
        { f: 0.02, it: 'Vai via in fretta dal porto, tesoro! Ti hanno visto.', de: 'Fahr schnell aus dem Hafen raus, Schatz! Sie haben dich gesehen.', es: '¡Sal rápido del puerto, cariño! Te han visto.' },
        { f: 0.2, it: 'I camion sono partiti e ti seguono. Accelera e non voltarti!', de: 'Die Lastwagen sind losgefahren und folgen dir. Gib Gas und dreh dich nicht um!', es: 'Los camiones han salido y te siguen. ¡Acelera y no mires atrás!' },
        { mark: 'crane', before: 24, it: 'Ecco la rampa della gru. Prendi il turbo e salta sopra il bacino!', de: 'Da ist die Rampe am Kran. Nimm den Turbo und spring über das Hafenbecken!', es: 'Ahí está la rampa de la grúa. ¡Coge el turbo y salta sobre la dársena!' },
        { f: 0.6, it: 'Attenzione, davanti a te c\'è un cavaliere con la lancia. Salta!', de: 'Pass auf, vor dir ist ein Ritter mit einer Lanze. Spring!', es: 'Cuidado, delante de ti hay un caballero con una lanza. ¡Salta!' },
        { f: 0.9, it: 'Bravo, sei quasi fuori dal porto! Dopo vieni a mangiare qualcosa.', de: 'Gut gemacht, du bist fast aus dem Hafen raus! Komm danach etwas essen.', es: '¡Muy bien, ya casi has salido del puerto! Después ven a comer algo.' }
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
          run(14), mark('convoy'), run(44), hills(36, 0.6, 1), run(24), whoops(6, 0.45, 4.2),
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
      name: { it: 'Wied iż-Żurrieq e la Grotta Azzurra', de: 'Wied iż-Żurrieq und die Blaue Grotte', es: 'Wied iż-Żurrieq y la Gruta Azul' },
      palette: { skyTop: '#1e7fd0', skyBottom: '#bfe6ff', sun: '#ffffff', far: '#7fb0c8', mid: '#c49b63', ground: '#c39456', groundTop: '#ead1a0', rock: '#93704a', sea: '#0f6fb3' },
      seed: 6643, difficulty: 8, topic: 'mare', grammar: 'riflessivi', sea: 6, chase: null, wind: W(-4, 3.5, 6, 0.2),
      briefing: {
        it: 'Vicino alla Grotta Azzurra hai aiutato il Pescatore a liberare la rete, e lì sotto c\'era il cavo della luce. Non si è rotto da solo: qualcuno l\'ha tagliato! Adesso vai in fretta al porto di Marsaxlokk, perché da lì volete partire per Gozo. La strada passa sulle scogliere e due volte scende di trenta metri.',
        de: 'Bei der Blauen Grotte hast du dem Fischer geholfen, sein Netz zu lösen, und darunter lag das Stromkabel. Es ist nicht von allein kaputtgegangen: Jemand hat es durchgeschnitten! Jetzt fährst du schnell zum Hafen von Marsaxlokk, weil ihr von dort nach Gozo fahren wollt. Der Weg führt über die Klippen, und zweimal geht es dreißig Meter hinunter.',
        es: 'Cerca de la Gruta Azul has ayudado al Pescador a soltar su red, y debajo estaba el cable de la luz. No se ha roto solo: ¡alguien lo ha cortado! Ahora vas rápido al puerto de Marsaxlokk, porque desde allí sale la barca a Gozo. El camino va por los acantilados y dos veces baja treinta metros.'
      },
      recommended: { it: 'Sospensioni lunghe per i salti e freni forti prima delle scogliere.', de: 'Lange Federwege für die Sprünge und starke Bremsen vor den Klippen.', es: 'Suspensión larga para los saltos y frenos fuertes antes de los acantilados.' },
      radioSrc: [
        { f: 0.02, it: 'Mi preoccupo per il cavo. Chi si inventa una cosa così brutta?', de: 'Ich mache mir Sorgen wegen des Kabels. Wer macht denn so etwas Schlimmes?', es: 'Me preocupo por el cable. ¿A quién se le ocurre algo tan malo?' },
        { mark: 'arch', it: 'Adesso passi su un arco di roccia. È vecchio, quindi non ti fermare.', de: 'Jetzt fährst du über einen Felsbogen. Er ist alt, also bleib nicht stehen.', es: 'Ahora pasas por un arco de roca. Es viejo, así que no te pares.' },
        { mark: 'dive1', before: 18, it: 'Qui si scende di trenta metri. Rallenta e tieni la bici dritta in aria.', de: 'Hier geht es dreißig Meter hinunter. Fahr langsamer und halt das Rad in der Luft gerade.', es: 'Aquí se bajan treinta metros. Ve más despacio y mantén la bici recta en el aire.' },
        { mark: 'boostjump', before: 22, it: 'Sotto di te c\'è la Grotta Azzurra. Tieni il gas fino all\'altra parte!', de: 'Unter dir ist die Blaue Grotte. Bleib auf dem Gas, bis du drüben bist!', es: 'Debajo de ti está la Gruta Azul. ¡No sueltes el gas hasta el otro lado!' },
        { f: 0.9, it: 'Ti sei fatto male? No? Bene, allora ci sentiamo al porto.', de: 'Hast du dir wehgetan? Nein? Gut, dann hören wir uns am Hafen wieder.', es: '¿Te has hecho daño? ¿No? Bien, entonces hablamos en el puerto.' }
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
      name: { it: 'Marsaxlokk – Il mercato del pesce', de: 'Marsaxlokk – Der Fischmarkt', es: 'Marsaxlokk – El mercado del pescado' },
      palette: { skyTop: '#2f9bd8', skyBottom: '#f9e0b0', sun: '#fff6d0', far: '#9cc2d0', mid: '#d8b880', ground: '#cfa86d', groundTop: '#f2dcaa', rock: '#a07c4c', sea: '#1f86b8' },
      seed: 5531, difficulty: 8, topic: 'cibo', grammar: 'preposizioni', sea: 1.4, chase: null, wind: W(3, 4, 6, 0.3),
      briefing: {
        it: 'Al mercato di Marsaxlokk hai comprato da mangiare per il viaggio a Gozo. La barca però non può partire questa notte, perché il faro è spento. Quindi adesso vai dal guardiano del faro, a Delimara. Tra le bancarelle ci sono i Corsari con le macchine: salta da un pontile all\'altro sopra le barche colorate.',
        de: 'Auf dem Markt in Marsaxlokk hast du Essen für die Fahrt nach Gozo gekauft. Das Boot kann heute Nacht aber nicht losfahren, weil der Leuchtturm aus ist. Deshalb fährst du jetzt zum Leuchtturmwärter nach Delimara. Zwischen den Ständen stehen die Korsaren mit ihren Autos: Spring von Steg zu Steg über die bunten Boote.',
        es: 'En el mercado de Marsaxlokk has comprado comida para el viaje a Gozo. Pero el barco no puede salir esta noche, porque el faro está apagado. Por eso ahora vas a ver al farero, en Delimara. Entre los puestos están los corsarios con sus coches: salta de un muelle a otro por encima de los barcos de colores.'
      },
      recommended: { it: 'Un motore potente e freni precisi, perché i moli sono corti e devi saltare spesso.', de: 'Ein starker Motor und präzise Bremsen, weil die Stege kurz sind und du oft springen musst.', es: 'Un motor potente y frenos precisos, porque los muelles son cortos y tienes que saltar a menudo.' },
      radioSrc: [
        { f: 0.02, it: 'Il mercato è proprio davanti al porto. La domenica ci vengo sempre a fare la spesa.', de: 'Der Markt ist direkt am Hafen. Sonntags gehe ich hier immer einkaufen.', es: 'El mercado está justo delante del puerto. Los domingos siempre vengo a comprar.' },
        { f: 0.2, it: 'Vedi gli occhi sulle barche? Secondo i pescatori portano fortuna in mare.', de: 'Siehst du die Augen auf den Booten? Die Fischer sagen, dass sie auf dem Meer Glück bringen.', es: '¿Ves los ojos en las barcas? Según los pescadores, dan suerte en el mar.' },
        { mark: 'oil', it: 'Attenzione, vicino alle bancarelle c\'è dell\'olio per terra.', de: 'Vorsicht, bei den Ständen ist Öl auf dem Boden.', es: 'Cuidado, cerca de los puestos hay aceite en el suelo.' },
        { mark: 'basin', before: 24, it: 'In fondo al molo c\'è una rampa. Con il gas arrivi fino alla chiesa!', de: 'Am Ende des Stegs steht eine Rampe. Mit Vollgas kommst du bis zur Kirche!', es: 'Al final del muelle hay una rampa. ¡Con el gas a fondo llegas hasta la iglesia!' },
        { f: 0.82, it: 'Adesso devi saltare da un molo all\'altro. Attenzione a non cadere in acqua.', de: 'Jetzt musst du von Steg zu Steg springen. Pass auf, dass du nicht ins Wasser fällst.', es: 'Ahora tienes que saltar de un muelle a otro. Ten cuidado de no caer al agua.' }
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
      name: { it: 'Delimara – Il faro e la piscina di San Pietro', de: 'Delimara – Der Leuchtturm und St. Peter\'s Pool', es: 'Delimara – El faro y la piscina de San Pedro' },
      palette: { skyTop: '#2a86c4', skyBottom: '#eef3d8', sun: '#fffbe6', far: '#a8c4c8', mid: '#d6c9a0', ground: '#d9c79a', groundTop: '#f6ecc8', rock: '#a8966c', sea: '#1aa0b4' },
      seed: 19013, difficulty: 8, topic: 'mare', grammar: 'condizionale', sea: 5, chase: null, wind: W(-5, 5, 5, 0.3),
      briefing: {
        it: 'Il faro di Delimara è spento, e senza faro nessuna barca può partire di notte. Il guardiano lo accenderebbe volentieri, ma non ha una batteria, quindi gli porti la tua. Al posto tuo io andrei piano, perché il vento potrebbe buttarti giù dalla scogliera. Passi per il vecchio forte e per la cava, e il faro è alla fine della strada.',
        de: 'Der Leuchtturm von Delimara ist aus, und ohne Leuchtturm kann nachts kein Boot losfahren. Der Wärter würde ihn gern einschalten, aber er hat keine Batterie, deshalb bringst du ihm deine. An deiner Stelle würde ich langsam fahren, weil dich der Wind von der Klippe werfen könnte. Du kommst durch das alte Fort und den Steinbruch, und am Ende der Straße steht der Leuchtturm.',
        es: 'El faro de Delimara está apagado, y sin faro ninguna barca puede salir de noche. Al guardián le gustaría encenderlo, pero no tiene batería, así que le llevas la tuya. En tu lugar yo iría despacio, porque el viento podría tirarte por el acantilado. Pasas por el viejo fuerte y por la cantera, y el faro está al final de la carretera.'
      },
      recommended: { it: 'Sarebbe meglio avere un motore potente, sospensioni lunghe e una buona corazza.', de: 'Am besten wären ein starker Motor, lange Federwege und eine gute Panzerung.', es: 'Lo mejor sería un motor potente, suspensión larga y un buen blindaje.' },
      radioSrc: [
        { f: 0.02, it: 'Con questo vento io resterei a casa, ma il guardiano del faro ti aspetta.', de: 'Bei diesem Wind würde ich zu Hause bleiben, aber der Leuchtturmwärter wartet auf dich.', es: 'Con este viento yo me quedaría en casa, pero el guardián del faro te espera.' },
        { mark: 'fort', before: 20, it: 'Nel vecchio forte è buio e il soffitto è basso. Io non salterei.', de: 'Im alten Fort ist es dunkel und die Decke ist niedrig. Ich würde dort nicht springen.', es: 'En el viejo fuerte está oscuro y el techo es bajo. Yo no saltaría.' },
        { mark: 'quarry', before: 16, it: 'Potresti scendere un po\' più piano nella cava? Mi fai paura!', de: 'Könntest du ein bisschen langsamer in den Steinbruch fahren? Ich habe Angst um dich!', es: '¿Podrías bajar un poco más despacio a la cantera? ¡Me das miedo!' },
        { mark: 'pool', before: 20, it: 'Quella è la piscina di San Pietro. In estate mi piacerebbe farci il bagno.', de: 'Das ist der St. Peter\'s Pool. Im Sommer würde ich da gern mal baden.', es: 'Esa es la piscina de San Pedro. En verano me gustaría bañarme ahí.' },
        { mark: 'faro', before: 24, it: 'Ecco il faro! Ti manca solo un ultimo salto.', de: 'Da ist der Leuchtturm! Du musst nur noch ein letztes Mal springen.', es: '¡Ahí está el faro! Solo te falta un último salto.' }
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
      name: { it: 'Ħal Far – La Strega della Tempesta', de: 'Ħal Far – Die Sturmhexe', es: 'Ħal Far – La Bruja de la Tormenta' },
      palette: { skyTop: '#23222c', skyBottom: '#9a6a3c', sun: '#e0b070', far: '#4a4446', mid: '#6a5540', ground: '#8a6c4a', groundTop: '#b39468', rock: '#584634', sea: null },
      seed: 20011, difficulty: 8, topic: 'azione', grammar: 'congiuntivo', sea: null, chase: null, wind: W(-3, 8, 4, 0.6),
      bossSrc: 'boss_tempesta',
      briefing: {
        it: 'La Strega della Tempesta fa venire il brutto tempo, così nessuna barca può partire per Gozo. È arrabbiata perché nessuno ascolta le sue previsioni del tempo. Credo che tu debba parlare con lei e poi batterla. La trovi in fondo alla vecchia pista di Ħal Far. Prima di saltare è meglio che tu guardi la sabbia, così capisci da dove viene il vento.',
        de: 'Die Sturmhexe macht schlechtes Wetter, sodass kein Boot nach Gozo fahren kann. Sie ist wütend, weil niemand auf ihren Wetterbericht hört. Ich glaube, du musst mit ihr reden und sie dann besiegen. Du findest sie am Ende der alten Landebahn von Ħal Far. Schau vor jedem Sprung auf den Sand, damit du weißt, woher der Wind kommt.',
        es: 'La Bruja de la Tormenta trae mal tiempo, así que ningún barco puede salir hacia Gozo. Está enfadada porque nadie escucha su pronóstico del tiempo. Es necesario que hables con ella y luego la venzas. La encuentras al final de la vieja pista de Ħal Far. Antes de saltar es mejor que mires la arena, así sabes de dónde viene el viento.'
      },
      recommended: { it: 'Un\'arma che spara lontano, una buona corazza e due pentole di stufato.', de: 'Eine Waffe, die weit schießt, eine gute Panzerung und zwei Töpfe Eintopf.', es: 'Un arma que dispare lejos, un buen blindaje y dos ollas de estofado.' },
      radioSrc: [
        { f: 0.02, it: 'Spero che tu abbia abbastanza energia, perché la pista è molto lunga.', de: 'Ich hoffe, dass du genug Energie hast, denn die Landebahn ist sehr lang.', es: 'Espero que tengas bastante energía, porque la pista es muy larga.' },
        { mark: 'mega1', before: 24, it: 'Penso che questa rampa sia molto alta. Tieni la bici dritta!', de: 'Ich glaube, diese Rampe ist sehr hoch. Halt das Fahrrad gerade!', es: 'Es posible que esta rampa sea muy alta. ¡Mantén la bici recta!' },
        { f: 0.42, it: 'Mi sembra che il vento sia cambiato. Guarda la sabbia prima di saltare.', de: 'Ich glaube, der Wind hat gedreht. Schau auf den Sand, bevor du springst.', es: 'Es posible que el viento haya cambiado. Mira la arena antes de saltar.' },
        { mark: 'mega2', before: 26, it: 'Bisogna che tu usi tutta la pista, perché questo salto è lunghissimo.', de: 'Du musst die ganze Bahn nutzen, weil dieser Sprung sehr weit ist.', es: 'Es necesario que uses toda la pista, porque este salto es larguísimo.' },
        { mark: 'arena0', before: -8, it: 'Ecco la Strega! Schiva le bombe e rispondi alle sue domande.', de: 'Da ist die Hexe! Weich den Bomben aus und beantworte ihre Fragen.', es: '¡Ahí está la Bruja! Esquiva las bombas y responde a sus preguntas.' }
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
      name: { it: 'Ċirkewwa – Il salto del traghetto', de: 'Ċirkewwa – Der Fährensprung', es: 'Ċirkewwa – El salto del ferri' },
      palette: { skyTop: '#2f7fc0', skyBottom: '#fbd7a0', sun: '#fff3c8', far: '#8fb0c0', mid: '#c9a474', ground: '#c59a60', groundTop: '#ecd09c', rock: '#93724a', sea: '#1b78a8' },
      seed: 21017, difficulty: 9, topic: 'viaggio', grammar: 'futuro', sea: 2.5, chase: null, wind: W(-4.5, 4, 6, 0.2),
      briefing: {
        it: 'A Ċirkewwa partono i traghetti per Gozo, ma tu hai perso il tuo. Alla fine del molo c\'è una rampa: con il turbo salterai sul traghetto e poi dall\'altra parte. Prima passerai per il porto, dove ci sono ancora dei Corsari.',
        de: 'In Ċirkewwa fahren die Fähren nach Gozo ab, aber du hast deine verpasst. Am Ende vom Kai steht eine Rampe: Mit dem Turbo wirst du auf die Fähre springen und dann auf die andere Seite. Vorher kommst du durch den Hafen, wo noch Korsaren sind.',
        es: 'Desde Ċirkewwa salen los ferris a Gozo, pero tú has perdido el tuyo. Al final del muelle hay una rampa: con el turbo vas a saltar al ferry y luego al otro lado. Antes pasas por el puerto, donde todavía hay corsarios.'
      },
      recommended: { it: 'Un turbo pieno per il traghetto e buone sospensioni per l\'atterraggio.', de: 'Ein voller Turbo für die Fähre und eine gute Federung für die Landung.', es: 'Un turbo lleno para el ferry y una buena suspensión para el aterrizaje.' },
      radioSrc: [
        { f: 0.02, it: 'Tesoro, il traghetto è già partito. Se vai veloce, lo prenderai ancora!', de: 'Schatz, die Fähre ist schon losgefahren. Wenn du schnell fährst, wirst du sie noch erwischen!', es: 'Cariño, el ferry ya ha salido. Si vas rápido, ¡todavía lo vas a alcanzar!' },
        { f: 0.25, it: 'Gozo è molto bella, ti piacerà. Io ci vado ogni estate.', de: 'Gozo ist sehr schön, es wird dir gefallen. Ich fahre jeden Sommer hin.', es: 'Gozo es muy bonita, te va a gustar. Yo voy todos los veranos.' },
        { mark: 'ferry', before: 28, it: 'Ecco il molo! Usa il turbo e salta sul traghetto.', de: 'Da ist der Kai! Nimm den Turbo und spring auf die Fähre.', es: '¡Ahí está el muelle! Usa el turbo y salta al ferry.' },
        { mark: 'ferry', before: -40, it: 'Sei sul traghetto! Adesso salta giù dall\'altra parte.', de: 'Du bist auf der Fähre! Jetzt spring auf der anderen Seite wieder runter.', es: '¡Estás en el ferry! Ahora salta por el otro lado.' },
        { f: 0.9, it: 'Fra poco vedrai una piccola isola: è Comino. Lì potrai riposarti.', de: 'Gleich wirst du eine kleine Insel sehen: Das ist Comino. Dort kannst du dich ausruhen.', es: 'Enseguida vas a ver una isla pequeña: es Comino. Allí puedes descansar.' }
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
      name: { it: 'Comino – La Laguna Blu', de: 'Comino – Die Blaue Lagune', es: 'Comino – La Laguna Azul' },
      palette: { skyTop: '#2a9be6', skyBottom: '#d4f4ff', sun: '#ffffff', far: '#9ad1d6', mid: '#c9a46b', ground: '#c7a06a', groundTop: '#ecd6a6', rock: '#94764e', sea: '#19c2c9' },
      seed: 14411, difficulty: 9, topic: 'emozioni', grammar: 'imperativo', sea: 2, chase: null, wind: W(-3.5, 3.5, 6, 0.3),
      briefing: {
        it: 'Comino è una piccola isola tra Malta e Gozo, e ci abitano pochissime persone. Dalla spiaggia vedi già Gozo, quindi non sei più lontano. Salta da uno scoglio all\'altro e sali sul muro della Torre di Santa Maria. Fai attenzione ai gabbiani meccanici, perché qui arrivano in gruppo.',
        de: 'Comino ist eine kleine Insel zwischen Malta und Gozo, auf der nur ganz wenige Leute wohnen. Vom Strand aus siehst du schon Gozo, also ist es nicht mehr weit. Spring von Felsen zu Felsen und fahr die Mauer vom Santa-Maria-Turm hoch. Pass auf die mechanischen Möwen auf, denn hier kommen immer mehrere auf einmal.',
        es: 'Comino es una isla pequeña entre Malta y Gozo, y allí vive muy poca gente. Desde la playa ya ves Gozo, así que no está lejos. Salta de roca en roca y sube por el muro de la Torre de Santa María. Ten cuidado con las gaviotas mecánicas, porque aquí vienen varias a la vez.'
      },
      recommended: { it: 'Il turbo è molto importante per saltare da uno scoglio all\'altro.', de: 'Der Turbo ist wichtig, damit du von Felsen zu Felsen springen kannst.', es: 'El turbo es importante para saltar de roca en roca.' },
      radioSrc: [
        { f: 0.02, it: 'Guarda che acqua! Ma adesso non fare il bagno, vai avanti.', de: 'Schau dir das Wasser an! Geh jetzt aber nicht baden, fahr weiter.', es: '¡Mira qué agua! Pero no te bañes ahora, sigue adelante.' },
        { f: 0.18, it: 'Su Comino non ci sono macchine. Fai attenzione solo ai gabbiani!', de: 'Auf Comino gibt es keine Autos. Pass nur auf die Möwen auf!', es: 'En Comino no hay coches. ¡Ten cuidado solo con las gaviotas!' },
        { mark: 'tower', before: 26, it: 'Ecco la Torre di Santa Maria. Usa il turbo per salire sul muro!', de: 'Da ist der Santa-Maria-Turm. Nimm den Turbo, um die Mauer hochzukommen!', es: 'Ahí está la Torre de Santa María. ¡Usa el turbo para subir por el muro!' },
        { mark: 'lagoon', before: 24, it: 'Questa è la Laguna Blu. Non avere paura, prendi velocità e salta!', de: 'Das ist die Blaue Lagune. Hab keine Angst, hol Schwung und spring!', es: 'Esta es la Laguna Azul. No tengas miedo, coge velocidad y salta.' },
        { f: 0.9, it: 'Bravo! Sei quasi arrivato a Gozo.', de: 'Gut gemacht! Du bist fast auf Gozo.', es: '¡Muy bien! Ya casi estás en Gozo.' }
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
      name: { it: 'Gozo – Mġarr e Forte Chambray', de: 'Gozo – Mġarr und Fort Chambray', es: 'Gozo – Mġarr y el Fuerte Chambray' },
      palette: { skyTop: '#3a8ad0', skyBottom: '#fde2b0', sun: '#fff5d0', far: '#a0b8c0', mid: '#cba873', ground: '#c9a062', groundTop: '#f0d6a2', rock: '#96764c', sea: '#2286b4' },
      seed: 23029, difficulty: 9, topic: 'direzioni', grammar: 'pronomi', sea: 2, chase: null, wind: W(-3, 4, 6, 0.3),
      briefing: {
        it: 'Sei arrivato a Gozo. Sopra il porto c\'è il Forte Chambray, dove il Cavaliere Nero adesso fa la guida. Ti aiuta a passare, ma nel forte ci sono anche i Corsari. Sali sui bastioni con il turbo, attraversa la galleria senza saltare e alla fine salta dalle mura verso il mare.',
        de: 'Du bist auf Gozo angekommen. Über dem Hafen liegt Fort Chambray, wo der Schwarze Ritter jetzt Touristen herumführt. Er hilft dir durch, aber im Fort sind auch Korsaren. Fahr mit dem Turbo die Bastionen hoch, dann ohne Sprünge durch den Tunnel und spring am Ende von den Mauern zum Meer hinunter.',
        es: 'Has llegado a Gozo. Encima del puerto está el Fuerte Chambray, donde el Caballero Negro ahora es guía. Te ayuda a pasar, pero en el fuerte también hay corsarios. Sube los bastiones con el turbo, cruza el túnel sin saltar y al final salta desde las murallas hacia el mar.'
      },
      recommended: { it: 'Un motore forte per i bastioni e un\'arma contro i Corsari.', de: 'Ein starker Motor für die Bastionen und eine Waffe gegen die Korsaren.', es: 'Un motor fuerte para los bastiones y un arma contra los corsarios.' },
      radioSrc: [
        { f: 0.01, it: 'Sei a Gozo, che bello! Segui la strada che sale al forte.', de: 'Du bist auf Gozo, wie schön! Folg der Straße, die zum Fort hinaufführt.', es: '¡Ya estás en Gozo, qué bien! Sigue la carretera que sube al fuerte.' },
        { mark: 'fort', before: 26, it: 'Vedi il forte? Il muro è alto, quindi usa il turbo.', de: 'Siehst du das Fort? Die Mauer ist hoch, also nimm den Turbo.', es: '¿Ves el fuerte? El muro es alto, así que usa el turbo.' },
        { mark: 'gallery', before: 18, it: 'Nella galleria il soffitto è basso. Non saltare finché non sei fuori.', de: 'Im Tunnel ist die Decke niedrig. Spring nicht, bis du wieder draußen bist.', es: 'En el túnel el techo es bajo. No saltes hasta que estés fuera.' },
        { mark: 'dive', before: 20, it: 'Adesso salti dalle mura fino al mare. Prima frena un po\'.', de: 'Jetzt springst du von den Mauern zum Meer. Brems vorher ein bisschen.', es: 'Ahora saltas desde las murallas hasta el mar. Antes frena un poco.' },
        { f: 0.9, it: 'Il Cavaliere Nero è stato davvero gentile. Invitalo a cena, quando torni!', de: 'Der Schwarze Ritter war wirklich nett. Lad ihn zum Essen ein, wenn du zurückkommst!', es: 'El Caballero Negro ha sido muy amable. ¡Invítalo a cenar cuando vuelvas!' }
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
      name: { it: 'Gozo – Ramla, la sabbia rossa', de: 'Gozo – Ramla, der rote Sand', es: 'Gozo – Ramla, la arena roja' },
      palette: { skyTop: '#2c78b8', skyBottom: '#ffc890', sun: '#ffe9b0', far: '#b08a6a', mid: '#c9774a', ground: '#c46a3c', groundTop: '#eda070', rock: '#8a4a2c', sea: '#1c86a8' },
      seed: 24007, difficulty: 9, topic: 'tempo', grammar: 'comparativi', sea: 3, chase: { type: 'storm', scene: true, speed: 9, delay: 0 }, stormIn: true, wind: W(-4.5, 4.5, 6, 0.2),
      briefing: {
        it: 'Sulla spiaggia rossa di Ramla ci sono delle impronte più grandi della tua bici, e portano al tempio di Ġgantija. Attraversa la grotta e salta sopra la baia. Dopo la baia arriva una tempesta di sabbia che cancella le impronte. Non fermarti e tieni il gas, anche quando non vedi quasi niente!',
        de: 'Am roten Strand von Ramla gibt es Fußspuren, die größer sind als dein Fahrrad, und sie führen zum Tempel von Ġgantija. Fahr durch die Höhle und spring über die Bucht. Nach der Bucht kommt ein Sandsturm, der die Spuren verweht. Halt nicht an und bleib auf dem Gas, auch wenn du fast nichts mehr siehst!',
        es: 'En la playa roja de Ramla hay huellas más grandes que tu bici, y llevan al templo de Ġgantija. Cruza la cueva y salta la bahía. Después de la bahía llega una tormenta de arena que borra las huellas. ¡No te pares y no sueltes el gas, aunque no veas casi nada!'
      },
      recommended: { it: 'Ruote larghe per la sabbia e il turbo più forte che hai.', de: 'Breite Reifen für den Sand und der stärkste Turbo, den du hast.', es: 'Ruedas anchas para la arena y el turbo más fuerte que tengas.' },
      radioSrc: [
        { f: 0.02, it: 'Qui la sabbia è più rossa che a Golden Bay. Vedi le impronte?', de: 'Hier ist der Sand röter als in Golden Bay. Siehst du die Fußspuren?', es: 'Aquí la arena es más roja que en Golden Bay. ¿Ves las huellas?' },
        { mark: 'cave', before: 20, it: 'Questa è la Grotta di Calipso. È più bassa delle altre, quindi non saltare.', de: 'Das ist die Höhle der Kalypso. Sie ist niedriger als die anderen, also spring nicht.', es: 'Esta es la Cueva de Calipso. Es más baja que las otras, así que no saltes.' },
        { mark: 'dive', before: 20, it: 'Dopo la grotta salti giù fino alla spiaggia. Frena un po\' prima!', de: 'Nach der Höhle springst du zum Strand hinunter. Brems vorher ein bisschen!', es: 'Después de la cueva saltas hasta la playa. ¡Antes frena un poco!' },
        { mark: 'bay', before: 24, it: 'La baia è molto larga. Usa il turbo e non lasciare il gas.', de: 'Die Bucht ist sehr breit. Nimm den Turbo und bleib auf dem Gas.', es: 'La bahía es muy ancha. Usa el turbo y no sueltes el gas.' },
        { mark: 'storm0', before: -4, it: 'Guarda dietro di te! La tempesta arriva, quindi non fermarti!', de: 'Schau hinter dich! Der Sturm kommt, also halt nicht an!', es: '¡Mira detrás de ti! ¡Viene la tormenta, así que no te pares!' },
        { mark: 'stormOut', before: -34, it: 'Sei stato più veloce della tempesta! Il tempio non è lontano.', de: 'Du warst schneller als der Sturm! Zum Tempel ist es nicht mehr weit.', es: '¡Has sido más rápido que la tormenta! El templo ya no está lejos.' }
      ],
      enemySrc: [E('gabbiano', 0.06, 4, 7), E('predone', 0.13, 4, 6), E('motocarro', 0.2, 2, 8), E('cecchino', 0.27, 2, 14), E('buggy', 0.35, 3, 9), E('vespa', 0.42, 3, 5), E('arpione', 0.93, 1, 10)],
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
          run(10), mark('bay'),
          mega(26, 2.4, 1.5, 8, { landDrop: 2, updraft: 4 }),
          // the sandstorm: it appears behind the rider, gains on them over the dunes, swallows them, and they break out on the other side
          run(14), mark('storm0'),
          run(44), hills(R(60, 66), 2.4, 2),
          run(10), whoops(6, 0.5, 4.6),
          run(10), hills(R(56, 62), 2.6, 2),
          run(12), SG('Rampa – Tieni il gas', 'Rampe – Bleib auf dem Gas', 'Rampa – No sueltes el gas'), trick(1.6, 30, { pad: 8 }),
          run(6), hills(R(34, 40), 1.6, 1),
          run(6), mark('stormIn'),
          run(20, 0.02), hills(26, 0.8, 1), run(8),
          turbo({ air: 1.9 }),
          run(8), hills(26, 0.7, 1), run(6), mark('stormOut'),
          run(34), descent(4, 28),
          run(20)
        ];
      }
    },
    {
      id: 'ggantija', place: 'Xagħra (Gozo)', mapPos: { x: 25, y: 19 }, theme: 'temple',
      name: { it: 'Gozo – Ġgantija, il Gigante', de: 'Gozo – Ġgantija, der Riese', es: 'Gozo – Ġgantija, el Gigante' },
      palette: { skyTop: '#5a2a3a', skyBottom: '#f09048', sun: '#ffc070', far: '#96583e', mid: '#a8703f', ground: '#b8803f', groundTop: '#e0a868', rock: '#74482a', sea: null },
      seed: 25013, difficulty: 9, topic: 'storia', grammar: 'imperfetto', sea: null, chase: null, wind: W(-3, 4, 6, 0.3),
      bossSrc: 'boss_gigante',
      briefing: {
        it: 'Il tempio di Ġgantija è più antico delle piramidi, e un gigante lo protegge. Una volta i ladri venivano di notte e portavano via le pietre, per questo il gigante non si fida di nessuno. Prima devi batterlo, poi ti parlerà del Gran Corsaro. Quando la grande pietra rotola verso di te, salta dalla rampa e colpiscilo da dietro.',
        de: 'Der Tempel von Ġgantija ist älter als die Pyramiden, und ein Riese bewacht ihn. Früher kamen nachts Diebe und nahmen Steine mit, deshalb vertraut der Riese niemandem. Erst musst du ihn besiegen, dann redet er mit dir über den Großen Korsaren. Wenn der große Stein auf dich zurollt, spring von der Rampe und triff den Riesen von hinten.',
        es: 'El templo de Ġgantija es más antiguo que las pirámides, y un gigante lo protege. Antes venían ladrones por la noche y se llevaban piedras, por eso el gigante no se fía de nadie. Primero tienes que ganarle, y luego hablará contigo del Gran Corsario. Cuando la piedra grande ruede hacia ti, salta desde la rampa y dale por detrás.'
      },
      recommended: { it: 'Il turbo, una buona armatura e un buon controllo in aria.', de: 'Der Turbo, eine gute Panzerung und gute Kontrolle in der Luft.', es: 'El turbo, una buena armadura y un buen control en el aire.' },
      radioSrc: [
        { f: 0.02, it: 'Da bambina avevo paura dei giganti. Questo però sembra solo triste.', de: 'Als Kind hatte ich Angst vor Riesen. Der hier sieht aber nur traurig aus.', es: 'De niña tenía miedo de los gigantes. Pero este solo parece triste.' },
        { mark: 'temple1', it: 'Queste pietre pesano cinquanta tonnellate. Nessuno sa come le portavano qui.', de: 'Diese Steine wiegen fünfzig Tonnen. Niemand weiß, wie man sie hierherbrachte.', es: 'Estas piedras pesan cincuenta toneladas. Nadie sabe cómo las traían aquí.' },
        { mark: 'quarry', before: 16, it: 'Qui prendevano le pietre per il tempio. Attento, ne cade ancora qualcuna!', de: 'Hier holten sie die Steine für den Tempel. Vorsicht, es fallen immer noch welche herunter!', es: 'Aquí cogían las piedras para el templo. ¡Cuidado, todavía cae alguna!' },
        { mark: 'arena0', before: 28, it: 'Davanti a te c\'è lo stufato. Mangialo prima di arrivare dal gigante!', de: 'Vor dir steht der Eintopf. Iss ihn, bevor du beim Riesen bist!', es: 'Delante de ti está el estofado. ¡Cómetelo antes de llegar al gigante!' },
        { mark: 'arena0', before: -8, it: 'Ecco il gigante! Quando la pietra rotola, salta. Poi colpiscilo da dietro!', de: 'Da ist der Riese! Wenn der Stein rollt, spring. Dann triff ihn von hinten!', es: '¡Ahí está el gigante! Cuando la piedra ruede, salta. ¡Luego dale por detrás!' }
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
      name: { it: 'Gozo – Le saline di Marsalforn', de: 'Gozo – Die Salzpfannen von Marsalforn', es: 'Gozo – Las salinas de Marsalforn' },
      palette: { skyTop: '#3a90c8', skyBottom: '#f3eedc', sun: '#ffffff', far: '#a9c0c4', mid: '#d8c9a4', ground: '#d6c49c', groundTop: '#f8f0d8', rock: '#a59470', sea: '#2a9ab0' },
      seed: 26003, difficulty: 10, topic: 'cibo', grammar: 'congiuntivo', sea: 1.2, chase: null, wind: W(-5.5, 5, 5, 0.2),
      briefing: {
        it: 'Nel deposito di Marsalforn ci sono quaranta casse piene di libri. Il Gran Corsaro li ha salvati quando la biblioteca era sott\'acqua, e tu ne porti una a Victoria. La strada passa per le saline, dove il terreno è bagnato e si scivola. Salta da una vasca all\'altra e non frenare sull\'acqua.',
        de: 'Im Lager von Marsalforn stehen vierzig Kisten voller Bücher. Der Große Korsar hat sie gerettet, als die Bibliothek unter Wasser stand, und du bringst eine davon nach Victoria. Der Weg führt durch die Salzpfannen, wo der Boden nass und rutschig ist. Spring von Becken zu Becken und brems nicht auf dem Wasser.',
        es: 'En el almacén de Marsalforn hay cuarenta cajas llenas de libros. El Gran Corsario los salvó cuando la biblioteca estaba bajo el agua, y tú llevas una a Victoria. El camino pasa por las salinas, donde el suelo está mojado y resbala. Salta de una pila a otra y no frenes sobre el agua.'
      },
      recommended: { it: 'Ruote con le punte per il terreno bagnato e un motore forte contro il vento.', de: 'Spikereifen für den nassen Boden und ein starker Motor gegen den Wind.', es: 'Ruedas con clavos para el suelo mojado y un motor fuerte contra el viento.' },
      radioSrc: [
        { f: 0.02, it: 'Voglio che la cassa arrivi intera da Melita, quindi guida con calma.', de: 'Ich möchte, dass die Kiste heil bei Melita ankommt, also fahr ruhig.', es: 'Quiero que la caja llegue entera a Melita, así que conduce con calma.' },
        { f: 0.2, it: 'Qui la gente raccoglie il sale da trecento anni. È bagnato, quindi non frenare!', de: 'Hier ernten die Leute seit dreihundert Jahren Salz. Es ist nass, also brems nicht!', es: 'Aquí la gente recoge sal desde hace trescientos años. Está mojado, ¡así que no frenes!' },
        { mark: 'gust', before: 14, it: 'Penso che arrivi un vento forte da davanti. Abbassati sulla bici!', de: 'Ich glaube, gleich kommt starker Wind von vorn. Duck dich auf dem Fahrrad!', es: 'Creo que viene un viento fuerte de frente. ¡Agáchate en la bici!' },
        { mark: 'big', before: 24, it: 'Questo è il salto più lungo delle saline. Usa tutto il turbo!', de: 'Das ist der weiteste Sprung in den Salzpfannen. Nimm den ganzen Turbo!', es: 'Este es el salto más largo de las salinas. ¡Usa todo el turbo!' },
        { f: 0.9, it: 'Credo che Melita sia molto contenta dei libri. Sei quasi a Victoria!', de: 'Ich glaube, dass sich Melita sehr über die Bücher freut. Du bist fast in Victoria!', es: 'Creo que Melita está muy contenta con los libros. ¡Ya casi estás en Victoria!' }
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
      name: { it: 'Gozo – Victoria e la Cittadella', de: 'Gozo – Victoria und die Zitadelle', es: 'Gozo – Victoria y la Ciudadela' },
      palette: { skyTop: '#5a9be0', skyBottom: '#f9e3b9', sun: '#fff4cf', far: '#a9b4b8', mid: '#c4a272', ground: '#c79c5e', groundTop: '#efd4a0', rock: '#98744a', sea: null },
      seed: 12281, difficulty: 10, topic: 'numeri', grammar: 'condizionale', sea: null, chase: null, wind: W(-3, 4, 6, 0.3),
      briefing: {
        it: 'Melita ti ha mostrato una lista: la notte del blackout un capitano ha salvato trecento persone, e una sei tu. Quel capitano è il Gran Corsaro. Adesso dovresti andare a Xlendi, dove ti aspetta Ġużè. Prima sali sui bastioni della Cittadella, che sono alti sette metri, e poi salta giù dalle mura.',
        de: 'Melita hat dir eine Liste gezeigt: In der Nacht vom Stromausfall hat ein Kapitän dreihundert Leute gerettet, und einer davon bist du. Dieser Kapitän ist der Große Korsar. Jetzt solltest du nach Xlendi fahren, wo Ġużè auf dich wartet. Vorher geht es die Bastionen der Zitadelle hoch, die sieben Meter hoch sind, und dann springst du von den Mauern hinunter.',
        es: 'Melita te ha enseñado una lista: la noche del apagón un capitán salvó a trescientas personas, y una eres tú. Ese capitán es el Gran Corsario. Ahora deberías ir a Xlendi, donde te espera Ġużè. Antes subes los bastiones de la Ciudadela, que miden siete metros, y luego saltas desde las murallas.'
      },
      recommended: { it: 'Il motore più forte che hai, perché i bastioni sono molto alti.', de: 'Dein stärkster Motor, weil die Bastionen sehr hoch sind.', es: 'El motor más fuerte que tengas, porque los bastiones son muy altos.' },
      radioSrc: [
        { f: 0.02, it: 'Allora il Gran Corsaro ti ha salvato la vita? Dovresti ringraziarlo, tesoro.', de: 'Der Große Korsar hat dir also das Leben gerettet? Du solltest dich bei ihm bedanken, Schatz.', es: '¿Entonces el Gran Corsario te salvó la vida? Deberías darle las gracias, cariño.' },
        { f: 0.2, it: 'Al mercato di Victoria vorrei comprare un po\' di formaggio di Gozo.', de: 'Auf dem Markt in Victoria würde ich gern ein bisschen Käse aus Gozo kaufen.', es: 'En el mercado de Victoria me gustaría comprar un poco de queso de Gozo.' },
        { mark: 'citadel', before: 26, it: 'Ecco la Cittadella! Dovresti prendere il muro alla massima velocità.', de: 'Da ist die Zitadelle! Du solltest mit vollem Tempo die Mauer hochfahren.', es: '¡Ahí está la Ciudadela! Deberías subir el muro a toda velocidad.' },
        { mark: 'dive', before: 20, it: 'Adesso salti dalle mura. Potresti frenare un po\' prima, per favore?', de: 'Jetzt springst du von den Mauern. Könntest du vorher bitte ein bisschen bremsen?', es: 'Ahora saltas desde las murallas. ¿Podrías frenar un poco antes, por favor?' },
        { f: 0.9, it: 'Un giorno vorrei tornare qui con te e guardare tutta l\'isola.', de: 'Eines Tages würde ich gern mit dir wiederkommen und die ganze Insel anschauen.', es: 'Un día me gustaría volver aquí contigo y mirar toda la isla.' }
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
      name: { it: 'Gozo – Xlendi, la baia tra le scogliere', de: 'Gozo – Xlendi, die Bucht zwischen den Klippen', es: 'Gozo – Xlendi, la bahía entre acantilados' },
      palette: { skyTop: '#1c5a8a', skyBottom: '#ffb070', sun: '#ffd890', far: '#55788a', mid: '#a8845a', ground: '#b98e58', groundTop: '#e2bc84', rock: '#7c5e3e', sea: '#156a8c' },
      seed: 28001, difficulty: 10, topic: 'emozioni', grammar: 'condizionale', sea: 6, chase: null, wind: W(-5, 4.5, 5, 0.2),
      briefing: {
        it: 'Ġużè ti ha raccontato che una volta era il meccanico del Gran Corsaro. La notte della tempesta non l\'ha aiutato, perché aveva paura, e adesso vorrebbe chiedergli scusa. Le navi dei Corsari vanno a Dwejra, quindi le segui. Attraversa la grotta senza saltare, poi vengono due scogliere e il salto sopra la baia.',
        de: 'Ġużè hat dir erzählt, dass er früher der Mechaniker vom Großen Korsaren war. In der Sturmnacht hat er ihm nicht geholfen, weil er Angst hatte, und jetzt möchte er sich bei ihm entschuldigen. Die Schiffe der Korsaren fahren nach Dwejra, also fährst du hinterher. Fahr ohne Sprünge durch die Höhle, danach kommen zwei Klippen und der Sprung über die Bucht.',
        es: 'Ġużè te ha contado que antes era el mecánico del Gran Corsario. La noche de la tormenta no lo ayudó, porque tenía miedo, y ahora le gustaría pedirle perdón. Los barcos de los corsarios van a Dwejra, así que los sigues. Cruza la cueva sin saltar, y luego vienen dos acantilados y el salto sobre la bahía.'
      },
      recommended: { it: 'Il meglio che hai: motore, turbo e sospensioni. Prendi anche dello stufato.', de: 'Das Beste, was du hast: Motor, Turbo und Federung. Nimm auch Eintopf mit.', es: 'Lo mejor que tengas: motor, turbo y suspensión. Lleva también estofado.' },
      radioSrc: [
        { f: 0.02, it: 'Al posto di Ġużè avrei avuto paura anch\'io. Però dovrebbe chiedere scusa.', de: 'An Ġużès Stelle hätte ich auch Angst gehabt. Er sollte sich aber entschuldigen.', es: 'En el lugar de Ġużè yo también habría tenido miedo. Pero debería pedir perdón.' },
        { mark: 'cave', before: 20, it: 'Questa è la Grotta di Carolina. Dovresti tenere la testa bassa!', de: 'Das ist die Carolina-Höhle. Du solltest den Kopf unten lassen!', es: 'Esta es la Cueva de Carolina. ¡Deberías bajar la cabeza!' },
        { mark: 'dive1', before: 20, it: 'Qui la scogliera è molto alta. Al posto tuo frenerei un po\'.', de: 'Hier ist die Klippe sehr hoch. An deiner Stelle würde ich ein bisschen bremsen.', es: 'Aquí el acantilado es muy alto. Yo en tu lugar frenaría un poco.' },
        { mark: 'bay', before: 26, it: 'La baia sembra piccola, ma è larga. Ti servirebbe tutto il turbo.', de: 'Die Bucht sieht klein aus, ist aber breit. Du würdest den ganzen Turbo brauchen.', es: 'La bahía parece pequeña, pero es ancha. Necesitarías todo el turbo.' },
        { mark: 'dive2', before: 20, it: 'Ancora una scogliera, poi vedi le navi. Potresti contarle per me?', de: 'Noch eine Klippe, dann siehst du die Schiffe. Könntest du sie für mich zählen?', es: 'Un acantilado más y verás los barcos. ¿Podrías contarlos por mí?' }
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
      name: { it: 'Gozo – Dwejra, dove c\'era la Finestra Azzurra', de: 'Gozo – Dwejra, wo das Azurfenster stand', es: 'Gozo – Dwejra, donde estaba la Ventana Azul' },
      palette: { skyTop: '#2a2d38', skyBottom: '#7d6a5a', sun: '#c9b79a', far: '#4b4e57', mid: '#6b5a48', ground: '#8b7154', groundTop: '#ad9271', rock: '#5a4a3a', sea: '#2f5560' },
      seed: 13399, difficulty: 10, topic: 'mare', grammar: 'pronomi', sea: 5,
      chase: { type: 'storm', delay: 2, speed: 12.4 }, wind: W(7, 7, 4, 0.4),
      briefing: {
        it: 'Dalla costa di Dwejra hai visto venti navi con i cannoni, e vanno verso Valletta. Devi arrivare prima di loro e avvisare tutti. Il Pescatore ti aspetta con la barca dopo il tunnel. Dietro di te arriva una tempesta: ti spinge in avanti, ma non deve raggiungerti.',
        de: 'An der Küste von Dwejra hast du zwanzig Schiffe mit Kanonen gesehen, und sie fahren nach Valletta. Du musst vor ihnen da sein und alle warnen. Der Fischer wartet mit seinem Boot hinter dem Tunnel auf dich. Von hinten kommt ein Sturm: Er schiebt dich an, darf dich aber nicht einholen.',
        es: 'En la costa de Dwejra has visto veinte barcos con cañones, y van hacia Valletta. Tienes que llegar antes que ellos y avisar a todos. El Pescador te espera con su barca después del túnel. Por detrás viene una tormenta: te empuja, pero no debe alcanzarte.'
      },
      recommended: { it: 'Turbo e armatura, perché la tempesta è veloce.', de: 'Turbo und Panzerung, weil der Sturm schnell ist.', es: 'Turbo y armadura, porque la tormenta es rápida.' },
      radioSrc: [
        { f: 0.02, it: 'La tempesta è dietro di te. Il vento ti spinge, quindi salti più lontano.', de: 'Der Sturm ist hinter dir. Der Wind schiebt dich an, deshalb springst du weiter.', es: 'La tormenta está detrás de ti. El viento te empuja, por eso saltas más lejos.' },
        { mark: 'window', it: 'Qui c\'era un grande arco di roccia. Una tempesta l\'ha distrutto nel 2017.', de: 'Hier stand ein großer Felsbogen. Ein Sturm hat ihn 2017 zerstört.', es: 'Aquí había un gran arco de roca. Una tormenta lo destruyó en 2017.' },
        { mark: 'inland', before: 22, it: 'Ecco il tunnel verso il mare. Il soffitto è basso, quindi non saltare.', de: 'Da ist der Tunnel zum Meer. Die Decke ist niedrig, also spring nicht.', es: 'Ahí está el túnel hacia el mar. El techo es bajo, así que no saltes.' },
        { mark: 'fungus', before: 26, it: 'Vedi la grande roccia nell\'acqua? Usa il turbo e saltala!', de: 'Siehst du den großen Felsen im Wasser? Nimm den Turbo und spring darüber!', es: '¿Ves la roca grande en el agua? ¡Usa el turbo y sáltala!' },
        { f: 0.9, it: 'Il Pescatore è lì con la barca. Ci arrivi, tesoro!', de: 'Der Fischer ist da mit seinem Boot. Du schaffst es, Schatz!', es: 'El Pescador está ahí con su barca. ¡Ya llegas, cariño!' }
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
      name: { it: 'Il Grand Harbour – Il Grande Assedio', de: 'Der Grand Harbour – Die Große Belagerung', es: 'El Grand Harbour – El Gran Asedio' },
      palette: { skyTop: '#0a0820', skyBottom: '#3a1f4d', sun: '#ffd6a0', far: '#2a2040', mid: '#40304f', ground: '#6a5a5f', groundTop: '#a08a7a', rock: '#4a3d45', sea: '#14284a' },
      seed: 15527, difficulty: 10, topic: 'azione', grammar: 'congiuntivo', sea: 2, chase: null, wind: W(-4, 6, 5, 0.5),
      bossSrc: 'boss_corsaro',
      briefing: {
        it: 'Il Gran Corsaro vuole attaccare Valletta con le sue navi. È lo stesso capitano che ti ha salvato la vita, ma è arrabbiato, perché nessuno l\'ha mai ringraziato. Attraversa le Tre Città, sali sul Forte Sant\'Angelo e vai fino al grande molo. Lì devi fermarlo, prima che spari sulla città.',
        de: 'Der Große Korsar will mit seinen Schiffen Valletta angreifen. Er ist der Kapitän, der dir das Leben gerettet hat, aber er ist wütend, weil sich nie jemand bei ihm bedankt hat. Fahr durch die Drei Städte, dann das Fort St. Angelo hoch und bis zur großen Mole. Dort musst du ihn aufhalten, bevor er auf die Stadt schießt.',
        es: 'El Gran Corsario quiere atacar Valletta con sus barcos. Es el capitán que te salvó la vida, pero está enfadado porque nadie le ha dado nunca las gracias. Cruza las Tres Ciudades, sube al Fuerte de San Ángel y ve hasta el gran muelle. Allí tienes que pararlo antes de que dispare a la ciudad.'
      },
      recommended: { it: 'La bici migliore che hai, con turbo, armatura, una buona arma e tanto stufato.', de: 'Dein bestes Fahrrad mit Turbo, Panzerung, einer guten Waffe und viel Eintopf.', es: 'Tu mejor bici, con turbo, armadura, una buena arma y mucho estofado.' },
      radioSrc: [
        { f: 0.02, it: 'Le navi sono quasi nel porto. Spero che tu arrivi in tempo!', de: 'Die Schiffe sind fast im Hafen. Ich hoffe, dass du rechtzeitig ankommst!', es: 'Los barcos ya casi están en el puerto. ¡Espero que llegues a tiempo!' },
        { f: 0.18, it: 'Ci sono Corsari in tutte le strade. È importante che tu non ti fermi.', de: 'In allen Straßen sind Korsaren. Es ist wichtig, dass du nicht stehen bleibst.', es: 'Hay corsarios en todas las calles. Es importante que no te pares.' },
        { mark: 'angelo', before: 26, it: 'Quello è il Forte Sant\'Angelo. Penso che ti serva il turbo.', de: 'Das ist das Fort St. Angelo. Ich glaube, dass du den Turbo brauchst.', es: 'Ese es el Fuerte de San Ángel. Creo que necesitas el turbo.' },
        { mark: 'arena0', before: 30, it: 'Davanti a te c\'è lo stufato. Voglio che tu lo mangi prima della battaglia!', de: 'Vor dir steht der Eintopf. Ich will, dass du ihn vor dem Kampf isst!', es: 'Delante de ti está el estofado. ¡Quiero que te lo comas antes de la pelea!' },
        { mark: 'arena0', before: -8, it: 'Ecco il Gran Corsaro! Spero che poi ti ascolti.', de: 'Da ist der Große Korsar! Ich hoffe, dass er dir danach zuhört.', es: '¡Ahí está el Gran Corsario! Espero que después te escuche.' }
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
    { id: 'nord', n: 1, name: { it: 'Malta del Nord', de: 'Maltas Norden', es: 'Malta del Norte' }, levels: [] },
    { id: 'sud', n: 2, name: { it: 'Il Sud Bruciato', de: 'Der verbrannte Süden', es: 'El Sur Quemado' }, levels: [] },
    { id: 'gozo', n: 3, name: { it: 'Gozo e il Grande Assedio', de: 'Gozo und die Große Belagerung', es: 'Gozo y el Gran Asedio' }, levels: [] }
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
        it: 'Sei caduto in un vecchio bunker sotto Valletta. Il telefono funziona di nuovo, ma la ruggine mangia il cavo e la linea con Mila è già caduta. La ruggine viene da sotto, quindi scendi e la fermi. Attraversa le stanze del bunker e segui i binari fino alla vecchia ferrovia.',
        de: 'Du bist in einen alten Bunker unter Valletta gefallen. Das Telefon geht wieder, aber der Rost frisst das Kabel, und die Verbindung zu Mila ist schon weg. Der Rost kommt von unten, deshalb fährst du hinunter und stoppst ihn. Fahr durch die Räume vom Bunker und folg den Gleisen bis zur alten Eisenbahn.',
        es: 'Has caído en un viejo búnker debajo de Valletta. El teléfono funciona otra vez, pero el óxido se come el cable y ya se ha cortado la línea con Mila. El óxido viene de abajo, así que bajas y lo paras. Cruza las salas del búnker y sigue las vías hasta el viejo ferrocarril.'
      },
      recommended: { it: 'La bici migliore che hai e un\'arma che spara lontano, perché è buio.', de: 'Dein bestes Fahrrad und eine Waffe, die weit schießt, weil es dunkel ist.', es: 'Tu mejor bici y un arma que dispare lejos, porque está oscuro.' },
      radioSrc: [
        { f: 0.02, it: 'Qui Ġużè! Ti sei fatto male? No? Allora accendi il faro, è molto buio.', de: 'Hier Ġużè! Hast du dir wehgetan? Nein? Dann mach das Licht an, es ist sehr dunkel.', es: '¡Aquí Ġużè! ¿Te has hecho daño? ¿No? Pues enciende la luz, está muy oscuro.' },
        { mark: 'rooms', before: 20, it: 'In queste stanze hanno lavorato molte persone durante la guerra, giorno e notte.', de: 'In diesen Räumen haben im Krieg viele Leute gearbeitet, Tag und Nacht.', es: 'En estas salas trabajó mucha gente durante la guerra, día y noche.' },
        { f: 0.5, it: 'Ho parlato con Nonna. Le ho detto che stai bene.', de: 'Ich habe mit Nonna gesprochen. Ich habe ihr gesagt, dass es dir gut geht.', es: 'He hablado con Nonna. Le he dicho que estás bien.' },
        { mark: 'map', before: 18, it: 'Hai visto la ruggine sul muro? È cresciuta tanto questa notte.', de: 'Hast du den Rost an der Wand gesehen? Er ist heute Nacht viel größer geworden.', es: '¿Has visto el óxido en la pared? Ha crecido mucho esta noche.' },
        { f: 0.9, it: 'Sei uscito dal bunker. Adesso segui i binari fino al tunnel.', de: 'Du bist aus dem Bunker raus. Folg jetzt den Gleisen bis zum Tunnel.', es: 'Has salido del búnker. Ahora sigue las vías hasta el túnel.' }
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
        it: 'Sotto Floriana c\'è il tunnel della vecchia ferrovia. Una volta qui passava un treno ogni domenica, ma adesso la ruggine mangia i binari. Il guardiano ti lascia passare, perché vuoi fermarla. Segui i binari, vai dritto sul ponte e arrivi sotto la chiesa di Mosta.',
        de: 'Unter Floriana liegt der Tunnel der alten Eisenbahn. Früher fuhr hier jeden Sonntag ein Zug, aber jetzt frisst der Rost die Gleise. Der Bahnwärter lässt dich durch, weil du den Rost stoppen willst. Folg den Gleisen, fahr geradeaus über die Brücke, und du kommst unter der Kirche von Mosta an.',
        es: 'Debajo de Floriana está el túnel del viejo ferrocarril. Antes pasaba por aquí un tren cada domingo, pero ahora el óxido se come las vías. El guardavía te deja pasar, porque quieres parar el óxido. Sigue las vías, cruza el puente recto y llegas debajo de la iglesia de Mosta.'
      },
      recommended: { it: 'Buoni freni e sospensioni morbide, perché sui binari la bici salta.', de: 'Gute Bremsen und eine weiche Federung, weil das Fahrrad auf den Gleisen hüpft.', es: 'Buenos frenos y una suspensión blanda, porque la bici bota en las vías.' },
      radioSrc: [
        { f: 0.02, it: 'Mio nonno prendeva questo treno ogni domenica. Era lento, ma gli piaceva.', de: 'Mein Großvater nahm jeden Sonntag diesen Zug. Der war langsam, aber er mochte ihn.', es: 'Mi abuelo tomaba este tren todos los domingos. Era lento, pero le gustaba.' },
        { mark: 'tunnel', before: 22, it: 'Ecco il tunnel! Una volta era pieno di fumo, perché il treno andava a carbone.', de: 'Da ist der Tunnel! Früher war er voller Rauch, weil der Zug mit Kohle fuhr.', es: '¡Ahí está el túnel! Antes estaba lleno de humo, porque el tren iba con carbón.' },
        { f: 0.55, it: 'Attento, i binari sono pieni di ruggine. Tieni bene il manubrio!', de: 'Vorsicht, die Gleise sind voller Rost. Halt den Lenker gut fest!', es: 'Cuidado, las vías están llenas de óxido. ¡Agarra bien el manillar!' },
        { mark: 'bridge', before: 20, it: 'Questo ponte era già vecchio quando ero bambino. Vai dritto e non fermarti!', de: 'Diese Brücke war schon alt, als ich ein Kind war. Fahr geradeaus und halt nicht an!', es: 'Este puente ya era viejo cuando yo era niño. ¡Sigue recto y no te pares!' },
        { f: 0.9, it: 'Sei quasi a Mosta. Lì sotto la gente si nascondeva durante la guerra.', de: 'Du bist fast in Mosta. Dort unten versteckten sich die Leute im Krieg.', es: 'Ya casi estás en Mosta. Allí abajo la gente se escondía durante la guerra.' }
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
        it: 'Sotto la chiesa di Mosta ci sono i rifugi della guerra. Qui hai conosciuto una talpa di ferro che ti ha mostrato il suo nuovo tunnel per Birgu. Anche altre talpe scavano qui, ma quelle ti attaccano: quando ne vedi una, saltala. Salta anche sopra il pozzo.',
        de: 'Unter der Kirche von Mosta liegen die Schutzräume aus dem Krieg. Hier hast du einen Maulwurf aus Eisen kennengelernt, der dir seinen neuen Tunnel nach Birgu gezeigt hat. Hier graben auch andere Maulwürfe, aber die greifen dich an: Wenn du einen siehst, spring darüber. Spring auch über den Schacht.',
        es: 'Debajo de la iglesia de Mosta están los refugios de la guerra. Aquí has conocido a un topo de hierro que te ha enseñado su túnel nuevo a Birgu. Aquí también cavan otros topos, pero esos te atacan: cuando veas uno, sáltalo. Salta también por encima del pozo.'
      },
      recommended: { it: 'Armatura e buone sospensioni, perché le talpe escono sotto le ruote.', de: 'Eine Panzerung und eine gute Federung, weil die Maulwürfe unter den Rädern auftauchen.', es: 'Armadura y una buena suspensión, porque los topos salen debajo de las ruedas.' },
      radioSrc: [
        { f: 0.02, it: 'Vedi la terra che si muove? Lì c\'è una talpa. Saltala!', de: 'Siehst du, wie sich die Erde bewegt? Da ist ein Maulwurf. Spring über ihn!', es: '¿Ves cómo se mueve la tierra? Ahí hay un topo. ¡Sáltalo!' },
        { mark: 'beds', before: 20, it: 'Guarda i letti nella roccia! La gente li usava durante la guerra.', de: 'Schau dir die Betten im Felsen an! Die Leute haben sie im Krieg benutzt.', es: '¡Mira las camas en la roca! La gente las usaba durante la guerra.' },
        { f: 0.5, it: 'Nonna ti saluta. Le ho promesso che torni presto a casa.', de: 'Nonna lässt dich grüßen. Ich habe ihr versprochen, dass du bald nach Hause kommst.', es: 'Nonna te manda saludos. Le he prometido que vuelves pronto a casa.' },
        { mark: 'pit', before: 20, it: 'Davanti a te c\'è un pozzo. Prendi velocità e saltalo!', de: 'Vor dir ist ein Schacht. Hol Schwung und spring darüber!', es: 'Delante de ti hay un pozo. ¡Coge velocidad y sáltalo!' },
        { f: 0.9, it: 'Lì c\'è il tunnel per Birgu. La talpa l\'ha scavato davvero bene!', de: 'Da ist der Tunnel nach Birgu. Den hat der Maulwurf wirklich gut gegraben!', es: 'Ahí está el túnel a Birgu. ¡El topo lo ha cavado muy bien!' }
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
        it: 'Nei rifugi di Birgu dormono molte famiglie, perché a casa loro cade la ruggine dal soffitto. Il Gran Corsaro adesso le aiuta e ti ha dato un vecchio biglietto per Mdina. Lì il cavo è rovinato più che altrove. Prendi il tunnel lungo e fai attenzione ai pipistrelli di ferro.',
        de: 'In den Schutzräumen von Birgu schlafen viele Familien, weil bei ihnen zu Hause Rost von der Decke fällt. Der Große Korsar hilft ihnen jetzt und hat dir eine alte Fahrkarte nach Mdina gegeben. Dort ist das Kabel am schlimmsten beschädigt. Nimm den langen Tunnel und pass auf die Fledermäuse aus Eisen auf.',
        es: 'En los refugios de Birgu duermen muchas familias, porque en sus casas cae óxido del techo. El Gran Corsario ahora las ayuda y te ha dado un billete viejo para Mdina. Allí el cable está más dañado que en ningún otro sitio. Toma el túnel largo y ten cuidado con los murciélagos de hierro.'
      },
      recommended: { it: 'Un\'arma veloce contro i pipistrelli e molta energia.', de: 'Eine schnelle Waffe gegen die Fledermäuse und viel Energie.', es: 'Un arma rápida contra los murciélagos y mucha energía.' },
      radioSrc: [
        { f: 0.02, it: 'Penso che i bambini dormano ancora. Vai piano finché sei vicino a loro.', de: 'Ich glaube, die Kinder schlafen noch. Fahr langsam, solange du in ihrer Nähe bist.', es: 'Creo que los niños todavía duermen. Ve despacio mientras estés cerca de ellos.' },
        { mark: 'bats', before: 16, it: 'Attento, arrivano dei pipistrelli! Sono di ferro e ti attaccano dall\'alto.', de: 'Vorsicht, da kommen Fledermäuse! Sie sind aus Eisen und greifen von oben an.', es: '¡Cuidado, vienen murciélagos! Son de hierro y atacan desde arriba.' },
        { f: 0.48, it: 'Nonna vuole che tu mangi qualcosa. Hai ancora un po\' di stufato?', de: 'Nonna will, dass du etwas isst. Hast du noch ein bisschen Eintopf?', es: 'Nonna quiere que comas algo. ¿Te queda un poco de estofado?' },
        { mark: 'long', before: 20, it: 'Questo è il tunnel lungo. Spero che la tua batteria sia carica.', de: 'Das ist der lange Tunnel. Ich hoffe, dass dein Akku voll ist.', es: 'Este es el túnel largo. Espero que tu batería esté cargada.' },
        { f: 0.9, it: 'Sei quasi a Mdina. Fai vedere il biglietto, se qualcuno te lo chiede.', de: 'Du bist fast in Mdina. Zeig die Fahrkarte, wenn dich jemand danach fragt.', es: 'Ya casi estás en Mdina. Enseña el billete si alguien te lo pide.' }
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
        it: 'Sotto Mdina la ruggine ha svegliato un vecchio treno. Va da solo, senza macchinista, e blocca il tunnel. Melita ha misurato il cavo: tra tre giorni sarà rotto, quindi devi passare subito. Quando la caldaia diventa troppo calda, il treno si ferma: è il momento di colpirlo.',
        de: 'Unter Mdina hat der Rost einen alten Zug geweckt. Er fährt ganz allein, ohne Fahrer, und versperrt den Tunnel. Melita hat das Kabel gemessen: In drei Tagen ist es durch, deshalb musst du jetzt sofort vorbei. Wenn der Kessel zu heiß wird, bleibt der Zug stehen: Dann kannst du ihn treffen.',
        es: 'Debajo de Mdina el óxido ha despertado un tren viejo. Va solo, sin conductor, y bloquea el túnel. Melita ha medido el cable: en tres días estará roto, así que tienes que pasar ya. Cuando la caldera se calienta demasiado, el tren se para: es el momento de darle.'
      },
      recommended: { it: 'Il turbo per scappare dai vagoni e un\'armatura contro il carbone.', de: 'Der Turbo, um den Waggons zu entkommen, und eine Panzerung gegen die Kohle.', es: 'El turbo para escapar de los vagones y una armadura contra el carbón.' },
      radioSrc: [
        { f: 0.02, it: 'Ho visto molti treni, ma nessuno senza macchinista. Fai attenzione, campione!', de: 'Ich habe schon viele Züge gesehen, aber noch keinen ohne Fahrer. Pass auf, Champion!', es: 'He visto muchos trenes, pero ninguno sin conductor. ¡Ten cuidado, campeón!' },
        { f: 0.3, it: 'Hai sentito il fischio? Il treno è già partito e viene verso di te.', de: 'Hast du das Pfeifen gehört? Der Zug ist schon losgefahren und kommt auf dich zu.', es: '¿Has oído el silbato? El tren ya ha salido y viene hacia ti.' },
        { mark: 'arena0', before: 30, it: 'Nonna ha lasciato una pentola di stufato alla stazione. Mangia qualcosa!', de: 'Nonna hat am Bahnhof einen Topf Eintopf hingestellt. Iss etwas!', es: 'Nonna ha dejado una olla de estofado en la estación. ¡Come algo!' },
        { mark: 'arena0', before: -8, it: 'Ecco il treno! Quando si ferma, la caldaia è troppo calda. Colpiscilo!', de: 'Da ist der Zug! Wenn er stehen bleibt, ist der Kessel zu heiß. Triff ihn!', es: '¡Ahí está el tren! Cuando se para, la caldera está demasiado caliente. ¡Dale!' }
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
        it: 'Nella grotta di Għar Dalam c\'è un museo, ma la ruggine ha rubato tutte le ossa. Erano le ossa di un elefante: una volta a Malta vivevano elefanti piccoli come pony. Tu segui le tracce di ruggine e vuoi riportare le ossa al professore. Le tracce attraversano la grotta e portano fino alla Grotta Azzurra.',
        de: 'In der Höhle Għar Dalam gibt es ein Museum, aber der Rost hat alle Knochen gestohlen. Sie waren von einem Elefanten: Früher lebten auf Malta Elefanten, die so klein wie Ponys waren. Du folgst den Rostspuren und willst dem Professor die Knochen zurückbringen. Die Spuren führen durch die Höhle bis zur Blauen Grotte.',
        es: 'En la cueva de Għar Dalam hay un museo, pero el óxido ha robado todos los huesos. Eran los huesos de un elefante: antes vivían en Malta elefantes pequeños como ponis. Tú sigues las huellas de óxido y quieres devolverle los huesos al profesor. Las huellas cruzan la cueva y llevan hasta la Gruta Azul.'
      },
      recommended: { it: 'Ruote per la roccia bagnata e un\'arma contro i ragni di ferro.', de: 'Reifen für den nassen Felsen und eine Waffe gegen die Spinnen aus Eisen.', es: 'Ruedas para la roca mojada y un arma contra las arañas de hierro.' },
      radioSrc: [
        { f: 0.02, it: 'Da bambino venivo qui con la scuola. C\'erano ossa dappertutto.', de: 'Als Kind kam ich mit der Schule hierher. Überall lagen Knochen.', es: 'De niño venía aquí con el colegio. Había huesos por todas partes.' },
        { mark: 'bones', before: 20, it: 'Qui una volta c\'era un fiume. L\'acqua portava le ossa nella grotta.', de: 'Hier war früher ein Fluss. Das Wasser trug die Knochen in die Höhle.', es: 'Aquí antes había un río. El agua llevaba los huesos a la cueva.' },
        { f: 0.5, it: 'Attento, dal soffitto cade acqua. Il terreno è molto scivoloso.', de: 'Vorsicht, von der Decke tropft Wasser. Der Boden ist sehr rutschig.', es: 'Cuidado, cae agua del techo. El suelo resbala mucho.' },
        { mark: 'deep', before: 18, it: 'Adesso scendi ancora. Laggiù la ruggine è più forte, quindi stai attento.', de: 'Jetzt geht es noch tiefer hinunter. Dort ist mehr Rost, also pass auf.', es: 'Ahora bajas todavía más. Allí hay más óxido, así que ten cuidado.' },
        { f: 0.9, it: 'Senti il mare? Sei quasi alla Grotta Azzurra.', de: 'Hörst du das Meer? Du bist fast an der Blauen Grotte.', es: '¿Oyes el mar? Ya casi estás en la Gruta Azul.' }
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
        it: 'Sotto la Grotta Azzurra un pezzo di ruggine ti segue. Quando sei preoccupato e non dici niente, diventa più grande. Quando ne parli con qualcuno, diventa più piccolo. Adesso scappa verso Rabat e tu lo segui. Salta sopra l\'acqua e fai attenzione, perché i ponti di roccia sono stretti.',
        de: 'Unter der Blauen Grotte verfolgt dich ein Stück Rost. Wenn du dir Sorgen machst und nichts sagst, wird es größer. Wenn du mit jemandem darüber redest, wird es kleiner. Jetzt läuft es nach Rabat weg, und du fährst ihm nach. Spring über das Wasser und pass auf, weil die Felsbrücken schmal sind.',
        es: 'Debajo de la Gruta Azul te sigue un trozo de óxido. Cuando estás preocupado y no dices nada, se hace más grande. Cuando hablas de ello con alguien, se hace más pequeño. Ahora escapa hacia Rabat y tú lo sigues. Salta por encima del agua y ten cuidado, porque los puentes de roca son estrechos.'
      },
      recommended: { it: 'Il turbo per i salti sopra l\'acqua.', de: 'Der Turbo für die Sprünge über das Wasser.', es: 'El turbo para los saltos sobre el agua.' },
      radioSrc: [
        { f: 0.02, it: 'Come stai, campione? Parlare è meglio che stare zitti.', de: 'Wie geht es dir, Champion? Reden ist besser als schweigen.', es: '¿Cómo estás, campeón? Hablar es mejor que callar.' },
        { mark: 'arch', before: 22, it: 'Questo ponte di roccia è più stretto degli altri. Vai piano!', de: 'Diese Felsbrücke ist schmaler als die anderen. Fahr langsam!', es: 'Este puente de roca es más estrecho que los otros. ¡Ve despacio!' },
        { f: 0.5, it: 'Qui sotto è più bello che sopra, vero? Guarda i cristalli!', de: 'Hier unten ist es schöner als oben, oder? Schau dir die Kristalle an!', es: 'Aquí abajo es más bonito que arriba, ¿verdad? ¡Mira los cristales!' },
        { mark: 'sea', before: 24, it: 'Questo salto è più lungo dell\'ultimo. Usa il turbo!', de: 'Dieser Sprung ist weiter als der letzte. Nimm den Turbo!', es: 'Este salto es más largo que el último. ¡Usa el turbo!' },
        { f: 0.9, it: 'Sei stato più veloce della ruggine! Adesso scappa nelle catacombe.', de: 'Du warst schneller als der Rost! Jetzt läuft er in die Katakomben.', es: '¡Has sido más rápido que el óxido! Ahora escapa a las catacumbas.' }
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
        it: 'Nelle catacombe di Rabat hai sentito la voce di Mila, ma non era lei: era la ruggine, che ti voleva mandare in un buco. Adesso devi uscire. Accanto a te c\'è una galleria bassa che porta al mare. Passa tra le tombe, salta sopra i pozzi e fai attenzione ai ragni che cadono dal soffitto.',
        de: 'In den Katakomben von Rabat hast du die Stimme von Mila gehört, aber sie war es nicht: Es war der Rost, der dich in ein Loch schicken wollte. Jetzt musst du raus. Neben dir ist ein niedriger Gang, der zum Meer führt. Fahr zwischen den Gräbern durch, spring über die Schächte und pass auf die Spinnen auf, die von der Decke fallen.',
        es: 'En las catacumbas de Rabat has oído la voz de Mila, pero no era ella: era el óxido, que quería mandarte a un agujero. Ahora tienes que salir. A tu lado hay un pasillo bajo que lleva al mar. Pasa entre las tumbas, salta los pozos y ten cuidado con las arañas que caen del techo.'
      },
      recommended: { it: 'Freni forti e un\'arma che spara lontano, contro i ragni.', de: 'Starke Bremsen und eine Waffe, die weit schießt, gegen die Spinnen.', es: 'Frenos fuertes y un arma que dispare lejos, contra las arañas.' },
      radioSrc: [
        { f: 0.02, it: 'Se senti ancora la voce, non ascoltarla. Mila non è nelle catacombe.', de: 'Wenn du die Stimme wieder hörst, hör nicht hin. Mila ist nicht in den Katakomben.', es: 'Si oyes otra vez la voz, no la escuches. Mila no está en las catacumbas.' },
        { mark: 'tables', before: 20, it: 'A questi tavoli di pietra le famiglie mangiavano insieme, accanto alle tombe.', de: 'An diesen Steintischen haben die Familien zusammen neben den Gräbern gegessen.', es: 'En estas mesas de piedra las familias comían juntas, al lado de las tumbas.' },
        { f: 0.46, it: 'Attento, c\'è un ragno sul soffitto! Cade dove vedi il segno rosso.', de: 'Vorsicht, an der Decke ist eine Spinne! Sie fällt dorthin, wo du das rote Zeichen siehst.', es: '¡Cuidado, hay una araña en el techo! Cae donde ves la marca roja.' },
        { mark: 'cata', before: 22, it: 'Qui il soffitto è basso. Non saltare fino all\'uscita!', de: 'Hier ist die Decke niedrig. Spring nicht bis zum Ausgang!', es: 'Aquí el techo es bajo. ¡No saltes hasta la salida!' },
        { f: 0.9, it: 'Vedo la luce alla fine della galleria. Fra poco sei al mare!', de: 'Am Ende vom Gang ist schon Licht. Gleich bist du am Meer!', es: 'Al final del pasillo ya hay luz. ¡Enseguida estás en el mar!' }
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
        it: 'La Strega ti ha detto che domani pioverà ruggine in tutta Malta. La Regina della Ruggine vive sotto l\'isola, e solo l\'elefante di ferro sa dove. Lo troverai in fondo alla grotta di Għar Dalam. Passerai accanto a una finestra sul mare, salterai sopra i pozzi e poi scenderai molto in basso.',
        de: 'Die Sturmhexe hat dir gesagt, dass es morgen auf ganz Malta Rost regnen wird. Die Rostkönigin lebt unter der Insel, und nur der eiserne Elefant weiß, wo. Du wirst ihn ganz unten in der Höhle Għar Dalam finden. Du wirst an einem Fenster zum Meer vorbeikommen, über Schächte springen und dann tief hinunterfahren.',
        es: 'La Bruja te ha dicho que mañana va a llover óxido en toda Malta. La Reina del Óxido vive debajo de la isla, y solo el elefante de hierro sabe dónde. Lo vas a encontrar en el fondo de la cueva de Għar Dalam. Vas a pasar por una ventana al mar, vas a saltar unos pozos y luego vas a bajar mucho.'
      },
      recommended: { it: 'Il meglio che hai, perché questa grotta è molto lunga.', de: 'Das Beste, was du hast, weil diese Höhle sehr lang ist.', es: 'Lo mejor que tengas, porque esta cueva es muy larga.' },
      radioSrc: [
        { f: 0.02, it: 'La Strega ha sempre ragione con il tempo. Domani pioverà davvero ruggine.', de: 'Die Hexe hat beim Wetter immer recht. Morgen wird es wirklich Rost regnen.', es: 'La Bruja siempre tiene razón con el tiempo. Mañana va a llover óxido de verdad.' },
        { mark: 'window', before: 18, it: 'Fra poco vedrai il mare da una finestra nella roccia.', de: 'Gleich wirst du durch ein Fenster im Felsen das Meer sehen.', es: 'Enseguida vas a ver el mar por una ventana en la roca.' },
        { f: 0.45, it: 'Nonna stasera farà una torta. Te ne terrà due pezzi!', de: 'Nonna wird heute Abend einen Kuchen backen. Sie wird dir zwei Stücke aufheben!', es: 'Nonna va a hacer un pastel esta noche. ¡Te va a guardar dos trozos!' },
        { mark: 'deep', before: 20, it: 'Adesso scenderai per molto tempo. Frena un po\', se vai troppo veloce.', de: 'Jetzt wird es lange bergab gehen. Brems ein bisschen, wenn du zu schnell wirst.', es: 'Ahora vas a bajar mucho rato. Frena un poco si vas demasiado rápido.' },
        { f: 0.9, it: 'L\'elefante sarà enorme. Quando arriverai da lui, parla piano!', de: 'Der Elefant wird riesig sein. Wenn du bei ihm ankommst, sprich leise!', es: 'El elefante va a ser enorme. ¡Cuando llegues, habla bajito!' }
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
        it: 'In fondo a Għar Dalam dormiva l\'elefante di ferro, ma la voce di Nonna alla radio l\'ha svegliato. Solo lui conosce la strada per la Regina della Ruggine, quindi devi batterlo. Quando batte i piedi per terra, salta sopra l\'onda. Quando è stanco e si siede, colpiscilo.',
        de: 'Ganz unten in Għar Dalam schlief der eiserne Elefant, aber Nonnas Stimme im Funk hat ihn geweckt. Nur er kennt den Weg zur Rostkönigin, deshalb musst du ihn besiegen. Wenn er auf den Boden stampft, spring über die Welle. Wenn er müde ist und sich hinsetzt, triff ihn.',
        es: 'En el fondo de Għar Dalam dormía el elefante de hierro, pero la voz de Nonna en la radio lo ha despertado. Solo él conoce el camino a la Reina del Óxido, así que tienes que ganarle. Cuando golpee el suelo con las patas, salta la onda. Cuando esté cansado y se siente, dale.'
      },
      recommended: { it: 'Un\'armatura forte, il turbo e due pentole di stufato.', de: 'Eine starke Panzerung, der Turbo und zwei Töpfe Eintopf.', es: 'Una armadura fuerte, el turbo y dos ollas de estofado.' },
      radioSrc: [
        { f: 0.02, it: 'Senti come trema la terra? È l\'elefante. Resta calmo e vai avanti!', de: 'Spürst du, wie die Erde bebt? Das ist der Elefant. Bleib ruhig und fahr weiter!', es: '¿Notas cómo tiembla la tierra? Es el elefante. ¡Tranquilo, sigue adelante!' },
        { f: 0.3, it: 'Nonna chiede scusa: non sapeva che lì c\'è l\'eco.', de: 'Nonna entschuldigt sich: Sie wusste nicht, dass es dort ein Echo gibt.', es: 'Nonna pide perdón: no sabía que allí hay eco.' },
        { mark: 'arena0', before: 30, it: 'Mangia lo stufato adesso! Dopo salta sopra le onde.', de: 'Iss jetzt den Eintopf! Spring danach über die Wellen.', es: '¡Come ahora el estofado! Después salta las ondas.' },
        { mark: 'arena0', before: -8, it: 'Ecco l\'elefante! Aspetta che si sieda e poi colpiscilo!', de: 'Da ist der Elefant! Warte, bis er sich hinsetzt, und triff ihn dann!', es: '¡Ahí está el elefante! ¡Espera a que se siente y luego dale!' }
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
        it: 'L\'elefante ti ha mostrato la strada: la Regina della Ruggine vive sotto il tempio di Tarxien. Ti sei riposato un po\' e hai dato la buonanotte a Nonna. Adesso attraversa il tempio con le grandi spirali e poi scendi nella galleria. Non fermarti, perché la ruggine si muove.',
        de: 'Der Elefant hat dir den Weg gezeigt: Die Rostkönigin wohnt unter dem Tempel von Tarxien. Du hast dich ein bisschen ausgeruht und Nonna gute Nacht gesagt. Jetzt fährst du durch den Tempel mit den großen Spiralen und dann in den Tunnel hinunter. Bleib nicht stehen, denn der Rost bewegt sich.',
        es: 'El elefante te ha enseñado el camino: la Reina del Óxido vive debajo del templo de Tarxien. Has descansado un poco y le has dado las buenas noches a Nonna. Ahora cruza el templo con las grandes espirales y luego baja por el túnel. No te pares, porque el óxido se mueve.'
      },
      recommended: { it: 'La bici più forte che hai.', de: 'Dein stärkstes Fahrrad.', es: 'La bici más fuerte que tengas.' },
      radioSrc: [
        { f: 0.02, it: 'Buongiorno, campione! Ti sei riposato bene? Oggi scendiamo dalla Regina.', de: 'Guten Morgen, Champion! Hast du dich gut ausgeruht? Heute geht es runter zur Königin.', es: '¡Buenos días, campeón! ¿Has descansado bien? Hoy bajamos a ver a la Reina.' },
        { mark: 'temple', before: 18, it: 'Guarda le spirali sulle pietre! Hanno più di cinquemila anni.', de: 'Schau dir die Spiralen auf den Steinen an! Die sind über fünftausend Jahre alt.', es: '¡Mira las espirales en las piedras! Tienen más de cinco mil años.' },
        { f: 0.5, it: 'Nonna si è seduta accanto a me e ti ascolta. Dille ciao!', de: 'Nonna hat sich neben mich gesetzt und hört dir zu. Sag ihr Hallo!', es: 'Nonna se ha sentado a mi lado y te escucha. ¡Dile hola!' },
        { mark: 'down', before: 20, it: 'Da qui scendi verso l\'ipogeo. Non fermarti, la ruggine ti segue!', de: 'Ab hier geht es zum Hypogäum hinunter. Bleib nicht stehen, der Rost verfolgt dich!', es: 'Desde aquí bajas al hipogeo. ¡No te pares, el óxido te sigue!' },
        { f: 0.9, it: 'Quando ero piccolo, mi sono perso in questo tempio. Tu segui solo la strada!', de: 'Als Kind habe ich mich in diesem Tempel verlaufen. Folg du einfach dem Weg!', es: 'De pequeño me perdí en este templo. ¡Tú sigue solo el camino!' }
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
        it: 'L\'ipogeo è un tempio sotto terra che ha cinquemila anni. Il guardiano Francesco ti lascia passare, ma tu devi rispettare le sue regole: non toccare le spirali sui muri. La Regina della Ruggine è ancora più in basso. Attraversa la grande sala e scendi piano per le scale.',
        de: 'Das Hypogäum ist ein Tempel unter der Erde und fünftausend Jahre alt. Der Wächter Francesco lässt dich durch, aber du musst dich an seine Regeln halten: Fass die Spiralen an den Wänden nicht an. Die Rostkönigin ist noch weiter unten. Fahr durch die große Halle und dann langsam die Treppe hinunter.',
        es: 'El hipogeo es un templo bajo tierra y tiene cinco mil años. El guardián Francesco te deja pasar, pero tienes que respetar sus reglas: no toques las espirales de las paredes. La Reina del Óxido está todavía más abajo. Cruza la gran sala y baja despacio por la escalera.'
      },
      recommended: { it: 'Un\'armatura e un\'arma veloce contro la ruggine.', de: 'Eine Panzerung und eine schnelle Waffe gegen den Rost.', es: 'Una armadura y un arma rápida contra el óxido.' },
      radioSrc: [
        { f: 0.02, it: 'È importante che tu non tocchi i muri. Francesco è molto severo!', de: 'Es ist wichtig, dass du die Wände nicht berührst. Francesco ist sehr streng!', es: 'Es importante que no toques las paredes. ¡Francesco es muy estricto!' },
        { mark: 'hall', before: 20, it: 'Questa è la grande sala. Penso che le spirali rosse siano bellissime.', de: 'Das ist die große Halle. Ich finde die roten Spiralen wunderschön.', es: 'Esta es la gran sala. Las espirales rojas me parecen preciosas.' },
        { f: 0.48, it: 'Nonna spera che tu non abbia freddo laggiù.', de: 'Nonna hofft, dass dir da unten nicht kalt ist.', es: 'Nonna espera que no tengas frío ahí abajo.' },
        { mark: 'stairs', before: 18, it: 'Adesso arrivano le scale. È meglio che tu scenda piano.', de: 'Jetzt kommt die Treppe. Es ist besser, wenn du langsam hinunterfährst.', es: 'Ahora viene la escalera. Es mejor que bajes despacio.' },
        { f: 0.9, it: 'Fra poco arrivi nella sala dell\'oracolo. Se senti una voce, non fidarti!', de: 'Gleich kommst du in den Orakelraum. Wenn du eine Stimme hörst, trau ihr nicht!', es: 'Enseguida llegas a la sala del oráculo. Si oyes una voz, ¡no te fíes!' }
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
        it: 'Nella sala dell\'oracolo la ruggine ha parlato di nuovo con la voce di Mila. Tu le hai fatto una domanda sul gatto, e lei non sapeva la risposta. Adesso vorresti andare dalla Regina, ma la strada è ancora lunga. Passa davanti alla nicchia e poi scendi ancora.',
        de: 'Im Orakelraum hat der Rost wieder mit der Stimme von Mila gesprochen. Du hast nach eurer Katze gefragt, und die Stimme wusste die Antwort nicht. Jetzt möchtest du zur Königin, aber der Weg ist noch lang. Fahr an der Nische vorbei und dann weiter hinunter.',
        es: 'En la sala del oráculo el óxido ha hablado otra vez con la voz de Mila. Tú le has preguntado por vuestro gato, y no sabía la respuesta. Ahora te gustaría llegar hasta la Reina, pero el camino todavía es largo. Pasa por delante del nicho y luego sigue bajando.'
      },
      recommended: { it: 'Turbo e armatura, perché qui c\'è molta ruggine.', de: 'Turbo und Panzerung, weil es hier viel Rost gibt.', es: 'Turbo y armadura, porque aquí hay mucho óxido.' },
      radioSrc: [
        { f: 0.02, it: 'Hai paura del buio? Potresti cantare qualcosa. Io ti ascolto!', de: 'Hast du Angst im Dunkeln? Du könntest etwas singen. Ich höre dir zu!', es: '¿Te da miedo la oscuridad? Podrías cantar algo. ¡Yo te escucho!' },
        { mark: 'oracle', before: 20, it: 'Quella è la nicchia dell\'oracolo. Se parli lì, la voce diventa fortissima.', de: 'Das ist die Nische vom Orakel. Wenn man dort spricht, wird die Stimme ganz laut.', es: 'Ese es el nicho del oráculo. Si hablas ahí, la voz suena muy fuerte.' },
        { f: 0.46, it: 'Nonna vorrebbe vedere questo posto. Un giorno potremmo venirci insieme.', de: 'Nonna würde diesen Ort gern sehen. Eines Tages könnten wir zusammen herkommen.', es: 'A Nonna le gustaría ver este sitio. Un día podríamos venir juntos.' },
        { mark: 'deep', before: 20, it: 'Adesso scendi ancora. Al posto tuo andrei piano.', de: 'Jetzt geht es noch weiter hinunter. An deiner Stelle würde ich langsam fahren.', es: 'Ahora bajas todavía más. Yo en tu lugar iría despacio.' },
        { f: 0.9, it: 'Sei quasi all\'ultima porta. Vorresti fare una pausa? Io resto alla radio.', de: 'Du bist fast an der letzten Tür. Möchtest du eine Pause machen? Ich bleibe am Funkgerät.', es: 'Ya casi estás en la última puerta. ¿Te gustaría hacer una pausa? Yo sigo en la radio.' }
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
        it: 'Dietro l\'ultima porta dell\'ipogeo c\'è la Regina della Ruggine. Prima Ġużè ti ha raccontato un segreto: trent\'anni fa ha scritto una lettera d\'amore a Nonna, ma non gliel\'ha mai data. Domani vuole dargliela. Tu passa per la porta di pietra e scendi per la lunga scala.',
        de: 'Hinter der letzten Tür vom Hypogäum ist die Rostkönigin. Vorher hat dir Ġużè ein Geheimnis erzählt: Vor dreißig Jahren hat er Nonna einen Liebesbrief geschrieben, aber er hat ihn ihr nie gegeben. Morgen will er es tun. Fahr durch das Steintor und dann die lange Treppe hinunter.',
        es: 'Detrás de la última puerta del hipogeo está la Reina del Óxido. Antes Ġużè te ha contado un secreto: hace treinta años le escribió una carta de amor a Nonna, pero nunca se la dio. Mañana quiere dársela. Tú pasa por la puerta de piedra y baja por la larga escalera.'
      },
      recommended: { it: 'Tutto il meglio che hai, perché dopo arriva la Regina.', de: 'Das Beste, was du hast, denn danach kommt die Königin.', es: 'Todo lo mejor que tengas, porque después viene la Reina.' },
      radioSrc: [
        { f: 0.02, it: 'Non dire niente a Nonna della lettera. Gliela do io domani!', de: 'Sag Nonna nichts von dem Brief. Ich gebe ihn ihr morgen selbst!', es: 'No le digas nada a Nonna de la carta. ¡Se la doy yo mañana!' },
        { mark: 'gate', before: 20, it: 'Vedi la porta di pietra? L\'hanno fatta cinquemila anni fa, senza metallo.', de: 'Siehst du das Steintor? Das haben sie vor fünftausend Jahren gebaut, ohne Metall.', es: '¿Ves la puerta de piedra? La hicieron hace cinco mil años, sin metal.' },
        { f: 0.46, it: 'Nonna è qui e vuole la radio. Te la passo subito!', de: 'Nonna ist hier und will das Funkgerät. Ich gebe sie dir gleich!', es: 'Nonna está aquí y quiere la radio. ¡Te la paso enseguida!' },
        { mark: 'stair', before: 20, it: 'Questa è l\'ultima scala. Scendi piano, è molto ripida.', de: 'Das ist die letzte Treppe. Fahr langsam hinunter, sie ist sehr steil.', es: 'Esta es la última escalera. Baja despacio, es muy empinada.' },
        { f: 0.9, it: 'La Regina è vicina. Se hai bisogno di aiuto, chiamaci. Noi ti sentiamo!', de: 'Die Königin ist nah. Wenn du Hilfe brauchst, ruf uns. Wir hören dich!', es: 'La Reina está cerca. Si necesitas ayuda, llámanos. ¡Te oímos!' }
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
      name: { it: 'Il fondo dell\'Ipogeo – La Regina della Ruggine', de: 'Der Grund des Hypogäums – Die Rostkönigin', es: 'El fondo del hipogeo – La Reina del Óxido' },
      palette: pal(PAL_HYPO, { skyTop: '#0c0204', skyBottom: '#3a0e0a', sun: '#ff5a2a', far: '#40140e', mid: '#5e2014' }), seed: 45053, difficulty: 10, topic: 'sottoterra', grammar: 'congiuntivo', sea: null, chase: null, wind: UNDER_WIND,
      bossSrc: 'boss_regina',
      briefing: {
        it: 'La Regina della Ruggine mangia il cavo del telefono, perché è pieno di parole che nessuno ha il coraggio di dire. Le parole sincere invece le fanno male, e così hai trovato il suo punto debole. Adesso è arrabbiata e fa crollare tutto. Salta sopra le onde e colpiscila quando scende.',
        de: 'Die Rostkönigin frisst das Telefonkabel, weil es voller Worte ist, die sich niemand zu sagen traut. Ehrliche Worte tun ihr dagegen weh, und so hast du ihre Schwäche gefunden. Jetzt ist sie wütend und lässt alles einstürzen. Spring über die Wellen und triff sie, wenn sie herunterkommt.',
        es: 'La Reina del Óxido se come el cable del teléfono, porque está lleno de palabras que nadie se atreve a decir. Las palabras sinceras, en cambio, le hacen daño, y así has encontrado su punto débil. Ahora está enfadada y hace que todo se derrumbe. Salta las ondas y dale cuando baje.'
      },
      recommended: { it: 'La bici migliore, una buona arma e tutto lo stufato di Nonna.', de: 'Dein bestes Fahrrad, eine gute Waffe und Nonnas ganzer Eintopf.', es: 'Tu mejor bici, una buena arma y todo el estofado de Nonna.' },
      radioSrc: [
        { f: 0.02, it: 'Nonna e io siamo qui alla radio. Non sei solo, campione!', de: 'Nonna und ich sind hier am Funkgerät. Du bist nicht allein, Champion!', es: 'Nonna y yo estamos aquí en la radio. ¡No estás solo, campeón!' },
        { f: 0.3, it: 'Sei stato molto sincero con Mila. Penso che lei ti perdoni!', de: 'Das waren sehr ehrliche Worte an Mila. Ich glaube, sie verzeiht dir!', es: 'Has sido muy sincero con Mila. ¡Creo que te va a perdonar!' },
        { mark: 'arena0', before: 30, it: 'Mangia lo stufato, prima che la Regina ti attacchi!', de: 'Iss den Eintopf, bevor dich die Königin angreift!', es: '¡Come el estofado antes de que la Reina te ataque!' },
        { mark: 'arena0', before: -8, it: 'Ecco la Regina! Quando finisce di cantare, scende. Allora colpiscila!', de: 'Da ist die Königin! Wenn sie aufhört zu singen, kommt sie herunter. Dann triff sie!', es: '¡Ahí está la Reina! Cuando deja de cantar, baja. ¡Entonces dale!' }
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
        it: 'Quando la Regina della Ruggine è esplosa, sei volato in alto. Anche Valletta è in aria: l\'Ammiraglio l\'ha portata via con le catene della sua nave enorme. Il custode di Mdina è rimasto sveglio tutta la notte e forse ha visto qualcosa, quindi vai da lui. Qui pesi meno e salti più lontano, ma non cadere tra le isole.',
        de: 'Als die Rostkönigin explodiert ist, bist du hochgeflogen. Auch Valletta ist in der Luft: Der Admiral hat es mit den Ketten von seinem riesigen Schiff hochgezogen. Der Torwächter von Mdina war die ganze Nacht wach und hat vielleicht etwas gesehen, also fahr zu ihm. Hier wiegst du weniger und springst weiter, aber fall nicht zwischen die Inseln.',
        es: 'Cuando la Reina del Óxido ha explotado, has salido volando. Valletta también está en el aire: el Almirante se la ha llevado con las cadenas de su barco enorme. El guardián de Mdina ha estado despierto toda la noche y quizás ha visto algo, así que ve a verlo. Aquí pesas menos y saltas más lejos, pero no te caigas entre las islas.'
      },
      recommended: { it: 'Buoni freni e un motore forte per i salti lunghi.', de: 'Gute Bremsen und ein starker Motor für die weiten Sprünge.', es: 'Buenos frenos y un motor fuerte para los saltos largos.' },
      radioSrc: [
        { f: 0.02, it: 'Nonna ti ha visto in cielo e si è seduta subito. Tutto bene lassù?', de: 'Nonna hat dich am Himmel gesehen und musste sich gleich hinsetzen. Alles gut da oben?', es: 'Nonna te ha visto en el cielo y se ha sentado enseguida. ¿Todo bien ahí arriba?' },
        { mark: 'catene', before: 18, it: 'Questo ponte è fatto di catene e si muove un po\'. Vai dritto e non frenare!', de: 'Diese Brücke ist aus Ketten und wackelt ein bisschen. Fahr geradeaus und brems nicht!', es: 'Este puente es de cadenas y se mueve un poco. ¡Sigue recto y no frenes!' },
        { f: 0.42, it: 'Hai notato che lassù pesi di meno? Così salti molto più lontano.', de: 'Hast du gemerkt, dass du da oben weniger wiegst? So springst du viel weiter.', es: '¿Has notado que ahí arriba pesas menos? Así saltas mucho más lejos.' },
        { mark: 'ventola', before: 20, it: 'Vedi i grandi ventilatori? L\'aria ti spinge in alto, così arrivi dall\'altra parte.', de: 'Siehst du die großen Ventilatoren? Die Luft drückt dich hoch, so kommst du rüber.', es: '¿Ves los ventiladores grandes? El aire te empuja hacia arriba y así llegas al otro lado.' },
        { f: 0.9, it: 'Sei stato bravissimo! Vedo già le mura di Mdina davanti a te.', de: 'Das hast du toll gemacht! Ich sehe vor dir schon die Mauern von Mdina.', es: '¡Lo has hecho muy bien! Ya veo las murallas de Mdina delante de ti.' }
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
        it: 'Il custode ti ha raccontato che di notte dal cielo scendevano ganci enormi. Venivano dalle gru del porto e hanno portato in aria tutta Mdina. Un ragazzo che gioca sulle pietre volanti di Dwejra conosce la strada per le gru. Attraversa i vicoli da una porta all\'altra e fai attenzione agli scalini.',
        de: 'Der Torwächter hat dir erzählt, dass nachts riesige Haken vom Himmel kamen. Sie gehörten zu den Kränen am Hafen und haben ganz Mdina hochgezogen. Ein Junge, der auf den fliegenden Steinen von Dwejra spielt, kennt den Weg zu den Kränen. Fahr durch die Gassen von einem Tor zum anderen und pass auf die Stufen auf.',
        es: 'El guardián te ha contado que por la noche bajaban del cielo unos ganchos enormes. Eran de las grúas del puerto y subieron toda Mdina. Un chico que juega en las piedras voladoras de Dwejra conoce el camino a las grúas. Cruza las callejuelas de una puerta a la otra y ten cuidado con los escalones.'
      },
      recommended: { it: 'Sospensioni morbide, perché ci sono molti scalini.', de: 'Eine weiche Federung, weil es viele Stufen gibt.', es: 'Una suspensión blanda, porque hay muchos escalones.' },
      radioSrc: [
        { f: 0.02, it: 'Da bambino venivo qui ogni domenica. Allora però Mdina era ancora per terra!', de: 'Als Kind war ich jeden Sonntag hier. Damals stand Mdina aber noch auf der Erde!', es: 'De niño venía aquí todos los domingos. ¡Pero entonces Mdina todavía estaba en el suelo!' },
        { mark: 'porta', before: 16, it: 'Questa è la porta principale. Di notte la chiudevano sempre a chiave.', de: 'Das ist das Haupttor. Nachts haben sie es immer abgeschlossen.', es: 'Esta es la puerta principal. Por la noche siempre la cerraban con llave.' },
        { f: 0.45, it: 'Nonna chiede se hai mangiato. Prima parlava già di una zuppa!', de: 'Nonna fragt, ob du etwas gegessen hast. Vorhin sprach sie schon von einer Suppe!', es: 'Nonna pregunta si has comido. ¡Antes ya hablaba de una sopa!' },
        { mark: 'vicoli', before: 18, it: 'Qui i vicoli sono stretti e pieni di scalini. Vai piano!', de: 'Hier sind die Gassen eng und voller Stufen. Fahr langsam!', es: 'Aquí las callejuelas son estrechas y están llenas de escalones. ¡Ve despacio!' },
        { f: 0.9, it: 'Dopo la prossima porta sei fuori. Le pietre volanti sono lì vicino.', de: 'Nach dem nächsten Tor bist du draußen. Die fliegenden Steine sind ganz in der Nähe.', es: 'Después de la próxima puerta estás fuera. Las piedras voladoras están allí cerca.' }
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
      id: 'finestra_azzurra', place: 'Dwejra – nel cielo', mapPos: { x: 10, y: 58 }, theme: 'isole', sky: true, arca: 0.25, storm: false, gravity: 0.68, par: 60,
      name: { it: 'Dwejra – Le pietre della Finestra Azzurra', de: 'Dwejra – Die Steine des Azurfensters', es: 'Dwejra – Las piedras de la Ventana Azul' },
      palette: pal(PAL_ISOLE, { skyTop: '#2f6fc4', mid: '#c0a070', ground: '#c39a62', groundTop: '#f0d6a0' }), seed: 48081, difficulty: 10, topic: 'cielo', grammar: 'comparativi', sea: null, chase: null, wind: W(-1, 2, 6, 0.3),
      briefing: {
        it: 'Il ragazzo ha vinto la gara sulle pietre volanti, ma ti ha mostrato lo stesso la strada. Devi andare alla gru più alta del porto: il suo gancio è più grande di una chiesa. Le pietre erano una volta il grande arco di Dwejra. Sono più lontane l\'una dall\'altra delle isole di prima, quindi prendi velocità.',
        de: 'Der Junge hat das Rennen auf den fliegenden Steinen gewonnen, dir aber trotzdem den Weg gezeigt. Du musst zum höchsten Kran am Hafen: Sein Haken ist größer als eine Kirche. Die Steine waren früher der große Felsbogen von Dwejra. Sie liegen weiter auseinander als die Inseln vorher, also hol Schwung.',
        es: 'El chico ha ganado la carrera en las piedras voladoras, pero te ha enseñado el camino igualmente. Tienes que ir a la grúa más alta del puerto: su gancho es más grande que una iglesia. Las piedras eran antes el gran arco de Dwejra. Están más lejos unas de otras que las islas de antes, así que coge velocidad.'
      },
      recommended: { it: 'Un turbo forte, perché i salti sono più lunghi di prima.', de: 'Ein starker Turbo, weil die Sprünge weiter sind als vorher.', es: 'Un turbo fuerte, porque los saltos son más largos que antes.' },
      radioSrc: [
        { f: 0.02, it: 'Il ragazzo è più veloce di te? Non ti preoccupare, è anche più leggero!', de: 'Der Junge ist schneller als du? Mach dir nichts draus, er ist auch leichter!', es: '¿El chico es más rápido que tú? No te preocupes, ¡también es más ligero!' },
        { mark: 'arco', before: 18, it: 'L\'arco di Dwejra era alto quasi trenta metri. Era più bello di qualsiasi ponte!', de: 'Der Felsbogen von Dwejra war fast dreißig Meter hoch. Er war schöner als jede Brücke!', es: 'El arco de Dwejra medía casi treinta metros. ¡Era más bonito que cualquier puente!' },
        { f: 0.4, it: 'Qui il vento è più forte di prima. Tieni la bici dritta!', de: 'Hier ist der Wind stärker als vorher. Halt das Rad gerade!', es: 'Aquí el viento es más fuerte que antes. ¡Mantén la bici recta!' },
        { mark: 'scala', before: 16, it: 'Adesso le pietre sono più piccole. Accelera prima del bordo, non dopo!', de: 'Jetzt sind die Steine kleiner. Gib vor der Kante Gas, nicht danach!', es: 'Ahora las piedras son más pequeñas. ¡Acelera antes del borde, no después!' },
        { f: 0.9, it: 'Quella laggiù è la gru più alta del porto. Il gancio è davvero enorme!', de: 'Da drüben ist der höchste Kran vom Hafen. Der Haken ist wirklich riesig!', es: 'Aquella es la grúa más alta del puerto. ¡El gancho es realmente enorme!' }
      ],
      enemySrc: [E('aquilone', 0.1, 2, 14), E('gabbiano', 0.2, 3, 9), E('zeppelin', 0.3, 1, 10), E('paracadutista', 0.42, 2, 14), E('aquilone', 0.52, 3, 12), E('gabbiano', 0.6, 3, 9), E('zeppelin', 0.67, 2, 14), E('paracadutista', 0.74, 2, 14)],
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
          leap({ look: 'below', runup: 46, w: 42, v: 19, face: 18, out: 34 }),      // from the last stone of the arch to the quay
          run(10)
        ];
      }
    },
    {
      id: 'gru_del_porto', place: 'Grand Harbour – nel cielo', mapPos: { x: 24, y: 48 }, theme: 'isole', sky: true, arca: 0.3, storm: false, gravity: 0.68, par: 57,
      name: { it: 'Grand Harbour – Le gru volanti', de: 'Grand Harbour – Die fliegenden Kräne', es: 'Grand Harbour – Las grúas voladoras' },
      palette: pal(PAL_ISOLE, { skyBottom: '#f3d3a8', sun: '#ffd38a', far: '#a4a6b8', mid: '#9c8466' }), seed: 49091, difficulty: 10, topic: 'cielo', grammar: 'preposizioni', sea: null, chase: null, wind: W(-1, 2.5, 6, 0.3),
      briefing: {
        it: 'Nella cabina della gru hai trovato una foto: il gancio dell\'Ammiraglio ha tagliato il cavo della luce di Malta. Adesso vai dalla vedetta, perché da lassù si vede la strada per la nave. I moli del porto sono appesi alle catene. Se vedi un cerchio rosso sulla strada, non fermarti lì: un dirigibile lancia le sue bombe.',
        de: 'In der Kabine vom Kran hast du ein Foto gefunden: Der Haken vom Admiral hat das Stromkabel von Malta durchgeschnitten. Jetzt fährst du zum Ausguck, weil man von dort oben den Weg zum Schiff sieht. Die Kais vom Hafen hängen an Ketten. Wenn du auf der Straße einen roten Kreis siehst, bleib nicht darauf stehen: Ein Zeppelin wirft seine Bomben ab.',
        es: 'En la cabina de la grúa has encontrado una foto: el gancho del Almirante cortó el cable de la luz de Malta. Ahora vas al vigía, porque desde allí arriba se ve el camino al barco. Los muelles del puerto cuelgan de cadenas. Si ves un círculo rojo en la carretera, no te pares ahí: un dirigible lanza sus bombas.'
      },
      recommended: { it: 'Un\'arma che spara verso l\'alto, contro i dirigibili.', de: 'Eine Waffe, die nach oben schießt, gegen die Zeppeline.', es: 'Un arma que dispare hacia arriba, contra los dirigibles.' },
      radioSrc: [
        { f: 0.02, it: 'Mio zio lavorava su questa gru. A mezzogiorno mangiava sempre in cabina.', de: 'Mein Onkel hat auf diesem Kran gearbeitet. Mittags aß er immer in der Kabine.', es: 'Mi tío trabajaba en esta grúa. Al mediodía comía siempre en la cabina.' },
        { mark: 'banchina', before: 18, it: 'Il molo è appeso alle catene. Resta in mezzo alla strada!', de: 'Der Kai hängt an Ketten. Bleib in der Mitte der Straße!', es: 'El muelle cuelga de unas cadenas. ¡Quédate en medio de la carretera!' },
        { f: 0.4, it: 'Sopra di te c\'è un dirigibile! Allontanati dal cerchio rosso sulla strada.', de: 'Über dir ist ein Zeppelin! Fahr weg von dem roten Kreis auf der Straße.', es: '¡Encima de ti hay un dirigible! Aléjate del círculo rojo de la carretera.' },
        { mark: 'container', before: 16, it: 'Tra i container c\'è poco posto. Passa con calma!', de: 'Zwischen den Containern ist wenig Platz. Fahr ganz ruhig durch!', es: 'Entre los contenedores hay poco sitio. ¡Pasa con calma!' },
        { f: 0.9, it: 'In cima a quell\'albero di nave c\'è la vedetta. Lì devi andare!', de: 'Oben auf dem Schiffsmast da sitzt der Ausguck. Da musst du hin!', es: 'En lo alto de ese mástil está el vigía. ¡Allí tienes que ir!' }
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
        it: 'La vedetta dell\'Ammiraglio non dorme da tre giorni e deve dirgli tutto quello che vede. Per questo non ti lascia passare. Quando il suo cannocchiale brucia la strada, non fermarti, e salta sopra le ancore. Quando il cannocchiale si spegne e la vedetta scende, colpiscila.',
        de: 'Der Ausguck vom Admiral hat seit drei Tagen nicht geschlafen und muss alles melden, was er sieht. Deshalb lässt er dich nicht vorbei. Wenn sein Fernrohr die Straße verbrennt, bleib nicht stehen, und spring über die Anker. Wenn das Fernrohr ausgeht und der Ausguck herunterkommt, triff ihn.',
        es: 'El vigía del Almirante no duerme desde hace tres días y tiene que contarle todo lo que ve. Por eso no te deja pasar. Cuando su catalejo queme la carretera, no te pares, y salta por encima de las anclas. Cuando el catalejo se apague y el vigía baje, dale.'
      },
      recommended: { it: 'Armatura e velocità, perché non puoi fermarti a lungo.', de: 'Panzerung und Tempo, weil du nicht lange stehen bleiben kannst.', es: 'Armadura y velocidad, porque no puedes pararte mucho tiempo.' },
      radioSrc: [
        { f: 0.02, it: 'Resta calmo e guarda bene la strada. La vedetta ti ha già visto!', de: 'Bleib ruhig und schau genau auf die Straße. Der Ausguck hat dich schon gesehen!', es: 'Mantén la calma y mira bien la carretera. ¡El vigía ya te ha visto!' },
        { f: 0.32, it: 'Usa i ventilatori e salta lontano. Non guardare giù!', de: 'Nutz die Ventilatoren und spring weit. Schau nicht nach unten!', es: 'Usa los ventiladores y salta lejos. ¡No mires abajo!' },
        { mark: 'arena0', before: 30, it: 'Mangia lo stufato di Nonna e poi continua!', de: 'Iss Nonnas Eintopf und fahr dann weiter!', es: '¡Come el estofado de Nonna y luego sigue!' },
        { mark: 'arena0', before: -8, it: 'Ecco la vedetta! Aspetta che il cannocchiale si spenga e poi colpisci!', de: 'Da ist der Ausguck! Warte, bis das Fernrohr ausgeht, und schlag dann zu!', es: '¡Ahí está el vigía! ¡Espera a que se apague el catalejo y luego dale!' }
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
        it: 'La Strega ti aiuta, perché anche la sua casa è appesa alle catene dell\'Ammiraglio. Farà un temporale così buio che dalla nave nessuno ti vedrà. Dietro il temporale, al vecchio aeroporto, incontrerai la postina, che ha una lettera di Mila per te. Il vento cambierà spesso, e i fulmini cadranno dove la strada si illumina.',
        de: 'Die Sturmhexe hilft dir, weil auch ihr Haus an den Ketten vom Admiral hängt. Sie wird ein so dunkles Gewitter machen, dass dich vom Schiff aus niemand sehen wird. Hinter dem Gewitter, am alten Flugplatz, wirst du die Postbotin treffen, die einen Brief von Mila für dich hat. Der Wind wird oft drehen, und die Blitze werden dort einschlagen, wo die Straße aufleuchtet.',
        es: 'La Bruja te ayuda, porque su casa también cuelga de las cadenas del Almirante. Va a hacer una tormenta tan oscura que nadie te va a ver desde el barco. Detrás de la tormenta, en el viejo aeropuerto, vas a encontrar a la cartera, que tiene una carta de Mila para ti. El viento va a cambiar mucho, y los rayos van a caer donde se ilumine la carretera.'
      },
      recommended: { it: 'Una bici pesante e ruote buone contro il vento.', de: 'Ein schweres Rad und gute Reifen gegen den Wind.', es: 'Una bici pesada y buenas ruedas contra el viento.' },
      radioSrc: [
        { f: 0.02, it: 'Fra poco sarà tutto buio. Così l\'Ammiraglio non ti vedrà!', de: 'Gleich wird alles dunkel sein. So wird dich der Admiral nicht sehen!', es: 'Enseguida va a estar todo oscuro. ¡Así el Almirante no te va a ver!' },
        { mark: 'raffica', before: 16, it: 'Arriva il vento forte! Ti spingerà indietro, quindi non lasciare il gas.', de: 'Jetzt kommt starker Wind! Er wird dich zurückschieben, also bleib auf dem Gas.', es: '¡Viene un viento fuerte! Te va a empujar hacia atrás, así que no sueltes el gas.' },
        { f: 0.45, it: 'Ho chiuso tutte le finestre. Nonna farà una zuppa calda per te.', de: 'Ich habe alle Fenster zugemacht. Nonna wird dir eine warme Suppe kochen.', es: 'He cerrado todas las ventanas. Nonna te va a hacer una sopa caliente.' },
        { mark: 'ponte', before: 18, it: 'Il ponte si muove molto. Aspetta un attimo, il vento girerà!', de: 'Die Brücke wackelt stark. Warte kurz, der Wind wird gleich drehen!', es: 'El puente se mueve mucho. ¡Espera un momento, el viento va a cambiar!' },
        { f: 0.9, it: 'Dopo le nuvole vedrai il vecchio aeroporto. La postina ti aspetterà lì.', de: 'Nach den Wolken wirst du den alten Flugplatz sehen. Dort wird die Postbotin warten.', es: 'Después de las nubes vas a ver el viejo aeropuerto. Allí te va a esperar la cartera.' }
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
        it: 'Mila ti ha scritto: non è più arrabbiata e arriva a Malta con la nave. Adesso devi riportare giù l\'isola prima che lei arrivi! La pista del vecchio aeroporto è bagnata e si scivola, quindi non frenare all\'improvviso. Se un arpioniere dell\'Ammiraglio ti aggancia, però, frena forte: così la corda si rompe.',
        de: 'Mila hat dir geschrieben: Sie ist nicht mehr böse und kommt mit dem Schiff nach Malta. Jetzt musst du die Insel herunterholen, bevor sie ankommt! Die Piste vom alten Flugplatz ist nass und rutschig, also brems nicht plötzlich. Wenn dich aber ein Harpunier vom Admiral einhakt, brems kräftig: Dann reißt das Seil.',
        es: 'Mila te ha escrito: ya no está enfadada y viene a Malta en barco. ¡Ahora tienes que bajar la isla antes de que ella llegue! La pista del viejo aeropuerto está mojada y resbala, así que no frenes de golpe. Pero si un arponero del Almirante te engancha, frena fuerte: así se rompe la cuerda.'
      },
      recommended: { it: 'Ruote per la pioggia e freni forti.', de: 'Reifen für den Regen und starke Bremsen.', es: 'Ruedas para la lluvia y frenos fuertes.' },
      radioSrc: [
        { f: 0.02, it: 'Che bella notizia! Ci rallegriamo tutti con te.', de: 'Was für eine schöne Nachricht! Wir freuen uns alle mit dir.', es: '¡Qué buena noticia! Todos nos alegramos contigo.' },
        { mark: 'pista', before: 16, it: 'La pista è bagnata. Non ti fermare all\'improvviso, così non scivoli!', de: 'Die Piste ist nass. Brems nicht plötzlich, sonst rutschst du aus!', es: 'La pista está mojada. ¡No te pares de golpe, así no te resbalas!' },
        { f: 0.42, it: 'Ti ha agganciato un arpioniere? Frena forte, così la corda si rompe!', de: 'Hat dich ein Harpunier eingehakt? Brems kräftig, dann reißt das Seil!', es: '¿Te ha enganchado un arponero? ¡Frena fuerte, así se rompe la cuerda!' },
        { mark: 'hangar', before: 18, it: 'In questo vecchio hangar ti puoi riparare un attimo dalla pioggia.', de: 'In diesem alten Hangar kannst du dich kurz unterstellen.', es: 'En este viejo hangar te puedes proteger un momento de la lluvia.' },
        { f: 0.9, it: 'Ti sei bagnato? Vieni da me nell\'occhio del ciclone, lì c\'è il sole!', de: 'Bist du nass geworden? Komm zu mir ins Auge vom Sturm, da scheint die Sonne!', es: '¿Te has mojado? Ven conmigo al ojo de la tormenta, ¡allí hace sol!' }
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
        it: 'In mezzo alla tempesta c\'è un posto tranquillo, dove hai bevuto un tè con Ġużè. Ti ha detto che a Ħal Far c\'è un\'antenna: da lì potresti chiamare Mila. Per uscire devi attraversare di nuovo il vento. All\'inizio soffia contro di te, alla fine ti spinge in avanti.',
        de: 'Mitten im Sturm gibt es einen ruhigen Ort, wo du mit Ġużè Tee getrunken hast. Er hat dir gesagt, dass in Ħal Far eine Antenne steht: Von dort könntest du Mila anrufen. Um herauszukommen, musst du noch einmal durch den Wind. Am Anfang bläst er dir entgegen, am Ende schiebt er dich an.',
        es: 'En medio de la tormenta hay un sitio tranquilo, donde has tomado un té con Ġużè. Te ha dicho que en Ħal Far hay una antena: desde allí podrías llamar a Mila. Para salir tienes que cruzar otra vez el viento. Al principio sopla en contra, al final te empuja hacia delante.'
      },
      recommended: { it: 'Un motore forte contro il vento.', de: 'Ein starker Motor gegen den Wind.', es: 'Un motor fuerte contra el viento.' },
      radioSrc: [
        { f: 0.02, it: 'Grazie per la compagnia! Al posto tuo adesso andrei subito all\'antenna.', de: 'Danke für die nette Gesellschaft! An deiner Stelle würde ich jetzt gleich zur Antenne fahren.', es: '¡Gracias por la compañía! Yo en tu lugar iría ahora mismo a la antena.' },
        { mark: 'muro', before: 16, it: 'Qui il vento soffia contro di te. Dovresti dare tutto gas!', de: 'Hier bläst dir der Wind entgegen. Du solltest Vollgas geben!', es: 'Aquí el viento sopla en contra. ¡Deberías acelerar a fondo!' },
        { mark: 'occhio', before: 12, it: 'Senti che pace? Resterei qui tutto il giorno.', de: 'Merkst du, wie ruhig es hier ist? Ich würde den ganzen Tag bleiben.', es: '¿Notas qué tranquilidad? Me quedaría aquí todo el día.' },
        { f: 0.66, it: 'Vorrei davvero dare la lettera a Nonna. Tu che cosa faresti?', de: 'Ich möchte Nonna den Brief wirklich geben. Was würdest du tun?', es: 'De verdad me gustaría darle la carta a Nonna. ¿Tú qué harías?' },
        { f: 0.92, it: 'Adesso il vento ti spinge. Potresti andare un po\' più piano?', de: 'Jetzt schiebt dich der Wind an. Könntest du ein bisschen langsamer fahren?', es: 'Ahora el viento te empuja. ¿Podrías ir un poco más despacio?' }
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
        it: 'Con l\'antenna di Ħal Far hai parlato con Mila: è già sulla nave e arriva tra due giorni. Poi la linea è caduta. Adesso vai alla nave dell\'Ammiraglio, ma prima devi passare per gli hangar. Dentro è buio e ci sono gli arpionieri: se ti agganciano, frena.',
        de: 'Mit der Antenne von Ħal Far hast du mit Mila gesprochen: Sie ist schon auf dem Schiff und kommt in zwei Tagen an. Dann war die Verbindung weg. Jetzt fährst du zum Schiff vom Admiral, aber vorher musst du durch die Hangars. Drinnen ist es dunkel, und dort sind Harpuniere: Wenn sie dich einhaken, brems.',
        es: 'Con la antena de Ħal Far has hablado con Mila: ya está en el barco y llega dentro de dos días. Luego se ha cortado la línea. Ahora vas al barco del Almirante, pero antes tienes que pasar por los hangares. Dentro está oscuro y hay arponeros: si te enganchan, frena.'
      },
      recommended: { it: 'Un buon faro e un\'arma veloce per gli hangar.', de: 'Ein gutes Licht und eine schnelle Waffe für die Hangars.', es: 'Una buena luz y un arma rápida para los hangares.' },
      radioSrc: [
        { f: 0.02, it: 'Hai sentito la voce di Mila, che bello! L\'hai resa molto felice.', de: 'Du hast Mila gehört, wie schön! Du hast sie sehr glücklich gemacht.', es: '¡Has oído la voz de Mila, qué bien! La has hecho muy feliz.' },
        { mark: 'hangar1', before: 18, it: 'Ecco il primo hangar. È buio, quindi accendi il faro!', de: 'Da ist der erste Hangar. Es ist dunkel, also mach das Licht an!', es: 'Ahí está el primer hangar. Está oscuro, ¡así que enciende la luz!' },
        { f: 0.46, it: 'Nonna ha trovato una vecchia foto dell\'aeroporto. Te la mostra quando torni.', de: 'Nonna hat ein altes Foto vom Flugplatz gefunden. Sie zeigt es dir, wenn du zurück bist.', es: 'Nonna ha encontrado una foto vieja del aeropuerto. Te la enseña cuando vuelvas.' },
        { mark: 'hangar2', before: 18, it: 'Il secondo hangar è più lungo. Se vedi un arpioniere, colpiscilo da lontano!', de: 'Der zweite Hangar ist länger. Wenn du einen Harpunier siehst, triff ihn von Weitem!', es: 'El segundo hangar es más largo. Si ves un arponero, ¡dale desde lejos!' },
        { f: 0.9, it: 'Senti i motori? Sono i tre biplani. Li conosco, sono molto vecchi.', de: 'Hörst du die Motoren? Das sind die drei Doppeldecker. Ich kenne sie, sie sind sehr alt.', es: '¿Oyes los motores? Son los tres biplanos. Los conozco, son muy viejos.' }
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
        it: 'Nel 1940 tre vecchi biplani hanno difeso Malta con piloti molto coraggiosi. Adesso nei loro motori c\'è la ruggine della nave dell\'Ammiraglio, e li guida contro di te. Tu vuoi liberarli e farli tornare a casa. Allontanati dal segno rosso, perché lì cadono le bombe. Quando un aereo scende e si ferma, colpiscilo.',
        de: 'Im Jahr 1940 haben drei alte Doppeldecker mit sehr mutigen Piloten Malta verteidigt. Jetzt sitzt in ihren Motoren der Rost vom Schiff des Admirals und lenkt sie gegen dich. Du willst sie befreien und nach Hause schicken. Fahr weg vom roten Zeichen, weil dort die Bomben fallen. Wenn ein Flugzeug tief herunterkommt und stehen bleibt, triff es.',
        es: 'En 1940 tres viejos biplanos defendieron Malta con pilotos muy valientes. Ahora en sus motores está el óxido del barco del Almirante, y los dirige contra ti. Tú quieres liberarlos y mandarlos a casa. Aléjate de la marca roja, porque ahí caen las bombas. Cuando un avión baje y se pare, dale.'
      },
      recommended: { it: 'Velocità e un\'arma che spara verso l\'alto.', de: 'Tempo und eine Waffe, die nach oben schießt.', es: 'Velocidad y un arma que dispare hacia arriba.' },
      radioSrc: [
        { f: 0.02, it: 'Mio nonno li vedeva dal tetto. Con quegli aerei si sentiva più sicuro.', de: 'Mein Großvater sah sie vom Dach aus. Mit diesen Flugzeugen fühlte er sich sicherer.', es: 'Mi abuelo los veía desde el tejado. Con esos aviones se sentía más seguro.' },
        { f: 0.3, it: 'Nonna vuole che gli aerei tornino a casa. Spero che tu ci riesca!', de: 'Nonna will, dass die Flugzeuge nach Hause kommen. Ich hoffe, dass du es schaffst!', es: 'Nonna quiere que los aviones vuelvan a casa. ¡Espero que lo consigas!' },
        { mark: 'arena0', before: 30, it: 'Penso che ti serva energia. Mangia lo stufato, prima di combattere!', de: 'Ich glaube, du brauchst Energie. Iss den Eintopf, bevor du kämpfst!', es: 'Creo que necesitas energía. ¡Come el estofado antes de luchar!' },
        { mark: 'arena0', before: -8, it: 'Eccoli tutti e tre! Quando uno scende e si ferma, colpiscilo!', de: 'Da sind alle drei! Wenn einer herunterkommt und stehen bleibt, triff ihn!', es: '¡Ahí están los tres! Cuando uno baje y se pare, ¡dale!' }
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
        it: 'Sei sulla nave dell\'Ammiraglio. Lui colleziona isole, e Malta gli piace più di tutte, quindi non vuole restituirla. Adesso cerchi la sala macchine per fermare la nave. In alcuni punti del ponte pesi pochissimo, quindi vai piano. I paracadutisti atterrano dove vedi il segno rosso.',
        de: 'Du bist auf dem Schiff vom Admiral. Er sammelt Inseln, und Malta gefällt ihm am besten, deshalb will er es nicht zurückgeben. Jetzt suchst du den Maschinenraum, um das Schiff zu stoppen. An manchen Stellen auf dem Deck wiegst du fast nichts, also fahr dort langsam. Die Fallschirmjäger landen da, wo du das rote Zeichen siehst.',
        es: 'Estás en el barco del Almirante. Él colecciona islas, y Malta es la que más le gusta, así que no quiere devolverla. Ahora buscas la sala de máquinas para parar el barco. En algunos puntos de la cubierta casi no pesas nada, así que ve despacio. Los paracaidistas aterrizan donde ves la marca roja.'
      },
      recommended: { it: 'Un\'armatura, perché qui ti attaccano da tutte le parti.', de: 'Eine Panzerung, weil sie dich hier von allen Seiten angreifen.', es: 'Una armadura, porque aquí te atacan por todos lados.' },
      radioSrc: [
        { f: 0.02, it: 'Nonna dice: pulisci le scarpe, anche se la nave è dell\'Ammiraglio!', de: 'Nonna sagt: Putz dir die Schuhe ab, auch wenn das Schiff dem Admiral gehört!', es: 'Nonna dice: ¡límpiate los zapatos, aunque el barco sea del Almirante!' },
        { mark: 'antigrav', before: 16, it: 'Qui pesi pochissimo. Vai piano, così non voli via!', de: 'Hier wiegst du fast nichts. Fahr langsam, damit du nicht wegfliegst!', es: 'Aquí casi no pesas nada. ¡Ve despacio, así no sales volando!' },
        { f: 0.45, it: 'Arrivano i paracadutisti! Atterrano sul segno rosso, quindi aspetta un attimo.', de: 'Da kommen Fallschirmjäger! Sie landen auf dem roten Zeichen, also warte kurz.', es: '¡Vienen paracaidistas! Aterrizan en la marca roja, así que espera un momento.' },
        { mark: 'lamiere', before: 18, it: 'Il ponte è vecchio e fa molto rumore. Non ti preoccupare, tiene!', de: 'Das Deck ist alt und macht viel Lärm. Keine Sorge, es hält!', es: 'La cubierta es vieja y hace mucho ruido. ¡No te preocupes, aguanta!' },
        { f: 0.9, it: 'Dopo il ponte vengono le torri con i cannoni. La sala macchine è dietro.', de: 'Nach dem Deck kommen die Türme mit den Kanonen. Der Maschinenraum liegt dahinter.', es: 'Después de la cubierta vienen las torres con los cañones. La sala de máquinas está detrás.' }
      ],
      enemySrc: [E('paracadutista', 0.08, 2, 14), E('torretta', 0.18, 1, 10), E('zeppelin', 0.28, 1, 10), E('paracadutista', 0.38, 3, 12), E('arpionista', 0.5, 1, 10), E('torretta', 0.6, 1, 10), E('paracadutista', 0.7, 2, 14), E('zeppelin', 0.8, 1, 10), E('predone', 0.9, 3, 7)],
      deco: DECO_ARCA, decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Arca – Ponte di volo', 'Arche – Flugdeck', 'Arca – Cubierta de vuelo'), deco('propeller', 6),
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
        it: 'Hai detto di no all\'offerta dell\'Ammiraglio e vuoi spegnere i motori da solo. Per concentrarti hai spento la radio, ma Ġużè ha visto una cosa brutta: un cannone è puntato sul giardino di Nonna! La sala macchine è dietro le torri. Dove vedi un segno sulla strada cade una bomba, quindi cambia velocità.',
        de: 'Du hast das Angebot vom Admiral abgelehnt und willst die Motoren allein ausschalten. Um dich zu konzentrieren, hast du das Funkgerät ausgemacht, aber Ġużè hat etwas Schlimmes gesehen: Eine Kanone zielt auf Nonnas Garten! Der Maschinenraum liegt hinter den Türmen. Wo du auf der Straße ein Zeichen siehst, fällt eine Bombe, also ändere dein Tempo.',
        es: 'Has rechazado la oferta del Almirante y quieres apagar los motores tú solo. Para concentrarte has apagado la radio, pero Ġużè ha visto algo malo: ¡un cañón apunta al jardín de Nonna! La sala de máquinas está detrás de las torres. Donde ves una marca en la carretera cae una bomba, así que cambia de velocidad.'
      },
      recommended: { it: 'Un motore che accelera bene, per scappare dalle bombe.', de: 'Ein Motor, der schnell beschleunigt, um den Bomben zu entkommen.', es: 'Un motor que acelere bien, para escapar de las bombas.' },
      radioSrc: [
        { f: 0.02, it: 'Campione, mi senti? Accendi la radio, per favore!', de: 'Champion, hörst du mich? Mach bitte das Funkgerät an!', es: 'Campeón, ¿me oyes? ¡Enciende la radio, por favor!' },
        { mark: 'passerella', before: 18, it: 'La passerella è stretta. Spero che tu vada piano.', de: 'Der Steg ist schmal. Hoffentlich fährst du langsam.', es: 'La pasarela es estrecha. Espero que vayas despacio.' },
        { f: 0.45, it: 'Il cannone è puntato sul giardino! Nonna, vieni in casa, presto!', de: 'Die Kanone zielt auf den Garten! Nonna, komm ins Haus, schnell!', es: '¡El cañón apunta al jardín! ¡Nonna, entra en casa, rápido!' },
        { mark: 'antigrav', before: 16, it: 'Lì pesi di nuovo pochissimo. Campione, perché non rispondi?', de: 'Da wiegst du wieder fast nichts. Champion, warum antwortest du nicht?', es: 'Ahí otra vez casi no pesas nada. Campeón, ¿por qué no contestas?' },
        { f: 0.9, it: 'La sala macchine è davanti a te. Accendi la radio, è importante!', de: 'Der Maschinenraum ist direkt vor dir. Mach das Funkgerät an, es ist wichtig!', es: 'La sala de máquinas está delante de ti. ¡Enciende la radio, es importante!' }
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
        it: 'Il cannone ha distrutto il vecchio albero di Nonna mentre la tua radio era spenta. Tu le hai chiesto scusa e lei ti ha perdonato: la prossima volta chiederai aiuto. Adesso spegni i motori e poi incontri gli altri nell\'hangar. Dai tubi esce vapore caldo, e i ventilatori ti spingono verso l\'alto.',
        de: 'Die Kanone hat Nonnas alten Baum zerstört, während dein Funkgerät aus war. Du hast dich entschuldigt, und sie hat dir verziehen: Nächstes Mal bittest du um Hilfe. Jetzt schaltest du die Motoren aus, und dann triffst du die anderen im Hangar. Aus den Rohren kommt heißer Dampf, und die Ventilatoren drücken dich nach oben.',
        es: 'El cañón ha destruido el viejo árbol de Nonna mientras tu radio estaba apagada. Tú le has pedido perdón y ella te ha perdonado: la próxima vez vas a pedir ayuda. Ahora apagas los motores y luego te encuentras con los demás en el hangar. De los tubos sale vapor caliente, y los ventiladores te empujan hacia arriba.'
      },
      recommended: { it: 'Una batteria grande, perché la sala macchine è lunga.', de: 'Ein großer Akku, weil der Maschinenraum lang ist.', es: 'Una batería grande, porque la sala de máquinas es larga.' },
      radioSrc: [
        { f: 0.02, it: 'Eri molto silenzioso, eravamo preoccupati. Adesso ti sentiamo di nuovo bene!', de: 'Du warst so still, wir haben uns Sorgen gemacht. Jetzt hören wir dich wieder gut!', es: 'Estabas muy callado y nos preocupamos. ¡Ahora te oímos bien otra vez!' },
        { mark: 'tubi', before: 18, it: 'Attento al vapore! Esce dai tubi e poi si ferma: passa in quel momento.', de: 'Vorsicht, der Dampf! Er kommt aus den Rohren und hört dann auf: Fahr in dem Moment durch.', es: '¡Cuidado con el vapor! Sale de los tubos y luego para: pasa en ese momento.' },
        { mark: 'antigrav', before: 16, it: 'Qui pesi di nuovo poco. Da giovane lavoravo su una nave, ma quella non volava!', de: 'Hier wiegst du wieder wenig. Früher habe ich auf einem Schiff gearbeitet, aber das flog nicht!', es: 'Aquí otra vez pesas poco. De joven trabajaba en un barco, ¡pero no volaba!' },
        { f: 0.62, it: 'Nonna non è arrabbiata. Era solo triste per l\'albero.', de: 'Nonna ist nicht böse. Sie war nur traurig wegen dem Baum.', es: 'Nonna no está enfadada. Solo estaba triste por el árbol.' },
        { f: 0.9, it: 'Dopo i motori c\'è l\'hangar. Aspettaci lì, noi arriviamo!', de: 'Nach den Motoren kommt der Hangar. Warte dort, wir kommen!', es: 'Después de los motores está el hangar. ¡Espéranos allí, ya vamos!' }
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
        it: 'Gli amici sono arrivati con la mongolfiera della postina, e insieme avete aperto il grande portone. Da solo non ce l\'avresti mai fatta! In fondo agli hangar c\'è il cuore che tiene Malta in aria. Attraversa i due hangar, passa per i portoni e fai attenzione ai dirigibili.',
        de: 'Deine Freunde sind mit dem Ballon von der Postbotin gekommen, und zusammen habt ihr das große Tor geöffnet. Allein hättest du das nie geschafft! Hinter den Hangars ist das Herz, das Malta in der Luft hält. Fahr durch die beiden Hangars und die Tore und pass auf die Zeppeline auf.',
        es: 'Tus amigos han llegado en el globo de la cartera, y juntos habéis abierto el gran portón. ¡Tú solo no lo habrías conseguido nunca! Al fondo de los hangares está el corazón que mantiene Malta en el aire. Cruza los dos hangares, pasa por los portones y ten cuidado con los dirigibles.'
      },
      recommended: { it: 'Tutto il meglio che hai, perché dopo arriva l\'Ammiraglio.', de: 'Das Beste, was du hast, denn danach kommt der Admiral.', es: 'Todo lo mejor que tengas, porque después viene el Almirante.' },
      radioSrc: [
        { f: 0.02, it: 'Abbiamo aperto il portone tutti insieme! Adesso ti seguiamo con la mongolfiera.', de: 'Wir haben das Tor alle zusammen aufgemacht! Jetzt kommen wir im Ballon hinterher.', es: '¡Hemos abierto el portón todos juntos! Ahora te seguimos en el globo.' },
        { mark: 'hangar1', before: 18, it: 'Qui hanno costruito i dirigibili. Hai mai visto un hangar così grande?', de: 'Hier haben sie die Zeppeline gebaut. Hast du schon mal so einen großen Hangar gesehen?', es: 'Aquí han construido los dirigibles. ¿Has visto alguna vez un hangar tan grande?' },
        { f: 0.42, it: 'Ho trovato la panchina di Nonna! L\'Ammiraglio ha preso anche quella.', de: 'Ich habe Nonnas Bank gefunden! Die hat der Admiral auch mitgenommen.', es: '¡He encontrado el banco de Nonna! El Almirante también se lo ha llevado.' },
        { mark: 'antigrav', before: 16, it: 'Anche qui pesi pochissimo. Hai già imparato come si fa!', de: 'Auch hier wiegst du fast nichts. Du hast ja schon gelernt, wie das geht!', es: 'Aquí tampoco pesas casi nada. ¡Ya has aprendido cómo se hace!' },
        { f: 0.9, it: 'Siamo arrivati! Dietro quel portone c\'è il cuore della nave.', de: 'Wir sind da! Hinter diesem Tor ist das Herz vom Schiff.', es: '¡Hemos llegado! Detrás de ese portón está el corazón del barco.' }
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
        it: 'Il cuore della nave tiene Malta in aria, e tu vuoi fermarlo. L\'Ammiraglio non te lo permette, perché senza Malta sarebbe di nuovo solo. Nonna l\'ha già invitato a mangiare, ma lui prima vuole combattere. Quando la torre si blocca e il cuore lampeggia, colpiscilo.',
        de: 'Das Herz vom Schiff hält Malta in der Luft, und du willst es anhalten. Der Admiral lässt das nicht zu, weil er ohne Malta wieder allein wäre. Nonna hat ihn schon zum Essen eingeladen, aber er will vorher kämpfen. Wenn der Turm stehen bleibt und das Herz blinkt, triff es.',
        es: 'El corazón del barco mantiene Malta en el aire, y tú quieres pararlo. El Almirante no te lo permite, porque sin Malta estaría solo otra vez. Nonna ya lo ha invitado a comer, pero él antes quiere luchar. Cuando la torre se bloquee y el corazón parpadee, dale.'
      },
      recommended: { it: 'La bici migliore che hai e tutto lo stufato di Nonna.', de: 'Dein bestes Fahrrad und Nonnas ganzer Eintopf.', es: 'Tu mejor bici y todo el estofado de Nonna.' },
      radioSrc: [
        { f: 0.02, it: 'Siamo tutti con te, campione! Dopo torniamo a casa insieme.', de: 'Wir sind alle bei dir, Champion! Danach fahren wir zusammen nach Hause.', es: '¡Estamos todos contigo, campeón! Después volvemos a casa juntos.' },
        { f: 0.3, it: 'Nonna ha già messo un piatto per l\'Ammiraglio. Lei non resta arrabbiata a lungo.', de: 'Nonna hat schon einen Teller für den Admiral hingestellt. Sie ist nie lange böse.', es: 'Nonna ya ha puesto un plato para el Almirante. Ella no se enfada mucho tiempo.' },
        { mark: 'arena0', before: 30, it: 'Mangia lo stufato, poi comincia la battaglia!', de: 'Iss den Eintopf, dann fängt der Kampf an!', es: '¡Come el estofado, luego empieza la pelea!' },
        { mark: 'arena0', before: -8, it: 'Ecco l\'Ammiraglio! Quando la torre si blocca, colpisci il cuore!', de: 'Da ist der Admiral! Wenn der Turm stehen bleibt, triff das Herz!', es: '¡Ahí está el Almirante! Cuando la torre se bloquee, ¡dale al corazón!' }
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

  // ------------------------------------------------------------------ WORLD 4 "Malta nel Tempo" (Malta in time)
  // The Arca's Core cracks, every clock on Malta stops and the false church clock starts to tick: the Devil's
  // Watchmaker replays the ages of the island with wind-up toys. 15 levels (n 61..75) in 3 chapters, a boss on every
  // 5th, unlocked by cuore_arca: X 1565 (gravity 1, sea / chasms), XI the year 3000 (0.9 -> 0.86, void), XII inside
  // the clock (0.8 -> 0.72, void). New runtime objects: rt.hammers (clock hammers), rt.belts (moving ground),
  // rt.timeZones (slow / fast fields); see SEG.hammers / belt / timezone and validateTime.
  var PAL_ASSEDIO = { skyTop: '#5f4a3c', skyBottom: '#f0b878', sun: '#ffd692', far: '#a98a68', mid: '#a67c4c', ground: '#b48a52', groundTop: '#e2c188', rock: '#7d6140', sea: '#3f7186', cloud: '#e8cda6', cloudDark: '#8c6d52' };
  var DECO_ASSEDIO = [['palisade', 3], ['banner_plain', 2.2], ['torch', 2.4], ['cannonballs', 2], ['toy_key', 0.7], ['siege_tower', 0.5]];
  var SIEGE_WIND = W(-1, 2, 7, 0.3);
  var PAL_FUTURO = { skyTop: '#0a0826', skyBottom: '#5a2478', sun: '#ff7ad9', far: '#241c52', mid: '#33286e', ground: '#39405c', groundTop: '#8fa3c9', rock: '#262c44', sea: null, cloud: '#5b4a94', cloudDark: '#231b48' };
  var PAL_OROLOGIO = { skyTop: '#140d1c', skyBottom: '#6a4a2c', sun: '#ffd98a', far: '#3a2a2e', mid: '#5c422c', ground: '#5e4a34', groundTop: '#b48f56', rock: '#3c2e24', sea: null, cloud: '#8a6c4c', cloudDark: '#2e2228' };
  var NEON_WIND = W(-0.5, 1.5, 7, 0.3), CLOCK_WIND = W(-0.5, 2, 6, 0.4);
  var LIST4 = [
    // ================================================================ Capitolo X · Il Grande Assedio
    {
      id: 'sant_elmo_1565', place: "Forte Sant'Elmo – 1565", mapPos: { x: 12, y: 18 }, theme: 'assedio', sky: false, year: 1565, night: false, gravity: 1,
      name: { it: "Forte Sant'Elmo – Anno 1565", de: "Fort Sant'Elmo – Im Jahr 1565", es: 'Fuerte San Telmo – Año 1565' },
      palette: pal(PAL_ASSEDIO), seed: 61011, difficulty: 10, topic: 'epoche', grammar: 'passato_prossimo', sea: 4, chase: null, wind: SIEGE_WIND,
      briefing: {
        it: 'Tutti gli orologi di Malta si sono fermati, e anche la nave di Mila è ferma in mezzo al mare. Tu sei finito nell\'anno 1565, tra soldati di latta. Forse è stato l\'Orologiaio, che ha costruito tutto questo, quindi lo cerchi nel campo di Marsa. Dalle torri cadono dei pesi: quando vedi l\'ombra per terra, aspetta e poi passa.',
        de: 'Alle Uhren auf Malta sind stehen geblieben, und auch das Schiff von Mila steht mitten auf dem Meer. Du bist im Jahr 1565 gelandet, zwischen Soldaten aus Blech. Bestimmt war es der Uhrmacher, der das alles gebaut hat, also suchst du ihn im Lager von Marsa. Von den Türmen fallen Rammböcke: Wenn du den Schatten am Boden siehst, warte und fahr dann durch.',
        es: 'Todos los relojes de Malta se han parado, y el barco de Mila también está parado en medio del mar. Tú has llegado al año 1565, entre soldados de hojalata. Seguro que ha sido el Relojero, que ha construido todo esto, así que lo buscas en el campamento de Marsa. De las torres caen arietes: cuando veas la sombra en el suelo, espera y luego pasa.'
      },
      recommended: { it: 'Buoni freni e un motore che parte subito.', de: 'Gute Bremsen und ein Motor, der sofort anzieht.', es: 'Buenos frenos y un motor que arranque enseguida.' },
      radioSrc: [
        { f: 0.02, it: 'Sei davvero nel 1565? Qui è domenica, ma tutti gli orologi si sono fermati.', de: 'Bist du wirklich im Jahr 1565? Hier ist Sonntag, aber alle Uhren sind stehen geblieben.', es: '¿De verdad estás en 1565? Aquí es domingo, pero todos los relojes se han parado.' },
        { mark: 'arieti', before: 20, it: 'Vedi l\'ombra per terra? Aspetta che il peso cada e poi passa!', de: 'Siehst du den Schatten am Boden? Warte, bis der Rammbock fällt, und fahr dann durch!', es: '¿Ves la sombra en el suelo? ¡Espera a que caiga el ariete y luego pasa!' },
        { mark: 'porta', before: 16, it: 'Quella è la porta del forte. I soldati non hanno mai visto una bici!', de: 'Das ist das Tor vom Fort. Die Soldaten haben noch nie ein Fahrrad gesehen!', es: 'Esa es la puerta del fuerte. ¡Los soldados no han visto nunca una bici!' },
        { f: 0.62, it: 'I soldati hanno una chiave nella schiena. Qualcuno li ha caricati stamattina.', de: 'Die Soldaten haben einen Schlüssel im Rücken. Jemand hat sie heute Morgen aufgezogen.', es: 'Los soldados tienen una llave en la espalda. Alguien les ha dado cuerda esta mañana.' },
        { f: 0.9, it: 'Sei uscito dal forte! Adesso vai al campo di Marsa.', de: 'Du bist aus dem Fort raus! Fahr jetzt zum Lager in Marsa.', es: '¡Has salido del fuerte! Ahora ve al campamento de Marsa.' }
      ],
      enemySrc: [E('automa', 0.1, 2, 12), E('gabbiano', 0.2, 3, 9), E('bombarda', 0.32, 1, 10), E('automa', 0.46, 2, 12), E('bombarda', 0.6, 1, 10), E('cucu', 0.72, 1, 10), E('automa', 0.86, 3, 12)],
      deco: DECO_ASSEDIO, decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG("Forte Sant'Elmo – 1565", "Fort Sant'Elmo – 1565", 'Fuerte San Telmo – 1565'), deco('banner_plain', 6),
          hills(R(36, 42), 0.9, 2),
          run(14), teeth(4, 0.55, 2.2),
          run(16), SG('Attenzione: arieti!', 'Achtung: Rammböcke!', '¡Cuidado: arietes!'), mark('arieti'), hammers(2, { period: 3.6, gap: 22, dmg: 0.1 }),
          run(30), jump(26, 1, 1.4, { frac: 0.58, landLen: 14, landDrop: 1 }),
          run(20), bastion(5, { pad: 6 }), deco('torch', 4),
          run(18), drop(4, { landLen: 16, landDrop: 1.5 }),
          run(22), mark('porta'), deco('siege_tower', -4, 1.3), tunnel(22, 0, { clearance: 4.4, hill: 2, kind: 'wall', style: 'gate' }),
          run(22), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(1.8, 32),
          run(16), stairs(8, 0.24, 1.5),
          run(18), bridge(16, 0.6),
          run(14), pit(2),
          run(14), mega(26, 2.4, 2.4, 7),
          run(30)
        ];
      }
    },
    {
      id: 'accampamento_marsa', place: 'Marsa – 1565', mapPos: { x: 28, y: 28 }, theme: 'assedio', sky: false, year: 1565, night: false, gravity: 1,
      name: { it: "Marsa – L'accampamento a molla", de: 'Marsa – Das Aufzieh-Lager', es: 'Marsa – El campamento de cuerda' },
      palette: pal(PAL_ASSEDIO, { skyTop: '#6f6248', skyBottom: '#e6c892', ground: '#8e7046', groundTop: '#b99c66', mid: '#8f7a4c' }), seed: 62021, difficulty: 10, topic: 'epoche', grammar: 'imperfetto', sea: null, chase: null, wind: W(-2, 3.5, 6, 0.4),
      briefing: {
        it: 'Il sergente ti ha detto che i soldati sono i giocattoli dell\'Orologiaio. Lui abita in una torre al porto, dietro Birgu, quindi adesso vai lì. Nel campo c\'è molto fango: non fermarti, altrimenti resti bloccato. Nella nebbia blu i nemici si muovono piano, ma tu no.',
        de: 'Der Feldwebel hat dir gesagt, dass die Soldaten das Spielzeug vom Uhrmacher sind. Er wohnt in einem Turm am Hafen, hinter Birgu, also fährst du jetzt dorthin. Im Lager gibt es viel Schlamm: Halt nicht an, sonst bleibst du stecken. Im blauen Nebel bewegen sich die Gegner langsam, aber du nicht.',
        es: 'El sargento te ha dicho que los soldados son los juguetes del Relojero. Él vive en una torre en el puerto, detrás de Birgu, así que ahora vas allí. En el campamento hay mucho barro: no te pares, o te quedas atascado. En la niebla azul los enemigos se mueven despacio, pero tú no.'
      },
      recommended: { it: 'Ruote larghe o con le punte per il fango.', de: 'Breite Reifen oder Spikes für den Schlamm.', es: 'Ruedas anchas o con clavos para el barro.' },
      radioSrc: [
        { f: 0.02, it: 'Da bambino avevo anch\'io un soldato di latta. Lo caricavo ogni sera.', de: 'Als Kind hatte ich auch einen Soldaten aus Blech. Ich zog ihn jeden Abend auf.', es: 'De niño yo también tenía un soldado de hojalata. Le daba cuerda todas las noches.' },
        { mark: 'fango', before: 16, it: 'Attento al fango! Se ti fermi, resti bloccato.', de: 'Vorsicht, Schlamm! Wenn du anhältst, bleibst du stecken.', es: '¡Cuidado con el barro! Si te paras, te quedas atascado.' },
        { mark: 'lento', before: 18, it: 'Nella nebbia blu i nemici sono lenti. È il momento giusto per colpirli!', de: 'Im blauen Nebel sind die Gegner langsam. Das ist der richtige Moment, um sie zu treffen!', es: 'En la niebla azul los enemigos son lentos. ¡Es el momento de darles!' },
        { mark: 'chiave', before: 10, it: 'Hai visto quella chiave enorme? Con quella caricavano tutto il campo.', de: 'Hast du den riesigen Schlüssel gesehen? Damit zogen sie das ganze Lager auf.', es: '¿Has visto esa llave enorme? Con ella daban cuerda a todo el campamento.' },
        { f: 0.9, it: 'Fra poco sei a Birgu. Lì oggi combattono, quindi stai attento!', de: 'Gleich bist du in Birgu. Dort wird heute gekämpft, also pass auf!', es: 'Enseguida estás en Birgu. Hoy luchan allí, ¡así que ten cuidado!' }
      ],
      enemySrc: [E('automa', 0.08, 3, 11), E('bombarda', 0.2, 1, 10), E('automa', 0.32, 2, 12), E('gabbiano', 0.42, 3, 9), E('automa', 0.53, 4, 10), E('bombarda', 0.68, 2, 26), E('kamikaze', 0.78, 1, 10), E('automa', 0.88, 2, 12)],
      deco: [['palisade', 3.4], ['banner_plain', 3], ['torch', 2], ['cannonballs', 2.4], ['toy_key', 1.2], ['cart', 1]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG("Marsa – L'accampamento", 'Marsa – Das Feldlager', 'Marsa – El campamento'), deco('palisade', 6),
          hills(R(34, 40), 1.1, 3),
          run(12), mark('fango'), mud(26, 0.6), run(12), whoops(5, 0.4, 4.6),
          run(18), boulders(4, 0.6),
          run(16), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(1.7, 32),
          run(20), mark('lento'), timezone(0.5, [run(10), hills(44, 1, 3), run(10)]),
          run(18), rickety(16, 0.7),
          run(18), mark('chiave'), deco('toy_key', 6, 1.8), mud(22, 0.5),
          run(16), blocks(3, 0.7),
          run(18), jump(25, 1, 1.4, { frac: 0.6, landLen: 14, landDrop: 1 }),
          run(20), pit(3),
          run(18), halfpipe(3, 34),
          run(16), turbo(),
          run(18), teeth(3, 0.6, 2.6),
          run(30)
        ];
      }
    },
    {
      id: 'birgu_1565', place: 'Birgu – 1565', mapPos: { x: 46, y: 16 }, theme: 'assedio', sky: false, year: 1565, night: true, gravity: 1,
      name: { it: 'Birgu – Le mura in fiamme', de: 'Birgu – Die brennenden Mauern', es: 'Birgu – Las murallas en llamas' },
      palette: pal(PAL_ASSEDIO, { skyTop: '#22161c', skyBottom: '#c4532a', sun: '#ff9a52', far: '#5a3830', mid: '#6d4632', ground: '#8a6240', groundTop: '#c08f5c', rock: '#54392a', cloud: '#a8583a', cloudDark: '#3c2422' }), seed: 63031, difficulty: 10, topic: 'epoche', grammar: 'passato_prossimo', sea: null, chase: null, wind: SIEGE_WIND,
      briefing: {
        it: 'Una madre ti ha nascosto in casa sua e ti ha dato una zuppa. È vera, non di latta, e aspetta suo figlio: la nave è partita a mezzanotte senza di lui. Le hai promesso di cercarlo al porto. Le mura di Birgu bruciano, quindi salta sopra i buchi e passa sotto le torri quando i pesi sono in alto.',
        de: 'Eine Mutter hat dich in ihrem Haus versteckt und dir eine Suppe gegeben. Sie ist echt, nicht aus Blech, und wartet auf ihren Sohn: Das Schiff ist um Mitternacht ohne ihn abgefahren. Du hast ihr versprochen, ihn am Hafen zu suchen. Die Mauern von Birgu brennen, also spring über die Löcher und fahr unter den Türmen durch, wenn die Rammböcke oben sind.',
        es: 'Una madre te ha escondido en su casa y te ha dado una sopa. Es de verdad, no de hojalata, y espera a su hijo: el barco salió a medianoche sin él. Le has prometido buscarlo en el puerto. Las murallas de Birgu arden, así que salta los agujeros y pasa debajo de las torres cuando los arietes estén arriba.'
      },
      recommended: { it: 'Buone sospensioni per le mura e per l\'ultimo salto.', de: 'Eine gute Federung für die Mauern und den letzten Sprung.', es: 'Una buena suspensión para las murallas y el último salto.' },
      radioSrc: [
        { f: 0.02, it: 'Quella donna ti ha aiutato molto. Hai fatto bene a prometterle di cercare suo figlio.', de: 'Die Frau hat dir sehr geholfen. Gut, dass du versprochen hast, ihren Sohn zu suchen.', es: 'Esa mujer te ha ayudado mucho. Has hecho bien en prometerle buscar a su hijo.' },
        { mark: 'merli', before: 16, it: 'Sulle mura la strada va su e giù. Tieni la bici dritta!', de: 'Auf den Mauern geht es auf und ab. Halt das Rad gerade!', es: 'En las murallas el camino sube y baja. ¡Mantén la bici recta!' },
        { mark: 'torri', before: 20, it: 'Hai visto le tre torri? Aspetta davanti a ognuna, poi passa veloce.', de: 'Hast du die drei Türme gesehen? Warte vor jedem und fahr dann schnell durch.', es: '¿Has visto las tres torres? Espera delante de cada una y luego pasa rápido.' },
        { mark: 'salto', before: 18, it: 'Adesso c\'è un salto molto alto. In fondo il terreno è piano, non ti preoccupare.', de: 'Jetzt kommt ein sehr hoher Sprung. Unten ist der Boden eben, keine Sorge.', es: 'Ahora hay un salto muy alto. Abajo el suelo es llano, no te preocupes.' },
        { f: 0.92, it: 'Ce l\'hai fatta! Il porto è laggiù. Forse qualcuno ha visto il ragazzo.', de: 'Geschafft! Da unten ist der Hafen. Vielleicht hat dort jemand den Jungen gesehen.', es: '¡Lo has conseguido! El puerto está allí abajo. Quizás alguien ha visto al chico.' }
      ],
      enemySrc: [E('bombarda', 0.07, 1, 10), E('automa', 0.17, 3, 11), E('kamikaze', 0.28, 2, 14), E('bombarda', 0.4, 1, 10), E('automa', 0.52, 3, 11), E('cucu', 0.62, 2, 14), E('bombarda', 0.74, 1, 10), E('automa', 0.87, 3, 11)],
      deco: [['torch', 4], ['banner_plain', 2], ['cannonballs', 2], ['palisade', 1.6], ['siege_tower', 0.8]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(22), SG('Birgu – Vietato fumare', 'Birgu – Rauchen verboten', 'Birgu – Prohibido fumar'), deco('torch', 5),
          stairs(10, 0.26, 1.4),
          run(16), mark('merli'), teeth(6, 0.65, 2),
          run(18), jump(26, 1, 0.6, { frac: 0.6, landLen: 14, landDrop: 1 }),
          run(20), rockfall(28),
          run(18), mark('torri'), deco('siege_tower', 2, 1.5), hammers(3, { gap: 21, period: 3.2, phase: 0.1, dphase: 0.41, dmg: 0.12 }),
          run(30), drop(4.5, { landLen: 18, landDrop: 1.6 }),
          run(20), bastion(5.5, { pad: 7 }),
          run(20), pit(3),
          run(18), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(1.9, 33),
          run(16), stairs(9, 0.26, 1.3),
          run(16), teeth(4, 0.6, 2.4),
          run(20), mark('salto'), dive({ alpha: 30, maxTotal: 26 }),
          run(20), whoops(5, 0.45, 4.6),
          run(30)
        ];
      }
    },
    {
      id: 'catena_porto', place: 'Grand Harbour – 1565', mapPos: { x: 66, y: 28 }, theme: 'assedio', sky: false, year: 1565, night: false, gravity: 1,
      name: { it: 'La grande catena del porto', de: 'Die große Hafenkette', es: 'La gran cadena del puerto' },
      palette: pal(PAL_ASSEDIO, { skyTop: '#2f3a44', skyBottom: '#98a49c', sun: '#e6e2c2', far: '#68757a', mid: '#7d7359', ground: '#94794f', groundTop: '#c4a873', sea: '#24505f', cloud: '#a9b0aa', cloudDark: '#4a545a' }), seed: 64041, difficulty: 10, topic: 'epoche', grammar: 'imperfetto', sea: 3, chase: null, wind: W(-2.5, 5, 5, 0.4),
      briefing: {
        it: 'Adesso sai chi è l\'Orologiaio: è il ragazzo che arrivò tardi al porto e perse sua madre. Non sa che lei è tornata, e per questo fa ricominciare sempre la stessa notte. Devi andare subito alla sua torre. La strada passa sulla grande catena che chiudeva il porto, ed è bagnata. Quando il vento è forte, resta giù.',
        de: 'Jetzt weißt du, wer der Uhrmacher ist: Er ist der Junge, der zu spät zum Hafen kam und seine Mutter verlor. Er weiß nicht, dass sie zurückgekommen ist, und lässt deshalb immer wieder dieselbe Nacht anfangen. Du musst sofort zu seinem Turm. Der Weg führt über die große Kette, die den Hafen verschloss, und sie ist nass. Wenn der Wind stark ist, bleib unten.',
        es: 'Ahora sabes quién es el Relojero: es el chico que llegó tarde al puerto y perdió a su madre. No sabe que ella volvió, y por eso hace empezar siempre la misma noche. Tienes que ir enseguida a su torre. El camino pasa por la gran cadena que cerraba el puerto, y está mojada. Cuando el viento sea fuerte, no saltes.'
      },
      recommended: { it: 'Una bici pesante e ruote buone per la catena bagnata.', de: 'Ein schweres Rad und gute Reifen für die nasse Kette.', es: 'Una bici pesada y buenas ruedas para la cadena mojada.' },
      radioSrc: [
        { f: 0.02, it: 'Allora l\'Orologiaio era un bambino, quella notte. Era tutto solo al porto!', de: 'Der Uhrmacher war in der Nacht also noch ein Kind. Er war ganz allein am Hafen!', es: 'Entonces el Relojero era un niño aquella noche. ¡Estaba solo en el puerto!' },
        { mark: 'catena', before: 20, it: 'Questa catena chiudeva il porto. Le navi nemiche non potevano entrare.', de: 'Diese Kette verschloss den Hafen. Feindliche Schiffe konnten nicht hinein.', es: 'Esta cadena cerraba el puerto. Los barcos enemigos no podían entrar.' },
        { mark: 'raffica', before: 14, it: 'Arriva il vento forte. Non saltare finché non passa!', de: 'Jetzt kommt starker Wind. Spring nicht, bis er vorbei ist!', es: 'Viene un viento fuerte. ¡No saltes hasta que pase!' },
        { mark: 'secondo', before: 18, it: 'Il secondo pezzo è più lungo. Guarda la strada, non l\'acqua!', de: 'Das zweite Stück ist länger. Schau auf den Weg, nicht aufs Wasser!', es: 'El segundo tramo es más largo. ¡Mira el camino, no el agua!' },
        { f: 0.92, it: 'Vedi la torre alta sulla collina? Lì abita l\'Orologiaio.', de: 'Siehst du den hohen Turm auf dem Hügel? Da wohnt der Uhrmacher.', es: '¿Ves la torre alta en la colina? Allí vive el Relojero.' }
      ],
      enemySrc: [E('gabbiano', 0.07, 4, 8), E('zattera', 0.17, 1, 10), E('automa', 0.28, 2, 12), E('gabbiano', 0.38, 4, 8), E('bombarda', 0.5, 1, 10), E('arpione', 0.6, 1, 10), E('automa', 0.72, 3, 11), E('bombarda', 0.86, 1, 10)],
      deco: [['luzzu', 2], ['cannonballs', 1.6], ['banner_plain', 1.8], ['torch', 1.8], ['palisade', 1.4], ['chain_post', 2.5]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Porto chiuso – Usare la catena', 'Hafen gesperrt – Kette benutzen', 'Puerto cerrado – Usar la cadena'), deco('chain_post', 6, 1.4),
          hills(R(32, 38), 0.8, 2),
          run(16), mark('catena'), deco('chain_post', 1, 1.6), bridge(40, 1.8, { deck: 'chain' }), run(14),
          run(14), oil(16, 0.7),
          run(18), jump(25, 1, 1.2, { frac: 0.58, landLen: 14, landDrop: 1 }),
          run(20), mark('raffica'), gust(40, -5),
          run(16), bridge(18, 0, { deck: 'ferry', dy: 0.3 }), run(12), bridge(16, 0, { deck: 'ferry', dy: -0.3 }),
          run(18), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(1.8, 32), turbo(),
          run(18), rocks(24, 3, 0.55),
          run(18), mark('secondo'), deco('chain_post', 1, 1.6), bridge(52, 2.4, { deck: 'chain' }), run(16),
          gust(34, 4.5),
          run(18), hammers(2, { gap: 20, period: 3.4, phase: 0.2 }),
          run(28), mega(26, 2.4, 2, 7, { updraft: 3 }),
          run(30)
        ];
      }
    },
    {
      id: 'torre_assedio', place: "La torre d'assedio", mapPos: { x: 86, y: 18 }, theme: 'assedio', sky: false, year: 1565, night: true, gravity: 1,
      name: { it: "La torre d'assedio", de: 'Der Belagerungsturm', es: 'La torre de asedio' },
      palette: pal(PAL_ASSEDIO, { skyTop: '#2a1a1e', skyBottom: '#d9682e', sun: '#ffb060', far: '#66402f', mid: '#7a4e33', ground: '#90683f', groundTop: '#c89a60', rock: '#5a3e2b', cloud: '#b8683f', cloudDark: '#452a25' }), seed: 65051, difficulty: 10, topic: 'epoche', grammar: 'passato_prossimo', sea: null, chase: null, wind: SIEGE_WIND,
      bossSrc: 'boss_basilisco',
      briefing: {
        it: 'L\'Orologiaio non ti vuole ascoltare e ti ha mandato contro un drago di latta, il Basilisco. Il drago ha una chiave nella schiena, come un giocattolo. Se ti segue abbastanza a lungo, la molla finisce e lui si ferma. Evita il fuoco e poi colpisci la chiave.',
        de: 'Der Uhrmacher will dir nicht zuhören und hat einen Drachen aus Blech auf dich losgelassen, den Basilisken. Der Drache hat einen Schlüssel im Rücken, wie ein Spielzeug. Wenn er dir lange genug hinterherläuft, ist seine Feder leer, und er bleibt stehen. Weich dem Feuer aus und triff dann den Schlüssel.',
        es: 'El Relojero no te quiere escuchar y ha mandado contra ti un dragón de hojalata, el Basilisco. El dragón tiene una llave en la espalda, como un juguete. Si te sigue bastante tiempo, se le acaba la cuerda y se para. Esquiva el fuego y luego dale a la llave.'
      },
      recommended: { it: 'Una buona armatura e un\'arma forte.', de: 'Eine gute Panzerung und eine starke Waffe.', es: 'Una buena armadura y un arma fuerte.' },
      radioSrc: [
        { f: 0.02, it: 'Ho visto il drago con il cannocchiale. È proprio grande, ma è solo di latta!', de: 'Ich habe den Drachen durchs Fernrohr gesehen. Er ist groß, aber nur aus Blech!', es: 'He visto el dragón con el catalejo. Es muy grande, ¡pero solo es de hojalata!' },
        { mark: 'torre', before: 16, it: 'Questa è la torre. Sali fino in cima e poi salta giù!', de: 'Das ist der Turm. Fahr bis ganz nach oben und spring dann runter!', es: 'Esta es la torre. ¡Sube hasta arriba y luego salta!' },
        { mark: 'arena0', before: 30, it: 'Hai già mangiato oggi? Prendi lo stufato, poi arriva il drago!', de: 'Hast du heute schon gegessen? Nimm den Eintopf, gleich kommt der Drache!', es: '¿Ya has comido hoy? Coge el estofado, ¡que ahora viene el dragón!' },
        { mark: 'arena0', before: -8, it: 'Eccolo! Se si ferma, la molla è finita. Allora colpisci la chiave!', de: 'Da ist er! Wenn er stehen bleibt, ist die Feder leer. Dann triff den Schlüssel!', es: '¡Ahí está! Si se para, se le ha acabado la cuerda. ¡Entonces dale a la llave!' }
      ],
      enemySrc: [E('automa', 0.07, 3, 11), E('bombarda', 0.16, 1, 10), E('kamikaze', 0.25, 2, 14), E('automa', 0.35, 3, 11), E('cucu', 0.45, 2, 14), E('bombarda', 0.54, 1, 10), E('automa', 0.64, 3, 11)],
      deco: [['siege_tower', 1.4], ['torch', 3], ['palisade', 2.6], ['cannonballs', 2.4], ['banner_plain', 2], ['toy_key', 1]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG("Torre d'assedio – Solo personale", 'Belagerungsturm – Nur für Personal', 'Torre de asedio – Solo personal'),
          hills(R(28, 32), 0.9, 2),
          run(16), hammers(2, { gap: 20, period: 3, phase: 0.15, dmg: 0.13 }),
          run(20), mark('torre'), deco('siege_tower', 4, 2),
          stairs(9, 0.28, 1.3), run(16), stairs(9, 0.28, 1.3), run(12), climb(4, 20), run(12), stairs(8, 0.28, 1.3),
          run(18), teeth(3, 0.6, 2.4),
          run(18), dive({ alpha: 31, maxTotal: 24 }),
          run(20), pit(3),
          run(18), jump(26, 1, 1.4, { frac: 0.6, landLen: 14, landDrop: 1 }),
          run(20), turbo(),
          run(18), S('boss'),
          arena(200, 4)
        ];
      }
    },
    // ================================================================ Capitolo XI · Malta 3000
    {
      id: 'sliema_3000', place: 'Sliema – anno 3000', mapPos: { x: 14, y: 58 }, theme: 'futuro', sky: false, year: 3000, night: true, gravity: 0.9, weather: 'rain', weatherK: 0.7,
      name: { it: 'Sliema 3000 – Le luci al neon', de: 'Sliema 3000 – Die Neonlichter', es: 'Sliema 3000 – Las luces de neón' },
      palette: pal(PAL_FUTURO), seed: 66261, difficulty: 10, topic: 'epoche', grammar: 'futuro', sea: null, chase: null, wind: NEON_WIND,
      briefing: {
        it: 'Sei finito nell\'anno 3000. Nel museo di Sliema hai trovato la panchina di Nonna, e hai saputo che l\'Orologiaio abita a Gozo. La strada magnetica ti porterà da quella parte. Qui la strada si muove da sola: se le frecce vanno avanti sarai più veloce, se vanno indietro dovrai accelerare di più.',
        de: 'Du bist im Jahr 3000 gelandet. Im Museum von Sliema hast du Nonnas Bank gefunden und erfahren, dass der Uhrmacher auf Gozo wohnt. Die Magnetstraße wird dich in diese Richtung bringen. Hier bewegt sich die Straße von allein: Zeigen die Pfeile nach vorn, wirst du schneller sein, zeigen sie nach hinten, musst du mehr Gas geben.',
        es: 'Has llegado al año 3000. En el museo de Sliema has encontrado el banco de Nonna y has sabido que el Relojero vive en Gozo. La carretera magnética te va a llevar hacia allí. Aquí la carretera se mueve sola: si las flechas van hacia delante vas a ir más rápido, si van hacia atrás vas a tener que acelerar más.'
      },
      recommended: { it: 'Un motore forte per i nastri che vanno indietro.', de: 'Ein starker Motor für die Bänder, die rückwärts laufen.', es: 'Un motor fuerte para las cintas que van hacia atrás.' },
      radioSrc: [
        { f: 0.02, it: 'L\'anno 3000? Quando tornerai, mi racconterai tutto!', de: 'Das Jahr 3000? Wenn du zurückkommst, wirst du mir alles erzählen!', es: '¿El año 3000? ¡Cuando vuelvas me lo vas a contar todo!' },
        { mark: 'nastro', before: 20, it: 'Qui la strada si muove con te. Andrai più veloce senza fare niente!', de: 'Hier bewegt sich die Straße mit dir. Du wirst schneller, ohne etwas zu tun!', es: 'Aquí la carretera se mueve contigo. ¡Vas a ir más rápido sin hacer nada!' },
        { f: 0.4, it: 'Nonna chiede se nell\'anno 3000 la gente cucinerà ancora. Io spero di sì.', de: 'Nonna fragt, ob die Leute im Jahr 3000 noch kochen werden. Ich hoffe es.', es: 'Nonna pregunta si en el año 3000 la gente todavía va a cocinar. Espero que sí.' },
        { mark: 'contro', before: 20, it: 'Questo nastro va indietro. Dai gas, altrimenti non andrai avanti!', de: 'Dieses Band läuft rückwärts. Gib Gas, sonst kommst du nicht vorwärts!', es: 'Esta cinta va hacia atrás. ¡Acelera, o no vas a avanzar!' },
        { f: 0.9, it: 'Fra poco arriverai alla strada magnetica. Lì le macchine volano!', de: 'Gleich wirst du bei der Magnetstraße sein. Dort fliegen die Autos!', es: 'Enseguida vas a llegar a la carretera magnética. ¡Allí los coches vuelan!' }
      ],
      enemySrc: [E('drone', 0.1, 1, 12), E('robocameriere', 0.22, 1, 10), E('drone', 0.34, 2, 16), E('predone', 0.46, 3, 7), E('robocameriere', 0.58, 2, 12), E('drone', 0.72, 2, 16), E('robocameriere', 0.86, 1, 10)],
      deco: [['holo_palm', 4], ['neon_sign', 3.5], ['solar_tree', 1.2], ['data_pylon', 1], ['lamp', 0.8]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Benvenuti a Sliema 3000', 'Willkommen in Sliema 3000', 'Bienvenidos a Sliema 3000'), deco('holo_palm', 8),
          hills(R(48, 54), 0.9, 2),
          run(12), mark('nastro'), SG('Nastro mobile – Tenersi forte', 'Laufband – Gut festhalten', 'Cinta móvil – Agárrese bien'), belt(34, 4),
          run(12), whoops(5, 0.42, 4.4),
          run(10), jump(22, 0.9, 1.4, { frac: 0.6, landLen: 14, landDrop: 1, updraft: 4 }),
          run(12), stairs(8, 0.3, 1.5),
          run(22), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(1.8, 32),   // 22 m: a strong bike must stop pitching after the stairs
          run(12), mark('contro'), belt(30, -3),
          run(12), bridge(18, 0.7),
          run(10), stairs(8, -0.3, 1.5),
          run(12), blocks(3, 0.95),
          run(10), turbo(),
          run(12),
          mega(26, 2.4, 2, 8, { landDrop: 2, updraft: 4 }),
          run(32)
        ];
      }
    },
    {
      id: 'autostrada_magnetica', place: 'Birkirkara – anno 3000', mapPos: { x: 34, y: 46 }, theme: 'futuro', sky: false, year: 3000, night: true, gravity: 0.9, weather: 'clear',
      name: { it: "L'autostrada magnetica", de: 'Die Magnetautobahn', es: 'La autopista magnética' },
      palette: pal(PAL_FUTURO, { skyTop: '#060a24', skyBottom: '#1f5a86', sun: '#7af0ff', far: '#17274e', mid: '#20386a', groundTop: '#86c4dc' }), seed: 67271, difficulty: 10, topic: 'epoche', grammar: 'futuro', sea: null, chase: null, wind: W(0, 2, 6, 0.2),
      briefing: {
        it: 'Sulla strada magnetica hai visto la nave di Mila: secondo lo schermo arriverà dopodomani, ma lo dice da quasi mille anni. Finché il tempo è fermo, non arriverà mai. Nella serra laggiù c\'è ancora luce, e lì chiederai la strada per Gozo. Le piastre ti faranno volare in avanti; nella zona gialla i nemici saranno più veloci.',
        de: 'Auf der Magnetstraße hast du das Schiff von Mila gesehen: Laut Bildschirm kommt es übermorgen an, aber das steht da schon seit fast tausend Jahren. Solange die Zeit stillsteht, wird es nie ankommen. Im Gewächshaus da drüben brennt noch Licht, und dort wirst du nach dem Weg nach Gozo fragen. Die Platten werden dich nach vorn schleudern; in der gelben Zone werden die Gegner schneller sein.',
        es: 'En la carretera magnética has visto el barco de Mila: según la pantalla llega pasado mañana, pero lo dice desde hace casi mil años. Mientras el tiempo esté parado, no va a llegar nunca. En aquel invernadero todavía hay luz, y allí vas a preguntar el camino a Gozo. Las placas te van a lanzar hacia delante; en la zona amarilla los enemigos van a ser más rápidos.'
      },
      recommended: { it: 'Buoni freni, perché qui sarai molto veloce.', de: 'Gute Bremsen, weil du hier sehr schnell sein wirst.', es: 'Buenos frenos, porque aquí vas a ir muy rápido.' },
      radioSrc: [
        { f: 0.02, it: 'Mila arriverà, ne sono sicuro. Prima però troveremo l\'Orologiaio!', de: 'Mila wird ankommen, da bin ich sicher. Vorher werden wir aber den Uhrmacher finden!', es: 'Mila va a llegar, estoy seguro. ¡Pero antes vamos a encontrar al Relojero!' },
        { f: 0.24, it: 'Le piastre ti faranno volare in avanti. Tieniti forte!', de: 'Die Platten werden dich nach vorn schleudern. Halt dich gut fest!', es: 'Las placas te van a lanzar hacia delante. ¡Agárrate fuerte!' },
        { mark: 'veloce', before: 20, it: 'Nella zona gialla i nemici saranno più veloci. Attraversala in fretta!', de: 'In der gelben Zone werden die Gegner schneller sein. Fahr schnell durch!', es: 'En la zona amarilla los enemigos van a ser más rápidos. ¡Crúzala rápido!' },
        { f: 0.62, it: 'Quando sarà tutto finito, andremo al mare con Mila.', de: 'Wenn das alles vorbei ist, werden wir mit Mila ans Meer fahren.', es: 'Cuando todo termine, vamos a ir a la playa con Mila.' },
        { f: 0.9, it: 'Vedi la luce? Quella sarà la serra. Lì qualcuno ti aiuterà.', de: 'Siehst du das Licht? Das wird das Gewächshaus sein. Dort wird dir jemand helfen.', es: '¿Ves la luz? Ese va a ser el invernadero. Allí alguien te va a ayudar.' }
      ],
      enemySrc: [E('drone', 0.1, 2, 16), E('robocameriere', 0.2, 1, 10), E('zeppelin', 0.32, 1, 10), E('drone', 0.44, 2, 16), E('robocameriere', 0.56, 2, 12), E('drone', 0.65, 3, 14), E('arpionista', 0.72, 1, 10), E('drone', 0.76, 1, 12)],
      deco: [['data_pylon', 4], ['neon_sign', 2.5], ['solar_tree', 1], ['holo_palm', 0.8]], decoStep: 11,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Autostrada magnetica A1', 'Magnetautobahn A1', 'Autopista magnética A1'), deco('data_pylon', 6),
          run(16, 0.02), boostpad(6),
          run(10, 0.02), belt(46, 6),
          run(12), jump(24, 1, 1.4, { frac: 0.62, landLen: 16, landDrop: 1, updraft: 4 }),
          run(12), hills(R(44, 50), 1.3, 2),
          run(12), mark('veloce'), SG('Zona veloce – Il tempo corre', 'Schnelle Zone – Die Zeit rennt', 'Zona rápida – El tiempo corre'), timefield(52, 1.3, 2, 0.6),
          run(12), boostpad(6),
          run(12), jump(26, 1.1, 2, { frac: 0.64, landLen: 16, landDrop: 1, updraft: 5 }),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2.1, 34),
          run(12), belt(40, 5),
          run(12), bastion(4.8, { pad: 7 }),
          run(10), turbo(),
          run(14),
          leap({ look: 'far', runup: 46, w: 40, v: 21.4, face: 18, out: 34 }),       // the broken end of the motorway
          run(10)
        ];
      }
    },
    {
      id: 'serra_robot', place: 'Buskett – anno 3000', mapPos: { x: 50, y: 58 }, theme: 'futuro', sky: false, year: 3000, night: true, gravity: 0.88, weather: 'fog', weatherK: 0.55,
      name: { it: 'La serra dei robot', de: 'Das Gewächshaus der Roboter', es: 'El invernadero de los robots' },
      palette: pal(PAL_FUTURO, { skyTop: '#04161a', skyBottom: '#1f7a5c', sun: '#c8ff9a', far: '#103a38', mid: '#1a5648', ground: '#3b4a3a', groundTop: '#8fc27a', rock: '#25332a' }), seed: 68281, difficulty: 10, topic: 'epoche', grammar: 'condizionale', sea: null, chase: null, wind: NEON_WIND,
      briefing: {
        it: 'Il giardiniere ti ha regalato l\'ultimo seme dell\'albero di Nonna, così lei potrà piantarlo di nuovo. L\'isola laggiù è Gozo, e ci abita solo un vecchio orologiaio. Attraversa la serra: la terra è bagnata, quindi dai gas senza fermarti. Quando vedi l\'ombra di una pressa, aspetta il colpo e poi passa subito. Un ponte per Gozo non c\'è più: alla fine prendi la rincorsa e salta!',
        de: 'Der Gärtner hat dir den letzten Samen von Nonnas Baum geschenkt, damit sie ihn wieder einpflanzen kann. Die Insel da hinten ist Gozo, und dort wohnt nur noch ein alter Uhrmacher. Fahr durch das Gewächshaus: Die Erde ist nass, also gib gleichmäßig Gas und halt nicht an. Wenn du den Schatten von einer Presse siehst, warte den Schlag ab und fahr dann sofort durch. Eine Brücke nach Gozo gibt es nicht mehr: Nimm am Ende Anlauf und spring!',
        es: 'El jardinero te ha regalado la última semilla del árbol de Nonna, así ella podrá plantarlo otra vez. Aquella isla es Gozo, y allí solo vive un viejo relojero. Cruza el invernadero: la tierra está mojada, así que acelera sin pararte. Cuando veas la sombra de una prensa, espera el golpe y luego pasa enseguida. Ya no hay puente a Gozo: al final coge carrerilla y salta.'
      },
      recommended: { it: 'Ruote larghe per la terra bagnata e buoni freni per le presse.', de: 'Breite Reifen für die nasse Erde und gute Bremsen für die Pressen.', es: 'Ruedas anchas para la tierra mojada y buenos frenos para las prensas.' },
      radioSrc: [
        { f: 0.02, it: 'Un seme dell\'albero di Nonna! Vorrei vedere la sua faccia quando glielo dai.', de: 'Ein Samen von Nonnas Baum! Ich möchte ihr Gesicht sehen, wenn du ihn ihr gibst.', es: '¡Una semilla del árbol de Nonna! Me gustaría ver su cara cuando se la des.' },
        { mark: 'fango', before: 16, it: 'La terra è bagnata. Al posto tuo non mi fermerei qui.', de: 'Die Erde ist nass. An deiner Stelle würde ich hier nicht anhalten.', es: 'La tierra está mojada. Yo en tu lugar no me pararía aquí.' },
        { mark: 'presse', before: 14, it: 'Ecco le presse! Dovresti aspettare il colpo e poi passare subito.', de: 'Da sind die Pressen! Du solltest den Schlag abwarten und dann sofort durchfahren.', es: '¡Ahí están las prensas! Deberías esperar el golpe y luego pasar enseguida.' },
        { f: 0.62, it: 'Vorrei piantare anch\'io qualcosa. Potrei mettere dei pomodori davanti all\'officina!', de: 'Ich möchte auch etwas pflanzen. Ich könnte Tomaten vor die Werkstatt setzen!', es: 'A mí también me gustaría plantar algo. ¡Podría poner tomates delante del taller!' },
        { mark: 'vetro', before: -16, it: 'Quella grande cupola di vetro è Gozo. Non c\'è più nessun ponte, quindi dovresti prendere la rincorsa!', de: 'Die große Glaskuppel da ist Gozo. Es gibt keine Brücke mehr, also solltest du Anlauf nehmen!', es: 'Esa gran cúpula de cristal es Gozo. Ya no hay ningún puente, ¡así que deberías coger carrerilla!' }
      ],
      enemySrc: [E('robocameriere', 0.1, 2, 12), E('drone', 0.2, 1, 12), E('robocameriere', 0.28, 1, 10), E('buggy', 0.38, 1, 10), E('drone', 0.46, 2, 16), E('robocameriere', 0.54, 2, 12), E('predone', 0.6, 2, 8), E('drone', 0.65, 2, 16)],
      deco: [['hydroponic', 4.5], ['robot_arm', 2.5], ['holo_palm', 1], ['solar_tree', 1.5], ['data_pylon', 0.6]], decoStep: 8,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Serra 7 – Vietato assaggiare', 'Gewächshaus 7 – Probieren verboten', 'Invernadero 7 – Prohibido probar'), deco('hydroponic', 6),
          whoops(6, 0.45, 5),
          run(14), mark('fango'), mud(22, 0.6),
          run(12), jump(22, 0.9, 1.4, { frac: 0.6, landLen: 14, landDrop: 1, updraft: 4 }),
          run(16), mark('presse'), SG('Presse – Attenzione alla testa', 'Pressen – Kopf einziehen', 'Prensas – Cuidado con la cabeza'), hammers(2, { gap: 18, w: 3.4, h: 5, period: 3.4, phase: 0.1, dmg: 0.12 }),
          run(12), halfpipe(3, 34),
          run(12), belt(28, -3),
          run(12), boulders(4, 0.8),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(1.9, 33),
          run(14), hammers(3, { gap: 16, w: 3.2, h: 5, period: 3, phase: 0.35, dmg: 0.12 }),
          run(12), hills(R(34, 40), 1.1, 2),
          run(10), turbo(),
          run(12), mark('vetro'),
          leap({ sign: ['Ultima scogliera – Prendi la rincorsa', 'Letzte Klippe – Nimm Anlauf', 'Último acantilado – Coge carrerilla'] }),
          run(10)
        ];
      }
    },
    {
      id: 'gozo_cupola', place: 'Gozo – anno 3000', mapPos: { x: 68, y: 46 }, theme: 'futuro', sky: false, year: 3000, night: true, gravity: 0.86, weather: 'rain', weatherK: 0.4,
      name: { it: 'Gozo sotto la cupola', de: 'Gozo unter der Kuppel', es: 'Gozo bajo la cúpula' },
      palette: pal(PAL_FUTURO, { skyTop: '#120a30', skyBottom: '#a8486a', sun: '#ffc48a', far: '#3a2458', mid: '#5a3a6a', ground: '#6a5648', groundTop: '#d0a878', rock: '#463a38' }), seed: 69291, difficulty: 10, topic: 'epoche', grammar: 'futuro', sea: null, chase: null, wind: NEON_WIND,
      briefing: {
        it: 'L\'Orologiaio rivuole l\'ora che ha perso da bambino, quando la nave partì con sua madre. Finché non l\'avrà, il tempo resterà fermo. Non crede che sua madre sia tornata quella notte, ma ha perso una lettera con un indirizzo di Mosta: forse lì troverai una risposta. Sotto la cupola passerai tra i vecchi templi; dove il vetro è rotto peserai molto meno.',
        de: 'Der Uhrmacher will die Stunde zurück, die er als Kind verloren hat, als das Schiff mit seiner Mutter abfuhr. Solange er sie nicht hat, wird die Zeit stillstehen. Er glaubt nicht, dass seine Mutter in der Nacht zurückgekommen ist, aber er hat einen Brief mit einer Adresse in Mosta verloren: Vielleicht wirst du dort eine Antwort finden. Unter der Kuppel wirst du zwischen den alten Tempeln durchfahren; wo das Glas kaputt ist, wirst du viel weniger wiegen.',
        es: 'El Relojero quiere recuperar la hora que perdió de niño, cuando el barco se fue con su madre. Mientras no la tenga, el tiempo va a seguir parado. No cree que su madre volviera aquella noche, pero ha perdido una carta con una dirección de Mosta: quizás allí vas a encontrar una respuesta. Debajo de la cúpula vas a pasar entre los viejos templos; donde el cristal está roto vas a pesar mucho menos.'
      },
      recommended: { it: 'Sospensioni morbide per le pietre dei templi.', de: 'Eine weiche Federung für die Steine der Tempel.', es: 'Una suspensión blanda para las piedras de los templos.' },
      radioSrc: [
        { f: 0.02, it: 'Hai trovato una lettera? Quell\'indirizzo di Mosta ci aiuterà di sicuro!', de: 'Du hast einen Brief gefunden? Die Adresse in Mosta wird uns bestimmt helfen!', es: '¿Has encontrado una carta? ¡Esa dirección de Mosta seguro que nos va a ayudar!' },
        { mark: 'templi', before: 18, it: 'I templi di Gozo ci sono ancora! Resteranno in piedi per sempre.', de: 'Die Tempel von Gozo stehen ja noch! Sie werden ewig stehen bleiben.', es: '¡Los templos de Gozo todavía están! Van a seguir en pie para siempre.' },
        { mark: 'crepa', before: 16, it: 'Qui la cupola è rotta. Peserai di meno, quindi vai piano!', de: 'Hier ist die Kuppel kaputt. Du wirst weniger wiegen, also fahr langsam!', es: 'Aquí la cúpula está rota. Vas a pesar menos, ¡así que ve despacio!' },
        { f: 0.66, it: 'Hai rifiutato l\'orologio, bravo! A Mila chiederai scusa tu, senza trucchi.', de: 'Gut, dass du die Uhr nicht genommen hast! Du wirst dich selbst bei Mila entschuldigen.', es: '¡Muy bien, no has aceptado el reloj! Vas a pedirle perdón a Mila tú mismo.' },
        { f: 0.9, it: 'Sento un rumore di pentole. Fra poco arriverai in una cucina!', de: 'Ich höre Töpfe klappern. Gleich wirst du in einer Küche ankommen!', es: 'Oigo ruido de ollas. ¡Enseguida vas a llegar a una cocina!' }
      ],
      enemySrc: [E('drone', 0.1, 2, 16), E('robocameriere', 0.2, 1, 10), E('aquilone', 0.32, 2, 14), E('drone', 0.44, 2, 16), E('robocameriere', 0.56, 2, 12), E('catapulta', 0.68, 1, 10), E('drone', 0.8, 2, 16), E('robocameriere', 0.9, 2, 12)],
      deco: [['solar_tree', 2.5], ['neon_sign', 2], ['prickly_pear', 2], ['data_pylon', 1.2], ['holo_palm', 1], ['dolmen', 0.6]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Museo di Gozo – Non toccare l\'isola', 'Gozo-Museum – Insel nicht berühren', 'Museo de Gozo – No tocar la isla'),
          climb(4.5, 40), run(12, 0.04),
          mark('templi'), temple(4, 0.4, 3),
          run(12), drop(4.5, { landLen: 18, landDrop: 1.5, updraft: 4 }),
          run(14), mark('crepa'), SG('Crepa nella cupola', 'Riss in der Kuppel', 'Grieta en la cúpula'), lowg(48, 0.5, 5, 0.5),
          run(14), rickety(18, 0.9),
          run(12), rocks(22, 3, 0.55),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(12), bastion(5, { pad: 7 }),
          run(12), belt(30, 4),
          run(12), jump(26, 1.1, 2, { frac: 0.62, landLen: 16, landDrop: 1, updraft: 5 }),
          run(12), hills(R(34, 40), 1.4, 2),
          run(10), turbo(),
          run(12),
          mega(28, 2.8, 2.5, 9, { wMax: 28, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'cucina_3000', place: 'Mosta – anno 3000', mapPos: { x: 86, y: 54 }, theme: 'futuro', sky: false, year: 3000, night: true, gravity: 0.86, weather: 'clear',
      name: { it: 'La cucina del futuro', de: 'Die Küche der Zukunft', es: 'La cocina del futuro' },
      palette: pal(PAL_FUTURO, { skyTop: '#1a0820', skyBottom: '#b8385a', sun: '#ffd0a0', far: '#4a1c44', mid: '#6a2c50', ground: '#4c4658', groundTop: '#d8d2e4', rock: '#302c3c' }), seed: 70301, difficulty: 10, topic: 'epoche', grammar: 'condizionale', sea: null, chase: null, wind: W(0, 1, 7, 0.2),
      bossSrc: 'boss_nonna3000',
      briefing: {
        it: 'Nonna 3000 è un robot che l\'Orologiaio ha inventato per cucinare come sua madre. Lui è già passato dalla porta che porta nel tuo tempo, ma lei non ti lascia andare finché non hai mangiato tutto. Falle assaggiare lo stufato vero! Quando il forno si apre, allontanati, e poi colpiscila.',
        de: 'Nonna 3000 ist ein Roboter, den der Uhrmacher erfunden hat, damit er wie seine Mutter kocht. Er ist schon durch die Tür in deine Zeit gegangen, aber sie lässt dich nicht weg, bis du aufgegessen hast. Lass sie den echten Eintopf probieren! Wenn der Ofen aufgeht, fahr weg, und triff sie danach.',
        es: 'Nonna 3000 es un robot que el Relojero inventó para cocinar como su madre. Él ya ha pasado por la puerta que lleva a tu tiempo, pero ella no te deja ir hasta que te lo comas todo. ¡Dale a probar el estofado de verdad! Cuando se abra el horno, aléjate, y luego dale.'
      },
      recommended: { it: 'La tua arma migliore e una buona armatura.', de: 'Deine beste Waffe und eine gute Panzerung.', es: 'Tu mejor arma y una buena armadura.' },
      radioSrc: [
        { f: 0.02, it: 'Un robot che si chiama come Nonna! Puoi salutarla da parte sua?', de: 'Ein Roboter, der wie Nonna heißt! Kannst du sie von ihr grüßen?', es: '¡Un robot que se llama como Nonna! ¿Puedes saludarla de su parte?' },
        { mark: 'cinta', before: 18, it: 'Attento, sei su un nastro da cucina! Puoi andare un po\' più veloce?', de: 'Vorsicht, du bist auf einem Fließband! Kannst du ein bisschen schneller fahren?', es: '¡Cuidado, estás en una cinta de cocina! ¿Puedes ir un poco más rápido?' },
        { mark: 'arena0', before: 34, it: 'Ecco lo stufato vero! Puoi mangiarne un po\' anche tu.', de: 'Da ist der echte Eintopf! Du kannst auch selbst etwas davon essen.', es: '¡Ahí está el estofado de verdad! Tú también puedes comer un poco.' },
        { mark: 'arena0', before: -8, it: 'Ecco Nonna 3000! Se il forno si apre, allontanati subito!', de: 'Da ist Nonna 3000! Wenn der Ofen aufgeht, fahr sofort weg!', es: '¡Ahí está Nonna 3000! Si se abre el horno, ¡aléjate enseguida!' }
      ],
      enemySrc: [E('robocameriere', 0.08, 2, 12), E('drone', 0.18, 2, 16), E('robocameriere', 0.3, 2, 12), E('drone', 0.42, 1, 12), E('robocameriere', 0.54, 3, 10), E('drone', 0.66, 2, 16)],
      deco: [['robot_arm', 4], ['neon_sign', 2], ['hydroponic', 1.2], ['data_pylon', 1]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Cucina centrale – Solo robot', 'Zentralküche – Nur Roboter', 'Cocina central – Solo robots'), deco('robot_arm', 6),
          run(10), mark('cinta'), belt(40, 5),
          run(12), hammers(3, { gap: 16, w: 3.4, h: 5, period: 3, phase: 0.2, dmg: 0.13 }),
          run(12), oil(14, 0.7),
          run(12), jump(24, 1, 1.6, { frac: 0.6, landLen: 14, landDrop: 1, updraft: 5 }),
          run(12), blocks(3, 1),
          run(12), belt(28, -4),
          run(12), pit(3),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34), turbo(),
          run(12), stairs(7, R(0.28, 0.32), 1.5),
          run(12),
          mega(26, 2.6, 2.4, 8, { wMax: 23, landDrop: 2, updraft: 5 }),
          run(16), S('boss'),
          arena(200, 4)
        ];
      }
    },
    // ================================================================ Capitolo XII · L'Orologio del Diavolo
    {
      id: 'due_orologi', place: "Mosta – dentro l'orologio", mapPos: { x: 84, y: 72 }, theme: 'orologio', sky: false, year: 0, night: false, gravity: 0.8, weather: 'fog', weatherK: 0.45,
      name: { it: 'Mosta – I due orologi', de: 'Mosta – Die zwei Uhren', es: 'Mosta – Los dos relojes' },
      palette: pal(PAL_OROLOGIO), seed: 71311, difficulty: 10, topic: 'epoche', grammar: 'passato_prossimo', sea: null, chase: null, wind: CLOCK_WIND,
      briefing: {
        it: 'Sei di nuovo a casa, ma a Mosta tutto è fermo: si muove solo chi sente la radio di Ġużè. La chiesa ha due orologi, e uno dei due cammina ancora. Lì dentro c\'è di sicuro l\'Orologiaio! Nell\'aria blu i nemici si muovono piano, ma tu no. Quando senti i martelli delle campane, aspetta il colpo e poi passa.',
        de: 'Du bist wieder zu Hause, aber in Mosta steht alles still: Nur wer Ġużès Funk hört, kann sich bewegen. Die Kirche hat zwei Uhren, und eine davon läuft noch. Da drin ist bestimmt der Uhrmacher! In der blauen Luft bewegen sich die Gegner langsam, du aber nicht. Wenn du die Glockenhämmer hörst, warte den Schlag ab und fahr dann durch.',
        es: 'Estás otra vez en casa, pero en Mosta todo está parado: solo se mueve quien oye la radio de Ġużè. La iglesia tiene dos relojes, y uno de los dos todavía funciona. ¡Seguro que el Relojero está ahí dentro! En el aire azul los enemigos se mueven despacio, pero tú no. Cuando oigas los martillos de las campanas, espera el golpe y luego pasa.'
      },
      recommended: { it: 'Un\'arma veloce per i nemici nell\'aria blu.', de: 'Eine schnelle Waffe für die Gegner in der blauen Luft.', es: 'Un arma rápida para los enemigos en el aire azul.' },
      radioSrc: [
        { f: 0.02, it: 'Che ore sono da te? Il mio orologio non cammina ancora.', de: 'Wie spät ist es bei dir? Meine Uhr läuft noch nicht wieder.', es: '¿Qué hora es ahí? Mi reloj todavía no funciona.' },
        { mark: 'lento', before: 18, it: 'Nell\'aria blu i nemici sono lentissimi. Colpiscili adesso!', de: 'In der blauen Luft sind die Gegner ganz langsam. Triff sie jetzt!', es: 'En el aire azul los enemigos son lentísimos. ¡Dales ahora!' },
        { f: 0.46, it: 'Nonna ha già piantato il seme. Non si vede ancora niente, ma è felice.', de: 'Nonna hat den Samen schon eingepflanzt. Man sieht noch nichts, aber sie freut sich.', es: 'Nonna ya ha plantado la semilla. Todavía no se ve nada, pero está feliz.' },
        { mark: 'rintocco', before: 14, it: 'Attento ai martelli delle campane! Aspetta il colpo e poi passa.', de: 'Vorsicht, die Glockenhämmer! Warte den Schlag ab und fahr dann durch.', es: '¡Cuidado con los martillos de las campanas! Espera el golpe y luego pasa.' },
        { f: 0.9, it: 'Sento già gli ingranaggi. Ho chiamato gli amici, vengono ad aiutarti!', de: 'Ich höre schon die Zahnräder. Ich habe unsere Freunde gerufen, sie helfen dir!', es: 'Ya oigo los engranajes. He llamado a los amigos, ¡vienen a ayudarte!' }
      ],
      enemySrc: [E('cucu', 0.1, 1, 12), E('automa', 0.2, 2, 14), E('paradosso', 0.32, 1, 10), E('cucu', 0.44, 2, 16), E('automa', 0.56, 2, 14), E('bombarda', 0.68, 1, 10), E('cucu', 0.8, 2, 16), E('paradosso', 0.9, 1, 10)],
      deco: [['clock_post', 3], ['candle', 3], ['broken_dial', 1.6], ['church', 0.8], ['giant_gear', 1], ['pendulum', 1]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Ora vera a destra – Ora falsa a sinistra', 'Rechts die richtige – links die falsche Zeit', 'Hora verdadera a la derecha – falsa a la izquierda'), deco('clock_post', 6),
          stairs(9, 0.3, 1.5),
          run(12), hills(R(32, 38), 0.9, 2),
          run(14), mark('lento'), SG('Zona lenta – Il tempo dorme', 'Langsame Zone – Die Zeit schläft', 'Zona lenta – El tiempo duerme'), timefield(56, 0.5, 3, 0.7),
          run(12), jump(24, 1, 1.5, { frac: 0.6, landLen: 14, landDrop: 1, updraft: 4 }),
          run(12), bridge(20, 0.9),
          run(16), mark('rintocco'), hammers(2, { gap: 18, w: 3.2, h: 5.4, period: 3.6, phase: 0, dmg: 0.13 }),
          run(12), stairs(9, -0.3, 1.5),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(14), timefield(44, 0.5, 2, 0.6),
          run(12), bastion(4.8, { pad: 7 }),
          run(10), turbo(),
          run(12),
          mega(27, 2.6, 2.2, 8, { landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'sala_ingranaggi', place: "Nell'orologio – gli ingranaggi", mapPos: { x: 66, y: 84 }, theme: 'orologio', sky: false, year: 0, night: false, gravity: 0.8, weather: 'clear',
      name: { it: 'La sala degli ingranaggi', de: 'Der Saal der Zahnräder', es: 'La sala de los engranajes' },
      palette: pal(PAL_OROLOGIO, { skyTop: '#1c120e', skyBottom: '#8a5a24', sun: '#ffcf70', far: '#4a3018', mid: '#74502a', groundTop: '#d0a050' }), seed: 72321, difficulty: 10, topic: 'epoche', grammar: 'riflessivi', sea: null, chase: null, wind: CLOCK_WIND,
      briefing: {
        it: 'Il Re dei Rottami, il Cavaliere e il Capitano tengono fermi gli ingranaggi più grandi, così puoi passare. Ci riescono per dieci minuti, quindi sbrigati. L\'Orologiaio si trova in fondo, nel cuore dell\'orologio. Segui la sabbia, che scende fino lì. Fai attenzione ai martelli: aspetta il colpo e poi passa.',
        de: 'Der Schrottkönig, der Ritter und der Kapitän halten die größten Zahnräder fest, damit du durchkommst. Sie schaffen das zehn Minuten lang, also beeil dich. Der Uhrmacher befindet sich ganz unten, im Herzen der Uhr. Folg dem Sand, der bis dorthin läuft. Pass auf die Hämmer auf: Warte den Schlag ab und fahr dann durch.',
        es: 'El Rey de la Chatarra, el Caballero y el Capitán sujetan los engranajes más grandes, así puedes pasar. Aguantan diez minutos, así que date prisa. El Relojero está en el fondo, en el corazón del reloj. Sigue la arena, que baja hasta allí. Ten cuidado con los martillos: espera el golpe y luego pasa.'
      },
      recommended: { it: 'Un motore che accelera bene e buoni freni.', de: 'Ein Motor, der schnell beschleunigt, und gute Bremsen.', es: 'Un motor que acelere bien y buenos frenos.' },
      radioSrc: [
        { f: 0.02, it: 'Gli amici si sono svegliati subito. Tu sbrigati, hanno solo dieci minuti!', de: 'Unsere Freunde sind sofort aufgewacht. Beeil dich, sie haben nur zehn Minuten!', es: 'Los amigos se han despertado enseguida. Date prisa, ¡solo tienen diez minutos!' },
        { mark: 'denti', before: 18, it: 'Questo ingranaggio si muove con te, il prossimo contro di te. Dai gas!', de: 'Dieses Zahnrad dreht sich mit dir, das nächste gegen dich. Gib Gas!', es: 'Este engranaje se mueve contigo, el próximo en contra. ¡Acelera!' },
        { mark: 'martelli', before: 14, it: 'Arrivano tre martelli. Fermati prima di ognuno e poi passa!', de: 'Jetzt kommen drei Hämmer. Halt vor jedem an und fahr dann durch!', es: 'Vienen tres martillos. ¡Párate antes de cada uno y luego pasa!' },
        { f: 0.62, it: 'Il Re dei Rottami si lamenta, ma non molla!', de: 'Der Schrottkönig beschwert sich, aber er lässt nicht los!', es: 'El Rey de la Chatarra se queja, ¡pero no suelta!' },
        { f: 0.9, it: 'Vedi la sabbia? Seguila, scende fino al cuore dell\'orologio.', de: 'Siehst du den Sand? Folg ihm, er läuft bis zum Herzen der Uhr.', es: '¿Ves la arena? Síguela, baja hasta el corazón del reloj.' }
      ],
      enemySrc: [E('automa', 0.08, 2, 14), E('cucu', 0.18, 2, 16), E('bombarda', 0.3, 1, 10), E('automa', 0.42, 3, 12), E('drone', 0.54, 1, 12), E('paradosso', 0.64, 1, 10), E('cucu', 0.76, 2, 16), E('automa', 0.88, 2, 14)],
      deco: [['giant_gear', 5], ['pendulum', 2], ['clock_post', 1], ['candle', 1], ['broken_dial', 0.8]], decoStep: 8,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Sala degli ingranaggi – Non fermarsi', 'Zahnradsaal – Nicht anhalten', 'Sala de engranajes – No detenerse'), deco('giant_gear', 6),
          run(10), mark('denti'), belt(30, 5, { teeth: true }), run(14), belt(24, -4, { teeth: true }),
          run(12), teeth(5, 0.6, 2.4),
          run(12), jump(24, 1, 1.6, { frac: 0.6, landLen: 14, landDrop: 1, updraft: 5 }),
          run(16), mark('martelli'), hammers(3, { gap: 17, w: 3.2, h: 5.2, period: 3, phase: 0.15, dmg: 0.13 }),
          run(12), halfpipe(3.2, 36),
          run(12), stairs(8, 0.3, 1.4),
          run(12), belt(32, 5, { teeth: true }),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34),
          run(12), teeth(6, 0.7, 2.2),
          run(14), hammers(2, { gap: 15, w: 3.4, h: 5, period: 2.8, phase: 0.5, dmg: 0.13 }),
          run(12), stairs(8, -0.3, 1.4),
          run(10), turbo(),
          run(12),
          mega(27, 2.6, 2.2, 8, { landDrop: 2, updraft: 5 }),
          run(R(32, 36))
        ];
      }
    },
    {
      id: 'clessidra', place: "Nell'orologio – la sabbia", mapPos: { x: 48, y: 72 }, theme: 'orologio', sky: false, year: 0, night: false, gravity: 0.76, weather: 'dust', weatherK: 0.85,
      name: { it: 'Il deserto della clessidra', de: 'Die Wüste der Sanduhr', es: 'El desierto del reloj de arena' },
      palette: pal(PAL_OROLOGIO, { skyTop: '#5a3a2a', skyBottom: '#f0b060', sun: '#fff0c0', far: '#b07a48', mid: '#c89050', ground: '#c08a48', groundTop: '#f2cf88', rock: '#8a6236', cloud: '#e8c088', cloudDark: '#a87848' }), seed: 73331, difficulty: 10, topic: 'epoche', grammar: 'imperfetto', sea: null, chase: null, wind: W(-2.5, 4.5, 6, 0.4),
      briefing: {
        it: 'Sei in una clessidra enorme, dove ogni granello di sabbia è un\'ora che qualcuno ha perso. Hai trovato la tua: la sera del litigio con Mila. La porti con te, perché anche l\'Orologiaio cerca un\'ora. Attraversa le dune e prendi velocità in discesa. Dove la sabbia cade verso l\'alto pesi pochissimo.',
        de: 'Du bist in einer riesigen Sanduhr, in der jedes Sandkorn eine Stunde ist, die jemand verloren hat. Deine hast du gefunden: den Abend, an dem du mit Mila gestritten hast. Du nimmst sie mit, weil auch der Uhrmacher eine Stunde sucht. Fahr über die Dünen und hol bergab Schwung. Wo der Sand nach oben fällt, wiegst du fast nichts.',
        es: 'Estás en un reloj de arena enorme, donde cada grano es una hora que alguien ha perdido. Has encontrado la tuya: la noche de la pelea con Mila. Te la llevas, porque el Relojero también busca una hora. Cruza las dunas y coge velocidad en las bajadas. Donde la arena cae hacia arriba casi no pesas nada.'
      },
      recommended: { it: 'Una batteria grande e ruote larghe per la sabbia.', de: 'Ein großer Akku und breite Reifen für den Sand.', es: 'Una batería grande y ruedas anchas para la arena.' },
      radioSrc: [
        { f: 0.02, it: 'Ti sento molto piano, campione. Se la radio si spegne, tu vai avanti!', de: 'Ich höre dich nur ganz leise, Champion. Wenn der Funk ausfällt, fahr einfach weiter!', es: 'Te oigo muy bajito, campeón. Si se apaga la radio, ¡tú sigue adelante!' },
        { mark: 'dune', before: 14, it: 'Queste dune sono alte. Prendi velocità quando scendi!', de: 'Diese Dünen sind hoch. Hol Schwung, wenn es bergab geht!', es: 'Estas dunas son altas. ¡Coge velocidad cuando bajes!' },
        { mark: 'su', before: 16, it: 'Qui la sabbia cade verso l\'alto! Peserai pochissimo, quindi vai piano.', de: 'Hier fällt der Sand nach oben! Du wirst fast nichts wiegen, also fahr langsam.', es: '¡Aquí la arena cae hacia arriba! Casi no vas a pesar nada, así que ve despacio.' },
        { f: 0.64, it: 'Mila ti voleva dire ancora qualcosa, quella sera. Presto glielo potrai chiedere.', de: 'Mila wollte dir an dem Abend noch etwas sagen. Bald kannst du sie danach fragen.', es: 'Mila te quería decir algo más aquella noche. Pronto se lo vas a poder preguntar.' },
        { f: 0.9, it: 'Dopo la sabbia vedo una piccola luce. Vai da quella parte!', de: 'Hinter dem Sand sehe ich ein kleines Licht. Fahr in diese Richtung!', es: 'Detrás de la arena veo una luz pequeña. ¡Ve hacia allí!' }
      ],
      enemySrc: [E('aquilone', 0.08, 2, 14), E('automa', 0.2, 2, 14), E('paradosso', 0.32, 1, 10), E('cucu', 0.42, 2, 16), E('buggy', 0.54, 1, 10), E('automa', 0.66, 3, 12), E('cucu', 0.78, 2, 16), E('paradosso', 0.9, 1, 10)],
      deco: [['hourglass', 4], ['broken_dial', 2.5], ['skull_rock', 1.5], ['clock_post', 1], ['giant_gear', 0.6]], decoStep: 12,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Deserto della clessidra – 1 ora', 'Sanduhrwüste – 1 Stunde', 'Desierto del reloj de arena – 1 hora'), deco('hourglass', 8),
          run(10), mark('dune'), dunes(3, 2.4, 26),
          run(14), gust(26, -4),
          run(12), jump(22, 1, 1.8, { frac: 0.6, landLen: 16, landDrop: 1.4, updraft: 4 }),
          run(12), halfpipe(4, 44),
          run(14), mark('su'), SG('Qui la sabbia cade in su', 'Hier fällt der Sand nach oben', 'Aquí la arena cae hacia arriba'), lowg(52, 0.42, 5, 0.55),
          run(14), drop(5, { landLen: 20, landDrop: 1.6, updraft: 5 }),
          run(14), timefield(48, 0.5, 2, 1),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2.1, 34),
          run(12), scree(4, 34),
          run(12), dunes(2, 3, R(28, 30)),
          run(10), turbo(),
          run(12),
          mega(27, 2.8, 3, 8, { landDrop: 2.5, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'ora_zero', place: "Nell'orologio – fuori dal tempo", mapPos: { x: 30, y: 84 }, theme: 'orologio', sky: false, year: 0, night: true, gravity: 0.72, weather: 'snowash', weatherK: 0.7,
      name: { it: "L'ora che non esiste", de: 'Die Stunde, die es nicht gibt', es: 'La hora que no existe' },
      palette: pal(PAL_OROLOGIO, { skyTop: '#06060e', skyBottom: '#3a3f6a', sun: '#e8ecff', far: '#1a1c34', mid: '#2c3050', ground: '#4a4c62', groundTop: '#b8bcd8', rock: '#2c2e42', cloud: '#5a5e84', cloudDark: '#16182c' }), seed: 74341, difficulty: 10, topic: 'epoche', grammar: 'congiuntivo', sea: null, chase: null, wind: W(-1.5, 3, 5, 0.5),
      briefing: {
        it: 'Il bambino con la lanterna si chiama Ġan ed è l\'Orologiaio da piccolo. Aspetta la nave di sua madre, ma qui è sempre l\'una e non diventano mai le due. Gli hai promesso di far camminare di nuovo l\'orologio. Segui la sua luce. Prima il tempo corre, poi quasi si ferma, e un tuo sosia ti viene incontro.',
        de: 'Der Junge mit der Laterne heißt Ġan und ist der Uhrmacher als Kind. Er wartet auf das Schiff mit seiner Mutter, aber hier ist es immer ein Uhr und wird nie zwei. Du hast ihm versprochen, die Uhr wieder zum Laufen zu bringen. Folg seinem Licht. Erst rennt die Zeit, dann bleibt sie fast stehen, und dir kommt ein Doppelgänger entgegen.',
        es: 'El niño de la linterna se llama Ġan y es el Relojero de pequeño. Espera el barco de su madre, pero aquí siempre es la una y nunca llegan las dos. Le has prometido que el reloj va a funcionar otra vez. Sigue su luz. Primero el tiempo corre, luego casi se para, y un doble tuyo viene hacia ti.'
      },
      recommended: { it: 'Un turbo forte, perché qui ci sono molti buchi.', de: 'Ein starker Turbo, weil es hier viele Abgründe gibt.', es: 'Un turbo fuerte, porque aquí hay muchos huecos.' },
      radioSrc: [
        { f: 0.02, it: 'Campione, ti sento di nuovo! Il bambino è gentile, seguilo.', de: 'Champion, ich höre dich wieder! Der Junge ist nett, folg ihm.', es: '¡Campeón, te oigo otra vez! El niño es simpático, síguelo.' },
        { mark: 'corre', before: 18, it: 'Qui il tempo corre, quindi i nemici sono veloci. Aspetta: dopo diventano lenti!', de: 'Hier rennt die Zeit, also sind die Gegner schnell. Warte, danach werden sie langsam!', es: 'Aquí el tiempo corre, así que los enemigos son rápidos. Espera, ¡después son lentos!' },
        { f: 0.48, it: 'C\'è uno che ti somiglia molto! Non ti fidare, ti attacca.', de: 'Da ist jemand, der dir sehr ähnlich sieht! Trau ihm nicht, er greift dich an.', es: '¡Hay alguien que se parece mucho a ti! No te fíes, te ataca.' },
        { mark: 'panchina', before: 14, it: 'Quella è la panchina di Nonna! Le dico che l\'hai trovata.', de: 'Das ist ja Nonnas Bank! Ich sage ihr, dass du sie gefunden hast.', es: '¡Ese es el banco de Nonna! Le digo que lo has encontrado.' },
        { f: 0.9, it: 'Il cuore dell\'orologio è lì dietro. L\'Orologiaio ti aspetta!', de: 'Das Herz der Uhr ist gleich da hinten. Der Uhrmacher wartet auf dich!', es: 'El corazón del reloj está ahí detrás. ¡El Relojero te espera!' }
      ],
      enemySrc: [E('paradosso', 0.08, 1, 10), E('cucu', 0.18, 2, 16), E('automa', 0.3, 2, 14), E('drone', 0.4, 2, 16), E('paradosso', 0.52, 2, 14), E('bombarda', 0.64, 1, 10), E('cucu', 0.76, 3, 14), E('paradosso', 0.88, 2, 14)],
      deco: [['broken_dial', 3], ['clock_post', 1.5], ['neon_sign', 1.2], ['siege_tower', 0.7], ['holo_palm', 0.8], ['candle', 1.5], ['hourglass', 1], ['gardjola', 0.6]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Sliema? – Forse', 'Sliema? – Vielleicht', '¿Sliema? – Quizás'), deco('broken_dial', 6),
          hills(R(40, 46), 1.2, 2),
          run(12), rickety(20, 1),
          run(14), mark('corre'), timefield(36, 1.35, 2, 0.6), run(16), timefield(40, 0.45, 2, 0.6),
          run(14), jump(26, 1.1, 2, { frac: 0.6, landLen: 16, landDrop: 1, updraft: 5 }),
          run(14), lowg(44, 0.42, 4, 0.5),
          run(14), drop(4.5, { landLen: 18, landDrop: 1.4, updraft: 5 }),
          run(12), mark('panchina'), deco('lamp', 6), run(18, 0.03),
          hammers(3, { gap: 15, w: 3.4, h: 5.6, period: 2.8, phase: 0.4, dmg: 0.14 }),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2.2, 34),
          run(12), belt(28, -4),
          run(12), jump(26, 1.1, -1, { frac: 0.55, landLen: 16, updraft: 5 }),
          run(10), turbo(),
          run(14),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(32)
        ];
      }
    },
    {
      id: 'cuore_tempo', place: 'Il cuore del tempo', mapPos: { x: 13, y: 76 }, theme: 'orologio', sky: false, year: 0, night: false, gravity: 0.72, weather: 'snowash', weatherK: 1,
      name: { it: 'Il cuore del tempo', de: 'Das Herz der Zeit', es: 'El corazón del tiempo' },
      palette: pal(PAL_OROLOGIO, { skyTop: '#0e0614', skyBottom: '#a8602a', sun: '#ffe08a', far: '#48243a', mid: '#7a4430', ground: '#5a4038', groundTop: '#e0b060' }), seed: 75351, difficulty: 10, topic: 'epoche', grammar: 'condizionale', sea: null, chase: null, wind: CLOCK_WIND,
      bossSrc: 'boss_orologiaio',
      briefing: {
        it: 'Regali la tua ora all\'Orologiaio, così vedrà che sua madre è tornata a prenderlo. Però il suo orologio non gli obbedisce più e si ferma sempre all\'una. Devi farlo camminare di nuovo! Guarda le lancette: colpiscono dove indicano. Quando si bloccano, tocca a te.',
        de: 'Du schenkst dem Uhrmacher deine Stunde, damit er sieht, dass seine Mutter zurückgekommen ist. Seine Uhr gehorcht ihm aber nicht mehr und bleibt immer bei eins stehen. Du musst sie wieder zum Laufen bringen! Achte auf die Zeiger: Sie schlagen dort zu, wohin sie zeigen. Wenn sie feststecken, bist du dran.',
        es: 'Le regalas tu hora al Relojero, así va a ver que su madre volvió a buscarlo. Pero su reloj ya no le obedece y se para siempre en la una. ¡Tienes que hacerlo funcionar otra vez! Mira las agujas: golpean donde señalan. Cuando se bloqueen, te toca a ti.'
      },
      recommended: { it: 'La bici migliore che hai e tutto lo stufato di Nonna.', de: 'Dein bestes Fahrrad und Nonnas ganzer Eintopf.', es: 'Tu mejor bici y todo el estofado de Nonna.' },
      radioSrc: [
        { f: 0.02, who: 'tutti', it: 'Qui siamo tutti insieme alla radio. Vorremmo dirti grazie, campione!', de: 'Wir sitzen hier alle zusammen am Funkgerät. Wir möchten dir danken, Champion!', es: 'Aquí estamos todos juntos en la radio. ¡Nos gustaría darte las gracias, campeón!' },
        { f: 0.32, it: 'Nonna vorrebbe invitare a cena anche l\'Orologiaio. Il tavolo è già pronto!', de: 'Nonna möchte auch den Uhrmacher zum Essen einladen. Der Tisch ist schon gedeckt!', es: 'A Nonna le gustaría invitar a cenar también al Relojero. ¡La mesa ya está puesta!' },
        { mark: 'arena0', before: 34, it: 'Vorresti un po\' di stufato? Mangialo adesso, è ancora caldo!', de: 'Möchtest du etwas Eintopf? Iss ihn jetzt, er ist noch warm!', es: '¿Te gustaría un poco de estofado? ¡Cómelo ahora, todavía está caliente!' },
        { mark: 'arena0', before: -8, it: 'Guarda le lancette e allontanati! Quando si bloccano, colpisci.', de: 'Achte auf die Zeiger und fahr weg! Wenn sie feststecken, schlag zu.', es: '¡Mira las agujas y aléjate! Cuando se bloqueen, dale.' }
      ],
      enemySrc: [E('automa', 0.06, 2, 14), E('cucu', 0.15, 2, 16), E('paradosso', 0.25, 1, 10), E('bombarda', 0.35, 1, 10), E('cucu', 0.45, 2, 16), E('drone', 0.54, 2, 16), E('paradosso', 0.63, 2, 14)],
      deco: [['giant_gear', 2.5], ['pendulum', 2.5], ['candle', 2.5], ['clock_post', 1.5], ['hourglass', 1], ['broken_dial', 1]], decoStep: 9,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(24), SG('Il cuore del tempo – Ultima ora', 'Das Herz der Zeit – Letzte Stunde', 'El corazón del tiempo – Última hora'), deco('pendulum', 6),
          run(12), belt(30, 5, { teeth: true }),
          run(12), hammers(3, { gap: 16, w: 3.4, h: 5.6, period: 3, phase: 0.1, dmg: 0.14 }),
          run(12), jump(24, 1, 1.6, { frac: 0.6, landLen: 16, landDrop: 1, updraft: 5 }),
          run(14), timefield(44, 0.5, 2, 0.7),
          run(12), bridge(20, 1),
          run(12), teeth(5, 0.6, 2.4),
          run(12), SG('Area acrobazie', 'Stunt-Zone', 'Zona de acrobacias'), trick(2, 34), turbo(),
          run(14), lowg(R(38, 42), 0.45, 4, 0.5),
          run(14),
          mega(28, 3, 2.5, 9, { wMax: 30, landDrop: 2, updraft: 5 }),
          run(16), S('boss'),
          arena(200, 4)
        ];
      }
    }
  ];
  var CHAPTERS4 = [
    { id: 'assedio', n: 10, world: 4, name: { it: 'Il Grande Assedio', de: 'Die Große Belagerung', es: 'El Gran Asedio' }, levels: [] },
    { id: 'futuro', n: 11, world: 4, name: { it: 'Malta 3000', de: 'Malta 3000', es: 'Malta 3000' }, levels: [] },
    { id: 'orologio', n: 12, world: 4, name: { it: "L'Orologio del Diavolo", de: 'Die Uhr des Teufels', es: 'El Reloj del Diablo' }, levels: [] }
  ];
  LIST4.forEach(function (d, i) {
    var ch = CHAPTERS4[Math.min(CHAPTERS4.length - 1, Math.floor(i / 5))];
    d.n = LIST.length + LIST2.length + LIST3.length + i + 1; d.kind = 'level'; d.world = 4; d.chapter = ch.id; d.chapterIndex = ch.n - 1;
    ch.levels.push(d.id);
    BY_ID[d.id] = d;
    defineLazy(d);
  });

  // ------------------------------------------------------------------ the ride to the mechanic
  var OFFICINA = { name: { it: 'L\'Officina di Ġużè', de: 'Ġużès Werkstatt', es: 'El taller de Ġużè' }, place: 'Żebbuġ', mapPos: { x: 71, y: 71 } };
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
    { it: 'L\'officina di Ġużè è a Żebbuġ, in mezzo all\'isola. Lì puoi comprare pezzi nuovi e riparare la bici. Sulla strada ci sono i Corsari: se cadi, ti rubano una parte dei rottami.', de: 'Ġużès Werkstatt ist in Żebbuġ, mitten auf der Insel. Dort kannst du neue Teile kaufen und dein Rad reparieren. Auf der Straße sind Korsaren: Wenn du stürzt, klauen sie dir einen Teil vom Schrott.', es: 'El taller de Ġużè está en Żebbuġ, en medio de la isla. Allí puedes comprar piezas nuevas y reparar la bici. En la carretera hay corsarios: si te caes, te roban una parte de la chatarra.' },
    { it: 'Ġużè ripara motori, ruote e telai, ma devi portargli tu la bici. I Corsari sanno che hai dei rottami nello zaino e ti seguono fino a Żebbuġ.', de: 'Ġużè repariert Motoren, Räder und Rahmen, aber du musst ihm das Rad selbst bringen. Die Korsaren wissen, dass du Schrott im Rucksack hast, und verfolgen dich bis nach Żebbuġ.', es: 'Ġużè repara motores, ruedas y cuadros, pero tienes que llevarle tú la bici. Los corsarios saben que llevas chatarra en la mochila y te siguen hasta Żebbuġ.' },
    { it: 'La tua bici fa un rumore strano? Allora portala da Ġużè, a Żebbuġ. Anche i Corsari usano questa strada, quindi non fermarti prima dell\'officina.', de: 'Macht dein Rad ein komisches Geräusch? Dann bring es zu Ġużè nach Żebbuġ. Auch die Korsaren benutzen diese Straße, also halt vor der Werkstatt nicht an.', es: '¿Tu bici hace un ruido raro? Entonces llévasela a Ġużè, a Żebbuġ. Los corsarios también usan esta carretera, así que no te pares antes del taller.' }
  ];
  var TRIP_RADIO = [
    [
      { it: 'Vai da Ġużè? Salutalo da parte mia!', de: 'Du fährst zu Ġużè? Grüß ihn von mir!', es: '¿Vas a ver a Ġużè? ¡Salúdalo de mi parte!' },
      { it: 'I Corsari ti seguono! Non fermarti.', de: 'Die Korsaren sind hinter dir her! Halt nicht an.', es: '¡Los corsarios te siguen! No te pares.' },
      { it: 'Tieni bene lo zaino, dentro ci sono i rottami!', de: 'Pass gut auf den Rucksack auf, da ist dein Schrott drin!', es: '¡Cuida bien la mochila, dentro está la chatarra!' }
    ],
    [
      { it: 'Qui Ġużè! Sento il tuo motore, ha bisogno di olio.', de: 'Hier Ġużè! Ich höre deinen Motor, der braucht Öl.', es: '¡Aquí Ġużè! Oigo tu motor, necesita aceite.' },
      { it: 'C\'è un Corsaro dietro di te! Accelera!', de: 'Da ist ein Korsar hinter dir! Gib Gas!', es: '¡Tienes un corsario detrás! ¡Acelera!' },
      { it: 'Qui Ġużè! Ho appena fatto il caffè, ti aspetto.', de: 'Hier Ġużè! Ich habe gerade Kaffee gemacht und warte auf dich.', es: '¡Aquí Ġużè! Acabo de hacer café, te espero.' }
    ],
    [
      { it: 'Fai attenzione: se cadi, i Corsari ti rubano i rottami.', de: 'Pass auf: Wenn du stürzt, klauen dir die Korsaren den Schrott.', es: 'Ten cuidado: si te caes, los corsarios te roban la chatarra.' },
      { it: 'Se vedi dei rottami, prendili. Ġużè li può usare.', de: 'Wenn du Schrott siehst, nimm ihn mit. Ġużè kann ihn brauchen.', es: 'Si ves chatarra, cógela. A Ġużè le sirve.' },
      { it: 'Manca poco a Żebbuġ. Vedi già il campanile?', de: 'Es ist nicht mehr weit bis Żebbuġ. Siehst du schon den Kirchturm?', es: 'Falta poco para Żebbuġ. ¿Ya ves el campanario?' }
    ],
    [
      { it: 'L\'officina è in fondo alla strada. Ci sei quasi!', de: 'Die Werkstatt ist am Ende der Straße. Du bist fast da!', es: 'El taller está al final de la calle. ¡Ya casi llegas!' },
      { it: 'Qui Ġużè! Ti apro il portone, entra subito!', de: 'Hier Ġużè! Ich mache dir das Tor auf, fahr gleich rein!', es: '¡Aquí Ġużè! Te abro el portón, ¡entra directamente!' },
      { it: 'Hai lasciato indietro i Corsari. Bravissimo!', de: 'Du hast die Korsaren abgehängt. Super gemacht!', es: 'Has dejado atrás a los corsarios. ¡Muy bien!' }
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
      name: { it: 'Verso l\'Officina di Ġużè', de: 'Auf dem Weg zu Ġużès Werkstatt', es: 'Camino del taller de Ġużè' },
      place: OFFICINA.place, mapPos: { x: OFFICINA.mapPos.x, y: OFFICINA.mapPos.y }, theme: look.theme, palette: look.palette,
      seed: 770001 + n * 7919 + p * 104729, difficulty: d, topic: 'veicolo', grammar: TRIP_GRAMMAR[n % TRIP_GRAMMAR.length], sea: null,
      wind: look.wind, chase: { type: 'raiders', delay: 3, speed: 4 },
      briefing: TRIP_BRIEF[n % TRIP_BRIEF.length],
      recommended: { it: 'Porta pochi rottami alla volta, oppure fidati della tua guida.', de: 'Nimm nur wenig Schrott auf einmal mit – oder vertrau deinem Fahrkönnen.', es: 'Lleva poca chatarra cada vez, o fíate de cómo conduces.' },
      radioSrc: TRIP_RADIO.map(function (pool, i) { var l = pool[(n + i) % pool.length]; return { f: TRIP_F[i], it: l.it, de: l.de, es: l.es }; }),
      enemySrc: [E('predone', 0.3, 1 + (p >= 6 ? 1 : 0) + (p >= 16 ? 1 : 0), 7)],
      deco: look.deco, decoStep: 11, targetLength: 340 + Math.min(160, p * 6)
    };
    if (p >= 3) def.enemySrc.push(E('predone', 0.62, 1 + (p >= 10 ? 1 : 0) + (p >= 22 ? 1 : 0), 6));
    if (p >= 8) def.enemySrc.push(E('buggy', 0.47, 1 + (p >= 18 ? 1 : 0), 10));
    if (p >= 14) def.enemySrc.push(E('arpione', 0.78, 1 + (p >= 24 ? 1 : 0), 12));
    def.weather = ['dust', 'clear', 'clear', 'storm'][n % TRIP_LOOKS.length]; def.weatherK = def.weather === 'clear' ? 0 : 0.45;   // follows the look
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
      id: 'gzira', n: '☕', rank: 2, bonus: true, unlockAfter: 'mdina',
      place: 'Gżira', mapPos: { x: 78, y: 55 }, theme: 'coast',
      name: { it: 'Gżira – Nativos Coffee', de: 'Gżira – Nativos Coffee', es: 'Gżira – Nativos Coffee' },
      palette: { skyTop: '#3f7fc4', skyBottom: '#ffd59a', sun: '#fff0c0', far: '#a3b9c4', mid: '#dcb47a', ground: '#c99c5e', groundTop: '#efd49c', rock: '#a07a4a', sea: '#2a8fb0' },
      seed: 6006, difficulty: 2, gentle: true, topic: 'cibo', grammar: 'presente', sea: 2.5, chase: null, wind: W(1, 1, 9, 0.1),
      briefing: {
        it: 'Al Nativos Coffee di Gżira c\'è ancora una sola fetta di torta al cioccolato. La voleva anche un ragazzo che oggi compie gli anni, quindi la dividete: lui paga il caffè e ti tiene un posto al sole. Pedala con calma lungo il mare e arriva fino al locale.',
        de: 'Im Nativos Coffee in Gżira gibt es nur noch ein Stück Schokoladentorte. Ein Junge, der heute Geburtstag hat, wollte es auch haben, also teilt ihr es euch: Er bezahlt den Kaffee und hält dir einen Platz in der Sonne frei. Fahr gemütlich am Meer entlang bis zum Café.',
        es: 'En el Nativos Coffee de Gżira solo queda un trozo de tarta de chocolate. También la quería un chico que hoy cumple años, así que la compartís: él paga el café y te guarda un sitio al sol. Pedalea con calma junto al mar hasta el café.'
      },
      recommended: { it: 'La bici di serie basta. Oggi non ci sono Corsari.', de: 'Das Originalrad reicht. Heute sind keine Korsaren unterwegs.', es: 'Basta con la bici de serie. Hoy no hay corsarios.' },
      radioSrc: [
        { f: 0.02, it: 'Vai a Gżira? Il caffè del Nativos è molto buono!', de: 'Du fährst nach Gżira? Der Kaffee im Nativos ist sehr gut!', es: '¿Vas a Gżira? ¡El café del Nativos es muy bueno!' },
        { mark: 'boost', it: 'Prova il turbo, la strada è libera!', de: 'Probier den Turbo aus, die Straße ist frei!', es: 'Prueba el turbo, ¡la carretera está libre!' },
        { mark: 'manoel', it: 'Guarda a destra: quella è Manoel Island con il vecchio forte.', de: 'Schau nach rechts: Das ist Manoel Island mit dem alten Fort.', es: 'Mira a la derecha: esa es Manoel Island con el fuerte viejo.' },
        { mark: 'trick', before: 16, it: 'C\'è una piccola rampa. Salta, ma pensa alla torta!', de: 'Da ist eine kleine Rampe. Spring ruhig, die Torte wartet schon!', es: 'Hay una rampa pequeña. Salta, ¡la tarta ya te espera!' },
        { f: 0.9, it: 'Vedi il cartello verde? Sei arrivato! Mangia un pezzo di torta anche per me.', de: 'Siehst du das grüne Schild? Du bist da! Iss auch für mich ein Stück Torte.', es: '¿Ves el cartel verde? ¡Has llegado! Come un trozo de tarta también por mí.' }
      ],
      enemySrc: [],
      deco: [['palm', 3], ['lamp', 3], ['balcony', 3], ['luzzu', 1], ['church', 0.4], ['prickly_pear', 0.6], ['statue', 0.3]], decoStep: 10,
      build: function (rng) {
        var R = rr(rng);
        return [
          run(22), { t: 'sign', it: 'Benvenuti a Gżira', de: 'Willkommen in Gżira', es: 'Bienvenidos a Gżira' }, deco('church', 8),
          hills(R(40, 46), 0.8, 2),
          run(16, 0.06), mark('boost'), boostpad(4),
          run(12), whoops(4, 0.2, 3.6),
          run(14), mark('manoel'), climb(1.8, 26),
          run(12), stairs(6, -0.2, 1.4),
          run(14, 0.05), { t: 'hop', H: 0.45, theta: 14, landLen: 10 },
          run(16), S('acrobazie'), mark('trick'), trick(0.5, 16),
          run(14), hills(R(36, 42), 0.7, 1),
          run(14), { t: 'sign', it: 'Nativos Coffee – sempre dritto', de: 'Nativos Coffee – immer geradeaus', es: 'Nativos Coffee – todo recto' },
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
        it: 'Ġużè ti ha dato una mappa per arrivare al grande arco di roccia, ma tu la tenevi al contrario! Adesso conosci la strada giusta, solo che in mezzo c\'è una capra. Passa piano accanto a lei e poi scendi. Qui non c\'è asfalto: con le ruote normali scivoli, e nel fango non devi fermarti.',
        de: 'Ġużè hat dir eine Karte gegeben, damit du zum großen Felsbogen findest, aber du hast sie falsch herum gehalten! Jetzt kennst du den richtigen Weg, nur steht mitten darauf eine Ziege. Fahr langsam an ihr vorbei und dann bergab. Hier gibt es keinen Asphalt: Mit normalen Reifen rutschst du, und im Schlamm darfst du nicht stehen bleiben.',
        es: 'Ġużè te ha dado un mapa para llegar al gran arco de roca, ¡pero lo tenías al revés! Ahora conoces el camino correcto, pero en medio hay una cabra. Pasa despacio a su lado y luego baja. Aquí no hay asfalto: con ruedas normales resbalas, y en el barro no puedes pararte.'
      },
      recommended: { it: 'Ruote da fuoristrada e sospensioni lunghe. I cingoli vanno ancora meglio.', de: 'Geländereifen und eine lange Federung. Noch besser sind Raupenketten.', es: 'Ruedas de campo y una suspensión larga. Las orugas van todavía mejor.' },
      radioSrc: [
        { f: 0.02, it: 'Qui finisce l\'asfalto. Dai gas piano, tesoro, altrimenti la ruota gira a vuoto!', de: 'Hier hört der Asphalt auf. Gib nur wenig Gas, Schatz, sonst dreht das Rad durch!', es: 'Aquí termina el asfalto. Acelera poco, cariño, ¡o la rueda gira en vacío!' },
        { mark: 'mud1', before: 12, it: 'Attento al fango! Non frenare e non fermarti.', de: 'Vorsicht, Schlamm! Brems nicht und halt nicht an.', es: '¡Cuidado con el barro! No frenes y no te pares.' },
        { mark: 'rocks1', before: 14, it: 'Adesso arrivano grandi massi. Sali piano, uno dopo l\'altro.', de: 'Jetzt kommen große Felsbrocken. Fahr langsam hoch, einen nach dem anderen.', es: 'Ahora vienen rocas grandes. Sube despacio, una tras otra.' },
        { mark: 'qaws', it: 'Guarda verso il mare: quello è il grande arco di roccia. È bellissimo!', de: 'Schau zum Meer: Das ist der große Felsbogen. Ist der schön!', es: 'Mira hacia el mar: ese es el gran arco de roca. ¡Es precioso!' },
        { f: 0.9, it: 'Ce l\'hai fatta! Lava le ruote, prima di entrare in casa.', de: 'Geschafft! Wasch die Reifen, bevor du ins Haus kommst.', es: '¡Lo has conseguido! Lava las ruedas antes de entrar en casa.' }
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
        it: 'Sopra Dingli vive la capra più veloce di Malta, e vuole fare una gara con te. Finora ha sempre vinto lei! La strada finisce qui e devi salire sulla roccia: prima ci sono alti gradini, poi ghiaia ripida e alla fine grandi massi. Con le ruote normali resti bloccato, con i cingoli sali facilmente.',
        de: 'Über Dingli wohnt die schnellste Ziege von Malta, und sie will ein Rennen gegen dich. Bis jetzt hat sie immer gewonnen! Die Straße endet hier, und du musst den Felsen hoch: Erst kommen hohe Stufen, dann steiler Schotter und am Ende große Felsbrocken. Mit normalen Reifen bleibst du hängen, mit Raupenketten kommst du leicht hoch.',
        es: 'Encima de Dingli vive la cabra más rápida de Malta, y quiere hacer una carrera contigo. ¡Hasta ahora siempre ha ganado ella! La carretera termina aquí y tienes que subir por la roca: primero hay escalones altos, luego grava empinada y al final rocas grandes. Con ruedas normales te quedas atascado, con orugas subes fácilmente.'
      },
      recommended: { it: 'Cingoli o ruote con le punte e sospensioni lunghe.', de: 'Raupenketten oder Spikereifen und eine lange Federung.', es: 'Orugas o ruedas con clavos y una suspensión larga.' },
      radioSrc: [
        { f: 0.02, it: 'La capra parte subito! Tu dai gas con calma, tesoro.', de: 'Die Ziege rennt sofort los! Gib du ganz ruhig Gas, Schatz.', es: '¡La cabra sale enseguida! Tú acelera con calma, cariño.' },
        { mark: 'wall', before: 10, it: 'Adesso sali! Se la ruota davanti si alza, lascia un attimo il gas.', de: 'Jetzt geht es hoch! Wenn das Vorderrad steigt, lass kurz das Gas los.', es: '¡Ahora sube! Si la rueda de delante se levanta, suelta un momento el gas.' },
        { mark: 'scree', before: 12, it: 'Qui c\'è ghiaia e si scivola. Non accelerare troppo!', de: 'Hier ist Schotter, da rutscht man leicht. Gib nicht zu viel Gas!', es: 'Aquí hay grava y se resbala. ¡No aceleres demasiado!' },
        { mark: 'field', it: 'Attento ai grandi massi! Passaci sopra molto piano.', de: 'Vorsicht, große Felsbrocken! Fahr ganz langsam darüber.', es: '¡Cuidado con las rocas grandes! Pasa por encima muy despacio.' },
        { f: 0.9, it: 'Sei in cima! Da qui si vede il mare fino a Filfla.', de: 'Du bist oben! Von hier sieht man über das Meer bis nach Filfla.', es: '¡Estás arriba! Desde aquí se ve el mar hasta Filfla.' }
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
        it: 'Nella gola di Wied Babu hai trovato la valigia del capitano del traghetto. Dentro c\'era una lettera ai suoi passeggeri: li ringraziava, perché erano come una famiglia. Tu la prendi con te e gliela ridarai, quando lo incontri. Adesso devi uscire dalla gola: prima c\'è il fango, poi una parete molto ripida.',
        de: 'In der Schlucht Wied Babu hast du den Koffer vom Kapitän der Fähre gefunden. Darin lag ein Brief an seine Fahrgäste: Er dankte ihnen, weil sie für ihn wie eine Familie waren. Du nimmst den Koffer mit und gibst ihn zurück, wenn du den Kapitän triffst. Jetzt musst du aus der Schlucht heraus: Erst kommt Schlamm, dann eine sehr steile Wand.',
        es: 'En el barranco de Wied Babu has encontrado la maleta del capitán del ferry. Dentro había una carta para sus pasajeros: les daba las gracias, porque eran como una familia. Te la llevas y se la vas a devolver cuando lo encuentres. Ahora tienes que salir del barranco: primero hay barro y luego una pared muy empinada.'
      },
      recommended: { it: 'Cingoli o ruote con le punte, e un motore forte.', de: 'Raupenketten oder Spikereifen und ein starker Motor.', es: 'Orugas o ruedas con clavos, y un motor fuerte.' },
      radioSrc: [
        { f: 0.02, it: 'Hai trovato la valigia del capitano? Portala con te, tesoro!', de: 'Du hast den Koffer vom Kapitän gefunden? Nimm ihn mit, Schatz!', es: '¿Has encontrado la maleta del capitán? ¡Llévatela, cariño!' },
        { mark: 'g1', before: 10, it: 'Adesso scendi nella gola. Frena poco, altrimenti scivoli!', de: 'Jetzt geht es in die Schlucht hinunter. Brems nur wenig, sonst rutschst du!', es: 'Ahora bajas al barranco. ¡Frena poco, o resbalas!' },
        { mark: 'wallout', it: 'Questa parete è molto ripida. Sali con calma e non fermarti!', de: 'Diese Wand ist sehr steil. Fahr ruhig hoch und halt nicht an!', es: 'Esta pared es muy empinada. ¡Sube con calma y no te pares!' },
        { mark: 'g2', before: 12, it: 'C\'è ancora una gola, più profonda. Ce l\'hai quasi fatta!', de: 'Es kommt noch eine Schlucht, und die ist tiefer. Du hast es fast geschafft!', es: 'Hay otro barranco, más profundo. ¡Ya casi lo has conseguido!' },
        { f: 0.9, it: 'Sei fuori! Laggiù c\'è la Grotta Azzurra.', de: 'Du bist draußen! Da unten ist die Blaue Grotte.', es: '¡Estás fuera! Allí abajo está la Gruta Azul.' }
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
        it: 'Il gigante Pawlu ti ha mostrato i solchi nella roccia di Ta\' Ċenċ: suo nonno passava qui ogni giorno con un carro pieno di pietre. Pawlu è fortissimo, ma ha paura delle capre! Qui il vento è forte, i massi sono grandi e le gole ripide. Guida piano e non restare bloccato tra le pietre.',
        de: 'Der Riese Pawlu hat dir die Spuren im Felsen von Ta\' Ċenċ gezeigt: Sein Großvater fuhr hier jeden Tag mit einem Wagen voller Steine entlang. Pawlu ist sehr stark, aber er hat Angst vor Ziegen! Hier ist der Wind stark, die Felsbrocken sind groß und die Schluchten steil. Fahr langsam und bleib nicht zwischen den Steinen hängen.',
        es: 'El gigante Pawlu te ha enseñado los surcos en la roca de Ta\' Ċenċ: su abuelo pasaba por aquí todos los días con un carro lleno de piedras. Pawlu es fortísimo, ¡pero tiene miedo de las cabras! Aquí el viento es fuerte, las rocas son grandes y los barrancos empinados. Conduce despacio y no te quedes atascado entre las piedras.'
      },
      recommended: { it: 'Cingoli, un motore forte e una batteria grande.', de: 'Raupenketten, ein starker Motor und ein großer Akku.', es: 'Orugas, un motor fuerte y una batería grande.' },
      radioSrc: [
        { f: 0.02, it: 'Il nonno di Pawlu passava qui con il carro. Adesso ci passi tu!', de: 'Pawlus Großvater fuhr hier mit seinem Wagen. Jetzt fährst du hier!', es: 'El abuelo de Pawlu pasaba por aquí con el carro. ¡Ahora pasas tú!' },
        { mark: 'plateau', it: 'Qui è pieno di massi. Sali e scendi piano, tesoro.', de: 'Hier liegen überall Felsbrocken. Fahr langsam rauf und runter, Schatz.', es: 'Aquí está lleno de rocas. Sube y baja despacio, cariño.' },
        { mark: 'dolmen', it: 'Guarda quel grande tavolo di pietra! Lo costruirono senza macchine.', de: 'Schau dir den großen Steintisch an! Den bauten sie ohne Maschinen.', es: '¡Mira esa gran mesa de piedra! La construyeron sin máquinas.' },
        { mark: 'g1', before: 12, it: 'Questa gola è molto profonda. Scendi piano e poi dai gas!', de: 'Diese Schlucht ist sehr tief. Fahr langsam hinunter und gib dann Gas!', es: 'Este barranco es muy profundo. ¡Baja despacio y luego acelera!' },
        { f: 0.9, it: 'Ce l\'hai fatta! Pawlu ti saluta dalla collina.', de: 'Geschafft! Pawlu winkt dir vom Hügel aus zu.', es: '¡Lo has conseguido! Pawlu te saluda desde la colina.' }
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
  // Bonus boss level: Aaron the driving instructor (enemies.js 'boss_aaron'; phase 2 = the giant mouse), opens after Mdina
  BONUS.push({
    id: 'scuola_guida', radioWho: 'guze', n: '🐭', rank: 5, bonus: true, unlockAfter: 'mdina', chapter: 'nord', chapterIndex: 0,
    place: 'Mtarfa', mapPos: { x: 57, y: 63 }, theme: 'city',
    name: { it: 'Autoscuola Aaron', de: 'Fahrschule Aaron', es: 'Autoescuela Aaron' },
    palette: { skyTop: '#4f8fc8', skyBottom: '#ffe0a6', sun: '#fff0c0', far: '#a9b08e', mid: '#c9a566', ground: '#a98d62', groundTop: '#d9c394', rock: '#85694a', sea: null },
    seed: 4747, difficulty: 5, topic: 'direzioni', grammar: 'imperativo', sea: null, chase: null, wind: W(-1, 1.5, 8, 0.2),
    bossSrc: 'boss_aaron',
    briefing: {
      it: 'Aaron, l\'istruttore, è passato quasi con lo stop, ma tu l\'hai fermato in tempo. Adesso tocca a te guidare, e lui ti segue per l\'esame. Non toccare il formaggio sulla strada, perché è suo! Quando Aaron si arrabbia ti lancia i cartelli. Se vedi la sua ombra davanti a te, salta.',
      de: 'Aaron, der Fahrlehrer, hätte fast ein Stoppschild überfahren, aber du hast ihn rechtzeitig gebremst. Jetzt fährst du, und er prüft dich. Fass den Käse auf der Straße nicht an, denn der gehört ihm! Wenn Aaron wütend wird, wirft er mit Schildern. Wenn du seinen Schatten vor dir siehst, spring.',
      es: 'Aaron, el profesor, casi se salta un stop, pero tú lo has parado a tiempo. Ahora te toca conducir a ti, y él te sigue para el examen. ¡No toques el queso de la carretera, porque es suyo! Cuando Aaron se enfada te lanza señales. Si ves su sombra delante de ti, salta.'
    },
    recommended: { it: 'Buoni freni per l\'esame e un\'arma per dopo.', de: 'Gute Bremsen für die Prüfung und eine Waffe für danach.', es: 'Buenos frenos para el examen y un arma para después.' },
    radioSrc: [
      { f: 0.02, it: 'Oggi hai l\'esame! Guarda i cartelli e guida con calma.', de: 'Heute hast du Prüfung! Achte auf die Schilder und fahr ganz ruhig.', es: '¡Hoy tienes el examen! Mira las señales y conduce con calma.' },
      { mark: 'coni', before: 14, it: 'Ci sono i coni. Vai dritto e non troppo veloce!', de: 'Da sind die Hütchen. Fahr geradeaus und nicht zu schnell!', es: 'Hay conos. ¡Sigue recto y no vayas muy rápido!' },
      { mark: 'formaggio', before: 14, it: 'C\'è del formaggio sulla strada. Non toccarlo, è di Aaron!', de: 'Da liegt Käse auf der Straße. Fass ihn nicht an, der gehört Aaron!', es: 'Hay queso en la carretera. ¡No lo toques, es de Aaron!' },
      { mark: 'arena0', before: 30, it: 'Ecco il parcheggio dell\'esame. Mangia prima lo stufato!', de: 'Da ist der Parkplatz für die Prüfung. Iss vorher den Eintopf!', es: 'Ahí está el aparcamiento del examen. ¡Come antes el estofado!' },
      { mark: 'arena0', before: -8, it: 'Aaron è arrabbiato! Evita i cartelli e colpiscilo quando si ferma!', de: 'Aaron ist wütend! Weich den Schildern aus und triff ihn, wenn er stehen bleibt!', es: '¡Aaron está enfadado! Esquiva las señales y dale cuando se pare.' }
    ],
    enemySrc: [E('predone', 0.14, 2, 8), E('gabbiano', 0.3, 1, 9), E('buggy', 0.44, 1, 10), E('predone', 0.6, 1, 8)],
    deco: [['cone', 4], ['lplate', 2.2], ['traffic_light', 1.8], ['cheese', 1.5], ['lamp', 1.6], ['balcony', 1.6], ['prickly_pear', 0.8]], decoStep: 9,
    build: function (rng) {
      var R = rr(rng);
      return [
        run(24, 0.03), SG('Autoscuola Aaron – Oggi esame', 'Fahrschule Aaron – Heute Prüfung', 'Autoescuela Aaron – Hoy examen'), deco('lplate', 5, 1.3),
        hills(R(34, 38), 0.8, 2),
        run(14), mark('coni'), deco('cone', 2), deco('cone', 6), deco('cone', 10), whoops(5, 0.28, 4),
        run(14), deco('traffic_light', 4, 1.2), SG('Rosso: fermati. Verde: vola.', 'Rot: anhalten. Grün: abheben.', 'Rojo: para. Verde: vuela.'),
        run(14), jump(19, 0.7, 1, { frac: 0.58, landLen: 14 }),
        run(16), blocks(2, 0.6),
        run(16), mark('formaggio'), deco('cheese', 2, 1.4), deco('cheese', 7), oil(12, 0.6),
        run(14), SG('Partenza in salita', 'Anfahren am Berg', 'Arranque en cuesta'), climb(3.2, 26), run(12), drop(3, { landLen: 14 }),
        run(16), S('acrobazie'), trick(1, 24),
        run(14), stairs(6, 0.24, 1.5),
        run(16), pit(2),
        run(14), turbo(),
        run(16), deco('traffic_light', 4, 1.2), S('boss'),
        arena(200, 3)
      ];
    }
  });
  // Bonus boss level: Francesco the language teacher (enemies.js 'boss_francesco'; he teaches the language of
  // settings.learn, so the texts here never name one language), opens after the last level before the final chapter
  BONUS.push({
    id: 'aula_francesco', radioWho: 'guze', n: '📕', rank: 21, bonus: true, unlockAfter: 'hal_far', chapter: 'sud', chapterIndex: 1,
    place: 'Żejtun', mapPos: { x: 86, y: 76 }, theme: 'city',
    name: { it: 'La scuola di Francesco', de: 'Francescos Schule', es: 'La escuela de Francesco' },
    palette: { skyTop: '#5b6fa8', skyBottom: '#f7cfa0', sun: '#ffe3b0', far: '#a8928a', mid: '#b5835a', ground: '#a87d55', groundTop: '#dcb98a', rock: '#74563c', sea: null },
    seed: 21021, difficulty: 8, topic: 'citta', grammar: 'congiuntivo', sea: null, chase: null, wind: W(-1.5, 2.5, 8, 0.3),
    bossSrc: 'boss_francesco',
    briefing: {
      it: 'Ġużè ha dimenticato una lettera per Carmela nella vecchia scuola, e il professor Francesco la sta già correggendo con la penna rossa. Devi riprenderla prima che la faccia vedere a lei! Il professore però ti fa prima un esame. Leggi il nome sulla lavagna e fermati sulla casella con l\'articolo giusto.',
      de: 'Ġużè hat in der alten Schule einen Brief an Carmela vergessen, und Professor Francesco korrigiert ihn schon mit dem Rotstift. Du musst ihn zurückholen, bevor er ihn ihr zeigt! Der Professor prüft dich aber zuerst. Lies das Nomen an der Tafel und halt auf dem Feld mit dem richtigen Artikel an.',
      es: 'Ġużè se ha dejado una carta para Carmela en la vieja escuela, y el profesor Francesco ya la está corrigiendo con el boli rojo. ¡Tienes que recuperarla antes de que se la enseñe a ella! Pero el profesor primero te hace un examen. Lee el nombre en la pizarra y párate en la casilla con el artículo correcto.'
    },
    recommended: { it: 'Buoni freni e un\'arma forte. Ripeti anche gli articoli!', de: 'Gute Bremsen und eine starke Waffe. Wiederhol auch die Artikel!', es: 'Buenos frenos y un arma fuerte. ¡Repasa también los artículos!' },
    radioSrc: [
      { f: 0.02, it: 'La mia lettera è sulla scrivania del professore. Riportamela, per favore!', de: 'Mein Brief liegt auf dem Schreibtisch vom Professor. Hol ihn mir bitte zurück!', es: 'Mi carta está en el escritorio del profesor. ¡Tráemela, por favor!' },
      { mark: 'libri', before: 16, it: 'Ci sono libri per terra. Saltaci sopra!', de: 'Da liegen Bücher auf dem Boden. Spring darüber!', es: 'Hay libros en el suelo. ¡Salta por encima!' },
      { mark: 'cortile', before: 18, it: 'Questo è il cortile della scuola. Da bambino giocavo qui a pallone.', de: 'Das ist der Schulhof. Als Kind habe ich hier Fußball gespielt.', es: 'Este es el patio de la escuela. De niño jugaba aquí al fútbol.' },
      { mark: 'arena0', before: 30, it: 'Nella scatola c\'è lo stufato di Nonna. Mangialo prima dell\'esame!', de: 'In der Dose ist Nonnas Eintopf. Iss ihn vor der Prüfung!', es: 'En la caja está el estofado de Nonna. ¡Cómelo antes del examen!' },
      { mark: 'arena0', before: -8, it: 'Ecco il professore! Leggi la lavagna e fermati sull\'articolo giusto.', de: 'Da ist der Professor! Lies die Tafel und halt auf dem richtigen Artikel an.', es: '¡Ahí está el profesor! Lee la pizarra y párate en el artículo correcto.' }
    ],
    enemySrc: [E('predone', 0.1, 3, 8), E('scudiero', 0.22, 1, 10), E('gabbiano', 0.32, 3, 9), E('buggy', 0.44, 2, 10), E('arpione', 0.57, 1, 10), E('kamikaze', 0.68, 2, 14)],
    deco: [['book_stack', 3.4], ['school_desk', 2.6], ['blackboard', 1.8], ['globe', 1.4], ['balcony', 1.8], ['lamp', 1.6], ['church', 0.4], ['palm', 0.6]], decoStep: 9,
    build: function (rng) {
      var R = rr(rng);
      return [
        run(24, 0.03), SG('Scuola di lingue – Silenzio, si legge', 'Sprachschule – Ruhe, hier wird gelesen', 'Escuela de idiomas – Silencio, se lee'), deco('blackboard', 6, 1.3),
        stairs(8, 0.28, 1.4),
        run(16), mark('libri'), deco('book_stack', -3, 1.3), blocks(3, 0.8),
        run(16), hills(R(34, 40), 1, 2),
        run(14), bridge(16, 0.6),
        run(16), deco('globe', 4, 1.3), jump(24, 0.9, 1.4, { frac: 0.6, landLen: 14, landDrop: 1 }),
        run(18), mark('cortile'), deco('school_desk', 3), deco('school_desk', 8), whoops(6, 0.42, 4.4),
        run(16), S('acrobazie'), trick(1.6, 30),
        run(14), halfpipe(2.8, 32),
        run(16), pit(2.5),
        run(16), bastion(5, { pad: 6 }),
        run(14), drop(3.6, { landLen: 14 }),
        run(16), stairs(8, -0.26, 1.4),
        run(14), turbo(),
        run(18), deco('blackboard', 3, 1.5), S('boss'),
        arena(200, 3)
      ];
    }
  });
  OFFROAD.forEach(function (d) { BONUS.push(d); });
  BONUS.forEach(function (d) {
    d.kind = 'level'; if (!d.chapter) { d.chapter = 'nord'; d.chapterIndex = 0; }
    if (!BY_ID[d.id]) BY_ID[d.id] = d;
    defineLazy(d);
  });

  // ------------------------------------------------------------------ weather
  // def.weather / def.weatherK (0..1) for every level: a wish written in the def wins over this table. Only the look,
  // the sound and (weather.js) the feel; the road itself never changes. Underground: fog = damp air, heat = hot depths.
  var WEATHER = {
    // world 1
    sliema: 'clear', valletta: 'clear', st_julians: 'clear', mdina: ['fog', 0.35], st_pauls_bay: 'clear', mosta: 'clear',
    golden_bay: ['heat', 0.4], mellieha: 'clear', anchor_bay: ['rain', 0.4], ta_qali: ['dust', 0.45], rabat: 'clear', buskett: ['rain', 0.35],
    dingli: ['fog', 0.5], hagar_qim: ['heat', 0.6], birgu: 'clear', marsa: ['rain', 0.55], blue_grotto: 'clear', marsaxlokk: 'clear',
    delimara: ['dust', 0.55], hal_far: ['storm', 0.7], cirkewwa: ['rain', 0.5], comino: 'clear', chambray: 'clear', ramla: ['dust', 0.7],
    ggantija: ['heat', 0.6], marsalforn: 'clear', victoria: 'clear', xlendi: ['fog', 0.5], dwejra: ['storm', 0.85], grand_harbour: ['rain', 0.7],
    // world 2
    lascaris: 'clear', ferrovia_floriana: 'clear', rifugi_mosta: ['fog', 0.3], rifugi_birgu: 'clear', galleria_mdina: 'clear',
    ghar_dalam: ['fog', 0.4], grotta_blu: 'clear', catacombe_rabat: ['fog', 0.55], ghar_hasan: ['heat', 0.4], ghar_dalam_fondo: ['fog', 0.6],
    tarxien: 'clear', ipogeo_superiore: ['fog', 0.5], sala_oracolo: 'clear', sancta_sanctorum: ['embers', 0.4], ruggine_madre: ['embers', 0.75],
    // world 3
    bastioni_volanti: 'clear', mdina_sospesa: ['fog', 0.35], finestra_azzurra: 'clear', gru_del_porto: ['rain', 0.45], nido_gabbiere: 'clear',
    fronte_temporale: ['storm', 0.6], pioggia_ta_qali: ['rain', 0.9], occhio_ciclone: ['storm', 0.9], hal_far_cielo: ['fog', 0.55], cielo_1940: 'clear',
    arca_ponte: 'clear', arca_torrette: ['dust', 0.4], arca_motori: ['heat', 0.7], arca_hangar: 'clear', cuore_arca: ['embers', 0.7],
    // world 4
    sant_elmo_1565: ['embers', 0.35], accampamento_marsa: ['dust', 0.5], birgu_1565: ['embers', 0.85], catena_porto: ['storm', 0.7], torre_assedio: ['embers', 0.65],
    sliema_3000: ['rain', 0.5], autostrada_magnetica: 'clear', serra_robot: ['fog', 0.45], gozo_cupola: 'clear', cucina_3000: ['heat', 0.6],
    due_orologi: 'clear', sala_ingranaggi: ['snowash', 0.35], clessidra: ['dust', 0.7], ora_zero: ['snowash', 0.7], cuore_tempo: ['snowash', 0.5],
    // bonus and offroad
    gzira: 'clear', scuola_guida: 'clear', aula_francesco: ['dust', 0.3], il_qaws: 'clear', dingli_rock: ['fog', 0.3], wied_babu: ['heat', 0.5], ta_cenc: ['dust', 0.5]
  };
  function setWeather(d) {
    var w = WEATHER[d.id] || 'clear';
    if (d.weather == null) { d.weather = typeof w === 'string' ? w : w[0]; if (d.weatherK == null && typeof w !== 'string') d.weatherK = w[1]; }
    if (d.weatherK == null) d.weatherK = d.weather === 'clear' ? 0 : 0.5;
  }
  LIST.concat(LIST2, LIST3, LIST4, BONUS).forEach(setWeather);

  // ------------------------------------------------------------------ public API
  RB.levels = {
    bonus: BONUS,
    offroad: OFFROAD,
    list: LIST,
    chapters: CHAPTERS,
    world2: LIST2,                // v12 "Malta di Sotto": 15 more levels (n 31..45), unlocked by grand_harbour
    world3: LIST3,                // v15 "Malta nel Cielo": 15 more levels (n 46..60), unlocked by ruggine_madre
    chapters2: CHAPTERS2,
    world4: LIST4,                // v16 "Malta nel Tempo": 15 more levels (n 61..75), unlocked by cuore_arca
    chapters3: CHAPTERS3,
    chapters4: CHAPTERS4,
    weathers: WEATHERS,
    all: LIST.concat(LIST2, LIST3, LIST4),
    officina: OFFICINA,
    signs: SIGNS,
    bossAt: BOSS_AT,
    bossBonus: BOSS_BONUS,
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
      if (d.world === 4) return CHAPTERS4[d.chapterIndex - CHAPTERS.length - CHAPTERS2.length - CHAPTERS3.length];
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
