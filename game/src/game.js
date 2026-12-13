// The Burrow Mouse and the Live Roots — game shell.
// One-way flow: InputIntent -> Simulation (sim.js, the single truth) ->
// Snapshot/Event -> Renderer / HUD / Minimap / Audio. Presentation never
// writes back into the simulation. Fixed timestep 120 ticks/sec with an
// accumulator capped against the spiral of death; render interpolates by
// simply drawing the latest tick (ticks are 8.3ms, below frame time).
(function () {
  'use strict';
  var LA = window.LA;
  var SAVE_KEY = 'lentera-akar-save-v1';

  function loadSave() {
    try {
      var raw = window.localStorage.getItem(SAVE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* file:// or private mode: fall back to memory */ }
    return { best: {}, unlocked: 1, muted: false, quality: 'high', reduceFlash: false };
  }
  function storeSave(save) {
    try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* memory only */ }
  }

  var save = loadSave();
  var stage = document.getElementById('stage');
  var renderer = LA.createRenderer(stage);
  var audio = LA.createAudio();
  audio.setMuted(!!save.muted);

  var shell = {
    mode: 'menu',           // menu | preview | playing | paused | complete
    levelIndex: 0,
    sim: null,
    parsed: null,
    previewUntil: 0,
    tutorialUntil: 0,
    keys: {},
    mouseDown: false,
    mousePoint: null,
    toolQueued: false,
    restartHeldSince: 0,
    lastFrame: 0,
    accumulator: 0,
    fpsEma: 60,
    quality: save.quality || 'high',
    shot: null,
  };

  var hud = LA.createHud({
    onStart: function (i) { startLevel(i); },
    onNext: function () { startLevel(Math.min(LA.LEVELS.length - 1, shell.levelIndex + 1)); },
    onRetry: function () { startLevel(shell.levelIndex); },
    onMenu: function () { toMenu(); },
    onResume: function () { setPaused(false); },
    onMute: function () { toggleMute(); },
    onQuality: function () { cycleQuality(); },
  });
  hud.setMuted(!!save.muted);
  renderer.setQuality(shell.quality);
  var QUALITY_LABEL = { high: 'HIGH', med: 'MEDIUM', low: 'LOW' };
  hud.setQuality(QUALITY_LABEL[shell.quality] || 'HIGH');

  function toMenu() {
    shell.mode = 'menu';
    hud.hideOverlays();
    hud.setSelected(shell.levelIndex);
    hud.showMenu(LA.LEVELS, save);
  }

  function startLevel(index) {
    shell.levelIndex = index;
    shell.sim = LA.createSim(index);
    shell.parsed = shell.sim.parsed;
    renderer.loadLevel(LA.LEVELS[index], shell.parsed, shell.sim);
    hud.hideOverlays();
    shell.mode = 'preview';
    shell.previewUntil = performance.now() + 2000;
    shell.tutorialUntil = performance.now() + 12000;
    hud.showPreview(LA.LEVELS[index]);
    hud.tutorial(index === 0
      ? 'Hold-drag to guide the mouse, or use WASD. Brake (Space) before corners. Live roots sting you: +3 seconds.'
      : 'E = Mud Coat for 4 seconds. Arc-root gates hum before they fire — wait for the safe window.');
    audio.resume();
    audio.ambientStart();
    drawHud();
  }

  function setPaused(on) {
    if (on && shell.mode === 'playing') {
      shell.mode = 'paused';
      hud.showPause(true);
    } else if (!on && shell.mode === 'paused') {
      shell.mode = 'playing';
      hud.showPause(false);
      shell.lastFrame = performance.now();
    }
  }

  function toggleMute() {
    save.muted = !save.muted;
    audio.setMuted(save.muted);
    hud.setMuted(save.muted);
    storeSave(save);
  }

  function cycleQuality() {
    var order = ['high', 'med', 'low'];
    shell.quality = order[(order.indexOf(shell.quality) + 1) % order.length];
    save.quality = shell.quality;
    renderer.setQuality(shell.quality);
    storeSave(save);
    hud.setQuality(QUALITY_LABEL[shell.quality]);
    hud.banner('Quality: ' + QUALITY_LABEL[shell.quality], '', 'info');
  }

  function finishLevel() {
    var sim = shell.sim;
    var total = sim.totalTime();
    var medal = sim.medal();
    var prev = save.best[shell.levelIndex];
    var isBest = !prev || total < prev.time;
    if (isBest) {
      save.best[shell.levelIndex] = { time: total, score: sim.score(), medal: medal };
    }
    save.unlocked = Math.max(save.unlocked || 1, Math.min(LA.LEVELS.length, shell.levelIndex + 2));
    storeSave(save);
    shell.mode = 'complete';
    hud.showComplete({
      levelName: LA.LEVELS[shell.levelIndex].name,
      time: sim.time, penalty: sim.penalty, total: total,
      score: sim.score(), medal: medal, zaps: sim.zaps, crashes: sim.crashes,
      clean: sim.clean, pods: sim.takenPods.size,
      best: save.best[shell.levelIndex].time, isBest: isBest,
      hasNext: shell.levelIndex < LA.LEVELS.length - 1,
    });
  }

  // ---- input -------------------------------------------------------------
  function readIntent() {
    var mx = 0, my = 0;
    var k = shell.keys;
    if (k['a'] || k['arrowleft']) mx -= 1;
    if (k['d'] || k['arrowright']) mx += 1;
    if (k['w'] || k['arrowup']) my -= 1;
    if (k['s'] || k['arrowdown']) my += 1;
    if (mx !== 0 || my !== 0) {
      var len = Math.hypot(mx, my);
      mx /= len; my /= len;
    } else if (shell.mouseDown && shell.mousePoint && shell.sim) {
      // Drag-to-pull: cursor distance on the floor plane is target speed.
      var dx = shell.mousePoint.x - shell.sim.pos.x;
      var dy = shell.mousePoint.y - shell.sim.pos.y;
      var dist = Math.hypot(dx, dy);
      var dead = 0.35, full = 3.0;
      if (dist > dead) {
        var mag = Math.min(1, (dist - dead) / (full - dead));
        mx = (dx / dist) * mag;
        my = (dy / dist) * mag;
      }
    }
    var intent = {
      mx: mx, my: my,
      precision: !!(k['shift']),
      brake: !!(k[' ']),
      tool: shell.toolQueued,
    };
    shell.toolQueued = false;
    return intent;
  }

  window.addEventListener('keydown', function (e) {
    var key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(key) >= 0) e.preventDefault();
    if (key === 'escape' || key === 'p') {
      if (shell.mode === 'playing') setPaused(true);
      else if (shell.mode === 'paused') setPaused(false);
      return;
    }
    if (key === 'm') { toggleMute(); return; }
    if (key === 'e' && !e.repeat) shell.toolQueued = true;
    if (key === 'r' && !e.repeat) shell.restartHeldSince = performance.now();
    if (key === 'enter') {
      if (shell.mode === 'menu') {
        var sel = hud.selectedLevel ? hud.selectedLevel() : shell.levelIndex;
        startLevel(Math.max(0, Math.min(sel, (save.unlocked || 1) - 1, LA.LEVELS.length - 1)));
      }
      else if (shell.mode === 'complete') startLevel(Math.min(LA.LEVELS.length - 1, shell.levelIndex + 1));
    }
    shell.keys[key] = true;
    audio.resume();
  });
  window.addEventListener('keyup', function (e) {
    var key = e.key.toLowerCase();
    shell.keys[key] = false;
    if (key === 'r') shell.restartHeldSince = 0;
  });
  window.addEventListener('blur', function () {
    shell.keys = {};
    shell.mouseDown = false;
    if (shell.mode === 'playing') setPaused(true);
  });

  stage.addEventListener('pointerdown', function (e) {
    shell.mouseDown = true;
    shell.mousePoint = renderer.raycastFloor(e.clientX, e.clientY);
    audio.resume();
  });
  window.addEventListener('pointermove', function (e) {
    if (shell.mouseDown) shell.mousePoint = renderer.raycastFloor(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', function () { shell.mouseDown = false; });
  window.addEventListener('pointercancel', function () { shell.mouseDown = false; });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      shell.keys = {};
      shell.mouseDown = false;
      if (shell.mode === 'playing') setPaused(true);
    }
  });
  window.addEventListener('resize', function () { renderer.resize(); });

  // ---- events ------------------------------------------------------------
  function drainEvents() {
    var sim = shell.sim;
    if (!sim) return;
    for (var i = 0; i < sim.events.length; i++) {
      var ev = sim.events[i];
      renderer.handleEvent(ev, sim);
      audio.event(ev.type);
      if (ev.type === 'zap') hud.banner('STUNG +3.0', 'live root — clean bonus lost', 'zap');
      else if (ev.type === 'crash') hud.banner('HARD CRASH +6.0', 'back to the checkpoint', 'crash');
      else if (ev.type === 'checkpoint') hud.banner('CHECKPOINT LIT', '', 'good');
      else if (ev.type === 'pod') hud.banner('CHEESE +1', 'press E for a 4-second mud coat', 'good');
      else if (ev.type === 'tool') hud.banner('MUD COAT', 'live roots & arcs safe for 4 seconds', 'good');
      else if (ev.type === 'finish') finishLevel();
    }
    sim.events.length = 0;
  }

  function arcHumLevel() {
    var sim = shell.sim;
    if (!sim || !shell.parsed.arcs.length) return 0;
    var best = 0;
    for (var i = 0; i < shell.parsed.arcs.length; i++) {
      var arc = shell.parsed.arcs[i];
      var phase = sim.arcPhase(arc);
      if (phase === 'off') continue;
      var d = Math.hypot(sim.pos.x - (arc.x + 0.5), sim.pos.y - (arc.y + 0.5));
      var v = Math.max(0, 1 - d / 7) * (phase === 'on' ? 1 : 0.55);
      if (v > best) best = v;
    }
    return best;
  }

  function drawHud() {
    if (!shell.sim) return;
    hud.update(shell.sim, {
      levelName: LA.LEVELS[shell.levelIndex].name,
      par: LA.LEVELS[shell.levelIndex].par,
      best: save.best[shell.levelIndex] ? save.best[shell.levelIndex].time : null,
      state: shell.mode,
    });
    hud.drawMinimap(shell.sim, shell.parsed);
  }

  // ---- main loop -----------------------------------------------------------
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - shell.lastFrame) / 1000 || 0.016);
    shell.lastFrame = now;
    if (dt > 0) shell.fpsEma = shell.fpsEma * 0.95 + (1 / dt) * 0.05;
    // Auto quality: step down only, never up mid-level.
    if (shell.mode === 'playing' && shell.fpsEma < 28 && shell.quality !== 'low') {
      shell.quality = shell.quality === 'high' ? 'med' : 'low';
      renderer.setQuality(shell.quality);
      hud.setQuality(QUALITY_LABEL[shell.quality]);
      shell.fpsEma = 60;
    }

    if (shell.mode === 'preview' && now >= shell.previewUntil) {
      shell.mode = 'playing';
      hud.hideOverlays();
    }
    if (shell.restartHeldSince && now - shell.restartHeldSince > 600 &&
        (shell.mode === 'playing' || shell.mode === 'paused')) {
      shell.restartHeldSince = 0;
      startLevel(shell.levelIndex);
      return;
    }

    if (shell.mode === 'playing' && shell.sim && !shell.shot) {
      shell.accumulator += dt;
      var tickDt = 1 / LA.TICK;
      var steps = 0;
      while (shell.accumulator >= tickDt && steps < 16) {
        shell.sim.step(readIntent());
        shell.accumulator -= tickDt;
        steps++;
        if (shell.sim.finished) break;
      }
      if (steps === 16) shell.accumulator = 0; // anti spiral
      drainEvents();
      audio.setArcHum(arcHumLevel());
      if (now > shell.tutorialUntil) hud.tutorial('');
    }

    if (shell.sim) {
      renderer.frame(shell.sim, dt, {
        preview: shell.mode === 'preview',
        shot: shell.shot || false,
        reduceFlash: !!save.reduceFlash,
      });
      drawHud();
    }
  }

  // ---- screenshot / playtest autopilot -------------------------------------
  // ?shot=cover|arc|pod|win drives the real simulation along a BFS route so
  // screenshots are honest renders of gameplay (fog, timer, charges earned).
  function bfsPath(parsed, from, to) {
    // Dijkstra with hazard costs: rail tiles and arc tiles are passable
    // but expensive, so the autopilot slaloms around rails like a player.
    var key = function (x, y) { return x + ',' + y; };
    var grid = parsed.grid || [];
    var charAt = function (x, y) {
      var row = grid[y];
      return row ? row.charAt(x) : '.';
    };
    var enterCost = function (x, y) {
      var c = charAt(x, y);
      if (c === 'x') return 14;
      if (c === 'G') return 9;
      var near = 0;
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var i = 0; i < 4; i++) {
        if (charAt(x + dirs[i][0], y + dirs[i][1]) === 'x') near += 2.5;
      }
      return 1 + near;
    };
    var prev = {}; var dist = {}; var queue = [{ x: from.x, y: from.y, d: 0 }];
    dist[key(from.x, from.y)] = 0;
    while (queue.length) {
      var bi = 0;
      for (var qi = 1; qi < queue.length; qi++) if (queue[qi].d < queue[bi].d) bi = qi;
      var cur = queue.splice(bi, 1)[0];
      if (cur.d > dist[key(cur.x, cur.y)]) continue;
      if (cur.x === to.x && cur.y === to.y) break;
      var dirs2 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var i2 = 0; i2 < 4; i2++) {
        var nx = cur.x + dirs2[i2][0], ny = cur.y + dirs2[i2][1];
        if (parsed.walls.has(key(nx, ny))) continue;
        var nd = cur.d + enterCost(nx, ny);
        if (dist[key(nx, ny)] === undefined || nd < dist[key(nx, ny)]) {
          dist[key(nx, ny)] = nd;
          prev[key(nx, ny)] = cur;
          queue.push({ x: nx, y: ny, d: nd });
        }
      }
    }
    if (dist[key(to.x, to.y)] === undefined) return null;
    var path = []; var node = to;
    while (node) { path.unshift({ x: node.x, y: node.y }); node = prev[key(node.x, node.y)]; }
    return path;
  }

  function autopilot(levelIndex, targetTile, maxTicks, opts) {
    opts = opts || {};
    startLevel(levelIndex);
    shell.mode = 'playing';
    hud.hideOverlays();
    var sim = shell.sim;
    var path = null;
    if (opts.via && opts.via.length) {
      path = [];
      var from = shell.parsed.start;
      var stops = opts.via.concat([targetTile]);
      for (var si = 0; si < stops.length; si++) {
        var seg = bfsPath(shell.parsed, from, stops[si]);
        if (!seg) return false;
        path = path.concat(path.length ? seg.slice(1) : seg);
        from = stops[si];
      }
    } else {
      path = bfsPath(shell.parsed, shell.parsed.start, targetTile);
    }
    if (!path) return false;
    var wp = 1;
    for (var t = 0; t < maxTicks && !sim.finished; t++) {
      while (wp < path.length - 1 &&
             Math.hypot(sim.pos.x - (path[wp].x + 0.5), sim.pos.y - (path[wp].y + 0.5)) < 0.45) wp++;
      var goal = path[Math.min(wp, path.length - 1)];
      var dx = (goal.x + 0.5) - sim.pos.x;
      var dy = (goal.y + 0.5) - sim.pos.y;
      var d = Math.hypot(dx, dy) || 1;
      var speed = Math.hypot(sim.vel.x, sim.vel.y);
      // Brake into turns: if next waypoint bends, cap approach speed.
      var bend = false;
      if (wp + 1 < path.length) {
        bend = (path[wp + 1].x - path[wp].x) !== (path[wp].x - path[wp - 1].x) ||
               (path[wp + 1].y - path[wp].y) !== (path[wp].y - path[wp - 1].y);
      }
      var mag = bend && d < 1.6 ? 0.42 : 0.85;
      if (sim.dangerDist() < 0.95) mag = Math.min(mag, 0.45);
      // Wait out a live arc gate instead of charging through it.
      var goalChar = (shell.parsed.grid[goal.y] || '').charAt(goal.x);
      if (goalChar === 'G' && d < 1.9) {
        var arcHere = null;
        for (var ai = 0; ai < shell.parsed.arcs.length; ai++) {
          var a = shell.parsed.arcs[ai];
          if (Math.abs(a.x - goal.x) <= 1 && Math.abs(a.y - goal.y) <= 1) arcHere = a;
        }
        if (arcHere && sim.arcPhase(arcHere) !== 'off' && sim.protectedT <= 0) {
          sim.step({ mx: 0, my: 0, precision: false, brake: true, tool: false });
          if (opts.stopWhen && opts.stopWhen(sim, t)) break;
          continue;
        }
      }
      sim.step({
        mx: (dx / d) * mag, my: (dy / d) * mag,
        precision: bend && speed > 2.4,
        brake: bend && speed > 3.4 && d < 1.1,
        tool: (!!opts.toolAtTick && t === opts.toolAtTick) || !!(opts.toolWhen && opts.toolWhen(sim, t)),
      });
      if (opts.stopWhen && opts.stopWhen(sim, t)) break;
    }
    drainEvents();
    return true;
  }

  function setupShot(name) {
    shell.shot = name;
    if (name === 'cover') {
      // Level IV final corridor, a different moment from the arc-gate shot:
      // autopilot drives the whole course, slips past the vertical arc
      // gates and stops west of the last live rails with the dawn gate
      // glowing at the right edge and a mostly-filled root map.
      var lvl = 3;
      var parsed = LA.parseLevel(LA.LEVELS[lvl]);
      autopilot(lvl, { x: 19, y: 13 }, 120 * 90, {
        // via the bottom checkpoint so it runs the final corridor eastward
        // (the plain exit route drops in from the north and skips it)
        via: [parsed.checkpoints[parsed.checkpoints.length - 1]],
        stopWhen: function (sim) {
          return sim.pos.y > 12.4 && sim.pos.x > 19.55;
        },
      });
    } else if (name === 'arc') {
      // Level III middle arc gate (west passage), Mud Coat up, fog filled
      // over the top+middle bands from driving the serpentine first.
      // Staging the first gate (top corridor, ~5s in) left the burrow map
      // near-black; the last gate hides behind the exit arch.
      var lvl2 = 2;
      var parsed2 = LA.parseLevel(LA.LEVELS[lvl2]);
      var arc = parsed2.arcs[2];
      var ax = arc.x + 1.0, ay = arc.y + 0.5; // centre of the gate pair
      var toolUsed = false;
      autopilot(lvl2, parsed2.exit, 120 * 120, {
        toolWhen: function (sim) {
          if (toolUsed) return false;
          var d = Math.hypot(sim.pos.x - ax, sim.pos.y - ay);
          if (d < 5.0 && sim.charges > 0) { toolUsed = true; return true; }
          return false;
        },
        stopWhen: function (sim) {
          var d = Math.hypot(sim.pos.x - ax, sim.pos.y - ay);
          return d < 2.5 && sim.arcPhase(arc) === 'on';
        },
      });
    } else if (name === 'final') {
      // Level V, the real last gate: autopilot drives almost to the
      // daylight hole and stops short, like 'win' but on the final level.
      var lvl5 = LA.LEVELS.length - 1;
      var parsed5 = LA.parseLevel(LA.LEVELS[lvl5]);
      var fx = parsed5.exit.x + 0.5, fy = parsed5.exit.y + 0.5;
      autopilot(lvl5, parsed5.exit, 120 * 120, {
        stopWhen: function (sim) {
          return Math.hypot(sim.pos.x - fx, sim.pos.y - fy) < 3.1;
        },
      });
    } else if (name === 'menu') {
      // Drive level I through the serpentine to the lower corridor first,
      // then open the menu over it: the burrow map behind the card is
      // honestly filled (fog earned on the route), not a near-black
      // panel, and the living tunnel fills the right of the card.
      autopilot(0, { x: 12, y: 7 }, 120 * 90, {
        stopWhen: function (sim) {
          return Math.hypot(sim.pos.x - 12.5, sim.pos.y - 7.5) < 0.8;
        },
      });
      shell.levelIndex = 0;
      toMenu();
    } else if (name === 'win') {
      // Dawn gate whole in frame: autopilot drives level I almost to the
      // gate and stops short, lantern in the foreground, no overlay.
      var lvl4 = 0;
      var parsed4 = LA.parseLevel(LA.LEVELS[lvl4]);
      var ex = parsed4.exit.x + 0.5, ey = parsed4.exit.y + 0.5;
      autopilot(lvl4, parsed4.exit, 120 * 90, {
        stopWhen: function (sim) {
          return Math.hypot(sim.pos.x - ex, sim.pos.y - ey) < 3.1;
        },
      });
    }
    hud.tutorial('');
    hud.banner('', '', 'info');
    hud.showShotCallouts(name);
    drawHud();
    // Age particles (event bursts from the autopilot run) so the shot shows
    // steady-state sparks, not a frozen explosion.
    renderer.ageParticles(1.3);
    for (var fi = 0; fi < 6; fi++) {
      renderer.frame(shell.sim, 0.05, { preview: false, shot: name, reduceFlash: false });
    }
    document.title = 'SHOT-READY ' + name;
  }

  // Boot: menu over a live level-1 scene so the first paint already shows
  // the root channels, then honour ?shot= for screenshots.
  startLevel(0);
  toMenu();
  var params = new URLSearchParams(window.location.search);
  if (params.get('shot')) setupShot(params.get('shot'));
  if (params.get('level')) startLevel(Math.max(0, Math.min(LA.LEVELS.length - 1, parseInt(params.get('level'), 10) || 0)));
  requestAnimationFrame(frame);

})();
