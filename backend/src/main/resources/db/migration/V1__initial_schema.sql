CREATE TABLE users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role VARCHAR(16) NOT NULL CHECK (role IN ('tenant','landlord')),
  phone VARCHAR(20) NOT NULL DEFAULT '',
  bank_bin VARCHAR(6), bank_account VARCHAR(32), bank_name VARCHAR(100),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE rooms (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  owner_id BIGINT NOT NULL,
  title VARCHAR(100) NOT NULL, address VARCHAR(200) NOT NULL, district VARCHAR(80) NOT NULL,
  price BIGINT NOT NULL CHECK (price >= 100000 AND price <= 100000000),
  area INT NOT NULL CHECK (area >= 5 AND area <= 500),
  type VARCHAR(40) NOT NULL, image VARCHAR(1000) NOT NULL,
  description TEXT NOT NULL, tag VARCHAR(30),
  status VARCHAR(20) NOT NULL DEFAULT 'available' CHECK (status IN ('available','occupied','maintenance')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id) REFERENCES users(id), INDEX idx_room_search(status,district,price), INDEX idx_room_owner(owner_id)
);
CREATE TABLE room_amenities (
  room_id BIGINT NOT NULL, amenity VARCHAR(40) NOT NULL,
  PRIMARY KEY (room_id,amenity), FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);
CREATE TABLE rentals (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, room_id BIGINT NOT NULL, tenant_id BIGINT NOT NULL,
  start_date DATE NOT NULL, end_date DATE NOT NULL, deposit BIGINT NOT NULL CHECK (deposit >= 0),
  rent BIGINT NOT NULL CHECK (rent >= 100000), electricity_rate BIGINT NOT NULL CHECK (electricity_rate >= 0),
  water_rate BIGINT NOT NULL CHECK (water_rate >= 0), service BIGINT NOT NULL CHECK (service >= 0),
  status VARCHAR(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended')),
  active_room BIGINT GENERATED ALWAYS AS (CASE WHEN status='active' THEN room_id ELSE NULL END) STORED,
  UNIQUE KEY uq_active_room(active_room),
  FOREIGN KEY (room_id) REFERENCES rooms(id), FOREIGN KEY (tenant_id) REFERENCES users(id),
  CHECK (end_date >= start_date), INDEX idx_rental_tenant(tenant_id,status)
);
CREATE TABLE invoices (
  id VARCHAR(60) PRIMARY KEY, rental_id BIGINT NOT NULL, month CHAR(7) NOT NULL,
  rent BIGINT NOT NULL CHECK (rent >= 0), service BIGINT NOT NULL CHECK (service >= 0),
  electricity_previous INT NOT NULL CHECK (electricity_previous >= 0), electricity_current INT NOT NULL,
  electricity_rate BIGINT NOT NULL CHECK (electricity_rate >= 0),
  water_previous INT NOT NULL CHECK (water_previous >= 0), water_current INT NOT NULL,
  water_rate BIGINT NOT NULL CHECK (water_rate >= 0), total BIGINT NOT NULL CHECK (total >= 0),
  status VARCHAR(16) NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','paid')),
  paid_at TIMESTAMP NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (rental_id) REFERENCES rentals(id), UNIQUE KEY uq_invoice_period(rental_id,month),
  CHECK (electricity_current >= electricity_previous), CHECK (water_current >= water_previous)
);
CREATE TABLE favorites (
  user_id BIGINT NOT NULL, room_id BIGINT NOT NULL,
  PRIMARY KEY(user_id,room_id), FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(room_id) REFERENCES rooms(id) ON DELETE CASCADE
);
CREATE TABLE appointments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, room_id BIGINT NOT NULL, tenant_id BIGINT NOT NULL,
  name VARCHAR(100) NOT NULL, phone VARCHAR(20) NOT NULL, visit_date DATE NOT NULL, visit_time VARCHAR(5) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(room_id) REFERENCES rooms(id), FOREIGN KEY(tenant_id) REFERENCES users(id),
  UNIQUE KEY uq_appointment(tenant_id,room_id,visit_date,visit_time)
);
CREATE TABLE support_tickets (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, rental_id BIGINT NOT NULL,
  title VARCHAR(100) NOT NULL, content TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(rental_id) REFERENCES rentals(id)
);
CREATE TABLE chat_messages (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, user_id BIGINT NOT NULL,
  role VARCHAR(16) NOT NULL CHECK(role IN ('user','assistant')), content TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES users(id),
  INDEX idx_chat_user(user_id,id)
);
CREATE TABLE payment_events (
  id BIGINT PRIMARY KEY AUTO_INCREMENT, invoice_id VARCHAR(60) NOT NULL,
  recorded_by BIGINT NOT NULL, method VARCHAR(30) NOT NULL, note VARCHAR(200) NOT NULL,
  amount BIGINT NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(invoice_id) REFERENCES invoices(id), FOREIGN KEY(recorded_by) REFERENCES users(id)
);
