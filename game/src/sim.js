/* Lentera Akar — deterministic 2D simulation core (classic script, file:// safe).
   Single source of truth for physics/rules; the renderer only reads snapshots.
   No Date, no Math.random: same intent sequence => same result, always.
   Coordinates: sim x east, y south, 1 tile = 1 unit, tile (x,y) center = x+0.5,y+0.5. */
var LA = (typeof window !== 'undefined')
  ? (window.LA = window.LA || {})
  : (globalThis.LA = globalThis.LA || {});

LA.TICK = 120;                 // fixed ticks per second
LA.DT = 1 / LA.TICK;
LA.CONST = {
  maxSpeed: 4.6,               // tiles / second
  precisionFactor: 0.45,       // Shift precision speed multiplier
  accel: 14,                   // tiles / second^2 toward target velocity
  damping: 3.2,                // 1/s velocity decay with no input
  brakeDecel: 16,              // tiles / second^2 while braking
  radius: 0.22,                // hitbox radius (visual lantern ~0.32)
  railZapDist: 0.30,           // center-to-rail-segment distance that zaps
  arcZapDist: 0.34,            // center-to-arc-segment distance that crashes
  crashSpeed: 2.2,             // rail contact at/above this speed = hard crash
  zapPenalty: 3,               // seconds
  crashPenalty: 6,             // seconds
  zapInvuln: 0.9,              // seconds of immunity after a soft zap
  respawnInvuln: 1.0,          // seconds of immunity after respawn
  respawnTime: 0.55,           // seconds spent in 'respawning' state
  toolTime: 4,                 // resin shield duration, seconds
  maxCharges: 3,
  startCharges: 1,
  podDist: 0.55,
  checkpointDist: 0.7,
  exitDist: 0.65,
  fogRadius: 2.6,              // minimap reveal radius, tiles
  arcOnTime: 0.9,              // seconds an arc gate stays live
  arcWarnTime: 0.7             // telegraph seconds before it goes live
};

/* ---------- geometry helpers ---------- */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

/* Distance from point to segment; also returns closest point + normal. */
function segDist(px, py, x1, y1, x2, y2) {
  var dx = x2 - x1, dy = y2 - y1;
  var len2 = dx * dx + dy * dy;
  var t = len2 > 0 ? clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1) : 0;
  var cx = x1 + dx * t, cy = y1 + dy * t;
  var ox = px - cx, oy = py - cy;
  var d = Math.sqrt(ox * ox + oy * oy);
  return { d: d, cx: cx, cy: cy, nx: d > 1e-9 ? ox / d : 0, ny: d > 1e-9 ? oy / d : -1 };
}

/* ---------- level parsing ---------- */
LA.parseLevel = function (level) {
  var grid = level.grid, h = grid.length, w = grid[0].length;
  var walls = new Set(), start = null, exit = null;
  var checkpoints = [], pods = [], railTiles = [], arcTiles = [];
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var c = grid[y][x];
      if (c === '#') walls.add(x + ',' + y);
      else if (c === 'S') start = { x: x, y: y };
      else if (c === 'E') exit = { x: x, y: y };
      else if (c === 'C') checkpoints.push({ x: x, y: y });
      else if (c === 'o') pods.push({ x: x, y: y, id: pods.length });
      else if (c === 'x') railTiles.push({ x: x, y: y });
      else if (c === 'G') arcTiles.push({ x: x, y: y });
    }
  }
  /* Rail segments join centers of orthogonally adjacent x tiles;
     an isolated x becomes a point segment. */
  var railSet = new Set(railTiles.map(function (t) { return t.x + ',' + t.y; }));
  var rails = [], joined = new Set();
  railTiles.forEach(function (t) {
    [[1, 0], [0, 1]].forEach(function (d) {
      var nx = t.x + d[0], ny = t.y + d[1];
      if (railSet.has(nx + ',' + ny)) {
        rails.push({ x1: t.x + 0.5, y1: t.y + 0.5, x2: nx + 0.5, y2: ny + 0.5 });
        joined.add(t.x + ',' + t.y); joined.add(nx + ',' + ny);
      }
    });
  });
  railTiles.forEach(function (t) {
    if (!joined.has(t.x + ',' + t.y)) {
      rails.push({ x1: t.x + 0.5, y1: t.y + 0.5, x2: t.x + 0.5, y2: t.y + 0.5 });
    }
  });
  /* Arc segments from level metadata, matched to G tiles by coordinates. */
  var arcs = (level.arcs || []).map(function (a) {
    var cx = a.x + 0.5, cy = a.y + 0.5;
    return {
      x: a.x, y: a.y, dir: a.dir, period: a.period, offset: a.offset || 0,
      x1: a.dir === 'h' ? cx - 0.5 : cx, y1: a.dir === 'h' ? cy : cy - 0.5,
      x2: a.dir === 'h' ? cx + 0.5 : cx, y2: a.dir === 'h' ? cy : cy + 0.5
    };
  });
  return {
    w: w, h: h, walls: walls, start: start, exit: exit,
    checkpoints: checkpoints, pods: pods, rails: rails, arcs: arcs,
    railTiles: railTiles, arcTiles: arcTiles, grid: grid
  };
};

/* ---------- level validation ---------- */
LA.validateLevel = function (level) {
  var errors = [], p = LA.parseLevel(level);
  if (!p.start) errors.push('missing S');
  if (!p.exit) errors.push('missing E');
  if (p.checkpoints.length < 1) errors.push('no checkpoint');
  if (p.arcs.length !== p.arcTiles.length) {
    errors.push('arcs metadata ' + p.arcs.length + ' != G tiles ' + p.arcTiles.length);
  }
  p.arcs.forEach(function (a) {
    if (level.grid[a.y][a.x] !== 'G') errors.push('arc metadata not on G tile ' + a.x + ',' + a.y);
    var off = a.period - LA.CONST.arcOnTime - LA.CONST.arcWarnTime;
    if (off < 1.2) errors.push('arc at ' + a.x + ',' + a.y + ' safe window ' + off.toFixed(2) + 's < 1.2s');
  });

  /* BFS over non-wall tiles (x and G are passable). */
  var dist = {}, prev = {}, queue = [];
  if (p.start) {
    dist[p.start.x + ',' + p.start.y] = 0;
    queue.push(p.start);
    while (queue.length) {
      var cur = queue.shift(), cd = dist[cur.x + ',' + cur.y];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var nx = cur.x + d[0], ny = cur.y + d[1], k = nx + ',' + ny;
        if (nx < 0 || ny < 0 || nx >= p.w || ny >= p.h) return;
        if (p.walls.has(k) || dist[k] !== undefined) return;
        dist[k] = cd + 1; prev[k] = cur.x + ',' + cur.y;
        queue.push({ x: nx, y: ny });
      });
    }
  }
  var pathLen = p.exit ? dist[p.exit.x + ',' + p.exit.y] : undefined;
  if (pathLen === undefined) errors.push('exit unreachable from start');
  p.checkpoints.forEach(function (c, i) {
    if (dist[c.x + ',' + c.y] === undefined) errors.push('checkpoint ' + i + ' unreachable');
  });
  p.pods.forEach(function (pod) {
    if (dist[pod.x + ',' + pod.y] === undefined) errors.push('pod ' + pod.id + ' unreachable');
  });

  /* Spawn safety: distance from start center to nearest rail segment. */
  if (p.start) {
    var sx = p.start.x + 0.5, sy = p.start.y + 0.5, nearest = Infinity;
    p.rails.forEach(function (r) {
      nearest = Math.min(nearest, segDist(sx, sy, r.x1, r.y1, r.x2, r.y2).d);
    });
    if (nearest <= 0.8) errors.push('spawn too close to rail: ' + nearest.toFixed(2));
  }

  /* minClearance: smallest distance-to-wall (tile units, BFS transform)
     along the shortest S->E path. Corridors 2 tiles wide give >= 1. */
  var clear = {}, cq = [];
  p.walls.forEach(function (k) { clear[k] = 0; cq.push(k); });
  while (cq.length) {
    var k2 = cq.shift(), parts = k2.split(','), kx = +parts[0], ky = +parts[1];
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      var nx = kx + d[0], ny = ky + d[1], nk = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= p.w || ny >= p.h || clear[nk] !== undefined) return;
      clear[nk] = clear[k2] + 1; cq.push(nk);
    });
  }
  var minClearance = Infinity;
  if (p.exit && pathLen !== undefined) {
    var k3 = p.exit.x + ',' + p.exit.y;
    while (k3) { minClearance = Math.min(minClearance, clear[k3]); k3 = prev[k3]; }
  }
  return {
    ok: errors.length === 0, errors: errors,
    stats: { pathLen: pathLen === undefined ? -1 : pathLen, minClearance: minClearance }
  };
};

/* ---------- simulation ---------- */
LA.createSim = function (levelIndex) {
  var K = LA.CONST, DT = LA.DT;
  var level = LA.LEVELS[levelIndex];
  var parsed = LA.parseLevel(level);

  var sim = {
    levelIndex: levelIndex,
    level: level,
    parsed: parsed,
    tick: 0,
    time: 0,                    // running seconds (starts on first input)
    penalty: 0,
    started: false,
    pos: { x: parsed.start.x + 0.5, y: parsed.start.y + 0.5 },
    vel: { x: 0, y: 0 },
    state: 'ready',             // ready|moving|braking|zapped|respawning|finished
    zaps: 0,
    crashes: 0,
    clean: true,
    charges: K.startCharges,
    protectedT: 0,
    invulnT: 0,
    checkpointIndex: -1,        // -1 = start is the respawn point
    litCheckpoints: new Set(),
    takenPods: new Set(),
    fog: new Set(),
    events: [],                 // drained by the shell each frame
    finished: false
  };
  var respawnT = 0, zappedT = 0, prevTool = false;

  sim.totalTime = function () { return sim.time + sim.penalty; };

  sim.medal = function () {
    if (!sim.finished) return null;
    var t = sim.totalTime(), par = level.par;
    if (t <= par) return 'emas';
    if (t <= par * 1.4) return 'perak';
    if (t <= par * 2) return 'perunggu';
    return 'selesai';
  };

  sim.score = function () {
    return Math.max(0, Math.round(
      10000 - sim.totalTime() * 40 - sim.zaps * 250 +
      (sim.clean ? 1500 : 0) + sim.takenPods.size * 300));
  };

  /* Arc phase from tick only (never wall clock):
     cycle t in [0,period): on [0,0.9), off, warn in last 0.7s before on. */
  sim.arcPhase = function (arc) {
    var t = (sim.tick * DT + arc.offset) % arc.period;
    if (t < K.arcOnTime) return 'on';
    if (t >= arc.period - K.arcWarnTime) return 'warn';
    return 'off';
  };

  /* Distance to nearest rail or telegraphing/live arc (for hitbox ring). */
  sim.dangerDist = function () {
    var best = Infinity;
    parsed.rails.forEach(function (r) {
      best = Math.min(best, segDist(sim.pos.x, sim.pos.y, r.x1, r.y1, r.x2, r.y2).d);
    });
    parsed.arcs.forEach(function (a) {
      if (sim.arcPhase(a) !== 'off') {
        best = Math.min(best, segDist(sim.pos.x, sim.pos.y, a.x1, a.y1, a.x2, a.y2).d);
      }
    });
    return best;
  };

  function revealFog() {
    var r = K.fogRadius, x0 = Math.floor(sim.pos.x - r), x1 = Math.floor(sim.pos.x + r);
    var y0 = Math.floor(sim.pos.y - r), y1 = Math.floor(sim.pos.y + r);
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= parsed.w || y >= parsed.h) continue;
        var dx = x + 0.5 - sim.pos.x, dy = y + 0.5 - sim.pos.y;
        if (dx * dx + dy * dy <= r * r) sim.fog.add(x + ',' + y);
      }
    }
  }
  revealFog();

  function respawnPoint() {
    var t = sim.checkpointIndex >= 0
      ? parsed.checkpoints[sim.checkpointIndex] : parsed.start;
    return { x: t.x + 0.5, y: t.y + 0.5 };
  }

  function hardCrash(x, y) {
    sim.crashes++;
    sim.penalty += K.crashPenalty;
    sim.clean = false;
    sim.state = 'respawning';
    respawnT = K.respawnTime;
    sim.vel.x = 0; sim.vel.y = 0;
    sim.events.push({ type: 'crash', x: x, y: y, penalty: K.crashPenalty });
  }

  /* Circle vs wall AABBs: push out along smallest penetration, kill the
     velocity component into the wall (slide). Returns true on contact. */
  function collideWalls() {
    var contact = false, r = K.radius;
    for (var iter = 0; iter < 3; iter++) {
      var tx = Math.floor(sim.pos.x), ty = Math.floor(sim.pos.y), pushed = false;
      for (var y = ty - 1; y <= ty + 1; y++) {
        for (var x = tx - 1; x <= tx + 1; x++) {
          if (!parsed.walls.has(x + ',' + y)) continue;
          var cx = clamp(sim.pos.x, x, x + 1), cy = clamp(sim.pos.y, y, y + 1);
          var ox = sim.pos.x - cx, oy = sim.pos.y - cy;
          var d2 = ox * ox + oy * oy;
          if (d2 >= r * r) continue;
          contact = true; pushed = true;
          if (d2 > 1e-12) {
            var d = Math.sqrt(d2), nx = ox / d, ny = oy / d;
            sim.pos.x = cx + nx * r; sim.pos.y = cy + ny * r;
            var vn = sim.vel.x * nx + sim.vel.y * ny;
            if (vn < 0) { sim.vel.x -= vn * nx; sim.vel.y -= vn * ny; }
          } else {
            /* Center inside the wall tile: push out the nearest face. */
            var faces = [
              { d: sim.pos.x - x, nx: -1, ny: 0 }, { d: x + 1 - sim.pos.x, nx: 1, ny: 0 },
              { d: sim.pos.y - y, nx: 0, ny: -1 }, { d: y + 1 - sim.pos.y, nx: 0, ny: 1 }
            ].sort(function (a, b) { return a.d - b.d; })[0];
            sim.pos.x += faces.nx * (faces.d + r);
            sim.pos.y += faces.ny * (faces.d + r);
            var vn2 = sim.vel.x * faces.nx + sim.vel.y * faces.ny;
            if (vn2 < 0) { sim.vel.x -= vn2 * faces.nx; sim.vel.y -= vn2 * faces.ny; }
          }
        }
      }
      if (!pushed) break;
    }
    return contact;
  }

  sim.step = function (intent) {
    intent = intent || {};
    if (sim.finished) { sim.tick++; return; }
    sim.tick++;

    /* Respawn sequence: input ignored, timer keeps running. */
    if (sim.state === 'respawning') {
      sim.time += DT;
      respawnT -= DT;
      if (respawnT <= 0) {
        var rp = respawnPoint();
        sim.pos.x = rp.x; sim.pos.y = rp.y;
        sim.vel.x = 0; sim.vel.y = 0;
        sim.invulnT = K.respawnInvuln;
        sim.state = 'ready';
        revealFog();
        sim.events.push({ type: 'respawn', x: rp.x, y: rp.y });
      }
      prevTool = !!intent.tool;
      return;
    }

    var mx = clamp(intent.mx || 0, -1, 1), my = clamp(intent.my || 0, -1, 1);
    var mag = Math.sqrt(mx * mx + my * my);
    if (mag > 1) { mx /= mag; my /= mag; mag = 1; }
    if (!sim.started && mag > 0.01) sim.started = true;
    if (sim.started) sim.time += DT;

    if (sim.protectedT > 0) sim.protectedT = Math.max(0, sim.protectedT - DT);
    if (sim.invulnT > 0) sim.invulnT = Math.max(0, sim.invulnT - DT);
    if (zappedT > 0) zappedT = Math.max(0, zappedT - DT);

    /* Resin shield tool (edge-triggered). */
    if (intent.tool && !prevTool && sim.charges > 0 && sim.protectedT <= 0) {
      sim.charges--;
      sim.protectedT = K.toolTime;
      sim.events.push({ type: 'tool', x: sim.pos.x, y: sim.pos.y });
    }
    prevTool = !!intent.tool;

    /* Inertia physics: accelerate toward target velocity. */
    var speed = Math.sqrt(sim.vel.x * sim.vel.x + sim.vel.y * sim.vel.y);
    if (intent.brake && speed > 0) {
      var ns = Math.max(0, speed - K.brakeDecel * DT);
      sim.vel.x *= ns / speed; sim.vel.y *= ns / speed;
    } else if (mag > 0.01) {
      var target = K.maxSpeed * mag * (intent.precision ? K.precisionFactor : 1);
      var tvx = (mx / (mag || 1)) * target, tvy = (my / (mag || 1)) * target;
      var dvx = tvx - sim.vel.x, dvy = tvy - sim.vel.y;
      var dv = Math.sqrt(dvx * dvx + dvy * dvy), maxDv = K.accel * DT;
      if (dv <= maxDv) { sim.vel.x = tvx; sim.vel.y = tvy; }
      else { sim.vel.x += dvx / dv * maxDv; sim.vel.y += dvy / dv * maxDv; }
    } else {
      var damp = Math.max(0, 1 - K.damping * DT);
      sim.vel.x *= damp; sim.vel.y *= damp;
      if (Math.abs(sim.vel.x) < 0.001) sim.vel.x = 0;
      if (Math.abs(sim.vel.y) < 0.001) sim.vel.y = 0;
    }

    /* Integrate with substeps so max speed can never tunnel a wall. */
    speed = Math.sqrt(sim.vel.x * sim.vel.x + sim.vel.y * sim.vel.y);
    var sub = Math.max(1, Math.ceil(speed * DT / 0.08));
    for (var i = 0; i < sub; i++) {
      sim.pos.x += sim.vel.x * DT / sub;
      sim.pos.y += sim.vel.y * DT / sub;
      collideWalls();
    }
    revealFog();

    /* Hazard rules (priority: hard crash > soft zap > pickups > exit).
       Shield or immunity suppresses punishment, never wall collision. */
    var vulnerable = sim.protectedT <= 0 && sim.invulnT <= 0;
    var crashed = false;
    if (vulnerable) {
      for (var ai = 0; ai < parsed.arcs.length && !crashed; ai++) {
        var arc = parsed.arcs[ai];
        if (sim.arcPhase(arc) !== 'on') continue;
        if (segDist(sim.pos.x, sim.pos.y, arc.x1, arc.y1, arc.x2, arc.y2).d < K.arcZapDist) {
          hardCrash(sim.pos.x, sim.pos.y);
          crashed = true;
        }
      }
      if (!crashed) {
        for (var ri = 0; ri < parsed.rails.length; ri++) {
          var rail = parsed.rails[ri];
          var hit = segDist(sim.pos.x, sim.pos.y, rail.x1, rail.y1, rail.x2, rail.y2);
          if (hit.d >= K.railZapDist) continue;
          var contactSpeed = Math.sqrt(sim.vel.x * sim.vel.x + sim.vel.y * sim.vel.y);
          if (contactSpeed >= K.crashSpeed) {
            hardCrash(sim.pos.x, sim.pos.y);
            crashed = true;
          } else {
            sim.zaps++;
            sim.penalty += K.zapPenalty;
            sim.clean = false;
            sim.invulnT = K.zapInvuln;
            zappedT = 0.25;
            /* Small bounce away from the rail, tangential motion damped. */
            sim.pos.x = hit.cx + hit.nx * (K.railZapDist + 0.04);
            sim.pos.y = hit.cy + hit.ny * (K.railZapDist + 0.04);
            collideWalls();
            var vn3 = sim.vel.x * hit.nx + sim.vel.y * hit.ny;
            sim.vel.x = (sim.vel.x - vn3 * hit.nx) * 0.3 + hit.nx * 1.2;
            sim.vel.y = (sim.vel.y - vn3 * hit.ny) * 0.3 + hit.ny * 1.2;
            sim.events.push({ type: 'zap', x: sim.pos.x, y: sim.pos.y, penalty: K.zapPenalty });
          }
          break; /* one contact, one punishment */
        }
      }
    }
    if (crashed) return;

    /* Pickups and triggers. */
    parsed.pods.forEach(function (pod) {
      if (sim.takenPods.has(pod.id)) return;
      var dx = pod.x + 0.5 - sim.pos.x, dy = pod.y + 0.5 - sim.pos.y;
      if (dx * dx + dy * dy < K.podDist * K.podDist) {
        sim.takenPods.add(pod.id);
        sim.charges = Math.min(K.maxCharges, sim.charges + 1);
        sim.events.push({ type: 'pod', x: pod.x + 0.5, y: pod.y + 0.5, id: pod.id });
      }
    });
    parsed.checkpoints.forEach(function (c, idx) {
      var dx = c.x + 0.5 - sim.pos.x, dy = c.y + 0.5 - sim.pos.y;
      if (dx * dx + dy * dy < K.checkpointDist * K.checkpointDist) {
        if (!sim.litCheckpoints.has(idx)) {
          sim.litCheckpoints.add(idx);
          sim.events.push({ type: 'checkpoint', x: c.x + 0.5, y: c.y + 0.5, index: idx });
        }
        sim.checkpointIndex = idx;
      }
    });
    var ex = parsed.exit.x + 0.5 - sim.pos.x, ey = parsed.exit.y + 0.5 - sim.pos.y;
    if (ex * ex + ey * ey < K.exitDist * K.exitDist) {
      sim.finished = true;
      sim.state = 'finished';
      sim.events.push({
        type: 'finish', x: sim.pos.x, y: sim.pos.y,
        totalTime: sim.totalTime(), medal: sim.medal(), score: sim.score()
      });
      return;
    }

    /* Derive locomotion state. */
    speed = Math.sqrt(sim.vel.x * sim.vel.x + sim.vel.y * sim.vel.y);
    if (zappedT > 0) sim.state = 'zapped';
    else if (intent.brake && speed > 0.3) sim.state = 'braking';
    else if (speed > 0.15) sim.state = 'moving';
    else sim.state = 'ready';
  };

  return sim;
};

if (typeof module !== 'undefined' && module.exports) module.exports = LA;
