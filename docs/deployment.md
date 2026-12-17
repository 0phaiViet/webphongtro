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

TiDB Cloud Starter/Essential bắt buộc TLS; Java tin cậy CA hệ thống nên không cần tải CA riêng trên image Debian. Lần đầu backend chạy, Flyway áp dụng các migration `V1`–`V5` để tạo schema. Migrations dùng MySQL tương thích, gồm generated column, foreign keys, temporary table và `ROW_NUMBER()`; nếu cluster báo lỗi migration, dừng deploy và giữ nguyên log để xử lý trước khi retry.

### Nạp dữ liệu mẫu local

File [database/tidb-cloud-setup.sql](../database/tidb-cloud-setup.sql) chứa đầy đủ schema cuối cùng và dữ liệu demo local: tài khoản, 9 phòng, tiện ích, 2 hợp đồng thuê, 3 hóa đơn và các kết quả duyệt tự động. Các bảng lịch xem, yêu thích, hỗ trợ, chatbot và thanh toán ban đầu để trống như local.

Để giữ Flyway hoạt động bình thường:

1. Deploy API lần đầu với `BOOTSTRAP_ADMIN=false`; chờ Flyway tạo bảng thành công trên TiDB.
2. Mở SQL Editor của TiDB Cloud, chọn database `trovui`, rồi mở/chạy file SQL trên.
3. Nếu muốn admin production riêng, đặt `ADMIN_EMAIL` thành email khác `admin@trovui.local`, nhập `ADMIN_PASSWORD` mạnh, bật `BOOTSTRAP_ADMIN=true` và redeploy API một lần. Tắt lại `BOOTSTRAP_ADMIN=false` sau khi đăng nhập.

Không chạy file trước Flyway rồi để API khởi động với Flyway bật: các bảng đã tồn tại nhưng Flyway chưa có lịch sử migration. Nếu nạp file trước khi chạy API, phải đặt `SPRING_FLYWAY_ENABLED=false`; khi đó các migration sau này phải được áp dụng thủ công. Dữ liệu đăng nhập demo dùng cùng mật khẩu `TroVui!2026Local` cho tất cả tài khoản, chỉ dùng để thử nghiệm và cần xóa/đổi trước khi đưa dữ liệu thật lên. TiDB tắt kiểm tra `CHECK` constraints mặc định; có thể bật ở cấp cluster nếu muốn database cũng thực thi các điều kiện này. [TiDB CHECK constraints](https://docs.pingcap.com/tidbcloud/constraints/)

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

Không đặt `AI_SERVICE_TOKEN`, database password, admin password hay OpenAI key trong `VITE_*` hoặc Vercel. Nếu muốn bật OpenAI, thêm `OPENAI_API_KEY` và tùy chọn `OPENAI_MODEL` riêng ở Environment của dịch vụ AI trên Render.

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

Render Free Web Services tự sleep sau 15 phút không có request và thường cần khoảng một phút để khởi động lại. Filesystem của service là ephemeral; không lưu ảnh, database hay dữ liệu người dùng trên ổ đĩa Render. Hai service có thể cold start độc lập, nên lượt chat đầu có thể chờ lâu. Đây là cấu hình demo/thử nghiệm; kiểm tra quota và giới hạn hiện tại trong dashboard của từng nhà cung cấp trước khi đưa dữ liệu thật lên.
