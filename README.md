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
- Cảm ơn các nhiếp ảnh gia: Leongsan, Alexandre Valdivia, note thanun, Shengzhan Jiao, Lee Milo, MChe Lee, Peijia Li, Daniel Klein, hlgiovanni, GONG TY, Cera, Peppered Pixels, Nowbelov, Estúdio Bloom, Youjeen Cho, ibmoon Kim, Mae Mu, Viacheslav Shatunov, engin akyurt, Yihan Wang (Unsplash).

## Chuyển khoản bằng mã QR
- Khi thanh toán chọn **Chuyển khoản**: app tạo mã VietQR từ tài khoản Vietcombank của chủ quán, **tự điền số tiền và nội dung** “HOAVAN BAN x”. Quét bằng app ngân hàng bất kỳ.
- Khách trên iPad: Món đã gọi → **Chuyển khoản bằng mã QR**.
- Đổi tài khoản: Admin → Nhà hàng & cài đặt → Chuyển khoản (VietQR).


## Hỗ trợ khách hàng (chatbot)
- Trên iPad bấm **Hỗ trợ**. Trợ lý ảo hiểu tiếng Việt có dấu hoặc không dấu. Nó trả lời về món, giá, khuyến mãi, món chay, món không cay, Wi‑Fi, giờ mở cửa, địa chỉ và dị ứng, xem trạng thái món đã gọi, và hỗ trợ thanh toán QR.
- Gõ “thêm 2 bò Mỹ và 1 trà đào”, trợ lý sẽ tự bỏ món vào giỏ. Gõ “gợi ý cho 4 người”, trợ lý đề xuất một combo và thêm cả combo vào giỏ bằng một chạm.
- Khi khách cần người thật (“gặp nhân viên”, “khiếu nại”…), tin nhắn chuyển về **Admin → Hỗ trợ khách**. Nhân viên trả lời ngay và khách thấy trên iPad.
- Sau khi thanh toán, khách đánh giá bằng sao và chọn nhận xét. Kết quả xem ở **Admin → Dữ liệu**.

## Supabase (cơ sở dữ liệu thật)
1. Vào supabase.com, đăng nhập bằng GitHub rồi bấm **New project** (gói miễn phí).
2. Mở **SQL Editor** và dán lệnh SQL. Lệnh có sẵn trong **Admin → Dữ liệu** (bấm “Chép lệnh SQL”), sau đó bấm **Run**.
3. Vào **Project Settings → API**, chép **Project URL** và khoá **anon public**.
4. Dán 2 mã đó vào `config.js` ở mục `supabase: { url: '...', anonKey: '...' }` để mọi iPad tự dùng. Cách khác là dán vào Admin → Dữ liệu, nhưng cách này chỉ áp dụng cho máy đang dùng.
- Khi đã kết nối, mọi đơn, hoá đơn, thực đơn, tin nhắn và đánh giá được lưu vĩnh viễn trong bảng `hv_docs` và đồng bộ tức thời qua Supabase Realtime. MQTT vẫn chạy song song để dự phòng.
- Khoá anon là khoá công khai, được phép để trong trang web. Không bao giờ dán khoá `service_role` vào app.

## Trợ lý AI trong chatbot (bản 4)
- Câu hỏi tự do (ví dụ “ăn lẩu thế nào cho ngon”, “món nào hợp người giảm cân”, hoặc câu trợ lý chưa hiểu) được gửi tới AI. Thao tác như thêm món, gọi nhân viên, thanh toán vẫn do trợ lý có sẵn xử lý ngay.
- AI nhận thực đơn, giá, khuyến mãi, giỏ món và trạng thái món của bàn, nên trả lời đúng dữ liệu của quán và có thể kèm thẻ món để khách bấm “+”.
- Đường đi: iPad → Supabase Edge Function `hv-ai` (mã ở `supabase/functions/hv-ai/index.ts`) → Google Gemini (miễn phí) hoặc Claude (trả phí). Khoá AI chỉ nằm trong Secrets của Supabase, không có trong trang web.
- Bảo vệ: chỉ nhận yêu cầu từ trang khoa-chamhoc.github.io, giới hạn 300 câu hỏi mỗi ngày (bảng `hv_ai_usage`), câu hỏi tối đa 400 ký tự.
- Bật AI miễn phí: tạo khoá tại aistudio.google.com (Get API key), rồi Supabase → Edge Functions → Secrets → thêm `GEMINI_API_KEY`. Mô hình mặc định `gemini-3.5-flash` (đổi bằng secret `GEMINI_MODEL`). Lưu ý: ở gói miễn phí, Google được dùng nội dung câu hỏi để cải thiện sản phẩm, nên khách không nên gõ thông tin cá nhân vào chat.
- Dùng Claude thay thế (trả phí): thêm `ANTHROPIC_API_KEY` và không đặt `GEMINI_API_KEY`. Mặc định `claude-haiku-5-5`, đổi bằng `HV_AI_MODEL`.
- Khi chưa có khoá, hết lượt miễn phí hoặc mất mạng, chatbot tự quay về câu trả lời có sẵn, không bị lỗi.
