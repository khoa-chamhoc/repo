/* Hoả Vân: app khách (iPad tại bàn) + app quản lý/thu ngân, dùng chung Store. */
(function () {
'use strict';
const D = window.HV_DATA, S = window.Store, F = window.Food3D;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(+n || 0).toLocaleString('vi-VN') + 'đ';
const fmtK = n => { n = +n || 0; return Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tr' : Math.round(n / 1000).toLocaleString('vi-VN') + 'k'; };
const pad = D.pad, ymd = D.ymd;
const hm = t => { const d = new Date(+t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const dt = t => { const d = new Date(+t); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + hm(t); };
const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'vừa xong' : m < 60 ? m + ' phút trước' : Math.floor(m / 60) + ' giờ ' + (m % 60) + ' phút'; };
const tName = t => t === 'MV' ? 'Mang về' : 'Bàn ' + t;
const WEEK = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const MN = { cash: 'Tiền mặt', bank: 'Chuyển khoản', card: 'Thẻ' };
const CALLS = { staff: 'Gọi nhân viên', broth: 'Thêm nước lẩu', tools: 'Thêm chén đũa', bill: 'Yêu cầu thanh toán' };
const ST = { new: 'Chờ bếp nhận', cooking: 'Đang chuẩn bị', served: 'Đã lên món', paid: 'Đã thanh toán', void: 'Đã huỷ' };
function lsGet(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* */ } }
function toast(m, ms) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = 'none', ms || 3200); }
const show = id => $(id).classList.add('on');
const hide = id => $(id).classList.remove('on');
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); }

/* ================= Dữ liệu hợp nhất ================= */
function merged(col, defaults) {
  const map = {}; defaults.forEach(d => map[d.id] = Object.assign({}, d));
  Object.entries(S.raw(col)).forEach(([id, doc]) => { if (doc._del) { delete map[id]; return; } map[id] = Object.assign({}, map[id] || {}, doc, { id }); });
  return Object.values(map);
}
const cfg = () => Object.assign({}, D.CONFIG, S.get('config', 'main') || {});
const catIdx = id => { const i = D.CATS.findIndex(c => c.id === id); return i < 0 ? 99 : i; };
const menu = () => merged('menu', D.MENU).sort((a, b) => catIdx(a.cat) - catIdx(b.cat) || (a.order || 0) - (b.order || 0));
const promos = () => merged('promos', D.defaultPromos(new Date()));
const item = id => menu().find(m => m.id === id);
const media = id => { const m = id && S.get('media', id); return m ? m.data : ''; };
const themeKey = () => { const c = cfg(); return c.theme === 'auto' || !D.THEMES[c.theme] ? D.autoTheme(new Date()) : c.theme; };
const orders = () => S.all('orders');
const openOrders = tb => orders().filter(o => (tb == null || String(o.table) === String(tb)) && o.status !== 'paid' && o.status !== 'void').sort((a, b) => a.t - b.t);
const openCalls = () => S.all('calls').filter(c => !c.done).sort((a, b) => a.t - b.t);
const bills = () => S.all('bills').sort((a, b) => b.t - a.t);

/* ================= Khuyến mãi & tính tiền ================= */
function promoActive(p, now) {
  if (!p.on) return false; const s = ymd(now);
  if (p.from && s < p.from) return false; if (p.to && s > p.to) return false;
  if (p.days && p.days.length && !p.days.includes(now.getDay())) return false;
  if (p.h1 && p.h2) { const t = pad(now.getHours()) + ':' + pad(now.getMinutes()); if (t < p.h1 || t >= p.h2) return false; }
  return true;
}
function promoState(p, now) {
  if (!p.on) return ['offp', 'Đang tắt']; const s = ymd(now);
  if (p.to && s > p.to) return ['end', 'Đã kết thúc']; if (p.from && s < p.from) return ['soon', 'Sắp diễn ra'];
  return promoActive(p, now) ? ['run', 'Đang áp dụng'] : ['soon', 'Trong đợt, chờ giờ/ngày'];
}
function promoScope(p) {
  if (p.scope === 'bill') return 'Toàn hoá đơn' + (p.min ? ' từ ' + fmt(p.min) : '');
  if (p.scope === 'cat') { const c = D.CATS.find(x => x.id === p.target); return 'Danh mục ' + (c ? c.name : p.target); }
  const it = item(p.target); return 'Món ' + (it ? it.name : p.target);
}
const promoValue = p => p.type === 'pct' ? '−' + p.value + '%' : '−' + fmt(p.value);
function priceOf(it, now) {
  now = now || new Date(); let price = it.price, best = null;
  promos().forEach(p => {
    if (!promoActive(p, now)) return;
    if (!((p.scope === 'item' && p.target === it.id) || (p.scope === 'cat' && p.target === it.cat))) return;
    const v = p.type === 'pct' ? Math.round(it.price * (1 - p.value / 100) / 1000) * 1000 : Math.max(0, it.price - p.value);
    if (v < price) { price = v; best = p; }
  });
  return { price, orig: it.price, promo: best };
}
function calc(lines, opt) {
  opt = opt || {}; const now = new Date(), c = cfg();
  const sub = lines.reduce((a, l) => a + l.price * l.qty, 0), orig = lines.reduce((a, l) => a + (l.orig || l.price) * l.qty, 0), cost = lines.reduce((a, l) => a + (l.cost || 0) * l.qty, 0);
  const elig = promos().filter(p => p.scope === 'bill' && promoActive(p, now) && sub >= (p.min || 0)).map(p => ({ p, d: p.type === 'pct' ? Math.round(sub * p.value / 100) : Math.min(sub, p.value) })).sort((a, b) => b.d - a.d);
  let pick = null; const pid = opt.promo || 'auto';
  if (pid === 'auto') pick = elig[0] || null; else if (pid !== 'none') pick = elig.find(e => e.p.id === pid) || null;
  const billDisc = pick ? pick.d : 0, extraPct = +opt.extra || 0, extra = Math.round((sub - billDisc) * extraPct / 100);
  const net = Math.max(0, sub - billDisc - extra), vat = Math.round(net * (+c.vat || 0) / 100);
  return { sub, orig, itemDisc: orig - sub, cost, elig, promo: pick ? { id: pick.p.id, name: pick.p.name } : null, billDisc, extraPct, extra, net, vat, vatPct: +c.vat || 0, total: net + vat, profit: net - cost };
}
function mergeLines(list) {
  const m = {}; list.forEach(o => (o.items || []).forEach(l => { const k = l.id + '|' + l.price; if (!m[k]) m[k] = Object.assign({}, l, { qty: 0, note: '' }); m[k].qty += +l.qty || 0; if (l.note) m[k].note = (m[k].note ? m[k].note + '; ' : '') + l.note; }));
  return Object.values(m).filter(l => l.qty > 0);
}

/* ================= Ảnh món: 3D render, có cache ================= */
const TV = 'v3';
const thumbs = {}; const queue = []; let qBusy = false;
const can3D = F && F.supported();
function thumbFor(it) {
  if (it.photo) { const p = media(it.photo); if (p) return p; }
  const key = it.model || it.id; if (thumbs[key]) return thumbs[key];
  const c = lsGet('hv:thumb:' + TV + ':' + key, ''); if (c) return (thumbs[key] = c);
  if (can3D && F.DISHES[key] && !queue.includes(key)) { queue.push(key); pump(); }
  return '';
}
function pump() {
  if (qBusy || !queue.length) return; qBusy = true;
  setTimeout(() => {
    const key = queue.shift();
    try { const url = F.thumbnail(key, 520, 390); thumbs[key] = url; lsSet('hv:thumb:' + TV + ':' + key, url); $$('img[data-th="' + key + '"]').forEach(i => { i.src = url; }); } catch (e) { console.warn('thumb', key, e); }
    qBusy = false; pump();
  }, 40);
}
const PH = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="#2a1712"/></svg>');
const stockId = it => { const p = D.PHOTOS[it.model || it.id] || D.PHOTOS[it.id]; return p ? p[0] : ''; };
const photoSrc = (it, w, h) => { const up = it.photo && media(it.photo); if (up) return up; const sid = stockId(it); return sid ? D.photoURL(sid, w, h) : ''; };
function img(it, cls, w) {
  w = w || 520; const h = Math.round(w * 0.75), c = cls ? `class="${cls}"` : '', key = esc(it.model || it.id);
  const up = it.photo && media(it.photo); if (up) return `<img ${c} src="${esc(up)}" alt="${esc(it.name)}" loading="lazy" decoding="async">`;
  const sid = stockId(it);
  if (sid) return `<img ${c} src="${D.photoURL(sid, w, h)}" srcset="${D.photoURL(sid, w, h)} 1x, ${D.photoURL(sid, w * 2, h * 2)} 2x" data-fb="${key}" alt="${esc(it.name)}" loading="lazy" decoding="async" onload="this.classList.add('ld')" onerror="HV_fb(this)">`;
  const src = thumbFor(it); return `<img ${c} src="${esc(src || PH)}" data-th="${key}" alt="${esc(it.name)}" loading="lazy">`;
}
window.HV_fb = el => { el.onerror = null; el.removeAttribute('srcset'); const k = el.dataset.fb; el.dataset.th = k; el.src = thumbFor({ id: k, model: k }) || PH; };
/* VietQR động: thêm số tiền (54) + nội dung (62/08), tính lại CRC (63) */
function crc16(str) { let c = 0xFFFF; for (let i = 0; i < str.length; i++) { c ^= str.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, '0'); }
function tlv(s) { const o = {}; let i = 0; while (i + 4 <= s.length) { const t = s.substr(i, 2), n = +s.substr(i + 2, 2); o[t] = s.substr(i + 4, n); i += 4 + n; } return o; }
const enc = (t, v) => t + String(v.length).padStart(2, '0') + v;
function vietQR(amount, note) {
  const base = cfg().bankQR; if (!base) return '';
  const o = tlv(base); delete o['63']; o['01'] = amount > 0 ? '12' : '11';
  if (amount > 0) o['54'] = String(Math.round(amount)); else delete o['54'];
  const nt = String(note || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, 25);
  if (nt) o['62'] = enc('08', nt); else delete o['62'];
  const body = Object.keys(o).sort().map(k => enc(k, o[k])).join('') + '6304';
  return body + crc16(body);
}
function qrSVG(payload) {
  if (!payload || !window.qrcode) return '<div class="note">Chưa cài mã QR ngân hàng.</div>';
  const q = window.qrcode(0, 'M'); q.addData(payload); q.make(); const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return `<svg class="qr" viewBox="-4 -4 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="Mã QR chuyển khoản"><rect x="-4" y="-4" width="${n + 8}" height="${n + 8}" fill="#fff"/><path d="${d}" fill="#0b1f17"/></svg>`;
}
function bankBox(amount, note) {
  const c = cfg();
  return `<div class="bankqr"><div class="bqh"><span class="vcb">${esc(c.bankName || 'Ngân hàng')}</span><span class="napas">VietQR · Napas 247</span></div>${qrSVG(vietQR(amount, note))}<div class="bqi"><b>${esc(c.bankHolder || '')}</b><span>${esc(c.bankAcc || '')}</span>${amount > 0 ? `<strong>${fmt(amount)}</strong>` : ''}<small>Nội dung: ${esc(String(note || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase())}</small></div><p class="mut sm" style="margin:0;text-align:center">Mở app ngân hàng bất kỳ, quét mã: số tiền và nội dung được điền sẵn.</p></div>`;
}

/* ================= Định tuyến ================= */
let route = '';
function go(r) { if (location.hash !== '#' + r) location.hash = r; else onRoute(); }
function onRoute() {
  const h = location.hash.slice(1);
  route = h === 'ban' ? 'kiosk' : h === 'admin' ? 'admin' : 'home';
  $('#home').hidden = route !== 'home'; $('#kiosk').hidden = route !== 'kiosk'; $('#admin').hidden = !(route === 'admin' && adminOK);
  if (route === 'home') renderHome();
  if (route === 'kiosk') kioskEnter(); else kioskLeave();
  if (route === 'admin') { if (!adminOK) { $('#home').hidden = false; renderHome(); askPin(ok => { if (ok) { adminOK = true; sessionStorage.setItem('hvA', '1'); onRoute(); } else go(''); }); } else adminEnter(); }
}
function renderHome() {
  const c = cfg(); const sel = $('#homeTable'); const cur = lsGet('hv:table', '1');
  sel.innerHTML = Array.from({ length: +c.tables || 16 }, (_, i) => `<option value="${i + 1}" ${String(i + 1) === cur ? 'selected' : ''}>Bàn ${i + 1}</option>`).join('');
  $('#home h1').textContent = c.name + ' · Hệ thống gọi món';
}
function syncUI() {
  const on = S.online(), st = S.status, mode = st.mode;
  const txt = mode === 'firebase' ? (on ? 'Đã kết nối Firebase · đồng bộ thời gian thực' : 'Đang kết nối Firebase…')
    : on ? 'Đang đồng bộ thời gian thực (' + Object.entries(st.brokers).filter(([, v]) => v === 'online').length + '/' + Object.keys(st.brokers).length + ' máy chủ)'
      : Object.values(st.brokers).some(v => v === 'connecting') ? 'Đang kết nối máy chủ đồng bộ…' : 'Ngoại tuyến · dữ liệu lưu trên máy, tự gửi khi có mạng';
  $$('[data-sync-dot]').forEach(d => d.className = 'dot ' + (on ? 'on' : 'off'));
  $$('[data-sync-text]').forEach(d => d.textContent = txt);
}

/* ================= PIN ================= */
let pinCb = null, pinVal = '';
function askPin(cb, title) {
  pinCb = cb; pinVal = ''; $('#pinTitle').textContent = title || 'Nhập mã PIN quản lý'; $('#pinErr').textContent = '';
  $('#pinPad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 'Xoá', 0, 'OK'].map(k => `<button data-pin="${k}">${k}</button>`).join('');
  pinDots(); show('#mPin');
}
function pinDots() { $$('#pinDots i').forEach((d, i) => d.classList.toggle('f', i < pinVal.length)); }
async function pinKey(k) {
  if (k === 'Xoá') pinVal = pinVal.slice(0, -1); else if (k !== 'OK' && pinVal.length < 4) pinVal += k;
  pinDots();
  if (pinVal.length === 4 || k === 'OK') {
    const h = await sha(pinVal);
    if (h === cfg().pin) { hide('#mPin'); const cb = pinCb; pinCb = null; cb && cb(true); }
    else { $('#pinErr').textContent = 'Sai mã PIN.'; pinVal = ''; pinDots(); }
  }
}

/* ================= THEME & HIỆU ỨNG ================= */
let fxRaf = 0, fxKind = '', fxParts = [];
function applyTheme(key, root) {
  const th = D.THEMES[key] || D.THEMES.default; root = root || $('#kiosk');
  Object.entries(th.vars).forEach(([k, v]) => root.style.setProperty(k, v));
  const dc = D.DECOR[key] || {}; ['tl', 'tr', 'bl', 'br'].forEach(p => { const el = $('#decor .' + p); if (el) el.innerHTML = dc[p] || ''; });
  document.querySelector('meta[name=theme-color]').content = th.vars['--kbg'];
  if (fxKind !== th.fx) { fxKind = th.fx; startFx(); }
  if (spread) spread.setBg(th.vars['--kbg']);
}
function startFx() {
  cancelAnimationFrame(fxRaf); const cv = $('#fx'); if (!cv) return; const g = cv.getContext('2d');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { g.clearRect(0, 0, cv.width, cv.height); return; }
  const N = { snow: 36, petal: 18, star: 28, leaf: 14, ember: 20 }[fxKind] || 18;
  const R = () => Math.random();
  fxParts = Array.from({ length: N }, () => ({ x: R(), y: R(), s: 0.5 + R(), v: 0.3 + R() * 0.7, a: R() * 6.28, w: R() * 2 - 1 }));
  let last = performance.now();
  const loop = (now) => {
    if (route !== 'kiosk' || document.hidden || $('#mDish.on')) { fxRaf = requestAnimationFrame(loop); last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(1.5, devicePixelRatio || 1);
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    fxParts.forEach(p => {
      const up = fxKind === 'ember' || fxKind === 'star';
      p.y += (up ? -1 : 1) * p.v * dt * (fxKind === 'star' ? 0.01 : 0.06); p.x += Math.sin(now / 1500 + p.a) * dt * 0.01 * p.w; p.a += dt;
      if (p.y > 1.05) { p.y = -0.05; p.x = R(); } if (p.y < -0.05) { p.y = 1.05; p.x = R(); }
      const x = p.x * W, y = p.y * H;
      g.save(); g.translate(x, y);
      if (fxKind === 'snow') { g.globalAlpha = 0.75; g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 1.5 + p.s * 2.2, 0, 6.28); g.fill(); }
      else if (fxKind === 'petal') { g.rotate(p.a); g.globalAlpha = 0.85; g.fillStyle = p.w > 0 ? '#ffd23c' : '#ffb3c1'; g.beginPath(); g.ellipse(0, 0, 3 + p.s * 3, 2 + p.s * 1.5, 0, 0, 6.28); g.fill(); }
      else if (fxKind === 'star') { g.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(now / 900 + p.a * 3)); g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(0, 0, 0.8 + p.s * 1.3, 0, 6.28); g.fill(); }
      else if (fxKind === 'leaf') { g.rotate(p.a * 1.5); g.globalAlpha = 0.85; g.fillStyle = p.w > 0 ? '#ff7a1a' : '#8a3fd1'; g.beginPath(); g.moveTo(0, -6 * p.s); g.quadraticCurveTo(5 * p.s, 0, 0, 6 * p.s); g.quadraticCurveTo(-5 * p.s, 0, 0, -6 * p.s); g.fill(); }
      else { g.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(now / 700 + p.a)); g.fillStyle = '#ff9a3c'; g.beginPath(); g.arc(0, 0, 0.8 + p.s * 1.4, 0, 6.28); g.fill(); }
      g.restore();
    });
    fxRaf = requestAnimationFrame(loop);
  };
  fxRaf = requestAnimationFrame(loop);
}

/* ================= KIOSK ================= */
let table = lsGet('hv:table', '1'), cart = [], kCat = D.CATS[0].id, spread = null, viewer = null, dItem = null, dQty = 1, idleT = 0, hadOpen = false, lastTheme = '';
function kioskEnter() {
  table = lsGet('hv:table', '1');
  try { cart = JSON.parse(sessionStorage.getItem('hv:cart:' + table) || '[]'); } catch (e) { cart = []; }
  applyTheme(themeKey()); lastTheme = themeKey();
  renderKiosk(); showWelcome(true);
  hadOpen = openOrders(table).length > 0;
}
function kioskLeave() { if (spread) { spread.destroy(); spread = null; } }
function saveCart() { try { sessionStorage.setItem('hv:cart:' + table, JSON.stringify(cart)); } catch (e) { /* */ } }
function showWelcome(on) {
  $('#welcome').hidden = !on; $('#kiosk').classList.toggle('inmenu', !on);
  const c = cfg(), hero = media(c.hero);
  if (on) {
    const hi = $('#heroImg'), hs = hero || D.photoURL(D.HERO[0][0], 1600, 1000);
    if (hi.getAttribute('src') !== hs) { hi.classList.remove('ld'); hi.onload = () => hi.classList.add('ld'); hi.src = hs; if (!hero) hi.srcset = D.photoURL(D.HERO[0][0], 1600, 1000) + ' 1x, ' + D.photoURL(D.HERO[0][0], 2600, 1625) + ' 2x'; else hi.removeAttribute('srcset'); }
    hi.hidden = false; $('#heroCanvas').hidden = true;
    $('#wGal').innerHTML = ['uyenuong', 'wagyu', 'tom'].map(k => { const m = item(k); return m ? `<button data-open="${k}" data-go="1">${img(m, '', 360)}<span>${esc(m.name)}</span></button>` : ''; }).join('');
  } else if (spread) { spread.destroy(); spread = null; }
}
function renderKiosk() {
  const c = cfg(), th = D.THEMES[themeKey()], now = new Date();
  $('#kName').textContent = c.name; $('#kTable').textContent = tName(table); $('#cTable').textContent = tName(table);
  $('#wGreet').textContent = th.greet; $('#wName').textContent = c.name; $('#wTag').textContent = c.tagline; $('#wAbout').textContent = c.about;
  $('#wTable').textContent = tName(table);
  $('#wInfo').innerHTML = [['Địa chỉ', c.address], ['Giờ mở cửa', c.hours], ['Điện thoại', c.phone], ['Wi‑Fi', c.wifi]].filter(r => r[1]).map(([k, v]) => `<li><span>${k}</span><span>${esc(v)}</span></li>`).join('');
  const heroS = media(c.hero) || D.photoURL(D.HERO[0][0], 900, 520), heroS2 = media(c.hero) ? '' : D.photoURL(D.HERO[0][0], 1800, 1040) + ' 2x';
  $('#kInfo').innerHTML = `<div class="kiimg"><img src="${esc(heroS)}" ${heroS2 ? `srcset="${esc(heroS)} 1x, ${esc(heroS2)}"` : ''} alt="${esc(c.name)}" decoding="async" onload="this.classList.add('ld')"></div><div class="kitx"><p class="kig">${esc(th.greet)}</p><h2>${esc(c.name)}</h2><p class="kit">${esc(c.tagline || '')}</p><p class="kia">${esc(c.about || '')}</p><ul>${[['📍', c.address], ['🕘', c.hours], ['📞', c.phone], ['📶', c.wifi]].filter(r => r[1]).map(([k, v]) => `<li><span aria-hidden="true">${k}</span>${esc(v)}</li>`).join('')}</ul></div><span class="kitb">${esc(tName(table))}</span>`;
  const act = promos().filter(p => promoActive(p, now));
  $('#wPromos').innerHTML = act.map(p => `<div class="wpromo"><b>${esc(p.name)} · ${promoValue(p)}</b><span>${esc(p.desc || promoScope(p))}</span></div>`).join('');
  $('#pstrip').innerHTML = act.map(p => `<span class="pchip"><b>${esc(p.name)}</b> · ${esc(p.desc || promoScope(p))}</span>`).join('');
  const all = menu();
  $('#rail').innerHTML = D.CATS.map(ct => `<button data-kcat="${ct.id}" class="${ct.id === kCat ? 'on' : ''}">${esc(ct.name)}<span>${all.filter(m => m.cat === ct.id && m.on !== false).length}</span></button>`).join('');
  $('#kgrid').innerHTML = D.CATS.map(ct => {
    const list = all.filter(m => m.cat === ct.id); if (!list.length) return '';
    return `<section class="ksec" id="sec-${ct.id}"><h3>${esc(ct.name)}</h3><div class="grid">${list.map(m => card(m, now)).join('')}</div></section>`;
  }).join('');
  renderCartBadge(); renderOrdersBadge();
}
function card(m, now) {
  const pr = priceOf(m, now), off = m.on === false, q = cart.filter(l => l.id === m.id).reduce((a, l) => a + l.qty, 0);
  const pct = pr.price < pr.orig ? Math.round((1 - pr.price / pr.orig) * 100) : 0;
  return `<article class="dcard${off ? ' off' : ''}"><button class="dimg" data-open="${esc(m.id)}" aria-label="Xem ${esc(m.name)}">${img(m, '', 560)}${pct ? `<span class="bdisc">−${pct}%</span>` : ''}${q ? `<span class="bq">${q}</span>` : ''}</button>
  <div class="dbody"><h4>${esc(m.name)}</h4><div>${(m.tags || []).map(tagHTML).join('')}</div><p>${esc(m.desc)}</p><div class="drow"><span class="price">${off ? 'Tạm hết' : fmt(pr.price)}${pr.price < pr.orig && !off ? `<s>${fmt(pr.orig)}</s>` : ''}</span>${off ? '' : `<button class="addq" data-add="${esc(m.id)}" aria-label="Thêm ${esc(m.name)}">+</button>`}</div></div></article>`;
}
const TAGS = { best: 'Bán chạy', spicy: 'Cay', premium: 'Cao cấp', veg: 'Chay được' };
const tagHTML = t => TAGS[t] ? `<span class="tagc ${t}">${TAGS[t]}</span>` : '';
function addToCart(id, qty, note) {
  const m = item(id); if (!m || m.on === false) return;
  const l = cart.find(x => x.id === id && (x.note || '') === (note || ''));
  if (l) l.qty += qty; else cart.push({ id, qty, note: note || '' });
  saveCart(); renderCartBadge(); const b = $('.kbtn.cart'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
  $$('#kgrid [data-open="' + id + '"]').forEach(el => { let q = el.querySelector('.bq'); const n = cart.filter(x => x.id === id).reduce((a, x) => a + x.qty, 0); if (!q) { q = document.createElement('span'); q.className = 'bq'; el.appendChild(q); } q.textContent = n; });
}
function cartLines() {
  const now = new Date();
  return cart.map(l => { const m = item(l.id); if (!m) return null; const pr = priceOf(m, now); return { id: m.id, name: m.name, qty: l.qty, note: l.note, price: pr.price, orig: pr.orig, cost: +m.cost || 0, _m: m }; }).filter(Boolean);
}
function renderCartBadge() {
  const ls = cartLines(), n = ls.reduce((a, l) => a + l.qty, 0), c = calc(ls);
  $('#kCartCount').textContent = n; $('#kCartSum').textContent = n ? fmt(c.sub) : '';
  if ($('#cartD').classList.contains('on')) renderCart();
}
function renderCart() {
  const ls = cartLines();
  $('#cLines').innerHTML = ls.length ? ls.map((l, i) => `<div class="cl">${img(l._m, '', 160)}<div><b>${esc(l.name)}</b><small>${fmt(l.price)}${l.price < l.orig ? ' <s>' + fmt(l.orig) + '</s>' : ''}${l.note ? ' · ' + esc(l.note) : ''}</small></div><div class="q"><button data-cq="${i}" data-d="-1" aria-label="Bớt">−</button><span>${l.qty}</span><button data-cq="${i}" data-d="1" aria-label="Thêm">+</button></div></div>`).join('') : '<div class="empty">Giỏ đang trống.<br>Chạm vào món để xem 3D và thêm vào giỏ.</div>';
  const c = calc(ls);
  $('#cFoot').innerHTML = ls.length ? `${c.itemDisc ? `<div class="sum g"><span>Đã giảm theo khuyến mãi</span><span>−${fmt(c.itemDisc)}</span></div>` : ''}<div class="sum t"><span>Tạm tính</span><span>${fmt(c.sub)}</span></div><p class="mut sm" style="margin:0">Ưu đãi hoá đơn và VAT ${c.vatPct}% được tính khi thanh toán.</p><button class="btn p xl" data-act="sendOrder">Gửi bếp ${ls.reduce((a, l) => a + l.qty, 0)} món</button>` : '';
}
function renderOrdersBadge() {
  const op = openOrders(table); $('#kOrdCount').textContent = op.length ? op.reduce((a, o) => a + o.items.reduce((x, l) => x + l.qty, 0), 0) : '';
  if ($('#ordD').classList.contains('on')) renderOrders();
}
function renderOrders() {
  const op = openOrders(table);
  $('#oLines').innerHTML = op.length ? op.map(o => `<div class="oblock"><header><span>Lượt gọi lúc ${hm(o.t)}</span><span class="ost ${o.status}">${ST[o.status] || o.status}</span></header>${o.items.map(l => `<div class="oline"><span>${l.qty} × ${esc(l.name)}${l.note ? ' <small class="mut">(' + esc(l.note) + ')</small>' : ''}</span><span>${fmt(l.price * l.qty)}</span></div>`).join('')}</div>`).join('') : '<div class="empty">Bàn chưa gọi món nào.</div>';
  const c = calc(mergeLines(op));
  $('#oFoot').innerHTML = op.length ? `<div class="sum"><span>Tạm tính</span><span>${fmt(c.sub)}</span></div>${c.promo ? `<div class="sum g"><span>${esc(c.promo.name)}</span><span>−${fmt(c.billDisc)}</span></div>` : ''}<div class="sum"><span>VAT ${c.vatPct}%</span><span>${fmt(c.vat)}</span></div><div class="sum t"><span>Dự kiến</span><span>${fmt(c.total)}</span></div>${cfg().bankQR ? `<button class="btn xl qrbtn" data-act="kQR">Chuyển khoản bằng mã QR</button>` : ''}<button class="btn p xl" data-call="bill">Yêu cầu thanh toán</button>` : '';
}
function openDrawer(id) { $$('.drawer').forEach(d => d.classList.toggle('on', d.id === id)); $('#scrim').classList.add('on'); if (id === 'cartD') renderCart(); else if (id === 'ordD') renderOrders(); else if (id === 'chatD' && window.HVChat) window.HVChat.open(); }
function closeDrawers() { $$('.drawer').forEach(d => d.classList.remove('on')); $('#scrim').classList.remove('on'); }
function sendOrder() {
  const ls = cartLines(); if (!ls.length) return;
  const id = S.newId('o');
  S.set('orders', id, { table: String(table), t: Date.now(), status: 'new', src: 'table', items: ls.map(l => ({ id: l.id, name: l.name, qty: l.qty, note: l.note, price: l.price, orig: l.orig, cost: l.cost })) });
  cart = []; saveCart(); renderCartBadge(); closeDrawers(); renderKiosk(); hadOpen = true;
  $('#mABody').innerHTML = `<div class="sent"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#2f9e5b"/><path d="M28 52l14 14 30-32" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><h2>Đã gửi bếp!</h2><p class="mut">Món sẽ được mang lên trong ít phút. Bạn có thể xem trạng thái ở mục “Món đã gọi”.</p><button class="btn p big" data-act="close">Tiếp tục xem thực đơn</button></div>`;
  $('#mABody').parentElement.classList.add('kiosk-sheet'); show('#mA');
  if (!S.online()) toast('Đang mất kết nối: đơn đã lưu và sẽ tự gửi khi có mạng.', 5000);
}
function call(type) {
  const ex = openCalls().find(c => String(c.table) === String(table) && c.type === type);
  if (!ex) S.set('calls', S.newId('c'), { table: String(table), type, t: Date.now(), done: false });
  hide('#mCall'); hide('#mA'); closeDrawers(); toast(type === 'bill' ? 'Đã báo thu ngân. Nhân viên sẽ mang hoá đơn tới bàn.' : 'Đã báo nhân viên: ' + CALLS[type] + '.', 4200);
}
/* chi tiết món + 3D */
function openDish(id) {
  const m = item(id); if (!m) return; dItem = m; dQty = 1;
  const now = new Date(), pr = priceOf(m, now), c = D.CATS.find(x => x.id === m.cat);
  $('#dCat').textContent = c ? c.name : ''; $('#dName').textContent = m.name; $('#dDesc').textContent = m.desc || '';
  $('#dTags').innerHTML = (m.tags || []).map(tagHTML).join('');
  $('#dPrice').innerHTML = `${fmt(pr.price)}${pr.price < pr.orig ? `<s>${fmt(pr.orig)}</s><small>${esc(pr.promo.name)}</small>` : ''}`;
  $('#dNote').value = ''; $('#dQty').textContent = '1';
  $('#dAdd').disabled = m.on === false; $('#dAdd').textContent = m.on === false ? 'Món tạm hết' : 'Thêm vào giỏ · ' + fmt(pr.price);
  const photo = photoSrc(m, 1200, 900), has3d = can3D && F.DISHES[m.model || m.id];
  const dp = $('#dPhoto'); dp.classList.remove('ld'); dp.onload = () => dp.classList.add('ld'); dp.onerror = () => { dp.onerror = null; dp.removeAttribute('srcset'); dp.src = thumbFor(m) || PH; };
  const sid = !(m.photo && media(m.photo)) && stockId(m);
  if (sid) dp.srcset = D.photoURL(sid, 1200, 900) + ' 1x, ' + D.photoURL(sid, 2000, 1500) + ' 2x'; else dp.removeAttribute('srcset');
  dp.src = photo || thumbFor(m) || PH;
  dHas3d = has3d; setMode('photo'); $('#v3dBtn').hidden = true; $('#vm3d').hidden = !has3d;
  show('#mDish');
}
let dMode = 'photo', dHas3d = false;
const Spin = { raf: 0, tilt: 56, dy: null, a: 0, auto: true, fr: null, idx: -1, last: 0, hold: 0, dx: null };
function setMode(md) {
  const m = dItem; dMode = md; $('#mDish').classList.toggle('is3d', md !== 'photo');
  $('#dPhoto').hidden = md !== 'photo'; $('#spin').hidden = md !== 'spin'; $('#viewer').hidden = md !== '3d';
  $('#vctl').style.display = md === '3d' ? '' : 'none'; $('#dHint').hidden = md === 'photo'; $('#vmode').hidden = md === 'photo';
  $$('#vmode [data-vm]').forEach(b => b.classList.toggle('on', b.dataset.vm === md));
  $('#v3dBtn').textContent = md === 'photo' ? 'Xoay 360°' : 'Xem ảnh';
  if (md === 'spin' && m) spinStart(m); else cancelAnimationFrame(Spin.raf);
  if (md === '3d' && m) {
    requestAnimationFrame(() => { try { if (!viewer) viewer = F.Viewer($('#viewer')); viewer.load(m.model || m.id); viewer.setAuto(true); $$('#vctl [data-v=auto]').forEach(b => { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }); } catch (e) { console.warn(e); } });
  } else if (viewer) viewer.setAuto(false);
  if (md !== 'photo') { const h = $('#dHint'); h.textContent = md === 'spin' ? 'Kéo trái/phải để xoay · kéo lên/xuống để nghiêng đĩa' : 'Kéo để xoay 360° · Chụm hai ngón để phóng to'; h.style.opacity = 1; clearTimeout(h.t); h.t = setTimeout(() => h.style.opacity = 0, 3000); }
}
function set3D(on) { setMode(on ? 'spin' : 'photo'); }
/* Xoay 360° bằng ảnh thật: bộ ảnh chụp vòng quanh món (nếu admin đã tải) hoặc đĩa ảnh thật xoay trên bàn xoay */
function spinStart(m) {
  cancelAnimationFrame(Spin.raf);
  const fr = (m.spin || []).map(media).filter(Boolean);
  Spin.fr = fr.length >= 4 ? fr : null; Spin.a = 0; Spin.tilt = 56; Spin.auto = true; Spin.idx = -1; Spin.last = performance.now();
  const fi = $('#frames');
  if (Spin.fr) { fi.hidden = false; $('#tt').hidden = true; Spin.fr.forEach(u => { const i = new Image(); i.src = u; }); $('#spinLbl').textContent = 'Ảnh chụp thật · ' + Spin.fr.length + ' góc'; }
  else { fi.hidden = true; $('#tt').hidden = false; $('#disc').style.backgroundImage = 'url("' + (photoSrc(m, 1100, 1100) || thumbFor(m) || PH).replace(/"/g, '%22') + '")'; $('#spinLbl').textContent = 'Ảnh chụp thật trên bàn xoay'; }
  const loop = now => {
    if (dMode !== 'spin' || !$('#mDish').classList.contains('on')) return;
    const dt = Math.min(0.05, (now - Spin.last) / 1000); Spin.last = now;
    if (Spin.auto && now > Spin.hold) Spin.a += dt * (Spin.fr ? 40 : 22);
    if (Spin.fr) { const n = Spin.fr.length, k = Math.floor((((Spin.a % 360) + 360) % 360) / 360 * n) % n; if (k !== Spin.idx) { Spin.idx = k; fi.src = Spin.fr[k]; } }
    else $('#disc').style.transform = 'rotateX(' + Spin.tilt.toFixed(1) + 'deg) rotateZ(' + Spin.a.toFixed(2) + 'deg)';
    Spin.raf = requestAnimationFrame(loop);
  };
  Spin.raf = requestAnimationFrame(loop);
}
(function spinDrag() {
  const el = $('#spin'); if (!el) return;
  el.addEventListener('pointerdown', e => { Spin.dx = e.clientX; Spin.dy = e.clientY; Spin.hold = Infinity; el.setPointerCapture(e.pointerId); el.classList.add('grab'); });
  el.addEventListener('pointermove', e => { if (Spin.dx == null) return; Spin.a -= (e.clientX - Spin.dx) * (Spin.fr ? 0.6 : 0.45); Spin.dx = e.clientX; if (!Spin.fr) { Spin.tilt = Math.max(0, Math.min(72, Spin.tilt + (e.clientY - Spin.dy) * 0.25)); } Spin.dy = e.clientY; });
  const up = () => { if (Spin.dx == null) return; Spin.dx = null; Spin.hold = performance.now() + 2500; el.classList.remove('grab'); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
})();
function viewCtl(v, b) {
  if (!viewer) return;
  if (v === 'auto') { const on = !b.classList.contains('on'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); viewer.setAuto(on); }
  else if (v === 'top' || v === 'side') viewer.view(v);
  else if (v === 'in') viewer.zoom(0.8); else if (v === 'out') viewer.zoom(1.25);

}
function resetIdle() {
  clearTimeout(idleT);
  idleT = setTimeout(() => { if (route === 'kiosk' && !cart.length && !$('.modal.on') && !$('.drawer.on')) showWelcome(true); }, 150000);
}
function kioskOnData(col) {
  if (route !== 'kiosk') return;
  if (col === 'config' || col === 'promos' || col === 'menu' || col === 'media') {
    const tk = themeKey(); if (tk !== lastTheme) { lastTheme = tk; applyTheme(tk); if (col === 'config') toast('Giao diện đã đổi: ' + D.THEMES[tk].name); }
    renderKiosk(); renderCartBadge();
  }
  if (col === 'msgs' && window.HVChat) window.HVChat.onMsgs();
  if (col === 'orders') {
    const op = openOrders(table); renderOrdersBadge();
    if (hadOpen && !op.length) {
      const paid = orders().some(o => String(o.table) === String(table) && o.status === 'paid' && Date.now() - (o._t || 0) < 120000);
      if (paid) {
        $('#mABody').innerHTML = `<div class="sent"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#e0301e"/><path d="M50 22c8 12 18 17 18 31a18 18 0 0 1-36 0c0-9 5-13 8-19 2 6 5 9 7 9-2-8 0-14 3-21z" fill="#ffd36b"/></svg><h2>Cảm ơn quý khách!</h2><p class="mut">Bàn đã thanh toán xong. Hẹn gặp lại quý khách tại ${esc(cfg().name)}.</p>${window.HVChat ? window.HVChat.rateHTML(table) : ''}<button class="btn p big" data-act="close">Đóng</button></div>`;
        if (window.HVChat) window.HVChat.reset();
        show('#mA'); clearTimeout(kioskOnData.tt); kioskOnData.tt = setTimeout(() => { hide('#mA'); closeDrawers(); showWelcome(true); }, 30000);
      }
    }
    hadOpen = op.length > 0;
  }
}

/* ================= ADMIN ================= */
let adminOK = sessionStorage.getItem('hvA') === '1', aTab = 'pos', selT = null, dashRange = 'month', billQ = '', billR = 'today', promoYear = new Date().getFullYear(), knownOrders = null, knownCalls = null, chartRO = null;
function adminEnter() {
  $('#aName').textContent = cfg().name;
  knownOrders = new Set(orders().map(o => o.id)); knownCalls = new Set(S.all('calls').map(c => c.id));
  setTab(aTab);
}
function setTab(t) {
  aTab = t; $$('#snav [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('#amain [data-pane]').forEach(p => p.hidden = p.dataset.pane !== t);
  renderPane(true); badges(); window.scrollTo(0, 0);
}
function badges() {
  const op = openOrders(), cl = openCalls();
  $('#nbPos').textContent = cl.filter(c => c.type === 'bill').length || '';
  $('#nbKit').textContent = (op.filter(o => o.status === 'new').length + cl.length) || '';
  if (window.HVChat && $('#nbSup')) $('#nbSup').textContent = window.HVChat.unreadTotal() || '';
}
function renderPane(force) {
  const pane = $(`#amain [data-pane="${aTab}"]`);
  const ae = document.activeElement;
  if (!force && ae && pane.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
  ({ pos: paneP, kitchen: paneK, dash: paneD, bills: paneB, promo: panePr, theme: paneT, menu: paneM, settings: paneS, support: el => window.HVChat.adminPane(el), data: el => window.HVChat.dataPane(el) })[aTab](pane);
}
let beepCtx = null;
function beep(n) { try { beepCtx = beepCtx || new (window.AudioContext || window.webkitAudioContext)(); for (let i = 0; i < (n || 2); i++) { const o = beepCtx.createOscillator(), g = beepCtx.createGain(); o.frequency.value = 880 + i * 220; g.gain.setValueAtTime(0.0001, beepCtx.currentTime + i * 0.18); g.gain.exponentialRampToValueAtTime(0.25, beepCtx.currentTime + i * 0.18 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, beepCtx.currentTime + i * 0.18 + 0.16); o.connect(g).connect(beepCtx.destination); o.start(beepCtx.currentTime + i * 0.18); o.stop(beepCtx.currentTime + i * 0.18 + 0.2); } } catch (e) { /* */ } }
function adminOnData(col) {
  if (route !== 'admin' || !adminOK) return;
  if (col === 'orders' && knownOrders) { orders().forEach(o => { if (!knownOrders.has(o.id)) { knownOrders.add(o.id); if (o.status === 'new' && o.src === 'table' && Date.now() - o.t < 60000) { beep(2); toast('Đơn mới từ ' + tName(o.table) + ': ' + o.items.reduce((a, l) => a + l.qty, 0) + ' món'); } } }); }
  if (col === 'calls' && knownCalls) { S.all('calls').forEach(c => { if (!knownCalls.has(c.id)) { knownCalls.add(c.id); if (!c.done && Date.now() - c.t < 60000) { beep(3); toast(tName(c.table) + ': ' + CALLS[c.type], 5000); } } }); }
  if (col === 'msgs' && window.HVChat) window.HVChat.adminOnMsgs();
  $('#aName').textContent = cfg().name;
  badges(); if (col !== 'status') renderPane(false);
}
const head = (t, sub, right) => `<div class="ah"><div><h1>${t}</h1>${sub ? `<p class="mut">${sub}</p>` : ''}</div><div class="row">${right || ''}</div></div>`;

/* ---------- Thu ngân ---------- */
function tableInfo(t) {
  const op = openOrders(t), cl = openCalls().filter(c => String(c.table) === String(t));
  const c = calc(mergeLines(op)); return { op, cl, total: c.total, since: op.length ? op[0].t : 0 };
}
function paneP(el) {
  const c = cfg(), list = Array.from({ length: +c.tables || 16 }, (_, i) => String(i + 1)).concat(['MV']);
  if (selT == null) { const busy = list.find(t => openOrders(t).length); selT = busy || '1'; }
  el.innerHTML = head('Thu ngân', 'Chọn bàn để xem hoá đơn, thêm món hoặc thanh toán.', `<button class="btn" data-act="tSel" data-t="MV">Bán mang về</button>`) + `<div class="pos"><div class="tables">${list.map(t => {
    const ti = tableInfo(t), bill = ti.cl.find(x => x.type === 'bill'), other = ti.cl.find(x => x.type !== 'bill');
    return `<button class="tbl${ti.op.length ? ' busy' : ''}${t === selT ? ' sel' : ''}" data-act="tSel" data-t="${t}">${bill ? '<span class="flag bill">Tính tiền</span>' : other ? '<span class="flag">Gọi</span>' : ''}<b>${tName(t)}</b><span>${ti.op.length ? 'Đang dùng · từ ' + hm(ti.since) : 'Trống'}</span>${ti.op.length ? `<strong>${fmt(ti.total)}</strong>` : ''}</button>`;
  }).join('')}</div><div class="billp card" id="billp"></div></div>`;
  renderBillPanel();
}
function renderBillPanel() {
  const el = $('#billp'); if (!el) return;
  const ti = tableInfo(selT), lines = mergeLines(ti.op), c = calc(lines);
  el.innerHTML = `<div class="row" style="justify-content:space-between"><h3 style="margin:0">${tName(selT)}</h3><button class="btn" data-act="qaOpen">+ Thêm món</button></div>
  ${ti.cl.length ? `<div class="note">${ti.cl.map(x => `<div class="row" style="justify-content:space-between"><span><b>${CALLS[x.type]}</b> · ${ago(x.t)}</span><button class="lk" data-act="callDone" data-id="${esc(x.id)}">Đã xử lý</button></div>`).join('')}</div>` : ''}
  <div>${lines.length ? lines.map(l => `<div class="bl"><span>${esc(l.name)}${l.note ? `<br><span class="mut">${esc(l.note)}</span>` : ''}</span><span class="mut">${l.qty} × ${fmt(l.price)}</span><b>${fmt(l.qty * l.price)}</b></div>`).join('') : '<p class="mut">Bàn chưa có món.</p>'}</div>
  ${ti.op.length ? `<details><summary class="mut sm">${ti.op.length} lượt gọi món</summary>${ti.op.map(o => `<div class="row sm" style="justify-content:space-between;padding:4px 0"><span>${hm(o.t)} · ${o.src === 'pos' ? 'Thu ngân' : 'iPad'} · <span class="ost ${o.status}">${ST[o.status]}</span></span><button class="lk r" data-act="oVoid" data-id="${esc(o.id)}">Huỷ lượt</button></div>`).join('')}</details>` : ''}
  ${lines.length ? `<div class="sum"><span>Tạm tính</span><span>${fmt(c.sub)}</span></div>${c.itemDisc ? `<div class="sum"><span class="mut">Đã giảm theo món</span><span class="mut">−${fmt(c.itemDisc)}</span></div>` : ''}${c.promo ? `<div class="sum"><span>${esc(c.promo.name)}</span><span>−${fmt(c.billDisc)}</span></div>` : ''}<div class="sum"><span>VAT ${c.vatPct}%</span><span>${fmt(c.vat)}</span></div><div class="sum t"><span>Tổng</span><span style="color:var(--red)">${fmt(c.total)}</span></div><button class="btn p big" data-act="payOpen">Thanh toán</button>` : ''}`;
}
function qaOpen() {
  const now = new Date();
  $('#mABody').innerHTML = `<div class="row" style="justify-content:space-between"><h2>Thêm món · ${tName(selT)}</h2><button class="btn" data-act="close">Xong</button></div><input id="qaQ" placeholder="Tìm món…" autocomplete="off"><div class="qa" id="qaL"></div><p class="mut sm" id="qaMsg" style="margin:0">Mỗi lần bấm thêm 1 phần, gửi thẳng xuống bếp.</p>`;
  const draw = () => { const q = ($('#qaQ').value || '').toLowerCase(); $('#qaL').innerHTML = menu().filter(m => m.on !== false && (!q || m.name.toLowerCase().includes(q))).map(m => `<button data-qa="${esc(m.id)}">${img(m)}<div><b>${esc(m.name)}</b>${fmt(priceOf(m, now).price)}</div></button>`).join(''); };
  draw(); $('#qaQ').oninput = draw; show('#mA');
}
let qaBuf = null, qaTimer = 0;
function qaAdd(id) {
  const m = item(id); if (!m) return; const pr = priceOf(m);
  if (!qaBuf) qaBuf = { id: S.newId('o'), items: [] };
  const l = qaBuf.items.find(x => x.id === id); if (l) l.qty++; else qaBuf.items.push({ id, name: m.name, qty: 1, note: '', price: pr.price, orig: pr.orig, cost: +m.cost || 0 });
  S.set('orders', qaBuf.id, { table: String(selT), t: Date.now(), status: 'new', src: 'pos', items: qaBuf.items });
  $('#qaMsg').textContent = 'Đã thêm: ' + qaBuf.items.map(x => x.qty + ' ' + x.name).join(', ');
  clearTimeout(qaTimer); qaTimer = setTimeout(() => qaBuf = null, 20000);
}
let pay = null;
function payOpen() {
  const ti = tableInfo(selT); if (!ti.op.length) return;
  pay = { t: selT, promo: 'auto', extra: 0, method: 'cash', given: 0 }; renderPay(); show('#mA');
}
function payCalc() { return calc(mergeLines(openOrders(pay.t)), { promo: pay.promo, extra: pay.extra }); }
function qrOld(str) { let h = 7; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) >>> 0; h |= 1; const n = 29; let r = ''; const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; }; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if ((x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9)) continue; if (rnd() > 0.5) r += `<rect x="${x}" y="${y}" width="1" height="1"/>`; } const f = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`; return `<svg class="qr" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><g fill="#111">${r}${f(0, 0)}${f(n - 7, 0)}${f(0, n - 7)}</g></svg>`; }
function renderPay() {
  const c = payCalc();
  const body = pay.method === 'cash' ? `<label>Tiền khách đưa<input id="pGiven" type="number" inputmode="numeric" min="0" step="1000" value="${pay.given || ''}"></label><div class="quick"><button data-given="${c.total}">Đủ tiền</button>${[100000, 200000, 500000, 1000000, 2000000].filter(v => v >= c.total * 0.4).map(v => `<button data-given="${v}">${fmt(v)}</button>`).join('')}</div><div class="sum t"><span>Tiền thối</span><span id="pChg">—</span></div>`
    : pay.method === 'bank' ? bankBox(c.total, 'HOAVAN ' + tName(pay.t))
      : `<div class="note">Khách quẹt hoặc chạm thẻ trên máy POS ngân hàng. Bấm xác nhận khi giao dịch thành công.</div>`;
  $('#mABody').innerHTML = `<div class="row" style="justify-content:space-between"><h2>Thanh toán · ${tName(pay.t)}</h2><button class="btn" data-act="close">Quay lại</button></div>
  <div class="g2"><div style="display:grid;gap:8px;align-content:start">
    <div class="sum"><span>Tạm tính</span><span>${fmt(c.sub)}</span></div>${c.itemDisc ? `<div class="sum mut"><span>Đã giảm theo món</span><span>−${fmt(c.itemDisc)}</span></div>` : ''}
    <label>Ưu đãi hoá đơn<select id="pPromo"><option value="auto" ${pay.promo === 'auto' ? 'selected' : ''}>Tự chọn ưu đãi tốt nhất</option><option value="none" ${pay.promo === 'none' ? 'selected' : ''}>Không áp dụng</option>${c.elig.map(e => `<option value="${esc(e.p.id)}" ${pay.promo === e.p.id ? 'selected' : ''}>${esc(e.p.name)} (−${fmt(e.d)})</option>`).join('')}</select></label>
    ${c.promo ? `<div class="sum"><span>${esc(c.promo.name)}</span><span>−${fmt(c.billDisc)}</span></div>` : ''}
    <label>Giảm thêm (quản lý duyệt)<select id="pExtra">${[0, 5, 10, 15, 20, 50, 100].map(v => `<option value="${v}" ${+pay.extra === v ? 'selected' : ''}>${v ? v + '%' : 'Không'}</option>`).join('')}</select></label>
    ${c.extra ? `<div class="sum"><span>Giảm thêm ${c.extraPct}%</span><span>−${fmt(c.extra)}</span></div>` : ''}
    <div class="sum"><span>VAT ${c.vatPct}%</span><span>${fmt(c.vat)}</span></div>
    <div class="bigt">${fmt(c.total)}</div>
  </div><div style="display:grid;gap:10px;align-content:start">
    <div class="paygrid">${Object.entries(MN).map(([k, v]) => `<button data-pm="${k}" class="${pay.method === k ? 'on' : ''}">${v}</button>`).join('')}</div>${body}
    <p class="err" id="pErr"></p><button class="btn p big" data-act="payOk">Xác nhận đã thu ${fmt(c.total)}</button>
  </div></div>`;
  updChange();
}
function updChange() { const g = $('#pGiven'), o = $('#pChg'); if (!g || !o) return; const c = payCalc(); pay.given = +g.value || 0; o.textContent = pay.given ? (pay.given >= c.total ? fmt(pay.given - c.total) : 'Còn thiếu ' + fmt(c.total - pay.given)) : '—'; }
function payOk() {
  const op = openOrders(pay.t), c = payCalc();
  const given = pay.method === 'cash' ? (pay.given || 0) : c.total;
  if (pay.method === 'cash' && given < c.total) { $('#pErr').textContent = 'Tiền khách đưa chưa đủ.'; return; }
  const now = new Date(), day = ymd(now).replace(/-/g, '');
  const seq = bills().filter(b => b.day === ymd(now)).length + 1;
  const id = 'HD' + day + '-' + String(seq).padStart(3, '0') + Math.random().toString(36).slice(2, 4);
  const items = mergeLines(op).map(l => ({ id: l.id, name: l.name, qty: l.qty, price: l.price, orig: l.orig || l.price, cost: l.cost || 0 }));
  const b = { t: now.getTime(), day: ymd(now), table: String(pay.t), items, sub: c.sub, orig: c.orig, itemDisc: c.itemDisc, promo: c.promo, billDisc: c.billDisc, extraPct: c.extraPct, extra: c.extra, net: c.net, vatPct: c.vatPct, vat: c.vat, total: c.total, cost: c.cost, profit: c.profit, method: pay.method, given, change: given - c.total, orders: op.map(o => o.id), status: 'paid' };
  S.set('bills', id, b);
  op.forEach(o => S.update('orders', o.id, { status: 'paid', bill: id }));
  openCalls().filter(x => String(x.table) === String(pay.t)).forEach(x => S.update('calls', x.id, { done: true }));
  hide('#mA'); pay = null; renderPane(true); showReceipt(Object.assign({ id }, b));
}
function rcHTML(b) {
  const c = cfg();
  return `${b.status === 'void' ? '<div class="void">ĐÃ HUỶ</div>' : ''}<div class="c"><span class="nm">${esc(c.name.toUpperCase())}</span>${esc(c.tagline)}<br>${esc(c.address)}<br>ĐT: ${esc(c.phone)}</div><hr><div class="c" style="font-weight:800;font-size:15px">HOÁ ĐƠN THANH TOÁN</div>
  <div class="kv"><span>Số HĐ</span><span>${esc(b.id)}</span></div><div class="kv"><span>Thời gian</span><span>${dt(b.t)}</span></div><div class="kv"><span>Bàn</span><span>${esc(tName(b.table))}</span></div><hr>
  <table style="width:100%">${(b.items || []).map(i => `<tr><td colspan="2"><b>${esc(i.name)}</b></td></tr><tr><td>${+i.qty} × ${fmt(i.price)}${i.orig > i.price ? ` <s style="color:#888">${fmt(i.orig)}</s>` : ''}</td><td style="text-align:right">${fmt(i.qty * i.price)}</td></tr>`).join('')}</table><hr>
  <div class="kv"><span>Tạm tính</span><span>${fmt(b.sub)}</span></div>${b.promo ? `<div class="kv"><span>${esc(b.promo.name)}</span><span>−${fmt(b.billDisc)}</span></div>` : ''}${b.extra ? `<div class="kv"><span>Giảm thêm ${+b.extraPct}%</span><span>−${fmt(b.extra)}</span></div>` : ''}<div class="kv"><span>VAT ${+b.vatPct}%</span><span>${fmt(b.vat)}</span></div>
  <div class="kv tt"><span>TỔNG CỘNG</span><span>${fmt(b.total)}</span></div><div class="kv"><span>Thanh toán</span><span>${esc(MN[b.method] || b.method)}</span></div>${b.method === 'cash' ? `<div class="kv"><span>Khách đưa</span><span>${fmt(b.given)}</span></div><div class="kv"><span>Tiền thối</span><span>${fmt(b.change)}</span></div>` : ''}
  ${b.itemDisc || b.billDisc || b.extra ? `<div class="kv"><span>Bạn đã tiết kiệm</span><span>${fmt((b.itemDisc || 0) + (b.billDisc || 0) + (b.extra || 0))}</span></div>` : ''}${b.status === 'void' ? `<div>Lý do huỷ: ${esc(b.voidReason)}</div>` : ''}<hr><div class="c"><b>Cảm ơn quý khách · Hẹn gặp lại!</b><br>Wi‑Fi: ${esc(c.wifi)}</div>`;
}
function showReceipt(b) { $('#rc').innerHTML = rcHTML(b); show('#mRc'); }

/* ---------- Bếp ---------- */
function paneK(el) {
  const cl = openCalls(), op = openOrders().sort((a, b) => a.t - b.t);
  const nw = op.filter(o => o.status !== 'served'), sv = op.filter(o => o.status === 'served').slice(-12).reverse();
  const ocard = o => `<div class="card ko ${o.status}"><header><b>${tName(o.table)}</b><span class="mut sm">${hm(o.t)} · ${ago(o.t)}</span></header><ul>${o.items.map(l => `<li><b>${l.qty}×</b> ${esc(l.name)}${l.note ? ` <em class="mut">(${esc(l.note)})</em>` : ''}</li>`).join('')}</ul><div class="row">${o.status === 'new' ? `<button class="btn p" data-act="oSt" data-id="${esc(o.id)}" data-s="cooking">Nhận & chuẩn bị</button>` : o.status === 'cooking' ? `<button class="btn g" data-act="oSt" data-id="${esc(o.id)}" data-s="served">Đã lên món</button>` : `<span class="ost served">Đã lên món</span>`}<button class="lk r" data-act="oVoid" data-id="${esc(o.id)}">Huỷ</button></div></div>`;
  el.innerHTML = head('Đơn bếp & yêu cầu', 'Đơn từ iPad hiện ở đây ngay khi khách bấm gửi. Có tiếng báo khi có đơn mới.') +
    `<h3>Yêu cầu từ bàn</h3><div class="calls">${cl.length ? cl.map(c => `<div class="callc ${c.type === 'bill' ? 'bill' : ''}"><div><b>${tName(c.table)}</b> · ${CALLS[c.type]}<br><span class="mut sm">${ago(c.t)}</span></div><button class="btn" data-act="callDone" data-id="${esc(c.id)}">Đã xử lý</button></div>`).join('') : '<p class="mut">Không có yêu cầu nào.</p>'}</div>
    <h3>Cần làm (${nw.length})</h3><div class="kit">${nw.length ? nw.map(ocard).join('') : '<p class="mut">Bếp đang rảnh.</p>'}</div>
    ${sv.length ? `<h3 style="margin-top:22px">Đã lên món, chờ thanh toán</h3><div class="kit">${sv.map(ocard).join('')}</div>` : ''}`;
}

/* ---------- Thống kê ---------- */
function rangeOf(r) {
  const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (r === 'today') return [t0.getTime(), 1];
  if (r === '7d') return [t0.getTime() - 6 * 864e5, 7];
  if (r === '30d') return [t0.getTime() - 29 * 864e5, 30];
  if (r === 'month') { const s = new Date(now.getFullYear(), now.getMonth(), 1); return [s.getTime(), now.getDate()]; }
  const s = new Date(now.getFullYear(), 0, 1); return [s.getTime(), Math.round((t0 - s) / 864e5) + 1];
}
const RANGES = [['today', 'Hôm nay'], ['7d', '7 ngày'], ['30d', '30 ngày'], ['month', 'Tháng này'], ['year', 'Năm nay']];
function paneD(el) {
  const [from, days] = rangeOf(dashRange), bs = bills().filter(b => b.status === 'paid' && b.t >= from);
  const rev = bs.reduce((a, b) => a + (b.net || 0), 0), prof = bs.reduce((a, b) => a + (b.profit || 0), 0), cost = bs.reduce((a, b) => a + (b.cost || 0), 0), coll = bs.reduce((a, b) => a + (b.total || 0), 0), disc = bs.reduce((a, b) => a + (b.itemDisc || 0) + (b.billDisc || 0) + (b.extra || 0), 0);
  const items = {}, cats = {}, meth = {}, hours = Array(24).fill(0);
  bs.forEach(b => { (b.items || []).forEach(l => { const k = l.id; if (!items[k]) items[k] = { name: l.name, qty: 0, rev: 0, prof: 0 }; items[k].qty += l.qty; items[k].rev += l.qty * l.price; items[k].prof += l.qty * (l.price - (l.cost || 0)); const m = item(l.id); const ct = m ? m.cat : 'khac'; cats[ct] = (cats[ct] || 0) + l.qty * l.price; }); meth[b.method] = (meth[b.method] || 0) + b.total; hours[new Date(b.t).getHours()] += b.net || 0; });
  const top = Object.values(items).sort((a, b) => b.qty - a.qty);
  const hasSample = bills().some(b => b.sample);
  const bar = (rows, f, alt) => { const mx = Math.max(1, ...rows.map(r => r[1])); return rows.length ? rows.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><i class="${alt ? 'alt' : ''}" style="width:${Math.max(2, v / mx * 100)}%"></i><span>${f(v)}</span></div>`).join('') : '<p class="mut">Chưa có dữ liệu trong khoảng này.</p>'; };
  el.innerHTML = head('Thống kê kinh doanh', (top[0] ? `Món bán chạy nhất: <b>${esc(top[0].name)}</b> (${top[0].qty} phần). ` : '') + 'Doanh thu tính sau giảm giá, chưa gồm VAT. Lợi nhuận gộp = doanh thu − giá vốn món.', `<div class="seg">${RANGES.map(([k, v]) => `<button data-range="${k}" class="${k === dashRange ? 'on' : ''}">${v}</button>`).join('')}</div>`) +
    (hasSample ? `<p class="note">Đang có dữ liệu mẫu để xem thử. Xoá trong “Nhà hàng & cài đặt”.</p>` : '') +
    `<div class="kpis"><div class="card kpi hl"><span>Doanh thu</span><b>${fmt(rev)}</b><small>Thu vào (gồm VAT): ${fmt(coll)}</small></div><div class="card kpi"><span>Lợi nhuận gộp</span><b>${fmt(prof)}</b><small>Biên ${rev ? Math.round(prof / rev * 100) : 0}%</small></div><div class="card kpi"><span>Giá vốn món</span><b>${fmt(cost)}</b><small>${rev ? Math.round(cost / rev * 100) : 0}% doanh thu</small></div><div class="card kpi"><span>Số hoá đơn</span><b>${bs.length}</b><small>TB ${fmt(bs.length ? coll / bs.length : 0)}/HĐ</small></div><div class="card kpi"><span>Đã giảm cho khách</span><b>${fmt(disc)}</b><small>Khuyến mãi + giảm thêm</small></div></div>
    <div class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Doanh thu và lợi nhuận theo ${days > 1 ? 'ngày' : 'giờ'}</h3><div class="legend"><span><i style="background:var(--red)"></i>Doanh thu</span><span><i style="background:var(--gold)"></i>Lợi nhuận gộp</span></div></div><div class="chart" id="chart"></div></div>
    <div class="g2"><div class="card"><h3>Món bán chạy</h3><div class="scroll"><table><thead><tr><th>#</th><th>Món</th><th class="n">SL</th><th class="n">Doanh thu</th><th class="n">Lãi gộp</th></tr></thead><tbody>${top.slice(0, 10).map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t.name)}</td><td class="n">${t.qty}</td><td class="n">${fmt(t.rev)}</td><td class="n">${fmt(t.prof)}</td></tr>`).join('') || '<tr><td colspan="5" class="mut">Chưa có dữ liệu.</td></tr>'}</tbody></table></div></div>
    <div style="display:grid;gap:14px"><div class="card bars"><h3>Doanh thu theo danh mục</h3>${bar(D.CATS.map(c => [c.name, cats[c.id] || 0]).filter(r => r[1]).sort((a, b) => b[1] - a[1]), fmt)}</div><div class="card bars"><h3>Theo phương thức thanh toán</h3>${bar(Object.entries(meth).map(([k, v]) => [MN[k] || k, v]).sort((a, b) => b[1] - a[1]), fmt, true)}</div></div></div>`;
  const series = days > 1 ? Array.from({ length: Math.min(days, 366) }, (_, i) => { const s = from + i * 864e5, e = s + 864e5, d = new Date(s); const bb = bs.filter(b => b.t >= s && b.t < e); return { l: pad(d.getDate()) + '/' + pad(d.getMonth() + 1), r: bb.reduce((a, b) => a + (b.net || 0), 0), p: bb.reduce((a, b) => a + (b.profit || 0), 0) }; })
    : Array.from({ length: 14 }, (_, i) => { const h = i + 10; const bb = bs.filter(b => new Date(b.t).getHours() === h); return { l: h + 'h', r: bb.reduce((a, b) => a + (b.net || 0), 0), p: bb.reduce((a, b) => a + (b.profit || 0), 0) }; });
  drawChart($('#chart'), days > 62 ? monthly(bs) : series);
}
function monthly(bs) { const y = new Date().getFullYear(); return Array.from({ length: new Date().getMonth() + 1 }, (_, m) => { const bb = bs.filter(b => { const d = new Date(b.t); return d.getFullYear() === y && d.getMonth() === m; }); return { l: 'T' + (m + 1), r: bb.reduce((a, b) => a + (b.net || 0), 0), p: bb.reduce((a, b) => a + (b.profit || 0), 0) }; }); }
function drawChart(box, data) {
  if (!box) return; if (chartRO) chartRO.disconnect();
  const draw = () => {
    const W = box.clientWidth, H = box.clientHeight; if (!W) return;
    const L = 56, B = 26, T = 10, R = 8, iw = W - L - R, ih = H - B - T, n = data.length, mx = Math.max(1, ...data.map(d => d.r));
    const step = Math.pow(10, Math.floor(Math.log10(mx))), nice = Math.ceil(mx / step) * step, bw = iw / n, gw = Math.max(2, bw * 0.38);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ doanh thu và lợi nhuận">`;
    for (let i = 0; i <= 4; i++) { const v = nice * i / 4, y = T + ih - v / nice * ih; s += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#eadfd8"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="#76625b">${fmtK(v)}</text>`; }
    const every = Math.ceil(n / Math.max(1, Math.floor(iw / 44)));
    data.forEach((d, i) => { const x = L + i * bw + bw / 2, hr = d.r / nice * ih, hp = Math.max(0, d.p) / nice * ih; s += `<rect x="${x - gw}" y="${T + ih - hr}" width="${gw}" height="${hr}" rx="2" fill="#d62b1c"><title>${d.l}: ${fmt(d.r)}</title></rect><rect x="${x}" y="${T + ih - hp}" width="${gw}" height="${hp}" rx="2" fill="#f5b638"><title>${d.l}: lãi ${fmt(d.p)}</title></rect>`; if (i % every === 0) s += `<text x="${x}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#76625b">${d.l}</text>`; });
    box.innerHTML = s + '</svg>';
  };
  chartRO = new ResizeObserver(draw); chartRO.observe(box); draw();
}

/* ---------- Hoá đơn ---------- */
function paneB(el) {
  const [from] = billR === 'all' ? [0] : rangeOf(billR);
  const q = billQ.toLowerCase();
  const list = bills().filter(b => b.t >= from).filter(b => !q || [b.id, tName(b.table), MN[b.method]].some(v => String(v).toLowerCase().includes(q)));
  el.innerHTML = head('Hoá đơn', list.length + ' hoá đơn · ' + fmt(list.filter(b => b.status === 'paid').reduce((a, b) => a + b.total, 0)) + ' đã thu', `<button class="btn" data-act="csv">Xuất CSV (Excel)</button>`) +
    `<div class="card"><div class="row" style="margin-bottom:10px"><input id="billQ" placeholder="Tìm số HĐ, bàn…" value="${esc(billQ)}" style="max-width:280px"><div class="seg">${RANGES.concat([['all', 'Tất cả']]).map(([k, v]) => `<button data-brange="${k}" class="${k === billR ? 'on' : ''}">${v}</button>`).join('')}</div></div>
    <div class="scroll"><table class="stack"><thead><tr><th>Số HĐ</th><th>Thời gian</th><th>Bàn</th><th class="n">Tổng thu</th><th class="n">Lãi gộp</th><th>Thanh toán</th><th>Trạng thái</th><th></th></tr></thead><tbody>${list.slice(0, 300).map(b => `<tr><td data-l="Số HĐ"><b>${esc(b.id)}</b></td><td data-l="Thời gian">${dt(b.t)}</td><td data-l="Bàn">${esc(tName(b.table))}</td><td class="n" data-l="Tổng thu">${fmt(b.total)}</td><td class="n" data-l="Lãi gộp">${fmt(b.profit)}</td><td data-l="Thanh toán">${esc(MN[b.method] || b.method)}</td><td data-l="Trạng thái"><span class="pill ${b.status === 'void' ? 'offp' : 'run'}">${b.status === 'void' ? 'Đã huỷ' : 'Đã thu'}</span>${b.sample ? ' <span class="pill end">mẫu</span>' : ''}</td><td><button class="lk" data-act="bView" data-id="${esc(b.id)}">Xem / in</button>${b.status === 'paid' ? `<button class="lk r" data-act="bVoid" data-id="${esc(b.id)}">Huỷ</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="mut">Không có hoá đơn.</td></tr>'}</tbody></table></div></div>`;
}

/* ---------- Khuyến mãi ---------- */
function panePr(el) {
  const now = new Date(), ps = promos().sort((a, b) => (a.from || '').localeCompare(b.from || ''));
  const months = Array.from({ length: 12 }, (_, m) => m);
  const cov = (p, m) => { const a = `${promoYear}-${pad(m + 1)}-01`, b = ymd(new Date(promoYear, m + 1, 0)); if (!p.on || (p.from && p.from > b) || (p.to && p.to < a)) return ''; return (!p.from || p.from <= a) && (!p.to || p.to >= b) ? 'on' : 'part'; };
  el.innerHTML = head('Khuyến mãi', 'Đặt giảm giá theo tháng, theo ngày trong tuần hoặc khung giờ. iPad tại bàn cập nhật giá ngay khi bạn lưu.', `<button class="btn p" data-act="prEdit">+ Thêm khuyến mãi</button>`) +
    `<div class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h3 style="margin:0">Lịch khuyến mãi năm ${promoYear}</h3><div class="row"><button class="lk" data-act="prY" data-d="-1" aria-label="Năm trước">‹ ${promoYear - 1}</button><button class="lk" data-act="prY" data-d="1" aria-label="Năm sau">${promoYear + 1} ›</button></div></div>
    <div class="scroll"><div class="months" style="min-width:560px"><span></span>${months.map(m => `<span class="mh">T${m + 1}</span>`).join('')}${ps.map(p => `<span class="nm" title="${esc(p.name)}">${esc(p.name)}</span>${months.map(m => `<span class="cell ${cov(p, m)} ${promoYear === now.getFullYear() && m === now.getMonth() ? 'now' : ''}"></span>`).join('')}`).join('')}</div></div><p class="mut sm" style="margin:8px 0 0">Ô đỏ đậm: cả tháng · Ô đỏ nhạt: một phần tháng · Viền đen: tháng hiện tại.</p></div>
    <div class="card"><div class="scroll"><table class="stack"><thead><tr><th>Bật</th><th>Chương trình</th><th>Mức giảm</th><th>Áp dụng cho</th><th>Thời gian</th><th>Trạng thái</th><th></th></tr></thead><tbody>${ps.map(p => { const st = promoState(p, now); return `<tr><td data-l="Bật"><label class="switch" aria-label="Bật/tắt ${esc(p.name)}"><input type="checkbox" data-prtoggle="${esc(p.id)}" ${p.on ? 'checked' : ''}><span></span></label></td><td data-l="Chương trình"><b>${esc(p.name)}</b><br><span class="mut sm">${esc(p.desc)}</span></td><td data-l="Mức giảm"><b>${promoValue(p)}</b></td><td data-l="Áp dụng cho">${esc(promoScope(p))}</td><td data-l="Thời gian">${esc(fmtDate(p.from))} – ${esc(fmtDate(p.to))}${p.days && p.days.length ? '<br><span class="mut sm">' + p.days.map(d => WEEK[d]).join(', ') + '</span>' : ''}${p.h1 ? '<br><span class="mut sm">' + esc(p.h1) + '–' + esc(p.h2) + '</span>' : ''}</td><td data-l="Trạng thái"><span class="pill ${st[0]}">${st[1]}</span></td><td><button class="lk" data-act="prEdit" data-id="${esc(p.id)}">Sửa</button><button class="lk r" data-act="prDel" data-id="${esc(p.id)}">Xoá</button></td></tr>`; }).join('') || '<tr><td colspan="7" class="mut">Chưa có khuyến mãi.</td></tr>'}</tbody></table></div></div>`;
}
const fmtDate = s => s ? s.split('-').reverse().join('/') : '…';
function prEdit(id) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  const p = id ? promos().find(x => x.id === id) : { id: '', name: '', desc: '', type: 'pct', value: 10, scope: 'bill', target: '', min: 0, from: ymd(new Date(y, m, 1)), to: ymd(new Date(y, m + 1, 0)), days: [], h1: '', h2: '', on: true };
  const all = menu();
  $('#mABody').innerHTML = `<h2>${id ? 'Sửa' : 'Thêm'} khuyến mãi</h2><form id="prF" class="fgrid">
  <label class="full">Tên chương trình<input name="name" required maxlength="60" value="${esc(p.name)}" placeholder="Ví dụ: Tháng 12 rộn ràng"></label>
  <label class="full">Mô tả hiển thị trên iPad<input name="desc" maxlength="120" value="${esc(p.desc)}"></label>
  <label>Kiểu giảm<select name="type"><option value="pct" ${p.type === 'pct' ? 'selected' : ''}>Giảm theo %</option><option value="amount" ${p.type === 'amount' ? 'selected' : ''}>Giảm số tiền (đ)</option></select></label>
  <label>Mức giảm<input name="value" type="number" min="0" step="any" required value="${+p.value}"></label>
  <label>Áp dụng cho<select name="scope"><option value="bill" ${p.scope === 'bill' ? 'selected' : ''}>Toàn hoá đơn</option><option value="cat" ${p.scope === 'cat' ? 'selected' : ''}>Một danh mục</option><option value="item" ${p.scope === 'item' ? 'selected' : ''}>Một món</option></select></label>
  <label id="tgW">Chọn<select name="target">${p.scope === 'cat' ? D.CATS.map(c => `<option value="${c.id}" ${c.id === p.target ? 'selected' : ''}>${esc(c.name)}</option>`).join('') : all.map(x => `<option value="${esc(x.id)}" ${x.id === p.target ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
  <label id="minW">Hoá đơn tối thiểu (đ)<input name="min" type="number" min="0" step="1000" value="${+p.min || 0}"></label>
  <div class="full"><div class="row" style="margin-bottom:6px"><b class="sm">Thời gian</b><button type="button" class="lk" data-prq="this">Tháng này</button><button type="button" class="lk" data-prq="next">Tháng sau</button><button type="button" class="lk" data-prq="year">Cả năm</button><button type="button" class="lk" data-prq="week">7 ngày tới</button></div><div class="g2"><label>Từ ngày<input name="from" type="date" required value="${esc(p.from)}"></label><label>Đến ngày<input name="to" type="date" required value="${esc(p.to)}"></label></div></div>
  <div class="full"><b class="sm">Chỉ áp dụng vào các ngày (bỏ trống = mọi ngày)</b><div class="days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label><input type="checkbox" name="day" value="${d}" ${(p.days || []).includes(d) ? 'checked' : ''}>${WEEK[d]}</label>`).join('')}</div></div>
  <label>Khung giờ từ (tuỳ chọn)<input name="h1" type="time" value="${esc(p.h1)}"></label><label>đến<input name="h2" type="time" value="${esc(p.h2)}"></label>
  <p class="err full" id="prErr"></p>
  <div class="row full" style="justify-content:flex-end"><button type="button" class="btn" data-act="close">Huỷ</button><button class="btn p">Lưu khuyến mãi</button></div></form>`;
  const f = $('#prF');
  const sync = () => { const sc = f.scope.value; $('#tgW').hidden = sc === 'bill'; $('#minW').hidden = sc !== 'bill'; if (sc !== 'bill') { const cur = f.target.value; f.target.innerHTML = sc === 'cat' ? D.CATS.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('') : all.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join(''); if ([...f.target.options].some(o => o.value === cur)) f.target.value = cur; } };
  f.scope.onchange = sync; sync();
  f.onclick = e => { const q = e.target.dataset.prq; if (!q) return; let a, b; if (q === 'this') { a = new Date(y, m, 1); b = new Date(y, m + 1, 0); } else if (q === 'next') { a = new Date(y, m + 1, 1); b = new Date(y, m + 2, 0); } else if (q === 'year') { a = new Date(y, 0, 1); b = new Date(y, 11, 31); } else { a = now; b = new Date(y, m, now.getDate() + 6); } f.from.value = ymd(a); f.to.value = ymd(b); };
  f.onsubmit = e => {
    e.preventDefault(); const v = +f.value.value;
    if (f.from.value > f.to.value) { $('#prErr').textContent = 'Ngày kết thúc phải sau ngày bắt đầu.'; return; }
    if (f.type.value === 'pct' && (v <= 0 || v > 100)) { $('#prErr').textContent = 'Phần trăm giảm phải từ 1 đến 100.'; return; }
    if ((f.h1.value && !f.h2.value) || (!f.h1.value && f.h2.value)) { $('#prErr').textContent = 'Nhập đủ giờ bắt đầu và kết thúc, hoặc bỏ trống cả hai.'; return; }
    const doc = { name: f.name.value.trim(), desc: f.desc.value.trim(), type: f.type.value, value: v, scope: f.scope.value, target: f.scope.value === 'bill' ? '' : f.target.value, min: f.scope.value === 'bill' ? (+f.min.value || 0) : 0, from: f.from.value, to: f.to.value, days: $$('input[name=day]:checked', f).map(x => +x.value), h1: f.h1.value, h2: f.h2.value, on: p.on !== false };
    S.set('promos', p.id || S.newId('p'), doc); hide('#mA'); toast('Đã lưu. iPad đã cập nhật khuyến mãi.'); renderPane(true);
  };
  show('#mA');
}

/* ---------- Giao diện mùa ---------- */
function paneT(el) {
  const c = cfg(), cur = themeKey(), auto = D.autoTheme(new Date());
  const card = (k, label, sub) => { const th = D.THEMES[k === 'auto' ? auto : k], dc = D.DECOR[k === 'auto' ? auto : k] || {}; const on = c.theme === k || (k !== 'auto' && c.theme !== 'auto' && false); return `<button class="th ${c.theme === k ? 'on' : ''}" data-theme="${k}"><div class="thp" style="background:linear-gradient(135deg,${th.vars['--kbg']},${th.vars['--kbg2']});color:${th.vars['--kink']}">${['tl', 'tr', 'bl', 'br'].map(p => `<div class="d ${p}">${dc[p] || ''}</div>`).join('')}<span class="nm" style="color:${th.vars['--ac2']}">${esc(label)}</span></div><div class="lbl"><span><b>${esc(label)}</b><br><span class="mut sm">${esc(sub)}</span></span>${c.theme === k ? '<span class="pill run">Đang chọn</span>' : ''}</div></button>`; void on; };
  el.innerHTML = head('Giao diện mùa cho iPad', `Đang hiển thị trên iPad: <b>${esc(D.THEMES[cur].name)}</b>. Chọn giao diện là các iPad đổi ngay, không cần tải lại.`) +
    `<div class="themes">${card('auto', 'Tự động theo lịch', 'Hiện tại: ' + D.THEMES[auto].name + '. Tết, Trung thu theo âm lịch; Halloween 15/10–1/11; Noel 1–27/12')}${Object.keys(D.THEMES).map(k => card(k, D.THEMES[k].name, D.THEMES[k].greet)).join('')}</div>`;
}

/* ---------- Thực đơn ---------- */
function paneM(el) {
  const all = menu();
  el.innerHTML = head('Thực đơn', all.length + ' món. Giá vốn dùng để tính lợi nhuận. Tắt công tắc khi món tạm hết, iPad sẽ hiện “Tạm hết”.', `<button class="btn p" data-act="mEdit">+ Thêm món</button>`) +
    D.CATS.map(ct => { const list = all.filter(m => m.cat === ct.id); return list.length ? `<div class="card" style="margin-bottom:14px"><h3>${esc(ct.name)}</h3><div class="scroll"><table class="stack"><thead><tr><th>Ảnh</th><th>Món</th><th class="n">Giá bán</th><th class="n">Giá vốn</th><th class="n">Lãi gộp</th><th>Đang bán</th><th></th></tr></thead><tbody>${list.map(m => `<tr><td data-l="Ảnh">${img(m, 'thumb')}</td><td data-l="Món"><b>${esc(m.name)}</b>${m.photo ? ' <span class="pill run">ảnh thật</span>' : ''}<br><span class="mut sm">${esc(m.desc)}</span></td><td class="n" data-l="Giá bán">${fmt(m.price)}</td><td class="n" data-l="Giá vốn">${fmt(m.cost)}</td><td class="n" data-l="Lãi gộp">${m.price ? Math.round((m.price - m.cost) / m.price * 100) : 0}%</td><td data-l="Đang bán"><label class="switch" aria-label="Đang bán ${esc(m.name)}"><input type="checkbox" data-mtoggle="${esc(m.id)}" ${m.on !== false ? 'checked' : ''}><span></span></label></td><td><button class="lk" data-act="mEdit" data-id="${esc(m.id)}">Sửa</button></td></tr>`).join('')}</tbody></table></div></div>` : ''; }).join('');
}
function mEdit(id) {
  const m = id ? item(id) : { id: '', cat: D.CATS[0].id, name: '', desc: '', price: 0, cost: 0, model: 'uyenuong', tags: [], on: true, order: 999 };
  let photo = m.photo || '';
  $('#mABody').innerHTML = `<h2>${id ? 'Sửa món' : 'Thêm món'}</h2><form id="mF" class="fgrid">
  <label class="full">Tên món<input name="name" required maxlength="60" value="${esc(m.name)}"></label>
  <label class="full">Mô tả<textarea name="desc" maxlength="200">${esc(m.desc)}</textarea></label>
  <label>Danh mục<select name="cat">${D.CATS.map(c => `<option value="${c.id}" ${c.id === m.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
  <label>Mô hình 3D<select name="model">${F.keys.map(k => `<option value="${k}" ${k === (m.model || m.id) ? 'selected' : ''}>${esc((D.MENU.find(x => x.id === k) || { name: k }).name)}</option>`).join('')}</select></label>
  <label>Giá bán (đ)<input name="price" type="number" min="0" step="1000" required value="${+m.price}"></label>
  <label>Giá vốn (đ)<input name="cost" type="number" min="0" step="1000" required value="${+m.cost}"></label>
  <div class="full"><b class="sm">Nhãn</b><div class="days">${Object.entries(TAGS).map(([k, v]) => `<label><input type="checkbox" name="tag" value="${k}" ${(m.tags || []).includes(k) ? 'checked' : ''}>${v}</label>`).join('')}</div></div>
  <div class="full"><b class="sm">Ảnh chụp thật (tuỳ chọn, sẽ thay ảnh 3D trên thẻ món; 3D vẫn xem được)</b><div class="upl"><img id="mImg" src="${esc((photo && media(photo)) || thumbFor(m) || PH)}" alt=""><div class="row"><label class="btn" style="display:inline-flex">Chọn ảnh…<input type="file" accept="image/*" id="mFile" hidden></label><button type="button" class="lk r" id="mNoPhoto">Bỏ ảnh thật</button></div></div></div>
  <p class="err full" id="mErr"></p>
  <div class="row full" style="justify-content:space-between">${id && !D.MENU.find(x => x.id === id) ? `<button type="button" class="lk r" data-act="mDel" data-id="${esc(id)}">Xoá món</button>` : '<span></span>'}<div class="row"><button type="button" class="btn" data-act="close">Huỷ</button><button class="btn p">Lưu món</button></div></div></form>`;
  const f = $('#mF');
  $('#mFile').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { const url = await shrink(file, 720); const mid = S.newId('img'); S.set('media', mid, { data: url }); photo = mid; $('#mImg').src = url; } catch (x) { $('#mErr').textContent = 'Không đọc được ảnh này.'; } };
  let spin = (m.spin || []).slice();
  if ($('#mSpin')) $('#mSpin').onchange = async e => {
    const files = Array.from(e.target.files || []); if (!files.length) return; const st = $('#mSpinN'); st.textContent = 'Đang xử lý…';
    try {
      let urls = [];
      const vid = files.find(x => /^video\//.test(x.type));
      if (vid) urls = await videoFrames(vid, 24, st);
      else { const imgs = files.filter(x => /^image\//.test(x.type)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).slice(0, 36); for (let i = 0; i < imgs.length; i++) { st.textContent = 'Đang nén ảnh ' + (i + 1) + '/' + imgs.length; urls.push(await shrink(imgs[i], 640)); } }
      if (urls.length < 4) { st.textContent = 'Cần ít nhất 4 góc chụp.'; return; }
      spin = urls.map(u => { const mid = S.newId('img'); S.set('media', mid, { data: u }); return mid; });
      st.textContent = spin.length + ' góc chụp · bấm Lưu món';
    } catch (x) { st.textContent = 'Không đọc được tệp này.'; }
  };
  if ($('#mNoSpin')) $('#mNoSpin').onclick = () => { spin = []; $('#mSpinN').textContent = 'Đã xoá · bấm Lưu món'; };
  $('#mNoPhoto').onclick = () => { photo = ''; $('#mImg').src = thumbFor(Object.assign({}, m, { photo: '', model: f.model.value })) || PH; };
  f.onsubmit = e => {
    e.preventDefault(); const price = +f.price.value, cost = +f.cost.value;
    if (cost > price) { $('#mErr').textContent = 'Giá vốn đang cao hơn giá bán. Kiểm tra lại.'; return; }
    S.set('menu', m.id || S.newId('m'), Object.assign({}, m, { name: f.name.value.trim(), desc: f.desc.value.trim(), cat: f.cat.value, model: f.model.value, price, cost, tags: $$('input[name=tag]:checked', f).map(x => x.value), photo, spin, on: m.on !== false, id: undefined }));
    hide('#mA'); toast('Đã lưu món. iPad đã cập nhật.'); renderPane(true);
  };
  show('#mA');
}
async function videoFrames(file, n, st) {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(file);
  await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; });
  const d = v.duration, s = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s); const g = c.getContext('2d'), out = [];
  for (let i = 0; i < n; i++) { v.currentTime = Math.min(d - 0.05, d * i / n); await new Promise(ok => { v.onseeked = ok; }); g.drawImage(v, 0, 0, c.width, c.height); out.push(c.toDataURL('image/jpeg', 0.74)); if (st) st.textContent = 'Đang tách khung hình ' + (i + 1) + '/' + n; }
  URL.revokeObjectURL(v.src); return out;
}
function shrink(file, max) {
  return new Promise((ok, no) => { const r = new FileReader(); r.onerror = no; r.onload = () => { const im = new Image(); im.onerror = no; im.onload = () => { const s = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.78)); }; im.src = r.result; }; r.readAsDataURL(file); });
}

/* ---------- Cài đặt ---------- */
function paneS(el) {
  const c = cfg(), st = S.status, hero = media(c.hero);
  el.innerHTML = head('Nhà hàng & cài đặt', 'Thông tin này hiện trên màn hình chào của iPad và trên hoá đơn.') +
    `<div class="g2"><form class="card fgrid" id="sF" style="align-content:start"><h3 class="full">Thông tin nhà hàng</h3>
    <label class="full">Tên nhà hàng<input name="name" required maxlength="40" value="${esc(c.name)}"></label>
    <label class="full">Khẩu hiệu<input name="tagline" maxlength="80" value="${esc(c.tagline)}"></label>
    <label class="full">Giới thiệu<textarea name="about" maxlength="300">${esc(c.about)}</textarea></label>
    <label class="full">Địa chỉ<input name="address" maxlength="120" value="${esc(c.address)}"></label>
    <label>Giờ mở cửa<input name="hours" maxlength="60" value="${esc(c.hours)}"></label><label>Điện thoại<input name="phone" maxlength="30" value="${esc(c.phone)}"></label>
    <label class="full">Wi‑Fi cho khách<input name="wifi" maxlength="80" value="${esc(c.wifi)}"></label>
    <label>Số bàn<input name="tables" type="number" min="1" max="80" value="${+c.tables}"></label><label>VAT (%)<input name="vat" type="number" min="0" max="20" step="0.5" value="${+c.vat}"></label>
    <div class="row full" style="justify-content:flex-end"><button class="btn p">Lưu thông tin</button></div></form>
    <div style="display:grid;gap:14px;align-content:start">
      <div class="card"><h3>Ảnh nhà hàng trên màn hình chào</h3><div class="upl"><img src="${esc(hero || D.photoURL(D.HERO[0][0], 600, 375))}" alt="">${hero ? '' : '<p class="mut sm" style="max-width:24ch">Đang dùng ảnh mẫu. Tải ảnh chụp nhà hàng của bạn để thay.</p>'}</div><div class="row" style="margin-top:10px"><label class="btn">Tải ảnh lên…<input type="file" accept="image/*" id="hFile" hidden></label>${hero ? '<button class="lk r" data-act="heroDel">Dùng lại ảnh mẫu</button>' : ''}</div></div>
      <form class="card fgrid" id="bkF"><h3 class="full">Chuyển khoản (VietQR)</h3><div class="full" style="max-width:240px;justify-self:center">${qrSVG(vietQR(0, ''))}</div>
      <label>Ngân hàng<input name="bankName" maxlength="30" value="${esc(c.bankName || '')}"></label><label>Số tài khoản<input name="bankAcc" maxlength="30" value="${esc(c.bankAcc || '')}"></label>
      <label class="full">Chủ tài khoản<input name="bankHolder" maxlength="50" value="${esc(c.bankHolder || '')}"></label>
      <label class="full">Chuỗi mã VietQR (lấy từ mã QR ngân hàng)<textarea name="bankQR" rows="2" style="font-family:monospace;font-size:12px">${esc(c.bankQR || '')}</textarea></label>
      <p class="mut sm full" style="margin:0">Khi thanh toán, app tự tạo mã QR có sẵn số tiền và nội dung “HOAVAN BAN x” từ chuỗi này.</p>
      <div class="row full" style="justify-content:flex-end"><button class="btn p">Lưu</button></div></form>
      <div class="card"><h3>Đổi mã PIN quản lý</h3><form id="pinF" class="row"><input name="p" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="PIN mới 4 số" style="max-width:180px" required><button class="btn">Đổi PIN</button></form><p class="mut sm" style="margin:8px 0 0">PIN dùng để vào trang quản lý và thoát chế độ khách trên iPad (giữ tay 2 giây vào tên nhà hàng).</p></div>
      <div class="card"><h3>Kết nối & đồng bộ</h3><p class="sync-line"><i class="dot" data-sync-dot></i><span data-sync-text></span></p><p class="sm">Mã phòng dữ liệu: <code>${esc(S.room)}</code><br>${st.mode === 'firebase' ? 'Đang dùng Firebase Firestore.' : 'Máy chủ: ' + Object.entries(st.brokers).map(([h, v]) => esc(h) + ' (' + ({ online: 'đã kết nối', connecting: 'đang nối', offline: 'mất kết nối', error: 'lỗi' }[v] || v) + ')').join(', ')}</p><p class="mut sm" style="margin:0">Mọi thiết bị mở cùng địa chỉ trang này sẽ dùng chung dữ liệu. Để chạy ổn định lâu dài, dán cấu hình Firebase vào file <code>config.js</code>.</p></div>
      <div class="card"><h3>Dữ liệu</h3><div class="row"><button class="btn" data-act="sample">Tạo dữ liệu bán hàng mẫu (30 ngày)</button><button class="btn" data-act="sampleDel">Xoá dữ liệu mẫu</button></div><p class="mut sm" style="margin:8px 0 0">Dữ liệu mẫu giúp xem thử trang Thống kê. Hoá đơn mẫu được đánh dấu “mẫu”.</p></div>
    </div></div>`;
  syncUI();
  const f = $('#sF'); f.onsubmit = e => { e.preventDefault(); const d = {}; ['name', 'tagline', 'about', 'address', 'hours', 'phone', 'wifi'].forEach(k => d[k] = f[k].value.trim()); d.tables = Math.max(1, Math.min(80, +f.tables.value || 16)); d.vat = Math.max(0, +f.vat.value || 0); saveCfg(d); toast('Đã lưu. iPad đã cập nhật.'); };
  $('#hFile').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { const url = await shrink(file, 1280); const mid = S.newId('img'); S.set('media', mid, { data: url }); saveCfg({ hero: mid }); renderPane(true); toast('Đã cập nhật ảnh nhà hàng.'); } catch (x) { toast('Không đọc được ảnh này.'); } };
  $('#bkF').onsubmit = e => { e.preventDefault(); const f = e.target, q = f.bankQR.value.replace(/\s+/g, ''); if (q && !/^000201/.test(q)) { toast('Chuỗi VietQR không hợp lệ (phải bắt đầu bằng 000201).'); return; } saveCfg({ bankName: f.bankName.value.trim(), bankAcc: f.bankAcc.value.trim(), bankHolder: f.bankHolder.value.trim(), bankQR: q }); renderPane(true); toast('Đã lưu thông tin chuyển khoản.'); };
  $('#pinF').onsubmit = async e => { e.preventDefault(); const v = e.target.p.value; if (!/^\d{4}$/.test(v)) { toast('PIN gồm đúng 4 chữ số.'); return; } saveCfg({ pin: await sha(v) }); e.target.reset(); toast('Đã đổi PIN.'); };
}
function saveCfg(patch) { S.set('config', 'main', Object.assign({}, S.get('config', 'main') || {}, patch, { id: undefined })); }
function makeSample() {
  const all = menu(), by = c => all.filter(m => m.cat === c), R = Math.random, pick = a => a[(R() * a.length) | 0];
  const now = new Date(); let n = 0;
  for (let d = 29; d >= 0; d--) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d), wk = day.getDay(), cnt = 4 + ((R() * 5) | 0) + (wk === 0 || wk === 6 ? 4 : 0);
    for (let k = 0; k < cnt; k++) {
      const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 11 + ((R() * 11) | 0), (R() * 60) | 0).getTime(); if (t > Date.now()) continue;
      const lines = {}; const add = (m, q) => { lines[m.id] = lines[m.id] || { id: m.id, name: m.name, qty: 0, price: m.price, orig: m.price, cost: m.cost }; lines[m.id].qty += q; };
      add(pick(by('lau')), 1); for (let i = 0; i < 3 + ((R() * 4) | 0); i++) add(pick(by(pick(['thit', 'thit', 'haisan', 'rau', 'rau', 'mi']))), 1 + ((R() * 2) | 0)); add(pick(by('uong')), 1 + ((R() * 4) | 0));
      const items = Object.values(lines), sub = items.reduce((a, l) => a + l.price * l.qty, 0), cost = items.reduce((a, l) => a + l.cost * l.qty, 0);
      const billDisc = sub >= 1000000 && R() < 0.5 ? 100000 : 0, net = sub - billDisc, vat = Math.round(net * 0.08), method = pick(['cash', 'bank', 'bank', 'card']);
      S.set('bills', 'SMP' + t.toString(36) + k, { t, day: ymd(new Date(t)), table: String(1 + ((R() * 16) | 0)), items, sub, orig: sub, itemDisc: 0, promo: billDisc ? { id: 'p_bill', name: 'Đi nhóm đông' } : null, billDisc, extraPct: 0, extra: 0, net, vatPct: 8, vat, total: net + vat, cost, profit: net - cost, method, given: net + vat, change: 0, orders: [], status: 'paid', sample: true });
      n++;
    }
  }
  toast('Đã tạo ' + n + ' hoá đơn mẫu.');
}
function csv() {
  const rows = [['so_hd', 'thoi_gian', 'ban', 'tam_tinh', 'giam_khuyen_mai', 'giam_them', 'doanh_thu', 'vat', 'tong_thu', 'gia_von', 'lai_gop', 'thanh_toan', 'trang_thai', 'mon']].concat(bills().map(b => [b.id, dt(b.t), tName(b.table), b.sub, (b.itemDisc || 0) + (b.billDisc || 0), b.extra || 0, b.net, b.vat, b.total, b.cost, b.profit, MN[b.method] || b.method, b.status, (b.items || []).map(i => i.qty + 'x ' + i.name).join('; ')]));
  const txt = '﻿' + rows.map(r => r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = 'hoa-don-' + ymd(new Date()) + '.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function formModal(title, label, cb) {
  $('#mABody').innerHTML = `<h2>${esc(title)}</h2><form id="fmF" style="display:grid;gap:12px"><label>${esc(label)}<input name="v" required maxlength="80"></label><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-act="close">Thôi</button><button class="btn p">Xác nhận</button></div></form>`;
  $('#fmF').onsubmit = e => { e.preventDefault(); const v = e.target.v.value.trim(); if (!v) return; hide('#mA'); cb(v); };
  show('#mA'); setTimeout(() => $('#fmF input').focus(), 50);
}
function confirmModal(title, text, okLabel, cb) {
  $('#mABody').innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-act="close">Thôi</button><button class="btn p" id="cfOk">${esc(okLabel)}</button></div>`;
  $('#cfOk').onclick = () => { hide('#mA'); cb(); }; show('#mA');
}

/* ================= Sự kiện ================= */
window.HVAPP = { $, $$, esc, fmt, cfg, menu, item, promos, promoActive, priceOf, promoValue, promoScope, addToCart, cartLines, calc, mergeLines, openOrders, bills, call, openDrawer, closeDrawers, openDish, img, show, hide, toast, tName, ST, hm, ago, head, beep, renderPane: f => renderPane(f), getTable: () => table, kQR: () => ACT.kQR() };
const ACT = {
  goKiosk: () => { lsSet('hv:table', $('#homeTable').value); go('ban'); },
  goAdmin: () => go('admin'),
  start: () => { showWelcome(false); resetIdle(); },
  welcome: () => showWelcome(true),
  callOpen: () => show('#mCall'),
  ordersOpen: () => openDrawer('ordD'),
  cartOpen: () => openDrawer('cartD'),
  chatOpen: () => { hide('#mCall'); openDrawer('chatD'); },
  supEnd: b => confirmModal('Kết thúc hội thoại?', 'Xoá các tin nhắn của ' + tName(b.dataset.t) + '.', 'Kết thúc', () => window.HVChat.supEnd(b.dataset.t)),
  bkExport: () => window.HVChat.bkExport(),
  sqlCopy: () => { try { navigator.clipboard.writeText(window.HVChat.SQL); toast('Đã chép lệnh SQL.'); } catch (e) { toast('Hãy bôi đen và chép thủ công.'); } },
  drawerClose: closeDrawers,
  sendOrder,
  close: b => { const m = b.closest('.modal'); if (m) m.classList.remove('on'); if (m && m.id === 'mPin' && pinCb) { const cb = pinCb; pinCb = null; cb(false); } },
  dPlus: () => { dQty = Math.min(20, dQty + 1); $('#dQty').textContent = dQty; },
  dMinus: () => { dQty = Math.max(1, dQty - 1); $('#dQty').textContent = dQty; },
  dAdd: () => { if (!dItem) return; addToCart(dItem.id, dQty, $('#dNote').value.trim()); hide('#mDish'); toast('Đã thêm ' + dQty + ' × ' + dItem.name + ' vào giỏ.'); },
  lock: () => { adminOK = false; sessionStorage.removeItem('hvA'); go(''); },
  tSel: b => { selT = b.dataset.t; renderPane(true); if (innerWidth < 1180) setTimeout(() => $('#billp') && $('#billp').scrollIntoView({ behavior: 'smooth' }), 50); },
  qaOpen, payOpen, payOk,
  callDone: b => S.update('calls', b.dataset.id, { done: true }),
  oSt: b => S.update('orders', b.dataset.id, { status: b.dataset.s }),
  oVoid: b => confirmModal('Huỷ lượt gọi món này?', 'Các món trong lượt này sẽ không tính vào hoá đơn.', 'Huỷ lượt', () => S.update('orders', b.dataset.id, { status: 'void' })),
  print: () => { try { window.print(); } catch (e) { toast('Trình duyệt chặn lệnh in.'); } },
  bView: b => { const x = S.get('bills', b.dataset.id); if (x) showReceipt(x); },
  bVoid: b => formModal('Huỷ hoá đơn ' + b.dataset.id, 'Lý do huỷ (bắt buộc)', r => { S.update('bills', b.dataset.id, { status: 'void', voidReason: r, voidAt: Date.now() }); toast('Đã huỷ hoá đơn.'); }),
  csv,
  prEdit: b => prEdit(b.dataset.id),
  prDel: b => confirmModal('Xoá khuyến mãi?', 'Chương trình sẽ biến mất khỏi iPad ngay.', 'Xoá', () => { S.del('promos', b.dataset.id); renderPane(true); }),
  prY: b => { promoYear += +b.dataset.d; renderPane(true); },
  mEdit: b => mEdit(b.dataset.id),
  mDel: b => { S.del('menu', b.dataset.id); hide('#mA'); renderPane(true); },
  heroDel: () => { saveCfg({ hero: '' }); renderPane(true); },
  sample: makeSample,
  v3d: () => setMode(dMode === 'photo' ? 'spin' : 'photo'),
  kQR: () => { const c = calc(mergeLines(openOrders(table))); closeDrawers(); $('#mABody').innerHTML = `<div class="sent"><h2>Chuyển khoản · ${esc(tName(table))}</h2>${bankBox(c.total, 'HOAVAN ' + tName(table))}<p class="mut sm" style="margin:0">Số tiền dự kiến, đã gồm ưu đãi và VAT. Thu ngân sẽ xác nhận khi nhận được tiền.</p><div class="row" style="justify-content:center"><button class="btn big" data-act="close">Đóng</button><button class="btn p big" data-call="bill">Báo thu ngân đã chuyển</button></div></div>`; $('#mABody').parentElement.classList.add('kiosk-sheet'); show('#mA'); },
  sampleDel: () => confirmModal('Xoá dữ liệu mẫu?', 'Chỉ xoá các hoá đơn được đánh dấu mẫu. Hoá đơn thật giữ nguyên.', 'Xoá dữ liệu mẫu', () => { bills().filter(b => b.sample).forEach(b => S.del('bills', b.id)); toast('Đã xoá dữ liệu mẫu.'); }),
};
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal')) { if (e.target.id === 'mPin') ACT.close(e.target.firstElementChild); else e.target.classList.remove('on'); return; }
  const b = e.target.closest('[data-act],[data-kcat],[data-open],[data-add],[data-cq],[data-call],[data-v],[data-vm],[data-pin],[data-tab],[data-range],[data-brange],[data-theme],[data-qa],[data-pm],[data-given]'); if (!b) return;
  const d = b.dataset;
  if (d.act && ACT[d.act]) ACT[d.act](b);
  else if (d.kcat) { kCat = d.kcat; $$('#rail button').forEach(x => x.classList.toggle('on', x.dataset.kcat === kCat)); const s = $('#sec-' + kCat); if (s) s.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
  else if (d.open) { if (d.go) showWelcome(false); openDish(d.open); }
  else if (d.add) addToCart(d.add, 1, '');
  else if (d.cq != null) { const l = cart[+d.cq]; if (l) { l.qty += +d.d; if (l.qty <= 0) cart.splice(+d.cq, 1); saveCart(); renderCartBadge(); renderCart(); renderKiosk(); } }
  else if (d.call) call(d.call);
  else if (d.v) viewCtl(d.v, b);
  else if (d.vm) setMode(d.vm);
  else if (d.pin != null) pinKey(d.pin);
  else if (d.tab) setTab(d.tab);
  else if (d.range) { dashRange = d.range; renderPane(true); }
  else if (d.brange) { billR = d.brange; renderPane(true); }
  else if (d.theme) { saveCfg({ theme: d.theme }); renderPane(true); toast('Đã áp dụng giao diện cho iPad.'); }
  else if (d.qa) qaAdd(d.qa);
  else if (d.pm) { pay.method = d.pm; renderPay(); }
  else if (d.given) { $('#pGiven').value = d.given; updChange(); }
});
document.addEventListener('input', e => { if (e.target.id === 'pGiven') updChange(); if (e.target.id === 'billQ') { billQ = e.target.value; const pos = e.target.selectionStart; renderPane(true); const i = $('#billQ'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } });
document.addEventListener('change', e => {
  if (e.target.id === 'pPromo') { pay.promo = e.target.value; renderPay(); }
  if (e.target.id === 'pExtra') { pay.extra = +e.target.value; renderPay(); }
  if (e.target.dataset.prtoggle) { const p = promos().find(x => x.id === e.target.dataset.prtoggle); if (p) S.set('promos', p.id, Object.assign({}, p, { on: e.target.checked, id: undefined })); }
  if (e.target.dataset.mtoggle) { const m = item(e.target.dataset.mtoggle); if (m) S.set('menu', m.id, Object.assign({}, m, { on: e.target.checked, id: undefined })); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { const m = $$('.modal.on').pop(); if (m) ACT.close(m.firstElementChild); else closeDrawers(); }
  if ($('#mPin').classList.contains('on') && /^[0-9]$/.test(e.key)) pinKey(e.key);
  if ($('#mPin').classList.contains('on') && e.key === 'Backspace') pinKey('Xoá');
});
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (route === 'kiosk') resetIdle(); }, { passive: true }));
/* thoát chế độ khách: giữ 2 giây vào tên nhà hàng */
let lpT = 0;
$('.brand').addEventListener('pointerdown', () => { lpT = setTimeout(() => { lpT = -1; askPin(ok => { if (ok) { closeDrawers(); go(''); } }, 'PIN để thoát màn hình khách'); }, 2000); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('.brand').addEventListener(ev, () => { if (lpT > 0) clearTimeout(lpT); }));
$('.brand').addEventListener('click', e => { if (lpT === -1) { e.stopImmediatePropagation(); lpT = 0; } }, true);

let dataT = 0, pending = new Set();
S.subscribe(col => { syncUI(); pending.add(col); clearTimeout(dataT); dataT = setTimeout(() => { const cs = Array.from(pending); pending.clear(); cs.forEach(c => { kioskOnData(c); adminOnData(c); }); }, 120); });
setInterval(() => { if (route === 'admin' && adminOK && (aTab === 'kitchen' || aTab === 'pos')) renderPane(false); if (route === 'kiosk') { const tk = themeKey(); if (tk !== lastTheme) { lastTheme = tk; applyTheme(tk); } } }, 30000);
window.addEventListener('hashchange', onRoute);
syncUI(); onRoute();
if (!can3D) console.warn('WebGL không khả dụng: dùng ảnh tĩnh.');
})();
