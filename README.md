# Trọ Vui

Hệ thống quản lý và hỗ trợ tìm kiếm phòng trọ cho **chủ trọ**, **người thuê** và **quản trị viên kiểm duyệt**.

- **Frontend:** React, TypeScript, Tailwind CSS, Vite.
- **Backend:** Java Spring Boot, Spring Security, JDBC, Flyway.
- **AI service:** Python, FastAPI, Google Gemini API.
- **Database:** MySQL-compatible (MySQL local khi phát triển, TiDB Cloud khi deploy).

## Cấu trúc repository

```text
webphongtro/
├── frontend/       # Giao diện, tài nguyên, cấu hình Vite và kiểm thử trình duyệt
├── backend/        # REST API Spring Boot, migration và kiểm thử Java
├── ai-service/     # Package Python/FastAPI và kiểm thử chatbot
├── scripts/        # Khởi tạo database, chạy/dừng/kiểm tra dịch vụ local
├── docs/           # Kiến trúc, hướng dẫn phát triển, API và database
├── render.yaml     # Blueprint cho Spring Boot API và Python AI trên Render
├── vercel.json     # Build frontend và proxy API cho Vercel
├── .local/         # Dữ liệu MySQL, bí mật, log, cache; không commit
├── .env.example    # Mẫu cấu hình chung
├── package.json    # Npm workspace và các lệnh chạy từ gốc
└── README.md
```

Chi tiết từng thư mục và nơi cần sửa mã: [docs/architecture.md](docs/architecture.md).

HTML của frontend hiện nằm tại **[frontend/index.html](frontend/index.html)**; ứng dụng chính tại **[frontend/src/app/App.tsx](frontend/src/app/App.tsx)**. Phiên bản demo được tách riêng trong `frontend/src/demo/`.

## Chạy local

Chạy các lệnh từ thư mục gốc `webphongtro`:

```powershell
npm.cmd install
npm.cmd run dev
```

Chỉ cần `npm install` một lần sau khi tải mã nguồn hoặc khi dependency thay đổi. Mỗi lần chạy dự án, dùng `npm run dev`: lệnh này tự khởi động MySQL riêng, backend Spring Boot, AI service và frontend Vite. Lần đầu, nó tự tạo môi trường Python và cài thư viện AI. Mở **http://127.0.0.1:5173**; nhấn `Ctrl+C` để dừng Vite. Các dịch vụ nền có thể dừng bằng `npm run stack:stop`.

Cần cài sẵn Node.js, Java 25+, Maven 3.9+, Python 3.11+ và Laragon MySQL 8.4 theo đường dẫn cấu hình. Scripts tiện ích hiện dành cho Windows. `npm install` cài dependency JavaScript; môi trường Python được cài tự động ở lần chạy đầu. Maven và MySQL là phần mềm hệ thống.

| Dịch vụ     | Địa chỉ                             |
| ----------- | ----------------------------------- |
| Frontend    | `http://127.0.0.1:5173`             |
| Backend     | `http://127.0.0.1:8080/api/health`  |
| AI service  | `http://127.0.0.1:8001/health`      |
| MySQL local | `127.0.0.1:3307`, database `trovui` |

Database riêng nằm tại `.local/mysql/data/`. Cấu hình/mật khẩu được giữ trong `.local/app.env`; ghi đè theo máy bằng `.env.local` ở gốc. Hai file này không commit. Cấu trúc mới không yêu cầu khởi tạo lại dữ liệu hiện có.

Tài khoản phát triển: quản trị `admin@trovui.local`, chủ trọ `owner@trovui.local`, người thuê `minh.anh@trovui.local`; mật khẩu mặc định **`TroVui!2026Local`**. Chỉ dùng các tài khoản này cho môi trường phát triển.

Quản trị viên đăng nhập bằng form chung và được chuyển tới giao diện kiểm duyệt riêng. **Tin không có cảnh báo được duyệt tự động**; tin trùng, ảnh dùng lại, nội dung sơ sài hoặc giá bất thường sẽ chờ admin xét duyệt. Tin mới và tin sửa nội dung đều được kiểm tra; khi khởi động backend, các tin đang chờ cũng được đánh giá theo quy tắc này. Tin từng bị admin từ chối/ẩn vẫn cần admin xét lại. Mọi quyết định đều có lịch sử; hợp đồng và hóa đơn được giữ nguyên. Xem [hướng dẫn kiểm duyệt](docs/moderation.md).

## Các lệnh thường dùng

| Lệnh                         | Mục đích                                                   |
| ---------------------------- | ---------------------------------------------------------- |
| `npm.cmd run dev`            | Tự khởi động MySQL, API, AI và frontend                    |
| `npm.cmd run build`          | Kiểm tra TypeScript, build vào `frontend/dist/`            |
| `npm.cmd run stack:start`    | Build Java, kiểm thử và khởi động MySQL/API/AI             |
| `npm.cmd run stack:stop`     | Dừng các dịch vụ backend/AI/MySQL của dự án                |
| `npm.cmd run stack:status`   | Kiểm tra kết nối và số bản ghi MySQL                       |
| `npm.cmd run backend:test`   | Kiểm thử Java trên database phát triển, rollback từng test |
| `npm.cmd run ai:test`        | Kiểm thử Python                                            |
| `npm.cmd run test:e2e`       | Kiểm thử frontend demo                                     |
| `npm.cmd run test:fullstack` | Kiểm thử frontend → API → MySQL/Python                     |

Dừng Vite bằng `Ctrl+C` ở terminal chạy frontend. Đặt `VITE_USE_API=false` trong `.env.local` rồi khởi động lại Vite để mở chế độ demo cục bộ.

## Tài liệu

- [Kiến trúc và quy ước thư mục](docs/architecture.md)
- [Cài đặt, cấu hình, tài khoản và kiểm thử](docs/development.md)
- [Hợp đồng REST API](docs/api.md)
- [Database và sơ đồ quan hệ](docs/database.md)
- [Quản trị và kiểm duyệt tin phòng trọ](docs/moderation.md)
- [Deploy TiDB Cloud + Render + Vercel](docs/deployment.md)
- [SQL tạo schema và dữ liệu mẫu TiDB](database/tidb-cloud-setup.sql)

Chatbot dùng quy tắc trên dữ liệu hệ thống khi chưa có Gemini API key. QR ngân hàng cần thông tin nhận tiền do chủ trọ cấu hình; đối soát thanh toán hiện thực hiện thủ công. Chi tiết phạm vi và giới hạn nằm trong hướng dẫn phát triển.
