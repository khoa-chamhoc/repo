/* Cấu hình kết nối. Mọi iPad và máy quản lý mở cùng trang này sẽ dùng chung "room" bên dưới.
   - room: mã phòng dữ liệu riêng của nhà hàng. Đổi mã này nếu muốn bắt đầu lại với dữ liệu trống.
   - mqtt: máy chủ đồng bộ thời gian thực công cộng, miễn phí, không cần đăng ký.
   - firebase: (tuỳ chọn, ổn định hơn) dán cấu hình Firebase Web App vào đây, ví dụ
       firebase: { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." }
     khi có firebase, app sẽ dùng Firestore thay cho MQTT. */
window.HV_CONFIG = {
  room: 'hoavan-6b7ff67e89',
  mqtt: ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'],
  firebase: null,
  /* Supabase (cơ sở dữ liệu thật): dán Project URL và khoá anon public (Settings → API). Xem README mục Supabase. */
  supabase: { url: 'https://gshnjnboqbfpknrtfhor.supabase.co', anonKey: 'sb_publishable_SXsVncmX7BzT_yB2b4K7lQ_q9PbP7Tc' }
};
