/* Store: dữ liệu dùng chung giữa iPad tại bàn và Admin.
   - Mỗi tài liệu: { ...dữ liệu, _t: thời điểm sửa } ; xoá = { _del: 1, _t }
   - Đồng bộ: MQTT công cộng (2 máy chủ song song, tin nhắn "retained") + BroadcastChannel giữa các tab
   - Tuỳ chọn: Firebase Firestore nếu HV_CONFIG.firebase được điền.
   - Luôn lưu bản sao trên máy (localStorage) để dùng khi mất mạng; khi có mạng lại tự đẩy bản mới hơn lên. */
(function () {
'use strict';
const CFG = window.HV_CONFIG || {};
/* Supabase nhập từ trang Admin > Dữ liệu (lưu trên máy này) được ưu tiên hơn config.js */
try { const o = JSON.parse(localStorage.getItem('hv:sb') || 'null'); if (o && o.url && o.anonKey) CFG.supabase = o; } catch (e) { /* */ }
const ROOM = (CFG.room || 'hoavan-demo').replace(/[^a-zA-Z0-9_-]/g, '');
const PREFIX = 'hoavan/v1/' + ROOM + '/';
const LS = 'hv:' + ROOM + ':';
const COLS = ['config', 'menu', 'promos', 'orders', 'calls', 'bills', 'media', 'msgs', 'feedback'];
const data = {}; COLS.forEach(c => data[c] = {});
const subs = new Set();
const status = { mode: 'local', brokers: {}, firebase: null, supabase: null, sbError: '', lastSync: 0 };
let notifyTimer = 0; const dirty = new Set();
function notify(col) { dirty.add(col); clearTimeout(notifyTimer); notifyTimer = setTimeout(() => { const cs = Array.from(dirty); dirty.clear(); cs.forEach(c => subs.forEach(fn => { try { fn(c); } catch (e) { console.error(e); } })); }, 30); }

/* ---------- bộ nhớ máy ---------- */
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* */ } }
(function loadLocal() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!k || !k.startsWith(LS)) continue;
      const [col, id] = k.slice(LS.length).split('/'); if (!data[col] || !id) continue;
      const v = JSON.parse(localStorage.getItem(k)); if (v && typeof v === 'object') data[col][id] = v;
    }
  } catch (e) { /* bộ nhớ bị chặn */ }
})();

/* nhận một bản ghi từ bất kỳ nguồn nào; trả true nếu thay đổi */
function accept(col, id, doc, from) {
  if (!data[col] || !id || !doc || typeof doc !== 'object') return false;
  const cur = data[col][id];
  if (cur && (cur._t || 0) >= (doc._t || 0)) return false;
  data[col][id] = doc;
  if (!lsSet(LS + col + '/' + id, JSON.stringify(doc)) && col === 'media') { /* ảnh lớn: bỏ qua bộ nhớ máy */ }
  if (from !== 'bc') bcPost({ col, id, doc });
  status.lastSync = Date.now();
  notify(col); return true;
}

/* ---------- giữa các tab cùng máy ---------- */
let bc = null; try { bc = new BroadcastChannel('hv-' + ROOM); bc.onmessage = (e) => { const m = e.data; if (m && m.col) accept(m.col, m.id, m.doc, 'bc'); }; } catch (e) { bc = null; }
function bcPost(m) { try { bc && bc.postMessage(m); } catch (e) { /* */ } }
window.addEventListener('storage', (e) => { if (!e.key || !e.key.startsWith(LS) || !e.newValue) return; const [col, id] = e.key.slice(LS.length).split('/'); try { accept(col, id, JSON.parse(e.newValue), 'bc'); } catch (x) { /* */ } });

/* ---------- MQTT ---------- */
const clients = [];
function startMqtt() {
  if (!window.mqtt || !CFG.mqtt || !CFG.mqtt.length) return;
  status.mode = 'mqtt';
  CFG.mqtt.forEach((url) => {
    const host = url.replace(/^wss?:\/\//, '').split(/[:/]/)[0];
    status.brokers[host] = 'connecting';
    let c;
    try { c = window.mqtt.connect(url, { clientId: 'hv_' + Math.random().toString(16).slice(2, 10), clean: true, connectTimeout: 9000, reconnectPeriod: 4000, keepalive: 30 }); }
    catch (e) { status.brokers[host] = 'error'; return; }
    const entry = { c, host, ready: false, seen: {} };
    clients.push(entry);
    c.on('connect', () => {
      status.brokers[host] = 'online'; entry.ready = true; notify('status');
      c.subscribe(PREFIX + '#', { qos: 1 });
      // sau khi nhận hết tin "retained", đẩy những bản mới hơn mà máy chủ chưa có
      setTimeout(() => heal(entry), 3500);
    });
    c.on('reconnect', () => { status.brokers[host] = 'connecting'; notify('status'); });
    c.on('close', () => { if (status.brokers[host] === 'online') { status.brokers[host] = 'offline'; notify('status'); } entry.ready = false; });
    c.on('error', () => { status.brokers[host] = 'error'; notify('status'); });
    c.on('message', (topic, payload) => {
      const rest = topic.slice(PREFIX.length).split('/'); if (rest.length !== 2) return;
      const [col, id] = rest; if (!payload || !payload.length) return;
      let doc; try { doc = JSON.parse(new TextDecoder().decode(payload)); } catch (e) { return; }
      entry.seen[col + '/' + id] = doc._t || 0;
      accept(col, id, doc, 'mqtt');
    });
  });
}
function heal(entry) {
  if (!entry.ready) return;
  COLS.forEach(col => Object.entries(data[col]).forEach(([id, doc]) => {
    const k = col + '/' + id; if ((entry.seen[k] || 0) < (doc._t || 0)) pubOne(entry, col, id, doc);
  }));
}
function pubOne(entry, col, id, doc) { try { entry.c.publish(PREFIX + col + '/' + id, JSON.stringify(doc), { qos: 1, retain: true }); entry.seen[col + '/' + id] = doc._t || 0; } catch (e) { /* */ } }

/* ---------- Firebase (tuỳ chọn) ---------- */
let fs = null;
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
async function startFirebase() {
  const fb = CFG.firebase; if (!fb || !fb.apiKey) return false;
  try {
    const v = '10.12.2';
    await loadScript(`https://www.gstatic.com/firebasejs/${v}/firebase-app-compat.js`);
    await loadScript(`https://www.gstatic.com/firebasejs/${v}/firebase-firestore-compat.js`);
    const app = window.firebase.initializeApp(fb); fs = window.firebase.firestore(app);
    status.mode = 'firebase'; status.firebase = 'connecting';
    COLS.forEach(col => fs.collection('rooms').doc(ROOM).collection(col).onSnapshot(snap => {
      status.firebase = 'online';
      snap.docChanges().forEach(ch => accept(col, ch.doc.id, ch.doc.data(), 'fb'));
      notify('status');
    }, () => { status.firebase = 'error'; notify('status'); }));
    return true;
  } catch (e) { status.firebase = 'error'; return false; }
}

/* ---------- Supabase (cơ sở dữ liệu thật, khuyên dùng) ----------
   Bảng hv_docs(room, col, id, doc jsonb, t bigint) + Realtime. Xem README mục Supabase. */
let sb = null;
async function startSupabase() {
  const c = CFG.supabase; if (!c || !c.url || !c.anonKey) return false;
  try {
    if (!window.supabase) await loadScript('lib/supabase.js');
    sb = window.supabase.createClient(c.url, c.anonKey, { auth: { persistSession: false } });
    status.mode = 'supabase'; status.supabase = 'connecting'; notify('status');
    // nhận thay đổi thời gian thực
    sb.channel('hv-' + ROOM).on('postgres_changes', { event: '*', schema: 'public', table: 'hv_docs', filter: 'room=eq.' + ROOM }, p => {
      const r = p.new; if (r && r.col) accept(r.col, r.id, r.doc, 'sb');
    }).subscribe(st => { if (st === 'SUBSCRIBED') { status.supabase = 'online'; notify('status'); } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') { status.supabase = 'error'; notify('status'); } });
    // tải toàn bộ dữ liệu hiện có (phân trang 1000 dòng)
    const seen = {};
    for (let from = 0; ; from += 1000) {
      const { data: rows, error } = await sb.from('hv_docs').select('col,id,doc,t').eq('room', ROOM).range(from, from + 999);
      if (error) throw error;
      rows.forEach(r => { seen[r.col + '/' + r.id] = r.t || 0; accept(r.col, r.id, r.doc, 'sb'); });
      if (rows.length < 1000) break;
    }
    status.supabase = 'online'; notify('status');
    // đẩy những bản trên máy mới hơn máy chủ (ví dụ đơn tạo lúc mất mạng)
    const up = [];
    COLS.forEach(col => Object.entries(data[col]).forEach(([id, doc]) => { if ((seen[col + '/' + id] || 0) < (doc._t || 0)) up.push({ room: ROOM, col, id, doc, t: doc._t || 0 }); }));
    for (let i = 0; i < up.length; i += 200) await sb.from('hv_docs').upsert(up.slice(i, i + 200));
    return true;
  } catch (e) { console.warn('Supabase', e); status.supabase = 'error'; status.sbError = String(e && (e.message || e)); notify('status'); sb = null; return false; }
}
function sbPut(col, id, d) { if (!sb) return; sb.from('hv_docs').upsert({ room: ROOM, col, id, doc: d, t: d._t }).then(r => { if (r.error) { status.supabase = 'error'; status.sbError = r.error.message; notify('status'); } }); }

/* ---------- API ---------- */
function clean(o) { return JSON.parse(JSON.stringify(o)); }
const Store = {
  room: ROOM, status, COLS,
  all(col) { return Object.entries(data[col] || {}).filter(([, d]) => !d._del).map(([id, d]) => Object.assign({ id }, d)); },
  raw(col) { return data[col] || {}; },
  get(col, id) { const d = data[col] && data[col][id]; return d && !d._del ? Object.assign({ id }, d) : null; },
  set(col, id, doc) {
    const d = clean(doc); delete d.id; d._t = Math.max(Date.now(), ((data[col][id] || {})._t || 0) + 1);
    accept(col, id, d, 'self');
    clients.forEach(e => e.ready && pubOne(e, col, id, d));
    sbPut(col, id, d);
    if (fs) fs.collection('rooms').doc(ROOM).collection(col).doc(id).set(d).catch(() => { });
    return d;
  },
  update(col, id, patch) { const cur = data[col][id] && !data[col][id]._del ? data[col][id] : {}; return Store.set(col, id, Object.assign({}, cur, patch)); },
  del(col, id) { return Store.set(col, id, { _del: 1 }); },
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  online() { return status.mode === 'supabase' ? status.supabase === 'online' : status.mode === 'firebase' ? status.firebase === 'online' : Object.values(status.brokers).some(s => s === 'online'); },
  newId(p) { return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },
  forgetLocal() { COLS.forEach(c => Object.keys(data[c]).forEach(id => lsDel(LS + c + '/' + id))); },
};
window.Store = Store;
/* Supabase là nơi lưu chính khi được cấu hình; MQTT vẫn chạy song song để báo tức thời và làm dự phòng */
startSupabase().then(ok => { if (ok) { startMqtt(); status.mode = 'supabase'; return; } return startFirebase().then(f => { if (!f) startMqtt(); }); });
})();
