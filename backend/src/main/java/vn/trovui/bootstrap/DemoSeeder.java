package vn.trovui.bootstrap;

import com.fasterxml.jackson.databind.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.trovui.common.Database;
import vn.trovui.service.InvoiceService;

@Component
@Order(10)
public class DemoSeeder implements CommandLineRunner {

  final Database db;
  final PasswordEncoder encoder;
  final ObjectMapper mapper;
  final boolean enabled;
  final String password;

  DemoSeeder(
    Database db,
    PasswordEncoder encoder,
    ObjectMapper mapper,
    @Value("${app.seed-demo:false}") boolean enabled,
    @Value("${app.demo-password:}") String password
  ) {
    this.db = db;
    this.encoder = encoder;
    this.mapper = mapper;
    this.enabled = enabled;
    this.password = password;
  }

  @Override
  @Transactional
  public void run(String... args) throws Exception {
    if (!enabled || db.jdbc.queryForObject("SELECT COUNT(*) FROM users", Integer.class) > 0) return;
    if (password.length() < 10) throw new IllegalStateException(
      "DEMO_PASSWORD phải có ít nhất 10 ký tự khi SEED_DEMO=true."
    );
    String hash = encoder.encode(password);
    db.jdbc.update(
      "INSERT INTO users(id,name,email,password_hash,role) VALUES(1,'Nguyễn Văn Hoàng','owner@trovui.local',?,'landlord'),(2,'Nguyễn Minh Anh','minh.anh@trovui.local',?,'tenant'),(3,'Trần Hoàng Nam','hoang.nam@trovui.local',?,'tenant'),(4,'Chủ nhà Minh Hòa','other.owner@trovui.local',?,'landlord')",
      hash,
      hash,
      hash,
      hash
    );
    JsonNode data = mapper.readTree(new ClassPathResource("demo-rooms.json").getInputStream());
    for (JsonNode room : data) {
      long id = room.get("id").asLong();
      long ownerId = room.get("ownerManaged").asBoolean() ? 1 : 4;
      long nextCode = db.jdbc.queryForObject(
        "SELECT COALESCE(MAX(CAST(SUBSTRING(code,2) AS UNSIGNED)),0)+1 FROM rooms WHERE owner_id=?",
        Long.class,
        ownerId
      );
      db.jdbc.update(
        "INSERT INTO rooms(id,owner_id,code,title,address,district,price,area,type,image,tag,status,description) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
        id,
        ownerId,
        String.format(java.util.Locale.ROOT, "P%03d", nextCode),
        room.get("title").asText(),
        room.get("address").asText(),
        room.get("district").asText(),
        room.get("price").asLong(),
        room.get("area").asInt(),
        room.get("type").asText(),
        room.get("image").asText(),
        room.has("tag") ? room.get("tag").asText() : null,
        room.get("status").asText(),
        room.get("description").asText()
      );
      for (JsonNode amenity : room.get("amenities"))
        db.jdbc.update(
          "INSERT INTO room_amenities(room_id,amenity) VALUES(?,?)",
          id,
          amenity.asText()
        );
    }
    db.jdbc.update(
      "INSERT INTO rentals(id,room_id,tenant_id,start_date,end_date,deposit,rent,electricity_rate,water_rate,service) VALUES(1,7,2,'2026-06-01','2027-05-31',3000000,3000000,3500,15000,150000),(2,8,3,'2026-08-01','2027-07-31',3500000,3500000,3500,15000,150000)"
    );
    bill("HD-202610-1", 1, "2026-10", 3000000, 1240, 1312, 85, 90, "unpaid");
    bill("HD-202610-2", 2, "2026-10", 3500000, 920, 1005, 50, 56, "paid");
    bill("HD-202609-1", 1, "2026-09", 3000000, 1172, 1240, 80, 85, "paid");
  }

  private void bill(
    String id,
    long rental,
    String month,
    long rent,
    int previous,
    int current,
    int waterPrevious,
    int waterCurrent,
    String status
  ) {
    long total = InvoiceService.calculate(
      rent,
      150000,
      previous,
      current,
      3500,
      waterPrevious,
      waterCurrent,
      15000
    );
    db.jdbc.update(
      "INSERT INTO invoices(id,rental_id,month,rent,service,electricity_previous,electricity_current,electricity_rate,water_previous,water_current,water_rate,total,status,paid_at) VALUES(?,?,?,?,150000,?,?,3500,?,?,15000,?,?,CASE WHEN ?='paid' THEN CURRENT_TIMESTAMP ELSE NULL END)",
      id,
      rental,
      month,
      rent,
      previous,
      current,
      waterPrevious,
      waterCurrent,
      total,
      status,
      status
    );
  }
}
