/* Food3D: món lẩu dựng 3D thủ tục bằng Three.js (không dùng ảnh ngoài).
   Mỗi món là một hàm trả về THREE.Group đặt trên mặt bàn (y = 0). */
(function () {
'use strict';
const T = THREE;
const TAU = Math.PI * 2;

/* ---------- tiện ích ---------- */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const texCache = {};
function tex(key, w, h, draw, repeat) {
  if (texCache[key]) return texCache[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
  return (texCache[key] = t);
}
function noiseDots(g, w, h, n, colors, rmin, rmax, seed, alpha) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) { g.globalAlpha = alpha == null ? 1 : alpha * (0.4 + r() * 0.6); g.fillStyle = colors[(r() * colors.length) | 0]; g.beginPath(); g.arc(r() * w, r() * h, rmin + r() * (rmax - rmin), 0, TAU); g.fill(); }
  g.globalAlpha = 1;
}
const matCache = {};
function M(key, make) { return matCache[key] || (matCache[key] = make()); }
const std = (o) => new T.MeshStandardMaterial(o);
const phys = (o) => new T.MeshPhysicalMaterial(o);
function mesh(geo, mat, cast = true) { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; return m; }
function wobble(geo, amp, seed, freq = 3) {
  const p = geo.attributes.position, r = rng(seed), ph = [r() * 9, r() * 9, r() * 9];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * freq + ph[0]) * Math.cos(y * freq * 1.3 + ph[1]) * Math.sin(z * freq * 0.9 + ph[2]);
    p.setXYZ(i, x * (1 + n * amp), y * (1 + n * amp), z * (1 + n * amp));
  }
  geo.computeVertexNormals(); return geo;
}

/* ---------- vật liệu chung ---------- */
const mats = {
  ceramic: () => M('ceramic', () => phys({ color: 0xf3efe6, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 })),
  ceramicBlack: () => M('cblack', () => phys({ color: 0x1b1a1a, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 })),
  steel: () => M('steel', () => std({ color: 0xd4d6d8, metalness: 1, roughness: 0.22 })),
  steelDark: () => M('steeld', () => std({ color: 0x8d9094, metalness: 1, roughness: 0.35 })),
  brass: () => M('brass', () => std({ color: 0xd9a74a, metalness: 1, roughness: 0.3 })),
  glass: () => M('glass', () => phys({ color: 0xffffff, metalness: 0, roughness: 0.04, transmission: 1, thickness: 0.08, ior: 1.5, transparent: true, side: T.DoubleSide })),
  wood: () => M('wood', () => std({ map: woodTex(), roughness: 0.55, metalness: 0 })),
};
function woodTex() {
  return tex('wood', 1024, 1024, (g, w, h) => {
    const r = rng(7); g.fillStyle = '#3b2114'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const y = r() * h; g.strokeStyle = `rgba(${20 + r() * 50},${10 + r() * 25},${5 + r() * 10},${0.25 + r() * 0.4})`; g.lineWidth = 1 + r() * 5; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 90 + i) * 6 + (r() - 0.5) * 3); g.stroke(); }
    for (let i = 0; i < 6; i++) { const x = r() * w, y = r() * h; const gr = g.createRadialGradient(x, y, 2, x, y, 40); gr.addColorStop(0, 'rgba(15,6,2,.7)'); gr.addColorStop(1, 'rgba(15,6,2,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, 60, 18, 0, 0, TAU); g.fill(); }
  }, true);
}

/* ---------- đồ đựng ---------- */
function lathe(points, segs, mat) { return mesh(new T.LatheGeometry(points.map(p => new T.Vector2(p[0], p[1])), segs || 72), mat); }
function plate(r = 1.1, black = false) {
  const g = new T.Group();
  const p = [[0, 0.01], [r * 0.55, 0.01], [r * 0.62, 0.04], [r * 0.8, 0.07], [r * 0.98, 0.13], [r, 0.145], [r * 0.985, 0.155], [r * 0.79, 0.095], [r * 0.6, 0.065], [0, 0.065]];
  g.add(lathe(p, 96, black ? mats.ceramicBlack() : mats.ceramic()));
  g.userData.top = 0.07; return g;
}
function rectPlate(w = 2, d = 1.1, black = true) {
  const geo = new T.RoundedBoxGeometry(w, 0.07, d, 4, 0.06);
  const m = mesh(geo, black ? mats.ceramicBlack() : mats.ceramic()); m.position.y = 0.035;
  const g = new T.Group(); g.add(m); g.userData.top = 0.07; return g;
}
function bowl(r = 0.75, h = 0.55, mat) {
  const p = [[0, 0.005], [r * 0.4, 0.005], [r * 0.42, 0.05], [r * 0.7, 0.14], [r * 0.92, h * 0.6], [r, h], [r * 0.96, h + 0.01], [r * 0.88, h * 0.6], [r * 0.64, h * 0.22], [r * 0.3, h * 0.14], [0, h * 0.14]];
  return lathe(p, 80, mat || mats.ceramic());
}
function pot() {
  const g = new T.Group();
  const R = 1.35, H = 0.62;
  const p = [[0, 0.02], [R * 0.9, 0.02], [R * 0.97, 0.06], [R, 0.2], [R, H - 0.04], [R * 1.07, H], [R * 1.075, H + 0.025], [R * 0.985, H + 0.02], [R * 0.975, 0.21], [R * 0.93, 0.08], [0, 0.08]];
  g.add(lathe(p, 120, mats.steel()));
  [-1, 1].forEach(s => { const hd = mesh(new T.TorusGeometry(0.2, 0.035, 12, 32, Math.PI), mats.steel()); hd.rotation.set(0, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI / 2); hd.position.set(s * (R + 0.02), H - 0.12, 0); hd.rotation.set(Math.PI / 2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2); g.add(hd); });
  // bếp từ phía dưới
  const base = mesh(new T.CylinderGeometry(R * 0.95, R * 1.0, 0.12, 80), std({ color: 0x111111, roughness: 0.25, metalness: 0.2 })); base.position.y = -0.06; g.add(base);
  g.position.y = 0.12; g.userData.R = R * 0.975; g.userData.surface = H - 0.08;
  return g;
}

/* ---------- kết cấu thực phẩm ---------- */
const brothColors = {
  spicy: ['#8f1408', '#c22a0e', '#e5521b', '#ffb347'],
  bone: ['#d9c79a', '#efe3c1', '#f7efd8', '#fffaf0'],
  tomyum: ['#b8460d', '#e47a22', '#f5a43b', '#ffd27a'],
  tomato: ['#a3240f', '#d8441c', '#ef6a32', '#ffb07a'],
  mushroom: ['#6b4419', '#9a6a2e', '#c59a5a', '#f0d8a8'],
};
function brothTex(kind) {
  return tex('broth_' + kind, 512, 512, (g, w, h) => {
    const c = brothColors[kind];
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); gr.addColorStop(0, c[1]); gr.addColorStop(1, c[0]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rng(kind.length * 31);
    for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, rad = 4 + r() * 26; const d = g.createRadialGradient(x, y, 0, x, y, rad); d.addColorStop(0, c[3]); d.addColorStop(0.5, c[2]); d.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.35 + r() * 0.4; g.fillStyle = d; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    if (kind === 'spicy') noiseDots(g, w, h, 400, ['#3a0a04', '#5a1406', '#f2d06b'], 1, 2.6, 9, 0.8);
    if (kind === 'bone') noiseDots(g, w, h, 160, ['#ffffff', '#e9d08f'], 2, 7, 4, 0.5);
    if (kind === 'tomyum') noiseDots(g, w, h, 200, ['#7a2a05', '#ff4b1f', '#3d7a1c'], 1, 3, 5, 0.7);
  });
}
function brothMat(kind) { return M('broth' + kind, () => phys({ map: brothTex(kind), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, sheen: 0, transparent: kind === 'bone', opacity: kind === 'bone' ? 0.94 : 1 })); }

function marbleTex(key, base, fat, density, edge) {
  return tex(key, 512, 512, (g, w, h) => {
    const r = rng(key.length * 97);
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, base[0]); gr.addColorStop(0.5, base[1]); gr.addColorStop(1, base[0]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, 900, [base[2], base[0]], 2, 9, 3, 0.25);
    g.lineCap = 'round';
    for (let i = 0; i < density; i++) {
      let x = r() * w, y = r() * h, a = r() * TAU; g.strokeStyle = fat; g.globalAlpha = 0.35 + r() * 0.6; g.lineWidth = 0.6 + r() * 3.2;
      g.beginPath(); g.moveTo(x, y);
      const n = 4 + (r() * 10 | 0); for (let k = 0; k < n; k++) { a += (r() - 0.5) * 1.4; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
    if (edge) { const e = g.createLinearGradient(0, 0, 0, h * 0.16); e.addColorStop(0, fat); e.addColorStop(0.75, fat); e.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = e; g.fillRect(0, 0, w, h * 0.16); }
  });
}
const meatMat = (key, base, fat, density, edge) => M('meat' + key, () => phys({ map: marbleTex(key, base, fat, density, edge), roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.35, side: T.DoubleSide }));

/* lát thịt mỏng cong mềm */
function slice(mat, w, d, seed) {
  const geo = new T.PlaneGeometry(w, d, 28, 14); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position, r = rng(seed), f1 = 2 + r() * 2, f2 = 3 + r() * 3, ph = r() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const y = Math.sin(x * f1 + ph) * 0.035 + Math.cos(z * f2 + ph) * 0.025 + (x / w) * (x / w) * 0.12;
    const edge = 1 + Math.sin(Math.atan2(z, x) * 7 + ph) * 0.03;
    p.setXYZ(i, x * edge, y, z * edge);
  }
  geo.computeVertexNormals(); return mesh(geo, mat);
}
function fan(g, mat, n, y, R, w, d, seed) {
  for (let i = 0; i < n; i++) {
    const s = slice(mat, w, d, seed + i); const a = -0.9 + (i / (n - 1)) * 1.8;
    s.position.set(Math.sin(a) * R * 0.35, y + i * 0.022, Math.cos(a) * R * 0.15 - 0.1); s.rotation.y = a * 0.9 + 0.2; g.add(s);
  }
}
function spiralTex(key, meat, fat) {
  return tex(key, 256, 256, (g, w, h) => {
    g.fillStyle = meat; g.fillRect(0, 0, w, h); g.strokeStyle = fat; g.lineWidth = 9; g.beginPath();
    for (let t = 0; t < 22; t += 0.05) { const rr = 6 + t * 5.4; const x = w / 2 + Math.cos(t) * rr, y = h / 2 + Math.sin(t) * rr; t ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke(); noiseDots(g, w, h, 200, [fat], 1, 3, 2, 0.5);
  });
}
function roll(sideMat, capMat, len, rad) {
  const geo = new T.CylinderGeometry(rad, rad * 0.96, len, 36, 6, false);
  wobble(geo, 0.04, (len * 1000) | 0, 6);
  return mesh(geo, [sideMat, capMat, capMat]);
}

/* ---------- các nhóm món ---------- */
function steam(group, count, radius, y0) {
  const tx = tex('steam', 128, 128, (g, w, h) => { const d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, 'rgba(255,255,255,.55)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, w, h); });
  const sp = []; const r = rng(11);
  for (let i = 0; i < count; i++) {
    const m = new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, opacity: 0 });
    const s = new T.Sprite(m); s.userData = { a: r() * TAU, rr: r() * radius, life: r(), sp: 0.12 + r() * 0.12, sz: 0.5 + r() * 0.7 };
    s.visible = false; group.add(s); sp.push(s);
  }
  group.userData.steam = sp; group.userData.steamY = y0;
}
function brothSurface(g, kinds, R, y) {
  if (kinds.length === 1) {
    const s = mesh(new T.CircleGeometry(R, 96), brothMat(kinds[0]), false); s.rotation.x = -Math.PI / 2; s.position.y = y; g.add(s); return;
  }
  // uyên ương: đường chữ S
  const sh = (left) => { const p = new T.Shape(); p.moveTo(0, R); p.absarc(0, 0, R, Math.PI / 2, left ? 3 * Math.PI / 2 : -Math.PI / 2, !left); p.absarc(0, -R / 2, R / 2, -Math.PI / 2, Math.PI / 2, false); p.absarc(0, R / 2, R / 2, -Math.PI / 2, Math.PI / 2, true); return p; };
  [0, 1].forEach(i => { const m = mesh(new T.ShapeGeometry(sh(i === 1), 64), brothMat(kinds[i]), false); m.rotation.x = -Math.PI / 2; m.position.y = y; g.add(m); });
  const pts = []; for (let t = 0; t <= 1.0001; t += 1 / 80) { const a = -Math.PI / 2 + t * Math.PI; pts.push(t < 0.5 ? [Math.cos(-Math.PI / 2 + t * 2 * Math.PI) * R / 2, -R / 2 + Math.sin(-Math.PI / 2 + t * 2 * Math.PI) * R / 2] : [-Math.cos(-Math.PI / 2 + (t - 0.5) * 2 * Math.PI) * R / 2, R / 2 + Math.sin(-Math.PI / 2 + (t - 0.5) * 2 * Math.PI) * R / 2]); void a; }
  const pos = []; const idx = [];
  pts.forEach(([x, z], i) => { pos.push(x, y - 0.4, -z, x, y + 0.06, -z); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const wall = mesh(geo, new T.MeshStandardMaterial({ color: 0xcfd2d4, metalness: 1, roughness: 0.25, side: T.DoubleSide })); g.add(wall);
}
function scatter(g, n, R, y, seed, make, region) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    let x, z; do { const a = r() * TAU, d = Math.sqrt(r()) * R * 0.85; x = Math.cos(a) * d; z = Math.sin(a) * d; } while (region && !region(x, z));
    const o = make(r, i); o.position.set(x, y, z); o.rotation.y = r() * TAU; g.add(o);
  }
}
const chili = (r) => { const m = mesh(new T.CapsuleGeometry(0.035, 0.18 + r() * 0.1, 4, 10), M('chili', () => phys({ color: 0xa80f0a, roughness: 0.3, clearcoat: 1 }))); m.rotation.z = Math.PI / 2 + (r() - 0.5) * 0.4; m.scale.y = 1; return m; };
const pepper = () => mesh(new T.SphereGeometry(0.022, 8, 6), M('pep', () => std({ color: 0x4a1a0c, roughness: 0.8 })));
const scallion = () => { const m = mesh(new T.TorusGeometry(0.035, 0.012, 6, 14), M('scal', () => phys({ color: 0x4f9a2c, roughness: 0.4, clearcoat: 0.6 }))); m.rotation.x = Math.PI / 2; return m; };
const goji = () => { const m = mesh(new T.SphereGeometry(0.035, 10, 8), M('goji', () => phys({ color: 0xd2261a, roughness: 0.3, clearcoat: 1 }))); m.scale.set(1, 0.7, 1.6); return m; };
const jujube = () => { const m = mesh(wobble(new T.SphereGeometry(0.075, 14, 10), 0.12, 5, 14), M('jujube', () => phys({ color: 0x7a1410, roughness: 0.45, clearcoat: 0.8 }))); m.scale.set(1, 0.8, 1.3); return m; };
const ginger = (r) => { const m = mesh(new T.CylinderGeometry(0.09, 0.09, 0.015, 16), M('ginger', () => std({ color: 0xe8d39a, roughness: 0.6 }))); m.scale.x = 1 + r() * 0.5; return m; };
const anise = () => { const s = new T.Shape(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, rr = i % 2 ? 0.03 : 0.1; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } const m = mesh(new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 }), M('anise', () => std({ color: 0x5b2a12, roughness: 0.7 }))); m.rotation.x = -Math.PI / 2; return m; };
const tomatoWedge = () => { const m = mesh(new T.SphereGeometry(0.16, 16, 12, 0, Math.PI / 2.2), M('tomato', () => phys({ color: 0xd9301a, roughness: 0.25, clearcoat: 1, side: T.DoubleSide }))); m.rotation.x = -Math.PI / 2; return m; };
const lemongrass = (r) => { const m = mesh(new T.CylinderGeometry(0.03, 0.035, 0.45 + r() * 0.2, 10), M('lgrass', () => std({ color: 0xcbd98c, roughness: 0.6 }))); m.rotation.z = Math.PI / 2; return m; };
const limeHalf = () => { const g = new T.Group(); const peel = mesh(new T.SphereGeometry(0.13, 20, 12, 0, TAU, 0, Math.PI / 2), M('lime', () => phys({ color: 0x5e9a1f, roughness: 0.35, clearcoat: 0.7 }))); peel.rotation.x = Math.PI; g.add(peel); const f = mesh(new T.CircleGeometry(0.125, 24), M('limef', () => std({ map: citrusTex('lime', '#d7ea8e', '#a9cf45'), roughness: 0.3 })), false); f.rotation.x = -Math.PI / 2; f.position.y = 0.001; g.add(f); return g; };
function citrusTex(key, pulp, line) { return tex('cit' + key, 256, 256, (g) => { g.fillStyle = '#f5f8e2'; g.beginPath(); g.arc(128, 128, 128, 0, TAU); g.fill(); g.fillStyle = pulp; g.beginPath(); g.arc(128, 128, 116, 0, TAU); g.fill(); g.strokeStyle = '#f7fbe6'; g.lineWidth = 5; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116); g.stroke(); } noiseDots(g, 256, 256, 120, [line], 1, 4, 3, 0.4); }); }
function shiitake(s = 1, seed = 1) {
  const g = new T.Group(); const r = rng(seed);
  const capTex = tex('shiitake', 256, 256, (c, w, h) => { const gr = c.createRadialGradient(128, 128, 10, 128, 128, 128); gr.addColorStop(0, '#5a3418'); gr.addColorStop(0.8, '#7a4a24'); gr.addColorStop(1, '#b08a5c'); c.fillStyle = gr; c.fillRect(0, 0, w, h); noiseDots(c, w, h, 160, ['#d8c39a', '#3a2010'], 1, 4, 8, 0.6); c.strokeStyle = 'rgba(235,220,190,.8)'; c.lineWidth = 3; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(128, 128); const a = i * TAU / 6; c.lineTo(128 + Math.cos(a) * 60, 128 + Math.sin(a) * 60); c.stroke(); } });
  const cap = mesh(wobble(new T.SphereGeometry(0.22 * s, 28, 14, 0, TAU, 0, 1.25), 0.05, seed, 8), M('shiicap', () => phys({ map: capTex, roughness: 0.6, clearcoat: 0.3 }))); cap.scale.y = 0.55; cap.position.y = 0.1 * s; g.add(cap);
  const gill = mesh(new T.CircleGeometry(0.2 * s, 28), M('gill', () => std({ color: 0xe7dcc4, roughness: 0.8, side: T.DoubleSide })), false); gill.rotation.x = Math.PI / 2; gill.position.y = 0.1 * s + 0.035 * s; g.add(gill);
  const st = mesh(new T.CylinderGeometry(0.045 * s, 0.06 * s, 0.14 * s, 12), M('stem', () => std({ color: 0xe9dfc8, roughness: 0.7 }))); st.position.y = 0.05 * s; g.add(st);
  g.rotation.z = (r() - 0.5) * 0.5; return g;
}
function ball(kind, r, seed) {
  const colors = { fish: 0xf2ece0, shrimp: 0xf3c8b4, beef: 0x7a4532, cheese: 0xf3d68a, squid: 0xe8e4dc };
  const m = mesh(wobble(new T.SphereGeometry(r, 26, 18), 0.05, seed, 9), M('ball' + kind, () => phys({ color: colors[kind], roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.4, map: tex('balltx' + kind, 128, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, kind === 'shrimp' ? 120 : 60, kind === 'shrimp' ? ['#ff8a4a', '#ffd2b8'] : ['#d8d0c0', '#ffffff'], 1, 4, kind.length, 0.6); }) })));
  return m;
}
function shrimp(seed) {
  const g = new T.Group(); const r = rng(seed);
  const shell = M('shrimp', () => phys({ map: tex('shrimptx', 128, 64, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff6b3d'); gr.addColorStop(0.5, '#ff9a6a'); gr.addColorStop(1, '#ffd6c0'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(200,40,20,.5)'; for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 4, h); }), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 }));
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = -0.3 + t * 2.6, rr = 0.26;
    const s = 0.11 * (1 - t * 0.55);
    const seg = mesh(new T.SphereGeometry(1, 18, 12), shell); seg.scale.set(s * 1.05, s * 0.95, s * 1.25);
    seg.position.set(Math.cos(a) * rr, s * 0.95, Math.sin(a) * rr); seg.rotation.y = -a; g.add(seg);
  }
  const tail = new T.Shape(); tail.moveTo(0, 0); tail.lineTo(0.14, 0.09); tail.lineTo(0.1, 0); tail.lineTo(0.14, -0.09); tail.closePath();
  const tm = mesh(new T.ShapeGeometry(tail), M('tail', () => phys({ color: 0xe8401f, roughness: 0.3, clearcoat: 1, side: T.DoubleSide, transparent: true, opacity: 0.92 })));
  const at = -0.3 + 2.6; tm.position.set(Math.cos(at) * 0.26, 0.05, Math.sin(at) * 0.26); tm.rotation.set(-Math.PI / 2, 0, -at + Math.PI); g.add(tm);
  const head = mesh(new T.SphereGeometry(1, 18, 12), shell); head.scale.set(0.13, 0.11, 0.17); head.position.set(Math.cos(-0.45) * 0.26, 0.1, Math.sin(-0.45) * 0.26); g.add(head);
  for (let k = 0; k < 2; k++) { const curve = new T.CatmullRomCurve3([head.position.clone(), new T.Vector3(0.35 + k * 0.05, 0.2, -0.35), new T.Vector3(0.1 + r() * 0.2, 0.12, -0.75)]); g.add(mesh(new T.TubeGeometry(curve, 20, 0.006, 4), shell, false)); }
  return g;
}
function bokchoy(seed) {
  const g = new T.Group(); const r = rng(seed);
  const leafTx = tex('leaf', 256, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#2f6b1c'); gr.addColorStop(0.5, '#4f9a2c'); gr.addColorStop(1, '#2f6b1c'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(210,240,170,.7)'; c.lineWidth = 5; c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 0); c.stroke(); c.lineWidth = 2; for (let y = 20; y < h; y += 26) { c.beginPath(); c.moveTo(w / 2, y + 20); c.quadraticCurveTo(w * 0.3, y + 8, 6, y); c.moveTo(w / 2, y + 20); c.quadraticCurveTo(w * 0.7, y + 8, w - 6, y); c.stroke(); } });
  for (let i = 0; i < 4; i++) {
    const stem = mesh(new T.CylinderGeometry(0.05, 0.09, 0.55, 12, 1, false, 0, Math.PI), M('stemw', () => phys({ color: 0xdfeec4, roughness: 0.35, clearcoat: 0.6, side: T.DoubleSide })));
    stem.rotation.z = Math.PI / 2; stem.position.set(-0.25, 0.05, (i - 1.5) * 0.07); g.add(stem);
    const geo = new T.PlaneGeometry(0.42, 0.6, 10, 12); const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k); const nx = x * (0.6 + 0.4 * Math.cos(y * 2.2)); p.setXYZ(k, nx, y, -Math.abs(nx) * 0.5 + Math.sin(y * 9 + i) * 0.02); }
    geo.computeVertexNormals();
    const lf = mesh(geo, M('leafm', () => phys({ map: leafTx, roughness: 0.4, clearcoat: 0.5, side: T.DoubleSide })));
    lf.rotation.set(-Math.PI / 2 + 0.15, 0, -Math.PI / 2); lf.position.set(0.3, 0.06 + i * 0.012, (i - 1.5) * 0.09 + (r() - 0.5) * 0.05); g.add(lf);
  }
  return g;
}
function enoki(seed) {
  const g = new T.Group(); const r = rng(seed);
  const mt = M('enoki', () => phys({ color: 0xf4eedb, roughness: 0.5, clearcoat: 0.4 }));
  const stems = new T.InstancedMesh(new T.CylinderGeometry(0.008, 0.01, 0.75, 5), mt, 70);
  const caps = new T.InstancedMesh(new T.SphereGeometry(0.022, 8, 6), mt, 70);
  const o = new T.Object3D();
  for (let i = 0; i < 70; i++) {
    const z = (r() - 0.5) * 0.26, y = 0.04 + r() * 0.08, spread = 0.35 + r() * 0.2, ang = (r() - 0.5) * 0.35;
    o.position.set(0, y, z); o.rotation.set(ang, 0, Math.PI / 2 + (r() - 0.5) * 0.1); o.updateMatrix(); stems.setMatrixAt(i, o.matrix);
    o.position.set(0.375 + spread * 0.02, y + Math.sin(ang) * -0.1, z + Math.sin(ang) * 0.38); o.scale.set(1, 0.8, 1); o.updateMatrix(); caps.setMatrixAt(i, o.matrix); o.scale.set(1, 1, 1);
  }
  stems.castShadow = caps.castShadow = true; g.add(stems, caps);
  const base = mesh(new T.CylinderGeometry(0.13, 0.15, 0.18, 16), M('enokibase', () => std({ color: 0xc9b48a, roughness: 0.9 }))); base.rotation.z = Math.PI / 2; base.position.set(-0.45, 0.1, 0); g.add(base);
  return g;
}
function tofu(seed, fried) {
  const m = mesh(new T.RoundedBoxGeometry(0.32, 0.22, 0.32, 3, 0.03), M('tofu' + (fried ? 'f' : ''), () => phys({ map: tex('tofutx' + (fried ? 'f' : ''), 128, 128, (g, w, h) => { g.fillStyle = fried ? '#d99a3c' : '#f6efdc'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, fried ? ['#b86f1c', '#f0c070'] : ['#e8dcc0', '#ffffff'], 0.6, 2, seed, 0.6); }), roughness: fried ? 0.5 : 0.3, clearcoat: fried ? 0.4 : 0.8, clearcoatRoughness: 0.3 })));
  m.position.y = 0.11; const g = new T.Group(); g.add(m); return g;
}
function corn() {
  const g = new T.Group();
  const core = mesh(new T.CylinderGeometry(0.16, 0.16, 0.42, 20), M('corncore', () => std({ color: 0xe6c450 })));
  core.rotation.z = Math.PI / 2; core.position.y = 0.2; g.add(core);
  const k = new T.InstancedMesh(new T.SphereGeometry(0.036, 8, 6), M('kernel', () => phys({ color: 0xffc928, roughness: 0.25, clearcoat: 1 })), 16 * 10);
  const o = new T.Object3D(); let i = 0;
  for (let a = 0; a < 16; a++) for (let l = 0; l < 10; l++) { const ang = a / 16 * TAU + (l % 2) * 0.2; o.position.set(-0.19 + l * 0.042, 0.2 + Math.cos(ang) * 0.175, Math.sin(ang) * 0.175); o.rotation.set(ang, 0, 0); o.scale.set(1, 1.15, 0.85); o.updateMatrix(); k.setMatrixAt(i++, o.matrix); }
  k.castShadow = true; g.add(k); return g;
}
function noodles(g, n, R, y, color, seed, thick) {
  const r = rng(seed); const mt = M('noodle' + color, () => phys({ color, roughness: 0.3, clearcoat: 0.8, transparent: color === 0xd8cfc2, opacity: 0.95 }));
  for (let i = 0; i < n; i++) {
    const pts = []; let a = r() * TAU, rr = r() * R * 0.8;
    for (let k = 0; k < 9; k++) { a += 0.5 + r() * 0.5; rr = Math.min(R * 0.85, Math.max(0.05, rr + (r() - 0.5) * 0.25)); pts.push(new T.Vector3(Math.cos(a) * rr, y + (r() * 0.12) + (1 - rr / R) * 0.12, Math.sin(a) * rr)); }
    g.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, thick || 0.018, 6), mt));
  }
}
function glass(liquid, h = 1.1, opts = {}) {
  const g = new T.Group(); const r = 0.36;
  g.add(lathe([[0, 0], [r * 0.82, 0], [r * 0.86, 0.06], [r, h], [r * 0.95, h], [r * 0.8, 0.09], [0, 0.09]], 64, mats.glass()));
  const lh = h * (opts.fill || 0.82);
  const lq = lathe([[0, 0.09], [r * 0.8, 0.09], [r * 0.79 + (r * 0.95 - r * 0.8) * (lh / h), lh], [0, lh]], 64, M('liq' + liquid, () => phys({ color: liquid, roughness: 0.1, clearcoat: 1, emissive: liquid, emissiveIntensity: 0.12 })));
  g.add(lq);
  if (opts.foam) { const f = mesh(new T.CylinderGeometry(r * 0.94, r * 0.92, 0.14, 48), M('foam', () => std({ color: 0xfbf6ea, roughness: 0.9 }))); f.position.y = lh + 0.06; g.add(f); }
  if (opts.ice) { const r2 = rng(3); for (let i = 0; i < 5; i++) { const c = mesh(new T.RoundedBoxGeometry(0.17, 0.17, 0.17, 2, 0.03), M('ice', () => phys({ color: 0xffffff, roughness: 0.1, transmission: 0.9, thickness: 0.2, transparent: true }))); c.position.set((r2() - 0.5) * 0.3, lh - 0.08 - r2() * 0.35, (r2() - 0.5) * 0.3); c.rotation.set(r2() * 3, r2() * 3, r2() * 3); g.add(c); } }
  if (opts.lemon) { const l = mesh(new T.CylinderGeometry(0.2, 0.2, 0.03, 32), [M('peel' + opts.lemon, () => std({ color: opts.lemon === 'kumquat' ? 0xf0a020 : 0xe9d030 })), M('lemf' + opts.lemon, () => std({ map: citrusTex(opts.lemon, opts.lemon === 'peach' ? '#ffb38a' : '#f3d64a', '#e0a020'), roughness: 0.3 })), M('lemf' + opts.lemon, () => std({}))]); l.rotation.set(0.2, 0, Math.PI / 2 - 0.3); l.position.set(r * 0.92, h - 0.06, 0); g.add(l); }
  if (opts.straw) { const s = mesh(new T.CylinderGeometry(0.025, 0.025, h * 1.15, 12), M('straw' + opts.straw, () => phys({ color: opts.straw, roughness: 0.3, clearcoat: 1 }))); s.position.set(-0.08, h * 0.62, 0.05); s.rotation.z = -0.18; g.add(s); }
  if (opts.bits) { const r2 = rng(9); for (let i = 0; i < 14; i++) { const b = mesh(new T.SphereGeometry(0.03, 8, 6), M('bit' + opts.bits, () => phys({ color: opts.bits, roughness: 0.3, clearcoat: 1 }))); b.position.set((r2() - 0.5) * 0.4, 0.12 + r2() * 0.08, (r2() - 0.5) * 0.4); g.add(b); } }
  return g;
}

/* ---------- định nghĩa món ---------- */
function brothDish(kinds, extras) {
  return () => {
    const g = new T.Group(); const p = pot(); g.add(p);
    const R = p.userData.R, y = p.position.y + p.userData.surface;
    brothSurface(g, kinds, R, y);
    extras(g, R, y + 0.012);
    steam(g, 26, R * 0.8, y);
    g.userData.bubbles = makeBubbles(g, R, y, kinds);
    return g;
  };
}
function makeBubbles(g, R, y, kinds) {
  const mt = M('bub', () => phys({ color: 0xffffff, roughness: 0, transmission: 0.9, transparent: true, opacity: 0.6, thickness: 0.02 }));
  const arr = []; const r = rng(5);
  for (let i = 0; i < 24; i++) { const b = mesh(new T.SphereGeometry(0.03 + r() * 0.03, 10, 8), mt, false); const a = r() * TAU, d = Math.sqrt(r()) * R * 0.85; b.position.set(Math.cos(a) * d, y, Math.sin(a) * d); b.userData = { ph: r(), base: y }; b.scale.setScalar(0.001); g.add(b); arr.push(b); }
  void kinds; return arr;
}
const leftHalf = (x, z) => x > 0.08 ? false : true; // không dùng: giữ hình học đơn giản
void leftHalf;
const inYang = (x, z, R) => { // true nếu thuộc nửa cay (phải + bụng)
  const dTop = Math.hypot(x, z + R / 2), dBot = Math.hypot(x, z - R / 2);
  if (dTop < R / 2) return false; if (dBot < R / 2) return true; return x > 0;
};

const DISHES = {
  uyenuong: brothDish(['bone', 'spicy'], (g, R, y) => {
    scatter(g, 14, R, y, 1, chili, (x, z) => inYang(x, z, R));
    scatter(g, 40, R, y, 2, pepper, (x, z) => inYang(x, z, R));
    scatter(g, 10, R, y, 3, goji, (x, z) => !inYang(x, z, R));
    scatter(g, 4, R, y, 4, jujube, (x, z) => !inYang(x, z, R));
    scatter(g, 5, R, y, 5, ginger, (x, z) => !inYang(x, z, R));
    scatter(g, 12, R, y, 6, scallion);
    scatter(g, 3, R, y, 7, anise, (x, z) => inYang(x, z, R));
  }),
  tuxuyen: brothDish(['spicy'], (g, R, y) => { scatter(g, 26, R, y, 11, chili); scatter(g, 80, R, y, 12, pepper); scatter(g, 5, R, y, 13, anise); scatter(g, 14, R, y, 14, scallion); }),
  namthanh: brothDish(['mushroom'], (g, R, y) => { scatter(g, 7, R, y - 0.08, 21, (r, i) => shiitake(0.8, i + 3)); scatter(g, 10, R, y, 22, goji); scatter(g, 4, R, y, 23, jujube); scatter(g, 10, R, y, 24, scallion); }),
  thai: brothDish(['tomyum'], (g, R, y) => { scatter(g, 6, R, y, 31, lemongrass); scatter(g, 3, R, y, 32, limeHalf); scatter(g, 10, R, y, 33, chili); scatter(g, 4, R, y - 0.08, 34, (r, i) => shiitake(0.6, i + 9)); scatter(g, 4, R, y, 35, () => { const s = shrimp(4); s.scale.setScalar(0.8); return s; }); }),
  cachua: brothDish(['tomato'], (g, R, y) => { scatter(g, 9, R, y - 0.04, 41, tomatoWedge); scatter(g, 18, R, y, 42, scallion); scatter(g, 4, R, y - 0.05, 43, () => tofu(2, true)); }),

  bomy: () => { const g = rectPlate(2.1, 1.2); fan(g, meatMat('bomy', ['#7e0f18', '#9e1d26', '#5f0a12'], '#f6ddd6', 170, false), 7, 0.09, 2, 0.75, 0.55, 1); return g; },
  wagyu: () => { const g = rectPlate(2.1, 1.2); fan(g, meatMat('wagyu', ['#9a1e28', '#b3343c', '#7e1620'], '#fff3ee', 380, false), 6, 0.09, 2, 0.75, 0.55, 9); const leaf = bokchoy(2); leaf.scale.setScalar(0.6); leaf.position.set(-0.75, 0.07, 0.3); g.add(leaf); return g; },
  bacbo: () => { const g = plate(1.15); const side = meatMat('bacbo', ['#a2242b', '#c03b40', '#851820'], '#fff0e8', 320, false), cap = M('capbo', () => phys({ map: spiralTex('spb', '#a8262e', '#fff0e8'), roughness: 0.45, clearcoat: 0.4 })); for (let i = 0; i < 10; i++) { const ro = roll(side, cap, 0.5, 0.12); const row = i % 5, lay = (i / 5) | 0; ro.rotation.x = Math.PI / 2; ro.position.set((row - 2) * 0.25, 0.19, (lay - 0.5) * 0.52); g.add(ro); } return g; },
  cuu: () => { const g = plate(1.15, true); const side = meatMat('cuu', ['#c45a5f', '#d8797a', '#a8434a'], '#fffaf2', 650, false), cap = M('capcuu', () => phys({ map: spiralTex('spc', '#c75e62', '#fffaf2'), roughness: 0.45, clearcoat: 0.4 })); for (let i = 0; i < 10; i++) { const ro = roll(side, cap, 0.5, 0.12); const a = i / 10 * TAU; ro.rotation.z = Math.PI / 2; ro.rotation.y = -a; ro.position.set(Math.cos(a) * 0.48, 0.2, Math.sin(a) * 0.48); g.add(ro); } return g; },
  heo: () => { const g = rectPlate(2.1, 1.2, false); fan(g, meatMat('heo', ['#d77f78', '#e3958c', '#c66a64'], '#fff6ee', 60, true), 7, 0.09, 2, 0.8, 0.5, 21); return g; },

  tom: () => { const g = plate(1.15, true); for (let i = 0; i < 6; i++) { const s = shrimp(i + 1); const a = i / 6 * TAU; s.position.set(Math.cos(a) * 0.42, 0.07, Math.sin(a) * 0.42); s.rotation.y = -a + Math.PI / 2; g.add(s); } const l = limeHalf(); l.position.set(0, 0.07, 0); g.add(l); return g; },
  muc: () => { const g = plate(1.1); const mt = M('muc', () => phys({ color: 0xf3e6d6, roughness: 0.25, clearcoat: 1, map: tex('muctx', 128, 128, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); noiseDots(c, w, h, 90, ['#c98a8a', '#e9c6c0'], 1, 3, 5, 0.5); }) })); const r = rng(4); for (let i = 0; i < 16; i++) { const m = mesh(new T.TorusGeometry(0.13, 0.04, 12, 32), mt); m.scale.y = 1.4; const a = r() * TAU, d = Math.sqrt(r()) * 0.55; m.position.set(Math.cos(a) * d, 0.12 + r() * 0.12, Math.sin(a) * d); m.rotation.set(Math.PI / 2 + (r() - 0.5) * 1.2, r() * 3, 0); g.add(m); } return g; },
  vien: () => { const g = bowl(0.8, 0.5); const kinds = ['fish', 'shrimp', 'beef', 'cheese', 'fish', 'shrimp']; const r = rng(2); for (let i = 0; i < 16; i++) { const b = ball(kinds[i % kinds.length], 0.12 + r() * 0.03, i); const a = r() * TAU, d = Math.sqrt(r()) * 0.45; b.position.set(Math.cos(a) * d, 0.2 + (1 - d / 0.45) * 0.18 + r() * 0.08, Math.sin(a) * d); g.add(b); } return g; },
  sodiep: () => { const g = rectPlate(2.1, 1.2); const r = rng(5); for (let i = 0; i < 5; i++) { const s = new T.Group(); const geo = new T.SphereGeometry(0.3, 40, 12, 0, TAU, 0, 1.2); const p = geo.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), a = Math.atan2(z, x); const f = 1 + Math.cos(a * 18) * 0.02; p.setX(k, x * f); p.setZ(k, z * f); } geo.computeVertexNormals(); const sh = mesh(geo, M('scallop', () => phys({ color: 0xe8c9a8, roughness: 0.45, clearcoat: 0.6, side: T.DoubleSide }))); sh.scale.y = 0.4; sh.rotation.x = Math.PI; sh.position.y = 0.12; s.add(sh); const meat = mesh(new T.CylinderGeometry(0.11, 0.12, 0.08, 24), M('scmeat', () => phys({ color: 0xfaf1e4, roughness: 0.2, clearcoat: 1 }))); meat.position.y = 0.12; s.add(meat); const roe = mesh(new T.CapsuleGeometry(0.04, 0.12, 4, 10), M('roe', () => phys({ color: 0xf2843a, roughness: 0.2, clearcoat: 1 }))); roe.rotation.z = Math.PI / 2; roe.position.set(0.05, 0.13, 0.12); s.add(roe); const sc = scallion(); sc.position.set(-0.04, 0.165, 0); s.add(sc); s.position.set((i - 2) * 0.38, 0.0, (r() - 0.5) * 0.25); g.add(s); } return g; },

  kimcham: () => { const g = rectPlate(2, 1.1, false); const e1 = enoki(3); e1.position.set(0, 0.07, -0.18); g.add(e1); const e2 = enoki(9); e2.position.set(0.05, 0.07, 0.2); e2.rotation.y = 0.15; g.add(e2); return g; },
  namtonghop: () => { const g = plate(1.15); const r = rng(8); for (let i = 0; i < 7; i++) { const m = shiitake(0.9 + r() * 0.3, i + 20); const a = i / 7 * TAU; m.position.set(Math.cos(a) * 0.5, 0.07, Math.sin(a) * 0.5); g.add(m); } const e = enoki(4); e.scale.setScalar(0.7); e.position.y = 0.09; g.add(e); return g; },
  dauhu: () => { const g = plate(1.05, true); const r = rng(3); for (let i = 0; i < 9; i++) { const t = tofu(i, i % 3 === 0); const x = (i % 3 - 1) * 0.36, z = ((i / 3 | 0) - 1) * 0.36; t.position.set(x, 0.07, z); t.rotation.y = (r() - 0.5) * 0.3; g.add(t); } const sc = scallion(); sc.position.set(0, 0.3, 0); g.add(sc); return g; },
  rau: () => { const g = rectPlate(2.1, 1.2, false); for (let i = 0; i < 3; i++) { const b = bokchoy(i + 5); b.position.set(0, 0.07 + i * 0.03, (i - 1) * 0.32); b.rotation.y = (i - 1) * 0.15; g.add(b); } return g; },
  ngo: () => { const g = plate(1, true); for (let i = 0; i < 4; i++) { const c = corn(); c.position.set((i % 2 - 0.5) * 0.48, 0.07 + (i > 1 ? 0.0 : 0), (i < 2 ? -0.2 : 0.2)); c.rotation.y = 0.3; g.add(c); } return g; },

  mikeo: () => { const g = bowl(0.8, 0.5, mats.ceramicBlack()); noodles(g, 34, 0.55, 0.14, 0xf2e2b0, 3); const sc = scallion(); sc.position.set(0.1, 0.42, 0); g.add(sc); return g; },
  mien: () => { const g = bowl(0.8, 0.5); noodles(g, 40, 0.55, 0.14, 0xd8cfc2, 6, 0.012); return g; },

  tratac: () => glass(0xe4a12a, 1.1, { ice: true, lemon: 'kumquat', straw: 0x1f8a4c }),
  tradao: () => glass(0xf3a679, 1.1, { ice: true, lemon: 'peach', straw: 0xff4d6d, bits: 0xffc090 }),
  bia: () => glass(0xf2b23a, 1.15, { foam: true, fill: 0.78 }),
  khucbach: () => { const g = bowl(0.62, 0.42, mats.glass()); const syr = mesh(new T.CylinderGeometry(0.5, 0.3, 0.22, 48), M('syrup', () => phys({ color: 0xfff2d8, transmission: 0.7, roughness: 0.05, transparent: true, opacity: 0.6 })), false); syr.position.y = 0.17; g.add(syr); const r = rng(2); const cols = [0xf8f3e6, 0xb9e4a0, 0xf6c2c8]; for (let i = 0; i < 9; i++) { const c = mesh(new T.RoundedBoxGeometry(0.16, 0.16, 0.16, 2, 0.02), M('kb' + i % 3, () => phys({ color: cols[i % 3], roughness: 0.2, clearcoat: 1 }))); c.position.set((r() - 0.5) * 0.55, 0.24 + r() * 0.1, (r() - 0.5) * 0.55); c.rotation.set(r(), r(), r()); g.add(c); } for (let i = 0; i < 3; i++) { const l = mesh(new T.SphereGeometry(0.1, 16, 12), M('lychee', () => phys({ color: 0xfbf7f0, roughness: 0.1, transmission: 0.4, clearcoat: 1 }))); l.position.set((i - 1) * 0.2, 0.33, 0.12); g.add(l); } return g; },
};

/* ---------- dựng cảnh ---------- */
let envTex = null;
function setupRenderer(canvas, w, h, keep) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!keep });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(w, h, false);
  r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
  r.physicallyCorrectLights = true; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  if (!envTex) { const pm = new T.PMREMGenerator(r); envTex = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; }
  return r;
}
function makeScene(bg) {
  const s = new T.Scene(); s.environment = envTex;
  const c = new T.Color(bg || '#1a0f0b'); s.background = c; s.fog = new T.Fog(c, 6, 11);
  const key = new T.DirectionalLight(0xfff1dc, 3.2); key.position.set(2.5, 5, 2.2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 6; key.shadow.bias = -0.0004; const sc = key.shadow.camera; sc.left = sc.bottom = -3; sc.right = sc.top = 3; s.add(key);
  const rim = new T.DirectionalLight(0xffb070, 1.2); rim.position.set(-3, 2.5, -3); s.add(rim);
  s.add(new T.HemisphereLight(0xfff3e0, 0x2a140a, 0.5));
  const table = mesh(new T.CircleGeometry(9, 64), mats.wood(), false); table.rotation.x = -Math.PI / 2; s.add(table);
  return s;
}
let fogScene = null;
function frame(cam, obj, angle = 0.62, dist = 1) {
  const box = new T.Box3(); obj.updateMatrixWorld(true); obj.traverse(o => { if (o.isMesh && !o.isSprite && o.geometry) { o.geometry.computeBoundingBox(); const b = o.isInstancedMesh ? new T.Box3().setFromObject(o) : o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); box.union(b); } });
  const sph = box.getBoundingSphere(new T.Sphere());
  const d = sph.radius / Math.sin(cam.fov * Math.PI / 360) * 1.02 * dist;
  cam.position.set(0, sph.center.y + Math.sin(angle) * d, Math.cos(angle) * d);
  cam.lookAt(sph.center); cam.near = 0.05; cam.far = 80; cam.updateProjectionMatrix();
  if (fogScene && fogScene.fog) { fogScene.fog.near = d * 1.15; fogScene.fog.far = d * 3.2; }
  return sph;
}
function animateFX(obj, t, dt) {
  const st = obj.userData.steam;
  if (st) st.forEach(s => { const u = s.userData; u.life += dt * u.sp; if (u.life > 1) { u.life = 0; u.a = Math.random() * TAU; } s.visible = true; s.position.set(Math.cos(u.a) * u.rr, obj.userData.steamY + 0.1 + u.life * 1.6, Math.sin(u.a) * u.rr + Math.sin(t + u.a) * 0.05); s.scale.setScalar(u.sz * (0.5 + u.life)); s.material.opacity = Math.sin(u.life * Math.PI) * 0.35; });
  const b = obj.userData.bubbles;
  if (b) b.forEach(x => { const p = ((t * 0.6 + x.userData.ph) % 1); x.scale.setScalar(p < 0.8 ? 0.4 + p : Math.max(0.001, (1 - p) * 5)); x.position.y = x.userData.base + 0.005; });
}

/* thumbnail: dựng một lần, lưu dataURL */
let thumbR = null, thumbCanvas = null;
const thumbCache = {};
function thumbnail(key, w = 560, h = 420, bg) {
  const ck = key + w + 'x' + h + (bg || '');
  if (thumbCache[ck]) return thumbCache[ck];
  if (!DISHES[key]) return '';
  if (!thumbR) { thumbCanvas = document.createElement('canvas'); thumbR = setupRenderer(thumbCanvas, w, h, true); }
  thumbR.setSize(w, h, false);
  const s = makeScene(bg || '#1c110c'); const o = DISHES[key](); s.add(o);
  animateFX(o, 0.7, 0);
  if (o.userData.steam) o.userData.steam.forEach(x => x.visible = false);
  const cam = new T.PerspectiveCamera(32, w / h); fogScene = s; frame(cam, o, 0.8, 0.82);
  thumbR.render(s, cam);
  const url = thumbCanvas.toDataURL('image/jpeg', 0.86);
  dispose(s);
  return (thumbCache[ck] = url);
}
function dispose(scene) { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }

/* viewer tương tác 360° */
function Viewer(canvas, opts = {}) {
  const w = canvas.clientWidth || 600, h = canvas.clientHeight || 450;
  const r = setupRenderer(canvas, w, h, false);
  const scene = makeScene(opts.bg); const cam = new T.PerspectiveCamera(32, w / h);
  const ctr = new T.OrbitControls(cam, canvas);
  ctr.enableDamping = true; ctr.dampingFactor = 0.08; ctr.autoRotate = true; ctr.autoRotateSpeed = 2.2; ctr.enablePan = false;
  ctr.minPolarAngle = 0.15; ctr.maxPolarAngle = 1.42;
  let obj = null, raf = 0, last = performance.now(), home = null, alive = true;
  function load(key) {
    if (obj) { scene.remove(obj); obj.traverse(o => o.geometry && o.geometry.dispose()); }
    obj = DISHES[key] ? DISHES[key]() : null; if (!obj) return;
    scene.add(obj); fogScene = scene; const sph = frame(cam, obj, 0.6, 1.0); scene.fog.far = 1e4; ctr.target.copy(sph.center);
    ctr.minDistance = sph.radius * 1.3; ctr.maxDistance = sph.radius * 5; home = cam.position.clone(); ctr.update();
  }
  function resize() { const W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return; r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  function loop(now) { if (!alive) return; if (!canvas.offsetParent || document.hidden) { last = now; raf = requestAnimationFrame(loop); return; } const dt = Math.min(0.05, (now - last) / 1000); last = now; ctr.update(); if (obj) animateFX(obj, now / 1000, dt); r.render(scene, cam); raf = requestAnimationFrame(loop); }
  raf = requestAnimationFrame(loop);
  return {
    load, controls: ctr,
    setAuto(v) { ctr.autoRotate = v; },
    reset() { if (home) { cam.position.copy(home); ctr.update(); } },
    view(kind) { const t = ctr.target, d = cam.position.distanceTo(t); const a = kind === 'top' ? 0.12 : kind === 'side' ? 1.38 : 0.95; const az = Math.atan2(cam.position.x - t.x, cam.position.z - t.z); cam.position.set(t.x + Math.sin(a) * Math.sin(az) * d, t.y + Math.cos(a) * d, t.z + Math.sin(a) * Math.cos(az) * d); ctr.update(); },
    zoom(f) { const t = ctr.target; const v = cam.position.clone().sub(t).multiplyScalar(f); const L = Math.min(ctr.maxDistance, Math.max(ctr.minDistance, v.length())); cam.position.copy(t).add(v.setLength(L)); ctr.update(); },
    destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); ctr.dispose(); dispose(scene); r.dispose(); },
  };
}

/* cảnh bàn tiệc cho ảnh bìa nhà hàng */
function Spread(canvas, bg) {
  const w = canvas.clientWidth || 800, h = canvas.clientHeight || 500;
  const r = setupRenderer(canvas, w, h, false); const scene = makeScene(bg || '#140a07'); scene.fog.near = 12; scene.fog.far = 30; r.toneMappingExposure = 1.15;
  const items = [['uyenuong', 0, 0, 1], ['bomy', -2.7, 0.9, 0.85], ['tom', 2.6, 0.9, 0.85], ['rau', -2.5, -1.5, 0.75], ['vien', 2.4, -1.4, 0.8], ['tratac', 3.9, -0.2, 0.8], ['kimcham', -0.3, 2.4, 0.75]];
  const objs = items.map(([k, x, z, s]) => { const o = DISHES[k](); o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = x * 0.3; scene.add(o); return o; });
  const lamp = new T.PointLight(0xffb070, 60, 14, 2); lamp.position.set(0, 4, 0); scene.add(lamp);
  const cam = new T.PerspectiveCamera(34, w / h);
  let t0 = performance.now(), raf = 0, alive = true, last = t0;
  function resize() { const W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return; r.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function loop(now) { if (!alive) return; const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now; const a = still ? 0.4 : 0.4 + t * 0.05; const narrow = cam.aspect < 1; const d = narrow ? 11 : 8; cam.position.set(Math.sin(a) * d, narrow ? 6.5 : 4.6, Math.cos(a) * d); cam.lookAt(0, 0.2, 0); objs.forEach(o => animateFX(o, t, dt)); r.render(scene, cam); raf = requestAnimationFrame(loop); }
  raf = requestAnimationFrame(loop);
  return { setBg(c) { const col = new T.Color(c); scene.background = col; scene.fog.color = col; }, destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); dispose(scene); r.dispose(); } };
}

function supported() { try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; } }

window.Food3D = { DISHES, thumbnail, Viewer, Spread, supported, keys: Object.keys(DISHES) };
})();
