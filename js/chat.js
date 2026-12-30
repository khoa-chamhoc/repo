/* Trợ lý ảo + cổng hỗ trợ khách hàng, tìm món, đánh giá, trang Dữ liệu.
   - Trợ lý ảo chạy ngay trên iPad (không cần máy chủ AI): hiểu tiếng Việt có/không dấu, trả lời về món, giá,
     khuyến mãi, giờ mở cửa, Wi‑Fi; gợi ý món theo số người; thêm món vào giỏ; gọi nhân viên; thanh toán QR.
   - Khi khách cần người thật: tin nhắn được gửi về trang Admin > Hỗ trợ khách, nhân viên trả lời trực tiếp. */
(function () {
'use strict';
const A = window.HVAPP, S = window.Store, D = window.HV_DATA;
const { $, $$, esc, fmt } = A;

/* ---------- xử lý chữ ---------- */
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9%\s]/g, ' ').replace(/\s+/g, ' ').trim();
const has = (q, ...ws) => ws.some(w => new RegExp('(^| )' + w + '( |$)').test(q));
const NUMW = { mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10 };
const SYN = {
  uyenuong: ['uyen uong', 'lau 2 ngan', 'lau hai ngan', '2 ngan', 'hai ngan'], tuxuyen: ['tu xuyen', 'cay te', 'lau cay'], namthanh: ['lau nam', 'nam thanh', 'thanh mat'],
  thai: ['lau thai', 'tomyum', 'tom yum', 'thai'], cachua: ['ca chua'], bomy: ['bo my', 'ba chi bo', 'bo thai lat'], wagyu: ['wagyu', 'bo uc', 'bo wagyu'],
  bacbo: ['bo cuon', 'cuon mo', 'bo cuon mo'], cuu: ['cuu', 'thit cuu'], heo: ['heo', 'lon', 'ba chi heo', 'iberico'], tom: ['tom', 'tom su'], muc: ['muc', 'muc ong'],
  sodiep: ['so diep', 'diep', 'hokkaido'], vien: ['vien', 'ca vien', 'bo vien', 'tom vien', 'vien tha lau'], kimcham: ['kim cham', 'nam kim cham'],
  namtonghop: ['nam tong hop', 'nam dong co', 'nam huong'], dauhu: ['dau hu', 'dau phu', 'tau hu'], rau: ['rau', 'rau tong hop', 'cai', 'cai thao'],
  ngo: ['ngo', 'bap'], mikeo: ['mi keo', 'mi', 'mi tuoi'], mien: ['mien', 'mien khoai lang'], tratac: ['tra tac', 'tac'], tradao: ['tra dao', 'dao'],
  bia: ['bia', 'bia tuoi'], khucbach: ['khuc bach', 'che', 'trang mieng'],
};
function dishKeys() {
  const keys = [];
  A.menu().forEach(m => { const ks = new Set([norm(m.name)].concat(SYN[m.id] || SYN[m.model] || [])); ks.forEach(k => k && keys.push([k, m.id])); });
  return keys.sort((a, b) => b[0].length - a[0].length);
}
/* tìm các món trong câu, kèm số lượng đứng trước ("2 bo my", "hai phan tom") */
function findDishes(q) {
  let rest = ' ' + q + ' '; const out = [];
  dishKeys().forEach(([k, id]) => {
    const re = new RegExp('(?:(\\d+|' + Object.keys(NUMW).join('|') + ')\\s+(?:phan |dia |ly |chai |coc |nồi |noi |khay |suat )?)?' + k.replace(/ /g, '\\s+') + '(?= )', 'g');
    rest = rest.replace(re, (m0, n) => { const qty = n ? (+n || NUMW[n] || 1) : 1; const ex = out.find(x => x.id === id); if (ex) ex.qty += qty; else out.push({ id, qty: Math.min(qty, 20), explicit: !!n }); return ' '; });
  });
  return out;
}

/* ---------- trạng thái chat trên iPad ---------- */
const LOG_KEY = () => 'hv:chat:' + A.getTable();
let log = [], mode = 'bot', seen = new Set(), unread = 0, since = 0;
function loadLog() {
  try { const j = JSON.parse(sessionStorage.getItem(LOG_KEY()) || 'null'); if (j) { log = (j.log || []).filter(m => !m.pending); mode = j.mode || 'bot'; since = j.since || Date.now(); seen = new Set(j.seen || []); return; } } catch (e) { /* */ }
  log = []; mode = 'bot'; since = Date.now(); seen = new Set();
}
function saveLog() { try { sessionStorage.setItem(LOG_KEY(), JSON.stringify({ log: log.filter(m => !m.pending).slice(-80), mode, since, seen: Array.from(seen).slice(-200) })); } catch (e) { /* */ } }
function reset() { try { sessionStorage.removeItem(LOG_KEY()); } catch (e) { /* */ } loadLog(); unread = 0; badge(); if ($('#chatD.on')) render(); }

function push(from, html, chips) { log.push({ from, html, chips: chips || null, t: Date.now() }); saveLog(); render(); }
const bot = (html, chips) => push('bot', html, chips);
const BASE_CHIPS = [['Món bán chạy', 'q:món bán chạy'], ['Gợi ý cho 4 người', 'q:gợi ý cho 4 người'], ['Khuyến mãi hôm nay', 'q:khuyến mãi'], ['Món chay', 'q:món chay'], ['Không ăn cay', 'q:món không cay'], ['Món của tôi tới đâu rồi?', 'q:món của tôi'], ['Thanh toán', 'q:thanh toán'], ['Gặp nhân viên', 'staff']];

function render() {
  const el = $('#chatLog'); if (!el) return;
  el.innerHTML = log.map((m, i) => `<div class="cm ${m.from}">${m.from === 'staff' ? '<span class="who">Nhân viên</span>' : ''}<div class="bub">${m.html}</div>${m.chips && i === log.length - 1 ? `<div class="cchips">${m.chips.map(c => `<button data-chip="${esc(c[1])}">${esc(c[0])}</button>`).join('')}</div>` : ''}</div>`).join('');
  el.scrollTop = el.scrollHeight;
  $('#chatMode').innerHTML = mode === 'staff' ? '<b class="live">●</b> Đang nhắn với nhân viên · <button class="lk" data-chip="bot">Quay lại trợ lý</button>' : 'Trợ lý ảo trả lời ngay · <button class="lk" data-chip="staff">Nhắn nhân viên</button>';
  $('#chatQ').placeholder = mode === 'staff' ? 'Nhắn cho nhân viên…' : 'Hỏi gì cũng được: “món nào không cay?”, “thêm 2 bò Mỹ”…';
}
function badge() { const b = $('#kChatN'); if (b) b.textContent = unread || ''; }
function open() {
  unread = 0; badge();
  if (!log.length) {
    const c = A.cfg();
    bot(`Xin chào! Mình là <b>trợ lý ảo của ${esc(c.name)}</b>. Mình có thể gợi ý món, báo giá và khuyến mãi, thêm món vào giỏ giúp bạn, gọi nhân viên hoặc hỗ trợ thanh toán.`, BASE_CHIPS);
  } else render();
  setTimeout(() => { const q = $('#chatQ'); if (q && matchMedia('(pointer:fine)').matches) q.focus(); }, 250);
}

/* ---------- thẻ món trong chat ---------- */
function dishCard(id, qty) {
  const m = A.item(id); if (!m) return '';
  const pr = A.priceOf(m, new Date()), off = m.on === false;
  return `<div class="cdish"><button class="cdimg" data-chip="open:${esc(id)}">${A.img(m, '', 200)}</button><div><b>${esc(m.name)}</b><span class="mut">${esc(m.desc || '')}</span><span class="cpr">${off ? 'Tạm hết' : fmt(pr.price)}${pr.price < pr.orig && !off ? ` <s>${fmt(pr.orig)}</s>` : ''}</span></div>${off ? '' : `<button class="cadd" data-chip="add:${esc(id)}:${qty || 1}" aria-label="Thêm ${esc(m.name)}">+${qty > 1 ? qty : ''}</button>`}</div>`;
}
const list = ids => `<div class="clist">${ids.map(id => dishCard(id)).join('')}</div>`;
function bestIds(n) {
  const cnt = {}; A.bills().filter(b => b.status === 'paid').forEach(b => (b.items || []).forEach(l => cnt[l.id] = (cnt[l.id] || 0) + l.qty));
  const on = A.menu().filter(m => m.on !== false);
  const ranked = on.slice().sort((a, b) => (cnt[b.id] || 0) - (cnt[a.id] || 0) || ((b.tags || []).includes('best') - (a.tags || []).includes('best')));
  return ranked.slice(0, n).map(m => m.id);
}
function combo(n) {
  n = Math.max(1, Math.min(20, n)); const on = id => { const m = A.item(id); return m && m.on !== false; };
  const pick = (ids, k) => ids.filter(on).slice(0, k);
  const lines = [];
  const pots = Math.ceil(n / 5); pick(['uyenuong', 'tuxuyen', 'thai'], 1).forEach(id => lines.push([id, pots]));
  const meats = Math.max(1, Math.round(n * 0.75)); const mi = pick(['bomy', 'bacbo', 'heo', 'wagyu', 'cuu'], Math.min(3, meats));
  mi.forEach((id, i) => lines.push([id, Math.ceil(meats / mi.length) - (i === mi.length - 1 && meats % mi.length ? 1 : 0) || 1]));
  if (n >= 2) pick(['tom', 'vien', 'muc'], n >= 4 ? 2 : 1).forEach(id => lines.push([id, 1]));
  pick(['rau', 'kimcham'], 2).forEach(id => lines.push([id, Math.max(1, Math.round(n / 3))]));
  pick(['dauhu'], 1).forEach(id => lines.push([id, 1])); pick(['mikeo'], 1).forEach(id => lines.push([id, Math.max(1, Math.round(n / 3))]));
  pick(['tradao'], 1).forEach(id => lines.push([id, n]));
  return lines;
}
const comboTotal = lines => lines.reduce((a, [id, q]) => a + A.priceOf(A.item(id), new Date()).price * q, 0);

/* ---------- bộ não trợ lý ---------- */
function answer(raw) {
  const q = norm(raw); if (!q) return;
  const c = A.cfg(), now = new Date();
  const dishes = findDishes(q);
  const ppl = (q.match(/(\d+|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi) (nguoi|khach|ban)\b/) || [])[1];

  if (has(q, 'nhan vien', 'gap nguoi', 'nguoi that', 'quan ly', 'khieu nai', 'phan nan', 'bao loi', 'gop y')) {
    toStaff(true); return;
  }
  if (/\b(huy|bo|xoa) (mon|gio)/.test(q)) { bot('Món đã gửi bếp thì cần nhân viên huỷ giúp. Món còn trong giỏ thì bạn mở <b>Giỏ món</b> và bấm “−” để bớt.', [['Mở giỏ món', 'cart'], ['Nhắn nhân viên', 'staff']]); return; }
  if (dishes.length && (dishes.some(d => d.explicit) && has(q, 'cho', 'xin') || has(q, 'them', 'goi', 'lay', 'order', 'cho toi', 'cho minh', 'cho em', 'cho anh', 'cho chi', 'muon an', 'an'))) {
    const ok = []; dishes.forEach(d => { const m = A.item(d.id); if (m && m.on !== false) { A.addToCart(d.id, d.qty, ''); ok.push(d.qty + ' × ' + esc(m.name)); } });
    if (ok.length) bot(`Đã thêm vào giỏ: <b>${ok.join(', ')}</b>. Khi chọn xong, bạn bấm “Gửi bếp” để bếp làm ngay nhé.`, [['Xem giỏ & gửi bếp', 'cart'], ['Gợi ý thêm món', 'q:món bán chạy']]);
    else bot('Món bạn chọn đang tạm hết, bạn xem món khác nhé.', BASE_CHIPS);
    return;
  }
  if (ppl) {
    const n = +ppl || NUMW[ppl] || 2, ls = combo(n);
    bot(`Gợi ý cho <b>${n} người</b> (khoảng ${fmt(comboTotal(ls))}, đã tính khuyến mãi theo món):<div class="clist">${ls.map(([id, k]) => dishCard(id, k)).join('')}</div>`, [['Thêm cả combo vào giỏ', 'combo:' + n], ['Mở giỏ món', 'cart']]);
    return;
  }
  if (OPENQ.test(q) && aiReady()) { askAI(raw, () => answerRules(q, raw, true)); return; }
  answerRules(q, raw);
}
function answerRules(q, raw, noAI) {
  const c = A.cfg(), now = new Date(), dishes = findDishes(q);
  if (dishes.length && has(q, 'gia', 'bao nhieu', 'nhieu tien', 'may tien', 'bn')) {
    bot(dishes.map(d => { const m = A.item(d.id), p = A.priceOf(m, now); return `<b>${esc(m.name)}</b>: ${fmt(p.price)}${p.price < p.orig ? ` (giá gốc ${fmt(p.orig)}, đang giảm nhờ “${esc(p.promo.name)}”)` : ''}${m.on === false ? ' · <i>tạm hết</i>' : ''}`; }).join('<br>') + list(dishes.map(d => d.id)));
    return;
  }
  if (dishes.length && has(q, 'cay', 'chay', 'co cay', 'an chay')) {
    bot(dishes.map(d => { const m = A.item(d.id), t = m.tags || []; return `<b>${esc(m.name)}</b>: ${t.includes('spicy') ? 'có vị cay (có thể ghi chú “ít cay”)' : 'không cay'}${t.includes('veg') ? ', người ăn chay dùng được' : ''}.`; }).join('<br>') + list(dishes.map(d => d.id)));
    return;
  }
  if (has(q, 'ban chay', 'ngon nhat', 'goi y', 'nen an', 'nen goi', 'dac biet', 'recommend', 'signature', 'mon ngon', 'ngon', 'hot')) { bot('Đây là các món được gọi nhiều nhất ở quán:' + list(bestIds(5)), [['Gợi ý cho 4 người', 'q:gợi ý cho 4 người'], ['Món chay', 'q:món chay']]); return; }
  if (has(q, 'chay', 'an chay', 'thuan chay', 'vegan')) { const ids = A.menu().filter(m => (m.tags || []).includes('veg') && m.on !== false).map(m => m.id); bot('Các món chay được (nước lẩu nấm là lựa chọn hợp nhất):' + list(ids)); return; }
  if (has(q, 'khong cay', 'it cay', 'tre em', 'em be', 'con nit', 'tre nho', 'nguoi gia')) { const ids = A.menu().filter(m => m.cat === 'lau' && !(m.tags || []).includes('spicy') && m.on !== false).map(m => m.id); bot('Nước lẩu không cay, hợp cho trẻ em và người lớn tuổi. Với lẩu cay, bạn có thể ghi chú “ít cay” khi thêm món.' + list(ids)); return; }
  if (has(q, 'cay', 'cay nhat', 'that cay')) { const ids = A.menu().filter(m => (m.tags || []).includes('spicy') && m.on !== false).map(m => m.id); bot('Các món cay của quán:' + list(ids)); return; }
  if (has(q, 'khuyen mai', 'giam gia', 'uu dai', 'sale', 'voucher', 'km', 'giam')) {
    const act = A.promos().filter(p => A.promoActive(p, now));
    bot(act.length ? 'Ưu đãi đang áp dụng lúc này:<ul>' + act.map(p => `<li><b>${esc(p.name)}</b> (${A.promoValue(p)}): ${esc(p.desc || A.promoScope(p))}</li>`).join('') + '</ul>Giá trên thực đơn đã tự trừ ưu đãi theo món. Ưu đãi hoá đơn được tính khi thanh toán.' : 'Hiện chưa có chương trình khuyến mãi nào. Bạn quay lại sau nhé!');
    return;
  }
  if (has(q, 'wifi', 'wi fi', 'mat khau', 'pass', 'password', 'mang')) { bot(c.wifi ? `Wi‑Fi của quán: <b>${esc(c.wifi)}</b>` : 'Quán chưa cài thông tin Wi‑Fi, bạn hỏi nhân viên giúp mình nhé.'); return; }
  if (has(q, 'gio mo cua', 'mo cua', 'dong cua', 'may gio', 'gio', 'bao gio')) { bot(`Giờ mở cửa: <b>${esc(c.hours || 'chưa cập nhật')}</b>.`); return; }
  if (has(q, 'dia chi', 'o dau', 'cho nao', 'duong', 'chi nhanh', 'ban do')) { bot(`Địa chỉ: <b>${esc(c.address || '')}</b>.`); return; }
  if (has(q, 'so dien thoai', 'sdt', 'hotline', 'dien thoai', 'lien he', 'dat ban')) { bot(`Điện thoại / đặt bàn: <b>${esc(c.phone || '')}</b>.`); return; }
  if (has(q, 'thanh toan', 'tinh tien', 'hoa don', 'bill', 'chuyen khoan', 'qr', 'tra tien', 'quet ma', 'the', 'tien mat')) {
    const op = A.openOrders(A.getTable());
    if (!op.length) { bot('Bàn mình chưa gọi món nào nên chưa có hoá đơn.'); return; }
    const t = A.calc(A.mergeLines(op));
    bot(`Tổng dự kiến của ${esc(A.tName(A.getTable()))}: <b>${fmt(t.total)}</b> (đã gồm ưu đãi và VAT ${t.vatPct}%). Quán nhận tiền mặt, thẻ và chuyển khoản QR.`, [['Chuyển khoản bằng QR', 'qr'], ['Gọi nhân viên tính tiền', 'call:bill'], ['Xem món đã gọi', 'orders']]);
    return;
  }
  if (has(q, 'nuoc lau', 'them nuoc', 'cham nuoc', 'can nuoc', 'het nuoc')) { A.call('broth'); bot('Mình đã báo nhân viên mang thêm nước lẩu ra bàn bạn rồi nhé.'); return; }
  if (has(q, 'chen', 'dua', 'muong', 'khan', 'bat', 'ly', 'coc', 'da', 'nuoc cham', 'tuong', 'sot')) { A.call('tools'); bot('Mình đã báo nhân viên mang thêm chén đũa, khăn và đồ chấm ra bàn.'); return; }
  if (has(q, 'mon cua toi', 'bao lau', 'lau qua', 'cham qua', 'chua len', 'chua co', 'trang thai', 'toi dau', 'den dau', 'doi lau', 'chua thay')) {
    const op = A.openOrders(A.getTable());
    if (!op.length) { bot('Bàn mình chưa gửi món nào cho bếp. Bạn chọn món rồi bấm “Gửi bếp” nhé.'); return; }
    const old = op.filter(o => o.status !== 'served' && Date.now() - o.t > 15 * 60000);
    bot(op.map(o => `Lượt gọi lúc ${A.hm(o.t)}: <b>${A.ST[o.status] || o.status}</b> (${o.items.reduce((a, l) => a + l.qty, 0)} món)`).join('<br>') + (old.length ? '<br>Có lượt gọi chờ hơn 15 phút, mình nhắc nhân viên giúp bạn nhé?' : ''), old.length ? [['Nhắc bếp giúp tôi', 'remind'], ['Xem món đã gọi', 'orders']] : [['Xem món đã gọi', 'orders']]);
    return;
  }
  if (has(q, 'gio hang', 'gio mon', 'da chon', 'trong gio')) { const ls = A.cartLines(); bot(ls.length ? 'Trong giỏ đang có: ' + ls.map(l => `${l.qty} × ${esc(l.name)}`).join(', ') + '.' : 'Giỏ món đang trống.', [['Mở giỏ món', 'cart']]); return; }
  if (has(q, 'di ung', 'dau phong', 'lac', 'gluten', 'sua', 'hai san', 'tom cua', 'bau', 'mang thai')) { bot('Nếu bạn dị ứng (hải sản, đậu phộng, sữa…), hãy ghi chú ở từng món hoặc nhắn nhân viên để bếp tách riêng dụng cụ. Nước lẩu nấm và lẩu cà chua không có hải sản.', [['Nhắn nhân viên', 'staff'], ['Món chay', 'q:món chay']]); return; }
  if (has(q, 'thuc don', 'menu', 'co mon gi', 'co gi', 'danh muc', 'mon an')) { bot('Thực đơn có: ' + D.CATS.map(ct => `<button class="lk" data-chip="cat:${ct.id}">${esc(ct.name)}</button>`).join(' · ') + '.'); return; }
  if (dishes.length) { bot('Món bạn hỏi đây:' + list(dishes.map(d => d.id))); return; }
  if (has(q, 'xin chao', 'chao', 'hello', 'hi', 'alo', 'ban oi', 'em oi', 'shop')) { bot('Chào bạn! Bạn cần mình giúp gì nè?', BASE_CHIPS); return; }
  if (has(q, 'cam on', 'thanks', 'thank', 'ok', 'oke', 'tot', 'tuyet')) { bot('Cảm ơn bạn! Chúc bạn ngon miệng 🍲', BASE_CHIPS.slice(0, 4)); return; }
  if (noAI) notUnderstood(); else askAI(raw, notUnderstood);
}
const notUnderstood = () => bot('Mình chưa hiểu ý bạn lắm. Bạn thử hỏi theo các gợi ý bên dưới, hoặc nhắn trực tiếp cho nhân viên nhé.', BASE_CHIPS);

/* ---------- AI trả lời câu hỏi mở ----------
   Gọi Supabase Edge Function "hv-ai" (Google Gemini miễn phí hoặc Claude; khoá AI nằm ở máy chủ, không có trong trang).
   Thao tác (thêm món, gọi nhân viên, thanh toán) vẫn do luật ở trên xử lý ngay; AI lo các câu hỏi tự do.
   Nếu AI chưa bật / lỗi mạng: tự quay về câu trả lời có sẵn. */
const OPENQ = /(^| )(nhu the nao|the nao|lam sao|tai sao|vi sao|khac gi|khac nhau|so sanh|co nen|nen chon|la gi|la mon gi|giai thich|cach an|an sao|an kem|an voi|calo|dinh duong|healthy|giam can|tu van|hop voi|phu hop)( |$)/;
let aiOffUntil = 0;
const aiReady = () => Date.now() > aiOffUntil && !!sbCfg();
function sbCfg() {
  try { const o = JSON.parse(localStorage.getItem('hv:sb') || 'null'); if (o && o.url) return o; } catch (e) { /* */ }
  const c = (window.HV_CONFIG || {}).supabase; return c && c.url ? c : null;
}
const txt = h => { const d = document.createElement('div'); d.innerHTML = h || ''; d.querySelectorAll('.clist,.cchips').forEach(x => x.remove()); return d.textContent.replace(/\s+/g, ' ').trim(); };
function aiCtx() {
  const c = A.cfg(), now = new Date(), cat = id => (D.CATS.find(x => x.id === id) || {}).name || id;
  const menu = A.menu().map(m => { const p = A.priceOf(m, now); return [m.id, m.name, cat(m.cat), p.price + 'đ' + (p.price < p.orig ? ' (gốc ' + p.orig + 'đ)' : ''), (m.tags || []).join(' '), m.on === false ? 'TẠM HẾT' : '', m.desc || ''].join(' | '); }).join('\n');
  const promos = A.promos().filter(p => A.promoActive(p, now)).map(p => `- ${p.name} (${A.promoValue(p)}): ${p.desc || A.promoScope(p)}`).join('\n') || '(không có)';
  const cart = A.cartLines().map(l => `${l.qty} × ${l.name}`).join(', ') || '(trống)';
  const ords = A.openOrders(A.getTable()).map(o => `lúc ${A.hm(o.t)}: ${A.ST[o.status] || o.status}, ${o.items.map(l => l.qty + '×' + l.name).join(', ')}`).join('\n') || '(chưa gọi)';
  return `Tên quán: ${c.name}\nGiờ mở cửa: ${c.hours || '?'}\nĐịa chỉ: ${c.address || '?'}\nĐiện thoại: ${c.phone || '?'}\nWi-Fi: ${c.wifi || 'hỏi nhân viên'}\nThanh toán: tiền mặt, thẻ, chuyển khoản QR (nút "Thanh toán" trên iPad). VAT ${c.vat != null ? c.vat : 8}%.\nBàn của khách: ${A.tName(A.getTable())}\nGiờ hiện tại: ${now.toLocaleString('vi-VN')}\n\nTHỰC ĐƠN (id | tên | nhóm | giá hiện tại | nhãn: spicy=cay, veg=chay, best=bán chạy | tình trạng | mô tả):\n${menu}\n\nKHUYẾN MÃI ĐANG CHẠY:\n${promos}\n\nGIỎ MÓN CHƯA GỬI: ${cart}\nCÁC LƯỢT ĐÃ GỬI BẾP:\n${ords}`;
}
function aiHTML(t) {
  let ids = []; t = String(t).replace(/^\s*MON\s*:\s*(.+)$/gmi, (_, l) => { ids = ids.concat(l.split(/[,\s]+/)); return ''; }).trim();
  ids = Array.from(new Set(ids.map(x => x.trim()).filter(id => id && A.item(id)))).slice(0, 4);
  const body = esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^[-•*] /gm, '• ').replace(/\n/g, '<br>');
  return body + (ids.length ? list(ids) : '') + '<span class="aitag">✦ Trợ lý AI</span>';
}
function askAI(raw, fallback) {
  const cfg = sbCfg();
  if (!cfg || Date.now() < aiOffUntil) { fallback(); return; }
  const hist = log.slice(0, -1).filter(m => m.from === 'me' || m.from === 'bot').slice(-8).map(m => ({ r: m.from === 'me' ? 'user' : 'assistant', t: txt(m.html).slice(0, 600) })).filter(h => h.t);
  log.push({ from: 'bot', html: '<span class="typing"><i></i><i></i><i></i></span>', pending: 1, t: Date.now() }); render();
  const entry = log[log.length - 1];
  const done = () => { const i = log.indexOf(entry); if (i >= 0) log.splice(i, 1); };
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 30000);
  fetch(cfg.url.replace(/\/$/, '') + '/functions/v1/hv-ai', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', apikey: cfg.anonKey }, body: JSON.stringify({ q: String(raw).slice(0, 400), ctx: aiCtx().slice(0, 14000), hist }) })
    .then(r => r.json().catch(() => ({ error: 'http' + r.status })))
    .then(j => {
      clearTimeout(to); done();
      if (j && j.text) { bot(aiHTML(j.text), [['Gặp nhân viên', 'staff'], ['Món bán chạy', 'q:món bán chạy']]); return; }
      const e = j && j.error;
      if (e === 'no_key' || e === 'bad_key' || e === 'origin' || e === 'cap') aiOffUntil = Date.now() + 10 * 60000;
      else if (e === 'rate') aiOffUntil = Date.now() + 2 * 60000;
      fallback();
    })
    .catch(() => { clearTimeout(to); done(); aiOffUntil = Date.now() + 60000; fallback(); });
}
function toStaff(fromBot) {
  mode = 'staff'; saveLog();
  bot('Mình đã chuyển sang <b>nhân viên</b>. Bạn nhập tin nhắn, nhân viên sẽ trả lời ngay tại đây.' + (fromBot ? ' Mình cũng đã báo nhân viên tới bàn.' : ''), fromBot ? null : [['Gọi nhân viên tới bàn', 'call:staff']]);
  if (fromBot) A.call('staff');
}
function send(text) {
  text = String(text || '').trim().slice(0, 300); if (!text) return;
  push('me', esc(text));
  if (mode === 'staff') { S.set('msgs', S.newId('m'), { table: String(A.getTable()), from: 'guest', text, t: Date.now() }); return; }
  setTimeout(() => answer(text), 250);
}
function chip(v) {
  if (v.startsWith('q:')) { send(v.slice(2)); return; }
  if (v === 'staff') { toStaff(false); return; }
  if (v === 'bot') { mode = 'bot'; saveLog(); bot('Trợ lý ảo đây! Bạn cần gì nè?', BASE_CHIPS); return; }
  if (v === 'cart') { A.openDrawer('cartD'); return; }
  if (v === 'orders') { A.openDrawer('ordD'); return; }
  if (v === 'qr') { A.kQR(); return; }
  if (v === 'remind') { A.call('staff'); S.set('msgs', S.newId('m'), { table: String(A.getTable()), from: 'guest', text: '[Trợ lý] Khách nhắc: có món chờ hơn 15 phút.', t: Date.now() }); bot('Đã nhắc nhân viên và bếp. Xin lỗi bạn vì phải chờ!'); return; }
  if (v.startsWith('call:')) { A.call(v.slice(5)); bot('Đã báo nhân viên rồi nhé.'); return; }
  if (v.startsWith('open:')) { A.closeDrawers(); A.openDish(v.slice(5)); return; }
  if (v.startsWith('add:')) { const [, id, k] = v.split(':'); const m = A.item(id); if (m && m.on !== false) { A.addToCart(id, +k || 1, ''); bot(`Đã thêm ${+k || 1} × <b>${esc(m.name)}</b> vào giỏ.`, [['Xem giỏ & gửi bếp', 'cart']]); } return; }
  if (v.startsWith('combo:')) { const ls = combo(+v.slice(6)); ls.forEach(([id, k]) => A.addToCart(id, k, '')); bot(`Đã thêm combo ${ls.length} món vào giỏ. Bạn kiểm tra lại rồi bấm “Gửi bếp” nhé.`, [['Xem giỏ & gửi bếp', 'cart']]); return; }
  if (v.startsWith('cat:')) { A.closeDrawers(); const b = $(`#rail [data-kcat="${v.slice(4)}"]`); if (b) b.click(); return; }
}
/* tin nhắn nhân viên gửi về iPad */
function onMsgs() {
  if (!A.getTable()) return;
  const mine = S.all('msgs').filter(m => m.from === 'staff' && String(m.table) === String(A.getTable()) && m.t >= since && !seen.has(m.id)).sort((a, b) => a.t - b.t);
  if (!mine.length) return;
  mine.forEach(m => { seen.add(m.id); log.push({ from: 'staff', html: esc(m.text), t: m.t }); });
  mode = 'staff'; saveLog();
  if ($('#chatD.on')) render(); else { unread += mine.length; badge(); A.toast('Nhân viên: ' + mine[mine.length - 1].text, 5000); }
}

/* ---------- đánh giá sau bữa ăn (học từ app Haidilao/Grab) ---------- */
function rateHTML(table) {
  return `<div class="rate" data-rtable="${esc(table)}"><p class="mut sm" style="margin:0">Bạn thấy bữa ăn hôm nay thế nào?</p><div class="stars">${[1, 2, 3, 4, 5].map(i => `<button data-rate="${i}" aria-label="${i} sao">★</button>`).join('')}</div><div class="rtags">${['Món ngon', 'Phục vụ nhanh', 'Nhân viên thân thiện', 'Không gian đẹp', 'Món ra chậm', 'Giá cao'].map(t => `<button data-rtag="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>`;
}
document.addEventListener('click', e => {
  const st = e.target.closest('[data-rate]'), tg = e.target.closest('[data-rtag]');
  if (st) { const box = st.closest('.rate'); const n = +st.dataset.rate; $$('[data-rate]', box).forEach(b => b.classList.toggle('on', +b.dataset.rate <= n)); box.dataset.stars = n; saveRate(box); }
  if (tg) { tg.classList.toggle('on'); const box = tg.closest('.rate'); if (box.dataset.stars) saveRate(box); }
});
function saveRate(box) {
  const id = box.dataset.fid || (box.dataset.fid = S.newId('f'));
  S.set('feedback', id, { table: box.dataset.rtable, stars: +box.dataset.stars, tags: $$('[data-rtag].on', box).map(b => b.dataset.rtag), t: Date.now() });
  const p = box.querySelector('p'); if (p) p.textContent = 'Cảm ơn bạn đã đánh giá!';
}

/* ---------- tìm món nhanh ---------- */
document.addEventListener('input', e => {
  if (e.target.id !== 'kSearch') return;
  const q = norm(e.target.value);
  $$('#kgrid .dcard').forEach(card => { const t = norm(card.textContent); card.hidden = !!q && !q.split(' ').every(w => t.includes(w)); });
  $$('#kgrid .ksec').forEach(s => { s.hidden = !$$('.dcard', s).some(c => !c.hidden); });
  const none = q && !$$('#kgrid .dcard').some(c => !c.hidden); let nb = $('#kNone');
  if (none && !nb) { nb = document.createElement('p'); nb.id = 'kNone'; nb.className = 'mut'; $('#kgrid').prepend(nb); }
  if (nb) { nb.hidden = !none; nb.innerHTML = 'Không tìm thấy món phù hợp. <button class="lk" data-act="chatOpen">Hỏi trợ lý</button>'; }
});

/* ---------- sự kiện chat ---------- */
document.addEventListener('click', e => { const b = e.target.closest('[data-chip]'); if (b && b.closest('#chatD')) { e.preventDefault(); chip(b.dataset.chip); } });
document.addEventListener('submit', e => { if (e.target.id === 'chatF') { e.preventDefault(); const q = $('#chatQ'); send(q.value); q.value = ''; } });

/* ================= ADMIN: Hỗ trợ khách ================= */
let supSel = null;
const readKey = 'hv:supread';
const lastRead = () => { try { return JSON.parse(localStorage.getItem(readKey) || '{}'); } catch (e) { return {}; } };
function markRead(t) { const r = lastRead(); r[t] = Date.now(); try { localStorage.setItem(readKey, JSON.stringify(r)); } catch (e) { /* */ } }
function convs() {
  const by = {}; S.all('msgs').filter(m => Date.now() - m.t < 24 * 3600e3).forEach(m => { (by[m.table] = by[m.table] || []).push(m); });
  const r = lastRead();
  return Object.entries(by).map(([t, ms]) => { ms.sort((a, b) => a.t - b.t); return { t, ms, last: ms[ms.length - 1], unread: ms.filter(m => m.from === 'guest' && m.t > (r[t] || 0)).length }; }).sort((a, b) => b.last.t - a.last.t);
}
function unreadTotal() { return convs().reduce((a, c) => a + c.unread, 0); }
const QUICK = ['Dạ nhân viên tới bàn ngay ạ.', 'Dạ món đang được chuẩn bị, khoảng 5 phút nữa ạ.', 'Dạ quán đã nhận, cảm ơn anh/chị!', 'Dạ anh/chị vui lòng chờ một chút ạ.'];
function adminPane(el) {
  const cs = convs(); if (!supSel && cs[0]) supSel = cs[0].t;
  const cur = cs.find(c => c.t === supSel);
  if (cur) markRead(cur.t);
  el.innerHTML = A.head('Hỗ trợ khách', 'Tin nhắn khách gửi từ iPad tại bàn (qua nút Hỗ trợ). Trả lời tại đây, khách thấy ngay trên iPad.') +
    `<div class="sup"><div class="card suplist">${cs.length ? cs.map(c => `<button class="${c.t === supSel ? 'on' : ''}" data-sup="${esc(c.t)}"><b>${esc(A.tName(c.t))}</b>${c.unread && c.t !== supSel ? `<i class="nb">${c.unread}</i>` : ''}<span>${esc(c.last.text).slice(0, 60)}</span><small>${A.ago(c.last.t)}</small></button>`).join('') : '<p class="mut">Chưa có tin nhắn nào hôm nay.</p>'}</div>
    <div class="card supthread">${cur ? `<div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(A.tName(cur.t))}</h3><button class="lk r" data-act="supEnd" data-t="${esc(cur.t)}">Kết thúc hội thoại</button></div>
      <div class="suplog" id="supLog">${cur.ms.map(m => `<div class="cm ${m.from === 'guest' ? 'bot' : 'me'}"><div class="bub">${esc(m.text)}</div><small class="mut">${A.hm(m.t)}</small></div>`).join('')}</div>
      <div class="cchips">${QUICK.map(t => `<button data-supq="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <form id="supF" class="chatin"><input id="supQ" placeholder="Trả lời ${esc(A.tName(cur.t))}…" autocomplete="off" maxlength="300"><button class="btn p">Gửi</button></form>` : '<p class="mut">Chọn một bàn bên trái.</p>'}</div></div>`;
  const lg = $('#supLog'); if (lg) lg.scrollTop = lg.scrollHeight;
  const f = $('#supF'); if (f) f.onsubmit = e => { e.preventDefault(); reply($('#supQ').value); };
}
function reply(text) { text = String(text || '').trim(); if (!text || !supSel) return; S.set('msgs', S.newId('m'), { table: String(supSel), from: 'staff', text, t: Date.now() }); A.renderPane(true); setTimeout(() => { const q = $('#supQ'); if (q) q.focus(); }, 50); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-sup],[data-supq]'); if (!b) return;
  if (b.dataset.sup) { supSel = b.dataset.sup; A.renderPane(true); } else reply(b.dataset.supq);
});
function supEnd(t) { S.all('msgs').filter(m => String(m.table) === String(t)).forEach(m => S.del('msgs', m.id)); supSel = null; A.renderPane(true); }
let knownMsgs = null;
function adminOnMsgs() {
  const all = S.all('msgs');
  if (knownMsgs) all.forEach(m => { if (!knownMsgs.has(m.id)) { knownMsgs.add(m.id); if (m.from === 'guest' && Date.now() - m.t < 60000) { A.beep(2); A.toast(A.tName(m.table) + ' nhắn: ' + m.text, 6000); } } });
  else knownMsgs = new Set(all.map(m => m.id));
}

/* ================= ADMIN: Dữ liệu (Supabase, sao lưu, đánh giá) ================= */
const SQL = `-- Chạy 1 lần trong Supabase: SQL Editor > New query > dán > Run
create table if not exists public.hv_docs (
  room text not null,
  col  text not null,
  id   text not null,
  doc  jsonb not null,
  t    bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (room, col, id),
  constraint hv_col_ok check (col in ('config','menu','promos','orders','calls','bills','media','msgs','feedback')),
  constraint hv_id_ok check (char_length(id) between 1 and 80),
  constraint hv_size_ok check (pg_column_size(doc) < 1500000)
);
alter table public.hv_docs enable row level security;
-- Chỉ đọc/ghi được dữ liệu của đúng phòng nhà hàng này; không ai xoá được dữ liệu.
create policy "hv_read"   on public.hv_docs for select to anon, authenticated using (room = '${S.room}');
create policy "hv_insert" on public.hv_docs for insert to anon, authenticated with check (room = '${S.room}');
create policy "hv_update" on public.hv_docs for update to anon, authenticated using (room = '${S.room}') with check (room = '${S.room}');
grant select, insert, update on public.hv_docs to anon, authenticated;
alter table public.hv_docs replica identity full;
alter publication supabase_realtime add table public.hv_docs;`;
function dataPane(el) {
  const st = S.status, sbc = (window.HV_CONFIG || {}).supabase || {};
  const counts = S.COLS.map(c => [c, S.all(c).length]);
  const fb = S.all('feedback'), avg = fb.length ? fb.reduce((a, f) => a + (+f.stars || 0), 0) / fb.length : 0;
  const tagc = {}; fb.forEach(f => (f.tags || []).forEach(t => tagc[t] = (tagc[t] || 0) + 1));
  const NAMES = { config: 'Cấu hình', menu: 'Món đã sửa', promos: 'Khuyến mãi', orders: 'Lượt gọi món', calls: 'Yêu cầu từ bàn', bills: 'Hoá đơn', media: 'Ảnh tải lên', msgs: 'Tin nhắn hỗ trợ', feedback: 'Đánh giá' };
  const sbState = st.mode === 'supabase' ? (st.supabase === 'online' ? '<span class="pill run">Đang lưu trên Supabase</span>' : st.supabase === 'error' ? '<span class="pill offp">Lỗi Supabase</span>' : '<span class="pill end">Đang kết nối…</span>') : '<span class="pill end">Chưa kết nối Supabase</span>';
  el.innerHTML = A.head('Dữ liệu', 'Nơi lưu dữ liệu của nhà hàng, sao lưu và đánh giá của khách.') +
    `<div class="g2"><div style="display:grid;gap:14px;align-content:start">
      <div class="card"><h3>Cơ sở dữ liệu Supabase ${sbState}</h3>
        <p class="sm">Supabase là cơ sở dữ liệu PostgreSQL thật trên đám mây: đơn, hoá đơn, thực đơn… được lưu vĩnh viễn và đồng bộ tức thời cho mọi iPad. Khi chưa kết nối, app vẫn chạy bằng máy chủ đồng bộ công cộng (MQTT).</p>
        ${st.sbError ? `<p class="err">${esc(st.sbError)}</p>` : ''}
        <form id="sbF" class="fgrid"><label class="full">Project URL<input name="url" placeholder="https://xxxx.supabase.co" value="${esc(sbc.url || '')}"></label>
        <label class="full">Khoá anon public<input name="key" placeholder="eyJhbGciOi..." value="${esc(sbc.anonKey || '')}"></label>
        <div class="row full" style="justify-content:space-between"><span class="mut sm">Lưu trên máy này. Để mọi iPad tự dùng, điền vào <code>config.js</code>.</span><button class="btn p">Lưu & kết nối</button></div></form>
        <details style="margin-top:10px" ${st.supabase === 'online' ? '' : 'open'}><summary class="sm"><b>Lệnh SQL tạo bảng & cách cài Supabase</b></summary><ol class="sm"><li>Vào supabase.com, đăng nhập bằng GitHub, bấm <b>New project</b>.</li><li>Mở <b>SQL Editor</b>, dán đoạn lệnh bên dưới rồi bấm <b>Run</b>.</li><li>Vào <b>Project Settings → API</b>, chép <b>Project URL</b> và khoá <b>anon public</b>, dán vào ô phía trên.</li></ol><textarea readonly rows="9" style="font-family:monospace;font-size:12px;width:100%">${esc(SQL)}</textarea><button type="button" class="btn" data-act="sqlCopy">Chép lệnh SQL</button></details>
      </div>
      <div class="card"><h3>Đang lưu</h3><table class="stack"><tbody>${counts.map(([c, n]) => `<tr><td>${NAMES[c] || c}</td><td class="n"><b>${n}</b></td></tr>`).join('')}</tbody></table><p class="mut sm" style="margin:8px 0 0">Mã phòng dữ liệu: <code>${esc(S.room)}</code></p></div>
    </div><div style="display:grid;gap:14px;align-content:start">
      <div class="card"><h3>Đánh giá của khách</h3>${fb.length ? `<div class="bigt" style="color:#d99a00">${avg.toFixed(1)} ★</div><p class="mut sm">${fb.length} lượt đánh giá sau bữa ăn</p><div class="rtags">${Object.entries(tagc).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<span class="pill run">${esc(t)} · ${n}</span>`).join(' ')}</div>` : '<p class="mut">Chưa có đánh giá. Khách đánh giá trên iPad sau khi thanh toán.</p>'}</div>
      <div class="card"><h3>Sao lưu & khôi phục</h3><p class="sm">Tải toàn bộ dữ liệu về máy (file .json) hoặc nạp lại từ file sao lưu.</p><div class="row"><button class="btn" data-act="bkExport">Tải bản sao lưu</button><label class="btn">Khôi phục từ file…<input type="file" accept="application/json,.json" id="bkFile" hidden></label></div></div>
    </div></div>`;
  $('#sbF').onsubmit = e => {
    e.preventDefault(); const url = e.target.url.value.trim().replace(/\/+$/, ''), key = e.target.key.value.trim();
    if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/.test(url)) { A.toast('Project URL phải có dạng https://xxxx.supabase.co'); return; }
    try { if (url && key) localStorage.setItem('hv:sb', JSON.stringify({ url, anonKey: key })); else localStorage.removeItem('hv:sb'); } catch (x) { /* */ }
    A.toast('Đã lưu. Đang tải lại để kết nối…'); setTimeout(() => location.reload(), 700);
  };
  $('#bkFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); let n = 0; Object.entries(j.data || {}).forEach(([col, docs]) => { if (!S.COLS.includes(col)) return; Object.entries(docs).forEach(([id, d]) => { if (d && typeof d === 'object' && !d._del) { S.set(col, id, d); n++; } }); }); A.toast('Đã khôi phục ' + n + ' bản ghi.'); A.renderPane(true); }
    catch (x) { A.toast('File sao lưu không hợp lệ.'); }
  };
}
function bkExport() {
  const data = {}; S.COLS.forEach(c => { data[c] = {}; Object.entries(S.raw(c)).forEach(([id, d]) => { if (!d._del) data[c][id] = d; }); });
  const blob = new Blob([JSON.stringify({ app: 'hoavan', room: S.room, at: new Date().toISOString(), data })], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hoavan-saoluu-' + D.ymd(new Date()) + '.json'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

window.HVChat = { open, reset, onMsgs, rateHTML, adminPane, dataPane, adminOnMsgs, unreadTotal, supEnd, bkExport, SQL, answer, norm, findDishes, loadLog, askAI, aiCtx, aiHTML };
loadLog();
})();
