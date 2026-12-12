/* LENTERA AKAR — HUD overlay DOM + minimap fog. Hanya membaca sim, tidak menulis balik. */
(function () {
  'use strict';
  window.LA = window.LA || {};

  function $(id) { return document.getElementById(id); }
  function num(v, dflt) {
    if (typeof v === 'function') { try { v = v(); } catch (e) { return dflt; } }
    return (typeof v === 'number' && isFinite(v)) ? v : dflt;
  }
  function fmtTime(sec) {
    sec = Math.max(0, num(sec, 0));
    var m = Math.floor(sec / 60), s = sec - m * 60;
    var ss = (s < 10 ? '0' : '') + s.toFixed(1);
    return m + ':' + ss;
  }
  function fmtScore(v) {
    v = Math.round(num(v, 0));
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  LA.createHud = function (callbacks) {
    callbacks = callbacks || {};
    var el = {
      timer: $('timer'), par: $('par'), penalty: $('penalty'), zaps: $('zaps'),
      score: $('score'), badge: $('badge-clean'), levelName: $('level-name'),
      sapTimer: $('sap-timer'), drops: Array.prototype.slice.call(document.querySelectorAll('#sap .drop')),
      banner: $('banner'), bannerMain: $('banner-main'), bannerSub: $('banner-sub'),
      tutorial: $('tutorial'), preview: $('preview-chip'),
      menu: $('menu'), pause: $('pause'), complete: $('complete'),
      levelList: $('level-list'), btnMute: $('btn-mute'), btnQuality: $('btn-quality'),
      medal: $('medal'), rTime: $('r-time'), rPenalty: $('r-penalty'),
      rScore: $('r-score'), rBest: $('r-best'), completeTitle: $('complete-title')
    };
    var mapCanvas = $('minimap'), mapCtx = mapCanvas ? mapCanvas.getContext('2d') : null;
    var selectedLevel = 0, bannerTimer = 0, tutorialTimer = 0, pulse = 0;
    var last = {}; // cache teks supaya DOM tidak ditulis tiap frame

    function setText(node, key, text) {
      if (node && last[key] !== text) { last[key] = text; node.textContent = text; }
    }
    function call(name, arg) { if (typeof callbacks[name] === 'function') callbacks[name](arg); }

    /* ---------- tombol ---------- */
    if (el.levelList) el.levelList.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.level-btn') : null;
      if (!btn || btn.classList.contains('locked')) return;
      selectedLevel = parseInt(btn.getAttribute('data-level'), 10) || 0;
      Array.prototype.forEach.call(el.levelList.querySelectorAll('.level-btn'), function (b) {
        b.classList.toggle('sel', b === btn);
      });
    });
    function bind(id, fn) { var n = $(id); if (n) n.addEventListener('click', fn); }
    bind('btn-start', function () { call('onStart', selectedLevel); });
    bind('btn-next', function () { call('onNext'); });
    bind('btn-retry', function () { call('onRetry'); });
    bind('btn-pause-retry', function () { call('onRetry'); });
    bind('btn-complete-menu', function () { call('onMenu'); });
    bind('btn-pause-menu', function () { call('onMenu'); });
    bind('btn-resume', function () { call('onResume'); });
    if (el.btnMute) el.btnMute.addEventListener('click', function () { call('onMute'); });
    if (el.btnQuality) el.btnQuality.addEventListener('click', function () { call('onQuality'); });

    /* ---------- update per frame ---------- */
    function update(sim, meta) {
      meta = meta || {};
      if (!sim) return;
      var total = num(sim.totalTime, num(sim.time, num(sim.elapsed, 0)));
      setText(el.timer, 'timer', fmtTime(total));
      var par = num(meta.par, num(sim.par, NaN));
      setText(el.par, 'par', isFinite(par) ? fmtTime(par) : '—');
      setText(el.penalty, 'penalty', '+' + num(sim.penalty, 0).toFixed(1));
      setText(el.zaps, 'zaps', String(Math.round(num(sim.zaps, 0))));
      setText(el.score, 'score', fmtScore(sim.started === false ? 0 : num(sim.score, 0)));
      if (el.badge) el.badge.classList.toggle('off', sim.clean === false || num(sim.zaps, 0) > 0);
      setText(el.levelName, 'level', meta.levelName || sim.levelName || '');

      var charges = Math.round(num(sim.charges, 3));
      var prot = num(sim.protectedT, num(sim.protectedTicks, 0) / 120);
      el.drops.forEach(function (d, i) {
        d.classList.toggle('on', i < charges);
        d.classList.toggle('active', prot > 0 && i === charges); // tetes yang sedang dipakai
      });
      setText(el.sapTimer, 'sap', prot > 0 ? prot.toFixed(1) + 's' : '');
    }

    /* ---------- minimap: hanya tile terungkap fog ---------- */
    function tileAt(parsed, x, y) {
      var grid = parsed.grid || parsed.tiles || parsed.rows || parsed.map;
      if (!grid || !grid[y]) return null;
      var c = grid[y][x];
      if (c && typeof c === 'object') return c.type || c.kind || c.ch || null;
      return c;
    }
    function revealed(sim, parsed, x, y) {
      if (typeof sim.isRevealed === 'function') return !!sim.isRevealed(x, y);
      if (typeof sim.fogRevealed === 'function') return !!sim.fogRevealed(x, y);
      var fog = sim.fog || sim.revealed || sim.seen;
      if (!fog) return false;
      var w = parsed.width || parsed.w || (parsed.grid && parsed.grid[0] ? parsed.grid[0].length : 0);
      if (typeof fog.has === 'function') {
        return fog.has(x + ',' + y) || fog.has(y * w + x) || fog.has(x + ':' + y);
      }
      if (Array.isArray(fog)) {
        if (Array.isArray(fog[y])) return !!fog[y][x];
        return fog.indexOf(x + ',' + y) >= 0 || fog.indexOf(y * w + x) >= 0;
      }
      if (typeof fog === 'object') return !!(fog[x + ',' + y] || fog[y * w + x]);
      return false;
    }
    function posOf(p) {
      if (!p) return null;
      if (Array.isArray(p)) return { x: p[0], y: p[1] };
      return { x: num(p.x, NaN), y: num(p.y, num(p.z, NaN)) };
    }
    function drawMinimap(sim, parsed) {
      if (!mapCtx || !sim || !parsed) return;
      var grid = parsed.grid || parsed.tiles || parsed.rows || parsed.map || [];
      var W = parsed.width || parsed.w || (grid[0] ? grid[0].length : 0);
      var H = parsed.height || parsed.h || grid.length;
      if (!W || !H) return;
      var cw = mapCanvas.width, ch = mapCanvas.height;
      var ts = Math.min(cw / W, ch / H);
      var ox = (cw - ts * W) / 2, oy = (ch - ts * H) / 2;
      pulse += 0.06;

      var fogGrad = mapCtx.createRadialGradient(cw / 2, ch / 2, 8, cw / 2, ch / 2, Math.max(cw, ch) * 0.72);
      fogGrad.addColorStop(0, '#12241a');
      fogGrad.addColorStop(1, '#08130d');
      mapCtx.fillStyle = fogGrad;
      mapCtx.fillRect(0, 0, cw, ch);

      var COLORS = {
        '#': '#22382a', '.': '#93b184', 'S': '#a8c69a', 'E': '#e8b93e',
        'C': '#c9a44a', 'o': '#e09a2e', 'x': '#b06a4a', 'G': '#7fb6c9'
      };
      var gap = ts > 4.5 ? 1 : 0;
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        if (!revealed(sim, parsed, x, y)) continue;
        var t = tileAt(parsed, x, y);
        mapCtx.fillStyle = COLORS[t] || '#22382a';
        mapCtx.fillRect(ox + x * ts, oy + y * ts, Math.ceil(ts) - gap, Math.ceil(ts) - gap);
        if (t === 'E') { // gerbang fajar: titik cahaya
          mapCtx.fillStyle = '#ffd98c';
          mapCtx.beginPath();
          mapCtx.arc(ox + (x + 0.5) * ts, oy + (y + 0.5) * ts, Math.max(1.6, ts * 0.3), 0, 6.2832);
          mapCtx.fill();
        }
      }

      // rel berarus yang sudah terungkap: garis merah-kuning
      var rails = parsed.rails || sim.rails || [];
      mapCtx.lineWidth = Math.max(1, ts * 0.22);
      rails.forEach(function (r) {
        var a = (r.x1 != null) ? { x: r.x1, y: r.y1 } : posOf(r.a || r.from || r.p1 || r);
        var b = (r.x2 != null) ? { x: r.x2, y: r.y2 } : posOf(r.b || r.to || r.p2);
        if (!a || !isFinite(a.x)) return;
        if (!b || !isFinite(b.x)) b = { x: a.x + 1, y: a.y };
        var mx = Math.floor((a.x + b.x) / 2), my = Math.floor((a.y + b.y) / 2);
        if (!revealed(sim, parsed, mx, my) && !revealed(sim, parsed, Math.floor(a.x), Math.floor(a.y))) return;
        mapCtx.strokeStyle = '#ff5a3a';
        mapCtx.beginPath();
        mapCtx.moveTo(ox + a.x * ts, oy + a.y * ts);
        mapCtx.lineTo(ox + b.x * ts, oy + b.y * ts);
        mapCtx.stroke();
        mapCtx.strokeStyle = 'rgba(255,220,90,0.85)';
        mapCtx.lineWidth = Math.max(0.6, ts * 0.09);
        mapCtx.beginPath();
        mapCtx.moveTo(ox + a.x * ts, oy + a.y * ts);
        mapCtx.lineTo(ox + b.x * ts, oy + b.y * ts);
        mapCtx.stroke();
        mapCtx.lineWidth = Math.max(1, ts * 0.22);
      });

      // Checkpoint silhouettes are always faintly visible through the fog;
      // pods only once revealed. The dawn gate (exit) always shows in gold
      // so the goal is never a mystery.
      function marker(p, color, r, always, faintColor) {
        var q = posOf(p);
        if (!q || !isFinite(q.x)) return;
        if (q.x % 1 === 0) q.x += 0.5;
        if (q.y % 1 === 0) q.y += 0.5;
        var seen = revealed(sim, parsed, Math.floor(q.x), Math.floor(q.y));
        if (!seen && !always) return;
        mapCtx.fillStyle = seen ? color : (faintColor || color);
        mapCtx.beginPath();
        mapCtx.arc(ox + q.x * ts, oy + q.y * ts, r, 0, 6.2832);
        mapCtx.fill();
        if (!seen && always) {
          mapCtx.strokeStyle = faintColor || color;
          mapCtx.lineWidth = 1;
          mapCtx.beginPath();
          mapCtx.arc(ox + q.x * ts, oy + q.y * ts, r + 1.8, 0, 6.2832);
          mapCtx.stroke();
        }
      }
      (parsed.checkpoints || []).forEach(function (c) {
        marker(c, '#ffd98c', Math.max(1.4, ts * 0.26), true, 'rgba(255,217,140,0.38)');
      });
      (parsed.pods || []).forEach(function (p) { marker(p, '#ffb03a', Math.max(1.2, ts * 0.2)); });
      if (parsed.exit) {
        var eq = posOf(parsed.exit);
        if (eq && isFinite(eq.x)) {
          if (eq.x % 1 === 0) eq.x += 0.5;
          if (eq.y % 1 === 0) eq.y += 0.5;
          var exx = ox + eq.x * ts, eyy = oy + eq.y * ts;
          var er = Math.max(2.4, ts * 0.42) + Math.sin(pulse * 1.6) * 0.5;
          var egrad = mapCtx.createRadialGradient(exx, eyy, 0, exx, eyy, er * 2.6);
          egrad.addColorStop(0, 'rgba(255,217,140,0.9)');
          egrad.addColorStop(1, 'rgba(255,176,58,0)');
          mapCtx.fillStyle = egrad;
          mapCtx.beginPath(); mapCtx.arc(exx, eyy, er * 2.6, 0, 6.2832); mapCtx.fill();
          mapCtx.fillStyle = '#ffd98c';
          mapCtx.beginPath(); mapCtx.arc(exx, eyy, er * 0.62, 0, 6.2832); mapCtx.fill();
          mapCtx.strokeStyle = '#e8b93e';
          mapCtx.lineWidth = 1.4;
          mapCtx.beginPath(); mapCtx.arc(exx, eyy, er, 0, 6.2832); mapCtx.stroke();
        }
      }

      // lentera: titik amber berdenyut + cincin
      var lp = posOf(sim.pos || sim.lantern || sim.player || sim);
      if (lp && isFinite(lp.x) && isFinite(lp.y)) {
        var lx = ox + lp.x * ts, ly = oy + lp.y * ts;
        var glow = 4.2 + Math.sin(pulse) * 1.2;
        var grad = mapCtx.createRadialGradient(lx, ly, 0, lx, ly, glow * 2.4);
        grad.addColorStop(0, 'rgba(255,207,122,0.95)');
        grad.addColorStop(1, 'rgba(255,176,58,0)');
        mapCtx.fillStyle = grad;
        mapCtx.beginPath(); mapCtx.arc(lx, ly, glow * 2.4, 0, 6.2832); mapCtx.fill();
        mapCtx.fillStyle = '#ffe9bb';
        mapCtx.beginPath(); mapCtx.arc(lx, ly, Math.max(2.7, ts * 0.36), 0, 6.2832); mapCtx.fill();
        mapCtx.strokeStyle = '#b97a1e';
        mapCtx.lineWidth = 1.2;
        mapCtx.beginPath(); mapCtx.arc(lx, ly, Math.max(2.7, ts * 0.36), 0, 6.2832); mapCtx.stroke();
        mapCtx.strokeStyle = 'rgba(255,207,122,0.9)';
        mapCtx.lineWidth = 1;
        mapCtx.beginPath(); mapCtx.arc(lx, ly, glow + 2.2, 0, 6.2832); mapCtx.stroke();
      }
    }

    /* ---------- banner / tutorial ---------- */
    function banner(text, sub, kind) {
      if (!el.banner) return;
      el.bannerMain.textContent = text || '';
      el.bannerSub.textContent = sub || '';
      el.banner.className = kind || '';
      el.banner.style.opacity = '1';
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(function () {
        el.banner.style.opacity = '0';
        setTimeout(function () { el.banner.classList.add('hidden'); }, 260);
      }, 1500);
    }
    function tutorial(text) {
      if (!el.tutorial) return;
      clearTimeout(tutorialTimer);
      if (!text) { el.tutorial.classList.add('hidden'); return; }
      el.tutorial.textContent = text;
      el.tutorial.classList.remove('hidden');
      tutorialTimer = setTimeout(function () { el.tutorial.classList.add('hidden'); }, 10000);
    }

    /* ---------- overlay ---------- */
    function hideOverlays() {
      [el.menu, el.pause, el.complete].forEach(function (n) { if (n) n.classList.add('hidden'); });
      if (el.preview) el.preview.classList.add('hidden');
    }
    function medalLabel(m) {
      if (!m) return '';
      var s = String(m).toLowerCase();
      if (s.indexOf('emas') >= 0 || s === 'gold') return 'GOLD MEDAL';
      if (s.indexOf('perak') >= 0 || s === 'silver') return 'SILVER MEDAL';
      if (s.indexOf('perunggu') >= 0 || s === 'bronze') return 'BRONZE MEDAL';
      if (s.indexOf('selesai') >= 0 || s === 'finished') return 'FINISHED';
      return String(m).toUpperCase();
    }
    // English subtitles for the (Indonesian-named) levels, by index.
    var LEVEL_SUBS = [
      "Learn to glide — don't touch the brass rails",
      'An arcing shortcut, or the safe way around',
      'Three arc gates, rails at every turn',
      'Tight rail slalom and crossing gates',
      'Every rail, every arc, one lantern'
    ];
    function showMenu(levels, save) {
      hideOverlays();
      if (el.menu) el.menu.classList.remove('hidden');
      if (!levels || !el.levelList) return;
      save = save || {};
      var best = save.best || save.bests || {};
      var medals = save.medals || {};
      var unlocked = num(save.unlocked, levels.length);
      var roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
      el.levelList.innerHTML = '';
      levels.forEach(function (lv, i) {
        var btn = document.createElement('button');
        btn.className = 'level-btn' + (i === selectedLevel ? ' sel' : '') + (i >= unlocked ? ' locked' : '');
        btn.setAttribute('data-level', String(i));
        var b = best[i] != null ? best[i] : (lv && lv.best);
        var bTime = (b && typeof b === 'object') ? b.time : b;
        var med = (b && typeof b === 'object' && b.medal) || medals[i] || (lv && lv.medal);
        btn.innerHTML = '<span class="lv-no">' + (roman[i] || (i + 1)) + '</span>' +
          '<span class="lv-name"><span class="lv-title"></span><span class="lv-sub"></span></span>' +
          (med ? '<span class="lv-medal">' + medalLabel(med).replace(' MEDAL', '') + '</span>' : '') +
          '<span class="lv-best">' + (i >= unlocked ? 'locked' : (bTime != null ? fmtTime(num(bTime, 0)) : '—')) + '</span>';
        btn.querySelector('.lv-title').textContent = (lv && (lv.name || lv.title)) || ('Level ' + (i + 1));
        btn.querySelector('.lv-sub').textContent = LEVEL_SUBS[i] || '';
        el.levelList.appendChild(btn);
      });
    }
    function showPreview(level) {
      hideOverlays();
      if (el.preview) {
        el.preview.textContent = level && level.name
          ? level.name + ' — study the channel silhouette…'
          : 'Study the channel silhouette…';
        el.preview.classList.remove('hidden');
      }
    }
    function showPause(on) {
      if (el.pause) el.pause.classList.toggle('hidden', !on);
    }
    function showComplete(result) {
      hideOverlays();
      result = result || {};
      setText(el.completeTitle, 'ct', result.title || 'Dawn Gate Lit');
      setText(el.medal, 'medal', medalLabel(result.medal));
      setText(el.rTime, 'rt', fmtTime(num(result.time, num(result.totalTime, 0))));
      setText(el.rPenalty, 'rp', '+' + num(result.penalty, 0).toFixed(1) + 's' +
        (result.zaps != null ? ' · ' + result.zaps + (result.zaps === 1 ? ' zap' : ' zaps') : ''));
      setText(el.rScore, 'rs', fmtScore(num(result.score, 0)));
      setText(el.rBest, 'rb', result.best != null ? fmtTime(num((result.best && typeof result.best === 'object') ? result.best.time : result.best, 0)) : '—');
      var next = $('btn-next');
      if (next) next.classList.toggle('hidden', result.hasNext === false);
      if (el.complete) el.complete.classList.remove('hidden');
    }
    function setMuted(muted) {
      if (el.btnMute) el.btnMute.classList.toggle('muted', !!muted);
    }
    function setQuality(label) {
      if (el.btnQuality && label) el.btnQuality.textContent = String(label).toUpperCase();
    }

    return {
      selectedLevel: function () { return selectedLevel; },
      setSelected: function (i) {
        selectedLevel = i;
        if (el.levelList) Array.prototype.forEach.call(el.levelList.querySelectorAll('.level-btn'), function (b) {
          b.classList.toggle('sel', parseInt(b.getAttribute('data-level'), 10) === i);
        });
      },
      update: update, drawMinimap: drawMinimap, banner: banner,
      showMenu: showMenu, showPreview: showPreview, showPause: showPause,
      showComplete: showComplete, hideOverlays: hideOverlays,
      tutorial: tutorial, setMuted: setMuted, setQuality: setQuality,
      fmtTime: fmtTime
    };
  };
})();
