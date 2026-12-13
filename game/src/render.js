'use strict';
/* THE BURROW MOUSE AND THE LIVE ROOTS — renderer Three.js (r149 global, classic script, file://).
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
  // Lantai tunnel: pasir tanah padat TERANG (kontras nilai vs dinding gelap).
  T.floor = canvasTex(512, 512, (g, w, h) => {
    const rnd = mulberry32(1337);
    g.fillStyle = '#ba8f57'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) { // bercak tanah dipadatkan kaki
      const x = rnd() * w, y = rnd() * h, r = 34 + rnd() * 96;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      const tone = ['rgba(222,186,128,', 'rgba(176,134,82,', 'rgba(203,162,102,'][(rnd() * 3) | 0];
      grad.addColorStop(0, tone + (0.25 + rnd() * 0.3) + ')');
      grad.addColorStop(1, tone + '0)');
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill();
    }
    for (let i = 0; i < 60; i++) { // bekas galian melengkung
      g.globalAlpha = 0.10 + rnd() * 0.16;
      g.strokeStyle = rnd() > 0.5 ? '#8a6538' : '#e6c891';
      g.lineWidth = 2 + rnd() * 4;
      const x = rnd() * w, y = rnd() * h, r = 16 + rnd() * 44, a = rnd() * 6.29;
      g.beginPath(); g.arc(x, y, r, a, a + 0.7 + rnd() * 1.1); g.stroke();
    }
    g.globalAlpha = 1;
    speckle(g, rnd, w, h, 1500, ['#e8cf9e', '#a87f4e', '#8a6538', '#f0dcb2'], 1, 4, 0.55);
    speckle(g, rnd, w, h, 210, ['#7d7264', '#96876f', '#5f5546'], 2, 7, 0.8); // kerikil
    speckle(g, rnd, w, h, 60, ['#6e4f2c', '#7d5c34'], 5, 15, 0.35); // gumpalan tanah
    cracks(g, rnd, w, h, 9, '#7d5a30', 0.5);
  });
  T.floor.wrapS = T.floor.wrapT = THREE.RepeatWrapping;

  // Dinding: tanah GELAP berlapis strata + batu tertanam + serat akar.
  T.wall = canvasTex(256, 256, (g, w, h) => {
    const rnd = mulberry32(4242);
    const bands = ['#2e1c0e', '#402712', '#33200f', '#4a2f16', '#281808', '#3c2712'];
    let y = 0, bi = 0;
    while (y < h) {
      const bh = 26 + rnd() * 34;
      g.fillStyle = bands[bi++ % bands.length];
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.05 + bi * 2.2) * 4 + (rnd() - 0.5) * 5);
      g.lineTo(w, y + bh + 8); g.lineTo(0, y + bh + 8); g.closePath(); g.fill();
      g.fillStyle = 'rgba(232,196,140,0.20)'; // garis terang batas strata
      g.fillRect(0, y + bh - 2, w, 2);
      y += bh;
    }
    for (let i = 0; i < 34; i++) { // batu tertanam
      const x = rnd() * w, yy = rnd() * h, r = 6 + rnd() * 17;
      g.globalAlpha = 0.75 + rnd() * 0.25;
      g.fillStyle = ['#5c5042', '#6e5f4c', '#4c4134'][(rnd() * 3) | 0];
      g.beginPath(); g.ellipse(x, yy, r, r * (0.55 + rnd() * 0.4), rnd() * 3.14, 0, 6.29); g.fill();
      g.globalAlpha = 0.35; g.fillStyle = '#c9b48e';
      g.beginPath(); g.ellipse(x - r * 0.25, yy - r * 0.3, r * 0.45, r * 0.22, -0.5, 0, 6.29); g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 26; i++) { // serat akar menembus dinding
      let x = rnd() * w, yy = -6;
      g.strokeStyle = rnd() > 0.4 ? '#1d1106' : '#5d3d1e';
      g.globalAlpha = 0.5 + rnd() * 0.5; g.lineWidth = 1.6 + rnd() * 3.2;
      g.beginPath(); g.moveTo(x, yy);
      while (yy < h + 6) { yy += 22 + rnd() * 26; x += (rnd() - 0.5) * 34; g.lineTo(x, yy); }
      g.stroke();
    }
    g.globalAlpha = 1;
    speckle(g, rnd, w, h, 800, ['#54381c', '#1d1106', '#6b4a26', '#7d5c34'], 1, 4, 0.6);
    cracks(g, rnd, w, h, 8, '#140a03', 0.7);
  });
  T.wall.wrapS = T.wall.wrapT = THREE.RepeatWrapping;

  // Kulit akar/kayu: serat vertikal coklat.
  T.bark = canvasTex(256, 256, (g, w, h) => {
    const rnd = mulberry32(777);
    g.fillStyle = '#54381e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) {
      const x = rnd() * w, lw = 2 + rnd() * 7;
      g.globalAlpha = 0.25 + rnd() * 0.5;
      g.fillStyle = ['#6e4a26', '#3c2712', '#82603a', '#2c1a0a'][(rnd() * 4) | 0];
      g.beginPath();
      let cx = x; g.moveTo(cx, -10);
      for (let y = 0; y <= h + 10; y += 32) { cx += (rnd() - 0.5) * 10; g.lineTo(cx, y); }
      g.lineTo(cx + lw, h + 10);
      for (let y = h + 10; y >= -10; y -= 32) { cx += (rnd() - 0.5) * 6; g.lineTo(cx + lw, y); }
      g.closePath(); g.fill();
    }
    g.globalAlpha = 1;
    speckle(g, rnd, w, h, 160, ['#8a6538', '#a87f4e'], 2, 8, 0.4);
  });
  T.bark.wrapS = T.bark.wrapT = THREE.RepeatWrapping;

  // Jamur bercahaya + sulur akar (alpha) — aksen teal di dunia coklat.
  T.leaf = canvasTex(128, 128, (g, w, h) => {
    const rnd = mulberry32(99);
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) { // sulur akar coklat
      let x = 8 + rnd() * (w - 16), y = h;
      g.strokeStyle = ['#4a2f16', '#5d3d1e', '#38220f'][(rnd() * 3) | 0];
      g.lineWidth = 5 + rnd() * 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y);
      const top = 34 + rnd() * 52;
      while (y > top) { y -= 14 + rnd() * 16; x += (rnd() - 0.5) * 26; g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 6; i++) { // jamur teal bercahaya
      const x = 18 + rnd() * (w - 36), baseY = h - rnd() * 14, s = 0.8 + rnd() * 1.1;
      const stemH = 30 * s, capR = 20 * s;
      g.fillStyle = '#e4d8bc';
      g.beginPath();
      g.moveTo(x - 5 * s, baseY); g.quadraticCurveTo(x - 3.6 * s, baseY - stemH, x, baseY - stemH);
      g.quadraticCurveTo(x + 3.6 * s, baseY - stemH, x + 5 * s, baseY); g.closePath(); g.fill();
      const capY = baseY - stemH;
      const grad = g.createRadialGradient(x, capY - capR * 0.5, 1, x, capY, capR * 1.25);
      grad.addColorStop(0, '#7ff2dc'); grad.addColorStop(0.55, '#1fbfa4'); grad.addColorStop(1, '#0d7a68');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, capY, capR, Math.PI, 0); g.quadraticCurveTo(x, capY + capR * 0.34, x - capR, capY); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,240,0.9)';
      for (let d = 0; d < 5; d++) {
        g.beginPath();
        g.arc(x + (rnd() - 0.5) * capR * 1.4, capY - rnd() * capR * 0.62, 1.1 + rnd() * 1.9 * s, 0, 6.29);
        g.fill();
      }
    }
    for (let i = 0; i < 4; i++) { // kecambah pucat
      const x = 10 + rnd() * (w - 20), top = 52 + rnd() * 46;
      g.strokeStyle = '#9ab86a'; g.lineWidth = 3.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + (rnd() - 0.5) * 18, (h + top) / 2, x + (rnd() - 0.5) * 26, top); g.stroke();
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
    grad.addColorStop(0, 'rgba(255,252,230,0.98)');
    grad.addColorStop(0.55, 'rgba(255,236,170,0.62)');
    grad.addColorStop(1, 'rgba(255,214,120,0.08)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 46; i++) { // celah vertikal berdenyut
      const x = rnd() * w;
      g.globalAlpha = 0.25 + rnd() * 0.6;
      g.fillRect(x, 0, 1 + rnd() * 3.5, h);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }, false);

  // Latar bawah tanah: strata tanah gelap, pijar hangat di atas (permukaan jauh).
  T.sky = canvasTex(64, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#7a5228');
    grad.addColorStop(0.3, '#4a2f16');
    grad.addColorStop(0.62, '#2e1c0e');
    grad.addColorStop(1, '#170d05');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    const rnd = mulberry32(808);
    for (let i = 0; i < 26; i++) {
      g.globalAlpha = 0.12 + rnd() * 0.2;
      g.fillStyle = rnd() > 0.5 ? '#8a6538' : '#140a03';
      g.fillRect(0, rnd() * h, w, 2 + rnd() * 7);
    }
    g.globalAlpha = 1;
  });
  // Bulu tikus: serat hangat abu-coklat terang.
  T.fur = canvasTex(256, 256, (g, w, h) => {
    const rnd = mulberry32(4711);
    g.fillStyle = '#b59a76'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * w, y = rnd() * h, len = 7 + rnd() * 15, a = Math.PI / 2 + (rnd() - 0.5) * 0.55;
      g.strokeStyle = ['#8a6f4e', '#d3ba94', '#a1845f', '#c7ab80', '#77592f'][(rnd() * 5) | 0];
      g.globalAlpha = 0.35 + rnd() * 0.5; g.lineWidth = 1 + rnd() * 1.6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    g.globalAlpha = 1;
  });
  T.fur.wrapS = T.fur.wrapT = THREE.RepeatWrapping;
  // Papan EXIT kayu.
  T.exitSign = canvasTex(512, 192, (g, w, h) => {
    const rnd = mulberry32(606);
    g.fillStyle = '#6b421c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      g.globalAlpha = 0.16 + rnd() * 0.3;
      g.strokeStyle = rnd() > 0.5 ? '#33200f' : '#6b4a26';
      g.lineWidth = 1.5 + rnd() * 3.5;
      const y = rnd() * h;
      g.beginPath(); g.moveTo(0, y);
      g.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 12, w * 0.7, y + (rnd() - 0.5) * 12, w, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.strokeStyle = '#e8cf9e'; g.lineWidth = 7; g.strokeRect(12, 12, w - 24, h - 24);
    g.fillStyle = '#fff3d0';
    g.font = 'bold 104px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.65)'; g.shadowBlur = 6; g.shadowOffsetY = 4;
    g.fillText('EXIT \u2191', w / 2, h / 2 + 4);
  });
  return T;
}

function makeMaterials(T) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    floor: std({ map: T.floor, roughness: 0.92, metalness: 0.0 }),
    earth: std({ color: 0x2a1a0e, roughness: 1 }),
    wall: std({ map: T.wall, roughness: 0.92, metalness: 0.0 }),
    slab: std({ map: T.wall, color: 0xa8825c, roughness: 0.98 }),
    moss: std({ color: 0x4a3018, roughness: 1, flatShading: true }),
    bark: std({ map: T.bark, color: 0xe0bc92, roughness: 1 }),
    barkDark: std({ color: 0x33200f, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ map: T.leaf, color: 0xffffff, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9, emissive: 0x0d5a4c, emissiveIntensity: 0.16 }),
    brass: std({ color: 0x8a5510, roughness: 0.45, metalness: 0.35, emissive: 0x2e1802, emissiveIntensity: 0.4 }),
    copper: std({ color: 0x4a2408, roughness: 0.85, metalness: 0.0, emissive: 0xff3800, emissiveIntensity: 0.75 }),
    iron: std({ map: T.bark, color: 0x8a6a48, roughness: 1 }),
    ceramic: std({ color: 0x401404, roughness: 0.65, metalness: 0.0, emissive: 0xff3800, emissiveIntensity: 0.3 }),
    railBar: std({ map: T.bark, color: 0x1f0d04, roughness: 1.0, metalness: 0.0, emissive: 0xff2a00, emissiveIntensity: 0.12 }),
    stone: std({ map: T.wall, color: 0xb59a76, roughness: 0.95 }),
    gold: std({ color: 0xe8a81e, roughness: 0.3, metalness: 0.4, emissive: 0x5c3203, emissiveIntensity: 0.7 }),
    puddle: new THREE.MeshPhongMaterial({ color: 0x3f7a86, transparent: true, opacity: 0.2, shininess: 160, specular: 0xdff4ff }),
    pebble: std({ color: 0x7d6c56, roughness: 0.9, flatShading: true }),
    mushroomCap: std({ color: 0x17a88c, emissive: 0x12c8a8, emissiveIntensity: 0.85, roughness: 0.55 }),
    mushroomStem: std({ color: 0xe0d2b2, roughness: 0.9 }),
    railGlow: new THREE.MeshBasicMaterial({ color: 0xcc1800, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    railHalo: new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }),
    glass: new THREE.MeshPhongMaterial({ color: 0xffa02e, emissive: 0xc46a06, transparent: true, opacity: 0.3, shininess: 140, specular: 0xfff2d0, side: THREE.DoubleSide, depthWrite: false }),
    sap: new THREE.MeshPhongMaterial({ color: 0x7d5a30, transparent: true, opacity: 0.32, shininess: 60, specular: 0xd8b888, depthWrite: false }),
    wing: new THREE.MeshBasicMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }),
    curtain: new THREE.MeshBasicMaterial({ map: T.curtain, color: 0xfff0c0, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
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
function buildMouse(T, M) {
  const g = new THREE.Group();          // posisi lantai (x, 0, z)
  const body = new THREE.Group();       // badan tikus, menghadap +Z
  body.scale.setScalar(1.28);           // hero besar terbaca; ring hitbox tetap r=0.22
  g.add(body);
  const fur = new THREE.MeshStandardMaterial({ map: T.fur, color: 0xf2e2c4, roughness: 0.95 });
  const furDark = new THREE.MeshStandardMaterial({ map: T.fur, color: 0xb08c5e, roughness: 0.95 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf6ead2, roughness: 0.9 });
  const pink = new THREE.MeshStandardMaterial({ color: 0xe89cae, roughness: 0.65 });
  const pinkDeep = new THREE.MeshStandardMaterial({ color: 0xd96a86, roughness: 0.55, emissive: 0x57182a, emissiveIntensity: 0.35 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0x128a7a, roughness: 0.85, emissive: 0x063f36, emissiveIntensity: 0.5 });
  const eyeMat = new THREE.MeshPhongMaterial({ color: 0x18100a, shininess: 180, specular: 0xffffff });

  // badan berlapis: rump + torso + perut krem
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.30, 20, 15), fur);
  torso.scale.set(0.80, 0.74, 1.28); torso.position.set(0, 0.31, -0.03);
  torso.castShadow = true; body.add(torso);
  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.265, 18, 13), furDark);
  rump.scale.set(0.88, 0.84, 1.0); rump.position.set(0, 0.32, -0.24);
  rump.castShadow = true; body.add(rump);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 13), cream);
  belly.scale.set(0.66, 0.54, 1.18); belly.position.set(0, 0.20, 0.03); body.add(belly);
  // jambul bulu punggung
  const tufts = [];
  for (let i = 0; i < 8; i++) {
    const z = 0.24 - i * 0.085, y = 0.52 - Math.abs(i - 2.5) * 0.018;
    tufts.push(xform(new THREE.ConeGeometry(0.045, 0.15, 7), (i % 2 ? 0.035 : -0.035), y, z, -0.55, 0, (i % 2 ? -0.3 : 0.3), 1, 1, 0.45));
  }
  body.add(new THREE.Mesh(mergeGeoms(tufts), furDark));

  // kepala: tengkorak + pipi + moncong runcing + hidung + gigi
  const head = new THREE.Group(); head.position.set(0, 0.40, 0.36); body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 15), fur);
  skull.scale.set(0.94, 0.90, 1.0); skull.castShadow = true; head.add(skull);
  [-1, 1].forEach(sd => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), cream);
    cheek.scale.set(0.8, 0.75, 1.0); cheek.position.set(sd * 0.115, -0.075, 0.10); head.add(cheek);
  });
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), cream);
  snout.scale.set(0.64, 0.56, 1.22); snout.position.set(0, -0.045, 0.175); snout.castShadow = true; head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 9), pinkDeep);
  nose.scale.set(1.15, 0.85, 0.9); nose.position.set(0, -0.005, 0.345); head.add(nose);
  const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 0.022),
    new THREE.MeshStandardMaterial({ color: 0xfffdf2, roughness: 0.35 }));
  teeth.position.set(0, -0.125, 0.29); teeth.rotation.x = 0.18; head.add(teeth);
  // mata glossy + highlight
  [-1, 1].forEach(sd => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 11), eyeMat);
    eye.position.set(sd * 0.112, 0.065, 0.145); head.add(eye);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    hi.position.set(sd * 0.098, 0.092, 0.182); head.add(hi);
    const brow = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 6), furDark);
    brow.scale.z = 0.45; brow.position.set(sd * 0.11, 0.16, 0.10);
    brow.rotation.set(-0.7, 0, sd * -0.5); head.add(brow);
  });
  // telinga besar bulat: luar bulu gelap + dalam pink
  const ears = [];
  [-1, 1].forEach(sd => {
    const ear = new THREE.Group();
    ear.position.set(sd * 0.135, 0.175, -0.03);
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), furDark);
    outer.scale.set(1.0, 1.18, 0.40); outer.position.y = 0.075; outer.castShadow = true; ear.add(outer);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 10), pink);
    inner.scale.set(1.0, 1.18, 0.22); inner.position.set(0, 0.075, 0.038); ear.add(inner);
    ear.rotation.set(-0.18, sd * 0.30, sd * -0.38);
    ear.userData.baseZ = sd * -0.38; ear.userData.side = sd;
    head.add(ear); ears.push(ear);
  });
  // kumis panjang
  const whiskers = [];
  [-1, 1].forEach(sd => {
    for (let i = 0; i < 3; i++) {
      const y0 = -0.02 - i * 0.032, spread = 0.30 + i * 0.055;
      whiskers.push(curveTube([
        [sd * 0.07, y0, 0.27], [sd * (0.07 + spread * 0.55), y0 + 0.018 - i * 0.02, 0.33],
        [sd * (0.07 + spread), y0 + 0.01 - i * 0.045, 0.30 - i * 0.05]
      ], 0.0058, 8, 4));
    }
  });
  head.add(new THREE.Mesh(mergeGeoms(whiskers),
    new THREE.MeshBasicMaterial({ color: 0xfff6e8, transparent: true, opacity: 0.85 })));

  // syal teal — penanda karakter, kontras vs hazard oranye-merah
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.078, 10, 24), scarfMat);
  scarf.position.set(0, 0.345, 0.245); scarf.rotation.x = 1.18; scarf.castShadow = true; body.add(scarf);
  const scarfTail = new THREE.Group(); scarfTail.position.set(0.17, 0.33, 0.20); body.add(scarfTail);
  const tailCloth = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 9), scarfMat);
  tailCloth.scale.set(0.72, 1.65, 0.34); tailCloth.position.y = -0.13; tailCloth.castShadow = true; scarfTail.add(tailCloth);
  const fringe = [];
  for (let i = 0; i < 4; i++) fringe.push(xform(new THREE.ConeGeometry(0.016, 0.07, 5), -0.045 + i * 0.03, -0.31, 0, Math.PI, 0, 0));
  scarfTail.add(new THREE.Mesh(mergeGeoms(fringe), scarfMat));

  // kaki: paha bulu + telapak pink berjari
  const feet = [];
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sd, fb]) => {
    const leg = new THREE.Group();
    leg.position.set(sd * (fb > 0 ? 0.155 : 0.20), 0.10, fb > 0 ? 0.24 : -0.27);
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(fb > 0 ? 0.085 : 0.125, 13, 10), furDark);
    thigh.scale.set(0.85, 1.0, 1.15); thigh.position.y = 0.05; thigh.castShadow = true; leg.add(thigh);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 9), pink);
    foot.scale.set(0.78, 0.42, fb > 0 ? 1.35 : 1.8);
    foot.position.set(0, -0.055, fb > 0 ? 0.055 : 0.045); leg.add(foot);
    const toes = [];
    for (let i = 0; i < 3; i++) {
      toes.push(xform(new THREE.SphereGeometry(0.021, 7, 5), -0.032 + i * 0.032, -0.062, (fb > 0 ? 0.145 : 0.17), 0, 0, 0, 1, 0.7, 1.5));
    }
    leg.add(new THREE.Mesh(mergeGeoms(toes), pink));
    leg.userData.baseZ = leg.position.z; leg.userData.phase = (sd * fb > 0) ? 0 : Math.PI;
    body.add(leg); feet.push(leg);
  });

  // ekor panjang melengkung, meruncing (pivot di pangkal untuk ayunan)
  const tail = new THREE.Group(); tail.position.set(0, 0.30, -0.44); body.add(tail);
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xc99a8e, roughness: 0.7 });
  const tailSegs = [
    curveTube([[0, 0, 0], [0.05, -0.07, -0.22], [0.10, -0.13, -0.42]], 0.037, 10, 7),
    curveTube([[0.10, -0.13, -0.42], [0.06, -0.17, -0.62], [-0.04, -0.18, -0.80]], 0.027, 10, 7),
    curveTube([[-0.04, -0.18, -0.80], [-0.13, -0.16, -0.96], [-0.16, -0.10, -1.08]], 0.017, 10, 6)
  ];
  const tailMesh = new THREE.Mesh(mergeGeoms(tailSegs), tailMat);
  tailMesh.castShadow = true; tail.add(tailMesh);
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 9, 7), pinkDeep);
  tailTip.position.set(-0.16, -0.09, -1.09); tail.add(tailTip);

  // halo hangat tipis + cahaya kecil (keterbacaan, bukan lentera)
  const glow = glowSprite(T, 0xffd9a0, 1.15, 0.16);
  glow.position.y = 0.42; glow.renderOrder = 8; body.add(glow);
  const light = new THREE.PointLight(0xffc98a, 0.55, 5.5, 1.9);
  light.position.y = 0.65; body.add(light);
  // lapisan lumpur (Mud Coat) saat terlindungi
  const sap = new THREE.Group(); sap.visible = false; body.add(sap);
  const mudShell = new THREE.Mesh(new THREE.SphereGeometry(0.40, 18, 13), M.sap);
  mudShell.scale.set(0.88, 0.82, 1.35); mudShell.position.set(0, 0.34, -0.02);
  mudShell.renderOrder = 9; sap.add(mudShell);
  const drips = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    drips.push(xform(new THREE.ConeGeometry(0.035, 0.16 + (i % 3) * 0.05, 7),
      Math.cos(a) * 0.31, 0.14, -0.02 + Math.sin(a) * 0.46, Math.PI, 0, 0));
  }
  const dripMesh = new THREE.Mesh(mergeGeoms(drips),
    new THREE.MeshStandardMaterial({ color: 0x6e4a26, roughness: 0.55 }));
  dripMesh.renderOrder = 9; sap.add(dripMesh);
  const sapGlow = glowSprite(T, 0xd8b888, 1.0, 0.22);
  sapGlow.position.y = 0.4; sapGlow.visible = false; body.add(sapGlow);

  // cincin hitbox persis r=0.22 + arc bahaya + bayangan kontak
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false });
  const ringGeo = new THREE.RingGeometry(0.165, 0.22, 40); ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.025; ring.renderOrder = 14; g.add(ring);
  const fillGeo = new THREE.CircleGeometry(0.165, 32); fillGeo.rotateX(-Math.PI / 2);
  const ringFill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.13, depthWrite: false, depthTest: false }));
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
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({ map: T.blob, transparent: true, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.015; blob.renderOrder = 3; g.add(blob);

  return { group: g, body, head, ears, tail, feet, scarfTail, glow, light, sap, sapGlow, ring, ringMat, outerRing, outerRingMat, dangerArc, arcMat, blob };
}

function buildCheckpoint(T, M) {
  const g = new THREE.Group();
  g.scale.setScalar(1.18);
  // gundukan tanah + tunggul akar + jamur payung teal besar
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 11), M.moss);
  mound.scale.set(1.15, 0.42, 1.15); mound.position.y = 0.02;
  mound.castShadow = true; mound.receiveShadow = true; g.add(mound);
  const stumpParts = [
    xform(new THREE.CylinderGeometry(0.11, 0.17, 0.55, 10), 0, 0.32, 0),
    curveTube([[0.05, 0.12, 0.05], [0.3, 0.04, 0.22], [0.48, 0.0, 0.34]], 0.05, 8, 6),
    curveTube([[-0.05, 0.12, -0.04], [-0.3, 0.04, -0.18], [-0.46, 0.0, -0.28]], 0.045, 8, 6),
    curveTube([[0.02, 0.14, -0.06], [0.16, 0.05, -0.34], [0.24, 0.0, -0.5]], 0.04, 8, 6)
  ];
  const stump = new THREE.Mesh(mergeGeoms(stumpParts), M.bark);
  stump.castShadow = true; g.add(stump);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.115, 0.42, 11), M.mushroomStem);
  stem.position.y = 0.78; stem.castShadow = true; g.add(stem);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 11, 0, Math.PI * 2, 0, Math.PI / 2), M.mushroomCap);
  cap.scale.y = 0.72; cap.position.y = 0.97; cap.castShadow = true; g.add(cap);
  const spots = [];
  const rnd = mulberry32(2718);
  for (let i = 0; i < 7; i++) {
    const a = rnd() * 6.28, rr = 0.08 + rnd() * 0.2;
    spots.push(xform(new THREE.SphereGeometry(0.035 + rnd() * 0.03, 8, 6),
      Math.cos(a) * rr, 0.97 + Math.sqrt(Math.max(0, 0.34 * 0.34 - rr * rr)) * 0.72 + 0.012, Math.sin(a) * rr, 0, 0, 0, 1, 0.45, 1));
  }
  g.add(new THREE.Mesh(mergeGeoms(spots), new THREE.MeshBasicMaterial({ color: 0xeafff6 })));
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x9a8a6a, emissive: 0x12c8a8, emissiveIntensity: 0.12, roughness: 0.5 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 11), coreMat);
  core.scale.y = 1.25; core.position.y = 0.72; g.add(core);
  const flame = glowSprite(T, 0x4fe8cc, 1.05, 0.0);
  flame.position.y = 0.82; flame.renderOrder = 9; flame.material.depthTest = false; g.add(flame);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x2fe8c8, transparent: true, opacity: 0.16, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(0.44, 0.53, 36); ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.025; ring.renderOrder = 4; g.add(ring);
  return { group: g, coreMat, flame, ringMat, ring, lit: false, litT: 0 };
}

function buildPod(T, M) {
  const g = new THREE.Group();
  g.scale.setScalar(1.2);
  // sarang akar
  const nestParts = [xform(new THREE.TorusGeometry(0.27, 0.055, 8, 22), 0, 0.10, 0, Math.PI / 2, 0, 0)];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.3, ca = Math.cos(a), sa = Math.sin(a);
    nestParts.push(curveTube([
      [ca * 0.34, 0.0, sa * 0.34], [ca * 0.30, 0.22, sa * 0.30], [ca * 0.16, 0.36, sa * 0.16]
    ], 0.028, 9, 5));
  }
  const nest = new THREE.Mesh(mergeGeoms(nestParts), M.bark);
  nest.castShadow = true; g.add(nest);
  // irisan keju emas berlubang (charge Mud Coat)
  const drop = new THREE.Group(); drop.position.y = 0.44; g.add(drop);
  const cheeseMat = new THREE.MeshStandardMaterial({ color: 0xf2b63c, emissive: 0x8a5203, emissiveIntensity: 0.55, roughness: 0.5 });
  const wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.17, 20, 1, false, 0, 1.05), cheeseMat);
  wedge.rotation.z = Math.PI / 2; wedge.rotation.y = 0.5; wedge.castShadow = true; drop.add(wedge);
  const holeMat = new THREE.MeshStandardMaterial({ color: 0xc9822a, roughness: 0.7 });
  const holes = [];
  [[0.10, 0.05, 0.10], [-0.06, -0.09, 0.13], [0.02, 0.13, -0.08], [-0.13, 0.02, -0.05]].forEach(p => {
    holes.push(xform(new THREE.SphereGeometry(0.045, 9, 7), p[0], p[1], p[2]));
  });
  drop.add(new THREE.Mesh(mergeGeoms(holes), holeMat));
  const glow = glowSprite(T, 0xffc46b, 0.85, 0.42);
  glow.position.y = 0.46; glow.renderOrder = 8; g.add(glow);
  return { group: g, drop, glow };
}

function buildExit(T, M) {
  const g = new THREE.Group();
  g.scale.setScalar(1.12);
  // lengkung akar besar mengelilingi lubang cahaya permukaan
  const archParts = [
    xform(new THREE.TorusGeometry(1.28, 0.17, 10, 28, Math.PI), 0, 0.1, 0),
    curveTube([[-1.18, 0.55, 0], [-1.48, 0.1, 0.28], [-1.74, -0.05, 0.58]], 0.12, 10, 7),
    curveTube([[1.18, 0.55, 0], [1.52, 0.05, 0.22], [1.82, -0.05, 0.52]], 0.12, 10, 7),
    curveTube([[-0.8, 1.05, 0], [-1.28, 1.38, -0.2], [-1.84, 1.54, -0.5]], 0.075, 10, 6),
    curveTube([[0.85, 1.02, 0], [1.34, 1.34, -0.25], [1.9, 1.46, -0.55]], 0.075, 10, 6),
    curveTube([[0, 1.36, 0], [0.16, 1.8, -0.3], [0.44, 2.2, -0.7]], 0.065, 10, 6),
    curveTube([[-0.45, 1.24, 0.05], [-0.7, 1.62, -0.25], [-1.05, 1.9, -0.6]], 0.05, 10, 6)
  ];
  const arch = new THREE.Mesh(mergeGeoms(archParts), M.bark);
  arch.castShadow = true; g.add(arch);
  // gumpalan tanah + rumput permukaan di bibir lubang
  const clumps = [];
  const rnd = mulberry32(314);
  for (let i = 0; i < 9; i++) {
    const a = 0.25 + (i / 8) * (Math.PI - 0.5);
    clumps.push(xform(new THREE.SphereGeometry(0.16 + rnd() * 0.12, 9, 7),
      Math.cos(a) * 1.2, 0.1 + Math.sin(a) * 1.2 + 0.1, (rnd() - 0.5) * 0.16, 0, rnd() * 3, 0, 1.25, 0.55, 1));
  }
  const clumpMesh = new THREE.Mesh(mergeGeoms(clumps), M.moss);
  clumpMesh.castShadow = true; g.add(clumpMesh);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x5da344, roughness: 0.9, flatShading: true });
  const blades = [];
  for (let i = 0; i < 42; i++) {
    const a = 0.3 + rnd() * (Math.PI - 0.6);
    const bx = Math.cos(a) * 1.24, by = 0.16 + Math.sin(a) * 1.24;
    blades.push(xform(new THREE.ConeGeometry(0.035, 0.34 + rnd() * 0.3, 5),
      bx, by + 0.14, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.9, 1, 1, 0.4));
  }
  g.add(new THREE.Mesh(mergeGeoms(blades), grassMat));
  // tirai cahaya siang + pijar
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.55), M.curtain);
  curtain.position.set(0, 0.8, 0.18); curtain.renderOrder = 7; g.add(curtain);
  const glow = glowSprite(T, 0xffe9b0, 2.1, 0.45);
  glow.position.set(0, 1.05, 0.3); glow.renderOrder = 7; g.add(glow);
  const light = new THREE.PointLight(0xffdf9a, 1.1, 8.5, 1.5);
  light.position.set(0, 1.25, 0.45); g.add(light);
  // papan EXIT tergantung di lengkung, menghadap kamera
  const sign = new THREE.Group(); sign.position.set(0, 1.62, 0.42); sign.rotation.x = -0.10; g.add(sign);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.44, 0.055),
    new THREE.MeshStandardMaterial({ map: T.exitSign, emissiveMap: T.exitSign, emissive: 0xbb8844, emissiveIntensity: 0.55, roughness: 0.9 }));
  plank.castShadow = true; sign.add(plank);
  const ropes = [
    tubeBetween(-0.42, 0.2, 0, -0.55, 0.52, -0.28, 0.016, 5),
    tubeBetween(0.42, 0.2, 0, 0.55, 0.52, -0.28, 0.016, 5)
  ];
  sign.add(new THREE.Mesh(mergeGeoms(ropes), M.barkDark));
  // keju besar hadiah di kaki lubang + tangga tanah + cincin emas
  const cheeseMat = new THREE.MeshStandardMaterial({ color: 0xf2b63c, emissive: 0x8a5203, emissiveIntensity: 0.5, roughness: 0.5 });
  const cheese = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 22, 1, false, 0, 1.05), cheeseMat);
  cheese.rotation.set(0, 0.7, Math.PI / 2); cheese.position.set(0.92, 0.30, 0.62);
  cheese.castShadow = true; g.add(cheese);
  const holeMat = new THREE.MeshStandardMaterial({ color: 0xc9822a, roughness: 0.7 });
  const holes = [];
  [[0.82, 0.42, 0.78], [1.02, 0.2, 0.72], [0.95, 0.5, 0.5]].forEach(p => {
    holes.push(xform(new THREE.SphereGeometry(0.06, 9, 7), p[0], p[1], p[2]));
  });
  g.add(new THREE.Mesh(mergeGeoms(holes), holeMat));
  const steps = new THREE.Mesh(mergeGeoms([
    xform(new THREE.BoxGeometry(2.3, 0.12, 0.85), 0, 0.06, 0.42, 0, 0.03, 0),
    xform(new THREE.BoxGeometry(1.9, 0.12, 0.65), 0, 0.17, 0.16, 0, -0.02, 0)
  ]), M.stone);
  steps.receiveShadow = true; steps.castShadow = true; g.add(steps);
  const ringGeo = new THREE.RingGeometry(0.72, 0.84, 44); ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.85, depthWrite: false }));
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
  const termMat = new THREE.MeshStandardMaterial({ color: 0x8a3a10, emissive: 0xff4400, emissiveIntensity: 0.35, roughness: 0.7 });
  g.add(new THREE.Mesh(mergeGeoms(terminals), termMat));
  const glows = [[arc.x1, arc.y1], [arc.x2, arc.y2]].map(p => {
    const s = glowSprite(T, 0xff7a26, 0.6, 0.12);
    s.position.set(p[0], 1.02, p[1]); s.renderOrder = 8; g.add(s);
    return s;
  });
  // garis busur jagged (posisi diupdate per frame saat 'on')
  const SEG = 22;
  const linePos = new Float32Array(SEG * 2 * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const line = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({
    color: 0xff8a30, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  line.frustumCulled = false; line.renderOrder = 12; line.visible = false; g.add(line);
  // titik pijar sepanjang busur (garis 1px terlalu tipis di 768px)
  const dotPos = new Float32Array((SEG + 1) * 3);
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3));
  const dots = new THREE.Points(dotGeo, new THREE.PointsMaterial({
    map: T.glow, color: 0xff6a1e, size: 0.44, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  }));
  dots.frustumCulled = false; dots.renderOrder = 12; dots.visible = false; g.add(dots);
  return { group: g, arc, termMat, glows, line, linePos, dots, dotPos, seg: SEG, phase: 'off' };
}


/* ---------------- NPC ambient penghuni burrow (visual saja) ----------------
   Cacing, kumbang, semut, jamur hidup, tikus kecil, mole, siput, kristal.
   Ditaruh di atas dinding / tepi tunnel — tidak pernah di tengah jalur,
   tidak interaktif, tidak menyentuh sim. */
const npcMats = {};
function npcMat(key, color, opt) {
  if (!npcMats[key]) npcMats[key] = new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.85 }, opt || {}));
  return npcMats[key];
}
function buildWorm(rnd) {
  const g = new THREE.Group();
  const mat = npcMat('worm', 0xc98a7a, { roughness: 0.55 });
  const mat2 = npcMat('wormBand', 0xa86a5c, { roughness: 0.55 });
  const segs = [];
  let x = 0, y = 0;
  for (let i = 0; i < 6; i++) {
    const r = 0.085 - i * 0.009;
    const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), i % 2 ? mat2 : mat);
    seg.scale.set(1, 0.92, 1.25);
    x += Math.sin(i * 0.85) * 0.045; y += 0.085;
    seg.position.set(x, y, 0); seg.castShadow = true;
    g.add(seg); segs.push(seg);
  }
  const head = segs[5];
  [-1, 1].forEach(sd => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), npcMat('eye', 0x18100a, { roughness: 0.3 }));
    eye.position.set(sd * 0.038, 0.035, 0.062); head.add(eye);
  });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), npcMat('soil', 0x4a3018, { flatShading: true }));
  mound.scale.set(1.25, 0.42, 1.25); mound.position.y = 0.0; g.add(mound);
  g.userData = { kind: 'worm', segs: segs, phase: rnd() * 6.28 };
  return g;
}
function buildBeetle(rnd) {
  const g = new THREE.Group();
  const tealRoll = rnd() > 0.5; rnd(); // satu roll: key+warna konsisten
  const shellMat = npcMat(tealRoll ? 'beetleTeal' : 'beetlePlum',
    tealRoll ? 0x0e4f45 : 0x5c2e4e, { roughness: 0.32, metalness: 0.25 });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), shellMat);
  shell.scale.set(0.92, 0.62, 1.25); shell.position.y = 0.11; shell.castShadow = true; g.add(shell);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.02, 0.34), npcMat('soil', 0x4a3018));
  stripe.position.y = 0.205; g.add(stripe);
  const spots = [];
  for (let i = 0; i < 6; i++) {
    spots.push(xform(new THREE.SphereGeometry(0.026, 8, 6),
      (i % 2 ? 0.075 : -0.075), 0.185 - (i >> 1) * 0.02, -0.11 + (i >> 1) * 0.11, 0, 0, 0, 1, 0.5, 1));
  }
  g.add(new THREE.Mesh(mergeGeoms(spots), npcMat('cream', 0xf6ead2)));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 9), npcMat('dark', 0x2c1c10, { roughness: 0.5 }));
  head.scale.set(1, 0.8, 0.9); head.position.set(0, 0.09, 0.21); g.add(head);
  const legs = [];
  [-1, 1].forEach(sd => {
    for (let i = 0; i < 3; i++) {
      legs.push(tubeBetween(sd * 0.1, 0.08, 0.12 - i * 0.12, sd * 0.24, 0.0, 0.17 - i * 0.14, 0.016, 5));
    }
    legs.push(curveTube([[sd * 0.04, 0.14, 0.26], [sd * 0.11, 0.24, 0.34], [sd * 0.16, 0.22, 0.42]], 0.011, 7, 4));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), npcMat('glowAmber', 0xffb03a, { emissive: 0xff8f14, emissiveIntensity: 0.9 }));
    tip.position.set(sd * 0.16, 0.22, 0.43); g.add(tip);
  });
  const legMesh = new THREE.Mesh(mergeGeoms(legs), npcMat('dark', 0x2c1c10));
  g.add(legMesh);
  g.userData = { kind: 'beetle', phase: rnd() * 6.28, legMesh: legMesh };
  return g;
}
function buildAnt() {
  const parts = [
    xform(new THREE.SphereGeometry(0.052, 10, 8), 0, 0.055, -0.085, 0, 0, 0, 0.9, 0.85, 1.3),
    xform(new THREE.SphereGeometry(0.036, 9, 7), 0, 0.06, 0.0),
    xform(new THREE.SphereGeometry(0.042, 10, 8), 0, 0.065, 0.075)
  ];
  [-1, 1].forEach(sd => {
    for (let i = 0; i < 3; i++) {
      parts.push(tubeBetween(sd * 0.03, 0.05, 0.04 - i * 0.045, sd * 0.105, 0.0, 0.07 - i * 0.06, 0.008, 4));
    }
    parts.push(curveTube([[sd * 0.02, 0.09, 0.1], [sd * 0.06, 0.15, 0.15], [sd * 0.09, 0.13, 0.2]], 0.006, 6, 4));
  });
  // remah keju yang dibawa sebagian semut
  const g = new THREE.Group();
  g.add(new THREE.Mesh(mergeGeoms(parts), npcMat('ant', 0x4a2410, { roughness: 0.55 })));
  return g;
}
function buildShroomFolk(rnd) {
  const g = new THREE.Group();
  const capColors = [[0x17a88c, 0x12c8a8], [0x7a4a9a, 0x9a5cc8], [0xc85a3a, 0xe87a4a]];
  const cc = capColors[(rnd() * 3) | 0];
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.13, 0.34, 12), npcMat('cream', 0xf6ead2));
  stem.position.y = 0.17; stem.castShadow = true; g.add(stem);
  const capMat = new THREE.MeshStandardMaterial({ color: cc[0], emissive: cc[1], emissiveIntensity: 0.5, roughness: 0.55 });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 17, 11, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
  cap.scale.y = 0.78; cap.position.y = 0.34; cap.castShadow = true; g.add(cap);
  const spots = [];
  for (let i = 0; i < 6; i++) {
    const a = rnd() * 6.28, rr = 0.05 + rnd() * 0.15;
    spots.push(xform(new THREE.SphereGeometry(0.03 + rnd() * 0.025, 8, 6),
      Math.cos(a) * rr, 0.34 + Math.sqrt(Math.max(0, 0.0576 - rr * rr)) * 0.78 + 0.01, Math.sin(a) * rr, 0, 0, 0, 1, 0.45, 1));
  }
  g.add(new THREE.Mesh(mergeGeoms(spots), npcMat('white', 0xfffdf2)));
  [-1, 1].forEach(sd => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 9, 7), npcMat('eye', 0x18100a, { roughness: 0.3 }));
    eye.position.set(sd * 0.045, 0.21, 0.095); g.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), npcMat('pink', 0xe89cae));
    cheek.scale.set(1, 0.7, 0.5); cheek.position.set(sd * 0.085, 0.155, 0.085); g.add(cheek);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.17, 7), npcMat('cream', 0xf6ead2));
    arm.position.set(sd * 0.13, 0.17, 0.02); arm.rotation.z = sd * 0.85; g.add(arm);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 9, 7), npcMat('cream', 0xf6ead2));
    foot.scale.set(1, 0.45, 1.4); foot.position.set(sd * 0.07, 0.025, 0.05); g.add(foot);
  });
  g.userData = { kind: 'shroom', cap: cap, capMat: capMat, phase: rnd() * 6.28 };
  return g;
}
function buildMiniMouse(T, rnd) {
  const g = new THREE.Group();
  const furs = [0x9a8a76, 0xcbb694, 0x8a6f52, 0xb8a888];
  const fur = new THREE.MeshStandardMaterial({ map: T.fur, color: furs[(rnd() * 4) | 0], roughness: 0.95 });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.30, 14, 10), npcMat('soil', 0x4a3018, { flatShading: true }));
  mound.scale.set(1.2, 0.45, 1.2); mound.position.y = 0.0; mound.castShadow = true; g.add(mound);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.17, 18), new THREE.MeshBasicMaterial({ color: 0x140a03 }));
  hole.rotation.x = -Math.PI / 2; hole.position.y = 0.115; g.add(hole);
  const peek = new THREE.Group(); peek.position.y = 0.06; g.add(peek);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.20, 16, 12), fur);
  torso.scale.set(0.85, 0.95, 1.0); torso.position.y = 0.16; torso.castShadow = true; peek.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), fur);
  head.position.set(0, 0.38, 0.07); head.castShadow = true; peek.add(head);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.10, 13, 10), npcMat('cream', 0xf6ead2));
  snout.scale.set(0.66, 0.58, 1.2); snout.position.set(0, 0.345, 0.20); peek.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), npcMat('pinkDeep', 0xd96a86, { roughness: 0.55 }));
  nose.position.set(0, 0.375, 0.315); peek.add(nose);
  [-1, 1].forEach(sd => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.088, 13, 10), fur);
    ear.scale.set(1, 1.15, 0.42); ear.position.set(sd * 0.10, 0.53, 0.03);
    ear.rotation.z = sd * -0.35; peek.add(ear);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.058, 11, 8), npcMat('pink', 0xe89cae));
    inner.scale.set(1, 1.15, 0.25); inner.position.set(sd * 0.10, 0.53, 0.065);
    inner.rotation.z = sd * -0.35; peek.add(inner);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 11, 9), npcMat('eye', 0x18100a, { roughness: 0.25 }));
    eye.position.set(sd * 0.082, 0.425, 0.175); peek.add(eye);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), npcMat('pink', 0xe89cae));
    paw.scale.set(0.8, 0.5, 1.3); paw.position.set(sd * 0.13, 0.045, 0.17); peek.add(paw);
  });
  const tail = new THREE.Mesh(curveTube([[0.08, 0.05, -0.16], [0.24, 0.03, -0.34], [0.38, 0.06, -0.44]], 0.022, 9, 6),
    npcMat('tailPink', 0xc99a8e, { roughness: 0.7 }));
  peek.add(tail);
  g.userData = { kind: 'mini', peek: peek, phase: rnd() * 6.28 };
  return g;
}
function buildMole(rnd) {
  const g = new THREE.Group();
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), npcMat('soil', 0x4a3018, { flatShading: true }));
  mound.scale.set(1.25, 0.5, 1.25); mound.castShadow = true; g.add(mound);
  const bodyG = new THREE.Group(); bodyG.position.y = 0.08; g.add(bodyG);
  const velvet = npcMat('mole', 0x3c3230, { roughness: 1 });
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), velvet);
  torso.scale.set(0.95, 1.0, 1.05); torso.position.y = 0.20; torso.castShadow = true; bodyG.add(torso);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 12), npcMat('pink', 0xe89cae));
  snout.rotation.x = Math.PI / 2 - 0.35; snout.position.set(0, 0.30, 0.27); bodyG.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), npcMat('pinkDeep', 0xd96a86));
  nose.scale.set(1.25, 0.8, 0.8); nose.position.set(0, 0.345, 0.38); bodyG.add(nose);
  [-1, 1].forEach(sd => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), npcMat('eye', 0x18100a));
    eye.position.set(sd * 0.09, 0.40, 0.19); bodyG.add(eye);
    const clawBase = new THREE.Mesh(new THREE.SphereGeometry(0.10, 11, 8), npcMat('pink', 0xe89cae));
    clawBase.scale.set(1.15, 0.55, 1.25); clawBase.position.set(sd * 0.24, 0.06, 0.16);
    clawBase.rotation.y = sd * 0.5; bodyG.add(clawBase);
    const claws = [];
    for (let i = 0; i < 4; i++) {
      claws.push(xform(new THREE.ConeGeometry(0.02, 0.13, 6),
        sd * (0.24 + (i - 1.5) * 0.035), 0.045, 0.30, Math.PI / 2 + 0.3, 0, sd * (i - 1.5) * 0.22));
    }
    bodyG.add(new THREE.Mesh(mergeGeoms(claws), npcMat('cream', 0xf6ead2)));
  });
  g.userData = { kind: 'mole', bodyG: bodyG, phase: rnd() * 6.28 };
  return g;
}
function buildSnail(rnd) {
  const g = new THREE.Group();
  const bodyMat = npcMat('snailBody', 0xb8c49a, { roughness: 0.6 });
  const foot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), bodyMat);
  foot.scale.set(0.75, 0.42, 1.6); foot.position.y = 0.07; foot.castShadow = true; g.add(foot);
  const shellMat = npcMat(rnd() > 0.5 ? 'shellAmber' : 'shellRose',
    rnd() > 0.5 ? 0xc9822a : 0xb85a6e, { roughness: 0.45 });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), shellMat);
  shell.scale.set(0.62, 1.05, 1.05); shell.position.set(0, 0.24, -0.07); shell.castShadow = true; g.add(shell);
  const spiral = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.032, 8, 20), npcMat('cream', 0xf6ead2));
  spiral.rotation.y = Math.PI / 2; spiral.position.set(0.085, 0.24, -0.07); g.add(spiral);
  const spiral2 = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.026, 8, 16), shellMat);
  spiral2.rotation.y = Math.PI / 2; spiral2.position.set(0.095, 0.24, -0.07); g.add(spiral2);
  const stalks = [];
  [-1, 1].forEach(sd => {
    stalks.push(curveTube([[sd * 0.045, 0.13, 0.22], [sd * 0.07, 0.30, 0.28], [sd * 0.085, 0.40, 0.30]], 0.016, 8, 5));
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), npcMat('eye', 0x18100a, { roughness: 0.25 }));
    eye.position.set(sd * 0.085, 0.42, 0.30); g.add(eye);
  });
  g.add(new THREE.Mesh(mergeGeoms(stalks), bodyMat));
  g.userData = { kind: 'snail', phase: rnd() * 6.28 };
  return g;
}
function buildCrystal(rnd) {
  const g = new THREE.Group();
  const teal = rnd() > 0.45;
  const mat = new THREE.MeshStandardMaterial({
    color: teal ? 0x0d8a74 : 0x6a3cb0, emissive: teal ? 0x0da88c : 0x6a2cb0,
    emissiveIntensity: 0.7, roughness: 0.25, flatShading: true
  });
  const shards = [];
  const n = 3 + ((rnd() * 3) | 0);
  for (let i = 0; i < n; i++) {
    const hgt = 0.22 + rnd() * 0.42;
    shards.push(xform(new THREE.ConeGeometry(0.055 + rnd() * 0.05, hgt, 6),
      (rnd() - 0.5) * 0.3, hgt / 2, (rnd() - 0.5) * 0.3,
      (rnd() - 0.5) * 0.65, rnd() * 3, (rnd() - 0.5) * 0.65));
  }
  const mesh = new THREE.Mesh(mergeGeoms(shards), mat);
  mesh.castShadow = true; g.add(mesh);
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.20, 11, 8), npcMat('soil', 0x4a3018, { flatShading: true }));
  base.scale.set(1.2, 0.4, 1.2); g.add(base);
  g.userData = { kind: 'crystal', mat: mat, phase: rnd() * 6.28 };
  return g;
}

/* ---------------- renderer utama ---------------- */
LA.createRenderer = function (wrapEl) {
  const T = makeTextures();
  const M = makeMaterials(T);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  wrapEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = T.sky;
  scene.fog = new THREE.Fog(0x2a1a0c, 30, 75);
  const camera = new THREE.PerspectiveCamera(32, 1.6, 0.1, 140);

  const hemi = new THREE.HemisphereLight(0xffe2bb, 0x40260f, 0.82);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd9a0, 1.22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -11; sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11; sun.shadow.camera.bottom = -11;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 45;
  sun.shadow.bias = -0.0006;
  scene.add(sun); scene.add(sun.target);
  const arcLight = new THREE.PointLight(0xff6a1e, 0, 6, 1.8);
  scene.add(arcLight);

  const particles = makeParticles(T);
  scene.add(particles.points);
  const mouse = buildMouse(T, M);
  scene.add(mouse.group);

  // debu/spora ambient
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
    map: T.glow, color: 0xffd9a0, size: 0.06, transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  }));
  fireflies.frustumCulled = false; fireflies.renderOrder = 10;
  scene.add(fireflies);

  let levelGroup = null, parsed = null, G = null;
  let checkpoints = [], pods = [], arcGates = [], rails = [], npcs = [];
  let exitObj = null, vegMesh = null, vegFull = 0;
  let quality = 'high';
  let vt = 0;                    // waktu visual
  let camTarget = { x: 6, y: 6 };
  let camDist = 15, camDistGoal = 15;
  let exitPos = null, shotElev = null;
  let shake = 0, trailAcc = 0, sparkAcc = 0;
  let prevVel = { x: 0, y: 0 }, mouseYaw = 0;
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
    checkpoints = []; pods = []; arcGates = []; npcs = [];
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
      if (r2 > 0.86) col.setHSL(0.07, 0.42, 0.62 + r1 * 0.2); // sesekali tanah kemerahan
      else col.setHSL(0.075 + r2 * 0.02, 0.34 + r1 * 0.14, 0.52 + r2 * 0.26);
      wallsMesh.setColorAt(i, col);
      _e.set((r1 - 0.5) * 0.07, (r2 - 0.5) * 0.09, (r2 - 0.5) * 0.07); _q.setFromEuler(_e);
      _m4.compose(_v.set(x + 0.5, ht + 0.03, y + 0.5), _q, _s.set(1, 1, 1));
      slabsMesh.setMatrixAt(i, _m4);
      col.setHSL(0.08 + r1 * 0.02, 0.36 + r2 * 0.12, 0.58 + r1 * 0.22);
      slabsMesh.setColorAt(i, col);
      if (r1 > 0.7) {
        _e.set(0, r2 * 6.28, 0); _q.setFromEuler(_e);
        _m4.compose(_v.set(x + 0.5 + (r2 - 0.5) * 0.46, ht + 0.05, y + 0.5 + (r1 - 0.5) * 0.46), _q,
          _s.set(0.26 + r2 * 0.3, 0.17 + r1 * 0.14, 0.26 + r1 * 0.3));
        mossMesh.setMatrixAt(mossCount, _m4);
        col.setHSL(0.075 + r2 * 0.02, 0.45, 0.4 + r1 * 0.22);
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
      if (hash2(x + 80, y + 3) > 0.56) vegSpots.push([x + 0.5 + (hash2(x, y + 1) - 0.5) * 0.55, wallHeight(x, y) + 0.06, y + 0.5 + (hash2(x + 1, y) - 0.5) * 0.55, 0.44 + hash2(x + 2, y) * 0.38]);
    });
    floorTiles.forEach(([x, y]) => {
      const nearWall = G.isWall(x + 1, y) || G.isWall(x - 1, y) || G.isWall(x, y + 1) || G.isWall(x, y - 1);
      if (nearWall && hash2(x + 13, y + 29) > 0.68) {
        vegSpots.push([x + 0.16 + hash2(x, y) * 0.68, 0, y + 0.16 + hash2(y, x) * 0.68, 0.4 + hash2(x + 4, y) * 0.36]);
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
      (G.isWall(x + 1, y) || G.isWall(x - 1, y) || G.isWall(x, y + 1) || G.isWall(x, y - 1)) && hash2(x + 51, y + 17) > 0.7);
    if (mushSpots.length) {
      const caps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.105, 11, 7, 0, Math.PI * 2, 0, Math.PI / 2), M.mushroomCap, mushSpots.length * 3);
      const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.055, 0.2, 7), M.mushroomStem, mushSpots.length * 3);
      let mi = 0;
      mushSpots.forEach(([x, y]) => {
        for (let k = 0; k < 3; k++) {
          const px = x + 0.2 + hash2(x * 3 + k, y) * 0.6, pz = y + 0.2 + hash2(x, y * 3 + k) * 0.6;
          const s = 0.7 + hash2(x + k, y + k) * 0.75;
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
      const peb = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.125, 0), M.pebble, pebbleSpots.length);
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

    /* akar berarus: dua akar berduri +-0.13 dari segmen collision persis,
       inti oranye-merah menyala di tengah — hazard tak mungkin tertukar hero */
    if (rails.length) {
      const bars = [], posts = [], bulbs = [], glows = [], halos = [], thorns = [], floorGlows = [];
      rails.forEach((r, ri) => {
        const dx = r.x2 - r.x1, dy = r.y2 - r.y1;
        const len = Math.hypot(dx, dy) || 0.0001;
        const nx = -dy / len, ny = dx / len;
        const wob = mulberry32(9000 + ri * 137);
        [-0.16, 0.16].forEach(off => {
          const pts = [];
          const nSeg = Math.max(3, Math.round(len * 1.6));
          for (let i = 0; i <= nSeg; i++) {
            const t = i / nSeg;
            const jig = (i === 0 || i === nSeg) ? 0 : (wob() - 0.5) * 0.11;
            pts.push([
              r.x1 + dx * t + nx * (off + jig),
              0.17 + Math.sin(t * Math.PI) * 0.035 + (i === 0 || i === nSeg ? 0 : (wob() - 0.5) * 0.05),
              r.y1 + dy * t + ny * (off + jig)
            ]);
          }
          bars.push(curveTube(pts, 0.068, nSeg * 3, 8));
          // duri besar oranye-merah sepanjang akar: hazard terbaca akar
          // berduri berbahaya, bukan blok kuning mirip keju/mahkota
          const nThorn = Math.max(3, Math.round(len * 2.8));
          for (let i = 0; i < nThorn; i++) {
            const t = (i + 0.5) / nThorn;
            const px = r.x1 + dx * t + nx * off, py = r.y1 + dy * t + ny * off;
            const th = 0.30 + wob() * 0.16;
            thorns.push(xform(new THREE.ConeGeometry(0.055, th, 7),
              px + nx * Math.sign(off) * 0.07, 0.17 + th / 2, py + ny * Math.sign(off) * 0.07,
              ny * Math.sign(off) * (0.8 + wob() * 0.35), 0, -nx * Math.sign(off) * (0.8 + wob() * 0.35)));
          }
        });
        glows.push(tubeBetween(r.x1, 0.20, r.y1, r.x2, 0.20, r.y2, 0.018, 8));
        halos.push(tubeBetween(r.x1, 0.19, r.y1, r.x2, 0.19, r.y2, 0.065, 8));
        // pijar merah di lantai bawah akar
        const strip = new THREE.PlaneGeometry(len, 0.5);
        strip.rotateX(-Math.PI / 2);
        floorGlows.push(xform(strip, (r.x1 + r.x2) / 2, 0.018, (r.y1 + r.y2) / 2, 0, -Math.atan2(dy, dx), 0));
        const nPost = Math.max(2, Math.round(len) + 1);
        for (let i = 0; i < nPost; i++) {
          const t = nPost === 1 ? 0 : i / (nPost - 1);
          const px = r.x1 + dx * t, py = r.y1 + dy * t;
          posts.push(curveTube([[px, -0.05, py], [px + nx * 0.06, 0.12, py + ny * 0.06], [px, 0.24, py]], 0.055, 7, 7));
          [-0.16, 0.16].forEach(off => {
            bulbs.push(xform(new THREE.SphereGeometry(0.062, 12, 9), px + nx * off, 0.17, py + ny * off, 0, 0, 0, 1, 0.9, 1));
          });
        }
      });
      const barMesh = new THREE.Mesh(mergeGeoms(bars), M.railBar);
      barMesh.castShadow = true;
      levelGroup.add(barMesh);
      levelGroup.add(new THREE.Mesh(mergeGeoms(posts), M.bark));
      levelGroup.add(new THREE.Mesh(mergeGeoms(bulbs), M.ceramic));
      const thornMesh = new THREE.Mesh(mergeGeoms(thorns),
        new THREE.MeshStandardMaterial({ color: 0x381002, emissive: 0xe62e00, emissiveIntensity: 0.35, roughness: 0.7 }));
      thornMesh.castShadow = true;
      levelGroup.add(thornMesh);
      const glowMesh = new THREE.Mesh(mergeGeoms(glows), M.railGlow);
      glowMesh.renderOrder = 6;
      levelGroup.add(glowMesh);
      const haloMesh = new THREE.Mesh(mergeGeoms(halos), M.railHalo);
      haloMesh.renderOrder = 5;
      levelGroup.add(haloMesh);
      const floorGlowMesh = new THREE.Mesh(mergeGeoms(floorGlows),
        new THREE.MeshBasicMaterial({ color: 0x3a0d02, transparent: true, opacity: 0.28, depthWrite: false }));
      floorGlowMesh.renderOrder = 3;
      levelGroup.add(floorGlowMesh);
    }

    /* populasi NPC ambient: atas dinding + tepi tunnel (bukan tengah jalur) */
    {
      const npcRnd = mulberry32(31337 + w * 71 + h * 13);
      const wallSpots = wallTiles.filter(([x, y]) =>
        (!G.isWall(x + 1, y) || !G.isWall(x - 1, y) || !G.isWall(x, y + 1) || !G.isWall(x, y - 1)));
      const edgeSpots = floorTiles.filter(([x, y]) =>
        G.isWall(x + 1, y) || G.isWall(x - 1, y) || G.isWall(x, y + 1) || G.isWall(x, y - 1));
      const used = new Set();
      function pick(spots) {
        for (let tries = 0; tries < 24; tries++) {
          const sp = spots[(npcRnd() * spots.length) | 0];
          const key = sp[0] + ',' + sp[1];
          if (!used.has(key)) { used.add(key); return sp; }
        }
        return null;
      }
      function placeWall(obj, scale) {
        const sp = pick(wallSpots); if (!sp) return;
        obj.position.set(sp[0] + 0.5 + (npcRnd() - 0.5) * 0.4, wallHeight(sp[0], sp[1]) + 0.07, sp[1] + 0.5 + (npcRnd() - 0.5) * 0.4);
        obj.rotation.y = npcRnd() * 6.28;
        obj.scale.setScalar(scale);
        obj.userData.baseX = obj.position.x; obj.userData.baseZ = obj.position.z;
        obj.userData.baseYaw = obj.rotation.y; obj.userData.baseScale = scale;
        levelGroup.add(obj); npcs.push(obj);
      }
      function placeEdge(obj, scale) {
        const sp = pick(edgeSpots); if (!sp) return;
        // geser ke sisi dinding terdekat supaya jalur tengah tetap bersih
        let ox = 0, oy = 0;
        if (G.isWall(sp[0] + 1, sp[1])) ox = 0.30; else if (G.isWall(sp[0] - 1, sp[1])) ox = -0.30;
        if (G.isWall(sp[0], sp[1] + 1)) oy = 0.30; else if (G.isWall(sp[0], sp[1] - 1)) oy = -0.30;
        obj.position.set(sp[0] + 0.5 + ox, 0, sp[1] + 0.5 + oy);
        obj.rotation.y = Math.atan2(-ox, -oy) + (npcRnd() - 0.5) * 0.9;
        obj.scale.setScalar(scale);
        obj.userData.baseX = obj.position.x; obj.userData.baseZ = obj.position.z;
        obj.userData.baseYaw = obj.rotation.y; obj.userData.baseScale = scale;
        levelGroup.add(obj); npcs.push(obj);
      }
      const counts = { worm: 13, beetle: 11, shroom: 12, mini: 7, mole: 4, snail: 7, crystal: 14 };
      for (let i = 0; i < counts.worm; i++) (i % 3 === 2 ? placeEdge : placeWall)(buildWorm(npcRnd), 0.95 + npcRnd() * 0.5);
      // kumbang di dinding vertikal dikurangi ~40% (8 -> 5 dari 11):
      // speckle teal di thumbnail; sisanya pindah ke lantai/tepi tunnel
      for (let i = 0; i < counts.beetle; i++) (i % 2 === 0 ? placeEdge : placeWall)(buildBeetle(npcRnd), 0.95 + npcRnd() * 0.45);
      for (let i = 0; i < counts.shroom; i++) (i % 2 ? placeEdge : placeWall)(buildShroomFolk(npcRnd), 0.9 + npcRnd() * 0.55);
      for (let i = 0; i < counts.mini; i++) (i % 3 === 2 ? placeWall : placeEdge)(buildMiniMouse(T, npcRnd), 0.95 + npcRnd() * 0.4);
      for (let i = 0; i < counts.mole; i++) placeEdge(buildMole(npcRnd), 0.95 + npcRnd() * 0.35);
      for (let i = 0; i < counts.snail; i++) (i % 2 ? placeEdge : placeWall)(buildSnail(npcRnd), 0.9 + npcRnd() * 0.45);
      for (let i = 0; i < counts.crystal; i++) (i % 3 === 2 ? placeEdge : placeWall)(buildCrystal(npcRnd), 0.9 + npcRnd() * 0.7);
      // barisan semut menyusuri kaki dinding (ambient, bergerak pelan)
      for (let trail = 0; trail < 5; trail++) {
        const sp = pick(edgeSpots); if (!sp) continue;
        const horiz = npcRnd() > 0.5;
        const dir = npcRnd() > 0.5 ? 1 : -1;
        let ox = 0, oy = 0;
        if (G.isWall(sp[0] + 1, sp[1])) ox = 0.34; else if (G.isWall(sp[0] - 1, sp[1])) ox = -0.34;
        if (G.isWall(sp[0], sp[1] + 1)) oy = 0.34; else if (G.isWall(sp[0], sp[1] - 1)) oy = -0.34;
        const nAnts = 7 + ((npcRnd() * 5) | 0);
        for (let i = 0; i < nAnts; i++) {
          const ant = buildAnt();
          if (npcRnd() > 0.55) { // sebagian membawa remah keju
            const crumb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6),
              npcMat('cheese', 0xf2b63c, { emissive: 0x8a5203, emissiveIntensity: 0.4 }));
            crumb.scale.set(1, 0.75, 1); crumb.position.set(0, 0.13, 0.13); ant.add(crumb);
          }
          ant.scale.setScalar(1.15);
          ant.userData = {
            kind: 'ant', phase: npcRnd() * 6.28,
            ax: sp[0] + 0.5 + ox, ay: sp[1] + 0.5 + oy,
            dx: horiz ? dir : 0, dy: horiz ? 0 : dir,
            span: 2.6 + npcRnd() * 1.6, off: i / nAnts, speed: 0.045 + npcRnd() * 0.02
          };
          levelGroup.add(ant); npcs.push(ant);
        }
      }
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
    const padGeo = new THREE.CylinderGeometry(0.66, 0.78, 0.10, 22);
    const pad = new THREE.Mesh(padGeo, M.moss);
    const nestRing = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.09, 9, 26),
      new THREE.MeshStandardMaterial({ color: 0xc9a45c, roughness: 1 }));
    nestRing.rotation.x = Math.PI / 2;
    nestRing.position.set(start.x, 0.10, start.y);
    nestRing.castShadow = true;
    levelGroup.add(nestRing);
    pad.position.set(start.x, 0.045, start.y);
    pad.receiveShadow = true; pad.castShadow = true;
    levelGroup.add(pad);
    const startRingGeo = new THREE.RingGeometry(0.5, 0.6, 36); startRingGeo.rotateX(-Math.PI / 2);
    const startRing = new THREE.Mesh(startRingGeo, new THREE.MeshBasicMaterial({ color: 0x2fe8c8, transparent: true, opacity: 0.8, depthWrite: false }));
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
        color: 0x4a2f16, transparent: true, opacity: 0.42, depthWrite: false
      }));
      arrows.material.userData.own = true;
      arrows.renderOrder = 3;
      levelGroup.add(arrows);
    }
  }

  function playDistance() {
    const aspect = Math.max(0.4, W / Math.max(1, H));
    const tanH = Math.tan(16 * Math.PI / 180) * aspect;
    return clamp(5.95 / tanH, 11, 22);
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

  const ringAmber = new THREE.Color(0xfff0d0), ringRed = new THREE.Color(0xff4030), tmpCol = new THREE.Color();

  function frame(sim, dtSec, opts) {
    opts = opts || {};
    const dt = clamp(dtSec == null ? 1 / 60 : dtSec, 0, 0.05);
    if (opts.shot && sim && sim.tick != null) vt = sim.tick / 120;
    else vt += dt;
    const pos = (sim && sim.pos) || { x: camTarget.x, y: camTarget.y };
    const vel = (sim && sim.vel) || { x: 0, y: 0 };
    const speed = Math.hypot(vel.x, vel.y);

    /* tikus hero: menghadap arah gerak, scamper, ekor & telinga hidup */
    mouse.group.position.set(pos.x, 0, pos.y);
    const speedF = clamp(speed / 3.2, 0, 1);
    if (speed > 0.3) {
      const goalYaw = Math.atan2(vel.x, vel.y);
      let dyaw = goalYaw - mouseYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      mouseYaw += dyaw * (1 - Math.exp(-dt * 11));
    }
    mouse.body.rotation.y = mouseYaw;
    const scamper = vt * (7 + speedF * 13);
    const bob = Math.abs(Math.sin(scamper)) * 0.045 * speedF + Math.sin(vt * 2.4) * 0.008;
    mouse.body.position.y = bob;
    mouse.body.rotation.x = Math.sin(scamper * 2) * 0.035 * speedF + speedF * 0.05;
    mouse.body.rotation.z = Math.sin(scamper) * 0.045 * speedF;
    const breath = 1 + Math.sin(vt * 3.1) * 0.012 * (1 - speedF);
    mouse.body.scale.set(1.28 * breath, 1.28 / breath, 1.28);
    mouse.head.rotation.x = Math.sin(scamper * 2 + 0.6) * 0.06 * speedF + Math.sin(vt * 1.7) * 0.03;
    mouse.head.rotation.y = Math.sin(vt * 0.9) * 0.10 * (1 - speedF);
    mouse.ears.forEach((ear, i) => {
      const twitch = Math.max(0, Math.sin(vt * 2.3 + i * 2.6)) > 0.965 ? Math.sin(vt * 42) * 0.16 : 0;
      ear.rotation.z = ear.userData.baseZ + Math.sin(scamper + i * Math.PI) * 0.07 * speedF + twitch;
      ear.rotation.x = -0.18 - speedF * 0.28 + Math.sin(vt * 3.4 + i) * 0.03;
    });
    mouse.tail.rotation.y = Math.sin(vt * (2.2 + speedF * 5.5)) * (0.16 + speedF * 0.22);
    mouse.tail.rotation.x = Math.sin(vt * 3.0) * 0.05 - speedF * 0.12;
    mouse.feet.forEach(leg => {
      leg.position.z = leg.userData.baseZ + Math.sin(scamper * 2 + leg.userData.phase) * 0.075 * speedF;
      leg.position.y = 0.10 + Math.max(0, Math.sin(scamper * 2 + leg.userData.phase + 1.2)) * 0.035 * speedF;
    });
    mouse.scarfTail.rotation.x = -0.15 - speedF * 0.55 + Math.sin(vt * 5.2) * 0.10 * (0.4 + speedF);
    mouse.scarfTail.rotation.z = Math.sin(vt * 4.1) * 0.12;
    mouse.glow.material.opacity = 0.13 + 0.035 * Math.sin(vt * 2.8);
    mouse.light.intensity = 0.52 + 0.08 * Math.sin(vt * 2.8);
    mouse.blob.scale.setScalar(1 - bob * 0.8);
    mouse.blob.material.opacity = 0.88 - bob * 1.2;
    // kebal: kedip (tidak saat screenshot)
    const invuln = sim && sim.invulnT > 0;
    mouse.body.visible = !(invuln && !opts.shot && Math.floor(vt * 13) % 2 === 0);
    // lapisan lumpur
    const prot = sim ? (sim.protectedT || 0) : 0;
    const sapOn = prot > 0 && !(prot < 0.75 && Math.floor(vt * 9) % 2 === 0);
    mouse.sap.visible = sapOn;
    mouse.sapGlow.visible = sapOn;
    if (sapOn) {
      const s = 1 + Math.sin(vt * 6) * 0.03;
      mouse.sap.scale.set(s, s, s);
    }
    // jejak debu tanah
    if (speed > 0.9 && !opts.shot) {
      trailAcc += dt * Math.min(40, speed * 11);
      while (trailAcc >= 1) {
        trailAcc -= 1;
        particles.spawn(pos.x + (Math.random() - 0.5) * 0.2, 0.07, pos.y + (Math.random() - 0.5) * 0.2,
          -vel.x * 0.12, 0.22 + Math.random() * 0.3, -vel.y * 0.12,
          0.5 + Math.random() * 0.3, 8, 0.85, 0.68, 0.45, 0.38, 0.5, 2.2);
      }
    }
    /* cincin hitbox + bahaya */
    let danger = 99;
    if (sim && sim.dangerDist) { try { danger = sim.dangerDist(); } catch (e) { danger = 99; } }
    const near = nearestRailPoint(pos.x, pos.y);
    if (danger >= 99 && near) danger = near.d;
    const dangerF = clamp(1 - (danger - 0.22) / 0.53, 0, 1); // 1 saat menyentuh, 0 di 0.75
    tmpCol.copy(ringAmber).lerp(ringRed, dangerF);
    mouse.ringMat.color.copy(tmpCol);
    mouse.ringMat.opacity = 0.85 + dangerF * 0.15;
    const ringPulse = 1 + dangerF * 0.1 * Math.sin(vt * 16);
    mouse.ring.scale.set(ringPulse, 1, ringPulse);
    mouse.outerRingMat.opacity = 0.5 + 0.32 * Math.sin(vt * 4.2) + dangerF * 0.25;
    const outerPulse = 1 + 0.045 * Math.sin(vt * 4.2);
    mouse.outerRing.scale.set(outerPulse, 1, outerPulse);
    mouse.arcMat.opacity = dangerF > 0.04 ? 0.35 + dangerF * 0.65 : 0;
    if (near && dangerF > 0.04) {
      mouse.dangerArc.rotation.y = -Math.atan2(near.y - pos.y, near.x - pos.x);
    }
    /* rel glow berdenyut, makin terang saat dekat */
    M.railGlow.opacity = Math.min(1, 0.6 + 0.08 * Math.sin(vt * 7.3) + dangerF * 0.12);
    M.railHalo.opacity = 0.04 + 0.02 * Math.sin(vt * 5.1) + dangerF * 0.06;
    if (rails.length) {
      sparkAcc += dt * (13 + dangerF * 22);
      while (sparkAcc >= 1) {
        sparkAcc -= 1;
        // spark only on rails near the mouse so they read on screen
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
    /* gerbang akar berarus */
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
    /* lubang cahaya permukaan */
    if (exitObj) {
      exitObj.curtain.material.opacity = 0.46 + 0.08 * Math.sin(vt * 2.2);
      exitObj.glow.material.opacity = 0.27 + 0.07 * Math.sin(vt * 1.8);
      exitObj.glow.scale.setScalar(1.9 + 0.16 * Math.sin(vt * 1.8));
    }
    /* debu/spora ambient */
    if (G) {
      for (let i = 0; i < FF; i++) {
        const sx = ffSeed[i * 3], sy = ffSeed[i * 3 + 1], ph = ffSeed[i * 3 + 2];
        ffPos[i * 3] = sx * G.w + Math.sin(vt * 0.35 + ph) * 0.8;
        ffPos[i * 3 + 1] = 0.5 + sy * 1.7 + Math.sin(vt * 0.9 + ph * 2.1) * 0.22;
        ffPos[i * 3 + 2] = sy * G.h + Math.cos(vt * 0.28 + ph) * 0.8;
      }
      ffGeo.attributes.position.needsUpdate = true;
    }
    /* NPC ambient: goyang/bergerak pelan, murni visual */
    for (let ni = 0; ni < npcs.length; ni++) {
      const npc = npcs[ni], u = npc.userData, ph = u.phase || 0;
      switch (u.kind) {
        case 'worm':
          npc.rotation.z = Math.sin(vt * 1.9 + ph) * 0.16;
          npc.rotation.x = Math.cos(vt * 1.5 + ph) * 0.10;
          u.segs.forEach((seg, si) => {
            const sc = 1 + Math.sin(vt * 3.4 + ph - si * 0.75) * 0.10;
            seg.scale.set(sc, 0.92 / sc, 1.25);
          });
          break;
        case 'beetle': {
          const crawl = Math.sin(vt * 0.35 + ph);
          npc.position.x = u.baseX + Math.sin(u.baseYaw) * crawl * 0.22;
          npc.position.z = u.baseZ + Math.cos(u.baseYaw) * crawl * 0.22;
          npc.rotation.y = u.baseYaw + (Math.cos(vt * 0.35 + ph) < 0 ? Math.PI : 0);
          npc.rotation.z = Math.sin(vt * 7 + ph) * 0.03;
          break;
        }
        case 'ant': {
          const tt = (u.off + vt * u.speed) % 1;
          const along = (tt - 0.5) * u.span;
          npc.position.set(u.ax + u.dx * along, Math.abs(Math.sin(vt * 11 + ph)) * 0.012, u.ay + u.dy * along);
          npc.rotation.y = Math.atan2(u.dx, u.dy);
          npc.rotation.z = Math.sin(vt * 11 + ph) * 0.06;
          break;
        }
        case 'shroom': {
          const bounce = Math.abs(Math.sin(vt * 2.6 + ph));
          npc.scale.y = npc.userData.baseScale * (1 + bounce * 0.10);
          npc.rotation.z = Math.sin(vt * 2.6 + ph) * 0.07;
          u.capMat.emissiveIntensity = 0.45 + 0.25 * Math.sin(vt * 3.1 + ph);
          break;
        }
        case 'mini': {
          const peekF = 0.5 + 0.5 * Math.sin(vt * 0.85 + ph);
          u.peek.position.y = 0.02 + peekF * peekF * 0.13;
          u.peek.rotation.y = Math.sin(vt * 1.3 + ph) * 0.4;
          u.peek.rotation.z = Math.sin(vt * 2.2 + ph) * 0.05;
          break;
        }
        case 'mole':
          u.bodyG.rotation.y = Math.sin(vt * 0.7 + ph) * 0.55;
          u.bodyG.position.y = 0.08 + Math.abs(Math.sin(vt * 1.8 + ph)) * 0.035;
          u.bodyG.rotation.x = Math.sin(vt * 1.8 + ph) * 0.06;
          break;
        case 'snail': {
          const glide = Math.sin(vt * 0.22 + ph);
          npc.position.x = u.baseX + Math.sin(u.baseYaw) * glide * 0.18;
          npc.position.z = u.baseZ + Math.cos(u.baseYaw) * glide * 0.18;
          npc.rotation.y = u.baseYaw + (Math.cos(vt * 0.22 + ph) < 0 ? Math.PI : 0);
          npc.scale.y = npc.userData.baseScale * (1 + Math.sin(vt * 2.4 + ph) * 0.04);
          break;
        }
        case 'crystal':
          u.mat.emissiveIntensity = 0.65 + 0.35 * Math.sin(vt * 2.0 + ph);
          break;
        default: break;
      }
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
    if (opts.shot === 'menu') {
      // Title staging: card sits left, hero mouse + living burrow right.
      goalX = pos.x - 2.35;
      goalY = pos.y + 0.4;
      camDistGoal = 11.2;
      shotElev = 54;
    } else if (typeof opts.shot === 'string') {
      // Screenshot framing: low, close, mouse large in frame with the
      // hazard and the daylight hole whole — never cropped at the edge.
      if ((opts.shot === 'cover' || opts.shot === 'win' || opts.shot === 'final') && exitPos) {
        const t = opts.shot === 'cover' ? 0.5 : 0.38;
        goalX = pos.x + (exitPos.x - pos.x) * t;
        goalY = pos.y + (exitPos.y - pos.y) * t;
        camDistGoal = opts.shot === 'cover' ? 10.6 : 10.4;
        shotElev = opts.shot === 'cover' ? 50 : 56;
      } else if (opts.shot === 'arc' && arcGates.length) {
        let best = null, bd = 1e9;
        arcGates.forEach(g => {
          const mx = (g.arc.x1 + g.arc.x2) / 2, my = (g.arc.y1 + g.arc.y2) / 2;
          const d = Math.hypot(mx - pos.x, my - pos.y);
          if (d < bd) { bd = d; best = { x: mx, y: my }; }
        });
        if (best) {
          goalX = pos.x + (best.x - pos.x) * 0.5 + 1.2; // parallax: cap checkpoint lepas dari wajah tikus
          goalY = pos.y + (best.y - pos.y) * 0.5;
          camDistGoal = 9.4;
          shotElev = 56; // lebih top-down: jamur foreground tak menutupi tikus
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
    // Shot framing: NPC besar (tikus kecil/mole) yang terpotong tepi frame
    // dikeluarkan sekalian — utuh atau tidak sama sekali. Gameplay normal
    // tidak pernah menyembunyikan NPC.
    if (opts.shot) {
      camera.updateMatrixWorld();
      const pv = new THREE.Vector3();
      for (const npc of npcs) {
        const kind = npc.userData.kind;
        if (kind !== 'mini' && kind !== 'mole' && kind !== 'shroom') continue;
        pv.set(npc.position.x, npc.position.y + 0.3, npc.position.z).project(camera);
        npc.visible = Math.abs(pv.x) < 0.86 && pv.y > -0.80 && pv.y < 0.92;
        // jamur foreground tengah-bawah menutupi wajah tikus: keluarkan
        if (kind === 'shroom' && Math.abs(pv.x) < 0.30 && pv.y < -0.15) npc.visible = false;
      }
    } else {
      for (const npc of npcs) npc.visible = true;
    }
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
        particles.burst(ex, 0.5, ey, 30, { speed: 1.8, life: 0.6, size: 13, color: [1.0, 0.55, 0.2], gravity: -2.4 });
        shake = Math.max(shake, 1);
        break;
      case 'respawn': case 'Respawned':
        particles.burst(ex, 0.25, ey, 46, { speed: 1.15, life: 0.85, size: 16, color: [0.3, 0.95, 0.85], gravity: 1.5, up: 1.3, lift: 0.7 });
        break;
      case 'tool': case 'ToolActivated':
        particles.burst(ex, 0.5, ey, 34, { speed: 1.0, life: 0.7, size: 17, color: [0.85, 0.65, 0.4], gravity: 0.9, lift: 0.5 });
        break;
      case 'pod': case 'PodCollected':
        particles.burst(ex, 0.45, ey, 36, { speed: 1.3, life: 0.8, size: 16, color: [1.0, 0.68, 0.24], gravity: 1.1, lift: 1.0 });
        break;
      case 'checkpoint': case 'CheckpointLit': {
        let cx = ex, cy = ey;
        const idx = ev.index != null ? ev.index : ev.checkpointIndex;
        if (idx != null && checkpoints[idx]) { cx = checkpoints[idx].group.position.x; cy = checkpoints[idx].group.position.z; }
        particles.burst(cx, 0.95, cy, 58, { speed: 1.9, life: 1.05, size: 17, color: [0.3, 0.95, 0.85], gravity: -0.7, lift: 1.4 });
        particles.burst(cx, 0.95, cy, 26, { speed: 1.1, life: 0.9, size: 15, color: [1.0, 0.8, 0.35], gravity: 0.5, lift: 1.1 });
        break;
      }
      case 'finish': case 'complete': case 'LevelCompleted': case 'win':
        particles.burst(ex, 0.8, ey, 130, { speed: 3.0, life: 1.5, size: 20, color: [1.0, 0.82, 0.38], gravity: -1.8, lift: 2.4 });
        particles.burst(ex, 0.8, ey, 60, { speed: 1.7, life: 1.2, size: 16, color: [0.35, 0.95, 0.85], gravity: -1.1, lift: 1.7 });
        break;
      case 'arcwarn': case 'ArcWarning': {
        const arc = ev.arc || (ev.index != null && arcGates[ev.index] ? arcGates[ev.index].arc : null);
        if (arc) {
          particles.burst(arc.x1, 1.02, arc.y1, 12, { speed: 0.8, life: 0.45, size: 12, color: [1.0, 0.5, 0.15], gravity: -1.4 });
          particles.burst(arc.x2, 1.02, arc.y2, 12, { speed: 0.8, life: 0.45, size: 12, color: [1.0, 0.5, 0.15], gravity: -1.4 });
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
