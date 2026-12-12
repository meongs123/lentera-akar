/* LENTERA AKAR — audio WebAudio synth murni, tanpa file. Semua gain dibatasi aman. */
(function () {
  'use strict';
  window.LA = window.LA || {};

  LA.createAudio = function () {
    var ctx = null, master = null, muted = false;
    var humOsc = null, humGain = null, humOsc2 = null;
    var ambientOn = false, dripTimer = 0;

    function ensure() {
      if (ctx) return true;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 8;
      comp.connect(ctx.destination);
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.8;
      master.connect(comp);
      return true;
    }
    function resume() {
      if (!ensure()) return;
      if (ctx.state === 'suspended') ctx.resume();
    }
    function setMuted(m) {
      muted = !!m;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.03);
    }

    /* ---------- primitif synth ---------- */
    function tone(freq, dur, type, vol, slideTo, delay) {
      if (!ensure()) return;
      var t0 = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(Math.min(vol || 0.2, 0.5), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    }
    function noise(dur, vol, filterType, freq, slideTo, delay) {
      if (!ensure()) return;
      var t0 = ctx.currentTime + (delay || 0);
      var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ctx.createBufferSource(); src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = filterType || 'bandpass'; f.frequency.setValueAtTime(freq || 2000, t0);
      if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
      f.Q.value = 0.9;
      var g = ctx.createGain();
      g.gain.setValueAtTime(Math.min(vol || 0.2, 0.5), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0);
    }

    /* ---------- event game ---------- */
    function event(type) {
      if (!ensure()) return;
      resume();
      switch (type) {
        case 'zap': // crackle listrik tajam
          noise(0.16, 0.34, 'highpass', 2600, 900);
          tone(1900, 0.14, 'sawtooth', 0.10, 320);
          tone(95, 0.18, 'square', 0.12, 55);
          break;
        case 'crash': // boom rendah + pecah
          tone(120, 0.55, 'sine', 0.42, 38);
          noise(0.4, 0.3, 'lowpass', 900, 160);
          noise(0.12, 0.18, 'highpass', 3000, 1200, 0.02);
          break;
        case 'checkpoint': // chime dua nada hangat
          tone(880, 0.5, 'sine', 0.2);
          tone(1318, 0.7, 'sine', 0.16, null, 0.09);
          tone(1760, 0.5, 'triangle', 0.07, null, 0.18);
          break;
        case 'pod': // plip amber
          tone(620, 0.16, 'sine', 0.2, 1180);
          break;
        case 'tool': // gelembung getah
          tone(300, 0.28, 'sine', 0.18, 720);
          tone(450, 0.24, 'triangle', 0.1, 980, 0.07);
          noise(0.2, 0.05, 'bandpass', 900, 1600);
          break;
        case 'toolEnd':
          tone(720, 0.2, 'sine', 0.1, 340);
          break;
        case 'arcWarn': // peringatan busur: denging naik
          tone(1400, 0.3, 'sawtooth', 0.05, 2100);
          break;
        case 'arcFire':
          noise(0.22, 0.22, 'bandpass', 3400, 1400);
          tone(2400, 0.18, 'sawtooth', 0.06, 700);
          break;
        case 'respawn':
          tone(520, 0.3, 'triangle', 0.14, 880);
          break;
        case 'start':
          tone(659, 0.22, 'triangle', 0.16);
          tone(988, 0.32, 'triangle', 0.16, null, 0.1);
          break;
        case 'finish': // arpeggio fajar: C E G C E naik
          [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
            tone(f, 0.85, 'triangle', 0.2, null, i * 0.13);
            tone(f * 2, 0.5, 'sine', 0.05, null, i * 0.13);
          });
          noise(1.1, 0.04, 'highpass', 5000, 8000, 0.1); // desis cahaya
          break;
        case 'click':
          tone(740, 0.07, 'triangle', 0.12, 560);
          break;
        case 'bounce':
          tone(220, 0.1, 'sine', 0.08, 160);
          break;
        default:
          break;
      }
    }

    /* ---------- dengung busur mengikuti level 0..1 ---------- */
    function setArcHum(level01) {
      var lv = Math.max(0, Math.min(1, level01 || 0));
      if (lv <= 0.001) {
        if (humGain && ctx) humGain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
        return;
      }
      if (!ensure()) return;
      if (!humOsc) {
        humOsc = ctx.createOscillator(); humOsc.type = 'sawtooth';
        humOsc.frequency.value = 110;
        humOsc2 = ctx.createOscillator(); humOsc2.type = 'sine';
        humOsc2.frequency.value = 220;
        var f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 900;
        humGain = ctx.createGain(); humGain.gain.value = 0;
        humOsc.connect(f); humOsc2.connect(f);
        f.connect(humGain); humGain.connect(master);
        humOsc.start(); humOsc2.start();
      }
      var t = ctx.currentTime;
      humGain.gain.setTargetAtTime(lv * 0.11, t, 0.05);
      humOsc.frequency.setTargetAtTime(100 + lv * 90, t, 0.05);
      humOsc2.frequency.setTargetAtTime(200 + lv * 240, t, 0.05);
    }

    /* ---------- ambience hutan: noise lembut + tetes air ---------- */
    function ambientStart() {
      if (ambientOn || !ensure()) return;
      ambientOn = true;
      resume();
      var len = ctx.sampleRate * 3;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0), lastV = 0;
      for (var i = 0; i < len; i++) { // pink-ish: lowpass manual
        var white = Math.random() * 2 - 1;
        lastV = (lastV + 0.02 * white) / 1.02;
        d[i] = lastV * 3.2;
      }
      var src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 520;
      var g = ctx.createGain(); g.gain.value = 0.055;
      // napas angin pelan
      var lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
      var lfoG = ctx.createGain(); lfoG.gain.value = 0.02;
      lfo.connect(lfoG); lfoG.connect(g.gain);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(); lfo.start();
      scheduleDrip();
    }
    function scheduleDrip() {
      clearTimeout(dripTimer);
      dripTimer = setTimeout(function () {
        if (ambientOn && ctx && !muted) {
          var base = 900 + Math.random() * 700;
          tone(base, 0.14, 'sine', 0.045, base * 0.55);
          if (Math.random() < 0.4) tone(base * 1.34, 0.12, 'sine', 0.03, base * 0.7, 0.16);
        }
        scheduleDrip();
      }, 2600 + Math.random() * 5200);
    }

    return {
      resume: resume, setMuted: setMuted, event: event,
      setArcHum: setArcHum, ambientStart: ambientStart
    };
  };
})();
