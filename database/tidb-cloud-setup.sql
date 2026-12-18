-- Tro Vui: schema hoàn chỉnh (theo Flyway V1-V16) và bộ dữ liệu demo local.
-- Database đích: trovui. File có thể chạy lại; DDL dùng IF NOT EXISTS,
-- dữ liệu mẫu dùng INSERT IGNORE/NOT EXISTS để tránh nhân đôi.
--
-- Cách khuyến nghị khi deploy: khởi động API một lần để Flyway tạo schema,
-- sau đó chạy file này để nạp dữ liệu demo. Nếu chạy file trên DB trống TRƯỚC
-- Flyway đầu tiên, đặt tạm SPRING_FLYWAY_BASELINE_ON_MIGRATE=true và
-- SPRING_FLYWAY_BASELINE_VERSION=16 trên API; tắt baseline-on-migrate sau khi
-- API khởi động thành công.
--
-- Tài khoản demo (cả 5 tài khoản): TroVui!2026Local
-- Đổi mật khẩu demo và xóa dữ liệu mẫu trước khi dùng website với dữ liệu thật.

CREATE DATABASE IF NOT EXISTS trovui CHARACTER SET utf8mb4;
USE trovui;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role VARCHAR(16) NOT NULL,
  phone VARCHAR(20) NOT NULL DEFAULT '',
  bank_bin VARCHAR(6) NULL,
  bank_account VARCHAR(32) NULL,
  bank_name VARCHAR(100) NULL,
  birth_date DATE NULL,
  gender VARCHAR(20) NULL,
  hometown VARCHAR(120) NOT NULL DEFAULT '',
  account_status VARCHAR(16) NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_users_role CHECK (role IN ('tenant','landlord','admin')),
  CONSTRAINT chk_user_account_status CHECK (account_status IN ('active','disabled'))
);

CREATE TABLE IF NOT EXISTS rooms (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  owner_id BIGINT NOT NULL,
  code VARCHAR(16) NOT NULL,
  title VARCHAR(100) NOT NULL,
  address VARCHAR(200) NOT NULL,
  district VARCHAR(150) NOT NULL,
  map_url VARCHAR(2048) NULL,
  price BIGINT NOT NULL,
  area INT NOT NULL,
  type VARCHAR(40) NOT NULL,
  image VARCHAR(1000) NOT NULL,
  description TEXT NOT NULL,
  tag VARCHAR(30) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'available',
  review_status VARCHAR(16) NOT NULL DEFAULT 'pending',
  review_note VARCHAR(1000) NULL,
  reviewed_by BIGINT NULL,
  reviewed_at TIMESTAMP NULL,
  submission_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_owner_room_code UNIQUE (owner_id, code),
  CONSTRAINT chk_room_price CHECK (price >= 100000 AND price <= 100000000),
  CONSTRAINT chk_room_area CHECK (area >= 5 AND area <= 500),
  CONSTRAINT chk_room_status CHECK (status IN ('available','occupied','maintenance')),
  CONSTRAINT chk_room_review_status CHECK (review_status IN ('pending','approved','rejected','hidden')),
  CONSTRAINT fk_room_owner FOREIGN KEY (owner_id) REFERENCES users(id),
  CONSTRAINT fk_room_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id),
  INDEX idx_room_search (status,district,price),
  INDEX idx_room_owner (owner_id),
  INDEX idx_room_publication (review_status,status,district,price)
);

CREATE TABLE IF NOT EXISTS room_amenities (
  room_id BIGINT NOT NULL,
  amenity VARCHAR(40) NOT NULL,
  PRIMARY KEY (room_id, amenity),
  CONSTRAINT fk_amenity_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS room_images (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  room_id BIGINT NOT NULL,
  sort_order INT NOT NULL,
  is_thumbnail BOOLEAN NOT NULL DEFAULT FALSE,
  content_type VARCHAR(40) NOT NULL,
  image_data MEDIUMBLOB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_room_image_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
  INDEX idx_room_images_order (room_id, sort_order)
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  verified_at DATETIME NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_password_reset_user_created (user_id, created_at),
  INDEX idx_password_reset_expiry (expires_at)
);

CREATE TABLE IF NOT EXISTS rentals (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  room_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  deposit BIGINT NOT NULL,
  rent BIGINT NOT NULL,
  electricity_rate BIGINT NOT NULL,
  water_rate BIGINT NOT NULL,
  service BIGINT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active',
  contract_status VARCHAR(24) NOT NULL DEFAULT 'legacy',
  active_room BIGINT GENERATED ALWAYS AS (CASE WHEN status='active' THEN room_id ELSE NULL END) STORED,
  CONSTRAINT uq_active_room UNIQUE (active_room),
  CONSTRAINT chk_rental_deposit CHECK (deposit >= 0),
  CONSTRAINT chk_rental_rent CHECK (rent >= 100000),
  CONSTRAINT chk_rental_electricity CHECK (electricity_rate >= 0),
  CONSTRAINT chk_rental_water CHECK (water_rate >= 0),
  CONSTRAINT chk_rental_service CHECK (service >= 0),
  CONSTRAINT chk_rental_status CHECK (status IN ('active','ended')),
  CONSTRAINT chk_rental_dates CHECK (end_date >= start_date),
  CONSTRAINT fk_rental_room FOREIGN KEY (room_id) REFERENCES rooms(id),
  CONSTRAINT fk_rental_tenant FOREIGN KEY (tenant_id) REFERENCES users(id),
  INDEX idx_rental_tenant (tenant_id,status)
);

CREATE TABLE IF NOT EXISTS invoices (
  id VARCHAR(60) PRIMARY KEY,
  rental_id BIGINT NOT NULL,
  month CHAR(7) NOT NULL,
  rent BIGINT NOT NULL,
  service BIGINT NOT NULL,
  electricity_previous INT NOT NULL,
  electricity_current INT NOT NULL,
  electricity_rate BIGINT NOT NULL,
  water_previous INT NOT NULL,
  water_current INT NOT NULL,
  water_rate BIGINT NOT NULL,
  total BIGINT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'unpaid',
  payment_status VARCHAR(16) NOT NULL DEFAULT 'none',
  paid_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_invoice_period UNIQUE (rental_id,month),
  CONSTRAINT chk_invoice_rent CHECK (rent >= 0),
  CONSTRAINT chk_invoice_service CHECK (service >= 0),
  CONSTRAINT chk_invoice_electricity_previous CHECK (electricity_previous >= 0),
  CONSTRAINT chk_invoice_electricity_rate CHECK (electricity_rate >= 0),
  CONSTRAINT chk_invoice_water_previous CHECK (water_previous >= 0),
  CONSTRAINT chk_invoice_water_rate CHECK (water_rate >= 0),
  CONSTRAINT chk_invoice_total CHECK (total >= 0),
  CONSTRAINT chk_invoice_status CHECK (status IN ('unpaid','paid')),
  CONSTRAINT chk_invoice_electricity_reading CHECK (electricity_current >= electricity_previous),
  CONSTRAINT chk_invoice_water_reading CHECK (water_current >= water_previous),
  CONSTRAINT fk_invoice_rental FOREIGN KEY (rental_id) REFERENCES rentals(id)
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id BIGINT NOT NULL,
  room_id BIGINT NOT NULL,
  PRIMARY KEY (user_id,room_id),
  CONSTRAINT fk_favorite_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_favorite_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS appointments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  room_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  visit_date DATE NOT NULL,
  visit_time VARCHAR(5) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  completed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_appointment_status CHECK (status IN ('pending','confirmed','cancelled')),
  CONSTRAINT fk_appointment_room FOREIGN KEY (room_id) REFERENCES rooms(id),
  CONSTRAINT fk_appointment_tenant FOREIGN KEY (tenant_id) REFERENCES users(id),
  CONSTRAINT uq_appointment UNIQUE (tenant_id,room_id,visit_date,visit_time)
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  rental_id BIGINT NOT NULL,
  title VARCHAR(100) NOT NULL,
  content TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  confirmed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_ticket_status CHECK (status IN ('open','resolved')),
  CONSTRAINT fk_ticket_rental FOREIGN KEY (rental_id) REFERENCES rentals(id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  role VARCHAR(16) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_chat_role CHECK (role IN ('user','assistant')),
  CONSTRAINT fk_chat_user FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_chat_user (user_id,id)
);

CREATE TABLE IF NOT EXISTS payment_events (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  invoice_id VARCHAR(60) NOT NULL,
  recorded_by BIGINT NOT NULL,
  method VARCHAR(30) NOT NULL,
  note VARCHAR(200) NOT NULL,
  amount BIGINT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id),
  CONSTRAINT fk_payment_user FOREIGN KEY (recorded_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS rental_contracts (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  rental_id BIGINT NOT NULL UNIQUE,
  snapshot JSON NOT NULL,
  contract_hash CHAR(64) NOT NULL,
  status VARCHAR(24) NOT NULL,
  activate_on_sign BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_rental_contract_status CHECK (status IN ('pending_landlord','pending_tenant','signed','rejected')),
  CONSTRAINT fk_contract_rental FOREIGN KEY (rental_id) REFERENCES rentals(id),
  INDEX idx_contract_status (status,updated_at)
);

CREATE TABLE IF NOT EXISTS rental_contract_signatures (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  rental_id BIGINT NOT NULL,
  signer_id BIGINT NOT NULL,
  signer_role VARCHAR(16) NOT NULL,
  signer_name VARCHAR(100) NOT NULL,
  contract_hash CHAR(64) NOT NULL,
  source_ip VARCHAR(45) NOT NULL DEFAULT '',
  user_agent VARCHAR(255) NOT NULL DEFAULT '',
  signed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_contract_signer_role CHECK (signer_role IN ('landlord','tenant')),
  CONSTRAINT uq_contract_signature_role UNIQUE (rental_id,signer_role),
  CONSTRAINT fk_contract_signature_rental FOREIGN KEY (rental_id) REFERENCES rentals(id),
  CONSTRAINT fk_contract_signature_user FOREIGN KEY (signer_id) REFERENCES users(id),
  INDEX idx_contract_signature_history (rental_id,signed_at)
);

CREATE TABLE IF NOT EXISTS mobile_access_tokens (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  revoked_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mobile_access_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_mobile_access_tokens_user_expiry(user_id, expires_at),
  INDEX idx_mobile_access_tokens_expiry(expires_at)
);

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  recipient_id BIGINT NOT NULL,
  category VARCHAR(32) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message VARCHAR(500) NOT NULL,
  target_page VARCHAR(40) NOT NULL DEFAULT 'overview',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at TIMESTAMP NULL,
  CONSTRAINT fk_notification_recipient FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_notifications_recipient_read (recipient_id,read_at,id)
);

CREATE TABLE IF NOT EXISTS room_reviews (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  room_id BIGINT NOT NULL,
  actor_id BIGINT NULL,
  action VARCHAR(16) NOT NULL,
  reason VARCHAR(1000) NOT NULL DEFAULT '',
  submission_version INT NOT NULL,
  snapshot JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_review_action CHECK (action IN ('submitted','approved','rejected','hidden')),
  CONSTRAINT fk_review_room FOREIGN KEY (room_id) REFERENCES rooms(id),
  CONSTRAINT fk_review_actor FOREIGN KEY (actor_id) REFERENCES users(id),
  INDEX idx_review_history (room_id,id)
);

-- Mật khẩu băm BCrypt cost 12 cho mật khẩu demo TroVui!2026Local.
INSERT IGNORE INTO users (id,name,email,password_hash,role,phone,hometown) VALUES
(1,'Nguyễn Văn Hoàng','owner@trovui.local','$2a$12$/4rjv.Li0OQBsMrOnQw0K.qHE96ChkBwr25M9Fo4YVor1ZyWh2wgS','landlord','',''),
(2,'Nguyễn Minh Anh','minh.anh@trovui.local','$2a$12$/4rjv.Li0OQBsMrOnQw0K.qHE96ChkBwr25M9Fo4YVor1ZyWh2wgS','tenant','',''),
(3,'Trần Hoàng Nam','hoang.nam@trovui.local','$2a$12$/4rjv.Li0OQBsMrOnQw0K.qHE96ChkBwr25M9Fo4YVor1ZyWh2wgS','tenant','',''),
(4,'Chủ nhà Minh Hòa','other.owner@trovui.local','$2a$12$/4rjv.Li0OQBsMrOnQw0K.qHE96ChkBwr25M9Fo4YVor1ZyWh2wgS','landlord','',''),
(5,'Quản trị Trọ Vui','admin@trovui.local','$2a$12$/4rjv.Li0OQBsMrOnQw0K.qHE96ChkBwr25M9Fo4YVor1ZyWh2wgS','admin','','');

INSERT IGNORE INTO rooms
(id,owner_id,code,title,address,district,price,area,type,image,tag,status,review_status,description) VALUES
(1,4,'P001','Studio ngập nắng, đầy đủ tiện nghi','128 Nguyễn Gia Trí, Phường 25','Bình Thạnh',4200000,28,'Studio','https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=85','Nổi bật','available','pending','Một góc nhỏ yên tĩnh giữa thành phố. Căn studio có cửa sổ lớn đón ánh sáng tự nhiên, bếp riêng và nội thất sẵn sàng để bạn dọn vào. Giờ giấc tự do, khóa vân tay, khu dân cư an ninh.'),
(2,1,'P001','Phòng có ban công, gần làng Đại học','42 Đường số 8, Phường Linh Trung','Thủ Đức',2800000,22,'Phòng trọ','https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=85','Giá tốt','available','pending','Phòng thoáng mát có ban công riêng, khu bếp và gác lửng rộng. Thuận tiện di chuyển đến các trường đại học, siêu thị và trạm xe buýt. Phù hợp sinh viên hoặc người đi làm.'),
(3,4,'P002','Căn hộ mini phong cách tối giản','76 Lê Văn Sỹ, Phường 13','Phú Nhuận',5500000,35,'Căn hộ mini','https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=900&q=85','Mới đăng','available','approved','Không gian sống tối giản với phòng ngủ riêng, bếp đầy đủ và ban công đón gió. Nằm trong hẻm rộng yên tĩnh, gần các quán cà phê và cửa hàng tiện lợi.'),
(4,1,'P002','Gác nhỏ ấm cúng, tự do giờ giấc','215 Điện Biên Phủ, Phường 15','Bình Thạnh',3200000,25,'Phòng trọ','https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=900&q=85',NULL,'available','pending','Phòng có gác cao, không gian sinh hoạt rộng và nhà vệ sinh riêng. Tòa nhà có camera an ninh, chỗ để xe và khu giặt chung. Không chung chủ, giờ giấc tự do.'),
(5,4,'P003','Studio xanh giữa lòng thành phố','19 Trần Huy Liệu, Phường 8','Phú Nhuận',4800000,30,'Studio','https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=900&q=85','Nổi bật','available','approved','Studio mới với ban công nhiều cây xanh và ánh sáng tự nhiên. Thiết kế gọn gàng, đầy đủ nội thất, thích hợp với người yêu sự yên tĩnh và tiện nghi.'),
(6,1,'P003','Phòng xinh dành cho người đi làm','58 Quang Trung, Phường 10','Gò Vấp',2500000,20,'Phòng trọ','https://images.unsplash.com/photo-1560185007-cde436f6a4d0?auto=format&fit=crop&w=900&q=85','Giá tốt','available','approved','Phòng sáng sủa, sạch sẽ, có gác và bếp riêng. Gần chợ, siêu thị, công viên. Khu trọ thân thiện với hệ thống ra vào bằng thẻ từ.'),
(7,1,'P004','Phòng 201 · Nhà An Nhiên','42 Đường số 8, Phường Linh Trung','Thủ Đức',3000000,26,'Phòng trọ','https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=85',NULL,'occupied','pending','Phòng đang được Nguyễn Minh Anh thuê. Không gian có gác lửng, khu bếp và cửa sổ thoáng mát.'),
(8,1,'P005','Phòng 202 · Nhà An Nhiên','42 Đường số 8, Phường Linh Trung','Thủ Đức',3500000,28,'Studio','https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=85',NULL,'occupied','pending','Studio đầy đủ nội thất, đang được Trần Hoàng Nam thuê.'),
(9,1,'P006','Phòng 301 · Nhà An Nhiên','42 Đường số 8, Phường Linh Trung','Thủ Đức',3200000,25,'Phòng trọ','https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=900&q=85',NULL,'maintenance','pending','Phòng đang sửa chữa và vệ sinh để chuẩn bị đón người thuê mới.');

INSERT IGNORE INTO room_amenities (room_id,amenity) VALUES
(1,'Nội thất'),(1,'Máy lạnh'),(1,'Chỗ để xe'),
(2,'Ban công'),(2,'Gác lửng'),(2,'Chỗ để xe'),
(3,'Nội thất'),(3,'Máy lạnh'),(3,'Ban công'),
(4,'Gác lửng'),(4,'Máy lạnh'),(4,'Chỗ để xe'),
(5,'Nội thất'),(5,'Ban công'),(5,'Máy lạnh'),
(6,'Gác lửng'),(6,'Chỗ để xe'),
(7,'Máy lạnh'),(7,'Gác lửng'),(7,'Chỗ để xe'),
(8,'Nội thất'),(8,'Máy lạnh'),
(9,'Ban công'),(9,'Gác lửng');

INSERT IGNORE INTO rentals
(id,room_id,tenant_id,start_date,end_date,deposit,rent,electricity_rate,water_rate,service,status) VALUES
(1,7,2,'2026-06-01','2027-05-31',3000000,3000000,3500,15000,150000,'active'),
(2,8,3,'2026-08-01','2027-07-31',3500000,3500000,3500,15000,150000,'active');

INSERT IGNORE INTO invoices
(id,rental_id,month,rent,service,electricity_previous,electricity_current,electricity_rate,water_previous,water_current,water_rate,total,status,paid_at) VALUES
('HD-202610-1',1,'2026-10',3000000,150000,1240,1312,3500,85,90,15000,3477000,'unpaid',NULL),
('HD-202610-2',2,'2026-10',3500000,150000,920,1005,3500,50,56,15000,4037500,'paid',CURRENT_TIMESTAMP),
('HD-202609-1',1,'2026-09',3000000,150000,1172,1240,3500,80,85,15000,3463000,'paid',CURRENT_TIMESTAMP);

-- Mô phỏng ba tin local vượt qua kiểm tra tự động; các tin dùng lại ảnh
-- giữ trạng thái pending để admin xem lại.
UPDATE rooms
SET review_note='Hệ thống tự động duyệt: tin vượt qua tất cả quy tắc kiểm tra, không có dấu hiệu cần quản trị viên xem lại.',
    reviewed_at=CURRENT_TIMESTAMP
WHERE id IN (3,5,6) AND review_status='approved';

INSERT INTO room_reviews (room_id,actor_id,action,reason,submission_version,snapshot)
SELECT r.id,NULL,'approved',
       'Hệ thống tự động duyệt: tin vượt qua tất cả quy tắc kiểm tra, không có dấu hiệu cần quản trị viên xem lại.',
       r.submission_version,
       CASE r.id
         WHEN 3 THEN JSON_OBJECT('id',r.id,'title',r.title,'address',r.address,'district',r.district,'price',r.price,'area',r.area,'type',r.type,'image',r.image,'description',r.description,'tag',r.tag,'status',r.status,'submission_version',r.submission_version,'amenities',JSON_ARRAY('Nội thất','Máy lạnh','Ban công'))
         WHEN 5 THEN JSON_OBJECT('id',r.id,'title',r.title,'address',r.address,'district',r.district,'price',r.price,'area',r.area,'type',r.type,'image',r.image,'description',r.description,'tag',r.tag,'status',r.status,'submission_version',r.submission_version,'amenities',JSON_ARRAY('Nội thất','Ban công','Máy lạnh'))
         WHEN 6 THEN JSON_OBJECT('id',r.id,'title',r.title,'address',r.address,'district',r.district,'price',r.price,'area',r.area,'type',r.type,'image',r.image,'description',r.description,'tag',r.tag,'status',r.status,'submission_version',r.submission_version,'amenities',JSON_ARRAY('Gác lửng','Chỗ để xe'))
       END
FROM rooms r
WHERE r.id IN (3,5,6) AND r.review_status='approved'
  AND NOT EXISTS (
    SELECT 1 FROM room_reviews rr WHERE rr.room_id=r.id AND rr.action='approved'
  );

-- appointments, favorites, support_tickets, chat_messages, payment_events,
-- notifications, rental_contracts, and rental_contract_signatures are empty in the local demo seed.

SELECT 'users' AS table_name, COUNT(*) AS sample_rows FROM users
UNION ALL SELECT 'rooms', COUNT(*) FROM rooms
UNION ALL SELECT 'room_amenities', COUNT(*) FROM room_amenities
UNION ALL SELECT 'rentals', COUNT(*) FROM rentals
UNION ALL SELECT 'invoices', COUNT(*) FROM invoices
UNION ALL SELECT 'room_reviews', COUNT(*) FROM room_reviews
UNION ALL SELECT 'rental_contracts', COUNT(*) FROM rental_contracts
UNION ALL SELECT 'rental_contract_signatures', COUNT(*) FROM rental_contract_signatures
UNION ALL SELECT 'notifications', COUNT(*) FROM notifications
UNION ALL SELECT 'mobile_access_tokens', COUNT(*) FROM mobile_access_tokens;

CREATE TABLE IF NOT EXISTS push_tokens (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  expo_push_token VARCHAR(255) NOT NULL UNIQUE,
  platform VARCHAR(16) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_push_token_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_push_token_user(user_id)
);

CREATE TABLE IF NOT EXISTS admin_action_logs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  actor_id BIGINT NOT NULL,
  target_user_id BIGINT NOT NULL,
  action VARCHAR(32) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_admin_action_actor FOREIGN KEY (actor_id) REFERENCES users(id),
  CONSTRAINT fk_admin_action_target FOREIGN KEY (target_user_id) REFERENCES users(id),
  INDEX idx_admin_action_target(target_user_id, id)
);
