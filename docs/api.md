# Trọ Vui REST API

Base URL: `http://127.0.0.1:8080/api`. Các endpoint JSON trả lỗi `{ "message": "...", "status": 400 }`. Lỗi Spring Security CSRF/quyền truy cập trả HTTP 403; lỗi CORS do Spring xử lý có thể không có JSON.

Luồng quản trị và các endpoint `/api/admin/**`: [Kiểm duyệt tin đăng](moderation.md). Tin mới được kiểm tra ngay: không có cảnh báo trả về `approved`, có cảnh báo trả về `pending` để admin xét duyệt. Tin sửa nội dung cũng được kiểm tra lại. Tìm kiếm công khai chỉ trả về `approved` và `available`. Vai trò `admin` không được tạo qua đăng ký công khai.

## Phiên đăng nhập

1. `GET /auth/csrf`, giữ cookie và lấy `{token,headerName}`.
2. Gửi token ở header `X-XSRF-TOKEN` cho POST/PUT/PATCH/DELETE, bao gồm login/register/logout.
3. `POST /auth/login` body `{email,password}` trả `{id,name,email,role}` và cookie phiên `TROVUI_SESSION` HttpOnly, SameSite=Lax.
4. Frontend dùng `credentials: include`; không lưu access token hoặc mật khẩu vào localStorage.
5. `GET /auth/me` lấy tài khoản hiện tại. `POST /auth/logout` hủy phiên.

`POST /auth/register`: `{name,email,password,role,phone?}`, vai trò `tenant` hoặc `landlord`, mật khẩu tối thiểu 10 ký tự và tối đa 72 byte UTF-8. Email duy nhất; mật khẩu được BCrypt hash. Giới hạn đăng ký/đăng nhập 30 lần/phút/IP trong mỗi tiến trình.

## Phòng và yêu thích

| Phương thức | Đường dẫn            | Quyền và nội dung                                                                                                        |
| ----------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| GET         | `/health`            | Kiểm tra API + DB                                                                                                        |
| GET         | `/rooms`             | Công khai, chỉ phòng available; query, district, minPrice, maxPrice, minArea, type, amenities, size (tối đa 100), offset |
| GET         | `/rooms/:id`         | Phòng available công khai; phòng khác chỉ chủ phòng/người có hợp đồng được xem                                           |
| GET         | `/rooms/mine`        | Phòng của chủ trọ đang đăng nhập                                                                                         |
| POST        | `/rooms`             | Chủ trọ tạo phòng                                                                                                        |
| PUT/PATCH   | `/rooms/:id`         | Chủ phòng, gửi đủ các trường RoomInput, không phải partial patch                                                         |
| GET         | `/favorites`         | Người thuê, trả danh sách roomId                                                                                         |
| PUT/DELETE  | `/favorites/:roomId` | Thêm/bỏ yêu thích của tài khoản hiện tại                                                                                 |

RoomInput: `{title,address,district,price,area,type,amenities,image,tag?,status,description}`. `image` là URL HTTPS. `type`: `Phòng trọ`, `Studio`, `Căn hộ mini`; `status`: `available`, `maintenance`, `occupied`. Chỉ hợp đồng mới chuyển phòng sang `occupied`; không được ghi đè trạng thái của phòng có hợp đồng active.

## Hợp đồng, hóa đơn, ngân hàng

| Phương thức | Đường dẫn                      | Nội dung                                                                                        |
| ----------- | ------------------------------ | ----------------------------------------------------------------------------------------------- |
| GET         | `/rentals`                     | Hợp đồng thuộc chủ trọ/người thuê hiện tại                                                      |
| POST        | `/rentals`                     | Chủ phòng; `{roomId,tenantId,startDate,endDate,deposit,rent,electricityRate,waterRate,service}` |
| POST        | `/rentals/:id/end`             | Chủ phòng kết thúc hợp đồng, giữ lịch sử và mở lại phòng                                        |
| POST        | `/rentals/:id/contract`        | Chủ trọ tạo hợp đồng điện tử cho hợp đồng thuê cũ đang hiệu lực                                 |
| GET         | `/rentals/:id/contract`        | Một trong hai bên xem bản hợp đồng và lịch sử ký                                                |
| POST        | `/rentals/:id/contract/sign`   | Bên đến lượt ký, xác nhận nội dung và nhập lại mật khẩu tài khoản                               |
| POST        | `/rentals/:id/contract/reject` | Bên đến lượt từ chối và lưu lý do                                                               |
| GET         | `/tenants`                     | Người từng/đang thuê các phòng của chủ trọ                                                      |
| GET         | `/tenants/lookup?email=...`    | Chủ trọ tra cứu tài khoản người thuê theo email chính xác, không liệt kê toàn bộ tài khoản      |
| GET         | `/invoices`                    | Hóa đơn thuộc phạm vi tài khoản                                                                 |
| GET         | `/invoices/:id`                | Chi tiết hóa đơn, kiểm tra quyền theo hợp đồng                                                  |
| POST        | `/invoices`                    | `{rentalId,month,electricityPrevious,electricityCurrent,waterPrevious,waterCurrent}`            |
| POST        | `/invoices/:id/paid`           | Chủ phòng; `{note}` ghi nhận đã thu thủ công + audit                                            |
| GET         | `/invoices/:id/payment`        | Thông tin ngân hàng và URL QR VietQR hoặc `{configured:false,message}`                          |
| GET/PUT     | `/profile/bank`                | Chủ trọ; `{bankBin,bankAccount,bankName}`                                                       |
| GET         | `/dashboard`                   | Số phòng, số tiền đã thu/chờ thu trong tháng hiện tại                                           |

`month` có dạng `YYYY-MM`, phải nằm trong thời hạn hợp đồng. Máy chủ bỏ qua tổng tiền/đơn giá do client tự gửi, lấy giá từ hợp đồng và tính lại bằng số nguyên VND. Kiểm tra chỉ số liên tiếp với hóa đơn tháng trước và tháng sau nếu có. Không cho tạo trùng hợp đồng/tháng.

Hợp đồng điện tử lưu bản chụp điều khoản JSON bất biến, hash SHA-256 và lịch sử từng lần ký. Chủ trọ ký trước, người thuê ký sau; hợp đồng mới chỉ chuyển sang hiệu lực sau chữ ký thứ hai. Chữ ký trong ứng dụng là xác nhận điện tử gắn với tài khoản đã đăng nhập, mật khẩu xác nhận, thời điểm, IP và mã hash; đây không phải chữ ký số được cấp bởi nhà cung cấp chứng thực. PDF được tạo bằng chức năng in của trình duyệt.

QR dùng Quick Link VietQR.io; không tự xác nhận thanh toán hoặc gọi giao dịch chuyển tiền. Không có webhook ngân hàng. Ảnh QR gửi số tài khoản, tên người nhận, số tiền và nội dung sang VietQR.io khi tải.

## Lịch xem, hỗ trợ, chatbot

| Phương thức | Đường dẫn                      | Nội dung                                                                 |
| ----------- | ------------------------------ | ------------------------------------------------------------------------ |
| GET/POST    | `/appointments`                | Xem lịch theo tài khoản / người thuê tạo `{roomId,name,phone,date,time}` |
| PATCH       | `/appointments/:id` | Ch? tr? x?c nh?n, ho?n th?nh ho?c h?y; ng??i ??t ch? h?y. `{status: confirmed / completed / cancelled}` |
| GET/POST    | `/support-tickets`             | Xem yêu cầu / người có hợp đồng active tạo `{rentalId,title,content}`    |
| PATCH | `/support-tickets/:id/confirm` | Landlord confirms receipt of a support request. |
| PATCH | `/support-tickets/:id/resolve` | Landlord marks a confirmed request as resolved. |
| GET/DELETE  | `/chat`                        | Xem tối đa 100 tin nhắn gần nhất / xóa lịch sử tài khoản                 |
| POST        | `/chat`                        | `{message}`, trả `{reply,roomIds,provider}`                              |

Spring Boot tự lấy vai trò và lọc dữ liệu trước khi gọi Python; không tin vai trò hoặc danh sách phòng do người dùng gửi. Python yêu cầu `X-Internal-Token` khớp `AI_SERVICE_TOKEN`. Không có quyền truy cập database hoặc công cụ thực thi SQL.

Provider: `database` cho tra cứu hóa đơn/tổng quan; `rules` khi thiếu Gemini key; `gemini` khi trích xuất tiêu chí qua Gemini; `rules_fallback` khi API lỗi/từ chối. ID phòng trả về được Spring Boot kiểm tra lại với tập dữ liệu được phép xem.

Tài liệu tích hợp: [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output), [VietQR Quick Link](https://www.vietqr.io/).
