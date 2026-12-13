'use strict';
/* LENTERA AKAR — renderer Three.js (r149 global, classic script, file://).
   Kulit 2.5D di atas simulasi 2D: renderer hanya MEMBACA snapshot sim,
   tidak pernah menentukan aturan. Semua tekstur prosedural canvas seed tetap,
   tanpa aset eksternal, tanpa addon (glow = sprite aditif). */
window.LA = window.LA || {};

(function () {

/* ---------------- util deterministik ---------------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y) { // 0..1 stabil per koordinat tile
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------------- tekstur prosedural ---------------- */
function canvasTex(w, h, draw, srgb) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb !== false) t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}
function speckle(g, rnd, w, h, n, colors, rMin, rMax, alpha) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * (0.4 + rnd() * 0.6);
    g.fillStyle = colors[(rnd() * colors.length) | 0];
    const r = rMin + rnd() * (rMax - rMin);
    g.beginPath(); g.ellipse(rnd() * w, rnd() * h, r, r * (0.5 + rnd() * 0.7), rnd() * 3.14, 0, 6.29); g.fill();
  }
  g.globalAlpha = 1;
}
function cracks(g, rnd, w, h, n, color, alpha) {
  g.strokeStyle = color; g.lineWidth = 1.4;
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * (0.5 + rnd() * 0.5);
    let x = rnd() * w, y = rnd() * h, a = rnd() * 6.29;
    g.beginPath(); g.moveTo(x, y);
    const steps = 4 + (rnd() * 6 | 0);
    for (let s = 0; s < steps; s++) { a += (rnd() - 0.5) * 1.1; x += Math.cos(a) * (8 + rnd() * 16); y += Math.sin(a) * (8 + rnd() * 16); g.lineTo(x, y); }
    g.stroke();
  }
  g.globalAlpha = 1;
}

function makeTextures() {
  const T = {};
  // Lantai: flagstone basah gelap, lumut di sela, genangan pucat.
  T.floor = canvasTex(512, 512, (g, w, h) => {
    const rnd = mulberry32(1337);
    g.fillStyle = '#1d3325'; g.fillRect(0, 0, w, h);
    const rows = 4, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 60;
      while (x < w) {
        const sw = 90 + rnd() * 90;
        const tone = 0.78 + rnd() * 0.52;
        const base = [42, 76, 56].map(v => Math.min(255, v * tone) | 0);
        g.fillStyle = 'rgb(' + base[0] + ',' + base[1] + ',' + base[2] + ')';
        g.beginPath();
        const inset = 3 + rnd() * 3, y0 = r * rh;
        g.moveTo(x + inset, y0 + inset + rnd() * 4);
        g.lineTo(x + sw - inset, y0 + inset);
        g.lineTo(x + sw - inset - rnd() * 5, y0 + rh - inset);
        g.lineTo(x + inset + rnd() * 5, y0 + rh - inset - rnd() * 4);
        g.closePath(); g.fill();
        // bevel terang di tepi atas batu
        g.strokeStyle = 'rgba(215,238,210,0.34)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x + inset + 2, y0 + inset + 3); g.lineTo(x + sw - inset - 2, y0 + inset + 2); g.stroke();
        x += sw;
      }
    }
    speckle(g, rnd, w, h, 900, ['#4c5e50', '#6d826e', '#33413a', '#82967e'], 1, 5, 0.5);
    speckle(g, rnd, w, h, 340, ['#2a6e2c', '#438f38', '#1f5c26', '#5da344'], 2, 9, 0.5); // lumut
    speckle(g, rnd, w, h, 26, ['#7fa3ac', '#9dc0c8'], 8, 30, 0.15); // genangan
    cracks(g, rnd, w, h, 16, '#232e26', 0.7);
    cracks(g, rnd, w, h, 8, '#6d8272', 0.35);
  });
  T.floor.wrapS = T.floor.wrapT = THREE.RepeatWrapping;

  // Dinding: susunan blok batu, lumut menebal ke atas.
  T.wall = canvasTex(256, 256, (g, w, h) => {
    const rnd = mulberry32(4242);
    g.fillStyle = '#24351f'; g.fillRect(0, 0, w, h);
    const rows = 3, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -50 - rnd() * 20;
      while (x < w) {
        const sw = 80 + rnd() * 60, tone = 0.72 + rnd() * 0.62;
        const base = [50, 78, 42].map(v => Math.min(255, v * tone) | 0);
        g.fillStyle = 'rgb(' + base[0] + ',' + base[1] + ',' + base[2] + ')';
        g.fillRect(x + 3, r * rh + 3, sw - 6, rh - 6);
        g.fillStyle = 'rgba(220,235,210,0.16)'; g.fillRect(x + 3, r * rh + 3, sw - 6, 3);
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x + 3, (r + 1) * rh - 7, sw - 6, 4);
        x += sw;
      }
    }
    speckle(g, rnd, w, h, 700, ['#5c6650', '#7d8a6c', '#3c4436'], 1, 4, 0.5);
    for (let i = 0; i < 200; i++) { // lumut, rapat di atas
      const y = Math.pow(rnd(), 1.8) * h * 0.75;
      g.globalAlpha = 0.25 + rnd() * 0.45;
      g.fillStyle = ['#2f7a2e', '#4da33c', '#1f5c26'][(rnd() * 3) | 0];
      g.beginPath(); g.ellipse(rnd() * w, y, 3 + rnd() * 12, 2 + rnd() * 6, 0, 0, 6.29); g.fill();
    }
    g.globalAlpha = 1;
    cracks(g, rnd, w, h, 10, '#191d16', 0.65);
  });
  T.wall.wrapS = T.wall.wrapT = THREE.RepeatWrapping;

  // Kulit akar/kayu: serat vertikal coklat.
  T.bark = canvasTex(256, 256, (g, w, h) => {
    const rnd = mulberry32(777);
    g.fillStyle = '#4a3626'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) {
      const x = rnd() * w, lw = 2 + rnd() * 7;
      g.globalAlpha = 0.25 + rnd() * 0.5;
      g.fillStyle = ['#5d4630', '#38281a', '#6e543a', '#2c1e12'][(rnd() * 4) | 0];
      g.beginPath();
      let cx = x; g.moveTo(cx, -10);
      for (let y = 0; y <= h + 10; y += 32) { cx += (rnd() - 0.5) * 10; g.lineTo(cx, y); }
      g.lineTo(cx + lw, h + 10);
      for (let y = h + 10; y >= -10; y -= 32) { cx += (rnd() - 0.5) * 6; g.lineTo(cx + lw, y); }
      g.closePath(); g.fill();
    }
    g.globalAlpha = 1;
    speckle(g, rnd, w, h, 160, ['#4d6b38', '#5d7f42'], 2, 8, 0.4);
  });
  T.bark.wrapS = T.bark.wrapT = THREE.RepeatWrapping;

  // Daun/rumput alpha.
  T.leaf = canvasTex(128, 128, (g, w, h) => {
    const rnd = mulberry32(99);
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 44; i++) { // helai rumput melengkung
      const x0 = 10 + rnd() * (w - 20), bend = (rnd() - 0.5) * 40, top = 22 + rnd() * 44;
      const grad = g.createLinearGradient(0, h, 0, top);
      grad.addColorStop(0, '#1f3d1c'); grad.addColorStop(1, ['#4d8438', '#5f9a44', '#406e30'][(rnd() * 3) | 0]);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x0 - 4.6, h);
      g.quadraticCurveTo(x0 + bend * 0.3, h * 0.55, x0 + bend, top);
      g.quadraticCurveTo(x0 + bend * 0.3 + 4.8, h * 0.55, x0 + 4.6, h);
      g.closePath(); g.fill();
    }
    for (let i = 0; i < 18; i++) { // daun lebar
      const x = 16 + rnd() * (w - 32), y = 34 + rnd() * 70, a = rnd() * 6.29, s = 11 + rnd() * 13;
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = ['#35652a', '#437a34', '#2c5524'][(rnd() * 3) | 0];
      g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.75, 0, 0, s); g.quadraticCurveTo(-s * 0.75, 0, 0, -s); g.fill();
      g.strokeStyle = 'rgba(210,240,180,0.5)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(0, -s); g.lineTo(0, s); g.stroke();
      g.restore();
    }
  });

  T.glow = canvasTex(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.16)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  }, false);

  T.blob = canvasTex(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.62)');
    grad.addColorStop(0.7, 'rgba(0,0,0,0.34)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  }, false);

  // Tirai cahaya gerbang fajar.
  T.curtain = canvasTex(128, 256, (g, w, h) => {
    const rnd = mulberry32(2024);
    g.clearRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,236,180,0.95)');
    grad.addColorStop(0.55, 'rgba(255,205,110,0.55)');
    grad.addColorStop(1, 'rgba(255,180,80,0.05)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 46; i++) { // celah vertikal berdenyut
      const x = rnd() * w;
      g.globalAlpha = 0.25 + rnd() * 0.6;
      g.fillRect(x, 0, 1 + rnd() * 3.5, h);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }, false);

  // Langit senja hutan.
  T.sky = canvasTex(32, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#14424e');
    grad.addColorStop(0.38, '#2a6b57');
    grad.addColorStop(0.62, '#5d9455');
    grad.addColorStop(0.78, '#a87c3a');
    grad.addColorStop(0.9, '#e0a24a');
    grad.addColorStop(1, '#2a2018');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  return T;
}

function makeMaterials(T) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    floor: std({ map: T.floor, roughness: 0.48, metalness: 0.08 }),
    earth: std({ color: 0x2e2114, roughness: 1 }),
    wall: std({ map: T.wall, roughness: 0.92, metalness: 0.0 }),
    slab: std({ map: T.wall, color: 0xb9c98e, roughness: 0.95 }),
    moss: std({ color: 0x2a6626, roughness: 1, flatShading: true }),
    bark: std({ map: T.bark, color: 0xc4a888, roughness: 1 }),
    barkDark: std({ color: 0x2c4a2a, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ map: T.leaf, color: 0x93c47c, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 }),
    brass: std({ color: 0x8a5510, roughness: 0.45, metalness: 0.35, emissive: 0x2e1802, emissiveIntensity: 0.4 }),
    copper: std({ color: 0x9a521e, roughness: 0.4, metalness: 0.35, emissive: 0x2c1404, emissiveIntensity: 0.45 }),
    iron: std({ color: 0x3a3f42, roughness: 0.55, metalness: 0.6 }),
    ceramic: std({ color: 0xfff6e0, roughness: 0.25, metalness: 0.02, emissive: 0x8a7648, emissiveIntensity: 0.7 }),
    railBar: std({ color: 0x6e3a0c, roughness: 0.42, metalness: 0.3, emissive: 0x992c00, emissiveIntensity: 0.6 }),
    stone: std({ map: T.wall, color: 0x8b9a80, roughness: 0.9 }),
    gold: std({ color: 0xe8a81e, roughness: 0.3, metalness: 0.4, emissive: 0x5c3203, emissiveIntensity: 0.7 }),
    puddle: new THREE.MeshPhongMaterial({ color: 0x5d8a99, transparent: true, opacity: 0.1, shininess: 160, specular: 0xdff4ff }),
    pebble: std({ color: 0x3f4a42, roughness: 0.85, flatShading: true }),
    mushroomCap: std({ color: 0x14665a, emissive: 0x0a8a74, emissiveIntensity: 0.55, roughness: 0.6 }),
    mushroomStem: std({ color: 0xa89f88, roughness: 0.9 }),
    railGlow: new THREE.MeshBasicMaterial({ color: 0xff4d00, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    railHalo: new THREE.MeshBasicMaterial({ color: 0xff5a08, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }),
    glass: new THREE.MeshPhongMaterial({ color: 0xffa02e, emissive: 0xc46a06, transparent: true, opacity: 0.3, shininess: 140, specular: 0xfff2d0, side: THREE.DoubleSide, depthWrite: false }),
    sap: new THREE.MeshPhongMaterial({ color: 0xff9a1e, transparent: true, opacity: 0.15, shininess: 120, specular: 0xffe9b0, depthWrite: false }),
    wing: new THREE.MeshBasicMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }),
    curtain: new THREE.MeshBasicMaterial({ map: T.curtain, color: 0xffc46b, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  };
}

/* ---------------- geometri: merge + transform ---------------- */
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function xform(geom, px, py, pz, rx, ry, rz, sx, sy, sz) {
  const g = geom.clone();
  _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e);
  _v.set(px || 0, py || 0, pz || 0); _s.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz);
  _m4.compose(_v, _q, _s);
  g.applyMatrix4(_m4);
  return g;
}
function mergeGeoms(list) {
  let total = 0;
  const parts = list.map(g => {
    const ng = g.index ? g.toNonIndexed() : g;
    total += ng.attributes.position.count;
    return ng;
  });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  let o = 0;
  for (const g of parts) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
/* silinder dari titik A ke B (koordinat render) */
function tubeBetween(ax, ay, az, bx, by, bz, r, seg) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.0001;
  const g = new THREE.CylinderGeometry(r, r, len, seg || 7, 1);
  _v.set(dx / len, dy / len, dz / len);
  _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _v);
  _m4.compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), _q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(_m4);
  return g;
}
function curveTube(points, r, seg, radSeg) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, seg || 14, r, radSeg || 6, false);
}
function glowSprite(T, color, scale, opacity) {
  const m = new THREE.SpriteMaterial({ map: T.glow, color: color, transparent: true, opacity: opacity == null ? 0.8 : opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = new THREE.Sprite(m);
  s.scale.set(scale, scale, 1);
  return s;
}

/* ---------------- partikel pooled ---------------- */
const PMAX = 1200;
function makeParticles(T) {
  const pos = new Float32Array(PMAX * 3), col = new Float32Array(PMAX * 3);
  const size = new Float32Array(PMAX), alpha = new Float32Array(PMAX);
  const vel = new Float32Array(PMAX * 3), life = new Float32Array(PMAX), maxLife = new Float32Array(PMAX);
  const grav = new Float32Array(PMAX), drag = new Float32Array(PMAX), baseSize = new Float32Array(PMAX), baseAlpha = new Float32Array(PMAX);
  for (let i = 0; i < PMAX; i++) pos[i * 3 + 1] = -50;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geom.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geom.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: T.glow } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: [
      'attribute vec3 aColor; attribute float aSize; attribute float aAlpha;',
      'varying vec3 vC; varying float vA;',
      'void main(){ vC=aColor; vA=aAlpha;',
      ' vec4 mv = modelViewMatrix * vec4(position,1.0);',
      ' gl_PointSize = min(42.0, aSize * (16.0 / max(1.0,-mv.z)));',
      ' gl_Position = projectionMatrix * mv; }'
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D uTex; varying vec3 vC; varying float vA;',
      'void main(){ vec4 t = texture2D(uTex, gl_PointCoord);',
      ' gl_FragColor = vec4(vC, t.a * vA); if(gl_FragColor.a < 0.003) discard; }'
    ].join('\n')
  });
  const points = new THREE.Points(geom, mat);
  points.frustumCulled = false;
  points.renderOrder = 20;
  let head = 0;
  const rnd = mulberry32(5150);
  function spawn(x, y, z, vx, vy, vz, lifeSec, sizePx, r, g, b, a, gravity, dragK) {
    const i = head; head = (head + 1) % PMAX;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
    life[i] = maxLife[i] = lifeSec;
    baseSize[i] = sizePx; baseAlpha[i] = a;
    grav[i] = gravity; drag[i] = dragK;
    alpha[i] = a; size[i] = sizePx;
  }
  function burst(x, y, z, n, opt) {
    const sp = opt.speed, up = opt.up == null ? 0.6 : opt.up;
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.283, rr = Math.sqrt(rnd()) * sp;
      spawn(x, y, z,
        Math.cos(a) * rr, (rnd() * 1.4 - 0.2) * sp * up + (opt.lift || 0), Math.sin(a) * rr,
        opt.life * (0.55 + rnd() * 0.8), opt.size * (0.6 + rnd() * 0.9),
        opt.color[0] * (0.8 + rnd() * 0.45), opt.color[1] * (0.8 + rnd() * 0.45), opt.color[2] * (0.8 + rnd() * 0.45),
        opt.alpha == null ? 0.95 : opt.alpha, opt.gravity == null ? -2.2 : opt.gravity, opt.drag == null ? 1.6 : opt.drag);
    }
  }
  function update(dt) {
    for (let i = 0; i < PMAX; i++) {
      if (life[i] <= 0) { if (alpha[i] !== 0) alpha[i] = 0; continue; }
      life[i] -= dt;
      if (life[i] <= 0) { alpha[i] = 0; pos[i * 3 + 1] = -50; continue; }
      const d = Math.max(0, 1 - drag[i] * dt);
      vel[i * 3] *= d; vel[i * 3 + 2] *= d;
      vel[i * 3 + 1] = vel[i * 3 + 1] * d + grav[i] * dt;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] < 0.03) { pos[i * 3 + 1] = 0.03; vel[i * 3 + 1] *= -0.35; }
      const f = life[i] / maxLife[i];
      alpha[i] = baseAlpha[i] * Math.min(1, f * 2.2);
      size[i] = baseSize[i] * (0.55 + 0.45 * f);
    }
    geom.attributes.position.needsUpdate = true;
    geom.attributes.aColor.needsUpdate = true;
    geom.attributes.aSize.needsUpdate = true;
    geom.attributes.aAlpha.needsUpdate = true;
  }
  return { points, spawn, burst, update };
}

/* ---------------- normalisasi parsed ---------------- */
function centerOf(p) { // tile int -> pusat tile; float -> apa adanya
  if (!p) return { x: 0.5, y: 0.5 };
  return {
    x: (p.x % 1 === 0) ? p.x + 0.5 : p.x,
    y: (p.y % 1 === 0) ? p.y + 0.5 : p.y
  };
}
function makeGrid(parsed) {
  const w = parsed.w, h = parsed.h;
  const grid = parsed.grid;
  function isWall(x, y) {
    if (x < 0 || y < 0 || x >= w || y >= h) return true;
    if (grid && grid[y] != null) {
      const row = grid[y];
      const ch = (typeof row === 'string') ? row.charAt(x) : row[x];
      if (ch === '#' || ch === 1 || ch === true) return true;
      if (ch != null && ch !== '') return false;
    }
    const walls = parsed.walls;
    if (walls && walls.has) {
      return walls.has(x + ',' + y) || walls.has(y * w + x) || walls.has(x + ':' + y);
    }
    return false;
  }
  return { w, h, isWall };
}

/* ---------------- builder potongan dunia ---------------- */
function buildLantern(T, M) {
  const g = new THREE.Group();          // posisi lantai (x, 0, z)
  const body = new THREE.Group();       // melayang + miring
  body.position.y = 0.08;
  body.scale.setScalar(1.42); // visual only; hitbox ring below stays true r=0.22
  g.add(body);
  const brass = M.brass;

  // piringan bawah (lathe)
  const basePts = [];
  [[0.02, 0], [0.24, 0], [0.32, 0.05], [0.34, 0.11], [0.28, 0.15], [0.16, 0.17]].forEach(p => basePts.push(new THREE.Vector2(p[0], p[1])));
  const base = new THREE.Mesh(new THREE.LatheGeometry(basePts, 22), brass);
  base.castShadow = true; body.add(base);
  // kaki kecil
  const feet = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    feet.push(xform(new THREE.SphereGeometry(0.05, 8, 6), Math.cos(a) * 0.24, -0.015, Math.sin(a) * 0.24, 0, 0, 0, 1, 0.7, 1));
  }
  body.add(new THREE.Mesh(mergeGeoms(feet), brass));
  // cincin bertingkat
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.034, 9, 28), brass);
  ring1.rotation.x = Math.PI / 2; ring1.position.y = 0.16; ring1.castShadow = true; body.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 9, 28), brass);
  ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.76; body.add(ring2);
  // rusuk lengkung sangkar
  const ribs = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const ca = Math.cos(a), sa = Math.sin(a);
    ribs.push(curveTube([
      [ca * 0.325, 0.14, sa * 0.325], [ca * 0.39, 0.38, sa * 0.39],
      [ca * 0.39, 0.56, sa * 0.39], [ca * 0.32, 0.78, sa * 0.32]
    ], 0.022, 12, 6));
  }
  const ribMesh = new THREE.Mesh(mergeGeoms(ribs), brass);
  ribMesh.castShadow = true; body.add(ribMesh);
  // kaca amber
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.35, 0.6, 22, 1, true), M.glass);
  glass.position.y = 0.47; glass.renderOrder = 6; body.add(glass);
  // tutup kubah (lathe) + cerobong
  const capPts = [];
  [[0.30, 0], [0.33, 0.05], [0.27, 0.14], [0.16, 0.22], [0.09, 0.26], [0.085, 0.34], [0.12, 0.37]].forEach(p => capPts.push(new THREE.Vector2(p[0], p[1])));
  const cap = new THREE.Mesh(new THREE.LatheGeometry(capPts, 22), brass);
  cap.position.y = 0.76; cap.scale.set(0.88, 0.85, 0.88); cap.castShadow = true; body.add(cap);
  // gagang lengkung
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.016, 8, 24, Math.PI), brass);
  handle.position.y = 1.0; handle.rotation.y = 0.7; body.add(handle);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), M.gold);
  knob.position.y = 1.13; body.add(knob);

  // kunang-kunang beruas di dalam
  const bug = new THREE.Group(); bug.position.y = 0.44; body.add(bug);
  const abdomenMat = new THREE.MeshStandardMaterial({ color: 0xe86a00, emissive: 0xc44d00, emissiveIntensity: 1.15, roughness: 0.4 });
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 11), abdomenMat);
  abdomen.scale.set(1, 1.25, 1); abdomen.position.y = -0.05; bug.add(abdomen);
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x5a3a14, roughness: 0.7 });
  const bands = [];
  [-0.13, -0.045, 0.04].forEach(y => {
    bands.push(xform(new THREE.TorusGeometry(0.16 - Math.abs(y) * 0.22, 0.018, 7, 18), 0, y, 0, Math.PI / 2, 0, 0));
  });
  bug.add(new THREE.Mesh(mergeGeoms(bands), bandMat));
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), bandMat);
  thorax.position.y = 0.15; bug.add(thorax);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), new THREE.MeshStandardMaterial({ color: 0x2c1e10, roughness: 0.6 }));
  head.position.y = 0.26; bug.add(head);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe9b0 });
  [-1, 1].forEach(s => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), eyeMat);
    eye.position.set(s * 0.038, 0.275, 0.045); bug.add(eye);
  });
  const wings = [];
  [-1, 1].forEach(s => {
    const wgeo = new THREE.CircleGeometry(0.16, 12);
    wgeo.scale(1.5, 0.55, 1); wgeo.translate(s * 0.17, 0, 0);
    const wing = new THREE.Mesh(wgeo, M.wing);
    wing.position.set(s * 0.05, 0.20, -0.03);
    wing.rotation.set(-0.5, s * 0.5, s * 0.35);
    bug.add(wing); wings.push(wing);
  });
  const glow = glowSprite(T, 0xffc46b, 1.5, 0.42);
  glow.position.y = 0.45; glow.renderOrder = 8; body.add(glow);
  const light = new THREE.PointLight(0xffab3d, 1.0, 7.5, 1.9);
  light.position.y = 0.55; body.add(light);
  // lapisan Getah
  const sap = new THREE.Mesh(new THREE.SphereGeometry(0.47, 20, 15), M.sap);
  sap.position.y = 0.5; sap.scale.y = 1.12; sap.visible = false; sap.renderOrder = 9; body.add(sap);
  const sapGlow = glowSprite(T, 0xffc46b, 1.05, 0.28);
  sapGlow.position.y = 0.5; sapGlow.visible = false; body.add(sapGlow);

  // cincin hitbox persis r=0.22 + arc bahaya + bayangan kontak
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffb03a, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false });
  const ringGeo = new THREE.RingGeometry(0.165, 0.22, 40); ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.025; ring.renderOrder = 14; g.add(ring);
  const fillGeo = new THREE.CircleGeometry(0.165, 32); fillGeo.rotateX(-Math.PI / 2);
  const ringFill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0xffb03a, transparent: true, opacity: 0.14, depthWrite: false, depthTest: false }));
  ringFill.position.y = 0.022; ringFill.renderOrder = 13; g.add(ringFill);
  const edgeGeo = new THREE.RingGeometry(0.22, 0.248, 40); edgeGeo.rotateX(-Math.PI / 2);
  const ringEdge = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: 0x2a1a08, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false }));
  ringEdge.position.y = 0.021; ringEdge.renderOrder = 13; g.add(ringEdge);
  const outerRingMat = new THREE.MeshBasicMaterial({ color: 0xff2e1e, transparent: true, opacity: 0.7, depthWrite: false, depthTest: false });
  const outerGeo = new THREE.RingGeometry(0.372, 0.402, 48); outerGeo.rotateX(-Math.PI / 2);
  const outerRing = new THREE.Mesh(outerGeo, outerRingMat);
  outerRing.position.y = 0.028; outerRing.renderOrder = 14; g.add(outerRing);
  const arcMat = new THREE.MeshBasicMaterial({ color: 0xff3b2e, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
  const arcGeo = new THREE.RingGeometry(0.175, 0.235, 20, 1, -0.65, 1.3); arcGeo.rotateX(-Math.PI / 2);
  const dangerArc = new THREE.Mesh(arcGeo, arcMat);
  dangerArc.position.y = 0.03; dangerArc.renderOrder = 15; g.add(dangerArc);
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.8),
    new THREE.MeshBasicMaterial({ map: T.blob, transparent: true, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.015; blob.renderOrder = 3; g.add(blob);

  return { group: g, body, bug, abdomen, abdomenMat, wings, glow, light, sap, sapGlow, ring, ringMat, outerRing, outerRingMat, dangerArc, arcMat, blob };
}

function buildCheckpoint(T, M) {
  const g = new THREE.Group();
  const stoneParts = [
    xform(new THREE.BoxGeometry(0.62, 0.16, 0.62), 0, 0.08, 0, 0, 0.12, 0),
    xform(new THREE.CylinderGeometry(0.13, 0.17, 0.52, 9), 0, 0.42, 0),
    xform(new THREE.BoxGeometry(0.5, 0.09, 0.5), 0, 0.72, 0, 0, 0.12, 0),
    xform(new THREE.CylinderGeometry(0.02, 0.38, 0.30, 4), 0, 1.14, 0, 0, Math.PI / 4 + 0.12, 0),
    xform(new THREE.SphereGeometry(0.07, 9, 7), 0, 1.34, 0)
  ];
  [-1, 1].forEach(sx => [-1, 1].forEach(sz => {
    stoneParts.push(xform(new THREE.BoxGeometry(0.07, 0.3, 0.07), sx * 0.185, 0.9, sz * 0.185));
  }));
  const stone = new THREE.Mesh(mergeGeoms(stoneParts), M.stone);
  stone.castShadow = true; stone.receiveShadow = true; g.add(stone);
  // lumut di atap
  const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 2), M.moss);
  moss.scale.set(0.75, 0.22, 0.75); moss.position.y = 1.2; g.add(moss);
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x8a7a5a, emissive: 0xff9a1e, emissiveIntensity: 0.12, roughness: 0.5 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 13, 10), coreMat);
  core.scale.y = 1.3; core.position.y = 0.9; g.add(core);
  const flame = glowSprite(T, 0xffb347, 1.0, 0.0);
  flame.position.y = 0.95; flame.renderOrder = 9; flame.material.depthTest = false; g.add(flame);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x5fd898, transparent: true, opacity: 0.16, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(0.42, 0.5, 36); ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.025; ring.renderOrder = 4; g.add(ring);
  return { group: g, coreMat, flame, ringMat, ring, lit: false, litT: 0 };
}

function buildPod(T, M) {
  const g = new THREE.Group();
  const dropPts = [];
  [[0.01, -0.16], [0.11, -0.12], [0.155, 0.0], [0.12, 0.14], [0.05, 0.24], [0.012, 0.30]].forEach(p => dropPts.push(new THREE.Vector2(p[0], p[1])));
  const dropMat = new THREE.MeshStandardMaterial({ color: 0xffb03a, emissive: 0xff8f14, emissiveIntensity: 1.35, roughness: 0.3, transparent: true, opacity: 0.94 });
  const drop = new THREE.Mesh(new THREE.LatheGeometry(dropPts, 16), dropMat);
  drop.position.y = 0.42; g.add(drop);
  const twigs = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4, ca = Math.cos(a), sa = Math.sin(a);
    twigs.push(curveTube([
      [ca * 0.05, 0.02, sa * 0.05], [ca * 0.24, 0.3, sa * 0.24],
      [ca * 0.22, 0.58, sa * 0.22], [ca * 0.04, 0.78, sa * 0.04]
    ], 0.02, 10, 5));
  }
  twigs.push(xform(new THREE.TorusGeometry(0.235, 0.016, 6, 20), 0, 0.42, 0, Math.PI / 2, 0, 0));
  const cage = new THREE.Mesh(mergeGeoms(twigs), M.bark);
  cage.castShadow = true; g.add(cage);
  const glow = glowSprite(T, 0xffab3d, 0.78, 0.4);
  glow.position.y = 0.44; glow.renderOrder = 8; g.add(glow);
  return { group: g, drop, glow };
}

function buildExit(T, M) {
  const g = new THREE.Group();
  // lengkung akar besar
  const archParts = [
    xform(new THREE.TorusGeometry(1.28, 0.15, 9, 26, Math.PI), 0, 0.1, 0),
    curveTube([[-1.18, 0.55, 0], [-1.45, 0.1, 0.25], [-1.7, -0.05, 0.55]], 0.11, 10, 7),
    curveTube([[1.18, 0.55, 0], [1.5, 0.05, 0.2], [1.78, -0.05, 0.5]], 0.11, 10, 7),
    curveTube([[-0.8, 1.05, 0], [-1.25, 1.35, -0.2], [-1.8, 1.5, -0.5]], 0.07, 10, 6),
    curveTube([[0.85, 1.02, 0], [1.3, 1.3, -0.25], [1.85, 1.42, -0.55]], 0.07, 10, 6),
    curveTube([[0, 1.32, 0], [0.15, 1.75, -0.3], [0.4, 2.15, -0.7]], 0.06, 10, 6)
  ];
  const arch = new THREE.Mesh(mergeGeoms(archParts), M.bark);
  arch.castShadow = true; g.add(arch);
  // lumut + daun di lengkung
  const mossParts = [];
  const rnd = mulberry32(314);
  for (let i = 0; i < 9; i++) {
    const a = 0.25 + (i / 8) * (Math.PI - 0.5);
    mossParts.push(xform(new THREE.SphereGeometry(0.16 + rnd() * 0.12, 9, 7),
      Math.cos(a) * 1.18, 0.1 + Math.sin(a) * 1.18 + 0.1, (rnd() - 0.5) * 0.16, 0, rnd() * 3, 0, 1.25, 0.55, 1));
  }
  g.add(new THREE.Mesh(mergeGeoms(mossParts), M.moss));
  // lonceng kecil
  const bells = [];
  [-0.72, -0.36, 0.36, 0.72].forEach(x => {
    const y = 0.1 + Math.sqrt(Math.max(0, 1.18 * 1.18 - x * x)) - 0.16;
    bells.push(tubeBetween(x, y + 0.14, 0.1, x, y, 0.1, 0.012, 5));
    bells.push(xform(new THREE.CylinderGeometry(0.035, 0.085, 0.13, 10, 1, true), x, y - 0.07, 0.1));
    bells.push(xform(new THREE.SphereGeometry(0.032, 8, 6), x, y - 0.15, 0.1));
  });
  g.add(new THREE.Mesh(mergeGeoms(bells), M.gold));
  // tirai cahaya + pijar fajar
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.5), M.curtain);
  curtain.position.set(0, 0.78, 0.2); curtain.renderOrder = 7; g.add(curtain);
  const glow = glowSprite(T, 0xffd98a, 1.9, 0.28);
  glow.position.set(0, 1.05, 0.3); glow.renderOrder = 7; g.add(glow);
  const light = new THREE.PointLight(0xffc46b, 0.7, 8, 1.5);
  light.position.set(0, 1.2, 0.4); g.add(light);
  // anak tangga batu + cincin emas
  const steps = new THREE.Mesh(mergeGeoms([
    xform(new THREE.BoxGeometry(2.3, 0.12, 0.85), 0, 0.06, 0.42, 0, 0.03, 0),
    xform(new THREE.BoxGeometry(1.9, 0.12, 0.65), 0, 0.17, 0.16, 0, -0.02, 0)
  ]), M.stone);
  steps.receiveShadow = true; steps.castShadow = true; g.add(steps);
  const ringGeo = new THREE.RingGeometry(0.72, 0.84, 44); ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.8, depthWrite: false }));
  ring.position.y = 0.03; ring.renderOrder = 4; g.add(ring);
  return { group: g, curtain, glow, ring };
}

function buildArcGate(T, M, arc) {
  const g = new THREE.Group();
  const posts = [], coils = [], terminals = [];
  [[arc.x1, arc.y1], [arc.x2, arc.y2]].forEach(p => {
    posts.push(xform(new THREE.CylinderGeometry(0.058, 0.085, 0.95, 9), p[0], 0.475, p[1]));
    posts.push(xform(new THREE.BoxGeometry(0.34, 0.14, 0.34), p[0], 0.07, p[1], 0, 0.3, 0));
    for (let i = 0; i < 5; i++) {
      coils.push(xform(new THREE.TorusGeometry(0.092, 0.026, 7, 16), p[0], 0.3 + i * 0.105, p[1], Math.PI / 2, 0, 0));
    }
    terminals.push(xform(new THREE.SphereGeometry(0.095, 14, 11), p[0], 1.02, p[1]));
    terminals.push(xform(new THREE.CylinderGeometry(0.03, 0.05, 0.12, 8), p[0], 0.93, p[1]));
  });
  const postMesh = new THREE.Mesh(mergeGeoms(posts), M.iron);
  postMesh.castShadow = true; g.add(postMesh);
  g.add(new THREE.Mesh(mergeGeoms(coils), M.copper));
  const termMat = new THREE.MeshStandardMaterial({ color: 0x8a521e, emissive: 0x1e7ea8, emissiveIntensity: 0.25, roughness: 0.4, metalness: 0.35 });
  g.add(new THREE.Mesh(mergeGeoms(terminals), termMat));
  const glows = [[arc.x1, arc.y1], [arc.x2, arc.y2]].map(p => {
    const s = glowSprite(T, 0x9feaff, 0.55, 0.1);
    s.position.set(p[0], 1.02, p[1]); s.renderOrder = 8; g.add(s);
    return s;
  });
  // garis busur jagged (posisi diupdate per frame saat 'on')
  const SEG = 22;
  const linePos = new Float32Array(SEG * 2 * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const line = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({
    color: 0xcdf4ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  line.frustumCulled = false; line.renderOrder = 12; line.visible = false; g.add(line);
  // titik pijar sepanjang busur (garis 1px terlalu tipis di 768px)
  const dotPos = new Float32Array((SEG + 1) * 3);
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3));
  const dots = new THREE.Points(dotGeo, new THREE.PointsMaterial({
    map: T.glow, color: 0xcdf4ff, size: 0.34, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  }));
  dots.frustumCulled = false; dots.renderOrder = 12; dots.visible = false; g.add(dots);
  return { group: g, arc, termMat, glows, line, linePos, dots, dotPos, seg: SEG, phase: 'off' };
}

/* ---------------- renderer utama ---------------- */
LA.createRenderer = function (wrapEl) {
  const T = makeTextures();
  const M = makeMaterials(T);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  wrapEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = T.sky;
  scene.fog = new THREE.Fog(0x2e5c3e, 30, 75);
  const camera = new THREE.PerspectiveCamera(32, 1.6, 0.1, 140);

  const hemi = new THREE.HemisphereLight(0xb4e0c4, 0x40300f, 0.88);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffdfa6, 1.28);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -11; sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11; sun.shadow.camera.bottom = -11;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 45;
  sun.shadow.bias = -0.0006;
  scene.add(sun); scene.add(sun.target);
  const arcLight = new THREE.PointLight(0x7fdcff, 0, 6, 1.8);
  scene.add(arcLight);

  const particles = makeParticles(T);
  scene.add(particles.points);
  const lantern = buildLantern(T, M);
  scene.add(lantern.group);

  // kunang ambient
  const FF = 130;
  const ffPos = new Float32Array(FF * 3), ffSeed = new Float32Array(FF * 3);
  {
    const rnd = mulberry32(60606);
    for (let i = 0; i < FF; i++) {
      ffSeed[i * 3] = rnd(); ffSeed[i * 3 + 1] = rnd(); ffSeed[i * 3 + 2] = rnd() * 6.28;
    }
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
  const fireflies = new THREE.Points(ffGeo, new THREE.PointsMaterial({
    map: T.glow, color: 0xffe9a0, size: 0.07, transparent: true, opacity: 0.42,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  }));
  fireflies.frustumCulled = false; fireflies.renderOrder = 10;
  scene.add(fireflies);

  let levelGroup = null, parsed = null, G = null;
  let checkpoints = [], pods = [], arcGates = [], rails = [];
  let exitObj = null, vegMesh = null, vegFull = 0;
  let quality = 'high';
  let vt = 0;                    // waktu visual
  let camTarget = { x: 6, y: 6 };
  let camDist = 15, camDistGoal = 15;
  let exitPos = null, shotElev = null;
  let shake = 0, trailAcc = 0, sparkAcc = 0;
  let prevVel = { x: 0, y: 0 }, tiltX = 0, tiltZ = 0;
  let W = 960, H = 600;

  function disposeGroup(root) {
    root.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material.userData && o.material.userData.own) o.material.dispose();
    });
  }

  function loadLevel(level, parsedIn, sim) {
    parsed = parsedIn;
    G = makeGrid(parsed);
    rails = parsed.rails || [];
    if (levelGroup) { scene.remove(levelGroup); disposeGroup(levelGroup); }
    levelGroup = new THREE.Group();
    scene.add(levelGroup);
    checkpoints = []; pods = []; arcGates = [];
    const w = G.w, h = G.h;
    const rnd = mulberry32(90210 + w * 131 + h * 17);

    /* lantai + pulau tanah */
    const floorTex = T.floor.clone();
    floorTex.needsUpdate = true;
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(w / 2, h / 2);
    const floorMat = M.floor.clone(); floorMat.map = floorTex; floorMat.userData.own = true;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, h), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(w / 2, 0, h / 2);
    floor.receiveShadow = true;
    levelGroup.add(floor);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 1.5, h + 0.7), M.earth);
    skirt.position.set(w / 2, -0.78, h / 2);
    levelGroup.add(skirt);
    const under = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, h) * 0.34, 0.4, 5.5, 9), M.barkDark);
    under.position.set(w / 2, -4.2, h / 2);
    levelGroup.add(under);

    /* kumpulkan tile */
    const wallTiles = [], floorTiles = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      (G.isWall(x, y) ? wallTiles : floorTiles).push([x, y]);
    }
    const wallHeight = (x, y) => {
      const r = hash2(x * 3 + 1, y * 5 + 2);
      const southOfFloor = !G.isWall(x, y - 1); // dinding di selatan koridor: cutaway rendah
      const anyFloor = !G.isWall(x + 1, y) || !G.isWall(x - 1, y) || !G.isWall(x, y + 1) || southOfFloor;
      if (southOfFloor && G.isWall(x, y + 1)) return 0.34 + r * 0.14;
      if (anyFloor) return 0.58 + r * 0.27;
      return 0.78 + r * 0.42;
    };

    /* dinding instanced + slab atas + lumut */
    const wallGeo = new THREE.BoxGeometry(1.03, 1, 1.03); wallGeo.translate(0, 0.5, 0);
    const wallsMesh = new THREE.InstancedMesh(wallGeo, M.wall, wallTiles.length);
    const slabGeo = new THREE.BoxGeometry(1.1, 0.1, 1.1);
    const slabsMesh = new THREE.InstancedMesh(slabGeo, M.slab, wallTiles.length);
    const mossGeo = new THREE.IcosahedronGeometry(0.36, 2);
    { const p = mossGeo.attributes.position;
      for (let vi = 0; vi < p.count; vi++) {
        const px = p.getX(vi), py = p.getY(vi), pz = p.getZ(vi);
        const j = 0.52 + hash2(Math.round(px * 40) + 90, Math.round(pz * 40) + Math.round(py * 40)) * 0.85;
        p.setXYZ(vi, px * j, py * (0.55 + hash2(Math.round(pz * 40), Math.round(px * 40) + 31) * 0.8), pz * j);
      }
      mossGeo.computeVertexNormals(); }
    const mossMesh = new THREE.InstancedMesh(mossGeo, M.moss, wallTiles.length);
    let mossCount = 0;
    const col = new THREE.Color();
    wallTiles.forEach(([x, y], i) => {
      const ht = wallHeight(x, y), r1 = hash2(x, y), r2 = hash2(y, x + 9);
      _e.set(0, (r1 - 0.5) * 0.03, 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(x + 0.5, 0, y + 0.5), _q, _s.set(1, ht, 1));
      wallsMesh.setMatrixAt(i, _m4);
      if (r2 > 0.86) col.setHSL(0.09, 0.34, 0.6 + r1 * 0.16); // sesekali blok hangat
      else col.setHSL(0.27 + r2 * 0.06, 0.28 + r1 * 0.16, 0.44 + r2 * 0.2);
      wallsMesh.setColorAt(i, col);
      _e.set((r1 - 0.5) * 0.07, (r2 - 0.5) * 0.09, (r2 - 0.5) * 0.07); _q.setFromEuler(_e);
      _m4.compose(_v.set(x + 0.5, ht + 0.03, y + 0.5), _q, _s.set(1, 1, 1));
      slabsMesh.setMatrixAt(i, _m4);
      col.setHSL(0.23 + r1 * 0.07, 0.32 + r2 * 0.14, 0.54 + r1 * 0.18);
      slabsMesh.setColorAt(i, col);
      if (r1 > 0.7) {
        _e.set(0, r2 * 6.28, 0); _q.setFromEuler(_e);
        _m4.compose(_v.set(x + 0.5 + (r2 - 0.5) * 0.46, ht + 0.05, y + 0.5 + (r1 - 0.5) * 0.46), _q,
          _s.set(0.26 + r2 * 0.3, 0.17 + r1 * 0.14, 0.26 + r1 * 0.3));
        mossMesh.setMatrixAt(mossCount, _m4);
        col.setHSL(0.3 + r2 * 0.06, 0.55, 0.42 + r1 * 0.2);
        mossMesh.setColorAt(mossCount, col);
        mossCount++;
      }
    });
    mossMesh.count = mossCount;
    wallsMesh.castShadow = true; wallsMesh.receiveShadow = true;
    slabsMesh.castShadow = true; slabsMesh.receiveShadow = true;
    levelGroup.add(wallsMesh, slabsMesh, mossMesh);

    /* akar melilit dinding + akar raksasa latar */
    const rootParts = [];
    wallTiles.forEach(([x, y]) => {
      const r = hash2(x + 40, y + 7);
      if (r < 0.55) return;
      const ht = wallHeight(x, y);
      const dirx = !G.isWall(x + 1, y) ? 1 : (!G.isWall(x - 1, y) ? -1 : 0);
      const diry = !G.isWall(x, y + 1) ? 1 : (!G.isWall(x, y - 1) ? -1 : 0);
      if (!dirx && !diry) return;
      const cx = x + 0.5, cz = y + 0.5;
      rootParts.push(curveTube([
        [cx - dirx * 0.3 + (r - 0.7) * 0.5, ht + 0.1, cz - diry * 0.3],
        [cx + dirx * 0.45, ht * 0.82, cz + diry * 0.45],
        [cx + dirx * 0.56 + (r - 0.7) * 0.3, ht * 0.42, cz + diry * 0.56],
        [cx + dirx * 0.78, 0.02, cz + diry * 0.78]
      ], 0.045 + r * 0.035, 12, 6));
      if (r > 0.82) { // akar menjuntai dari slab
        rootParts.push(curveTube([
          [cx + dirx * 0.4, ht + 0.06, cz + diry * 0.4],
          [cx + dirx * 0.58, ht * 0.6, cz + diry * 0.58],
          [cx + dirx * 0.52, ht * 0.28, cz + diry * 0.52]
        ], 0.028, 10, 5));
      }
    });
    if (rootParts.length) {
      const roots = new THREE.Mesh(mergeGeoms(rootParts), M.bark);
      roots.castShadow = true;
      levelGroup.add(roots);
    }
    const bgParts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + rnd() * 0.5;
      const R = Math.max(w, h) * (0.85 + rnd() * 0.5);
      const bx = w / 2 + Math.cos(a) * R, bz = h / 2 + Math.sin(a) * R * 0.8 - 4;
      const lean = (rnd() - 0.5) * 7;
      bgParts.push(curveTube([
        [bx, -7, bz], [bx + lean * 0.4, 1.5, bz], [bx + lean, 7 + rnd() * 5, bz - 2]
      ], 0.65 + rnd() * 0.8, 12, 7));
      bgParts.push(curveTube([
        [bx + lean * 0.75, 5.5, bz - 1.2], [bx + lean + 3.5 * (rnd() > 0.5 ? 1 : -1), 8.5 + rnd() * 3, bz - 3]
      ], 0.3 + rnd() * 0.3, 10, 6));
    }
    levelGroup.add(new THREE.Mesh(mergeGeoms(bgParts), M.barkDark));

    /* vegetasi instanced (salib bidang alpha) */
    const crossGeo = mergeGeoms([
      xform(new THREE.PlaneGeometry(0.62, 0.55), 0, 0.26, 0),
      xform(new THREE.PlaneGeometry(0.62, 0.55), 0, 0.26, 0, 0, Math.PI / 2, 0)
    ]);
    const vegSpots = [];
    wallTiles.forEach(([x, y]) => {
      if (hash2(x + 80, y + 3) > 0.36) vegSpots.push([x + 0.5 + (hash2(x, y + 1) - 0.5) * 0.55, wallHeight(x, y) + 0.06, y + 0.5 + (hash2(x + 1, y) - 0.5) * 0.55, 0.34 + hash2(x + 2, y) * 0.3]);
    });
    floorTiles.forEach(([x, y]) => {
      const nearWall = G.isWall(x + 1, y) || G.isWall(x - 1, y) || G.isWall(x, y + 1) || G.isWall(x, y - 1);
      if (nearWall && hash2(x + 13, y + 29) > 0.55) {
        vegSpots.push([x + 0.16 + hash2(x, y) * 0.68, 0, y + 0.16 + hash2(y, x) * 0.68, 0.32 + hash2(x + 4, y) * 0.3]);
      }
    });
    vegMesh = new THREE.InstancedMesh(crossGeo, M.leaf, Math.max(1, vegSpots.length));
    vegSpots.forEach((s, i) => {
      _e.set(0, hash2(i, 7) * 6.28, 0); _q.setFromEuler(_e);
      _m4.compose(_v.set(s[0], s[1], s[2]), _q, _s.set(s[3], s[3], s[3]));
      vegMesh.setMatrixAt(i, _m4);
    });
    vegFull = vegSpots.length;
    vegMesh.count = quality === 'low' ? Math.floor(vegFull * 0.45) : vegFull;
    levelGroup.add(vegMesh);

    /* jamur berpendar + kerikil + genangan */
    const mushSpots = floorTiles.filter(([x, y]) =>
      (G.isWall(x + 1, y) || G.isWall(x - 1, y) || G.isWall(x, y + 1) || G.isWall(x, y - 1)) && hash2(x + 51, y + 17) > 0.8);
    if (mushSpots.length) {
      const caps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.mushroomCap, mushSpots.length * 3);
      const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.04, 0.14, 7), M.mushroomStem, mushSpots.length * 3);
      let mi = 0;
      mushSpots.forEach(([x, y]) => {
        for (let k = 0; k < 3; k++) {
          const px = x + 0.2 + hash2(x * 3 + k, y) * 0.6, pz = y + 0.2 + hash2(x, y * 3 + k) * 0.6;
          const s = 0.55 + hash2(x + k, y + k) * 0.6;
          _e.set((hash2(k, x) - 0.5) * 0.35, 0, (hash2(k, y) - 0.5) * 0.35); _q.setFromEuler(_e);
          _m4.compose(_v.set(px, 0.13 * s, pz), _q, _s.set(s, s * 0.8, s));
          caps.setMatrixAt(mi, _m4);
          _m4.compose(_v.set(px, 0.06 * s, pz), _q, _s.set(s, s, s));
          stems.setMatrixAt(mi, _m4);
          mi++;
        }
      });
      levelGroup.add(caps, stems);
    }
    const pebbleSpots = floorTiles.filter(([x, y]) => hash2(x + 23, y + 61) > 0.62);
    if (pebbleSpots.length) {
      const peb = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.09, 0), M.pebble, pebbleSpots.length);
      pebbleSpots.forEach(([x, y], i) => {
        const s = 0.5 + hash2(x, y + 3) * 1.1;
        _e.set(hash2(x, y) * 3, hash2(y, x) * 3, 0); _q.setFromEuler(_e);
        _m4.compose(_v.set(x + 0.15 + hash2(x + 1, y) * 0.7, 0.03, y + 0.15 + hash2(x, y + 1) * 0.7), _q, _s.set(s, s * 0.55, s));
        peb.setMatrixAt(i, _m4);
      });
      peb.castShadow = true;
      levelGroup.add(peb);
    }
    const pudSpots = floorTiles.filter(([x, y]) => hash2(x + 37, y + 11) > 0.86);
    if (pudSpots.length) {
      const pudGeo = new THREE.CircleGeometry(0.42, 18); pudGeo.rotateX(-Math.PI / 2);
      const pud = new THREE.InstancedMesh(pudGeo, M.puddle, pudSpots.length);
      pudSpots.forEach(([x, y], i) => {
        _e.set(0, hash2(x, y) * 6.28, 0); _q.setFromEuler(_e);
        _m4.compose(_v.set(x + 0.5, 0.012, y + 0.5), _q, _s.set(0.42 + hash2(y, x) * 0.42, 1, 0.32 + hash2(x, y) * 0.34));
        pud.setMatrixAt(i, _m4);
      });
      pud.renderOrder = 2;
      levelGroup.add(pud);
    }

    /* panah arah terukir di tikungan awal (BFS start->exit) */
    buildArrows(parsed, G);

    /* rel kuningan: dua batang +-0.09 dari segmen collision persis */
    if (rails.length) {
      const bars = [], posts = [], insulators = [], glows = [], halos = [];
      rails.forEach(r => {
        const dx = r.x2 - r.x1, dy = r.y2 - r.y1;
        const len = Math.hypot(dx, dy) || 0.0001;
        const nx = -dy / len, ny = dx / len;
        [-0.13, 0.13].forEach(off => {
          bars.push(tubeBetween(r.x1 + nx * off, 0.19, r.y1 + ny * off, r.x2 + nx * off, 0.19, r.y2 + ny * off, 0.068, 9));
        });
        glows.push(tubeBetween(r.x1, 0.21, r.y1, r.x2, 0.21, r.y2, 0.026, 8));
        halos.push(tubeBetween(r.x1, 0.2, r.y1, r.x2, 0.2, r.y2, 0.062, 8));
        const nPost = Math.max(2, Math.round(len) + 1);
        for (let i = 0; i < nPost; i++) {
          const t = nPost === 1 ? 0 : i / (nPost - 1);
          const px = r.x1 + dx * t, py = r.y1 + dy * t;
          posts.push(xform(new THREE.CylinderGeometry(0.032, 0.045, 0.17, 7), px, 0.085, py));
          posts.push(xform(new THREE.BoxGeometry(0.34, 0.04, 0.08), px, 0.135, py, 0, -Math.atan2(dy, dx), 0));
          [-0.13, 0.13].forEach(off => {
            insulators.push(xform(new THREE.CylinderGeometry(0.064, 0.078, 0.095, 9), px + nx * off, 0.15, py + ny * off));
          });
        }
      });
      const barMesh = new THREE.Mesh(mergeGeoms(bars), M.railBar);
      barMesh.castShadow = true;
      levelGroup.add(barMesh);
      levelGroup.add(new THREE.Mesh(mergeGeoms(posts), M.iron));
      levelGroup.add(new THREE.Mesh(mergeGeoms(insulators), M.ceramic));
      const glowMesh = new THREE.Mesh(mergeGeoms(glows), M.railGlow);
      glowMesh.renderOrder = 6;
      levelGroup.add(glowMesh);
      const haloMesh = new THREE.Mesh(mergeGeoms(halos), M.railHalo);
      haloMesh.renderOrder = 5;
      levelGroup.add(haloMesh);
    }

    /* gerbang busur, checkpoint, pod, start, exit */
    (parsed.arcs || []).forEach(arc => {
      const gate = buildArcGate(T, M, arc);
      gate.termMat.userData.own = true;
      levelGroup.add(gate.group);
      arcGates.push(gate);
    });
    (parsed.checkpoints || []).forEach((cp, i) => {
      const c = centerOf(cp);
      const obj = buildCheckpoint(T, M);
      obj.coreMat.userData.own = true; obj.ringMat.userData.own = true;
      obj.group.position.set(c.x, 0, c.y);
      obj.group.rotation.y = hash2(i, 3) * 0.8 - 0.4;
      levelGroup.add(obj.group);
      checkpoints.push(obj);
    });
    (parsed.pods || []).forEach((pod, i) => {
      const c = centerOf(pod);
      const obj = buildPod(T, M);
      obj.group.position.set(c.x, 0, c.y);
      obj.phase = hash2(i, 11) * 6.28;
      obj.id = (pod.id != null ? pod.id : i);
      levelGroup.add(obj.group);
      pods.push(obj);
    });
    const start = centerOf(parsed.start);
    const padGeo = new THREE.CylinderGeometry(0.62, 0.72, 0.09, 22);
    const pad = new THREE.Mesh(padGeo, M.stone);
    pad.position.set(start.x, 0.045, start.y);
    pad.receiveShadow = true; pad.castShadow = true;
    levelGroup.add(pad);
    const startRingGeo = new THREE.RingGeometry(0.5, 0.6, 36); startRingGeo.rotateX(-Math.PI / 2);
    const startRing = new THREE.Mesh(startRingGeo, new THREE.MeshBasicMaterial({ color: 0x7fe8d8, transparent: true, opacity: 0.75, depthWrite: false }));
    startRing.material.userData.own = true;
    startRing.position.set(start.x, 0.1, start.y); startRing.renderOrder = 4;
    levelGroup.add(startRing);

    const exit = centerOf(parsed.exit);
    exitPos = { x: exit.x, y: exit.y };
    exitObj = buildExit(T, M);
    exitObj.group.position.set(exit.x, 0, exit.y);
    levelGroup.add(exitObj.group);

    camTarget = { x: start.x, y: start.y };
    if (sim && sim.pos) { camTarget = { x: sim.pos.x, y: sim.pos.y }; }
    camDist = camDistGoal = playDistance();
  }

  function buildArrows(parsedIn, G) {
    const s = parsedIn.start, e = parsedIn.exit;
    if (!s || !e) return;
    const sx = Math.floor(centerOf(s).x), sy = Math.floor(centerOf(s).y);
    const ex = Math.floor(centerOf(e).x), ey = Math.floor(centerOf(e).y);
    const key = (x, y) => y * G.w + x;
    const prev = new Map(); const q = [[sx, sy]]; prev.set(key(sx, sy), null);
    while (q.length) {
      const [x, y] = q.shift();
      if (x === ex && y === ey) break;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
        const nx = x + dx, ny = y + dy;
        if (!G.isWall(nx, ny) && !prev.has(key(nx, ny))) { prev.set(key(nx, ny), [x, y]); q.push([nx, ny]); }
      });
    }
    if (!prev.has(key(ex, ey))) return;
    const path = [];
    let cur = [ex, ey];
    while (cur) { path.push(cur); cur = prev.get(key(cur[0], cur[1])); }
    path.reverse();
    const parts = [];
    const limit = Math.floor(path.length * 0.45);
    for (let i = 2; i < Math.min(limit, path.length - 1); i++) {
      const [x, y] = path[i];
      const d1 = [x - path[i - 1][0], y - path[i - 1][1]];
      const d2 = [path[i + 1][0] - x, path[i + 1][1] - y];
      if (d1[0] === d2[0] && d1[1] === d2[1]) continue; // hanya tikungan
      const ang = Math.atan2(d2[1], d2[0]);
      const shape = new THREE.Shape();
      shape.moveTo(0.3, 0); shape.lineTo(-0.18, 0.2); shape.lineTo(-0.06, 0); shape.lineTo(-0.18, -0.2); shape.closePath();
      const g = new THREE.ShapeGeometry(shape);
      g.rotateX(-Math.PI / 2);
      parts.push(xform(g, x + 0.5, 0.02, y + 0.5, 0, -ang, 0));
    }
    if (parts.length) {
      const arrows = new THREE.Mesh(mergeGeoms(parts), new THREE.MeshBasicMaterial({
        color: 0xd8e8c8, transparent: true, opacity: 0.34, depthWrite: false
      }));
      arrows.material.userData.own = true;
      arrows.renderOrder = 3;
      levelGroup.add(arrows);
    }
  }

  function playDistance() {
    const aspect = Math.max(0.4, W / Math.max(1, H));
    const tanH = Math.tan(16 * Math.PI / 180) * aspect;
    return clamp(6.5 / tanH, 12, 24);
  }
  function previewDistance() {
    if (!G) return 26;
    const aspect = Math.max(0.4, W / Math.max(1, H));
    const tanH = Math.tan(16 * Math.PI / 180) * aspect;
    const byWidth = (G.w / 2 + 1.2) / tanH;
    const byDepth = (G.h / 2 + 1.2) / Math.tan(16 * Math.PI / 180) * 0.52;
    return clamp(Math.max(byWidth, byDepth), 16, 46);
  }
  function nearestRailPoint(x, y) {
    let best = null, bd = 1e9;
    for (const r of rails) {
      const dx = r.x2 - r.x1, dy = r.y2 - r.y1;
      const len2 = dx * dx + dy * dy || 1e-6;
      const t = clamp(((x - r.x1) * dx + (y - r.y1) * dy) / len2, 0, 1);
      const px = r.x1 + dx * t, py = r.y1 + dy * t;
      const d = Math.hypot(x - px, y - py);
      if (d < bd) { bd = d; best = { x: px, y: py, d }; }
    }
    return best;
  }
  function phaseOf(sim, arc) {
    let p = null;
    try { p = sim && sim.arcPhase ? sim.arcPhase(arc) : null; } catch (e) { p = null; }
    if (p && typeof p === 'object') p = p.phase || p.state;
    if (p === true || p === 'on' || p === 'active' || p === 'firing') return 'on';
    if (p === 'warn' || p === 'warning' || p === 'charge' || p === 'charging') return 'warn';
    return 'off';
  }

  const ringAmber = new THREE.Color(0xffb03a), ringRed = new THREE.Color(0xff4030), tmpCol = new THREE.Color();

  function frame(sim, dtSec, opts) {
    opts = opts || {};
    const dt = clamp(dtSec == null ? 1 / 60 : dtSec, 0, 0.05);
    if (opts.shot && sim && sim.tick != null) vt = sim.tick / 120;
    else vt += dt;
    const pos = (sim && sim.pos) || { x: camTarget.x, y: camTarget.y };
    const vel = (sim && sim.vel) || { x: 0, y: 0 };
    const speed = Math.hypot(vel.x, vel.y);

    /* lentera */
    lantern.group.position.set(pos.x, 0, pos.y);
    const bob = Math.sin(vt * 2.6) * 0.035 + Math.min(0.06, speed * 0.012);
    lantern.body.position.y = 0.08 + bob * 0.6;
    const ax = dt > 0 ? (vel.x - prevVel.x) / dt : 0;
    const ay = dt > 0 ? (vel.y - prevVel.y) / dt : 0;
    prevVel = { x: vel.x, y: vel.y };
    const tiltGoalZ = clamp(-vel.x * 0.055 - ax * 0.012, -0.34, 0.34);
    const tiltGoalX = clamp(vel.y * 0.055 + ay * 0.012, -0.34, 0.34);
    const kTilt = 1 - Math.exp(-dt * 9);
    tiltX += (tiltGoalX - tiltX) * kTilt;
    tiltZ += (tiltGoalZ - tiltZ) * kTilt;
    lantern.body.rotation.set(tiltX, Math.sin(vt * 0.7) * 0.06, tiltZ);
    const pulse = 0.82 + 0.18 * Math.sin(vt * 5.2) + 0.08 * Math.sin(vt * 13.7);
    lantern.abdomenMat.emissiveIntensity = 1.25 * pulse;
    lantern.abdomen.scale.set(1, 1.25 * (0.96 + 0.05 * Math.sin(vt * 5.2)), 1);
    lantern.glow.material.opacity = 0.24 * pulse + 0.05;
    lantern.glow.scale.setScalar(1.5 + 0.16 * Math.sin(vt * 5.2));
    lantern.light.intensity = 0.95 * pulse + 0.15;
    lantern.bug.position.y = 0.44 + Math.sin(vt * 3.4) * 0.02;
    lantern.bug.rotation.y = Math.sin(vt * 1.1) * 0.35;
    const flap = Math.sin(vt * 34) * 0.55;
    lantern.wings[0].rotation.z = -0.35 - flap;
    lantern.wings[1].rotation.z = 0.35 + flap;
    lantern.blob.scale.setScalar(1 - bob * 0.7);
    lantern.blob.material.opacity = 0.9 - bob * 1.4;
    // kebal: kedip (tidak saat screenshot)
    const invuln = sim && sim.invulnT > 0;
    lantern.body.visible = !(invuln && !opts.shot && Math.floor(vt * 13) % 2 === 0);
    // Getah
    const prot = sim ? (sim.protectedT || 0) : 0;
    const sapOn = prot > 0 && !(prot < 0.75 && Math.floor(vt * 9) % 2 === 0);
    lantern.sap.visible = sapOn;
    lantern.sapGlow.visible = sapOn;
    if (sapOn) {
      const s = 1 + Math.sin(vt * 6) * 0.045;
      lantern.sap.scale.set(s, 1.12 * s, s);
      lantern.sap.rotation.y = vt * 0.8;
    }
    // jejak amber
    if (speed > 0.9 && !opts.shot) {
      trailAcc += dt * Math.min(46, speed * 13);
      while (trailAcc >= 1) {
        trailAcc -= 1;
        particles.spawn(pos.x + (Math.random() - 0.5) * 0.16, 0.42 + bob, pos.y + (Math.random() - 0.5) * 0.16,
          -vel.x * 0.14, 0.25 + Math.random() * 0.3, -vel.y * 0.14,
          0.55 + Math.random() * 0.3, 8, 1.0, 0.62, 0.2, 0.5, 0.7, 2.2);
      }
    }
    /* cincin hitbox + bahaya */
    let danger = 99;
    if (sim && sim.dangerDist) { try { danger = sim.dangerDist(); } catch (e) { danger = 99; } }
    const near = nearestRailPoint(pos.x, pos.y);
    if (danger >= 99 && near) danger = near.d;
    const dangerF = clamp(1 - (danger - 0.22) / 0.53, 0, 1); // 1 saat menyentuh, 0 di 0.75
    tmpCol.copy(ringAmber).lerp(ringRed, dangerF);
    lantern.ringMat.color.copy(tmpCol);
    lantern.ringMat.opacity = 0.85 + dangerF * 0.15;
    const ringPulse = 1 + dangerF * 0.1 * Math.sin(vt * 16);
    lantern.ring.scale.set(ringPulse, 1, ringPulse);
    lantern.outerRingMat.opacity = 0.5 + 0.32 * Math.sin(vt * 4.2) + dangerF * 0.25;
    const outerPulse = 1 + 0.045 * Math.sin(vt * 4.2);
    lantern.outerRing.scale.set(outerPulse, 1, outerPulse);
    lantern.arcMat.opacity = dangerF > 0.04 ? 0.35 + dangerF * 0.65 : 0;
    if (near && dangerF > 0.04) {
      lantern.dangerArc.rotation.y = -Math.atan2(near.y - pos.y, near.x - pos.x);
    }
    /* rel glow berdenyut, makin terang saat dekat */
    M.railGlow.opacity = Math.min(1, 0.72 + 0.1 * Math.sin(vt * 7.3) + dangerF * 0.15);
    M.railHalo.opacity = 0.08 + 0.04 * Math.sin(vt * 5.1) + dangerF * 0.1;
    if (rails.length) {
      sparkAcc += dt * (13 + dangerF * 22);
      while (sparkAcc >= 1) {
        sparkAcc -= 1;
        // spark only on rails near the lantern so they read on screen
        let r = null;
        for (let tries = 0; tries < 6 && !r; tries++) {
          const cand = rails[(Math.random() * rails.length) | 0];
          const mx = (cand.x1 + cand.x2) / 2, my = (cand.y1 + cand.y2) / 2;
          if (Math.hypot(mx - pos.x, my - pos.y) < 8.5) r = cand;
        }
        if (!r) continue;
        const t = Math.random();
        const hot = Math.random() < 0.55;
        particles.spawn(lerp(r.x1, r.x2, t), 0.22, lerp(r.y1, r.y2, t),
          (Math.random() - 0.5) * 1.1, 0.6 + Math.random() * 1.1, (Math.random() - 0.5) * 1.1,
          0.42, 13, 1.0, hot ? 0.92 : 0.32, hot ? 0.58 : 0.06, 0.95, -3.5, 1.2);
      }
    }
    /* gerbang busur */
    let arcLightSet = false;
    arcGates.forEach((gate, gi) => {
      const phase = phaseOf(sim, gate.arc);
      gate.phase = phase;
      const a = gate.arc;
      if (phase === 'on') {
        gate.line.visible = true; gate.dots.visible = true;
        gate.termMat.emissiveIntensity = 1.1;
        gate.glows.forEach(s => { s.material.opacity = 0.4; s.scale.setScalar(0.65); });
        const tickQ = sim && sim.tick != null ? (sim.tick >> 2) : Math.floor(vt * 30);
        const rnd = mulberry32(tickQ * 7919 + gi * 104729 + 13);
        let px = a.x1, py = 1.02, pz = a.y1;
        gate.dotPos[0] = px; gate.dotPos[1] = py; gate.dotPos[2] = pz;
        for (let i = 1; i <= gate.seg; i++) {
          const t = i / gate.seg;
          const sag = Math.sin(t * Math.PI) * 0.16;
          const jx = i === gate.seg ? a.x2 : lerp(a.x1, a.x2, t) + (rnd() - 0.5) * 0.17;
          const jy = i === gate.seg ? 1.02 : 1.02 - sag + (rnd() - 0.5) * 0.17;
          const jz = i === gate.seg ? a.y2 : lerp(a.y1, a.y2, t) + (rnd() - 0.5) * 0.17;
          const o = (i - 1) * 6;
          gate.linePos[o] = px; gate.linePos[o + 1] = py; gate.linePos[o + 2] = pz;
          gate.linePos[o + 3] = jx; gate.linePos[o + 4] = jy; gate.linePos[o + 5] = jz;
          gate.dotPos[i * 3] = jx; gate.dotPos[i * 3 + 1] = jy; gate.dotPos[i * 3 + 2] = jz;
          px = jx; py = jy; pz = jz;
        }
        gate.line.geometry.attributes.position.needsUpdate = true;
        gate.dots.geometry.attributes.position.needsUpdate = true;
        if (!arcLightSet) {
          arcLight.position.set((a.x1 + a.x2) / 2, 1.1, (a.y1 + a.y2) / 2);
          arcLight.intensity = opts.reduceFlash ? 0.7 : 1.5;
          arcLightSet = true;
        }
      } else if (phase === 'warn') {
        gate.line.visible = false; gate.dots.visible = false;
        const wPulse = 0.5 + 0.5 * Math.sin(vt * 17);
        gate.termMat.emissiveIntensity = 0.5 + wPulse * 1.1;
        gate.glows.forEach(s => { s.material.opacity = 0.28 + wPulse * 0.42; s.scale.setScalar(0.6 + wPulse * 0.35); });
        if (!arcLightSet) {
          arcLight.position.set((a.x1 + a.x2) / 2, 1.1, (a.y1 + a.y2) / 2);
          arcLight.intensity = 0.35 + wPulse * 0.55;
          arcLightSet = true;
        }
      } else {
        gate.line.visible = false; gate.dots.visible = false;
        gate.termMat.emissiveIntensity = 0.1 + 0.05 * Math.sin(vt * 2.4 + gi);
        gate.glows.forEach(s => { s.material.opacity = 0.05; s.scale.setScalar(0.42); });
      }
    });
    if (!arcLightSet) arcLight.intensity = 0;
    /* checkpoint */
    checkpoints.forEach((cp, i) => {
      const lit = (sim && sim.litCheckpoints && sim.litCheckpoints.has && sim.litCheckpoints.has(i)) ||
        (sim && sim.checkpointIndex != null && i < sim.checkpointIndex);
      cp.litT = clamp(cp.litT + (lit ? dt * 2.4 : -dt * 3), 0, 1);
      const f = cp.litT;
      cp.coreMat.emissiveIntensity = 0.12 + f * (1.05 + 0.25 * Math.sin(vt * 6 + i * 2));
      cp.flame.material.opacity = f * (0.44 + 0.1 * Math.sin(vt * 7.3 + i));
      cp.flame.scale.setScalar(0.9 + f * 0.3 + 0.08 * Math.sin(vt * 5.1 + i));
      cp.ringMat.opacity = 0.16 + f * 0.55;
      const rs = 1 + f * 0.14 * Math.sin(vt * 3.2 + i * 1.7);
      cp.ring.scale.set(rs, 1, rs);
    });
    /* pod */
    pods.forEach((pod, i) => {
      const taken = sim && sim.takenPods && sim.takenPods.has && (sim.takenPods.has(pod.id) || sim.takenPods.has(i));
      pod.group.visible = !taken;
      if (!taken) {
        pod.drop.position.y = 0.42 + Math.sin(vt * 2.8 + pod.phase) * 0.05;
        pod.drop.rotation.y = vt * 1.6 + pod.phase;
        pod.glow.material.opacity = 0.45 + 0.2 * Math.sin(vt * 4.4 + pod.phase);
      }
    });
    /* gerbang fajar */
    if (exitObj) {
      exitObj.curtain.material.opacity = 0.46 + 0.08 * Math.sin(vt * 2.2);
      exitObj.glow.material.opacity = 0.27 + 0.07 * Math.sin(vt * 1.8);
      exitObj.glow.scale.setScalar(1.9 + 0.16 * Math.sin(vt * 1.8));
    }
    /* kunang ambient */
    if (G) {
      for (let i = 0; i < FF; i++) {
        const sx = ffSeed[i * 3], sy = ffSeed[i * 3 + 1], ph = ffSeed[i * 3 + 2];
        ffPos[i * 3] = sx * G.w + Math.sin(vt * 0.35 + ph) * 0.8;
        ffPos[i * 3 + 1] = 0.5 + sy * 1.7 + Math.sin(vt * 0.9 + ph * 2.1) * 0.22;
        ffPos[i * 3 + 2] = sy * G.h + Math.cos(vt * 0.28 + ph) * 0.8;
      }
      ffGeo.attributes.position.needsUpdate = true;
    }
    particles.update(dt);

    /* kamera */
    let goalX, goalY;
    if (opts.preview && G) {
      goalX = G.w / 2; goalY = G.h / 2;
      camDistGoal = previewDistance();
      scene.fog.near = 42; scene.fog.far = 115;
    } else {
      const lookX = pos.x + vel.x * 0.34, lookY = pos.y + vel.y * 0.34;
      const dx = lookX - camTarget.x, dy = lookY - camTarget.y;
      const dead = 0.55;
      goalX = camTarget.x + (Math.abs(dx) > dead ? dx - Math.sign(dx) * dead : 0);
      goalY = camTarget.y + (Math.abs(dy) > dead ? dy - Math.sign(dy) * dead : 0);
      camDistGoal = playDistance();
      if (G) {
        // Clamp the follow target so the frame stays on the level island:
        // visible half-extents at the play distance, minus a small margin
        // of background roots. Zoom itself is unchanged.
        const aspect = Math.max(0.4, W / Math.max(1, H));
        // +0.7: perspective widens the visible span on far (north) rows
        const halfW = Math.tan(16 * Math.PI / 180) * aspect * camDistGoal + 0.7;
        const north = 0.365 * camDistGoal, south = 0.279 * camDistGoal;
        const loX = halfW - 0.4, hiX = G.w - halfW + 0.4;
        const loY = north - 0.5, hiY = G.h - south + 0.3;
        goalX = loX <= hiX ? clamp(goalX, loX, hiX) : G.w / 2;
        goalY = loY <= hiY ? clamp(goalY, loY, hiY) : G.h / 2;
      }
      scene.fog.near = 30; scene.fog.far = 75;
    }
    shotElev = null;
    if (typeof opts.shot === 'string' && opts.shot !== 'menu') {
      // Screenshot framing: low, close, lantern large in frame with the
      // hazard and the dawn gate whole — never cropped at the edge.
      if ((opts.shot === 'cover' || opts.shot === 'win') && exitPos) {
        const t = opts.shot === 'cover' ? 0.5 : 0.28;
        goalX = pos.x + (exitPos.x - pos.x) * t;
        goalY = pos.y + (exitPos.y - pos.y) * t;
        camDistGoal = opts.shot === 'cover' ? 10.6 : 9.6;
        shotElev = opts.shot === 'cover' ? 50 : 56;
      } else if (opts.shot === 'arc' && arcGates.length) {
        let best = null, bd = 1e9;
        arcGates.forEach(g => {
          const mx = (g.arc.x1 + g.arc.x2) / 2, my = (g.arc.y1 + g.arc.y2) / 2;
          const d = Math.hypot(mx - pos.x, my - pos.y);
          if (d < bd) { bd = d; best = { x: mx, y: my }; }
        });
        if (best) {
          goalX = pos.x + (best.x - pos.x) * 0.45;
          goalY = pos.y + (best.y - pos.y) * 0.45;
          camDistGoal = 8.4;
          shotElev = 48;
        }
      }
    }
    const kCam = opts.shot ? 1 : 1 - Math.exp(-dt * (opts.preview ? 2.2 : 4.6));
    camTarget.x += (goalX - camTarget.x) * kCam;
    camTarget.y += (goalY - camTarget.y) * kCam;
    camDist += (camDistGoal - camDist) * (opts.shot ? 1 : 1 - Math.exp(-dt * 2.6));
    shake = Math.max(0, shake - dt * 1.7);
    const shX = (!opts.reduceFlash && shake > 0) ? Math.sin(vt * 71) * shake * 0.14 : 0;
    const shY = (!opts.reduceFlash && shake > 0) ? Math.cos(vt * 83) * shake * 0.1 : 0;
    const elev = (shotElev || 65) * Math.PI / 180;
    camera.position.set(
      camTarget.x + shX,
      camDist * Math.sin(elev) + shY,
      camTarget.y + camDist * Math.cos(elev)
    );
    camera.lookAt(camTarget.x + shX, 0, camTarget.y - 0.35);
    sun.position.set(camTarget.x + 7, 13.5, camTarget.y + 4.5);
    sun.target.position.set(camTarget.x, 0, camTarget.y);
    renderer.render(scene, camera);
  }

  function handleEvent(ev, sim) {
    if (!ev) return;
    const type = typeof ev === 'string' ? ev : (ev.type || ev.kind || ev.name || '');
    const pos = (sim && sim.pos) || { x: camTarget.x, y: camTarget.y };
    const ex = ev.x != null ? ev.x : pos.x;
    const ey = ev.y != null ? ev.y : pos.y;
    switch (type) {
      case 'zap': case 'railzap': case 'RailZapped':
        particles.burst(ex, 0.45, ey, 42, { speed: 2.4, life: 0.5, size: 15, color: [1.0, 0.34, 0.08], gravity: -3.2 });
        particles.burst(ex, 0.45, ey, 14, { speed: 1.1, life: 0.7, size: 22, color: [1, 1, 1], gravity: 0.6 });
        shake = Math.max(shake, 0.4);
        break;
      case 'crash': case 'hardcrash': case 'HardCrash':
        particles.burst(ex, 0.5, ey, 85, { speed: 3.4, life: 0.95, size: 19, color: [1.0, 0.62, 0.2], gravity: -3.6, lift: 1.2 });
        particles.burst(ex, 0.5, ey, 30, { speed: 1.8, life: 0.6, size: 13, color: [0.62, 0.92, 1.0], gravity: -2.4 });
        shake = Math.max(shake, 1);
        break;
      case 'respawn': case 'Respawned':
        particles.burst(ex, 0.25, ey, 46, { speed: 1.15, life: 0.85, size: 16, color: [0.5, 0.95, 0.85], gravity: 1.5, up: 1.3, lift: 0.7 });
        break;
      case 'tool': case 'ToolActivated':
        particles.burst(ex, 0.5, ey, 34, { speed: 1.0, life: 0.7, size: 17, color: [1.0, 0.7, 0.28], gravity: 0.9, lift: 0.5 });
        break;
      case 'pod': case 'PodCollected':
        particles.burst(ex, 0.45, ey, 36, { speed: 1.3, life: 0.8, size: 16, color: [1.0, 0.68, 0.24], gravity: 1.1, lift: 1.0 });
        break;
      case 'checkpoint': case 'CheckpointLit': {
        let cx = ex, cy = ey;
        const idx = ev.index != null ? ev.index : ev.checkpointIndex;
        if (idx != null && checkpoints[idx]) { cx = checkpoints[idx].group.position.x; cy = checkpoints[idx].group.position.z; }
        particles.burst(cx, 0.95, cy, 58, { speed: 1.9, life: 1.05, size: 17, color: [0.55, 1.0, 0.62], gravity: -0.7, lift: 1.4 });
        particles.burst(cx, 0.95, cy, 26, { speed: 1.1, life: 0.9, size: 15, color: [1.0, 0.8, 0.35], gravity: 0.5, lift: 1.1 });
        break;
      }
      case 'finish': case 'complete': case 'LevelCompleted': case 'win':
        particles.burst(ex, 0.8, ey, 130, { speed: 3.0, life: 1.5, size: 20, color: [1.0, 0.82, 0.38], gravity: -1.8, lift: 2.4 });
        particles.burst(ex, 0.8, ey, 60, { speed: 1.7, life: 1.2, size: 16, color: [0.6, 1.0, 0.7], gravity: -1.1, lift: 1.7 });
        break;
      case 'arcwarn': case 'ArcWarning': {
        const arc = ev.arc || (ev.index != null && arcGates[ev.index] ? arcGates[ev.index].arc : null);
        if (arc) {
          particles.burst(arc.x1, 1.02, arc.y1, 12, { speed: 0.8, life: 0.45, size: 12, color: [0.62, 0.92, 1.0], gravity: -1.4 });
          particles.burst(arc.x2, 1.02, arc.y2, 12, { speed: 0.8, life: 0.45, size: 12, color: [0.62, 0.92, 1.0], gravity: -1.4 });
        }
        break;
      }
      default: break;
    }
  }

  const raycaster = new THREE.Raycaster();
  function raycastFloor(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const o = raycaster.ray.origin, d = raycaster.ray.direction;
    if (Math.abs(d.y) < 1e-6) return null;
    const t = -o.y / d.y;
    if (t < 0) return null;
    return { x: o.x + d.x * t, y: o.z + d.z * t };
  }

  function resize() {
    W = wrapEl.clientWidth || window.innerWidth || 960;
    H = wrapEl.clientHeight || window.innerHeight || 600;
    renderer.setSize(W, H, false);
    camera.aspect = W / Math.max(1, H);
    camera.updateProjectionMatrix();
  }
  function setQuality(tier) {
    quality = tier === 'low' || tier === 'med' ? tier : 'high';
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(Math.min(dpr, quality === 'high' ? 1.5 : quality === 'med' ? 1.25 : 1));
    const shadowSize = quality === 'high' ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== shadowSize) {
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    sun.castShadow = quality !== 'low';
    fireflies.visible = quality !== 'low';
    if (vegMesh) vegMesh.count = quality === 'low' ? Math.floor(vegFull * 0.45) : vegFull;
    resize();
  }
  function dispose() {
    if (levelGroup) { scene.remove(levelGroup); disposeGroup(levelGroup); levelGroup = null; }
    scene.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.map && m.map !== T.sky) m.map.dispose(); m.dispose(); });
      }
    });
    Object.values(T).forEach(t => t.dispose());
    renderer.dispose();
    if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
  }

  setQuality('high');
  resize();
  return { loadLevel, frame, resize, setQuality, raycastFloor, handleEvent, dispose,
    ageParticles: function (sec) { particles.update(sec); } };
};

})();
