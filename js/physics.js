/* physics.js — RB.physics: custom 2D hill-climb bike simulation (no libraries).
 *
 * Model
 *   - 3 rigid bodies: chassis (carries the rider) + rear wheel + front wheel.
 *   - Each wheel hangs on a "wheel joint": rigid perpendicular to a chassis-local suspension axis,
 *     implicit spring-damper + hard travel limits along it, free spin.
 *   - Collision: circles (2 wheels, bottom bracket, rack, handlebar, rider head) against one-sided
 *     static geometry (chunk polylines incl. cliff walls at chunk ends, convex solids), indexed in
 *     x-buckets. Sequential impulses: normal + Coulomb friction (friction drives the wheel spin).
 *   - v2: damage zones + persistent wear, helmet head bumps, wind (air-relative drag), trick state
 *     (airRotation / wheelie / stoppie / lastLanding), falling rocks, heal / hit / applyImpulse.
 *     Sim v2 API: state.{wear, heat, overheat, sputter, wobble, dizzy, powerMul, gripMul, wind, windY, windBase,
 *     airRotation, wheelie, stoppie, lastLanding}; sim.{heal, hit, applyImpulse, finishLocked, rocks, wear, windAt};
 *     create(level, stats, opts?) with opts {wear, pristineStats}. Events: damage {amount, zone, source, x, y, hp},
 *     land {airTime, rotation, quality, hard, impact, flips, x, y}, takeoff {x, y, speed}, flip {dir, count},
 *     explode {.., self:true, big:true} when hp hits 0, rockfall {obj, x, y, count}, rockhit {x, y, r, speed}, heal.
 *   - Units: m, s, kg, rad. y is UP. Counter-clockwise positive. The bike travels towards +x, so a
 *     wheel rolling forward has NEGATIVE angular velocity.
 */
(function () {
  'use strict';
  var root = (typeof window !== 'undefined') ? window : global;
  var RB = root.RB = root.RB || {};

  // ------------------------------------------------------------------ tuning
  var G = 9.81;
  // Phase A anti-flight rules (relative to the level gravity: gRel = level gravity / 9.81, 1 in worlds 1-2).
  // Designed jumps in worlds 1-2 reach at most ~15.6 m over the take-off point and ~3.9 s in the air.
  var AIR_THRUST = 0.35, AIR_GRACE = 0.3, CAP_T = 11, CAP_J = 17, AIR_T0 = 3;
  var MAX_H = 1 / 240;        // max substep
  var ITER = 8;               // solver iterations per substep
  var K_TORQUE = 4.5;         // stats.power (N·m) -> effective wheel torque (arcade gearing)
  var K_BRAKE = 9;            // stats.brake (N·m) -> effective brake torque
  var K_AIR = 1.5;            // stats.airControl (N·m) -> effective lean torque in the air (arcade)
  var TAKEOFF_CALM = 0.4;     // share of the pitch rate kept at take-off (the rider absorbs kicker bucking)
  var DRAG = 0.34;            // aero drag  F = DRAG * v^2
  var BUCKET_W = 2;           // collision x-bucket width (m)
  var OBJ_W = 4;              // object x-bucket width (m)
  var SLOP = 0.008, BETA = 0.2, MAX_CORR = 3.0, MARGIN = 0.012;
  var RESTITUTION = 0.1, REST_THRESHOLD = 2.0;
  var TWO_PI = Math.PI * 2;
  var FLIP_ANGLE = TWO_PI * 0.86;
  // ---- v2 ("Massif") tuning
  var HEAD_CRASH = 6.0;       // head impact speed (m/s) above which the helmet does not save the rider
  var HEAD_BUMP = 1.2;        // below this a head contact is only a scrape
  var LAND_K = 5, LAND_K2 = 0.25;   // landing damage = 3 + LAND_K * d + LAND_K2 * d^2  (d = effective impact - threshold)
  var WEAR_K = 0.45;          // taking hpMax of damage in total adds this much wear (spread over the zones)
  var WIND_AIR = 1.6, WIND_GROUND = 0.6;   // how much of the wind the bike "feels" in the air / on the ground
  var WIND_MAX = 40;          // m/s
  var ROCK_DAMAGE = 20, MAX_ROCKS = 28;
  var PUMP_WINDOW = 0.2;      // a gas / brake press up to this long before take-off still counts as a "pull" for a flip
  // v3 flip assist: once a flip is past ~150 deg and the rider lets go, the bike is guided onto its wheels
  var LAND_ASSIST_ROT = 2.6;  // rad of air rotation after which the landing assist engages (hands off)
  var LAND_ASSIST_K = 7.5;    // target spin rate per rad of angle error
  var LAND_ASSIST_A = 46;     // rad/s^2 the assist may apply
  // v4: clean landings are free, turbo trick ramps ("rampa turbo"), dodge ("Schivata!")
  var CLEAN_LANDING = 0.75;   // landing quality (wheels down, aligned with the slope) from which a landing costs no HP at all
  var RAMP_TRIM = 1.06;       // a turbo ramp brings every rider to vt .. vt*RAMP_TRIM at the lip (slow ones kicked, fast ones trimmed)
  var TURBO_ARM = 0.9;        // s: a take-off this soon after a turbo pad is a "turbo flight" (stabilised, landing assisted)
  var TURBO_A = 14;           // rad/s^2 the turbo-flight stabiliser may apply (hands off / throttle merely held)
  var DODGE_T = 0.4;          // s of invulnerability against enemy / boss attacks (not terrain)
  var DODGE_CD = 1.7;         // s cooldown from the start of one dodge to the next
  var DODGE_DV = 1.6;         // m/s forward dash
  var DODGE_HOP = 2.3;        // m/s upward hop when the dodge starts on the ground
  // v5 "Fuoristrada": mud drag per unit of tyre sink (stats.surfaceGrip.sink): (K0 + K1 * v) m/s^2 for the whole bike
  var MUD_K0 = 2.5, MUD_K1 = 0.8;

  // per frame kind: wheelbase + centre of mass (chassis reference frame). Short/high = wheelie-happy, long/low = planted.
  var FRAMES = {
    citybike_olive: { wb: 1.08, cx: 0.02, cy: 0.10 },
    bmx_rust:       { wb: 1.10, cx: 0.00, cy: 0.09 },
    chopper_scrap:  { wb: 1.28, cx: -0.10, cy: 0.03 },
    moto_frame:     { wb: 1.22, cx: -0.02, cy: 0.02 },
    warrig_frame:   { wb: 1.36, cx: 0.00, cy: -0.02 },
    // v13 "Follia": every frame gets its own long, low geometry (pricier frames sit lower and longer)
    raider_frame:     { wb: 1.24, cx: -0.04, cy: 0.03 },
    festa_geo:        { wb: 1.24, cx: -0.05, cy: 0.03 },      // (stats.frameGeo) the festa BMX: a stretched BMX
    rally_geo:        { wb: 1.30, cx: -0.02, cy: 0.00 },      // (stats.frameGeo) the rally raid: moto look, longer
    knight_frame:     { wb: 1.26, cx: -0.02, cy: 0.01 },
    corsaro_rig:      { wb: 1.38, cx: 0.00, cy: -0.03 },
    luzzu_boat:       { wb: 1.40, cx: 0.00, cy: -0.04 },
    cattedrale_festa: { wb: 1.42, cx: 0.00, cy: -0.04 },
    drago_chopper:    { wb: 1.44, cx: 0.00, cy: -0.05 },
    veliero_sail:     { wb: 1.48, cx: 0.00, cy: -0.05 },
    talpa_drill:      { wb: 1.48, cx: 0.02, cy: -0.05 },
    monociclo:        { wb: 1.54, cx: 0.00, cy: -0.06 },
    draisina_ghost:   { wb: 1.50, cx: 0.00, cy: -0.05 },
    elefante_exo:     { wb: 1.56, cx: 0.00, cy: -0.06 }
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ------------------------------------------------------------------ geometry (shared with render if wanted)
  function geometry(stats) {
    stats = stats || {};
    var r = clamp(num(stats.wheelRadius, 0.35), 0.2, 0.7);
    var kind = (typeof stats.frameGeo === 'string' && FRAMES[stats.frameGeo]) ? stats.frameGeo : (stats.visual && stats.visual.frame);
    var fr = FRAMES[kind] || FRAMES.citybike_olive;
    var wb = Math.max(fr.wb, 2 * r + 0.22);
    var cx = fr.cx, cy = fr.cy;
    if (stats.drive !== 'rear' && stats.drive !== 'awd' && fr !== FRAMES.citybike_olive) { cx += 0.06; cy -= 0.05; }  // front drive: weight over the driven wheel
    var travel = clamp(num(stats.suspTravel, 0.03), 0.015, 0.45);
    return {
      wheelRadius: r, wheelbase: wb, travel: travel,
      // wheel rest height in the chassis reference frame. v13: taller tyres (stats.tireLift) sit higher in the
      // fork instead of lifting the whole bike, so a bigger tyre never makes the bike more wheelie-prone
      axleY: -0.25 + clamp(num(stats.tireLift, 0), 0, 0.12),
      com: { x: cx, y: cy },
      hip: { x: -0.22, y: 0.42 },
      head: { x: 0.04, y: 1.02, r: 0.15 },
      circles: [
        { x: 0.02, y: -0.10, r: 0.17 },               // bottom bracket / motor block
        { x: -wb / 2 + 0.12, y: 0.30, r: 0.15 },      // rack / seat
        { x: wb / 2 - 0.16, y: 0.50, r: 0.12 }        // handlebar
      ]
    };
  }

  // ------------------------------------------------------------------ static collision world
  function buildWorld(level) {
    var chunksIn = level.chunks || [], solidsIn = level.solids || [];
    var minX = Infinity, maxX = -Infinity, minY = Infinity;
    var i, j, k;

    // sanitize chunks
    var chunks = [];
    for (i = 0; i < chunksIn.length; i++) {
      var src = chunksIn[i] && chunksIn[i].pts;
      if (!src || src.length < 2) continue;
      var pts = [];
      for (j = 0; j < src.length; j++) {
        var p = src[j];
        if (!p || !isFinite(p[0]) || !isFinite(p[1])) continue;
        if (pts.length && p[0] <= pts[pts.length - 1][0] + 1e-6) continue;
        pts.push([+p[0], +p[1]]);
      }
      if (pts.length < 2) continue;
      chunks.push({ pts: pts, x0: pts[0][0], x1: pts[pts.length - 1][0] });
      for (j = 0; j < pts.length; j++) { if (pts[j][1] < minY) minY = pts[j][1]; }
      if (pts[0][0] < minX) minX = pts[0][0];
      if (pts[pts.length - 1][0] > maxX) maxX = pts[pts.length - 1][0];
    }
    chunks.sort(function (a, b) { return a.x0 - b.x0; });

    // sanitize solids (convex, forced CCW)
    var solids = [];
    for (i = 0; i < solidsIn.length; i++) {
      var poly = solidsIn[i] && solidsIn[i].poly;
      if (!poly || poly.length < 3) continue;
      var vs = [], ok = true;
      for (j = 0; j < poly.length; j++) {
        if (!poly[j] || !isFinite(poly[j][0]) || !isFinite(poly[j][1])) { ok = false; break; }
        var q = [+poly[j][0], +poly[j][1]];
        if (vs.length) { var lp = vs[vs.length - 1]; if (Math.abs(lp[0] - q[0]) < 1e-7 && Math.abs(lp[1] - q[1]) < 1e-7) continue; }
        vs.push(q);
      }
      if (vs.length > 1) { var f0 = vs[0], l0 = vs[vs.length - 1]; if (Math.abs(f0[0] - l0[0]) < 1e-7 && Math.abs(f0[1] - l0[1]) < 1e-7) vs.pop(); }
      if (!ok || vs.length < 3) continue;
      var area = 0;
      for (j = 0; j < vs.length; j++) { var a0 = vs[j], a1 = vs[(j + 1) % vs.length]; area += a0[0] * a1[1] - a1[0] * a0[1]; }
      if (Math.abs(area) < 1e-9) continue;
      if (area < 0) vs.reverse();
      var n = vs.length;
      var S = { n: n, px: new Float64Array(n), py: new Float64Array(n), nx: new Float64Array(n), ny: new Float64Array(n),
        il2: new Float64Array(n), x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity,
        rock: (solidsIn[i].kind === 'rock' || solidsIn[i].kind === 'temple_stone' || solidsIn[i].kind === 'boulder'),
        boulder: solidsIn[i].kind === 'boulder',      // v5: offroad boulders -> tyre-dependent grip (stats.surfaceGrip.rock)
        ceiling: solidsIn[i].ceiling === true };
      for (j = 0; j < n; j++) {
        var v0 = vs[j], v1 = vs[(j + 1) % n];
        var ex = v1[0] - v0[0], ey = v1[1] - v0[1], len = Math.sqrt(ex * ex + ey * ey) || 1e-9;
        S.px[j] = v0[0]; S.py[j] = v0[1]; S.nx[j] = ey / len; S.ny[j] = -ex / len; S.il2[j] = 1 / (len * len);
        if (v0[0] < S.x0) S.x0 = v0[0]; if (v0[0] > S.x1) S.x1 = v0[0];
        if (v0[1] < S.y0) S.y0 = v0[1]; if (v0[1] > S.y1) S.y1 = v0[1];
      }
      solids.push(S);
      if (S.x0 < minX) minX = S.x0; if (S.x1 > maxX) maxX = S.x1; if (S.y0 < minY) minY = S.y0;
    }
    if (!isFinite(minX)) { minX = 0; maxX = 1; minY = 0; }
    var killY = num(level.killY, minY - 30);
    var wallBottom = Math.min(killY, minY) - 80;

    // segments (struct of arrays). Outward normal = left normal of a->b.
    var nSeg = 0;
    for (i = 0; i < chunks.length; i++) nSeg += chunks[i].pts.length + 1;
    var sax = new Float64Array(nSeg), say = new Float64Array(nSeg), sbx = new Float64Array(nSeg), sby = new Float64Array(nSeg);
    var snx = new Float64Array(nSeg), sny = new Float64Array(nSeg), sil2 = new Float64Array(nSeg);
    var sType = new Uint8Array(nSeg), sOwner = new Int32Array(nSeg), sPrev = new Uint8Array(nSeg), sStamp = new Int32Array(nSeg);
    var gx0 = minX - 4;
    var nb = Math.max(1, Math.ceil((maxX + 4 - gx0) / BUCKET_W) + 1);
    var buckets = new Array(nb);
    for (i = 0; i < nb; i++) buckets[i] = [];
    function bidx(x) { var b = Math.floor((x - gx0) / BUCKET_W); return b < 0 ? 0 : (b >= nb ? nb - 1 : b); }
    var si = 0;
    function addSeg(ax, ay, bx, by, type, owner, hasPrev) {
      var ex = bx - ax, ey = by - ay, len = Math.sqrt(ex * ex + ey * ey) || 1e-9;
      sax[si] = ax; say[si] = ay; sbx[si] = bx; sby[si] = by;
      snx[si] = -ey / len; sny[si] = ex / len; sil2[si] = 1 / (len * len);
      sType[si] = type; sOwner[si] = owner; sPrev[si] = hasPrev ? 1 : 0;
      var b0 = bidx(Math.min(ax, bx)), b1 = bidx(Math.max(ax, bx));
      for (var b = b0; b <= b1; b++) buckets[b].push(si);
      si++;
    }
    for (i = 0; i < chunks.length; i++) {
      var cp = chunks[i].pts, m = cp.length;
      addSeg(cp[0][0], wallBottom, cp[0][0], cp[0][1], 1, i, false);
      for (j = 0; j < m - 1; j++) addSeg(cp[j][0], cp[j][1], cp[j + 1][0], cp[j + 1][1], 0, i, true);
      addSeg(cp[m - 1][0], cp[m - 1][1], cp[m - 1][0], wallBottom, 1, i, true);
    }
    for (i = 0; i < solids.length; i++) {
      var sb0 = bidx(solids[i].x0), sb1 = bidx(solids[i].x1);
      for (k = sb0; k <= sb1; k++) buckets[k].push(-(i + 1));
    }

    // highest drivable surface at x (chunks + solid tops, tunnel ceilings excluded); null if there is a hole
    function groundAt(x) {
      var best = null, a, b2, y, t;
      for (var c = 0; c < chunks.length; c++) {
        var ch = chunks[c];
        if (x < ch.x0 || x > ch.x1) continue;
        var P = ch.pts, lo = 0, hi = P.length - 1;
        while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (P[mid][0] <= x) lo = mid; else hi = mid; }
        a = P[lo]; b2 = P[hi];
        t = (x - a[0]) / ((b2[0] - a[0]) || 1e-9);
        y = a[1] + (b2[1] - a[1]) * clamp(t, 0, 1);
        if (best === null || y > best) best = y;
      }
      for (var s = 0; s < solids.length; s++) {
        var so = solids[s];
        if (so.ceiling || x < so.x0 || x > so.x1) continue;     // tunnel roofs are not ground
        for (var e = 0; e < so.n; e++) {
          var e1 = (e + 1) % so.n, xa = so.px[e], xb = so.px[e1];
          if ((x < xa && x < xb) || (x > xa && x > xb)) continue;
          if (Math.abs(xb - xa) < 1e-9) y = Math.max(so.py[e], so.py[e1]);
          else y = so.py[e] + (so.py[e1] - so.py[e]) * (x - xa) / (xb - xa);
          if (best === null || y > best) best = y;
        }
      }
      return best;
    }

    return {
      chunks: chunks, solids: solids, buckets: buckets, nb: nb, gx0: gx0, killY: killY,
      sax: sax, say: say, sbx: sbx, sby: sby, snx: snx, sny: sny, sil2: sil2,
      sType: sType, sOwner: sOwner, sPrev: sPrev, sStamp: sStamp,
      solidStamp: new Int32Array(solids.length + 1), groundAt: groundAt, minX: minX, maxX: maxX
    };
  }

  // ------------------------------------------------------------------ sim
  function create(level, statsIn, opts) {
    level = level || {};
    opts = opts || {};
    var stats = statsIn || {};
    var def = level.def || {};
    var world = buildWorld(level);
    var geo = geometry(stats);

    // ---- stats (defensive defaults = stock bike)
    var drive = (stats.drive === 'rear' || stats.drive === 'awd') ? stats.drive : 'front';
    var topSpeed = Math.max(2, num(stats.topSpeed, 7));
    var totalMass = clamp(num(stats.mass, 95), 40, 400);
    var R = geo.wheelRadius;
    var grip = clamp(num(stats.grip, 0.75), 0.2, 2.5);
    var suspStiff = clamp(num(stats.suspStiffness, 0.8), 0, 1);
    var suspDamp = clamp(num(stats.suspDamping, 0.3), 0, 1);
    var travel = geo.travel;
    var driveMax = Math.max(0, num(stats.power, 28)) * K_TORQUE;
    var brakeMax = Math.max(0, num(stats.brake, 18)) * K_BRAKE;
    var brakeFrontOnly = !!stats.brakeFrontOnly;
    // v13 difficulty: opts.difficulty (profile or id) or the current RB.difficulty; Normale = 1 everywhere
    var dprof = null;
    try {
      if (opts.difficulty && typeof opts.difficulty === 'object') dprof = opts.difficulty;
      else if (RB.difficulty && RB.difficulty.profile) dprof = RB.difficulty.profile(typeof opts.difficulty === 'string' ? opts.difficulty : undefined);
    } catch (e) { dprof = null; }
    var dEnergyMax = clamp(num(dprof && dprof.energyMax, 1), 0.3, 3), dEnergyUse = clamp(num(dprof && dprof.energyUse, 1), 0.3, 3);
    var energyMax = Math.max(1, num(stats.energyMax, 45) * dEnergyMax);
    var energyUse = Math.max(0, num(stats.energyUse, 0.9) * dEnergyUse);
    // v13 "Follia" frames: a sail that turns any wind into thrust, a boat hull that skims over water
    var sailK = clamp(num(stats.sail, 0), 0, 3), skim = !!stats.waterSkim, skimming = false, skimT = 0;
    // v13 FURIA TOTALE: × power, × top speed, no damage (set from core via sim.setFury)
    var furyOn = false, furyT = 0, furyDur = 0;
    var FURY_POWER = 1.8, FURY_SPEED = 1.35;
    var hpMaxStat = Math.max(1, num(stats.hpMax, 70));
    var hpMax = hpMaxStat;
    var airControl = Math.max(0, num(stats.airControl, 25));
    // Phase A: every mode caps what armour can soak (Facile/Normale 75 %, Difficile 55 %, Estremo 40 %, Ultra 25 %)
    var armorCap = clamp(num(dprof && dprof.armorCap, 0.75), 0, 0.75);
    var armorReduce = clamp(num(stats.armorReduce, 0), 0, armorCap);
    var gRel = clamp(num(opts.gravity, num(level && level.gravity, 1)), 0.2, 2), capHits = 0;
    // World 3: level gravity (rt.gravity, 1 in worlds 1-2) and optional low-g fields rt.gravityZones [{x0, x1, g}]
    // (g = absolute multiplier). gAt(x) is the multiplier at x; G * gAt(x) is the gravity there.
    var gZones = [];
    if (level && level.gravityZones && level.gravityZones.length) {
      for (var gzi = 0; gzi < level.gravityZones.length; gzi++) {
        var gz = level.gravityZones[gzi];
        if (gz && isFinite(+gz.x0) && isFinite(+gz.x1) && +gz.x1 > +gz.x0) gZones.push({ x0: +gz.x0, x1: +gz.x1, g: clamp(num(gz.g, gRel), 0.2, 2) });
      }
    }
    function gAt(x) {
      for (var k = 0; k < gZones.length; k++) if (x >= gZones[k].x0 && x <= gZones[k].x1) return gZones[k].g;
      return gRel;
    }
    var gNow = gRel;
    // World 4: time fields rt.timeZones [{x0, x1, k}] (k < 1: everything hostile is slow, k > 1: fast), clock hammers
    // rt.hammers and moving ground rt.belts [{x0, x1, v}]. tkAt(x) = time factor of the hostiles for a bike at x.
    var tZones = [], hammers = [], belts = [];
    (level && level.timeZones || []).forEach(function (z) { if (z && +z.x1 > +z.x0) tZones.push({ x0: +z.x0, x1: +z.x1, k: clamp(num(z.k, 1), 0.2, 2) }); });
    (level && level.hammers || []).forEach(function (m) { if (m && isFinite(+m.x) && isFinite(+m.y)) hammers.push({ d: m, last: -1 }); });
    (level && level.belts || []).forEach(function (z) { if (z && +z.x1 > +z.x0) belts.push({ x0: +z.x0, x1: +z.x1, v: clamp(num(z.v, 0), -8, 8) }); });
    function tkAt(x) { for (var k = 0; k < tZones.length; k++) if (x >= tZones[k].x0 && x <= tZones[k].x1) return tZones[k].k; return 1; }
    function beltAt(x) { for (var k = 0; k < belts.length; k++) if (x >= belts[k].x0 && x <= belts[k].x1) return belts[k].v; return 0; }
    var GOLD_K = 0.45, golden = 0, tzNow = 1;
    var HAMMER_MODE = { facile: 0.7, normale: 1, difficile: 1.2, estremo: 1.4, ultra: 1.7 };
    // weather (core → sim.setWeather): grip factor of the road and an extra gust, 1 / 0 without weather
    var wxGrip = 1, wxGust = 0;
    // flips: a deliberate "pull" (fresh gas / brake press around or after take-off) spins the whole bike towards
    // a target rate. Stock 25 -> 14.5 rad/s^2 up to 5.3 rad/s, mid 65 -> 31 / 8.3, top 140 -> 62 / 12.5.
    // v3: quicker flips (stock 25 -> 33 rad/s^2 up to 10 rad/s): a 0.8 s jump fits a full backflip
    var flipAlpha = clamp(24 + 0.3 * airControl, 30, 66);
    var flipAlphaSoft = clamp(4 + 0.42 * airControl, 8, 62);   // v2 rate: taps and late corrections
    var flipW = clamp(8.5 + 0.05 * airControl, 9.5, 13.5);
    var extras = stats.extras || [];
    function has(x) { return extras.indexOf(x) >= 0; }
    var exSpikes = has('spikes'), exFlamer = has('flamer'), exWings = has('wings') || has('glider'), exMagnet = has('magnet'), exNitro = has('nitro');
    // World 3: the glider (stronger wings: a slower fall) and the grappling hook (once per ride: when the bike
    // would fall into the void, a hook yanks it onto the next ground)
    var exGlider = has('glider'), exGrapple = has('grapple'), grappleUsed = false, grap = null;
    var exRewind = has('rewind'), rewindUsed = false, rew = null, rewSafe = 0, trail = [], trailT = 0;   // world 4: the pocket watch
    var exNonna = has('nonnabot'), nonnaUsed = false;
    var softLanding = clamp(num(stats.softLanding, 0), 0, 1);
    // skill tree (skills.js applyStats): slower wear, quicker / longer dodge, a perfect dodge gives the next one back, one last stand per ride
    var wearK = WEAR_K * clamp(num(stats.wearMul, 1), 0.5, 1), dodgeDur = DODGE_T + clamp(num(stats.dodgeTAdd, 0), 0, 0.1), dodgeWait = DODGE_CD - clamp(num(stats.dodgeCdCut, 0), 0, 0.5);
    var dodgeRefund = Math.max(0, num(stats.dodgeRefund, 0)), lastStand = clamp(num(stats.lastStand, 0), 0, 0.3), lastUsed = false;
    // abilities of the high tiers: a wider reach, one push in the air per jump (two quick taps on the gas), blows that bounce off, one rebirth per ride
    var magnetAdd = clamp(num(stats.magnetAdd, 0), 0, 3), airPush = !!stats.airPush, airPushed = false, lidMax = clamp(num(stats.lid, 0), 0, 3) | 0, lidN = lidMax;
    var phoenix = clamp(num(stats.phoenix, 0), 0, 0.6), phoenixUsed = false;
    var boostDef = (stats.boost && num(stats.boost.max, 0) > 0) ? stats.boost : null;
    var boostMax = boostDef ? num(boostDef.max, 0) : 0;
    var boostForce = boostDef ? num(boostDef.force, 0) * (exNitro ? 1.3 : 1) : 0;
    var boostRegen = boostDef ? Math.max(0, num(boostDef.regen, 0)) : 0;
    var baseMu = 0.35 + 1.1 * grip;
    // ---- v5 "Fuoristrada": terrain surfaces + tank tracks
    // surfaceGrip: grip multiplier of the fitted tyres on 'rock' (boulder solids + rock zones), 'gravel' and 'mud'
    // zones, and how deep they sink into mud (rolling drag). Missing (old stats objects) = neutral.
    var sgIn = (stats.surfaceGrip && typeof stats.surfaceGrip === 'object') ? stats.surfaceGrip : {};
    var SG = { rock: clamp(num(sgIn.rock, 1), 0.2, 2.3), gravel: clamp(num(sgIn.gravel, 1), 0.2, 2.3), mud: clamp(num(sgIn.mud, 1), 0.2, 2.3), sink: clamp(num(sgIn.sink, 0.6), 0, 1.5) };
    // Tracks: the belt couples both wheels (gear constraint) and runs over three road wheels ("rollers") fixed to
    // the frame along the bottom run. The rollers are soft contacts that do not count as frame contact (no
    // scrape, no stuck) and push the bike along with the belt speed: the rear sprocket's spin is coupled into
    // their friction, so a boulder under the belly is climbed instead of hanging the bike up.
    var tracks = !!(stats.tracks || (stats.visual && stats.visual.tires === 'tracks'));
    var TRACK_SOFT = 0.72, TRACK_REACT = 0.5;                       // tracked wheels treat obstacles up to ~1.9 r as ramps (vs 1.4 r)
    if (tracks) { flipAlpha *= 0.78; flipAlphaSoft *= 0.78; flipW *= 0.85; }   // a fridge in the air
    var wheelMud = [0, 0];    var landThresh = 6 + travel * 24 + softLanding * 5;       // suspension travel decides which landings cost HP

    // ---- bodies. index 0 = chassis, 1 = rear wheel, 2 = front wheel
    var mW = clamp(totalMass * 0.09, 5, 16);
    var mC = totalMass - 2 * mW;
    var iC = mC * 0.38 * 0.38;
    var iW = 0.8 * mW * R * R;
    function body(m, I) { return { x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0, im: 1 / m, ii: 1 / I }; }
    var C = body(mC, iC), W0 = body(mW, iW), W1 = body(mW, iW);
    var bodies = [C, W0, W1], wheelsB = [W0, W1];
    var iTotal = iC + 2 * mW * (geo.wheelbase * geo.wheelbase / 4 + 0.09);   // whole bike about its centre (approx.)

    // ---- local geometry relative to the chassis COM
    var comX = geo.com.x, comY = geo.com.y;
    var wb = geo.wheelbase;
    var sagFrac = lerp(0.42, 0.25, suspStiff);
    var sag = travel * sagFrac;
    var zeta = lerp(0.3, 0.85, suspDamp);
    var bRear = wb / 2 + comX;                    // horizontal distance rear axle -> COM
    var shareFront = clamp(bRear / wb, 0.2, 0.8);
    var balanceA = Math.atan2(bRear, R - geo.axleY + comY);   // wheelie balance point (rad above the ground line)
    var joints = [];
    (function () {
      var axes = [[0.10, 0.995], [-0.28, 0.96]];
      var restX = [-wb / 2, wb / 2];
      for (var i = 0; i < 2; i++) {
        var ux = axes[i][0], uy = axes[i][1], l = Math.sqrt(ux * ux + uy * uy); ux /= l; uy /= l;
        var ms = mC * (i === 0 ? (1 - shareFront) : shareFront);
        var k = ms * G / sag;
        joints.push({
          ux: ux, uy: uy,
          ax: restX[i] - ux * sag - comX, ay: geo.axleY - uy * sag - comY,   // wheel centre at full extension (COM frame)
          k: k, d: 2 * zeta * Math.sqrt(k * ms),
          // per-substep
          wux: 0, wuy: 0, sAx: 0, sAy: 0, mAx: 0, mPerp: 0, gamma: 0, sBias: 0, sMass: 0, c: 0, cp: 0,
          sImp: 0, loImp: 0, upImp: 0, pBias: 0, brImp: 0, brMax: 0, brReact: 1
        });
      }
    })();
    var circ = [];   // chassis circles in COM frame; last = head
    (function () {
      for (var i = 0; i < geo.circles.length; i++) circ.push({ x: geo.circles[i].x - comX, y: geo.circles[i].y - comY, r: geo.circles[i].r, mu: 0.55 });
      circ.push({ x: geo.head.x - comX, y: geo.head.y - comY, r: geo.head.r, mu: 0.7 });
    })();
    var HEAD = circ.length - 1;
    var rollers = [], ROLL_R = 0.13;
    if (tracks) (function () {
      // road wheels along the bottom run, just above the line through the wheel bottoms at sag (the wheels carry
      // the bike on flat ground, the rollers take over on humps and while the suspension is compressed)
      var yb = geo.axleY - R + 0.035 + 0.12 * travel + ROLL_R;
      for (var k = 1; k <= 3; k++) rollers.push({ x: -wb / 2 + wb * k / 4 - comX, y: yb - comY });
    })();
    var rollT = 1, onR = false;
    // ---- contacts pool
    var contacts = [], nC = 0;
    for (var ci = 0; ci < 40; ci++) contacts.push({ b: null, bi: 0, cid: 0, nx: 0, ny: 0, rx: 0, ry: 0, rn: 0, rt: 0, sep: 0, mu: 0, kn: 0, kt: 0, jn: 0, jt: 0, bias: 0 });
    var cand = new Int32Array(256);
    var queryId = 1;

    // ---- level data
    var objects = level.objects || [];
    var startX = num(level.startX, world.minX + 2);
    var finishX = num(level.finishX, world.maxX - 2);
    var waterY = (typeof level.waterY === 'number' && isFinite(level.waterY)) ? level.waterY : null;
    var killY = world.killY;
    var chase = def.chase || null;
    // the great leap (level.leap): the road pushes every bike to the speed of the ramp, the flight follows its arc, and whoever falls short is caught
    // lp.s: 0 before, 1 in the air, 2 caught by the ledge, 3 done
    var leap = level.leap || level.flight || null, lp = { s: 0, n: 0, T: 0, t: 0, hang: 0, impact: 0, hold: 0, t0: 0, tL: 0 };

    // wind: def.wind = {base, gust, period, dir|vary (0..1 direction variability)}
    var windDef = (def.wind && typeof def.wind === 'object') ? def.wind : null;
    var windBase = windDef ? clamp(num(+windDef.base, 0), -WIND_MAX, WIND_MAX) : 0;
    var windGust = windDef ? clamp(Math.abs(num(+windDef.gust, 0)), 0, WIND_MAX) : 0;
    var windPeriod = windDef ? clamp(num(+windDef.period, 7), 1, 120) : 7;
    var windVary = windDef ? clamp(num(+windDef.vary, num(+windDef.variability, num(+windDef.dirVar, num(+windDef.dir, 0)))), 0, 1) : 0;

    // object buckets + triggers. Objects appended to level.objects later (bosses summoning wind zones, dropped
    // pickups ...) are indexed on the fly by syncObjects().
    var ogx0 = world.minX - 8;
    var onb = Math.max(1, Math.ceil((world.maxX + 8 - ogx0) / OBJ_W) + 1);
    var obuckets = new Array(onb);
    var objStamp = [], padCool = [], nIndexed = 0;
    var triggers = [], trigPtr = 0, stepId = 1;
    var windZones = [], rockZones = [];
    function obidx(x) { var b = Math.floor((x - ogx0) / OBJ_W); return b < 0 ? 0 : (b >= onb ? onb - 1 : b); }
    function zoneVec(o, out) {
      // windzone direction: explicit fx/fy (or vx/vy), else angle (rad), else dir / kind keyword, else an
      // up-and-forward blast ("force > 0 = up / right"). `force` is the wind speed of the blast in m/s.
      var f = clamp(num(+o.force, 10), -WIND_MAX, WIND_MAX), a = Math.abs(f);
      var fx = num(+o.fx, num(+o.vx, NaN)), fy = num(+o.fy, num(+o.vy, NaN));
      if (isFinite(fx) || isFinite(fy)) { out[0] = num(fx, 0); out[1] = num(fy, 0); }
      else if (typeof o.angle === 'number' && isFinite(o.angle)) { out[0] = Math.cos(o.angle) * f; out[1] = Math.sin(o.angle) * f; }
      else {
        switch (o.dir || o.kind) {
          case 'up': case 'updraft': case 'thermal': out[0] = 0; out[1] = a; break;
          case 'down': case 'downdraft': out[0] = 0; out[1] = -a; break;
          case 'right': case 'tail': case 'tailwind': out[0] = a; out[1] = 0; break;
          case 'left': case 'head': case 'headwind': out[0] = -a; out[1] = 0; break;
          case 'gust': case 'storm': case 'side': out[0] = f; out[1] = 0.15 * a; break;
          default: out[0] = 0.45 * f; out[1] = 0.9 * f; break;
        }
      }
      out[0] = clamp(out[0], -WIND_MAX, WIND_MAX); out[1] = clamp(out[1], -WIND_MAX, WIND_MAX);
    }
    function indexObject(i) {
      objStamp[i] = 0; padCool[i] = 0;
      var o = objects[i], b, hw;
      if (!o || !isFinite(o.x)) return;
      switch (o.type) {
        case 'fuel': case 'scrap': case 'crate': case 'barrel': case 'boost': case 'jackfruit': case 'stew':
          obuckets[obidx(o.x)].push(i); break;
        case 'oil': case 'spikes': case 'surface':
          hw = Math.max(0.5, num(o.w, 2)) / 2;
          for (b = obidx(o.x - hw); b <= obidx(o.x + hw); b++) obuckets[b].push(i);
          break;
        case 'windzone': windZones.push(o); break;
        case 'rockfall': rockZones.push(o); break;
        case 'quiz': case 'sign': case 'finish':
          var tr = { x: o.x, obj: o, kind: o.type }, at = triggers.length;
          while (at > trigPtr && triggers[at - 1].x > tr.x) at--;
          triggers.splice(at, 0, tr);
          break;
        default: break;   // 'checkpoint' (v1), 'trickramp', 'deco' ...: nothing to simulate
      }
    }
    function syncObjects() { while (nIndexed < objects.length) indexObject(nIndexed++); }
    (function () {
      var i;
      for (i = 0; i < onb; i++) obuckets[i] = [];
      var radio = def.radio || [];
      for (i = 0; i < radio.length; i++) if (radio[i] && isFinite(radio[i].x)) triggers.push({ x: +radio[i].x, obj: radio[i], kind: 'radio' });
      triggers.sort(function (a, b2) { return a.x - b2.x; });
      syncObjects();
    })();

    // ---- dynamic sim variables
    var t, energy, boost, boosting, boostLock, hp, throttle, lean, reverseMode, brakeHold;
    var airborne, airTime, airRot, flipsThisAir, groundedFor, flipCount;
    var gT = [0, 0], chassisT, onG = [false, false], chassisTouch, headTouch;
    var wheelMuScale = [1, 1], wheelSpike = [false, false], wheelRock = [false, false];
    var slopeA, maxX, checkpointX, crashed, crashReason, finished, outOfEnergy, emptyT, emptySent;
    var upsideT, stuckT, dmgCool, spikeAcc, chaseX, chaseT, frozen, inWater;
    // chaseHold: respawn grace (s) during which the chase stands still.
    // headStreak / lastHeadX / flipAssistCp: anti-loop assist. Respawns are deterministic, so a rider who keeps
    // the gas held back-flips onto the head at the same jump every time; from the second such crash in a row
    // the gas (lean-back) torque in the air is cut until the next checkpoint is reached.
    var chaseHold = 0, headStreak = 0, lastHeadX = null, flipAssistCp = null, crashX = 0;
    var inGas = 0, inBrake = 0, impactWheel = 0, impactBody = 0, lastNx = 0, lastNy = 1, tc = 1, abs = 1;
    var good = null, prevRefX = 0, prevRefY = 0;
    // v2 state
    var wear = { motor: 0, wheels: 0, frame: 0 }, wear0 = { motor: 0, wheels: 0, frame: 0 };
    var powerMul = 1, gripMul = 1, wobble = 0;
    var heat = 0, overheat = false, heatAcc = 0, sputter = false, sputT = 0, sputNext = 1, rngS = 1;
    var dizzy = 0, headCool = 0, headAcc = 0, scrapeAcc = 0, wheelImpAny = false, bodyImpAny = false;
    var windX = 0, windY = 0, windGlobal = 0, zv = [0, 0];
    var gasWas = false, brkWas = false, gasPressT = -9, brkPressT = -9, takeoffT = 0;
    var takeoffX = 0, takeoffY = 0, takeoffSpeed = 0, takeoffSent = true;
    var wheelieT = 0, stoppieT = 0, wheelieGap = 0, stoppieGap = 0, lastLanding = null;
    var rocks = [], rockId = 0, rockCool = 0;
    // v4: turbo ramps (armed by a 'boost' object with ramp:true) and the dodge
    var turboArmT = -9, turboVt = 0, turboObj = null, turboAir = false, turboA0 = 0, turboT0 = 0, turboTp = 1, arcRot = 0;
    var landSlopeP = null, predT = -9, predHc = 0.9;
    var dodgeT = 0, dodgeCd = 0, dodgeWas = false, dodgePerfect = false, dodgeN = 0;
    var api = null;
    function rnd() { rngS = (rngS * 1664525 + 1013904223) >>> 0; return rngS / 4294967296; }

    var state = {
      t: 0, x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0, airborne: false, airTime: 0,
      wheels: [{ x: 0, y: 0, angle: 0, r: R, onGround: false }, { x: 0, y: 0, angle: 0, r: R, onGround: false }],
      chassis: { x: 0, y: 0, angle: 0 },
      rider: { hip: { x: 0, y: 0 }, head: { x: 0, y: 0 }, lean: 0 },
      susp: [0, 0],
      energy: energyMax, energyMax: energyMax, boost: boostMax, boostMax: boostMax, boosting: false,
      hp: hpMax, hpMax: hpMax, throttle: 0, rpm: 0, distance: 0, progress: 0,
      crashed: false, crashReason: null, finished: false, outOfEnergy: false, chaseX: null,
      checkpointX: startX, flipCount: 0,
      // v2
      wear: wear, heat: 0, overheat: false, sputter: false, wobble: 0, dizzy: 0, powerMul: 1, gripMul: 1,
      wind: 0, windY: 0, windBase: 0,
      airRotation: 0, wheelie: 0, stoppie: 0, lastLanding: null, armorReduce: armorReduce,
      // v4
      turboAir: false, dodge: { active: false, t: 0, cd: 0, ready: true, perfect: false, n: 0 },
      // world 3: gravity multiplier here (1 in worlds 1-2), gravity in m/s², the grappling hook while it pulls
      gravity: gRel, g: G * gRel, grapple: null, grappleUsed: false,
      // world 4: time factor of everything hostile, seconds of "Ora d'oro" left, the pocket watch while it rewinds, belt speed under the wheels
      timeK: 1, golden: 0, rewind: null, rewindUsed: false, nonnabotUsed: false, beltV: 0
    };

    // ---- events (queued during a step, flushed afterwards)
    var evq = [];
    function emit(name, data) { evq.push(name, data); }
    function flush() {
      if (!evq.length) return;
      var q = evq; evq = [];
      var bus = RB.bus;
      if (!bus || !bus.emit) return;
      for (var i = 0; i < q.length; i += 2) bus.emit(q[i], q[i + 1]);
    }

    // ---- placement
    function findGround(x) {
      var y = world.groundAt(x);
      if (y !== null) return { x: x, y: y };
      for (var d = 0.5; d <= 60; d += 0.5) {
        y = world.groundAt(x - d); if (y !== null) return { x: x - d, y: y };
        y = world.groundAt(x + d); if (y !== null) return { x: x + d, y: y };
      }
      return { x: x, y: num(level.startY, 1) - 1 };
    }
    function placeAt(x) {
      var g = findGround(x);
      x = g.x;
      var ya = world.groundAt(x - wb / 2), yb = world.groundAt(x + wb / 2);
      if (ya === null) ya = g.y; if (yb === null) yb = g.y;
      var ang = clamp(Math.atan2(yb - ya, wb), -0.6, 0.6);
      var cs = Math.cos(ang), sn = Math.sin(ang);
      // reference point: above the higher of centre / mean ground, plus small drop
      var refY = Math.max(g.y, (ya + yb) / 2) + (R - geo.axleY) / Math.max(0.8, cs) + 0.10;
      C.a = ang; C.x = x + cs * comX - sn * comY; C.y = refY + sn * comX + cs * comY;
      C.vx = C.vy = C.w = 0;
      for (var i = 0; i < 2; i++) {
        var j = joints[i], Wb = wheelsB[i];
        var lx = j.ax + j.ux * sag, ly = j.ay + j.uy * sag;
        Wb.x = C.x + cs * lx - sn * ly; Wb.y = C.y + sn * lx + cs * ly;
        Wb.vx = Wb.vy = Wb.w = 0; Wb.a = 0;
      }
      slopeA = ang;
    }
    function resetDyn() {
      throttle = 0; lean = 0; reverseMode = false; brakeHold = 0; boosting = false; boostLock = false;
      airborne = false; airTime = 0; airRot = 0; flipsThisAir = 0; groundedFor = 1;
      gT[0] = gT[1] = 1; chassisT = 1; onG[0] = onG[1] = false; chassisTouch = false; headTouch = false;
      wheelMuScale[0] = wheelMuScale[1] = 1; wheelSpike[0] = wheelSpike[1] = false; wheelRock[0] = wheelRock[1] = false;
      wheelMud[0] = wheelMud[1] = 0; rollT = 1; onR = false;
      crashed = false; crashReason = null; outOfEnergy = false; emptyT = 0; emptySent = false;
      upsideT = 0; stuckT = 0; dmgCool = 0; spikeAcc = 0; frozen = false; inWater = false;
      impactWheel = 0; impactBody = 0; tc = 1; abs = 1; good = null;
      dizzy = 0; headCool = 0; headAcc = 0; scrapeAcc = 0; sputter = false; sputT = 0; sputNext = 1;
      gasWas = false; brkWas = false; gasPressT = -9; brkPressT = -9; takeoffT = t || 0; takeoffSent = true;
      wheelieT = 0; stoppieT = 0; wheelieGap = 0; stoppieGap = 0;
      turboArmT = -9; turboAir = false; arcRot = 0; landSlopeP = null; predT = -9;
      dodgeT = 0; dodgeCd = 0; dodgeWas = false; dodgePerfect = false;
    }
    // ---- wear (persistent damage). Stats from RB.parts.computeStats already contain the wear the ride starts
    // with (contract: Parts v2), so the live multipliers are relative to that starting wear. Pass
    // opts.pristineStats = true (or stats.wearApplied === false) if the stats are those of an unworn bike.
    function readWear() {
      var src = opts.wear || (RB.save && RB.save.wear) || null;
      wear.motor = clamp(num(src && +src.motor, 0), 0, 1);
      wear.wheels = clamp(num(src && +src.wheels, 0), 0, 1);
      wear.frame = clamp(num(src && +src.frame, 0), 0, 1);
      var pristine = opts.pristineStats === true || stats.wearApplied === false || stats.wear === null;
      var base = (stats.wear && typeof stats.wear === 'object') ? stats.wear : wear;
      wear0.motor = pristine ? 0 : clamp(num(+base.motor, 0), 0, 1);
      wear0.wheels = pristine ? 0 : clamp(num(+base.wheels, 0), 0, 1);
      wear0.frame = pristine ? 0 : clamp(num(+base.frame, 0), 0, 1);
      wearFx();
    }
    function wearFx() {
      powerMul = (1 - 0.5 * wear.motor) / (1 - 0.5 * wear0.motor);
      gripMul = (1 - 0.3 * wear.wheels) / (1 - 0.3 * wear0.wheels);
      hpMax = Math.max(1, hpMaxStat * (1 - 0.35 * wear.frame) / (1 - 0.35 * wear0.frame));
      wobble = clamp((wear.wheels - 0.3) / 0.7, 0, 1);
      if (hp > hpMax) hp = hpMax;
    }
    function addWear(zone, amount) {
      var dw = wearK * amount / hpMaxStat;
      if (zone === 'wheels') { wear.wheels += 0.8 * dw; wear.frame += 0.2 * dw; }
      else if (zone === 'motor') wear.motor += dw;
      else if (zone === 'rider') wear.frame += 0.15 * dw;
      else { wear.frame += 0.6 * dw; wear.motor += 0.4 * dw; }
      if (wear.motor > 1) wear.motor = 1; if (wear.wheels > 1) wear.wheels = 1; if (wear.frame > 1) wear.frame = 1;
      wearFx();
    }
    function fullReset() {
      var i;
      furyOn = false; furyT = 0; skimming = false; skimT = 0;
      lp.s = 0; lp.n = 0; lp.T = 0; lp.t = 0; lp.hold = 0; if (leap) leap.broken = false;
      golden = 0; tzNow = 1; lastUsed = false; rewindUsed = false; rew = null; rewSafe = 0; trail.length = 0; trailT = 0; nonnaUsed = false; grappleUsed = false; grap = null; lidN = lidMax; phoenixUsed = false; airPushed = false;
      for (i = 0; i < hammers.length; i++) hammers[i].last = -1;
      for (i = 0; i < objects.length; i++) {
        var o = objects[i]; if (!o) continue;
        if (o.dead) o.dead = false;
        if (o.exploded) o.exploded = false;
        if (o.triggered) o.triggered = false;
      }
      syncObjects();
      for (i = 0; i < padCool.length; i++) padCool[i] = 0;
      var radio = def.radio || [];
      for (i = 0; i < radio.length; i++) if (radio[i] && radio[i].triggered) radio[i].triggered = false;
      trigPtr = 0;
      rocks.length = 0; rockId = 0; rockCool = 0; rngS = ((num(def.seed, 7) | 0) * 2654435761 + 12345) >>> 0;
      heat = 0; overheat = false; heatAcc = 0; lastLanding = null;
      windX = 0; windY = 0; windGlobal = 0;
      if (api) api.finishLocked = false;
      t = 0;
      hp = Infinity; readWear();
      energy = energyMax; boost = boostMax; hp = hpMax; flipCount = 0; finished = false;
      checkpointX = startX; chaseX = null; chaseT = 0; chaseHold = 0; sm.s = 0; sm.k = 0; sm.caught = false; if (state) state.stormIn = null;
      headStreak = 0; lastHeadX = null; flipAssistCp = null;
      resetDyn();
      placeAt(startX);
      maxX = refX();
      prevRefX = refX(); prevRefY = refY();
      // triggers at or behind the spawn never fire
      while (trigPtr < triggers.length && triggers[trigPtr].x <= maxX - 0.5) trigPtr++;
      writeState();
    }
    function refX() { return C.x - (Math.cos(C.a) * comX - Math.sin(C.a) * comY); }
    function refY() { return C.y - (Math.sin(C.a) * comX + Math.cos(C.a) * comY); }

    // ---- crash / damage
    // world 4 pocket watch ("riavvolgi"): once per ride a deadly crash is undone and the bike is back on the last safe
    // spot about 2.5 s earlier, with at least 40 % HP, held still for a moment and untouchable for another 1.2 s
    function tryRewind() {
      if (!exRewind || rewindUsed || finished || !trail.length) return false;
      var i, e = trail[0], x0 = refX(), y0 = refY();
      for (i = trail.length - 1; i >= 0; i--) if (trail[i].t <= t - 2.5) { e = trail[i]; break; }
      var keepBoost = boost, wasEnergy = energy;
      resetDyn(); placeAt(e.x);
      boost = keepBoost; energy = Math.max(wasEnergy, 0.15 * energyMax);
      rewindUsed = true; hp = Math.max(hp, 0.4 * hpMax);
      rocks.length = 0;
      if (chaseX !== null) { chaseX = Math.min(chaseX, refX() - 25); chaseHold = 2.5; }
      prevRefX = refX(); prevRefY = refY(); trail.length = 0;
      rew = { t: 0.9, x0: x0, y0: y0, tx: refX(), ty: refY(), v: clamp(e.v * 0.6, 3, 9) }; rewSafe = 2.1;
      emit('rewind', { x: x0, y: y0, tx: rew.tx, ty: rew.ty });
      return true;
    }
    // skill "Fenice": the same way back for everyone without the watch, later in the ride too; it keeps the place, not the time
    function tryPhoenix() {
      if (!phoenix || phoenixUsed || finished || !trail.length) return false;
      var e = trail[trail.length - 1], x0 = refX(), y0 = refY(), keepBoost = boost, wasEnergy = energy;
      resetDyn(); placeAt(e.x);
      boost = keepBoost; energy = Math.max(wasEnergy, 0.15 * energyMax);
      phoenixUsed = true; hp = phoenix * hpMax; rocks.length = 0;
      if (chaseX !== null) { chaseX = Math.min(chaseX, refX() - 25); chaseHold = 2.5; }
      prevRefX = refX(); prevRefY = refY(); trail.length = 0;
      rew = { t: 0.9, x0: x0, y0: y0, tx: refX(), ty: refY(), v: clamp(e.v * 0.6, 3, 9), fire: true }; rewSafe = 2.4;
      emit('phoenix', { x: x0, y: y0, tx: rew.tx, ty: rew.ty });
      return true;
    }
    // skill "Doppio salto": the ceiling and the extra gravity of long flights stay as they are, the planned arcs are left alone
    function pushUp() {
      if (!airborne || airPushed || airTime < 0.12 || turboAir || lp.s || rew || crashed || finished || frozen) return;
      airPushed = true;
      for (var q = 0; q < 3; q++) bodies[q].vy = Math.max(bodies[q].vy, 0) + 4.6 * Math.sqrt(Math.max(0.2, gNow));
      emit('airPush', { x: refX(), y: refY() });
    }
    // the sandstorm as a scene (level.storm): the wall gains with the distance, swallows the rider at xi and lets go at xb. It costs a little integrity
    // when it catches a slow rider early, it never kills. sm.s: 0 waiting, 1 chasing, 2 inside, 3 behind the rider again
    var sm = { s: 0, k: 0, caught: false };
    function stormScene(rx, dt) {
      var g = level.storm, u, gap; if (!g || crashed) return;
      if (sm.s === 0 && rx >= g.x0 && rx < g.xb) { sm.s = 1; chaseX = rx - 62; }
      if (sm.s === 1) {
        u = clamp((rx - g.x0) / (g.xi - g.x0), 0, 1); gap = u < 0.16 ? 62 - 48 * (u / 0.16) : 14 - 9 * (u - 0.16) / 0.84;
        if (chaseHold > 0) chaseHold -= dt;
        else chaseX = Math.min(Math.max(chaseX + Math.min(6.5, 2 + 30 * u) * dt, rx - gap), rx + 9);
        sm.k = Math.max(sm.k, 0.15 + 0.85 * u);
        sm.caught = chaseX > rx + 1;
        if (sm.caught && !finished && hp > 0.3 * hpMax) hp = Math.max(0.3 * hpMax, hp - 0.015 * hpMax * dt);
        if (rx >= g.xi) { sm.s = 2; sm.caught = false; }
      } else if (sm.s === 2) {
        sm.k = 1; chaseX = Math.min(rx + 12, chaseX + 34 * dt);
        if (rx >= g.xb) { sm.s = 3; chaseX = rx - 1; }
      } else if (sm.s === 3) { sm.k = 0; if (chaseX !== null) { chaseX = Math.min(chaseX, g.xb - 1); if (rx - chaseX > 70) chaseX = null; } }
    }
    // caught by the ledge: a little integrity, then back to the run-up; never a crash
    function leapCatch() {
      lp.s = 2; lp.n++; lp.hold = lp.hang = 1.6; boosting = false;
      hp = Math.max(Math.min(Math.max(hp, 1), 0.12 * hpMax), hp - 0.08 * hpMax);
      var hx = refX(), hy = refY(), kh = hp, kb = boost, gx = leap.back, gy = world.groundAt(gx) || 0, dx = leap.x0 + 4.5 - gx, dy = leap.ledgeY - gy;
      resetDyn(); placeAt(gx); hp = kh; boost = kb;                 // sits upright on the ledge below the edge
      for (var q = 0; q < 3; q++) { bodies[q].x += dx; bodies[q].y += dy; }
      prevRefX = refX(); prevRefY = refY();
      emit('leapShort', { n: lp.n, x: hx, y: hy });
    }
    function leapSaves(reason) {
      if (!leap || reason === 'quiz' || lp.s === 2) return lp.s === 2;
      var x = refX();
      if (!(lp.s === 1 || (lp.s === 3 && t - lp.tL < 1.2) || (lp.s === 0 && x > leap.x0 - 1.5 && x < leap.x1 + 1))) return false;
      leapCatch(); return true;
    }
    function leapOff() {
      var vx0 = (C.vx * mC + (W0.vx + W1.vx) * mW) / totalMass, vy0 = (C.vy * mC + (W0.vy + W1.vy) * mW) / totalMass;
      if (vx0 * vx0 + vy0 * vy0 < 0.5 * leap.v * leap.v || inBrake > 0.3) return;         // too slow or braking: it falls short
      var la = leap.theta * Math.PI / 180, dvx = leap.v * Math.cos(la) - vx0, dvy = leap.v * Math.sin(la) - vy0;
      for (var q = 0; q < 3; q++) { bodies[q].vx += dvx; bodies[q].vy += dvy; }
      lp.s = 1; lp.t0 = t; lp.t = 0;
      var T = predictFlight(); lp.T = T > 0.5 ? T : leap.air;
      turboAir = true; turboT0 = t; turboA0 = C.a; turboTp = lp.T; arcRot = landSlopeP !== null ? landSlopeP - turboA0 : 0;
      emit('leapOff', { T: lp.T, x: refX(), y: refY() });
    }
    function setCrash(reason) {
      if (crashed || finished || rew) return;
      if (leapSaves(reason)) return;
      if (tryRewind() || (reason !== 'quiz' && tryPhoenix())) return;
      crashed = true; crashReason = reason; boosting = false; crashX = refX();
      emit('crash', { reason: reason, x: refX(), y: refY() });
    }
    // zone: 'motor' | 'wheels' | 'frame' | 'rider' (where it hit -> which wear zone suffers); armour reduces everything
    function damage(amount, zone, source, x, y) {
      if (crashed || finished || !(amount > 0) || !isFinite(amount)) return 0;
      if (rewSafe > 0) return 0;                              // the pocket watch just turned time back
      if (furyOn) return 0;                                   // FURIA TOTALE: nothing hurts
      amount *= (1 - armorReduce);
      if (leap && (lp.s === 1 || (lp.s === 3 && t - lp.tL < 1.2))) amount = Math.min(amount, 0.1 * hpMax);      // a crooked landing after the leap hurts, but never much
      zone = zone || 'frame';
      hp -= amount;
      addWear(zone, amount);
      emit('damage', { amount: amount, zone: zone, source: source || 'impact', x: isFinite(x) ? x : refX(), y: isFinite(y) ? y : refY(), hp: Math.max(0, hp) });
      if (hp <= 0) { hp = 0; blowUp(); }
      return amount;
    }
    // hp <= 0: the bike goes up in a fireball
    function blowUp() {
      if (crashed || finished) return;
      var x = refX(), y = refY();
      if (rew) return;
      if (lastStand > 0 && !lastUsed) {                       // "Cuore di Malta": the deadly blow leaves a bit of integrity, once per ride
        lastUsed = true; hp = lastStand * hpMax; rewSafe = Math.max(rewSafe, 1.2);
        emit('lastStand', { x: x, y: y, hp: hp });
        return;
      }
      if (tryRewind() || tryPhoenix()) return;
      setCrash('hp');
      emit('explode', { obj: { id: 'bike', type: 'bike', x: x, y: y, dead: true, exploded: true }, x: x, y: y, harmless: false, self: true, big: true });
      for (var i = 0; i < 3; i++) { bodies[i].vy += 4.5; bodies[i].vx *= 0.7; }
      spinAll(C.w >= 0 ? 3.5 : -3.5);
    }
    // v4: ballistic look-ahead of the current flight (gravity + air drag, no wind): where and when the wheels
    // meet the ground again, and that ground's slope. Sets landSlopeP / returns the flight time from now (or -1).
    function startGrapple() {
      var tx = null, dir = 1, k, gy;
      for (k = 2; k <= 90 && tx === null; k += 0.5) if (world.groundAt(C.x + k) !== null && world.groundAt(C.x + k + 2.5) !== null) tx = C.x + k + 2.5;
      if (tx === null) { dir = -1; for (k = 2; k <= 60 && tx === null; k += 0.5) if (world.groundAt(C.x - k) !== null && world.groundAt(C.x - k - 2.5) !== null) tx = C.x - k - 2.5; }
      if (tx === null) return;
      gy = world.groundAt(tx);
      var hc = (predHc > 0.2 && predHc < 2.5) ? predHc : R + 0.5;
      // two legs so the bike never cuts through the cliff it hangs under: straight up to the lip, then across onto it
      var ty = gy + hc + 0.4, dx = Math.abs(tx - C.x), dy = Math.abs(ty - C.y), T = clamp((dx + dy) / 38, 0.8, 1.6);
      var t1 = clamp(T * dy / Math.max(0.1, dx + dy), 0.15, T - 0.2);
      grap = { t: T - t1, t1: t1, x0: C.x, y0: C.y, tx: tx, ty: ty, dir: dir };
      grappleUsed = true;
      emit('grapple', { x: C.x, y: C.y, tx: tx, ty: grap.ty });
    }
    function predictFlight() {
      predT = t;
      var x = C.x, y = C.y, vx = C.vx, vy = C.vy, dt = 1 / 60, T = 0;
      if (!airborne) { predHc = C.y - Math.min(W0.y, W1.y) + R; if (!(predHc > 0.2 && predHc < 2.5)) predHc = R + 0.5; }
      var hc = predHc;
      var kd = DRAG / totalMass;
      for (var n = 0; n < 420; n++) {
        var v = Math.sqrt(vx * vx + vy * vy);
        if (lp.s === 1) kd = 0;
        vx -= kd * v * vx * dt; vy -= (G * gAt(x) + kd * v * vy) * dt;
        x += vx * dt; y += vy * dt; T += dt;
        if (y < killY) break;
        if (T < 0.06) continue;
        var gy = world.groundAt(x);
        if (gy !== null && y - gy <= hc) {
          var ga = world.groundAt(x - 0.6), gb = world.groundAt(x + 0.6);
          if (ga === null) ga = gy; if (gb === null) gb = gy;
          landSlopeP = clamp(Math.atan2(gb - ga, 1.2), -1.2, 1.2);
          return T;
        }
      }
      landSlopeP = null;
      return -1;
    }
    function turboTakeoff() {
      turboArmT = -9;
      var o = turboObj, vL = num(o && o.vL, 0), lx = num(o && o.lipX, -1e9);
      if (vL > 0 && refX() > lx - 1.5 && C.vx > 1) {
        // the regulator: whatever the motor did on the last metres of the face, the bike leaves the lip
        // at the design speed (vL .. vL*1.02) along the lip angle, so it flies the arc the landing was built for
        var vx0 = (C.vx * mC + (W0.vx + W1.vx) * mW) / totalMass, vy0 = (C.vy * mC + (W0.vy + W1.vy) * mW) / totalMass;
        var v0 = Math.sqrt(vx0 * vx0 + vy0 * vy0), v1 = clamp(v0, vL, vL * 1.02);
        var la = num(o.theta, 30) * Math.PI / 180;
        var dvx = v1 * Math.cos(la) - vx0, dvy = v1 * Math.sin(la) - vy0;
        for (var q = 0; q < 3; q++) { bodies[q].vx += dvx; bodies[q].vy += dvy; }
      }
      var T = predictFlight();
      if (T < 0.4 || landSlopeP === null) { turboAir = false; arcRot = 0; return; }
      turboAir = true; turboT0 = t; turboA0 = C.a; turboTp = T;
      arcRot = landSlopeP - turboA0;
      emit('turboAir', { airTime: T, x: refX(), y: refY() });
    }
    // rotate the whole bike (chassis + wheels as one rigid assembly) by a rate change, linear momentum kept
    function spinAll(dw) {
      var px = 0, py = 0, i, Wb, dvx, dvy;
      C.w += dw;
      for (i = 0; i < 2; i++) {
        Wb = wheelsB[i];
        dvx = -dw * (Wb.y - C.y); dvy = dw * (Wb.x - C.x);
        Wb.vx += dvx; Wb.vy += dvy; px += dvx; py += dvy;
      }
      px *= mW / totalMass; py *= mW / totalMass;
      for (i = 0; i < 3; i++) { bodies[i].vx -= px; bodies[i].vy -= py; }
    }

    // ---- collision detection
    function addContact(b, bi, cid, cx, cy, rad, nx, ny, sep, mu) {
      if (nC >= contacts.length) return null;
      var c = contacts[nC++];
      c.b = b; c.bi = bi; c.cid = cid; c.nx = nx; c.ny = ny; c.sep = sep; c.mu = mu;
      c.rx = cx - nx * rad - b.x; c.ry = cy - ny * rad - b.y;
      c.jn = 0; c.jt = 0;
      return c;
    }
    // Tyres are soft: a wheel meeting a LOW obstacle (kerb, step, small rock; height q = h / wheelRadius)
    // gets a contact normal tilted towards "up", as if the obstacle were a gentle ramp, so it rolls over
    // instead of being launched or stopped dead. Obstacles higher than ~1.4 r keep their true normal.
    function addSoftContact(b, bi, cid, cx, cy, rad, nx, ny, sep, mu, q) {
      if (tracks && bi > 0) q = bi === 3 ? q * rad / R * TRACK_SOFT : q * TRACK_SOFT;   // rollers: measured in belt radii
      if (bi > 0 && ny > -0.01 && q < 1.4) {
        // the faster the wheel, the flatter the virtual ramp: the upward kick stays around 3 m/s
        var vh = b.vx < 0 ? -b.vx : b.vx;
        var low = vh > 7.1 ? Math.max(0.1, 3.2 / vh) : 0.45;
        var ratioMax = q <= 0.8 ? low : low + (3 - low) * (q - 0.8) / 0.6;
        var ax = nx < 0 ? -nx : nx;
        if (ax > ratioMax * ny) {
          var l = Math.sqrt(ratioMax * ratioMax + 1);
          nx = (nx < 0 ? -ratioMax : ratioMax) / l; ny = 1 / l;
        }
      }
      return addContact(b, bi, cid, cx, cy, rad, nx, ny, sep, mu);
    }
    function collideCircle(b, bi, cid, cx, cy, rad, mu) {
      var Rm = rad + MARGIN;
      var bkts = world.buckets, gx0 = world.gx0, nb = world.nb;
      var b0 = Math.floor((cx - Rm - gx0) / BUCKET_W), b1 = Math.floor((cx + Rm - gx0) / BUCKET_W);
      if (b1 < 0 || b0 >= nb) return;
      if (b0 < 0) b0 = 0; if (b1 >= nb) b1 = nb - 1;
      var q = ++queryId, nCand = 0, i, k, id;
      var sax = world.sax, say = world.say, sbx = world.sbx, sby = world.sby, snx = world.snx, sny = world.sny, sil2 = world.sil2;
      var sType = world.sType, sOwner = world.sOwner, sStamp = world.sStamp, solidStamp = world.solidStamp;
      for (var bb = b0; bb <= b1; bb++) {
        var list = bkts[bb];
        for (k = 0; k < list.length; k++) {
          id = list[k];
          if (id >= 0) {
            if (sStamp[id] !== q) { sStamp[id] = q; if (nCand < 256) cand[nCand++] = id; }
          } else {
            var sidx = -id - 1;
            if (solidStamp[sidx] !== q) { solidStamp[sidx] = q; collideSolid(world.solids[sidx], b, bi, cid, cx, cy, rad, mu); }
          }
        }
      }
      // pass 1: is the centre inside a chunk (below its surface)?
      var inside = -1;
      for (k = 0; k < nCand; k++) {
        i = cand[k];
        if (sType[i] !== 0 || cx < sax[i] || cx >= sbx[i]) continue;
        var ys = say[i] + (cx - sax[i]) * (sby[i] - say[i]) / (sbx[i] - sax[i]);
        if (cy < ys) {
          inside = sOwner[i];
          var ch = world.chunks[inside];
          var dS = -((cx - sax[i]) * snx[i] + (cy - say[i]) * sny[i]);
          var dL = cx - ch.x0, dR = ch.x1 - cx;
          if (dL < dS && dL <= dR && dL < 0.6) addContact(b, bi, cid, cx, cy, rad, -1, 0, -(rad + dL), mu);
          else if (dR < dS && dR < dL && dR < 0.6) addContact(b, bi, cid, cx, cy, rad, 1, 0, -(rad + dR), mu);
          else addContact(b, bi, cid, cx, cy, rad, snx[i], sny[i], -(rad + dS), mu);
          break;
        }
      }
      // pass 2: closest features of the other segments
      for (k = 0; k < nCand; k++) {
        i = cand[k];
        if (sOwner[i] === inside) continue;
        var ax = sax[i], ay = say[i];
        var ex = sbx[i] - ax, ey = sby[i] - ay, px = cx - ax, py = cy - ay;
        var tt = (px * ex + py * ey) * sil2[i];
        if (tt >= 1) continue;                       // vertex b belongs to the next segment
        if (tt <= 0) {
          if (world.sPrev[i]) {                      // vertex region only if beyond the previous segment too
            var p = i - 1;
            var tp = ((cx - sax[p]) * (sbx[p] - sax[p]) + (cy - say[p]) * (sby[p] - say[p])) * sil2[p];
            if (tp < 1) continue;
          }
          var d2 = px * px + py * py;
          if (d2 >= Rm * Rm) continue;
          var dist = Math.sqrt(d2);
          if (dist > 1e-7) addSoftContact(b, bi, cid, cx, cy, rad, px / dist, py / dist, dist - rad, mu, 1 - py / dist);
          else addContact(b, bi, cid, cx, cy, rad, 0, 1, -rad, mu);
        } else {
          var s = px * snx[i] + py * sny[i];
          if (s < 0 || s >= Rm) continue;
          if (sType[i] === 1 && bi > 0) {
            // a wheel that meets the top of a cliff wall just below the lip rolls up over it like a kerb
            var topY = say[i] > sby[i] ? say[i] : sby[i];
            addSoftContact(b, bi, cid, cx, cy, rad, snx[i], sny[i], s - rad, mu, (topY - (cy - rad)) / rad);
          } else addContact(b, bi, cid, cx, cy, rad, snx[i], sny[i], s - rad, mu);
        }
      }
    }
    function collideSolid(S, b, bi, cid, cx, cy, rad, mu) {
      var Rm = rad + MARGIN;
      if (cx < S.x0 - Rm || cx > S.x1 + Rm || cy < S.y0 - Rm || cy > S.y1 + Rm) return;
      var n = S.n, best = -Infinity, bi2 = -1, e, s;
      for (e = 0; e < n; e++) {
        s = (cx - S.px[e]) * S.nx[e] + (cy - S.py[e]) * S.ny[e];
        if (s > Rm) return;
        if (s > best) { best = s; bi2 = e; }
      }
      var c = null, q = (S.y1 - (cy - rad)) / rad;
      if (best < 0) {
        c = addSoftContact(b, bi, cid, cx, cy, rad, S.nx[bi2], S.ny[bi2], best - rad, mu, q);
      } else {
        var e1 = (bi2 + 1) % n;
        var ax = S.px[bi2], ay = S.py[bi2], ex = S.px[e1] - ax, ey = S.py[e1] - ay;
        var tt = ((cx - ax) * ex + (cy - ay) * ey) * S.il2[bi2];
        if (tt > 0 && tt < 1) {
          c = addSoftContact(b, bi, cid, cx, cy, rad, S.nx[bi2], S.ny[bi2], best - rad, mu, q);
        } else {
          var vx = tt <= 0 ? ax : S.px[e1], vy = tt <= 0 ? ay : S.py[e1];
          var dx = cx - vx, dy = cy - vy, d2 = dx * dx + dy * dy;
          if (d2 >= Rm * Rm) return;
          var dist = Math.sqrt(d2);
          if (dist > 1e-7) c = addSoftContact(b, bi, cid, cx, cy, rad, dx / dist, dy / dist, dist - rad, mu, q);
          else c = addContact(b, bi, cid, cx, cy, rad, S.nx[bi2], S.ny[bi2], -rad, mu);
        }
      }
      // boulders are rock whatever surface zone the wheel is in (the zone describes the ground between them)
      if (c && bi > 0 && S.boulder) c.mu *= SG.rock / (bi < 3 ? wheelMuScale[bi - 1] : 0.5 * (wheelMuScale[0] + wheelMuScale[1]));
      if (c && bi > 0 && bi < 3 && S.rock) wheelRock[bi - 1] = true;
    }

    // ---- one substep
    function substep(h) {
      var i, k, c, j, Wb, b;
      var cs = Math.cos(C.a), sn = Math.sin(C.a);
      var invH = 1 / h;
      var active = !crashed && !finished;
      var gas = active ? inGas : 0, brk = active ? inBrake : (finished ? 0.7 : 0);
      // world 3 grappling hook: falling into the void (below every ground, nothing underneath) -> hook the next ground
      if (exGrapple && !grappleUsed && !grap && active && airborne && C.vy < -2 && C.y < killY + 10 && world.groundAt(C.x) === null) startGrapple();

      // ----- external forces
      // Phase A: the wings only slow a fall (no lift while climbing)
      var gScale = (exWings && airborne && gas > 0.1 && active && C.vy < 0) ? (exGlider ? 0.42 : 0.6) : 1;
      var gMul = gAt(C.x), Gs = G * gMul; gNow = gMul;
      var sp = Math.sqrt(C.vx * C.vx + C.vy * C.vy);
      // aero drag relative to the moving air: strong in the air (the rider is a sail), modest on the ground
      var wax = windX * (airborne ? (exWings ? 2.1 : WIND_AIR) : WIND_GROUND);
      if (sailK > 0 && windX * C.vx < 0) wax *= Math.max(0.2, 1 - 0.35 * sailK);   // the sail feathers into a headwind
      var way = windY * (airborne ? ((exWings && windY < 0) ? 2.6 : 1.4) : 0.25);   // Phase A: wings never catch an updraft
      var rvx = wax - C.vx, rvy = way - C.vy, rsp = Math.sqrt(rvx * rvx + rvy * rvy);
      var dragF = Math.min(0.2, DRAG * rsp / totalMass * h);
      if (airborne && (wax !== 0 || way !== 0)) {
        // the wind grabs the rider above the centre of mass: gusts tip the bike a little
        var dFx = DRAG * (rsp * rvx + sp * C.vx), dFy = DRAG * (rsp * rvy + sp * C.vy);
        C.w += clamp((-sn * dFy - cs * dFx) * 0.04 * C.ii, -3, 3) * h;
      }
      var bax = 0, bay = 0;
      if (boosting) {
        var bf = boostForce * clamp((1.5 * topSpeed + 3 - (C.vx * cs + C.vy * sn)) / (0.35 * topSpeed + 3), 0.1, 1) / totalMass * h;
        // Phase A: a rocket in the air pushes at 35 % only (after a short grace, so the launch off a lip is unchanged)
        if (airborne) bf *= 1 - (1 - AIR_THRUST) * clamp((airTime - AIR_GRACE) / 0.3, 0, 1);
        bax = cs * bf; bay = sn * bf;
      }
      // Phase A "no flying over levels": above the ceiling (CAP_T over the terrain below, CAP_J over the take-off
      // point, whichever is higher) a smooth, strong down-force; after AIR_T0 s in the air extra gravity
      var gExtra = 0;
      if (airborne && !finished) {
        // (low gravity: jumps are designed higher and longer, so the ceiling and the air time scale with 1/g)
        var gUnder = world.groundAt(C.x), ceil = takeoffY + CAP_J / gMul;
        if (gUnder !== null && gUnder + CAP_T / gMul > ceil) ceil = gUnder + CAP_T / gMul;
        var over = C.y - ceil;
        if (over > 0) {
          gExtra += Gs * (0.6 + 2.2 * clamp(over / 2.5, 0, 1));
          if (C.vy > 0) gExtra += C.vy * 6;
          capHits++;
        }
        // (a natural, unpowered descent is left alone: designed long flights stay exactly as they were)
        if (airTime > AIR_T0 / gMul && (C.vy > 0 || boosting)) gExtra += Gs * 0.9 * clamp((airTime - AIR_T0 / gMul) / 0.8, 0, 1);
      }
      if (sailK > 0 && active && !airborne) {
        // "Full Dune Mode": the sail tacks, so wind from any side becomes forward thrust (more with gas)
        var sa = sailK * Math.min(Math.abs(windX), WIND_MAX) * (gas > 0.1 ? 0.42 : 0.15) * clamp((1.3 * topSpeed - Math.abs(C.vx)) / (0.4 * topSpeed), 0, 1) * h;
        bax += cs * sa; bay += sn * sa;
      }
      if ((sm.s === 1 || sm.s === 2) && C.vx > 17 && (onG[0] || onG[1])) {            // deep sand: nobody simply races away from the storm
        var smd = Math.min(14, (C.vx - 17) * 2.2) * h; for (i = 0; i < 3; i++) bodies[i].vx -= smd;
      }
      if (leap && lp.s < 2 && active) {
        if (lp.s === 1 && airborne) { gScale = 1; gExtra = 0; bax = bay = 0; dragF = 0; }                  // the planned arc: no wind, no engine, no wings
        else if (lp.s === 0 && brk < 0.3 && C.x > leap.strip0 - (C.vx > leap.v ? 12 : 0) && C.x < leap.x0 + 0.6 && (onG[0] || onG[1])) {
          // the long launch plate: it pulls slow bikes up and holds fast ones back, so that all of them leave the edge at the same speed
          var lvs = C.vx * cs + C.vy * sn, lpd = Math.max(0.7, leap.x0 - refX());
          var lpa = clamp((leap.v * leap.v + 2 * Gs * Math.max(0, leap.y0 + 0.5 - refY()) - lvs * lvs) / (2 * lpd), -80, 26 + 12 * Math.min(lp.n, 4)) * h;
          for (i = 0; i < 3; i++) { bodies[i].vx += cs * lpa; bodies[i].vy += sn * lpa; }
          W0.w -= lpa / R; W1.w -= lpa / R;
        } else if (lp.s === 0 && airborne && refX() > leap.x0 - 0.2 && refX() < leap.x0 + 4) leapOff();     // the wheels had already left the plate
      }
      for (i = 0; i < 3; i++) {
        b = bodies[i];
        b.vy -= (Gs * gScale + gExtra) * h;
        b.vx += (wax - b.vx) * dragF + bax; b.vy += (way - b.vy) * dragF + bay;
        if (skimming && i > 0 && waterY !== null) {              // luzzu hull: the wheels plane on the water
          var dep = waterY - (b.y - R);
          if (dep > 0) { b.vy = Math.max(b.vy, dep * 9); b.vx *= (1 - Math.min(0.2, 0.25 * h)); if (gas > 0.1 && C.vx < topSpeed * 0.9) b.vx += gas * 7 * h; }
        }
        if (inWater && waterY !== null && b.y < waterY) {       // sink slowly
          b.vy += G * 0.86 * h;
          var wd = 1 - Math.min(0.5, 3.5 * h);
          b.vx *= wd; b.vy *= wd; b.w *= wd;
        }
      }

      if (grap) {
        // the hook reels the whole bike in along a straight line (rigid translation, levelled out)
        var up = grap.t1 > 0, rem = Math.max(up ? grap.t1 : grap.t, h);
        var gvx = clamp(((up ? grap.x0 : grap.tx) - C.x) / rem, -45, 45), gvy = clamp((grap.ty - C.y) / rem, -45, 45);
        for (i = 0; i < 3; i++) { bodies[i].vx = gvx; bodies[i].vy = gvy; }
        C.w = clamp(-C.a * 6, -6, 6);
        if (up) grap.t1 -= h; else grap.t -= h;
        if (grap.t <= 0) { for (i = 0; i < 3; i++) { bodies[i].vx = grap.dir * 5; bodies[i].vy = 0; } grap = null; }
      }
      // v5: mud sucks at the tyres: a drag force on every wheel standing in it (deep-sinking city tyres most,
      // and the faster the more); it acts on the bike directly, so even a spinning tyre cannot skate over it
      if (wheelMud[0] + wheelMud[1] > 0) {
        for (i = 0; i < 2; i++) {
          if (!wheelMud[i] || !onG[i]) continue;
          b = wheelsB[i];
          var mv = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
          if (mv < 1e-4) continue;
          var mdv = Math.min(mv * mW / totalMass * 2, 0.5 * totalMass / mW * SG.sink * (MUD_K0 + MUD_K1 * mv) * h);
          b.vx -= b.vx / mv * mdv; b.vy -= b.vy / mv * mdv;
        }
      }

      // ----- rider lean / air control
      var leanIn = gas - brk;
      if (gScale < 1) {
        // gliding on the wings: they act like a tail and keep the bike pointing along its flight path
        var fa = Math.atan2(C.vy, Math.max(4, C.vx)) * 0.6 + 0.12;
        var da = C.a - fa; da -= TWO_PI * Math.round(da / TWO_PI);
        C.w += (-9 * da - 4.5 * C.w) * h;
        leanIn = -brk;
      }
      var assist = false;
      if (flipAssistCp !== null && checkpointX > flipAssistCp) { flipAssistCp = null; headStreak = 0; lastHeadX = null; }
      // A deliberate pull - gas (back) or brake (front) pressed anew around or after take-off - is a flip:
      // the whole bike is spun towards flipW. Gas simply held from the ground keeps the gentle v1 lean, so a
      // rider who never lets go of the throttle is not thrown onto the helmet at every jump.
      var pull = 0;
      if (active && airborne && gScale === 1) {
        if (leanIn > 0.3 && gas > 0.5 && gasPressT >= takeoffT - PUMP_WINDOW) pull = 1;
        else if (leanIn < -0.3 && brk > 0.5 && brkPressT >= takeoffT - PUMP_WINDOW) pull = -1;
      }
      if (pull !== 0) {
        var since = t - Math.max(pull > 0 ? gasPressT : brkPressT, takeoffT);
        var auth = clamp(since / 0.12, 0, 1) * clamp((airTime - 0.08) / 0.12, 0, 1) * (dizzy > 0 ? 0.5 : 1);
        // v3: a press early in the flight that is held on is a real flip -> fast spin; quick taps and
        // presses late in the flight stay gentle corrections
        var pressAt = (pull > 0 ? gasPressT : brkPressT) - takeoffT;
        var alphaP = (pressAt < 0.45 && since > 0.1) ? flipAlpha : flipAlphaSoft;
        var need = pull * flipW - C.w;
        if (need * pull > 0 && auth > 0) spinAll(pull * Math.min(alphaP * auth * h, need * pull));
      }
      // v4: a turbo-ramp flight is flown by the ramp: hands off or the throttle merely held from the ground, the bike
      // follows its arc and meets the landing slope wheels first. A fresh press (pull) still flips it.
      var turboHold = turboAir && airborne && active && gScale === 1 && pull === 0;
      if (pull === 0 && !turboHold && active && leanIn !== 0) {
        // full airControl torque in the air, but it fades in over the first moments of a flight so that
        // short hops with the gas held do not rotate the bike; long jumps give full authority (flips!)
        var kLean = airborne ? K_AIR * clamp((airTime - 0.35) / 0.9, 0.1, 1) * (dizzy > 0 ? 0.5 : 1) : 0.4;
        if (airborne && leanIn > 0 && flipAssistCp !== null) {
          // anti-loop assist: weaker lean-back with every further identical crash, none from the fourth
          assist = true;
          kLean *= headStreak >= 4 ? 0 : headStreak === 3 ? 0.2 : 0.4;
        }
        if (!(leanIn > 0 && C.w > 6.5) && !(leanIn < 0 && C.w < -6.5)) C.w += airControl * leanIn * kLean * C.ii * h;
      }
      // v3 landing assist: hands off after a real flip rotation -> the bike is steered onto the nearest
      // wheels-down attitude (past half a turn it completes the flip, before that it rolls back)
      var landAssist = false;
      if (turboHold) {
        // the target attitude swings from the take-off angle to the predicted landing slope over 75 % of the
        // planned flight; after a real flip rotation it acts like the landing assist (complete or roll back)
        var tu = clamp((t - turboT0) / (0.75 * turboTp), 0, 1);
        var aL = landSlopeP !== null ? landSlopeP : turboA0 + arcRot;
        var tg = turboA0 + (aL + 0.05 - turboA0) * tu;
        var ff = tu < 1 ? (aL + 0.05 - turboA0) / (0.75 * turboTp) : 0;
        var le2 = C.a - tg; le2 -= TWO_PI * Math.round(le2 / TWO_PI);
        var spun = airRot - arcRot;
        var aMax = (spun > LAND_ASSIST_ROT || spun < -LAND_ASSIST_ROT) ? LAND_ASSIST_A : TURBO_A;
        var tw2 = clamp(-LAND_ASSIST_K * le2 + ff, -flipW, flipW);
        spinAll(clamp(tw2 - C.w, -aMax * h, aMax * h));
        landAssist = true;
      } else if (airborne && active && pull === 0 && gScale === 1 && leanIn === 0 && dizzy <= 0 &&
          (airRot > LAND_ASSIST_ROT || airRot < -LAND_ASSIST_ROT)) {
        var le = C.a - (landSlopeP !== null ? landSlopeP : slopeA); le -= TWO_PI * Math.round(le / TWO_PI);
        var tw = clamp(-LAND_ASSIST_K * le, -flipW, flipW);
        var dwa = clamp(tw - C.w, -LAND_ASSIST_A * h, LAND_ASSIST_A * h);
        spinAll(dwa);
        landAssist = true;
      }
      // hands off: the rider steadies the bike (fast spins are caught harder: release in time to land a flip)
      if (airborne && pull === 0 && !landAssist) {
        if (leanIn === 0 && active && (C.w > 0.8 || C.w < -0.8)) spinAll((C.w > 0 ? -1 : 1) * Math.min(0.6 * flipAlpha * h, Math.abs(C.w) - 0.8));
        C.w *= (1 - Math.min(0.5, ((leanIn === 0 || assist) ? 1.4 : 0.25) * h));
      }
      else if (onG[0] !== onG[1] && active) C.w *= (1 - Math.min(0.5, 2.0 * h));      // rider steadies the bike

      // ----- traction-control (wheelie) and anti-endo helpers
      var rel = C.a - slopeA;
      rel -= TWO_PI * Math.round(rel / TWO_PI);
      tc = 1; abs = 1;
      if (onG[0] && !onG[1] && drive !== 'front') tc = clamp(1 - (rel + 0.2 * C.w - 0.1 * balanceA) / (0.45 * balanceA), -0.5, 1);
      // the rider throws their weight forward when the front comes up under power
      if (tc < 1 && throttle > 0 && active) C.w -= (1 - Math.max(tc, 0)) * throttle * totalMass * G * 0.18 * C.ii * h;
      // anti nose-over: ease the front brake as the rear comes up (the lone left lever lets it rise further)
      if (onG[1] && !onG[0]) {
        var en = -rel - 0.25 * C.w;
        abs = brakeFrontOnly ? clamp(1 - (en - 0.2) / 0.35, 0, 1) : clamp(1 - (en - 0.06) / 0.3, 0, 1);
      }

      // ----- drive / brake torques (worn motor: less power, sputtering, overheating)
      var drvMul = powerMul * (sputter ? 0.15 : 1) * (overheat ? 0.6 : 1) * (dizzy > 0.6 ? 0.7 : 1) * (furyOn ? FURY_POWER : 1);
      var tsDrive = furyOn ? topSpeed * FURY_SPEED : topSpeed;
      for (i = 0; i < 2; i++) {
        Wb = wheelsB[i]; j = joints[i];
        var driven = (drive === 'awd') || (drive === 'rear' ? i === 0 : i === 1);
        var share = drive === 'awd' ? (i === 0 ? 0.7 : 0.45) : 1;   // v13: AWD = most torque at the rear plus a helping front wheel (x1.15)
        var ws = -Wb.w * R;
        var tau = 0;
        if (driven && throttle > 0 && active) {
          tau = driveMax * drvMul * share * throttle * clamp((1.06 - ws / tsDrive) / 0.36, 0, 1);
          if (i === 0) tau = tc >= 0 ? tau * tc : driveMax * drvMul * share * throttle * tc;   // tc < 0: motor-brakes the wheelie down
        } else if (driven && reverseMode && active) {
          tau = -driveMax * 0.4 * share * brk * clamp((ws + 3.0) / 1.5, 0, 1);
        }
        // tracks: the long belt footprint holds the nose down (far less wheelie torque on the chassis)
        var react = (onG[i] || onR) ? (tracks ? TRACK_REACT : 1) : 0.12;
        if (tau !== 0) { Wb.w -= tau * Wb.ii * h; C.w += tau * C.ii * h * react; }
        // rolling resistance + engine braking (never reverses the spin)
        if (onG[i]) {
          var rt = 0.02 * totalMass * G * 0.5 * R * (tracks ? 1.7 : 1);
          if (driven && throttle <= 0 && !reverseMode) rt += Math.min(0.08 * driveMax, totalMass * 0.35 * R) * share;   // engine braking
          if (energy <= 0 && active) rt += totalMass * 0.3 * R;                                                    // dead motor drags
          var dw = rt * Wb.ii * h;
          if (Wb.w > dw) Wb.w -= dw; else if (Wb.w < -dw) Wb.w += dw; else Wb.w = 0;
        } else {
          Wb.w *= (1 - Math.min(0.5, 0.35 * h));
        }
        // brake
        var tb = 0;
        if (brk > 0 && !reverseMode) {
          if (finished) tb = Math.max(brakeMax, 160) * brk;
          else if (brakeFrontOnly) tb = (i === 1) ? brakeMax * 0.5 * brk * abs : 0;   // one lever, squeezed hard
          else tb = brakeMax * brk * (i === 1 ? 0.6 * abs : 0.5);
        }
        j.brMax = tb * h; j.brImp = 0; j.brReact = react;
      }

      // ----- contacts
      nC = 0;
      wheelRock[0] = wheelRock[1] = false;
      for (i = 0; i < 2; i++) {
        Wb = wheelsB[i];
        var wmu = baseMu * gripMul * wheelMuScale[i];
        if (wobble > 0) {
          // buckled wheel: it hops once per turn and its grip comes and goes
          var wsn = Math.sin(Wb.a), wk = wobble * clamp(Math.abs(Wb.w) * R / 8, 0, 1);
          if (onG[i]) Wb.vy += 16 * wk * wsn * h;
          wmu *= 1 - 0.25 * wk * (0.5 + 0.5 * wsn);
        }
        collideCircle(Wb, i + 1, 0, Wb.x, Wb.y, R, wmu);
      }
      for (i = 0; i < circ.length; i++) {
        var cc = circ[i];
        var lx = cc.x, ly = cc.y;
        if (i === HEAD) { lx -= 0.16 * lean; ly -= 0.04 * Math.abs(lean); }
        collideCircle(C, 0, i, C.x + cs * lx - sn * ly, C.y + sn * lx + cs * ly, cc.r, cc.mu);
      }
      if (tracks && cs > -0.2) {
        var rmu = baseMu * gripMul * 0.5 * (wheelMuScale[0] + wheelMuScale[1]);
        for (i = 0; i < rollers.length; i++) collideCircle(C, 3, 100 + i, C.x + cs * rollers[i].x - sn * rollers[i].y, C.y + sn * rollers[i].x + cs * rollers[i].y, ROLL_R, rmu);
      }
      // a roller contact's friction also acts on the belt: its tangential speed includes the sprocket's spin
      var beltR = R;      var touch0 = false, touch1 = false, touchC = false, touchR = false, touchHead = false, headImp = 0, headX = 0, headY = 0;
      var anyW = false, anyB = false;
      for (k = 0; k < nC; k++) {
        c = contacts[k]; b = c.b;
        var rn = c.rx * c.ny - c.ry * c.nx;
        var tx = c.ny, ty = -c.nx;
        var rtt = c.rx * ty - c.ry * tx;
        c.rn = rn; c.rt = rtt;
        c.kn = b.im + b.ii * rn * rn; c.kt = b.im + b.ii * rtt * rtt;
        if (c.bi === 3) { c.ft = (cs * tx + sn * ty) * beltR; c.kt += W0.ii * c.ft * c.ft; } else c.ft = 0;
        var vn = (b.vx - b.w * c.ry) * c.nx + (b.vy + b.w * c.rx) * c.ny;
        var pen = -c.sep - SLOP;
        var bias = pen > 0 ? Math.min(MAX_CORR, BETA * pen * invH) : (c.sep > 0 ? -c.sep * invH : 0);
        if (vn < -REST_THRESHOLD && -RESTITUTION * vn > bias) bias = -RESTITUTION * vn;
        c.bias = bias;
        c.sv = (belts.length && c.bi > 0) ? beltAt(b.x) : 0;          // moving ground under a wheel
        // impact speeds are taken as soon as a contact exists (inside the margin): one substep later the solver
        // has already eaten most of the approach speed
        if (c.bi > 0) { anyW = true; if (-vn > impactWheel) impactWheel = -vn; }
        else if (c.cid === HEAD) { if (-vn > headImp) headImp = -vn; }
        else { anyB = true; if (-vn > impactBody) impactBody = -vn; }
        if (c.sep < 0.006) {
          if (c.bi === 1) { touch0 = true; if (exSpikes && wheelRock[0]) c.mu += 0.2; }
          else if (c.bi === 2) { touch1 = true; if (exSpikes && wheelRock[1]) c.mu += 0.2; }
          else if (c.bi === 3) touchR = true;
          else if (c.cid === HEAD) { touchHead = true; headX = b.x + c.rx; headY = b.y + c.ry; }
          else { touchC = true; }
          if (c.bi > 0) { lastNx = c.nx; lastNy = c.ny; }
        }
      }

      // ----- joints: prepare
      for (i = 0; i < 2; i++) {
        j = joints[i]; Wb = wheelsB[i];
        var rAx = cs * j.ax - sn * j.ay, rAy = sn * j.ax + cs * j.ay;
        var ux = cs * j.ux - sn * j.uy, uy = sn * j.ux + cs * j.uy;
        var dx = Wb.x - C.x - rAx, dy = Wb.y - C.y - rAy;
        j.wux = ux; j.wuy = uy;
        j.c = dx * ux + dy * uy;
        j.cp = -dx * uy + dy * ux;
        var ex2 = dx + rAx, ey2 = dy + rAy;
        j.sAx = ex2 * uy - ey2 * ux;                 // cross(d + rA, u)
        j.sAy = ex2 * ux + ey2 * uy;                 // cross(d + rA, perp), perp = (-uy, ux)
        var kAx = C.im + Wb.im + C.ii * j.sAx * j.sAx;
        j.mAx = 1 / kAx;
        j.mPerp = 1 / (C.im + Wb.im + C.ii * j.sAy * j.sAy);
        j.gamma = 1 / (h * (j.d + h * j.k));
        j.sBias = j.c * h * j.k * j.gamma;
        j.sMass = 1 / (kAx + j.gamma);
        j.sImp = 0; j.loImp = 0; j.upImp = 0;
        j.pBias = clamp(0.3 * j.cp * invH, -2.5, 2.5);
      }

      // ----- solve
      for (var it = 0; it < ITER; it++) {
        for (i = 0; i < 2; i++) {
          j = joints[i]; Wb = wheelsB[i];
          var ux2 = j.wux, uy2 = j.wuy, imp, cd, nw, P;
          // spring (implicit soft constraint)
          cd = (Wb.vx - C.vx) * ux2 + (Wb.vy - C.vy) * uy2 - j.sAx * C.w;
          imp = -j.sMass * (cd + j.sBias + j.gamma * j.sImp);
          j.sImp += imp;
          C.vx -= C.im * imp * ux2; C.vy -= C.im * imp * uy2; C.w -= C.ii * imp * j.sAx;
          Wb.vx += Wb.im * imp * ux2; Wb.vy += Wb.im * imp * uy2;
          // lower limit (full extension, c >= 0)
          cd = (Wb.vx - C.vx) * ux2 + (Wb.vy - C.vy) * uy2 - j.sAx * C.w;
          imp = -j.mAx * (cd + (j.c > 0 ? j.c * invH : Math.max(0.2 * j.c * invH, -2)));
          nw = j.loImp + imp; if (nw < 0) nw = 0; imp = nw - j.loImp; j.loImp = nw;
          if (imp !== 0) {
            C.vx -= C.im * imp * ux2; C.vy -= C.im * imp * uy2; C.w -= C.ii * imp * j.sAx;
            Wb.vx += Wb.im * imp * ux2; Wb.vy += Wb.im * imp * uy2;
          }
          // upper limit (bottom-out, c <= travel)
          var cu = travel - j.c;
          cd = -((Wb.vx - C.vx) * ux2 + (Wb.vy - C.vy) * uy2 - j.sAx * C.w);
          imp = -j.mAx * (cd + (cu > 0 ? cu * invH : Math.max(0.2 * cu * invH, -2)));
          nw = j.upImp + imp; if (nw < 0) nw = 0; imp = nw - j.upImp; j.upImp = nw;
          if (imp !== 0) {
            C.vx += C.im * imp * ux2; C.vy += C.im * imp * uy2; C.w += C.ii * imp * j.sAx;
            Wb.vx -= Wb.im * imp * ux2; Wb.vy -= Wb.im * imp * uy2;
          }
          // perpendicular (rigid)
          var pxx = -uy2, pyy = ux2;
          cd = (Wb.vx - C.vx) * pxx + (Wb.vy - C.vy) * pyy - j.sAy * C.w;
          imp = -j.mPerp * (cd + j.pBias);
          C.vx -= C.im * imp * pxx; C.vy -= C.im * imp * pyy; C.w -= C.ii * imp * j.sAy;
          Wb.vx += Wb.im * imp * pxx; Wb.vy += Wb.im * imp * pyy;
          // brake (angular friction wheel <-> chassis)
          if (j.brMax > 0) {
            P = -(Wb.w - C.w) / (Wb.ii + C.ii * j.brReact);
            nw = clamp(j.brImp + P, -j.brMax, j.brMax); P = nw - j.brImp; j.brImp = nw;
            Wb.w += Wb.ii * P; C.w -= C.ii * P * j.brReact;
          }
        }
        for (k = 0; k < nC; k++) {
          c = contacts[k]; b = c.b;
          var vnn = (b.vx - b.w * c.ry) * c.nx + (b.vy + b.w * c.rx) * c.ny;
          var dj = (c.bias - vnn) / c.kn;
          var nj = c.jn + dj; if (nj < 0) nj = 0; dj = nj - c.jn; c.jn = nj;
          if (dj !== 0) { b.vx += b.im * dj * c.nx; b.vy += b.im * dj * c.ny; b.w += b.ii * dj * c.rn; }
          var txx = c.ny, tyy = -c.nx;
          var vt = (b.vx - b.w * c.ry) * txx + (b.vy + b.w * c.rx) * tyy + W0.w * c.ft - c.sv;
          var djt = -vt / c.kt, mx = c.mu * c.jn;
          var njt = c.jt + djt; if (njt > mx) njt = mx; else if (njt < -mx) njt = -mx;
          djt = njt - c.jt; c.jt = njt;
          if (djt !== 0) { b.vx += b.im * djt * txx; b.vy += b.im * djt * tyy; b.w += b.ii * djt * c.rt; if (c.ft !== 0) W0.w += W0.ii * djt * c.ft; }
        }
        if (tracks) {          // the belt: both sprockets turn together
          var gP = (W1.w - W0.w) / (W0.ii + W1.ii);
          W0.w += W0.ii * gP; W1.w -= W1.ii * gP;
        }
      }

      // ----- clamp + integrate
      var wMax = Math.max(topSpeed * 1.7, 22) / R + 15;
      for (i = 0; i < 3; i++) {
        b = bodies[i];
        var v2 = b.vx * b.vx + b.vy * b.vy;
        if (v2 > 4900) { var f = 70 / Math.sqrt(v2); b.vx *= f; b.vy *= f; }
        if (i === 0) b.w = clamp(b.w, -14, 14); else b.w = clamp(b.w, -wMax, wMax);
        b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
      }
      if (W0.a > 1e4 || W0.a < -1e4) W0.a %= TWO_PI;
      if (W1.a > 1e4 || W1.a < -1e4) W1.a %= TWO_PI;

      // ----- ground / air bookkeeping
      t += h;
      gT[0] = touch0 ? 0 : gT[0] + h; gT[1] = touch1 ? 0 : gT[1] + h;
      chassisT = (touchC || touchHead) ? 0 : chassisT + h;
      rollT = touchR ? 0 : rollT + h; onR = rollT < 0.05;
      onG[0] = gT[0] < 0.05; onG[1] = gT[1] < 0.05;
      chassisTouch = chassisT < 0.05;
      if (touch0 || touch1) {
        var sa = Math.atan2(-lastNx, lastNy);
        if (sa > -1.2 && sa < 1.2) slopeA += (sa - slopeA) * Math.min(1, 12 * h);
      }
      var nowAir = !onG[0] && !onG[1] && !chassisTouch && !onR;
      if (tracks && active && (onG[0] || onG[1] || onR)) {
        // the track links clatter over the sprockets: a slight shake that grows with speed
        C.vy += 2.2 * Math.sin(W0.a * 8) * clamp(Math.abs(W0.w) * R / 7, 0, 1) * h;
      }
      if (nowAir) {
        airTime += h; groundedFor = 0;
        airRot += C.w * h;
        if (t - predT > 0.15 && airTime > 0.1) {       // refresh the landing look-ahead (boost / wind bend the arc)
          predictFlight();
          if (turboAir && landSlopeP !== null) arcRot = landSlopeP - turboA0;
        }
        // turbo flights: the nose-down swing the ramp's arc needs anyway (arcRot) is not part of a flip
        var flipRot = airRot - arcRot;
        if (active && Math.abs(flipRot) >= FLIP_ANGLE * (flipsThisAir + 1)) {
          flipsThisAir++; flipCount++;
          emit('flip', { dir: flipRot > 0 ? 'back' : 'front', count: flipsThisAir });
        }
        if (!takeoffSent && airTime >= 0.15) {
          takeoffSent = true;
          if (active) emit('takeoff', { x: takeoffX, y: takeoffY, speed: takeoffSpeed });
        }
        if (!anyW) impactWheel = 0;
        if (!anyB) impactBody = 0;
      } else {
        if (airborne) {
          var imp2 = Math.max(impactWheel, impactBody);
          var lx0 = refX(), ly0 = refY();
          // landing quality: 1 = wheels down and the bike aligned with the surface it lands on
          var wheelsDown = touch0 || touch1 || onG[0] || onG[1] || touchR;
          var lsa = wheelsDown ? Math.atan2(-lastNx, lastNy) : slopeA;
          if (lsa < -1.2 || lsa > 1.2) lsa = slopeA;
          var lerr = C.a - lsa; lerr -= TWO_PI * Math.round(lerr / TWO_PI);
          if (lerr < 0) lerr = -lerr;
          var quality = clamp(1 - (lerr - 0.10) / 0.80, 0, 1);
          if (!wheelsDown) quality = Math.min(quality, 0.15);
          // v4: a clean landing (wheels down, aligned with the slope) never costs HP, whatever the height
          var clean = wheelsDown && quality >= CLEAN_LANDING;
          if (airTime > 0.25) {
            var lrot = airRot - arcRot;
            lastLanding = { t: t, airTime: airTime, rotation: lrot, quality: quality, hard: imp2 > 6, impact: imp2,
              flips: flipsThisAir, x: lx0, y: ly0, clean: clean, turbo: turboAir };
            if (active) emit('land', { airTime: airTime, rotation: lrot, quality: quality, hard: imp2 > 6, impact: imp2,
              flips: flipsThisAir, x: lx0, y: ly0, clean: clean, turbo: turboAir });
            airRot = 0; flipsThisAir = 0;
          }
          if (clean && airTime > 0.3) { if (dmgCool < 0.25) dmgCool = 0.25; }     // nor does the frame bottoming out on it
          else if (airTime > 0.3 && dmgCool <= 0 && impactWheel > 0) {
            // a crooked landing loads the wheels far beyond what the suspension can take
            var eff = impactWheel * (1 + 0.6 * (1 - quality)) - landThresh;
            if (eff > 0) { damage(3 + LAND_K * eff + LAND_K2 * eff * eff, 'wheels', 'landing', lx0, ly0); dmgCool = 0.4; }
          }
          if (lp.s === 1 && lx0 > leap.x1 - 2) { lp.s = 3; lp.tL = t; lp.impact = clamp(imp2 / 9, 0.25, 1); emit('leapLand', { impact: lp.impact, x: lx0, y: ly0 }); }
          airTime = 0; turboAir = false; arcRot = 0; landSlopeP = null; airPushed = false;
        }
        groundedFor += h;
        if (groundedFor > 0.12) { airRot = 0; flipsThisAir = 0; }
        if (impactBody > 5.5 && dmgCool <= 0) { damage(3 + (impactBody - 5.5) * 5, 'frame', 'impact'); dmgCool = 0.4; }
        else if (touchC && active && sp > 3) {
          // frame scraping over rock
          scrapeAcc += (2 + 0.8 * sp) * h;
          if (scrapeAcc >= 3) { damage(scrapeAcc, 'frame', 'scrape'); scrapeAcc = 0; }
        }
        impactWheel = 0; impactBody = 0;
      }
      // wheelie / stoppie clocks (seconds balanced on one wheel)
      if (active && onG[0] && !onG[1] && !chassisTouch && rel > 0.1) { wheelieT += h; wheelieGap = 0; }
      else { wheelieGap += h; if (wheelieGap > 0.1) wheelieT = 0; }
      if (active && onG[1] && !onG[0] && !chassisTouch && rel < -0.1) { stoppieT += h; stoppieGap = 0; }
      else { stoppieGap += h; if (stoppieGap > 0.1) stoppieT = 0; }
      if (nowAir && !airborne) {
        takeoffT = t; takeoffX = refX(); takeoffY = refY(); takeoffSpeed = sp; takeoffSent = false;
      }
      if (nowAir && !airborne && active) {
        // the rider absorbs the pitch kick of a take-off; the wheels are carried along so the whole bike calms down
        var dwc = clamp(C.w * TAKEOFF_CALM, -1.6, 1.6) - C.w;
        C.w += dwc;
        for (i = 0; i < 2; i++) { Wb = wheelsB[i]; Wb.vx -= dwc * (Wb.y - C.y); Wb.vy += dwc * (Wb.x - C.x); }
        if (leap && lp.s === 0 && refX() > leap.x0 - 1.2 && refX() < leap.x0 + 4) leapOff();
        else if (t - turboArmT < TURBO_ARM && turboVt > 0) turboTakeoff();
        else predictFlight();
      }
      airborne = nowAir;
      if (dmgCool > 0) dmgCool -= h;
      if (headCool > 0) headCool -= h;
      if (dizzy > 0) dizzy -= h;

      // ----- crash rules
      if (active) {
        if (headImp > HEAD_CRASH) setCrash('head');             // no helmet saves this one
        else if (touchHead || headImp > HEAD_BUMP) {
          if (headImp > HEAD_BUMP && headCool <= 0) {
            // helmet bump: hurts, and the rider sees stars for a moment
            if (!touchHead) { headX = state.rider.head.x; headY = state.rider.head.y; }
            damage(lerp(10, 25, clamp((headImp - HEAD_BUMP) / (HEAD_CRASH - HEAD_BUMP), 0, 1)), 'rider', 'head', headX, headY);
            headCool = 0.5; dizzy = 1.2;
          } else if (touchHead) {
            headAcc += (8 + 1.2 * sp) * h;
            if (headAcc >= 4) { damage(headAcc, 'rider', 'scrape', headX, headY); headAcc = 0; }
          }
        }
        if (!crashed) {
          var up = Math.cos(C.a);
          if (up < -0.25 && (touch0 || touch1 || touchC || touchHead)) { upsideT += h; if (upsideT > 0.6) setCrash('stuck'); }
          else upsideT = Math.max(0, upsideT - h * 2);
          if ((touchC || touchHead) && sp < 0.6 && (!onG[0] || !onG[1] || Math.abs(rel) > 1.1)) { stuckT += h; if (stuckT > 3) setCrash('stuck'); }
          else stuckT = Math.max(0, stuckT - h);
        }
        var ry = refY();
        // luzzu hull: skims while it is fast enough (it drives on, slowly); below 3 m/s it sinks like any bike
        var nearW = waterY !== null && Math.min(W0.y, W1.y) - R < waterY + 0.15;
        skimming = skim && nearW && !crashed && (skimming ? sp > 2.2 : sp > 3) && ry > waterY - 1.2;
        if (skimming) skimT += h;
        if (!skimming && waterY !== null && (ry < waterY || W0.y < waterY - 0.05 || W1.y < waterY - 0.05)) { inWater = true; setCrash('water'); }
        else if (ry < killY) setCrash('fall');
      }
    }

    function finite() {
      return isFinite(C.x + C.y + C.a + C.vx + C.vy + C.w + W0.x + W0.y + W0.vx + W0.vy + W0.w + W0.a + W1.x + W1.y + W1.vx + W1.vy + W1.w + W1.a);
    }
    function snapshot() {
      if (!good) good = new Float64Array(18);
      for (var i = 0; i < 3; i++) { var b = bodies[i], o = i * 6; good[o] = b.x; good[o + 1] = b.y; good[o + 2] = b.a; good[o + 3] = b.vx; good[o + 4] = b.vy; good[o + 5] = b.w; }
    }
    function recover() {
      if (good) {
        for (var i = 0; i < 3; i++) { var b = bodies[i], o = i * 6; b.x = good[o]; b.y = good[o + 1]; b.a = good[o + 2]; b.vx = 0; b.vy = 0; b.w = 0; }
        if (finite()) return;
      }
      placeAt(isFinite(checkpointX) ? checkpointX : startX);
    }

    // ---- per-step game logic
    function distSeg(px, py, ax, ay, bx, by) {
      var ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
      var tt = l2 > 1e-12 ? clamp(((px - ax) * ex + (py - ay) * ey) / l2, 0, 1) : 0;
      var dx = px - ax - ex * tt, dy = py - ay - ey * tt;
      return Math.sqrt(dx * dx + dy * dy);
    }
    function explode(o, harmless) {
      o.dead = true; o.exploded = true;
      emit('explode', { obj: o, x: o.x, y: o.y, harmless: !!harmless });
      if (harmless) return;
      var rx = refX(), ry = refY();
      var dx = rx - o.x, dy = ry - o.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      var sc = clamp(110 / totalMass, 0.6, 1.25);
      var kx = (dx / d) * 3.5 * sc, ky = (Math.max(0, dy / d) * 2 + 4.2) * sc;
      for (var i = 0; i < 3; i++) { bodies[i].vx += kx; bodies[i].vy += ky; }
      C.w += (dx < 0 ? 1.6 : -1.6) * sc;
      damage(45, 'frame', 'barrel', o.x, o.y);
    }
    function gameLogic(dt, rx, ry) {
      var i, k, o;
      var active = !crashed && !finished;
      var cs = Math.cos(C.a), sn = Math.sin(C.a);
      // chest point (rider reaches a bit higher than the frame)
      var chx = rx - sn * 0.6, chy = ry + cs * 0.6;
      var pr = (exMagnet ? 3.0 : 1.0) + magnetAdd;
      wheelMuScale[0] = wheelMuScale[1] = wxGrip; wheelSpike[0] = wheelSpike[1] = false; wheelMud[0] = wheelMud[1] = 0;
      if (nIndexed < objects.length) syncObjects();
      stepId++;
      var reach = Math.max(6, Math.abs(rx - prevRefX) + 6);
      var b0 = obidx(Math.min(rx, prevRefX) - reach), b1 = obidx(Math.max(rx, prevRefX) + reach);
      for (var bb = b0; bb <= b1; bb++) {
        var list = obuckets[bb];
        for (k = 0; k < list.length; k++) {
          i = list[k];
          if (objStamp[i] === stepId) continue;
          objStamp[i] = stepId;
          o = objects[i];
          if (o.dead) continue;
          switch (o.type) {
            case 'fuel': case 'scrap': case 'crate': case 'jackfruit': case 'stew':
              if (!active) break;
              // Phase A: word crates are collected when the bike passes their x at any height (no flying over them)
              if (distSeg(o.x, o.y, prevRefX, prevRefY, rx, ry) < pr || distSeg(o.x, o.y, rx, ry, chx, chy) < pr || (o.type === 'crate' && rx >= o.x)) {
                o.dead = true;
                if (o.type === 'stew') { heal(num(o.heal, 45), num(o.repair, 0.2)); emit('pickup', { obj: o }); }
                else if (o.type === 'jackfruit') emit('pickup', { obj: o });
                else if (o.type === 'fuel') { energy = clamp(energy + num(o.amount, 0.3) * energyMax, 0, energyMax); if (energy > 0) { emptyT = 0; } emit('pickup', { obj: o }); }
                else if (o.type === 'scrap') emit('pickup', { obj: o });
                else emit('crate', { obj: o });
              }
              break;
            case 'barrel':
              if (exFlamer && active) {
                var fx = o.x - rx, fy = o.y - ry;
                if (fx > -0.5 && fx < 4.5 && fy > -2.5 && fy < 3) { explode(o, true); break; }
              }
              if (distSeg(o.x, o.y, prevRefX, prevRefY, rx, ry) < 0.95 ||
                  distSeg(o.x, o.y, W0.x, W0.y, W0.x, W0.y) < R + 0.42 || distSeg(o.x, o.y, W1.x, W1.y, W1.x, W1.y) < R + 0.42) {
                explode(o, false);
              }
              break;
            case 'boost':
              if (!active || t < padCool[i]) break;
              if (Math.abs(rx - o.x) < 1.15 && ry - o.y > -0.8 && ry - o.y < R + 1.25) {
                padCool[i] = t + 1.2;
                if (o.ramp && num(o.vt, 0) > 0) {
                  // v4 "rampa turbo": the pad sets the speed along the ramp face to vt .. vt*RAMP_TRIM, so every
                  // bike flies the arc the landing slope was built for (slow bikes are kicked, fast ones trimmed)
                  var vt = num(o.vt, 9), ra = Math.atan(num(o.slope, Math.tan(C.a)));
                  var tx = Math.cos(ra), ty = Math.sin(ra);
                  if (tx < 0.3) { tx = 1; ty = 0; }
                  var vtan = C.vx * tx + C.vy * ty, vnew = clamp(vtan, vt, vt * RAMP_TRIM);
                  for (var q2 = 0; q2 < 3; q2++) { bodies[q2].vx += tx * (vnew - vtan); bodies[q2].vy += ty * (vnew - vtan); }
                  var wsp2 = -vnew / R;
                  if (onG[0]) W0.w = wsp2; if (onG[1]) W1.w = wsp2;
                  turboArmT = t; turboVt = vt; turboObj = o;
                  emit('boostpad', { obj: o, ramp: true });
                  emit('rampBoost', { obj: o, x: o.x, y: o.y, speed: vnew, kick: vnew - vtan });
                  break;
                }
                var pw = clamp(num(o.power, 6), 0, 30);
                var dirx = cs, diry = sn;
                if (dirx < 0.3) { dirx = 1; diry = 0; }
                var vf = C.vx * dirx + C.vy * diry;
                pw = Math.max(0, Math.min(pw, Math.max(topSpeed * 1.3, 9) + pw - vf));   // pads do not stack endlessly
                for (var q = 0; q < 3; q++) { bodies[q].vx += dirx * pw; bodies[q].vy += diry * pw; }
                var wsp = -(C.vx * cs + C.vy * sn) / R;
                if (onG[0]) W0.w = wsp; if (onG[1]) W1.w = wsp;
                emit('boostpad', { obj: o });
              }
              break;
            case 'surface':
              // v5: terrain surface zone {x, w, kind: 'rock'|'gravel'|'mud'} -> grip of the fitted tyres there
              var shw = Math.max(0.5, num(o.w, 2)) / 2, sk = o.kind === 'mud' ? SG.mud : o.kind === 'gravel' ? SG.gravel : SG.rock;
              for (var sI = 0; sI < 2; sI++) {
                if (wheelsB[sI].x > o.x - shw && wheelsB[sI].x < o.x + shw) {
                  wheelMuScale[sI] *= sk;
                  if (o.kind === 'mud') wheelMud[sI] = 1;
                }
              }
              break;
            case 'oil': case 'spikes':
              var hw = Math.max(0.5, num(o.w, 2)) / 2;
              for (var wI = 0; wI < 2; wI++) {
                var Wb = wheelsB[wI];
                if (Wb.x > o.x - hw && Wb.x < o.x + hw && Math.abs(Wb.y - R - o.y) < 0.9) {
                  if (o.type === 'oil') wheelMuScale[wI] *= 0.3; else wheelSpike[wI] = true;
                }
              }
              break;
            default: break;
          }
        }
      }
      // spikes damage
      if (active && !exSpikes && ((wheelSpike[0] && onG[0]) || (wheelSpike[1] && onG[1]))) {
        spikeAcc += 25 * dt;
        if (spikeAcc >= 5) { var amt = Math.floor(spikeAcc); spikeAcc -= amt; damage(amt, 'wheels', 'spikes'); }
      }
      // clock hammers: one slam per period, only what stands inside the marked strip at that moment is hit
      if (hammers.length) hammerLogic(rx, ry, active);
      // time fields and the golden hour
      if (golden > 0) golden = Math.max(0, golden - dt);
      var tz = tkAt(rx);
      if (tz !== tzNow) { tzNow = tz; if (active) emit('timeZone', { k: tz, x: rx, y: ry }); }
      // the little Nonna robot: one emergency portion per ride
      if (exNonna && !nonnaUsed && active && hp > 0 && hp < 0.3 * hpMax) {
        nonnaUsed = true; heal(0.3 * hpMax, 0);
        emit('nonnabot', { x: rx, y: ry, hp: 0.3 * hpMax });
      }
      // the last safe spots for the pocket watch
      if (((exRewind && !rewindUsed) || (phoenix && !phoenixUsed)) && active) {
        trailT -= dt;
        if (trailT <= 0 && onG[0] && onG[1] && Math.abs(C.a) < 0.7 && world.groundAt(rx - 2) !== null && world.groundAt(rx + 3) !== null) {
          trailT = 0.25; trail.push({ t: t, x: rx, v: C.vx }); if (trail.length > 40) trail.shift();
        }
      }
      // falling rocks
      if (rockZones.length || rocks.length) rockLogic(dt, rx, ry, active);
      // triggers
      if (active) {
        var locked = !!(api && api.finishLocked);
        while (trigPtr < triggers.length && triggers[trigPtr].x <= rx) {
          var tr = triggers[trigPtr];
          if (tr.kind === 'finish' && locked) break;      // a living boss keeps the finish gate shut
          trigPtr++;
          if (tr.obj) tr.obj.triggered = true;
          if (tr.kind === 'quiz') emit('quiz', { obj: tr.obj });
          else if (tr.kind === 'sign') emit('sign', { obj: tr.obj });
          else if (tr.kind === 'radio') emit('radio', { line: tr.obj });
          else if (tr.kind === 'finish') { doFinish(); break; }
        }
        if (!finished && !locked && rx >= finishX) doFinish();
      }
      if (leap && lp.s < 2 && !crashed && !finished && rx > leap.x0 - 0.5 && rx < leap.x1 + 1.5 && ry < leap.y0 - 6) leapCatch();
      // chase
      if (chase && chase.scene) stormScene(rx, dt);
      else if (chase && !finished) {
        if (!crashed) chaseT += dt;             // the clock (and the raider ramp) pauses on the crash card
        var delay = num(chase.delay, 5);
        if (chaseT >= delay) {
          if (chaseX === null) chaseX = Math.min(startX, checkpointX) - 12;
          var el = chaseT - delay;
          var spd = Math.max(0.5, num(chase.speed, 4));
          if (chase.type === 'raiders') spd *= Math.min(1.5, 1 + 0.004 * el);
          if (!crashed) {
            if (chaseHold > 0) {
              // respawn grace: the chase waits; once the rider gives gas only a short head start remains
              chaseHold -= dt;
              if (inGas > 0.1 && chaseHold > 0.6) chaseHold = 0.6;
            } else chaseX += spd * dt;
            if (rx - chaseX > 35) chaseX = rx - 35;        // never irrelevant (stays near the screen edge)
            if (rx < chaseX) setCrash('storm');
          } else if (crashReason === 'storm') {
            chaseX += spd * dt * 0.5;
          }
        }
      }
    }
    function hammerLogic(rx, ry, active) {
      var mode = HAMMER_MODE[dprof && dprof.id] || 1;
      for (var i = 0; i < hammers.length; i++) {
        var H = hammers[i], m = H.d, dx = rx - m.x;
        if (dx > 60 || dx < -60) { H.last = -1; continue; }
        var c = hammerCycle(m, t);
        if (H.last >= 0 && c < H.last) {
          var hitB = active && Math.abs(dx) < num(m.w, 3.2) / 2 + 0.3 && ry - m.y < num(m.h, 5) && ry - m.y > -1.5;
          if (hitB && dodgeT > 0 && dodgeHit('hammer', m.x, m.y)) hitB = false;
          if (hitB) {
            for (var q = 0; q < 3; q++) { bodies[q].vx *= 0.55; bodies[q].vy = Math.min(bodies[q].vy, 0); }
            dizzy = Math.max(dizzy, 0.6);
            // the share of integrity is the same for every bike: armour does not soak a falling clock hammer
            damage(num(m.dmg, 0.12) * hpMax * mode / Math.max(0.1, 1 - armorReduce), 'frame', 'hammer', rx, ry + 1);
          }
          emit('hammer', { x: m.x, y: m.y, hit: hitB, d: Math.abs(dx), id: m.id });
        }
        H.last = c;
      }
    }
    // ---- falling rocks: a 'rockfall' zone lets go when the bike comes close; the rocks are simple bouncing
    // balls on the ground profile that hit the bike once (damage 20 + a shove) and then lie around as rubble.
    function rockLogic(dt, rx, ry, active) {
      var i, k, o, r;
      if (active) {
        var lead = 5 + 0.9 * Math.max(0, C.vx);
        for (i = 0; i < rockZones.length; i++) {
          o = rockZones[i];
          if (o.triggered || o.dead) continue;
          var hw = Math.max(1, num(o.w, 6)) / 2;
          if (rx < o.x - hw - lead || rx > o.x + hw) continue;
          o.triggered = true;
          var n = clamp(Math.round(num(o.count, hw * 2 / 2.5)), 2, 7);
          var gy0 = world.groundAt(o.x);
          if (gy0 === null) gy0 = num(o.gy, num(o.y, ry));
          var top = gy0 + clamp(num(o.h, 12), 5, 40);
          for (k = 0; k < n && rocks.length < MAX_ROCKS; k++) {
            var rr = 0.3 + 0.28 * rnd();
            rocks.push({ id: ++rockId, x: o.x - hw + ((k * 3) % n + 0.15 + 0.7 * rnd()) * (2 * hw / n), y: top + k * 2.6 + 2 * rnd(), r: rr, angle: rnd() * TWO_PI,
              vx: (rnd() - 0.5) * 2.4, vy: -1 - 2 * rnd(), spin: (rnd() - 0.5) * 8, age: 0, rest: 0, spent: false, dmg: num(o.damage, ROCK_DAMAGE) });
          }
          emit('rockfall', { obj: o, x: o.x, y: top, count: n });
        }
      }
      var cs = Math.cos(C.a), sn = Math.sin(C.a);
      for (i = rocks.length - 1; i >= 0; i--) {
        r = rocks[i];
        r.age += dt;
        r.vy -= G * gAt(r.x) * dt;
        r.x += r.vx * dt; r.y += r.vy * dt; r.angle += r.spin * dt;
        var gy = world.groundAt(r.x);
        if (gy !== null && r.y - r.r < gy) {
          var sl = (num(world.groundAt(r.x + 0.4), gy) - num(world.groundAt(r.x - 0.4), gy)) / 0.8;
          r.y = gy + r.r;
          if (r.vy < -2.5) {
            if (r.vy < -5) emit('rockhit', { x: r.x, y: gy, r: r.r, speed: -r.vy });
            r.vy = -r.vy * 0.3; r.vx = r.vx * 0.6 - clamp(sl, -1, 1) * 2.2;
            r.spin = -r.vx / r.r;
          } else {
            r.vy = 0; r.vx += (-clamp(sl, -1, 1) * 5 - r.vx * 1.5) * dt; r.spin = -r.vx / r.r;
            r.rest += dt;
          }
        }
        if (r.rest > 2.2 || r.age > 14 || r.y < killY - 30 || !isFinite(r.x + r.y)) { rocks.splice(i, 1); continue; }
        if (r.spent || !active || r.rest > 0.25 || t < rockCool) continue;
        if (Math.abs(r.x - rx) > 3 || Math.abs(r.y - ry) > 3.5) continue;
        // against the bike: wheels, frame circles, helmet
        var hitX = 0, hitY = 0, zone = null, d, dx, dy, lim;
        for (k = 0; k < 2 && !zone; k++) {
          dx = r.x - wheelsB[k].x; dy = r.y - wheelsB[k].y; lim = r.r + R;
          if (dx * dx + dy * dy < lim * lim) { zone = 'wheels'; hitX = wheelsB[k].x + dx * R / lim; hitY = wheelsB[k].y + dy * R / lim; }
        }
        for (k = circ.length - 1; k >= 0 && !zone; k--) {
          var cc = circ[k], px = C.x + cs * cc.x - sn * cc.y, py = C.y + sn * cc.x + cs * cc.y;
          dx = r.x - px; dy = r.y - py; lim = r.r + cc.r;
          if (dx * dx + dy * dy < lim * lim) { zone = k === HEAD ? 'rider' : 'frame'; hitX = px + dx * cc.r / lim; hitY = py + dy * cc.r / lim; }
        }
        if (!zone) continue;
        r.spent = true; rockCool = t + 0.8;     // one rock at a time: a short mercy window after a hit
        var rvx = r.vx - C.vx, rvy = r.vy - C.vy, rm = 28 * (r.r / 0.45) * (r.r / 0.45);
        var jx = rm * rvx * 0.8, jy = rm * rvy * 0.8;
        d = Math.sqrt(jx * jx + jy * jy);
        if (d > 420) { jx *= 420 / d; jy *= 420 / d; }
        applyImpulse(jx, jy, hitX, hitY);
        if (zone === 'rider') dizzy = 1.2;
        damage(r.dmg, zone, 'rock', hitX, hitY);
        r.vx = C.vx + (r.x - hitX) * 5; r.vy = Math.abs(r.vy) * 0.25 + 2; r.spin = (rnd() - 0.5) * 10;
      }
    }
    // ---- wind at the bike: level wind (base + gusts) plus local wind zones
    function computeWind(dt, rx, ry) {
      var gx = 0, gy = 0, i;
      if (windDef) {
        var ph = TWO_PI * t / windPeriod;
        var g = 0.55 * Math.sin(ph) + 0.3 * Math.sin(ph * 2.7 + 1.3) + 0.15 * Math.sin(ph * 6.1 + 4.0);
        var burst = g > 0 ? g * g : -0.6 * g * g;                 // gusts come as bursts in the base direction
        var sgn = windBase < 0 ? -1 : 1;
        gx = windBase + sgn * windGust * (0.45 * g + 0.75 * burst)
          + windVary * (Math.abs(windBase) + windGust) * Math.sin(ph * 0.31 + 2.1);
        gy = windGust * 0.12 * Math.sin(ph * 1.9 + 0.7);
      }
      gx += wxGust;
      windGlobal = gx;
      for (i = 0; i < windZones.length; i++) {
        var o = windZones[i];
        if (o.dead) continue;
        var hw = Math.max(1, num(o.w, 8)) / 2, d = Math.abs(rx - o.x);
        if (d >= hw + 1.5) continue;
        var kz = d <= hw ? 1 : (hw + 1.5 - d) / 1.5;
        if (typeof o.h === 'number' && o.h > 0) kz *= clamp((num(o.gy, o.y) + o.h - ry) / 2 + 0.5, 0, 1);
        if (typeof o.ttl === 'number') { o.ttl -= dt; if (o.ttl <= 0) { o.dead = true; continue; } kz *= clamp(o.ttl / 0.5, 0, 1); }
        zoneVec(o, zv);
        kz *= 0.8 + 0.2 * Math.sin(t * 2.3 + o.x);
        gx += zv[0] * kz; gy += zv[1] * kz;
      }
      gx = clamp(gx, -WIND_MAX, WIND_MAX); gy = clamp(gy, -WIND_MAX, WIND_MAX);
      var a = Math.min(1, 6 * dt);
      windX += (gx - windX) * a; windY += (gy - windY) * a;
    }
    // ---- public helpers (enemies, stew, explosions)
    function applyImpulse(ix, iy, x, y) {
      ix = num(+ix, 0); iy = num(+iy, 0);
      if (frozen || (ix === 0 && iy === 0)) return;
      var dvx = ix / totalMass, dvy = iy / totalMass, dv = Math.sqrt(dvx * dvx + dvy * dvy), k = 1, i;
      if (dv > 25) { k = 25 / dv; dvx *= k; dvy *= k; }
      for (i = 0; i < 3; i++) { bodies[i].vx += dvx; bodies[i].vy += dvy; }
      x = +x; y = +y;
      if (isFinite(x) && isFinite(y)) {
        var cx = (C.x * mC + (W0.x + W1.x) * mW) / totalMass, cy = (C.y * mC + (W0.y + W1.y) * mW) / totalMass;
        var ax = clamp(x - cx, -1.5, 1.5), ay = clamp(y - cy, -1.5, 1.5);
        spinAll(clamp((ax * iy - ay * ix) * k / iTotal, -6, 6));
      }
    }
    // v4 dodge ("Schivata!"): a short dash / hop with DODGE_T of invulnerability against attacks (not terrain)
    function startDodge() {
      if (crashed || finished || frozen || dodgeCd > 0) return false;
      dodgeT = dodgeDur; dodgeCd = dodgeWait; dodgePerfect = false; dodgeN++;
      var cs = Math.cos(C.a), sn = Math.sin(C.a);
      if (cs < 0.3) { cs = 1; sn = 0; }
      var fwd = C.vx * cs + C.vy * sn, dv = clamp(Math.max(topSpeed * 1.4, 10) - fwd, 0, DODGE_DV);
      var hop = airborne ? 0 : DODGE_HOP;
      for (var q = 0; q < 3; q++) { bodies[q].vx += cs * dv; bodies[q].vy += sn * dv + hop; }
      emit('dodge', { x: refX(), y: refY(), air: airborne });
      writeDodge();
      return true;
    }
    // an attack reaches the rider: true = it passed through the dodge (first one per dodge is "perfetta")
    function dodgeHit(source, x, y) {
      if (!(dodgeT > 0) || crashed || finished) return false;
      if (!dodgePerfect) {
        dodgePerfect = true;
        if (dodgeRefund > 0) dodgeCd = Math.min(dodgeCd, dodgeRefund);
        if (boostDef) addBoost(0.6);
        else { var cs = Math.cos(C.a); for (var q = 0; q < 3; q++) bodies[q].vx += (cs > 0.3 ? 1.2 : 0.8); }
        emit('dodgePerfect', { source: source || 'enemy', x: isFinite(x) ? x : refX(), y: isFinite(y) ? y : refY() });
      }
      writeDodge();
      return true;
    }
    function writeDodge() {
      var d = state.dodge;
      d.active = dodgeT > 0; d.t = dodgeT > 0 ? dodgeT : 0; d.cd = dodgeCd > 0 ? dodgeCd : 0;
      d.ready = !(dodgeCd > 0); d.perfect = dodgePerfect; d.n = dodgeN; d.dur = dodgeDur; d.cdMax = dodgeWait;
    }
    function hit(x, y, ix, iy, dmg, source) {
      if (crashed || finished || frozen) return 0;
      if (dodgeT > 0 && source !== 'terrain' && dodgeHit(source, x, y)) return 0;
      applyImpulse(ix, iy, x, y);
      var done = damage(num(+dmg, 0), 'frame', source || 'enemy', x, y);
      writeLive();
      return done;
    }
    // Phase A: a wrong answer costs integrity. No armour, no FURIA, no dodge. Not lethal → never below 1 HP;
    // lethal → can blow the bike up (crash reason 'quiz'). Returns the hp actually lost.
    function drain(amount, lethal) {
      amount = num(+amount, 0);
      if (crashed || finished || !(amount > 0)) return 0;
      var before = hp;
      hp = lethal ? hp - amount : Math.max(Math.min(hp, 1), hp - amount);
      var lost = Math.max(0, before - Math.max(0, hp));
      if (lost > 0) emit('damage', { amount: lost, zone: 'rider', source: 'quiz', x: refX(), y: refY(), hp: Math.max(0, hp) });
      if (hp <= 0) {
        hp = 0;
        var x = refX(), y = refY();
        setCrash('quiz');
        if (!crashed) { writeLive(); return lost; }
        emit('explode', { obj: { id: 'bike', type: 'bike', x: x, y: y, dead: true, exploded: true }, x: x, y: y, harmless: false, self: true, big: true });
      }
      writeLive();
      return lost;
    }
    function heal(amount, wearRepair) {
      wearRepair = clamp(num(+wearRepair, 0), 0, 1);
      if (wearRepair > 0) {
        wear.motor = Math.max(0, wear.motor - wearRepair);
        wear.wheels = Math.max(0, wear.wheels - wearRepair);
        wear.frame = Math.max(0, wear.frame - wearRepair);
        wearFx();
        if (wear.motor <= 0.6) { overheat = false; heat = Math.min(heat, 0.5); }
      }
      amount = num(+amount, 0);
      if (!crashed && amount !== 0) hp = clamp(hp + amount, 1, hpMax);
      emit('heal', { hp: amount, wear: wearRepair });
      writeLive();
      return hp;
    }
    function writeLive() {
      state.hp = hp; state.hpMax = hpMax; state.powerMul = powerMul; state.gripMul = gripMul; state.wobble = wobble;
      state.dizzy = dizzy > 0 ? dizzy : 0; state.heat = heat; state.overheat = overheat;
      state.crashed = crashed; state.crashReason = crashReason;
    }
    function doFinish() {
      if (finished || crashed) return;
      finished = true; boosting = false;
      emit('finish', {});
    }

    function writeState() {
      var cs = Math.cos(C.a), sn = Math.sin(C.a);
      var rx = C.x - (cs * comX - sn * comY), ry = C.y - (sn * comX + cs * comY);
      var s = state;
      s.t = t; s.x = rx; s.y = ry; s.angle = C.a; s.vx = C.vx; s.vy = C.vy;
      s.speed = C.vx * cs + C.vy * sn;
      s.airborne = airborne; s.airTime = airTime; s.belt = onR;
      s.gravity = gNow; s.g = G * gNow; s.grappleUsed = grappleUsed;
      s.grapple = grap ? { t: grap.t, x0: grap.x0, y0: grap.y0, tx: grap.tx, ty: grap.ty } : null;
      s.timeK = golden > 0 ? Math.min(tzNow, 1) * GOLD_K : tzNow; s.golden = golden;
      s.phoenixUsed = phoenixUsed; s.lid = lidN;
      s.rewind = rew && !rew.fire ? { t: Math.max(0, rew.t), x0: rew.x0, y0: rew.y0, tx: rew.tx, ty: rew.ty } : null;
      s.rewindUsed = rewindUsed; s.nonnabotUsed = nonnaUsed; s.beltV = (belts.length && (onG[0] || onG[1])) ? beltAt(rx) : 0;
      for (var i = 0; i < 2; i++) {
        var Wb = wheelsB[i], w = s.wheels[i];
        w.x = Wb.x; w.y = Wb.y; w.angle = Wb.a; w.r = R; w.onGround = onG[i];
        var j = joints[i];
        var rAx = cs * j.ax - sn * j.ay, rAy = sn * j.ax + cs * j.ay;
        var ux = cs * j.ux - sn * j.uy, uy = sn * j.ux + cs * j.uy;
        s.susp[i] = clamp(((Wb.x - C.x - rAx) * ux + (Wb.y - C.y - rAy) * uy) / travel, 0, 1);
      }
      s.chassis.x = rx; s.chassis.y = ry; s.chassis.angle = C.a;
      var hx = geo.hip.x - 0.05 * lean, hy = geo.hip.y;
      s.rider.hip.x = rx + cs * hx - sn * hy; s.rider.hip.y = ry + sn * hx + cs * hy;
      var ex = geo.head.x - 0.16 * lean, ey = geo.head.y - 0.04 * Math.abs(lean);
      s.rider.head.x = rx + cs * ex - sn * ey; s.rider.head.y = ry + sn * ex + cs * ey;
      if (dizzy > 0) {       // seeing stars: the rider sways
        var dz = Math.min(1, dizzy) * 0.07 * Math.sin(t * 17);
        s.rider.head.x += cs * dz; s.rider.head.y += sn * dz;
      }
      s.rider.lean = lean;
      s.energy = energy; s.energyMax = energyMax; s.boost = boost; s.boostMax = boostMax; s.boosting = boosting;
      s.fury = furyOn; s.furyT = furyOn ? Math.max(0, furyT) : 0; s.furyDur = furyDur; s.skimming = skimming; s.sail = sailK;
      s.hp = hp; s.hpMax = hpMax; s.throttle = throttle;
      var wsr = Math.abs(W0.w), wsf = Math.abs(W1.w);
      var wsd = drive === 'rear' ? wsr : (drive === 'front' ? wsf : Math.max(wsr, wsf));
      s.rpm = clamp(wsd * R / topSpeed, 0, 1);
      s.distance = Math.max(0, maxX - startX);
      s.progress = clamp((rx - startX) / Math.max(1, finishX - startX), 0, 1);
      if (finished) s.progress = 1;
      s.crashed = crashed; s.crashReason = crashReason; s.finished = finished; s.outOfEnergy = outOfEnergy;
      s.leap = leap ? lp : null; s.storm = level.storm ? sm : null;
      s.chaseX = chaseX; s.checkpointX = checkpointX; s.flipCount = flipCount;
      s.heat = heat; s.overheat = overheat; s.sputter = sputter; s.wobble = wobble; s.dizzy = dizzy > 0 ? dizzy : 0;
      s.powerMul = powerMul; s.gripMul = gripMul;
      s.wind = windX; s.windY = windY; s.windBase = windGlobal;
      s.airRotation = airRot - arcRot; s.wheelie = wheelieT; s.stoppie = stoppieT; s.lastLanding = lastLanding;
      s.turboAir = turboAir && airborne;
      writeDodge();
    }

    // ---- public step
    function step(dt, input) {
      dt = +dt;
      if (!(dt > 0) || !isFinite(dt)) { flush(); return; }
      if (dt > 0.05) dt = 0.05;
      input = input || {};
      var active = !crashed && !finished;
      inGas = active ? clamp(num(+input.gas, 0), 0, 1) : 0;
      inBrake = active ? clamp(num(+input.brake, 0), 0, 1) : 0;
      var wantBoost = active && !!input.boost;

      // fresh presses (a "pull") are what start a flip in the air
      if (inGas > 0.5 && !gasWas) { gasWas = true; if (airPush && t - gasPressT < 0.36) pushUp(); gasPressT = t; } else if (inGas < 0.3) gasWas = false;
      if (inBrake > 0.5 && !brkWas) { brkWas = true; brkPressT = t; } else if (inBrake < 0.3) brkWas = false;

      // dodge: a fresh press of input.dodge (or sim.dodge())
      var wantDodge = active && !!input.dodge;
      if (wantDodge && !dodgeWas) startDodge();
      dodgeWas = wantDodge;
      if (dodgeT > 0) dodgeT -= dt;
      if (dodgeCd > 0) dodgeCd -= dt;

      if (frozen) { t += dt; writeState(); flush(); return; }
      if (rewSafe > 0) rewSafe -= dt;
      if (rew) {
        rew.t -= dt; t += dt;
        if (rew.t <= 0) { for (var rq = 0; rq < 3; rq++) bodies[rq].vx = rew.v; W0.w = W1.w = -rew.v / R; rew = null; }
        writeState(); flush(); return;
      }
      if (lp.s === 2) {                                       // he hangs on the ledge for a moment, then stands at the run-up again
        lp.hang -= dt; t += dt;
        for (var lq = 0; lq < 3; lq++) { bodies[lq].vx = bodies[lq].vy = bodies[lq].w = 0; }
        if (lp.hang <= 0) {
          var lpHp = hp, lpBo = boost; resetDyn(); placeAt(leap.back); hp = lpHp; boost = lpBo; energy = Math.max(energy, 0.35 * energyMax);
          lp.s = 0; lp.t = 0; prevRefX = refX(); prevRefY = refY(); rocks.length = 0;
          emit('leapBack', { n: lp.n, x: prevRefX, y: prevRefY });
        }
        writeState(); flush(); return;
      }
      if (lp.s === 1) lp.t = t - lp.t0;
      if (furyOn) { furyT -= dt; if (furyT <= 0 || crashed) setFury(false); }

      computeWind(dt, refX(), refY());
      // worn motor: sputtering and overheating
      if (active && throttle > 0.2 && (wear.motor > 0.3 || overheat)) {
        sputT -= dt;
        if (sputT <= 0) {
          if (sputter) { sputter = false; sputT = (0.35 + 2.6 * rnd()) * (1.3 - Math.min(1, wear.motor)) / (overheat ? 2 : 1); }
          else { sputter = true; sputT = 0.07 + 0.16 * rnd() * (0.5 + wear.motor); }
        }
      } else { sputter = false; if (sputT < 0.3) sputT = 0.3; }
      if (active && wear.motor > 0.6 && throttle > 0.9) heat += dt * (0.08 + 0.25 * (wear.motor - 0.6));
      else heat -= dt * 0.3;
      heat = clamp(heat, 0, 1.2);
      if (heat >= 1) overheat = true; else if (heat < 0.6) overheat = false;
      if (overheat && active) {
        heatAcc += 2 * dt;                  // cooks the motor (damage -> motor wear) until the rider eases off
        if (heatAcc >= 3) { damage(heatAcc / (1 - armorReduce), 'motor', 'overheat'); heatAcc = 0; }
      }

      // throttle / energy
      var target = (energy > 0 && active) ? inGas : 0;
      var rate = target > throttle ? 7 : 10;
      throttle += clamp(target - throttle, -rate * dt, rate * dt);
      if (throttle < 0.001 && target === 0) throttle = 0;
      var fwd = C.vx * Math.cos(C.a) + C.vy * Math.sin(C.a);
      // brake -> reverse when (almost) stopped
      if (active && inBrake > 0 && inGas === 0 && energy > 0 && !airborne) {
        if (fwd < 0.45) brakeHold += dt;
        if (!reverseMode && brakeHold > 0.3 && fwd < 0.45) reverseMode = true;
        if (reverseMode && fwd > 1.2) { reverseMode = false; brakeHold = 0; }
      } else { reverseMode = false; brakeHold = 0; }
      if (active && energy > 0) {
        var use = energyUse * (throttle + (reverseMode ? 0.3 * inBrake : 0)) * dt;
        if (use > 0) { energy -= use; if (energy <= 0) { energy = 0; throttle = 0; reverseMode = false; } }
      }
      // boost
      var wasBoost = boosting;
      if (boostDef) {
        if (!wantBoost) boostLock = false;
        if (wantBoost && boost > 0 && !boostLock && (boosting || boost > Math.min(0.25, boostMax * 0.2))) {
          boosting = true; boost -= dt;
          if (boost <= 0) { boost = 0; boosting = false; boostLock = true; }
        } else {
          boosting = false;
          if (!wantBoost) boost = Math.min(boostMax, boost + boostRegen * dt);
        }
      } else boosting = false;
      if (boosting && !wasBoost) emit('boostStart', {});
      else if (!boosting && wasBoost) emit('boostEnd', {});
      // rider lean (visual + head collider): +1 = leaning back (gas), -1 = forward (brake)
      var lt = active ? (inGas - inBrake) * (airborne ? 1 : 0.45) : 0;
      lean += (lt - lean) * Math.min(1, 9 * dt);

      // integrate
      if (finite()) snapshot();
      var n = Math.max(1, Math.ceil(dt / MAX_H - 1e-9));
      var h = dt / n;
      for (var i = 0; i < n; i++) {
        substep(h);
        if (!finite()) { recover(); break; }
      }

      var rx = refX(), ry = refY();
      if (rx > maxX) maxX = rx;
      gameLogic(dt, rx, ry);

      // out of energy
      if (!crashed && !finished && energy <= 0 && !outOfEnergy) {
        if (Math.abs(fwd) < 0.3 && !boosting) { emptyT += dt; if (emptyT >= 2) { outOfEnergy = true; if (!emptySent) { emptySent = true; emit('empty', {}); } } }
        else emptyT = 0;
      } else if (energy > 0) { emptyT = 0; if (outOfEnergy) { outOfEnergy = false; emptySent = false; } }

      // stop simulating once far below the world
      if (crashed && ry < Math.min(killY, waterY === null ? killY : waterY - 6) - 8) {
        frozen = true;
        for (var b = 0; b < 3; b++) { bodies[b].vx = bodies[b].vy = bodies[b].w = 0; }
      }
      prevRefX = rx; prevRefY = ry;
      writeState();
      flush();
    }

    function respawn() {
      var keepChase = chaseX;
      if (crashed && crashReason === 'head') {
        headStreak = (lastHeadX !== null && Math.abs(crashX - lastHeadX) <= 30) ? headStreak + 1 : 1;
        lastHeadX = crashX;
        if (headStreak >= 2) flipAssistCp = checkpointX;
      } else if (crashed) { headStreak = 0; lastHeadX = null; }
      resetDyn();
      finished = false;
      placeAt(checkpointX);
      rocks.length = 0; heat = 0; overheat = false;
      energy = Math.max(energy, 0.6 * energyMax);
      hp = hpMax;
      if (boostDef) boost = Math.max(boost, boostMax * 0.5);
      if (keepChase !== null) { chaseX = Math.min(keepChase, refX() - 25); chaseHold = 2.5; }
      prevRefX = refX(); prevRefY = refY();
      if (prevRefX > maxX) maxX = prevRefX;
      writeState();
      flush();
    }
    function reset() { evq = []; fullReset(); }
    function addEnergy(frac) {
      frac = num(+frac, 0);
      energy = clamp(energy + frac * energyMax, 0, energyMax);
      if (energy > 0) { emptyT = 0; if (outOfEnergy && !crashed) { outOfEnergy = false; emptySent = false; } }
      state.energy = energy; state.outOfEnergy = outOfEnergy;
    }
    function addBoost(sec) {
      if (!boostDef) return;
      boost = clamp(boost + num(+sec, 0), 0, boostMax);
      if (boost > 0.25) boostLock = false;
      state.boost = boost;
    }

    // FURIA TOTALE (core decides when): on → dur seconds of ×power, ×top speed and no damage
    function setFury(on, dur) {
      if (on) {
        if (crashed || finished) return false;
        furyOn = true; furyDur = Math.max(0.5, num(+dur, 6)); furyT = furyDur;
      } else if (furyOn) { furyOn = false; furyT = 0; }
      state.fury = furyOn; state.furyT = furyOn ? furyT : 0; state.furyDur = furyDur;
      return true;
    }

    fullReset();

    api = {
      setFury: function (on, dur) { var r = setFury(on, dur); flush(); return r; },
      difficulty: dprof ? dprof.id || null : null,
      state: state, objects: objects, level: level, stats: stats, geometry: geo,
      step: step, respawn: respawn, reset: reset, addEnergy: addEnergy, addBoost: addBoost,
      groundY: function (x) { return world.groundAt(x); },
      // v2
      rocks: rocks, wear: wear, finishLocked: false,
      // called from outside a step (enemies, core): their events go out at once
      heal: function (amount, wearRepair) { var r = heal(amount, wearRepair); flush(); return r; },
      drain: function (amount, lethal) { var r = drain(amount, lethal); flush(); return r; },
      armorCap: armorCap, armorReduce: armorReduce,
      airRules: { thrust: AIR_THRUST, capTerrain: CAP_T / gRel, capJump: CAP_J / gRel, airT0: AIR_T0 / gRel, gRel: gRel },
      gravityAt: function (x) { return gAt(+x); },
      // world 4
      timeAt: function (x) { return tkAt(+x); }, beltAt: function (x) { return beltAt(+x); },
      goldenHour: function (sec) {
        if (crashed || finished) return false;
        sec = clamp(num(+sec, 3.5), 0.5, 10); golden = Math.max(golden, sec);
        emit('goldenHour', { sec: sec }); writeState(); flush(); return true;
      },
      setWeather: function (w) { wxGrip = clamp(num(w && w.grip, 1), 0.8, 1); wxGust = clamp(num(w && w.gust, 0), -4, 4); },
      capHits: function () { return capHits; },
      hit: function (x, y, ix, iy, dmg, source) { var r = hit(x, y, ix, iy, dmg, source); flush(); return r; },
      // v4 dodge: start one (false while cooling down) / ask whether an attack passes through it
      dodge: function () { var r = startDodge(); flush(); return r; },
      // skills: a blow that bounces off the pot lid (enemies.js asks before it hurts) / a shove forward after a perfect landing
      lid: function (x, y) { if (!(lidN > 0) || crashed || finished) return false; lidN--; emit('lid', { x: num(+x, refX()), y: num(+y, refY()), left: lidN }); flush(); return true; },
      nudge: function (dv) {
        if (crashed || finished || frozen || lp.s) return;
        var cs = Math.cos(C.a), sn = Math.sin(C.a), k = clamp(1.25 * topSpeed - (C.vx * cs + C.vy * sn), 0, clamp(num(+dv, 0), 0, 6));
        for (var q = 0; q < 3; q++) { bodies[q].vx += cs * k; bodies[q].vy += sn * k; }
      },
      dodgeHit: function (source, x, y) { var r = dodgeHit(source, x, y); flush(); return r; },
      applyImpulse: function (ix, iy, x, y) { applyImpulse(ix, iy, x, y); state.vx = C.vx; state.vy = C.vy; },
      windAt: function (x) {            // level wind + zones at x (for render / enemies); [wx, wy]
        var wx = windGlobal, wy = 0, i, o, hw, d, kz, v = [0, 0];
        for (i = 0; i < windZones.length; i++) {
          o = windZones[i]; if (o.dead) continue;
          hw = Math.max(1, num(o.w, 8)) / 2; d = Math.abs(x - o.x);
          if (d >= hw + 1.5) continue;
          kz = d <= hw ? 1 : (hw + 1.5 - d) / 1.5;
          zoneVec(o, v); wx += v[0] * kz; wy += v[1] * kz;
        }
        return [clamp(wx, -WIND_MAX, WIND_MAX), clamp(wy, -WIND_MAX, WIND_MAX)];
      }
    };
    return api;
  }

  // World 4 clock hammer {x, w, y, h, period, phase}: position in its cycle (0 = the moment of impact) and its pose.
  // u: 0 = up (rest), 1 = on the ground · impact: within 0.12 s after the slam · warn: 0..1 over the last 0.8 s before it
  var HAM_FALL = 0.2, HAM_DOWN = 0.3, HAM_RISE = 1.1, HAM_WARN = 0.8;
  function hammerCycle(h, t) { var P = Math.max(1.8, num(h.period, 3)), c = (t / P + num(h.phase, 0)) % 1; return (c < 0 ? c + 1 : c) * P; }
  function hammerPos(h, t) {
    var P = Math.max(1.8, num(h.period, 3)), c = hammerCycle(h, t), left = P - c, u = 0, rise = Math.min(HAM_RISE, P - HAM_DOWN - HAM_FALL - 0.3);
    if (c < HAM_DOWN) u = 1;
    else if (c < HAM_DOWN + rise) { u = 1 - (c - HAM_DOWN) / rise; u = u * u * (3 - 2 * u); }
    if (left < HAM_FALL) { var f = 1 - left / HAM_FALL; u = Math.max(u, f * f); }
    return { u: u, impact: c < 0.12, warn: left < HAM_WARN ? 1 - left / HAM_WARN : 0, next: left };
  }

  RB.physics = { create: create, geometry: geometry, SUBSTEP: MAX_H, hammerPos: hammerPos };
})();
