# Kiểm duyệt tin phòng trọ

Tin đăng được **duyệt tự động nếu vượt qua tất cả quy tắc kiểm tra**. Nếu có bất kỳ cảnh báo nào, tin ở hàng chờ để quản trị viên xem xét. Đây là kiểm tra bằng quy tắc dữ liệu, không phải xác minh thực địa hoặc quyết định của mô hình AI.

## Trải nghiệm ba vai trò

- **Chủ trọ:** đăng/sửa phòng trong Quản lý phòng. Cột Kiểm duyệt tin cho biết trạng thái, phản hồi và lịch sử. Có thể sửa thông tin hoặc gửi duyệt lại khi bị từ chối/ẩn.
- **Quản trị viên:** đăng nhập vào giao diện riêng, xử lý các tin có cảnh báo trong hàng chờ, chấp thuận/từ chối kèm lý do. Có thể tìm và xem cả tin đã tự động duyệt, xem lịch sử hoặc ẩn tin khi phát hiện vấn đề.
- **Người thuê:** chỉ thấy các phòng `available` và `approved` trong tìm kiếm/gợi ý. Hợp đồng, hóa đơn và quyền xem phòng đã thuê không phụ thuộc việc tin có đang công khai hay không.

Tài khoản quản trị phát triển: **`admin@trovui.local`**, dùng `DEMO_PASSWORD` khi `SEED_DEMO=true` và không cấu hình `ADMIN_PASSWORD` riêng. Trên máy phát triển ban đầu, mật khẩu là `TroVui!2026Local`. Form đăng ký công khai chỉ tạo người thuê hoặc chủ trọ, không cho tạo admin.

## Trạng thái và phiên bản

| `review_status` | Ý nghĩa                                                                            |
| --------------- | ---------------------------------------------------------------------------------- |
| `pending`       | Có dấu hiệu cần quản trị viên xét duyệt                                            |
| `approved`      | Đã được hệ thống hoặc admin chấp thuận; chỉ xuất hiện tìm kiếm nếu phòng còn trống |
| `rejected`      | Bị từ chối, có lý do gửi chủ trọ                                                   |
| `hidden`        | Tin đã duyệt bị ngừng công khai, có lý do                                          |

`status` của phòng (`available`, `occupied`, `maintenance`) vẫn được quản lý riêng. Việc bảo trì, bắt đầu/kết thúc hợp đồng không tự tạo một quyết định kiểm duyệt.

Trong cùng transaction đăng tin, backend ghi sự kiện `submitted`, kiểm tra dữ liệu và tự chuyển sang `approved` nếu không có dấu hiệu cần xem lại. Nếu có cảnh báo, giữ `pending`. Admin được chuyển `pending` sang `approved`/`rejected`, hoặc chuyển `approved` sang `hidden`. Từ chối và ẩn tin bắt buộc có lý do.

Thay đổi tiêu đề, địa chỉ, khu vực, giá, diện tích, loại phòng, ảnh, mô tả, tiện ích hoặc nhãn tin sẽ tăng `submission_version` và chạy lại các kiểm tra: không cảnh báo thì tự động duyệt, có cảnh báo thì chuyển về `pending`. Chủ trọ sửa hết các cảnh báo dữ liệu có thể được duyệt tự động ngay. Thay đổi trạng thái thuê phòng đơn thuần không hủy quyết định đã duyệt. Lưu nguyên nội dung cũng không tạo một lần gửi duyệt mới.

Tin từng bị admin từ chối hoặc ẩn có thêm cảnh báo `manual_review_required`. Sửa nội dung hoặc gửi duyệt lại chỉ đưa tin về `pending`; phải được admin chấp thuận để gỡ cảnh báo này. Hệ thống không tự bỏ qua quyết định thủ công, kể cả khi các quy tắc dữ liệu khác đều đạt.

Mọi quyết định phải kèm phiên bản mà admin vừa xem. Nếu chủ trọ đã cập nhật hoặc admin khác đã xử lý, backend trả **409 Conflict**, yêu cầu tải lại. Cập nhật tin, quyết định và lịch sử được ghi trong transaction có khóa hàng; bản chụp nội dung được giữ theo từng sự kiện.

## Kiểm tra tự động

Backend kiểm tra dữ liệu bắt buộc và giới hạn giá/diện tích trước khi nhận tin. Với tin hợp lệ, hệ thống hiển thị thêm các dấu hiệu:

- Tiêu đề quá ngắn hoặc mô tả dưới 60 ký tự.
- Giá thuê trên diện tích nằm ngoài khoảng tham khảo 20.000–500.000 đ/m².
- Tin khác trùng tiêu đề, địa chỉ và khu vực.
- Ảnh đang được sử dụng ở các tin khác.
- Quyết định từ chối/ẩn gần nhất của admin chưa được admin chấp thuận lại.

Mọi dấu hiệu trên, kể cả trùng ảnh ở mức `info`, đều ngăn duyệt tự động. Admin có thể chấp thuận sau khi xem xét, ví dụ nhiều phòng cùng nhà dùng chung ảnh. Không có cảnh báo chỉ có nghĩa tin vượt qua các quy tắc hiện có; hệ thống không tự từ chối tin hoặc xác nhận thông tin thực tế.

Quyết định tự động ghi `reviewed_at`, `review_note` và sự kiện `approved` với `actor_id=NULL`; giao diện hiển thị **Duyệt tự động · Hệ thống**. Quyết định của admin vẫn ghi người xử lý cụ thể. Cả hai giữ bản chụp nội dung và phiên bản tin.

## API

Tất cả endpoint `/api/admin/**` yêu cầu phiên đăng nhập có quyền ADMIN và được kiểm tra lại bằng vai trò trong database. POST vẫn yêu cầu CSRF token.

| Phương thức | Endpoint                                                | Nội dung                                                               |
| ----------- | ------------------------------------------------------- | ---------------------------------------------------------------------- |
| GET         | `/api/admin/stats`                                      | Số lượng theo trạng thái và tổng số tin                                |
| GET         | `/api/admin/rooms?status=pending&query=&page=1&size=15` | Danh sách có phân trang, tối đa 50 tin/trang; `status` có thể là `all` |
| GET         | `/api/admin/rooms/:id`                                  | Nội dung, chủ trọ, cảnh báo và lịch sử có bản chụp                     |
| POST        | `/api/admin/rooms/:id/review`                           | `{action: "approved"/"rejected"/"hidden", reason, version}`            |
| GET         | `/api/rooms/:id/review`                                 | Chủ phòng/admin xem trạng thái, lý do, cảnh báo, lịch sử               |
| POST        | `/api/rooms/:id/resubmit`                               | Chủ phòng gửi lại tin bị từ chối hoặc đã ẩn                            |

Client không được tự đặt `reviewStatus` hoặc người/thời điểm duyệt qua API đăng/sửa phòng. Phòng chưa được duyệt không thể đặt lịch xem mới. Tin đã ẩn/từ chối/chờ duyệt không được chatbot đề xuất, kể cả khi worker nhận được một tập dữ liệu có chứa các tin đó.

## Migration và tài khoản admin

Migration [V2__listing_moderation.sql](../backend/src/main/resources/db/migration/V2__listing_moderation.sql) mở rộng vai trò người dùng, thêm các cột kiểm duyệt vào `rooms` và bảng `room_reviews`. Các tin đã có trước V2 ban đầu được đưa vào hàng chờ. Sau khi seed dữ liệu, `AutomaticModerationRunner` đánh giá các tin `pending` lúc backend khởi động: tin không có cảnh báo được duyệt và ghi lịch sử, các tin khác tiếp tục chờ admin. Chạy lại không tạo quyết định trùng hoặc thay đổi tin `rejected`/`hidden`/`approved`. Không cần thay đổi schema hay sửa migration V2; hợp đồng, hóa đơn và mật khẩu hiện có được giữ nguyên.

Khi bật dữ liệu phát triển, `AdminSeeder` tạo riêng tài khoản admin nếu email đó chưa tồn tại. Với môi trường khác, cấu hình các biến ở máy chủ trước khi khởi động:

```dotenv
BOOTSTRAP_ADMIN=true
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=choose-a-private-password
```

Sau lần khởi tạo, có thể tắt `BOOTSTRAP_ADMIN`. Seed không tự nâng quyền email thuộc tài khoản khác và không đặt lại mật khẩu admin đã tồn tại. Không cấu hình `VITE_ADMIN_PASSWORD` hoặc đưa mật khẩu thật vào tệp được commit.

Kiểm thử backend dùng transaction/rollback để kiểm tra tự động duyệt tin sạch, từng loại cảnh báo, sửa tin, gửi lại, giữ quyết định thủ công, tính lặp an toàn, phiên bản cũ, phân quyền và lịch sử. Runner khởi động áp dụng chính sách tự động lên các tin đang chờ theo cấu hình thực tế; dữ liệu tạo trong từng test được rollback. Kiểm thử trình duyệt xem giao diện, kết quả duyệt tự động và yêu cầu nhập lý do, không gửi quyết định duyệt lên các tin của người dùng.
