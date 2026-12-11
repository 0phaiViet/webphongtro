# Deploy miễn phí trên Oracle Cloud

Phương án này chạy cả website, Spring Boot, Python AI và MySQL trên một VM Oracle Always Free bằng Docker Compose. Máy chủ dùng ARM Ampere A1, phù hợp với các Docker image đa kiến trúc của dự án.

## Giới hạn cần biết

- Oracle Always Free hiện cấp tối đa tổng cộng **2 OCPU, 12 GB RAM và 200 GB block storage** cho VM A1 trong home region. Tài nguyên có thể hết chỗ ở một số region.
- Oracle yêu cầu thẻ tín dụng/ghi nợ để xác minh tài khoản; Oracle nói thẻ không bị tính phí nếu không nâng cấp lên tài khoản trả phí.
- Oracle có thể thu hồi VM Always Free nếu CPU, mạng và (với A1) RAM đều thấp hơn ngưỡng trong 7 ngày. Vì vậy không xem đây là máy chủ có uptime được đảm bảo.
- Không bật tài nguyên trả phí. Giữ VM trong nhãn Always Free và đặt quota/cảnh báo ngân sách nếu nâng cấp tenancy.

## 1. Tạo VM

1. Đăng ký [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/). Chọn home region gần Việt Nam, ví dụ Singapore nếu còn dung lượng. Home region không đổi được sau khi tạo tenancy.
2. Tạo một Compute Instance với image Ubuntu ARM, shape `VM.Standard.A1.Flex`, 2 OCPU, 12 GB RAM và boot volume 50 GB. Xác nhận instance và volume đều được đánh dấu **Always Free Eligible**.
3. Gắn public IPv4 và SSH public key của bạn. Không mở cổng MySQL `3306` ra Internet.
4. Trong Security List/Network Security Group, chỉ mở TCP `22` từ IP của bạn; mở TCP `80` và `443` từ `0.0.0.0/0` để truy cập website và cấp TLS.

## 2. Đưa dự án lên GitHub

Workspace hiện chưa có thư mục `.git`. Tạo một repository **private** trên GitHub, rồi chạy tại thư mục gốc dự án trong PowerShell:

```powershell
git init -b main
git add .
git commit -m "Prepare free deployment"
git remote add origin https://github.com/<tai-khoan>/<repository>.git
git push -u origin main
```

Kiểm tra `git status` trước khi commit; `.env`, `.env.local` và `.local/` đang được `.gitignore` loại trừ.

## 3. Trỏ tên miền miễn phí

Tạo một subdomain DDNS miễn phí tại [DuckDNS](https://www.duckdns.org/), rồi trỏ nó đến public IPv4 của VM. Caddy trong Compose sẽ tự xin và gia hạn chứng chỉ HTTPS khi DNS đã trỏ đúng và cổng 80/443 truy cập được.

## 4. Cài Docker trên Ubuntu

SSH vào VM, sau đó cài Docker Engine cùng Docker Compose plugin theo [hướng dẫn cài Docker cho Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Mở firewall của Ubuntu:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

## 5. Lấy mã nguồn và tạo cấu hình bí mật

Đưa repository lên GitHub ở chế độ private, rồi trên VM:

```bash
git clone <URL_REPOSITORY_GITHUB>
cd webphongtro
cp .env.production.example .env
nano .env
chmod 600 .env
```

Sửa các dòng sau trong `.env`:

```dotenv
DOMAIN=ten-cua-ban.duckdns.org
CORS_ORIGINS=https://ten-cua-ban.duckdns.org
DB_PASSWORD=<mat-khau-dai-va-rieng>
MYSQL_ROOT_PASSWORD=<mat-khau-root-khac>
AI_SERVICE_TOKEN=<chuoi-ngau-nhien-dai>
ADMIN_EMAIL=<email-admin-cua-ban>
ADMIN_PASSWORD=<mat-khau-admin-rieng>
BOOTSTRAP_ADMIN=true
OPENAI_API_KEY=
```

Giữ `OPENAI_API_KEY` rỗng nếu tiếp tục dùng chatbot quy tắc. Không commit `.env`; repository đã ignore file này. Đặt bản ghi DNS trước khi khởi động để Caddy cấp HTTPS được.

## 6. Khởi động website

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f api
```

Lần đầu, backend tự chạy Flyway để tạo bảng MySQL và tạo tài khoản admin từ `ADMIN_EMAIL`/`ADMIN_PASSWORD`. Sau khi admin đã tạo và đăng nhập được, đổi `BOOTSTRAP_ADMIN=false` trong `.env`, rồi chạy:

```bash
docker compose up -d api
```

Mở `https://ten-cua-ban.duckdns.org`. Người thuê và chủ trọ đăng ký tài khoản từ giao diện. Database mới không tự nhận dữ liệu local hoặc dữ liệu Laragon.

## 7. Cập nhật và sao lưu

Để cập nhật phiên bản:

```bash
git pull
docker compose up -d --build
```

Tạo bản sao lưu MySQL ra file trên VM:

```bash
docker compose exec -T mysql sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" trovui' > trovui-backup.sql
```

Tải file backup về máy riêng; volume trên cùng VM không thay thế cho một bản sao lưu bên ngoài.
