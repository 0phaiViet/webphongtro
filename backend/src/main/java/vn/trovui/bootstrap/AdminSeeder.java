package vn.trovui.bootstrap;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.trovui.common.Database;

@Component
@Order(20)
public class AdminSeeder implements CommandLineRunner {

  private final Database db;
  private final PasswordEncoder encoder;
  private final boolean enabled;
  private final String email;
  private final String password;

  AdminSeeder(
    Database db,
    PasswordEncoder encoder,
    @Value("${app.seed-demo:false}") boolean demo,
    @Value("${app.bootstrap-admin:false}") boolean bootstrap,
    @Value("${app.admin-email}") String email,
    @Value("${app.admin-password:}") String password,
    @Value("${app.demo-password:}") String demoPassword
  ) {
    this.db = db;
    this.encoder = encoder;
    this.enabled = demo || bootstrap;
    this.email = email.trim().toLowerCase(Locale.ROOT);
    this.password = password.isBlank() && demo ? demoPassword : password;
  }

  @Override
  @Transactional
  public void run(String... args) {
    if (!enabled) return;
    var existing = db.rows("SELECT role FROM users WHERE email=?", email);
    if (!existing.isEmpty()) {
      if (!"admin".equals(existing.getFirst().get("role"))) throw new IllegalStateException(
        "ADMIN_EMAIL đã thuộc tài khoản khác. Không tự nâng quyền tài khoản hiện có."
      );
      return;
    }
    if (
      !email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+") ||
      password.length() < 10 ||
      password.getBytes(StandardCharsets.UTF_8).length > 72
    ) throw new IllegalStateException(
      "Cần ADMIN_EMAIL hợp lệ và ADMIN_PASSWORD dài 10–72 byte để tạo quản trị viên."
    );
    db.jdbc.update(
      "INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'admin')",
      "Quản trị Trọ Vui",
      email,
      encoder.encode(password)
    );
  }
}
