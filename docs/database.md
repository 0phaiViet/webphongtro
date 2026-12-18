# Database Trọ Vui

Database MySQL thực tế `trovui` được khởi tạo bằng `scripts/Initialize-Database.ps1`.

- Host: `127.0.0.1`, port: `3307` (tách biệt MySQL Laragon mặc định ở 3306).
- Bộ thực thi: MySQL 8.4.3 đã cài trong Laragon.
- Dữ liệu: `.local/mysql/data/`; không xóa thư mục này khi cập nhật ứng dụng.
- Tài khoản ứng dụng: `trovui_app`; mật khẩu ngẫu nhiên lưu trong `.local/app.env`, không commit.
- Schema: [V1__initial_schema.sql](../backend/src/main/resources/db/migration/V1__initial_schema.sql).
- Kiểm duyệt tin: [V2__listing_moderation.sql](../backend/src/main/resources/db/migration/V2__listing_moderation.sql), thêm `review_status`, `submission_version` và bảng `room_reviews`.
- Trang cá nhân: `V3__user_profiles.sql` thêm ngày sinh, giới tính và quê quán vào tài khoản `users`; họ tên, email và số điện thoại dùng các cột sẵn có.
- Flyway tự chạy migration khi backend khởi động. Chỉnh schema bằng migration V2, V3 mới; không sửa V1 sau khi đã áp dụng.
- Thông báo trong app: [V10__notifications.sql](../backend/src/main/resources/db/migration/V10__notifications.sql) tạo hộp thư riêng cho từng người dùng; nếu Render chưa tự chạy migration thì dùng [tidb-v10-notifications.sql](../database/tidb-v10-notifications.sql) trong TiDB SQL Editor.
- Xác nhận thanh toán hóa đơn: [V11__invoice_payment_confirmation.sql](../backend/src/main/resources/db/migration/V11__invoice_payment_confirmation.sql) thêm trạng thái chờ chủ trọ duyệt; có file SQL thủ công [tidb-v11-invoice-payment-confirmation.sql](../database/tidb-v11-invoice-payment-confirmation.sql).
- Hợp đồng thuê điện tử: [V12__electronic_rental_contracts.sql](../backend/src/main/resources/db/migration/V12__electronic_rental_contracts.sql) lưu bản chụp điều khoản, hash SHA-256 và lịch sử chữ ký; nếu Render tắt Flyway, chạy [tidb-v12-electronic-rental-contracts.sql](../database/tidb-v12-electronic-rental-contracts.sql) trên TiDB.
- Lịch xem phòng: [V13__appointment_completion.sql](../backend/src/main/resources/db/migration/V13__appointment_completion.sql) lưu thời điểm hoàn thành; dùng [tidb-v13-appointment-completion.sql](../database/tidb-v13-appointment-completion.sql) nếu Flyway tắt.
- Yêu cầu hỗ trợ: [V14__support_ticket_confirmation.sql](../backend/src/main/resources/db/migration/V14__support_ticket_confirmation.sql) lưu thời điểm chủ trọ xác nhận tiếp nhận yêu cầu; dùng [tidb-v14-support-ticket-confirmation.sql](../database/tidb-v14-support-ticket-confirmation.sql) nếu Flyway tắt.
- Đăng nhập ứng dụng mobile: [V15__mobile_access_tokens.sql](../backend/src/main/resources/db/migration/V15__mobile_access_tokens.sql) lưu hash token có hạn dùng và hỗ trợ thu hồi; dùng [tidb-v15-mobile-access-tokens.sql](../database/tidb-v15-mobile-access-tokens.sql) nếu Flyway tắt.
- Dữ liệu nghiệp vụ phát triển ban đầu: 4 tài khoản, 9 phòng, 2 hợp đồng, 3 hóa đơn. Chỉ seed khi `SEED_DEMO=true`, có `DEMO_PASSWORD` và database chưa có tài khoản. Admin được seed riêng, không đặt lại dữ liệu đang dùng.

```mermaid
erDiagram
  users ||--o{ rooms : owns
  users ||--o{ rentals : rents
  rooms ||--o{ rentals : history
  rooms ||--o{ room_amenities : includes
  rentals ||--o{ invoices : bills
  invoices ||--o{ payment_events : records
  users ||--o{ favorites : saves
  rooms ||--o{ favorites : saved_room
  users ||--o{ appointments : requests
  rooms ||--o{ appointments : visits
  rentals ||--o{ support_tickets : support
  users ||--o{ chat_messages : chats
  rooms ||--o{ room_reviews : review_history
  users ||--o{ room_reviews : reviews
```

Ràng buộc chính:

- Một phòng chỉ có tối đa một hợp đồng `active` (cột generated `active_room` + unique key).
- Một hóa đơn trên mỗi hợp đồng và tháng; chỉ số công tơ mới không nhỏ hơn chỉ số cũ.
- Tổng tiền được máy chủ tính bằng số nguyên VND, đơn giá chụp từ hợp đồng.
- Tạo/kết thúc hợp đồng, tạo hóa đơn và xác nhận thu tiền đều dùng transaction và khóa hàng khi cần.
- Xác nhận thu tiền thủ công ghi vào `payment_events`; gọi lại không tạo sự kiện trùng.
- Không tự xác nhận đã trả tiền chỉ vì người thuê mở hoặc quét QR.
- Chủ trọ chỉ truy cập phòng/hợp đồng/hóa đơn mình sở hữu; người thuê chỉ xem hợp đồng/hóa đơn của mình.
- Vai trò `admin` kiểm duyệt tin đăng. Chỉ phòng vừa `available` vừa `approved` được công khai; lý do và bản chụp mỗi lần xử lý nằm trong `room_reviews`. Xem [quy trình kiểm duyệt](moderation.md).

Kiểm thử Java hiện dùng MySQL thật và rollback các thay đổi dữ liệu sau mỗi test; cần dữ liệu phát triển để chạy bộ test tích hợp đi kèm. Không trỏ bộ test vào database production.

Mở bằng MySQL Workbench/HeidiSQL: tạo kết nối TCP tới cổng 3307, user `trovui_app`, lấy mật khẩu từ `DB_PASSWORD` trong `.local/app.env`. Không dùng tài khoản root cho backend.


## V16: push notifications and admin accounts

V16__push_notifications_and_admin_tools.sql adds users.account_status, the push_tokens device registry, and admin_action_logs. Flyway applies it automatically. On TiDB with Flyway disabled, execute tidb-v16-push-and-admin-tools.sql once before deploying the API.
