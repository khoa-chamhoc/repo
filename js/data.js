/* Dữ liệu mặc định: dùng khi máy chủ chưa có gì. Admin sửa món nào thì món đó được lưu lên máy chủ. */
(function () {
'use strict';
const CATS = [
  { id: 'lau', name: 'Nước lẩu' },
  { id: 'thit', name: 'Thịt bò & heo' },
  { id: 'haisan', name: 'Hải sản & viên' },
  { id: 'rau', name: 'Rau, nấm & đậu' },
  { id: 'mi', name: 'Mì & miến' },
  { id: 'uong', name: 'Đồ uống & tráng miệng' },
];
const m = (id, cat, name, desc, price, cost, tags) => ({ id, cat, name, desc, price, cost, model: id, tags: tags || [], on: true, order: 0 });
const MENU = [
  m('uyenuong', 'lau', 'Lẩu uyên ương', 'Nồi hai ngăn: Tứ Xuyên cay tê và nước xương hầm 12 tiếng, táo đỏ, kỷ tử.', 189000, 52000, ['best', 'spicy']),
  m('tuxuyen', 'lau', 'Lẩu Tứ Xuyên cay tê', 'Mỡ bò rang ớt khô, tiêu Tứ Xuyên, hoa hồi. Cay nồng, tê đầu lưỡi.', 169000, 45000, ['spicy']),
  m('namthanh', 'lau', 'Lẩu nấm thanh mát', 'Nước dùng nấm hương, nấm đông cô, táo đỏ. Hợp người ăn chay.', 159000, 42000, ['veg']),
  m('thai', 'lau', 'Lẩu Thái tomyum', 'Chua cay sả, lá chanh, riềng, nước cốt dừa nhẹ, kèm tôm.', 169000, 48000, ['spicy']),
  m('cachua', 'lau', 'Lẩu cà chua', 'Cà chua hầm mềm, chua ngọt tự nhiên, đậu hũ chiên.', 149000, 36000, []),
  m('bomy', 'thit', 'Ba chỉ bò Mỹ thái lát', 'Bò Mỹ Choice, thái mỏng 1,5 mm, nhúng 8 giây là chín tới.', 149000, 72000, ['best']),
  m('wagyu', 'thit', 'Bò Wagyu Úc MB5', 'Vân mỡ dày, tan trong miệng. Phần 150 g.', 329000, 175000, ['premium']),
  m('bacbo', 'thit', 'Bò cuộn mỡ', 'Thăn bò cuộn mỡ, cắt khoanh đều, mềm ngọt.', 139000, 66000, []),
  m('cuu', 'thit', 'Thịt cừu cuộn', 'Cừu New Zealand cuộn tròn, thơm, không hôi.', 159000, 78000, []),
  m('heo', 'thit', 'Ba chỉ heo Iberico', 'Heo Iberico Tây Ban Nha, ba chỉ thái mỏng.', 129000, 58000, []),
  m('tom', 'haisan', 'Tôm sú tươi', '6 con tôm sú cỡ lớn, bóc nõn chừa đuôi.', 159000, 82000, ['best']),
  m('muc', 'haisan', 'Mực ống khoanh', 'Mực ống tươi cắt khoanh, giòn ngọt.', 119000, 55000, []),
  m('sodiep', 'haisan', 'Sò điệp Hokkaido', '5 con sò điệp nguyên vỏ, kèm hành phi.', 189000, 98000, ['premium']),
  m('vien', 'haisan', 'Viên thả lẩu thập cẩm', 'Cá viên, tôm viên, bò viên, viên phô mai.', 89000, 34000, []),
  m('kimcham', 'rau', 'Nấm kim châm', 'Nấm kim châm Hàn Quốc, 2 bó.', 49000, 14000, ['veg']),
  m('namtonghop', 'rau', 'Nấm tổng hợp', 'Nấm đông cô, nấm hương, kim châm.', 79000, 26000, ['veg']),
  m('dauhu', 'rau', 'Đậu hũ non & đậu hũ chiên', 'Đậu hũ non mềm mịn và đậu hũ chiên vàng.', 45000, 12000, ['veg']),
  m('rau', 'rau', 'Rau tổng hợp', 'Cải chíp, cải thảo, rau muống, tần ô theo mùa.', 45000, 13000, ['veg']),
  m('ngo', 'rau', 'Ngô ngọt', 'Ngô Mỹ cắt khúc, ngọt thanh.', 39000, 10000, ['veg']),
  m('mikeo', 'mi', 'Mì kéo tay', 'Mì tươi kéo tay tại bàn, dai mềm.', 39000, 9000, []),
  m('mien', 'mi', 'Miến khoai lang', 'Miến dai trong, không bở khi nhúng lâu.', 35000, 8000, []),
  m('tratac', 'uong', 'Trà tắc mật ong', 'Trà xanh, tắc tươi, mật ong rừng.', 35000, 7000, []),
  m('tradao', 'uong', 'Trà đào cam sả', 'Đào miếng, cam vàng, sả cây.', 45000, 11000, ['best']),
  m('bia', 'uong', 'Bia tươi', 'Ly 500 ml, ướp lạnh.', 39000, 18000, []),
  m('khucbach', 'uong', 'Chè khúc bạch', 'Khúc bạch ba vị, nhãn, hạnh nhân.', 49000, 14000, []),
];
MENU.forEach((x, i) => x.order = i);

/* Ảnh chụp thật (giấy phép Unsplash, miễn phí dùng thương mại). Admin tải ảnh riêng lên thì ảnh đó được ưu tiên. */
const PHOTOS = {
  uyenuong: ['1784429611794-aecb6ebaef48', 'Leongsan'],
  tuxuyen: ['1767354063743-a296165b0685', 'wang binghua'],
  namthanh: ['1783615293107-54bae420c690', 'Alexandre Valdivia'],
  thai: ['1777113310299-c3e41dec4e0f', 'note thanun'],
  cachua: ['1688990153652-5f52924e1c52', 'Shengzhan Jiao'],
  bomy: ['1768203627849-a6c5cb9adb3d', 'Lee Milo'],
  wagyu: ['1764994880917-b46601e402ab', 'Leongsan'],
  bacbo: ['1768203632885-91485e5f4036', 'Lee Milo'],
  cuu: ['1773969431744-96a39447d271', 'MChe Lee'],
  heo: ['1611345157614-26d3bdd10c93', 'Peijia Li'],
  tom: ['1565680018434-b513d5e5fd47', 'Daniel Klein'],
  muc: ['1703756292793-287f082d3a45', 'William Warby'],
  sodiep: ['1767584949756-36f36d043a6c', 'GONG TY'],
  vien: ['1614104030967-5ca61a54247b', 'Cera'],
  kimcham: ['1620582708067-9f6ba1e2fc1c', 'Kier in Sight Archives'],
  namtonghop: ['1755108906864-fdaadb8ab5f1', 'Peppered Pixels'],
  dauhu: ['1765295138774-5e1ae99b2103', 'Leongsan'],
  rau: ['1769195045431-15f636e12b68', 'Nowbelov'],
  ngo: ['1590005176489-db2e714711fc', 'Estúdio Bloom'],
  mikeo: ['1558985212-324add95595a', 'Youjeen Cho'],
  mien: ['1700323861852-069271b695b3', 'ibmoon Kim'],
  tratac: ['1556679343-c7306c1976bc', 'Mae Mu'],
  tradao: ['1762883469122-c15463bbce28', 'Viacheslav Shatunov'],
  bia: ['1608270586620-248524c67de9', 'engin akyurt'],
  khucbach: ['1768203635611-c8542d3d1c6f', 'Lee Milo'],
};
const HERO = [['1759893497863-c90a6dfa7a86', '北美餐饮通'], ['1703945530505-2f06e3e1cf97', 'Yihan Wang'], ['1784429611794-aecb6ebaef48', 'Leongsan']];
const photoURL = (id, w, h) => 'https://images.unsplash.com/photo-' + id + '?auto=format&fit=crop&crop=entropy&q=78&w=' + w + (h ? '&h=' + h : '');


/* Tết và Trung thu theo âm lịch (dương lịch tương ứng) */
const TET = { 2025: '2025-01-29', 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-03', 2031: '2031-01-23' };
const TRUNGTHU = { 2025: '2025-10-06', 2026: '2026-09-25', 2027: '2027-09-15', 2028: '2028-10-03', 2029: '2029-09-22', 2030: '2030-09-12', 2031: '2031-10-01' };

const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (s, n) => { const [y, mo, d] = s.split('-').map(Number); return ymd(new Date(y, mo - 1, d + n)); };

function defaultPromos(now) {
  const y = now.getFullYear(), mo = now.getMonth();
  const first = ymd(new Date(y, mo, 1)), last = ymd(new Date(y, mo + 1, 0));
  const tet = TET[y + 1] || TET[y] || (y + 1) + '-02-01';
  return [
    { id: 'p_noel', name: 'Giáng sinh ấm áp', desc: 'Giảm 15% tất cả nước lẩu trong tháng 12', type: 'pct', value: 15, scope: 'cat', target: 'lau', min: 0, from: y + '-12-01', to: y + '-12-31', days: [], h1: '', h2: '', on: true },
    { id: 'p_happy', name: 'Giờ vàng đồ uống', desc: 'Giảm 20% đồ uống từ 14:00 đến 17:00 mỗi ngày', type: 'pct', value: 20, scope: 'cat', target: 'uong', min: 0, from: y + '-01-01', to: y + '-12-31', days: [], h1: '14:00', h2: '17:00', on: true },
    { id: 'p_bill', name: 'Đi nhóm đông', desc: 'Hoá đơn từ 1.000.000đ giảm ngay 100.000đ', type: 'amount', value: 100000, scope: 'bill', target: '', min: 1000000, from: first, to: last, days: [], h1: '', h2: '', on: true },
    { id: 'p_wagyu', name: 'Thứ Ba Wagyu', desc: 'Giảm 25% Bò Wagyu Úc mỗi thứ Ba', type: 'pct', value: 25, scope: 'item', target: 'wagyu', min: 0, from: y + '-01-01', to: y + '-12-31', days: [2], h1: '', h2: '', on: true },
    { id: 'p_tet', name: 'Tết sum vầy', desc: 'Giảm 10% toàn hoá đơn dịp Tết', type: 'pct', value: 10, scope: 'bill', target: '', min: 0, from: addDays(tet, -10), to: addDays(tet, 7), days: [], h1: '', h2: '', on: true },
  ];
}

const CONFIG = {
  name: 'Hoả Vân',
  tagline: 'Lẩu Tứ Xuyên · Bò Mỹ · Hải sản tươi',
  about: 'Nồi lẩu sôi ngay tại bàn, nước dùng hầm mỗi sáng, thịt thái theo yêu cầu. Mời quý khách chọn món trên máy tính bảng, nhân viên sẽ mang lên trong vài phút.',
  address: '88 Lê Lợi, Quận 1, TP. Hồ Chí Minh',
  hours: '10:00 – 23:00 mỗi ngày',
  phone: '028 3888 6688',
  wifi: 'HoaVan-Guest · mật khẩu: lauhoavan',
  tables: 16, vat: 8, theme: 'auto',
  pin: '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4', // SHA-256 của "1234"
  hero: '',
  /* Chuyển khoản: chuỗi VietQR (EMVCo) giải mã từ mã QR Vietcombank của chủ quán. App tự thêm số tiền + nội dung. */
  bankQR: '00020101021138540010A00000072701240006970436011010244546520208QRIBFTTA53037045802VN6304D0E6',
  bankName: 'Vietcombank', bankAcc: '1024454652', bankHolder: 'NGUYEN DANG KHOA',
};

const THEMES = {
  default: { name: 'Mặc định', greet: 'Chào mừng quý khách', fx: 'ember', vars: { '--ac': '#e0301e', '--ac2': '#f5b638', '--kbg': '#150a07', '--kbg2': '#241210', '--kink': '#fbefe6' } },
  halloween: { name: 'Halloween', greet: 'Happy Halloween! Lẩu nóng xua tan bóng ma', fx: 'leaf', vars: { '--ac': '#ff7a1a', '--ac2': '#b07cff', '--kbg': '#110a17', '--kbg2': '#1f1029', '--kink': '#f6ecff' } },
  tet: { name: 'Tết Nguyên đán', greet: 'Chúc mừng năm mới · An khang thịnh vượng', fx: 'petal', vars: { '--ac': '#e3161f', '--ac2': '#ffd23c', '--kbg': '#2a0505', '--kbg2': '#430a0a', '--kink': '#fff4dc' } },
  trungthu: { name: 'Trung thu', greet: 'Trung thu đoàn viên · Lẩu ấm trăng rằm', fx: 'star', vars: { '--ac': '#ffb21e', '--ac2': '#ff6b3d', '--kbg': '#0b1430', '--kbg2': '#14214a', '--kink': '#fff6e0' } },
  noel: { name: 'Giáng sinh', greet: 'Merry Christmas · Giáng sinh an lành', fx: 'snow', vars: { '--ac': '#d4202f', '--ac2': '#2fa36b', '--kbg': '#08170f', '--kbg2': '#10281b', '--kink': '#f3fbf5' } },
};
function autoTheme(now) {
  const y = now.getFullYear(), s = ymd(now);
  const tet = TET[y]; if (tet && s >= addDays(tet, -21) && s <= addDays(tet, 10)) return 'tet';
  const nt = TET[y + 1]; if (nt && s >= addDays(nt, -21)) return 'tet';
  const tt = TRUNGTHU[y]; if (tt && s >= addDays(tt, -14) && s <= addDays(tt, 3)) return 'trungthu';
  if (s >= y + '-10-15' && s <= y + '-11-01') return 'halloween';
  if (s >= y + '-12-01' && s <= y + '-12-27') return 'noel';
  return 'default';
}

/* Trang trí SVG theo mùa */
const lantern = (x, c1, c2, len) => `<g transform="translate(${x} 0)"><path d="M0 0V${len}" stroke="#c99a2e" stroke-width="2"/><g transform="translate(0 ${len})"><rect x="-10" y="0" width="20" height="8" rx="2" fill="#d8a531"/><ellipse cx="0" cy="38" rx="30" ry="32" fill="${c1}"/><path d="M-12 8Q-24 38-12 68M12 8Q24 38 12 68M0 6V70" stroke="${c2}" stroke-width="2" fill="none" opacity=".6"/><ellipse cx="-9" cy="26" rx="8" ry="14" fill="#fff" opacity=".18"/><rect x="-10" y="66" width="20" height="8" rx="2" fill="#d8a531"/><path d="M-6 74v34M0 74v40M6 74v34" stroke="${c2}" stroke-width="2.5"/></g></g>`;
const blossom = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-9" rx="6.5" ry="9" fill="${c}" transform="rotate(${a})"/>`).join('')}<circle r="4" fill="#c2410c"/></g>`;
const DECOR = {
  default: { tl: '', tr: '', bl: '', br: '' },
  tet: {
    tl: `<svg viewBox="0 0 200 190">${lantern(40, '#e3161f', '#ffd23c', 20)}${lantern(110, '#e3161f', '#ffd23c', 50)}</svg>`,
    tr: `<svg viewBox="0 0 200 190">${lantern(160, '#e3161f', '#ffd23c', 30)}${lantern(90, '#d40f1a', '#ffd23c', 0)}</svg>`,
    bl: `<svg viewBox="0 0 220 200"><path d="M0 200C40 150 70 120 130 90M60 140C70 110 90 95 120 70M100 110C130 112 150 100 175 80" stroke="#4a2a14" stroke-width="5" fill="none" stroke-linecap="round"/>${blossom(130, 88, 1.4, '#ffd23c')}${blossom(120, 68, 1.1, '#ffcf2e')}${blossom(176, 78, 1.2, '#ffd23c')}${blossom(80, 120, 1, '#ffe066')}${blossom(150, 104, 0.9, '#ffd23c')}${blossom(100, 100, 0.8, '#ffcf2e')}</svg>`,
    br: `<svg viewBox="0 0 200 200"><g transform="translate(110 70) rotate(8)"><rect x="0" y="0" width="70" height="110" rx="6" fill="#e3161f"/><rect x="6" y="6" width="58" height="98" rx="4" fill="none" stroke="#ffd23c" stroke-width="2"/><text x="35" y="66" text-anchor="middle" font-size="34" font-weight="800" fill="#ffd23c" font-family="serif">福</text></g></svg>`,
  },
  noel: {
    tl: `<svg viewBox="0 0 240 120"><path d="M0 20Q60 70 120 30T240 26" stroke="#1d6b3f" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M0 20Q60 70 120 30T240 26" stroke="#2fa36b" stroke-width="4" fill="none" stroke-dasharray="3 9"/>${[[30, 44, '#d4202f'], [70, 56, '#ffd23c'], [110, 38, '#d4202f'], [150, 28, '#5bc0ff'], [195, 30, '#ffd23c']].map(([x, y, c]) => `<path d="M${x} ${y}v10" stroke="#c9a227" stroke-width="2"/><circle cx="${x}" cy="${y + 20}" r="10" fill="${c}"/><circle cx="${x - 3}" cy="${y + 16}" r="3" fill="#fff" opacity=".6"/>`).join('')}</svg>`,
    tr: `<svg viewBox="0 0 240 120"><path d="M0 26Q60 70 120 30T240 20" stroke="#1d6b3f" stroke-width="12" fill="none" stroke-linecap="round"/>${[[45, 48, '#ffd23c'], [95, 40, '#d4202f'], [140, 30, '#5bc0ff'], [200, 30, '#d4202f']].map(([x, y, c]) => `<path d="M${x} ${y}v10" stroke="#c9a227" stroke-width="2"/><circle cx="${x}" cy="${y + 20}" r="10" fill="${c}"/><circle cx="${x - 3}" cy="${y + 16}" r="3" fill="#fff" opacity=".6"/>`).join('')}</svg>`,
    bl: `<svg viewBox="0 0 200 220"><rect x="88" y="190" width="24" height="26" fill="#6b3b1c"/><path d="M100 20L40 110H70L30 170H170L130 110H160Z" fill="#1d7a46"/><path d="M100 20L40 110H70L30 170H100Z" fill="#17643a"/><path d="M100 4l6 13h14l-11 9 4 14-13-8-13 8 4-14-11-9h14z" fill="#ffd23c"/>${[[80, 90, '#d4202f'], [118, 120, '#ffd23c'], [70, 150, '#5bc0ff'], [130, 155, '#d4202f'], [100, 70, '#fff']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="7" fill="${c}"/>`).join('')}<rect x="20" y="180" width="44" height="36" rx="3" fill="#d4202f"/><path d="M42 180v36M20 196h44" stroke="#ffd23c" stroke-width="5"/><rect x="140" y="188" width="40" height="28" rx="3" fill="#2fa36b"/><path d="M160 188v28" stroke="#fff" stroke-width="5"/></svg>`,
    br: '',
  },
  halloween: {
    tl: `<svg viewBox="0 0 200 200"><g stroke="#cfc2e8" stroke-width="1.4" fill="none" opacity=".7">${[0, 18, 36, 54, 72, 90].map(a => `<path d="M0 0L${Math.cos(a * Math.PI / 180) * 190} ${Math.sin(a * Math.PI / 180) * 190}"/>`).join('')}${[40, 75, 110, 145].map(r => `<path d="${[0, 18, 36, 54, 72, 90].map((a, i) => (i ? 'Q' + (Math.cos((a - 9) * Math.PI / 180) * r * 0.86).toFixed(1) + ' ' + (Math.sin((a - 9) * Math.PI / 180) * r * 0.86).toFixed(1) + ' ' : 'M') + (Math.cos(a * Math.PI / 180) * r).toFixed(1) + ' ' + (Math.sin(a * Math.PI / 180) * r).toFixed(1)).join(' ')}"/>`).join('')}</g><path d="M120 120v30" stroke="#cfc2e8"/><circle cx="120" cy="156" r="8" fill="#222"/></svg>`,
    tr: `<svg viewBox="0 0 220 140">${[[60, 40, 1], [140, 70, 0.7], [180, 30, 0.85]].map(([x, y, s]) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0c-8-10-22-12-34-6 8 2 12 8 10 14-6-4-14-4-20 2 10 0 18 6 22 14 4-8 12-12 22-10 10-2 18 2 22 10 4-8 12-14 22-14-6-6-14-6-20-2-2-6 2-12 10-14-12-6-26-4-34 6z" fill="#1a1022"/>`).join('')}</svg>`,
    bl: `<svg viewBox="0 0 220 160"><g transform="translate(70 100)"><ellipse rx="56" ry="44" fill="#ff7a1a"/><ellipse rx="30" ry="44" fill="#ff8f33"/><ellipse rx="10" ry="44" fill="#ff9d47"/><path d="M-4-44q2-14 12-18" stroke="#3b7a1c" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-30-8l12-12 12 12zM6-8l12-12 12 12z" fill="#3a1a05"/><path d="M-30 14q30 22 60 0l-8 8-8-6-8 8-8-8-8 8-8-6z" fill="#3a1a05"/></g><g transform="translate(170 126) scale(.6)"><ellipse rx="56" ry="44" fill="#ff7a1a"/><ellipse rx="30" ry="44" fill="#ff8f33"/><path d="M-4-44q2-14 12-18" stroke="#3b7a1c" stroke-width="7" fill="none"/></g></svg>`,
    br: '',
  },
  trungthu: {
    tl: '',
    tr: `<svg viewBox="0 0 240 200"><defs><radialGradient id="mg"><stop offset="0" stop-color="#fff6d0"/><stop offset=".7" stop-color="#ffe08a"/><stop offset="1" stop-color="#ffc94a"/></radialGradient></defs><circle cx="150" cy="80" r="80" fill="#ffd66b" opacity=".18"/><circle cx="150" cy="80" r="56" fill="url(#mg)"/><circle cx="130" cy="66" r="9" fill="#f2c25a" opacity=".5"/><circle cx="168" cy="96" r="12" fill="#f2c25a" opacity=".45"/><circle cx="160" cy="60" r="5" fill="#f2c25a" opacity=".5"/><path d="M40 150q30-20 60-4 20-16 46 0 30-8 50 10" stroke="#9fb3e8" stroke-width="6" fill="none" opacity=".35" stroke-linecap="round"/></svg>`,
    bl: `<svg viewBox="0 0 200 220"><path d="M100 0V40" stroke="#c99a2e" stroke-width="2"/><g transform="translate(100 104)"><path d="M0-62l15 42 44 1-35 27 13 43L0 26l-37 25 13-43-35-27 44-1z" fill="#ff4b2e" stroke="#ffd23c" stroke-width="3"/><path d="M0-34l8 22 24 1-19 14 7 23L0 12l-20 14 7-23-19-14 24-1z" fill="#ffb21e" opacity=".85"/><path d="M-20 52l-6 40M20 52l6 40M0 30v66" stroke="#ffd23c" stroke-width="2"/></g></svg>`,
    br: `<svg viewBox="0 0 200 170"><g transform="translate(110 120)" fill="#f4efe6"><ellipse rx="44" ry="30"/><circle cx="34" cy="-24" r="20"/><ellipse cx="30" cy="-62" rx="7" ry="24" transform="rotate(-10 30 -62)"/><ellipse cx="44" cy="-60" rx="7" ry="22" transform="rotate(14 44 -60)"/><circle cx="-44" cy="0" r="9"/></g><circle cx="150" cy="96" r="2.6" fill="#d23"/></svg>`,
  },
};

window.HV_DATA = { PHOTOS, HERO, photoURL, CATS, MENU, CONFIG, THEMES, DECOR, defaultPromos, autoTheme, ymd, addDays, pad };
})();
