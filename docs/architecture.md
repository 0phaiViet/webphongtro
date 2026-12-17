# Cấu trúc và quy ước dự án

Repository chứa ba ứng dụng độc lập. Frontend dùng npm workspace; backend dùng Maven; AI service có môi trường Python riêng. Thư mục gốc chỉ chứa cấu hình chung, lệnh điều phối và tài liệu mở đầu.

```text
webphongtro/
├── frontend/
│   ├── src/
│   │   ├── app/                         # Ứng dụng kết nối backend
│   │   │   └── App.tsx                  # Điều hướng, phiên và trạng thái dùng chung
│   │   ├── features/
│   │   │   ├── chat/ChatPage.tsx
│   │   │   ├── management/components/   # Biểu mẫu hợp đồng, hóa đơn, ngân hàng
│   │   │   ├── moderation/              # Quản trị, phản hồi và lịch sử kiểm duyệt
│   │   │   └── rooms/
│   │   │       ├── components/RoomEditor.tsx
│   │   │       └── pages/DiscoverPage.tsx
│   │   ├── services/api.ts              # HTTP client, CSRF và kiểu dữ liệu API
│   │   ├── shared/
│   │   │   ├── components/              # Modal, thẻ phòng, badge, trạng thái rỗng
│   │   │   ├── data/                    # Ảnh minh họa dùng chung
│   │   │   ├── lib/                     # Định dạng và tính toán dùng chung
│   │   │   └── types/                   # Các kiểu dữ liệu giao diện
│   │   ├── styles/                      # Tailwind và CSS ứng dụng
│   │   ├── demo/                        # Chế độ demo, trang và dữ liệu mẫu cục bộ
│   │   └── main.tsx                     # Điểm khởi động React
│   ├── tests/e2e/                       # Kiểm thử trình duyệt
│   ├── public/                         # Tài nguyên tĩnh
│   ├── index.html
│   ├── package.json                    # Dependency riêng của frontend
│   ├── vite.config.ts
│   ├── tsconfig.json
│   └── playwright*.config.ts
├── backend/
│   ├── src/main/java/vn/trovui/
│   │   ├── bootstrap/                  # Seed dữ liệu phát triển
│   │   ├── common/                     # Lỗi API, xử lý lỗi, helper JDBC/tài khoản
│   │   ├── config/                     # Spring Security, CSRF, CORS
│   │   ├── controller/                 # Tiếp nhận và trả HTTP request/response
│   │   ├── dto/                        # Request DTO và validation
│   │   ├── service/                    # Nghiệp vụ, transaction và truy vấn JDBC
│   │   └── TroVuiApplication.java
│   ├── src/main/resources/
│   │   ├── application.yml
│   │   ├── db/migration/               # Flyway sở hữu schema MySQL
│   │   └── demo-rooms.json
│   ├── src/test/java/                  # Kiểm thử API trên MySQL
│   └── pom.xml
├── ai-service/
│   ├── src/trovui_ai/                  # Package Python
│   │   ├── __init__.py
│   │   └── app.py                      # FastAPI và xử lý gợi ý
│   ├── tests/test_app.py
│   ├── pyproject.toml                  # Cấu hình pytest
│   ├── requirements.txt
│   └── requirements.lock.txt
├── scripts/                            # Khởi tạo, chạy, dừng và kiểm tra local
├── docs/
│   ├── architecture.md                 # Tài liệu này
│   ├── development.md                  # Cài đặt, tài khoản, cấu hình, kiểm thử
│   ├── api.md                          # Hợp đồng REST API
│   └── database.md                     # Schema và quan hệ dữ liệu
├── .local/                             # Database, bí mật, log, cache Maven; không commit
├── .env.local                          # Ghi đè cấu hình máy; không commit
├── .env.example                        # Mẫu cấu hình chung
├── .editorconfig
├── package.json                        # Npm workspace và lệnh điều phối
├── package-lock.json                   # Một lockfile cho toàn bộ workspace Node
└── README.md
```

## Chọn đúng chỗ khi sửa mã

| Cần sửa                                       | Vị trí                                                         |
| --------------------------------------------- | -------------------------------------------------------------- |
| HTML ban đầu, title, meta                     | `frontend/index.html`                                          |
| Khởi động React và chọn chế độ thật/demo      | `frontend/src/main.tsx`                                        |
| Luồng ứng dụng, phiên, điều hướng             | `frontend/src/app/App.tsx`                                     |
| Giao diện tìm phòng                           | `frontend/src/features/rooms/`                                 |
| Giao diện chatbot thật                        | `frontend/src/features/chat/ChatPage.tsx`                      |
| Biểu mẫu quản lý                              | `frontend/src/features/management/components/`                 |
| Request HTTP, CSRF, API types                 | `frontend/src/services/api.ts`                                 |
| Demo cục bộ và dữ liệu mẫu                    | `frontend/src/demo/`                                           |
| REST endpoint                                 | `backend/src/main/java/vn/trovui/controller/`                  |
| Quy tắc thuê phòng, tính hóa đơn, transaction | `backend/src/main/java/vn/trovui/service/`                     |
| Thay đổi schema                               | Migration mới trong `backend/src/main/resources/db/migration/` |
| Chatbot Python                                | `ai-service/src/trovui_ai/app.py`                              |

## Quy ước

- Mỗi ứng dụng giữ mã nguồn, cấu hình build và kiểm thử trong thư mục của mình.
- `shared/` chỉ chứa thành phần dùng chung; mã ứng dụng thật không import từ `demo/`.
- API client nằm ở `services/api.ts`; `services/index.ts` chỉ là điểm tái xuất, không chứa một client khác.
- Frontend được npm workspace quản lý. Chạy `npm install` tại gốc, dùng một lockfile. Dependency được hoist vào `node_modules/` ở gốc là hành vi của workspace.
- `.env.local` vẫn đặt tại gốc và được Vite đọc qua `envDir`. Cấu hình backend/Python tiếp tục được nạp bằng `scripts/Common.ps1`.
- Python chạy qua `uvicorn trovui_ai.app:app --app-dir ai-service/src`. Kiểm thử dùng `pyproject.toml` của AI service.
- Backend giữ JDBC hiện tại. Không thêm thư mục entity/repository rỗng khi chưa có một lớp tương ứng.
- Các file sinh ra nằm trong `frontend/dist/`, `frontend/test-results/`, `backend/target/`, `ai-service/.pytest_cache/` hoặc `.local/`, và được Git bỏ qua.
- Database và migration đang dùng được giữ nguyên; việc sắp xếp thư mục không yêu cầu tạo lại schema hoặc đặt lại tài khoản.

## Luồng dữ liệu

```mermaid
flowchart LR
  UI[frontend React] -->|/api, session và CSRF| API[backend Spring Boot]
  API --> DB[(MySQL)]
  API -->|Dữ liệu được phép xem, shared token| AI[ai-service FastAPI]
  AI -->|Phân tích tiêu chí khi có API key| Gemini[Google Gemini API]
```
