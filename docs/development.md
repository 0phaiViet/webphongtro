# Hướng dẫn phát triển Trọ Vui

Ứng dụng cho **chủ trọ** và **người thuê**, gồm frontend React + TypeScript + Tailwind, backend Java Spring Boot, dịch vụ AI Python/FastAPI và database MySQL.

## Chạy nhanh trên máy hiện tại

Java 25 LTS và Maven 3.9.11 của NetBeans, Python 3.13, MySQL 8.4.3 của Laragon đã được tìm thấy. Backend yêu cầu Java 25 trở lên.

Database riêng `trovui` đã được khởi tạo tại **127.0.0.1:3307**, dữ liệu nằm trong `.local/mysql/data`. Không sử dụng hoặc thay đổi database Laragon mặc định ở 3306.

```powershell
npm.cmd install
npm.cmd run ai:install
npm.cmd run stack:start
npm.cmd run dev
```

Mở **http://127.0.0.1:5173**. `stack:start` chạy MySQL, build và kiểm thử Java, rồi khởi động Spring Boot/Python ở nền. Có thể bỏ qua hai lệnh cài thư viện nếu các dependency đã được cài.

- Frontend: `http://127.0.0.1:5173`
- API health: `http://127.0.0.1:8080/api/health`
- AI health: `http://127.0.0.1:8001/health`
- Kiểm tra tình trạng: `npm.cmd run stack:status`
- Dừng các dịch vụ backend/AI/MySQL của dự án: `npm.cmd run stack:stop`
- Dừng Vite: `Ctrl+C` trong terminal chạy `npm.cmd run dev`.
- Log chạy nền: `.local/logs/`.

Các script tự xác định thư mục dự án. Nếu máy khác không có MySQL trong đúng đường dẫn Laragon, khởi tạo với `-MySqlHome`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Initialize-Database.ps1 -MySqlHome "C:/path/to/mysql-8.4"
```

`Backend.ps1` tìm `mvn.cmd` trong PATH, sau đó mới dùng Maven đi kèm NetBeans. Cần Java 25 LTS+, Maven 3.9+ (khuyến nghị), Python 3.11+ và MySQL 8.4 để chạy trên máy khác. Các script tiện ích hiện dành cho Windows; mã Java/Python và migration có thể chạy trên Linux với các biến môi trường tương ứng.

## Tài khoản phát triển

Chỉ được tạo khi `SEED_DEMO=true`, `DEMO_PASSWORD` đã cấu hình và database chưa có tài khoản:

| Vai trò                           | Email                      |
| --------------------------------- | -------------------------- |
| Chủ trọ An Nhiên                  | `owner@trovui.local`       |
| Người thuê Minh Anh               | `minh.anh@trovui.local`    |
| Người thuê Hoàng Nam              | `hoang.nam@trovui.local`   |
| Chủ trọ khác, kiểm tra phân quyền | `other.owner@trovui.local` |

Mật khẩu phát triển mặc định trên máy này: **`TroVui!2026Local`**. Chỉ dùng trong môi trường phát triển. Mật khẩu database là chuỗi ngẫu nhiên riêng trong `.local/app.env`, không phải mật khẩu trên.

Bạn có thể đăng ký tài khoản mới bằng giao diện. Tài khoản mới chưa có hợp đồng hoặc hóa đơn; chủ trọ tra cứu email tài khoản người thuê để tạo hợp đồng.

Admin được khởi tạo riêng khi bật dữ liệu phát triển hoặc cấu hình `BOOTSTRAP_ADMIN`. Đăng ký công khai không tạo được admin. Đăng nhập tài khoản `admin@trovui.local` để vào không gian quản trị; xem [quy trình kiểm duyệt](moderation.md).

## Chức năng đã kết nối backend

**Người thuê:** đăng ký/đăng nhập; tìm phòng và lọc theo khu vực, giá, loại, diện tích, tiện ích; lưu/bỏ yêu thích; đặt lịch xem và hủy lịch; xem/ký hợp đồng điện tử và hóa đơn; tạo yêu cầu hỗ trợ; trò chuyện với trợ lý.

**Chủ trọ:** đăng/sửa phòng; xem tổng quan; tra cứu người thuê theo email chính xác; tạo hợp đồng điện tử, ký/kết thúc hợp đồng; tạo hóa đơn điện nước theo kỳ; xem lịch hẹn, xác nhận/hủy lịch và xử lý yêu cầu hỗ trợ; cấu hình tài khoản ngân hàng; xác nhận thu tiền thủ công; tra cứu thông tin qua trợ lý.

Hợp đồng mới chờ chủ trọ ký trước rồi người thuê ký. Mã SHA-256 gắn từng chữ ký với bản chụp điều khoản; người ký xác nhận bằng mật khẩu tài khoản. Khi đủ hai chữ ký, hợp đồng chuyển sang hiệu lực và mới được lập hóa đơn. Hợp đồng cũ được giữ nguyên và có thể tạo bản điện tử riêng để hai bên ký; hệ thống không giả lập chữ ký cho hồ sơ cũ. Bản PDF được in/lưu từ trình duyệt. Luồng này lưu xác nhận điện tử trong ứng dụng, chưa tích hợp nhà cung cấp chữ ký số.

Backend kiểm tra quyền sở hữu ở máy chủ. Frontend không được tự đổi vai trò tài khoản đã đăng nhập. Phiên dùng cookie HttpOnly và CSRF token; mật khẩu được BCrypt hash. Email là duy nhất.

Hóa đơn lấy giá thuê/đơn giá từ hợp đồng, tính lại tổng tại backend và lưu vào MySQL. Hệ thống kiểm tra chỉ số công tơ liên tiếp, chặn chỉ số giảm, hóa đơn trùng kỳ và hợp đồng đang thuê trùng phòng. Xác nhận thu tiền ghi lịch sử và không tạo sự kiện trùng nếu gọi lại.

## QR ngân hàng

Đăng nhập chủ trọ → **Tài khoản ngân hàng** ở thanh bên → nhập mã BIN, số tài khoản và tên người thụ hưởng. Hóa đơn chưa thanh toán sẽ hiển thị QR VietQR có số tiền và nội dung tương ứng.

Khi chưa cấu hình, hệ thống thông báo rõ và không tạo tài khoản/QR giả. Ảnh QR được tải từ VietQR.io với thông tin nhận tiền. Cần kiểm tra người thụ hưởng trước khi chuyển khoản.

Hiện **đối soát thủ công**: chủ trọ chỉ xác nhận đã thu sau khi kiểm tra giao dịch thực tế, kèm ghi chú. Chưa có webhook ngân hàng, chưa tự động xác nhận tiền vào. Quét QR hoặc mở hóa đơn không làm hóa đơn chuyển sang đã thanh toán.

## Chatbot và Gemini

Spring Boot lấy danh sách phòng/hóa đơn mà tài khoản được phép xem, rồi gửi dữ liệu sang Python bằng shared token. Python không kết nối trực tiếp MySQL và không thực thi SQL do AI tạo.

- Không có API key: lọc dữ liệu bằng quy tắc tiếng Việt; giao diện hiển thị chế độ tương ứng.
- Có API key: Gemini trả lời hội thoại tự nhiên; khi người dùng yêu cầu tìm/gợi ý phòng, Python trích xuất tiêu chí rồi lọc từ dữ liệu hệ thống.
- Thẻ phòng chỉ được gửi về giao diện trong lượt có ý định tìm/gợi ý phòng; các lượt trò chuyện khác không kèm danh sách phòng.
- Tra cứu hóa đơn/tổng quan: số liệu lấy từ database, không để mô hình tự tính hoặc tự tạo số liệu.
- Lỗi Gemini: dùng quy tắc dự phòng với `provider=rules_fallback`.

Thêm vào `.env.local` ở gốc dự án (giữ nguyên các dòng `VITE_*`):

```dotenv
GEMINI_API_KEY=your-real-key
GEMINI_MODEL=gemini-3.6-flash
```

Sau đó chạy lại `npm.cmd run stack:start`. Không thêm tiền tố `VITE_` vào khóa bí mật. Shared token nội bộ và mật khẩu MySQL được script sinh ngẫu nhiên trong `.local/app.env`.

**Chưa kiểm thử gọi Gemini thật vì chưa được cấu hình API key.** Đã kiểm thử luồng Python, lọc dữ liệu thật và nhánh dự phòng khi provider lỗi. Phần Gemini hiện phục vụ trích xuất tiêu chí và kết quả gợi ý; chưa phải trợ lý thực hiện thao tác quản lý bằng ngôn ngữ tự nhiên.

Tài liệu tham khảo: [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output), [Spring Boot](https://docs.spring.io/spring-boot/3.5/system-requirements.html), [VietQR](https://www.vietqr.io/).

## Cấu hình

`.local/app.env` chứa cấu hình chạy local và bí mật, được bỏ qua bởi Git. `.env.local` dùng để ghi đè cấu hình theo máy, cũng không commit. Script đọc `.local/app.env` trước và `.env.local` sau. Xem thêm `.env.example` và `backend/.env.example`.

```dotenv
VITE_USE_API=true
VITE_API_BASE_URL=/api
```

Vite chuyển tiếp `/api` đến `127.0.0.1:8080`, giữ cookie và CSRF. Đặt `VITE_USE_API=false`, khởi động lại Vite để mở phiên bản frontend demo cũ dùng localStorage. Hai chế độ sử dụng dữ liệu riêng.

Khi chạy JAR/Python trực tiếp, cần export các biến trong `.local/app.env`/cấu hình riêng vào môi trường tiến trình; Spring Boot không tự đọc tệp dotenv. Các script PowerShell đã thực hiện bước này.

## Kiểm tra

```powershell
npm.cmd run build
npm.cmd run backend:test
npm.cmd run ai:test
npm.cmd run test:e2e
npm.cmd run test:fullstack
```

- `build`: kiểm tra TypeScript + đóng gói frontend vào `frontend/dist/`.
- `backend:test`: kiểm thử REST API, đăng nhập/session/CSRF, phân quyền, hóa đơn, vòng đời hợp đồng trên **MySQL thật**. Thay đổi dữ liệu trong mỗi test được rollback. Cần dữ liệu phát triển, không chạy trên database production.
- `ai:test`: kiểm tra xác thực nội bộ, gợi ý theo khu vực/ngân sách/loại, số liệu hóa đơn và nhánh dự phòng Gemini.
- `test:e2e`: các luồng frontend demo, tự mở Vite ở 5173 với `VITE_USE_API=false`.
- `test:fullstack`: luồng frontend/API/MySQL/Python, tự mở Vite ở 5174; yêu cầu backend và AI đang chạy.

Trước khi chạy kiểm tra trình duyệt, dừng Vite đang chạy ở cổng tương ứng để tránh dùng nhầm cấu hình. Trên Windows dùng Chrome đã cài; trên máy khác chạy `npx playwright install chromium`.

```powershell
npm.cmd run format
npm.cmd run format:java
```

Python dependency đã được khóa phiên bản trong `ai-service/requirements.lock.txt`. Maven dependency cache ở `.local/m2/` để không cần ghi cache ngoài thư mục dự án.

Các script Java đọc `java.version` trong POM và chọn JDK phù hợp từ `JAVA_HOME`, PATH hoặc `.local/toolchains/`. Build và chạy dùng cùng JDK, không thay Java hệ thống. `stack:start` dùng build tăng dần để tránh xóa thư mục `target` đang được IDE giữ; khi cần build sạch sau khi đổi package, có thể chạy `powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/Start-Dev.ps1 -Clean` sau khi giải phóng thư mục build trong IDE.

## Tổ chức mã nguồn

Mọi lệnh trong tài liệu chạy từ thư mục gốc repository. Frontend thuộc npm workspace `@trovui/frontend`; mã Java nằm trong các package `controller`, `service`, `dto`, `config`, `common`, `bootstrap`. Python chạy package `trovui_ai` trong `ai-service/src/`.

Xem [kiến trúc và quy ước thư mục](architecture.md), [REST API](api.md) và [database](database.md). File cấu hình `.env.local` và dữ liệu `.local/` vẫn đặt ở gốc.

## Giới hạn hiện tại

Dữ liệu ban đầu và hình ảnh phòng dùng để phát triển; chưa phải tin đăng đã xác minh. Ảnh tải từ Unsplash, phông chữ từ Google Fonts. Chưa có tải ảnh lên máy chủ, xác minh email, quên mật khẩu, thông báo email/SMS hoặc webhook ngân hàng. Lịch sử chat được lưu trong MySQL, nhưng các thẻ gợi ý phòng chỉ hiện đầy đủ trong phiên chat đang mở.

Các URL API hiện có giới hạn trả về; màn hình tìm kiếm frontend đang lọc trên tối đa 100 phòng đã tải. Cần chuyển toàn bộ tìm kiếm/phân trang sang API khi quy mô dữ liệu tăng.

Các dịch vụ local chỉ lắng nghe loopback. Trước khi triển khai công khai cần cấu hình HTTPS/reverse proxy, `COOKIE_SECURE=true`, CORS đúng domain, MySQL TLS, bí mật riêng, tắt seed phát triển, backup và cơ chế phục hồi mật khẩu. Phiên đăng nhập hiện nằm trong bộ nhớ Spring Boot và kết thúc khi backend khởi động lại.
