# Hoả Vân · Hệ thống gọi món lẩu tại bàn

Ứng dụng web gồm 2 chế độ chạy trên cùng một địa chỉ:

- **iPad tại bàn** (`#ban`): màn hình chào có ảnh và thông tin nhà hàng, thực đơn lẩu với món dựng 3D xoay 360°, giỏ món, gửi bếp, gọi nhân viên, xem món đã gọi, yêu cầu thanh toán. Trang trí tự đổi theo mùa (Tết, Trung thu, Halloween, Giáng sinh).
- **Quản lý & thu ngân** (`#admin`, PIN mặc định `1234`): sơ đồ bàn và tính tiền (POS), đơn bếp, khuyến mãi theo tháng/ngày/giờ, chọn giao diện mùa cho iPad, thực đơn (giá bán, giá vốn, ảnh thật), thống kê doanh thu, lợi nhuận gộp, món bán chạy, hoá đơn và xuất CSV.

Hai chế độ dùng chung dữ liệu và cập nhật tức thì: khách bấm “Gửi bếp” trên iPad là quầy thu ngân nghe tiếng báo và thấy đơn ngay; quản lý đổi khuyến mãi hay giao diện mùa là iPad đổi ngay.

## Đưa lên GitHub Pages (khoảng 3 phút)

1. Vào https://github.com/new, đặt tên repo (ví dụ `lau-hoa-van`), chọn **Public**, bấm **Create repository**.
2. Trong repo mới, bấm **uploading an existing file**. Giải nén file zip, rồi kéo **toàn bộ nội dung bên trong thư mục** (gồm `index.html`, `config.js`, các thư mục `css`, `js`, `lib`) vào trang. Bấm **Commit changes**.
3. Vào **Settings → Pages**. Ở mục *Build and deployment*, chọn *Source: Deploy from a branch*, *Branch: main*, thư mục `/ (root)`, bấm **Save**.
4. Đợi 1–2 phút, tải lại trang Settings → Pages để thấy địa chỉ dạng `https://<tên-tài-khoản>.github.io/lau-hoa-van/`.

Cách dùng:
- iPad: mở địa chỉ trên, chọn số bàn, bấm “Mở màn hình khách”. Nên dùng Safari → Chia sẻ → “Thêm vào MH chính” để chạy toàn màn hình.
- Quầy: mở cùng địa chỉ thêm `#admin` ở cuối, nhập PIN.
- Thoát màn hình khách trên iPad: giữ tay 2 giây vào tên nhà hàng ở góc trái, nhập PIN.
- Thử trên 1 máy tính: mở 2 tab, một tab màn hình khách, một tab quản lý.

## Đồng bộ dữ liệu

- Mặc định dùng máy chủ MQTT công cộng miễn phí (EMQX và HiveMQ, kết nối cả hai cùng lúc), không cần đăng ký. Mỗi máy còn giữ bản sao trên trình duyệt; mất mạng vẫn dùng được và tự gửi lại khi có mạng.
- Các tab trên cùng một máy đồng bộ trực tiếp với nhau, kể cả khi không có Internet.
- `config.js` chứa mã phòng `room`. Ai biết mã phòng có thể đọc và ghi dữ liệu, nên đây là bản demo/bài tập. Khi dùng thật, hãy dùng Firebase: tạo project miễn phí tại https://console.firebase.google.com, thêm Web App, bật Firestore, rồi dán cấu hình vào `firebase: {...}` trong `config.js`.
- Mạng trường học hoặc công ty đôi khi chặn cổng 8084/8884 của máy chủ MQTT. Khi đó các tab trên cùng máy vẫn đồng bộ, còn giữa các thiết bị thì cần đổi sang mạng khác hoặc dùng Firebase.

## Hình ảnh món ăn

Mọi món được dựng 3D bằng mã (Three.js, vật liệu PBR, ánh sáng môi trường, đổ bóng), không dùng ảnh tải từ Internet. Ảnh thẻ món cũng được render từ chính mô hình đó. Quản lý có thể tải ảnh chụp thật của món (Thực đơn → Sửa) và ảnh nhà hàng (Nhà hàng & cài đặt).

## Cấu trúc

- `index.html`, `css/app.css`: giao diện.
- `js/food3d.js`: 25 mô hình món ăn 3D và trình xem 360°.
- `js/data.js`: thực đơn mặc định, khuyến mãi mẫu, giao diện mùa, lịch Tết/Trung thu.
- `js/store.js`: lớp dữ liệu dùng chung, đồng bộ thời gian thực.
- `js/app.js`: logic màn hình khách và quản lý.
- `lib/`: three.js r147 (MIT) và mqtt.js 5 (MIT).

Thông tin nhà hàng, địa chỉ, giá và số điện thoại là dữ liệu mẫu, sửa trong trang quản lý.


## Ảnh món ăn (bản 2)
- Ảnh món và ảnh nhà hàng là **ảnh chụp thật** từ Unsplash (giấy phép Unsplash: miễn phí, dùng cả thương mại, không bắt buộc ghi nguồn), tải trực tiếp độ phân giải cao (ảnh nét gấp đôi trên màn hình Retina/iPad).
- Muốn dùng ảnh của chính nhà hàng: Admin → Thực đơn → Sửa món → Tải ảnh. Ảnh tải lên được ưu tiên hơn ảnh mẫu.
- Mô hình 3D vẫn còn: trong chi tiết món bấm **Xoay 360°**.
- Cảm ơn các nhiếp ảnh gia: Leongsan, Alexandre Valdivia, note thanun, Shengzhan Jiao, Lee Milo, MChe Lee, Peijia Li, Daniel Klein, hlgiovanni, GONG TY, Cera, Peppered Pixels, Nowbelov, Estúdio Bloom, Youjeen Cho, ibmoon Kim, Mae Mu, Viacheslav Shatunov, engin akyurt, Yihan Wang (Unsplash).

## Chuyển khoản bằng mã QR
- Khi thanh toán chọn **Chuyển khoản**: app tạo mã VietQR từ tài khoản Vietcombank của chủ quán, **tự điền số tiền và nội dung** “HOAVAN BAN x”. Quét bằng app ngân hàng bất kỳ.
- Khách trên iPad: Món đã gọi → **Chuyển khoản bằng mã QR**.
- Đổi tài khoản: Admin → Nhà hàng & cài đặt → Chuyển khoản (VietQR).

## Xoay 360° bằng ảnh thật
- Bấm vào món → **Xoay 360°**. Mặc định: ảnh chụp thật của món đặt trên đĩa, xoay như bàn xoay (kéo tay để xoay). Nút **Mô hình 3D** vẫn còn.
- **360° thật 100%**: Admin → Thực đơn → Sửa món → *Ảnh 360° thật* → chọn **1 video ngắn quay vòng quanh món** (app tự tách 24 khung hình) hoặc 12–36 ảnh chụp đều tay quanh món. iPad sẽ xoay bằng chính các ảnh đó, giống web xem xe.
- Mẹo quay: đặt món giữa bàn, cầm điện thoại cùng độ cao, đi một vòng tròn đều trong 8–10 giây, không zoom.
