# Deploy Trọ Vui

Mô hình triển khai hiện tại: TiDB Cloud cho MySQL-compatible database, Render cho Spring Boot và FastAPI, Vercel cho frontend Vite. Cấu hình deploy nằm ở `render.yaml`, `vercel.json` và hai Dockerfile dịch vụ.

## 1. Tạo database TiDB Cloud

1. Tạo TiDB Cloud Starter cluster và lấy thông tin ở **Connect**.
2. Tạo database `trovui` (hoặc chọn database này trong chuỗi JDBC) và một SQL user riêng cho ứng dụng. TiDB Cloud Starter yêu cầu tên user có prefix của cluster, ví dụ `<prefix>.trovui_app`.
3. Lưu host, username và password. Không đưa mật khẩu vào Git hoặc frontend.
4. Dùng các giá trị này cho Render:

```text
DB_URL=jdbc:mysql://<host>:4000/trovui?sslMode=VERIFY_IDENTITY&characterEncoding=UTF-8&serverTimezone=Asia/Ho_Chi_Minh
DB_USERNAME=<prefix>.<sql-user>
DB_PASSWORD=<password>
```

TiDB Cloud Starter/Essential bắt buộc TLS; Java tin cậy CA hệ thống nên không cần tải CA riêng trên image Debian. Flyway tự áp dụng migration mới khi backend khởi động. Migration `V10` tạo bảng thông báo. Nếu Flyway trên dịch vụ Render đã bị tắt, chạy [database/tidb-v10-notifications.sql](../database/tidb-v10-notifications.sql) một lần trong TiDB SQL Editor trước khi deploy API.

### Nạp dữ liệu mẫu local

File [database/tidb-cloud-setup.sql](../database/tidb-cloud-setup.sql) chứa schema hiện tại và dữ liệu demo local: tài khoản, phòng, tiện ích, hợp đồng thuê, hóa đơn và các kết quả duyệt tự động. Các bảng lịch xem, yêu thích, hỗ trợ, chatbot, thanh toán và thông báo ban đầu để trống như local.

### Cập nhật schema cho ảnh phòng

Ảnh tải lên được tối ưu thành JPEG và lưu trong TiDB, không lưu trên ổ đĩa Render. Với database đã triển khai trước V6, cần áp dụng [database/tidb-v6-room-images.sql](../database/tidb-v6-room-images.sql) nếu migration này chưa có trong lịch sử Flyway.

### Cập nhật schema và email đặt lại mật khẩu

Trước khi deploy tính năng quên mật khẩu, chạy [database/tidb-v7-password-reset.sql](../database/tidb-v7-password-reset.sql), sau đó [database/tidb-v8-verified-reset-code.sql](../database/tidb-v8-verified-reset-code.sql) một lần trong SQL Editor. Cần cấu hình SMTP cho service `trovui-api` trên Render: `MAIL_ENABLED=true`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_SMTP_AUTH`, và `MAIL_STARTTLS`. `MAIL_FROM` phải là địa chỉ được phép gửi qua SMTP đã chọn. Không dùng mật khẩu email chính; dùng SMTP credential hoặc app password và lưu dưới dạng secret trên Render. Nếu chưa bật SMTP, API sẽ báo chức năng chưa được cấu hình gửi email. Thiết lập SMTP tương tự trong biến môi trường backend local để thử luồng gửi email.

### Cập nhật khu vực và liên kết Google Maps

Migration V9 mở rộng độ dài khu vực và thêm liên kết Google Maps cho phòng. Trên TiDB database đã tồn tại, chạy [database/tidb-v9-room-google-maps.sql](../database/tidb-v9-room-google-maps.sql) một lần trước khi deploy API. Chủ trọ nhập khu vực tự do cho địa chỉ toàn quốc và có thể dán liên kết chia sẻ vị trí Google Maps; người thuê mở liên kết từ trang chi tiết phòng hoặc phòng đang thuê.

Migration V10 thêm thông báo trong ứng dụng. Thông báo được tạo khi có lịch xem mới hoặc đổi trạng thái, hợp đồng được tạo/kết thúc, hóa đơn mới cần thanh toán, thanh toán được xác nhận, yêu cầu hỗ trợ mới/đã xử lý, và tin phòng cần quản trị viên xem lại. Người dùng có thể mở chuông trên thanh đầu trang, xem số chưa đọc, đánh dấu đã đọc và đi tới mục liên quan. API hiện bật Flyway theo cấu hình mặc định; nếu Render có biến `SPRING_FLYWAY_ENABLED=false`, chạy [database/tidb-v10-notifications.sql](../database/tidb-v10-notifications.sql) trong TiDB trước khi cập nhật API.

Migration V11 bổ sung trạng thái xác nhận thanh toán: người thuê báo đã chuyển khoản, chủ trọ duyệt hoặc từ chối yêu cầu. Nếu Flyway đang tắt trên Render, chạy [database/tidb-v11-invoice-payment-confirmation.sql](../database/tidb-v11-invoice-payment-confirmation.sql) trong TiDB trước khi deploy backend.

Migration V12 thêm hợp đồng thuê điện tử và lịch sử ký. Nếu Flyway đang tắt trên Render, chạy [database/tidb-v12-electronic-rental-contracts.sql](../database/tidb-v12-electronic-rental-contracts.sql) trong TiDB trước khi deploy backend. Hợp đồng mới chờ chủ trọ ký trước rồi người thuê ký; phòng chỉ được đưa vào trạng thái thuê và cho lập hóa đơn sau khi cả hai ký. Hợp đồng thuê cũ được đánh dấu là cũ, không tạo chữ ký giả; chủ trọ có thể tạo bản điện tử cho hợp đồng đang hiệu lực. Người dùng có thể in hoặc lưu PDF từ trình duyệt.

Migration V13 adds completion timestamps to room appointments. If Flyway is disabled on Render, run [database/tidb-v13-appointment-completion.sql](../database/tidb-v13-appointment-completion.sql) in TiDB before deploying the backend.

Migration V14 adds support request confirmation timestamps. If Flyway is disabled on Render, run [database/tidb-v14-support-ticket-confirmation.sql](../database/tidb-v14-support-ticket-confirmation.sql) in TiDB before deploying the backend. Landlords confirm receipt before marking a request resolved.

Để giữ Flyway hoạt động bình thường:

1. Deploy API lần đầu với `BOOTSTRAP_ADMIN=false`; chờ Flyway tạo bảng thành công trên TiDB.
2. Mở SQL Editor của TiDB Cloud, chọn database `trovui`, rồi mở/chạy file SQL trên. Nếu backend có bật tải ảnh, chạy thêm file V6 ở phần trên.
3. Nếu muốn admin production riêng, đặt `ADMIN_EMAIL` thành email khác `admin@trovui.local`, nhập `ADMIN_PASSWORD` mạnh, bật `BOOTSTRAP_ADMIN=true` và redeploy API một lần. Tắt lại `BOOTSTRAP_ADMIN=false` sau khi đăng nhập.

Nếu chạy schema đầy đủ từ `tidb-cloud-setup.sql` trước lần khởi động Flyway đầu tiên, baseline version phải khớp schema cuối file (hiện tại là `16`). Nếu database đã được baseline trước đó ở phiên bản cũ, giữ nguyên lịch sử hiện tại và để Flyway áp dụng migration mới; không baseline lại. [Spring Boot Flyway properties](https://docs.spring.io/spring-boot/appendix/application-properties/)

Migration V16 thêm bảng token đăng nhập riêng cho ứng dụng Android. Nếu Flyway đang tắt trên Render, chạy [database/tidb-v16-mobile-access-tokens.sql](../database/tidb-v16-mobile-access-tokens.sql) một lần trên TiDB trước khi deploy backend mới.

Dữ liệu đăng nhập demo dùng cùng mật khẩu `TroVui!2026Local` cho tất cả tài khoản, chỉ dùng để thử nghiệm và cần xóa/đổi trước khi đưa dữ liệu thật lên. TiDB tắt kiểm tra `CHECK` constraints mặc định; có thể bật ở cấp cluster nếu muốn database cũng thực thi các điều kiện này. [TiDB CHECK constraints](https://docs.pingcap.com/tidbcloud/constraints/)

## 2. Đẩy repository lên Git

Tạo repository GitHub/GitLab và push toàn bộ dự án. Trước khi push, kiểm tra không có `.env`, `.env.local`, `.local/`, mật khẩu, API key hoặc file dump database. Các file env local đã được ignore; chỉ commit các file mẫu không chứa bí mật.

## 3. Deploy Java và Python lên Render

1. Trong Render chọn **New → Blueprint**, kết nối repository và chọn nhánh deploy. Render đọc `render.yaml` để tạo hai Web Service Docker: `trovui-api` và `trovui-ai`.
2. Khi Render yêu cầu các biến `sync: false`, nhập chúng trong Dashboard:
   - API: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CORS_ORIGINS`, `AI_SERVICE_TOKEN`.
   - AI: nhập chính xác cùng `AI_SERVICE_TOKEN` đã dùng cho API.
3. Đặt `CORS_ORIGINS` thành origin Vercel production, ví dụ `https://trovui.vercel.app` (không thêm dấu `/`). Nếu có domain riêng, thêm origin đó bằng dấu phẩy.
4. Dùng `BOOTSTRAP_ADMIN=false` ở lần deploy đầu nếu bạn sẽ nạp file SQL mẫu. `SEED_DEMO` phải là `false` trên production.
5. Đợi AI service hoạt động rồi kiểm tra `https://trovui-ai.onrender.com/health`. Kiểm tra API tại `https://trovui-api.onrender.com/api/health`.

Không đặt `AI_SERVICE_TOKEN`, database password, admin password hay Gemini key trong `VITE_*` hoặc Vercel. Nếu muốn bật Gemini, thêm `GEMINI_API_KEY` và tùy chọn `GEMINI_MODEL` riêng ở Environment của dịch vụ AI trên Render.

## 4. Deploy frontend lên Vercel

1. Tạo Vercel project từ cùng repository, dùng repository root làm **Root Directory**.
2. Vercel đọc `vercel.json`: `npm ci`, `npm run build`, output `frontend/dist`.
3. Deploy production. File `vercel.json` chuyển tiếp `/api/*` sang `https://trovui-api.onrender.com/api/*`; trình duyệt gọi API cùng origin với frontend để session cookie và CSRF cookie hoạt động như cookie first-party.
4. Nếu Render cấp domain khác, cập nhật đích rewrite trong `vercel.json`, rồi cập nhật `CORS_ORIGINS` trong Render theo domain Vercel và redeploy.

Mặc định frontend bật API mode. Chỉ đặt `VITE_USE_API=false` trong Vercel nếu cần chủ động chạy demo localStorage. Không đặt `VITE_API_BASE_URL` thành domain Render khi đang dùng rewrite trên.

## 5. Kiểm tra sau deploy

- Mở `/api/health` qua domain Vercel và xác nhận phản hồi từ Spring Boot.
- Tạo tài khoản/đăng nhập, đăng xuất, kiểm tra tải trang lại vẫn giữ session.
- Tạo tin phòng, xác nhận migration và ghi dữ liệu vào TiDB; thử tìm kiếm phòng và chatbot.
- Đăng nhập admin, kiểm tra tạo tài khoản admin thành công rồi tắt `BOOTSTRAP_ADMIN`.
- Kiểm tra log Render của cả hai dịch vụ nếu API báo lỗi database hoặc chatbot không phản hồi.

## Giới hạn gói miễn phí

Render Free Web Services tự sleep sau 16 phút không có request và thường cần khoảng một phút để khởi động lại. Filesystem của service là ephemeral; không lưu ảnh, database hay dữ liệu người dùng trên ổ đĩa Render. Hai service có thể cold start độc lập, nên lượt chat đầu có thể chờ lâu. Đây là cấu hình demo/thử nghiệm; kiểm tra quota và giới hạn hiện tại trong dashboard của từng nhà cung cấp trước khi đưa dữ liệu thật lên.


## Push notifications and expanded admin tools

Migration V16 adds account status, Expo push tokens, and an admin action log. If Flyway is disabled on Render, run database/tidb-v16-push-and-admin-tools.sql once on TiDB before deploying the API. The full setup script includes these tables for new databases.

Initialize EAS with npx eas-cli@latest init, configure Android FCM v1 credentials with npx eas-cli@latest credentials --platform android, then run npx eas-cli@latest build --profile preview --platform android. Install the generated APK to test remote push; remote notifications are not available in Android Expo Go with the current SDK.

Admin users can search/filter accounts, disable or re-enable tenant/landlord access, revoke mobile sessions, and inspect account action history. Admin accounts cannot be disabled by this endpoint.