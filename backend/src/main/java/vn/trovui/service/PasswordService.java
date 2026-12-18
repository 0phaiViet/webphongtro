package vn.trovui.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.trovui.common.ApiException;
import vn.trovui.common.Database;
import vn.trovui.common.Database.Actor;

@Service
public class PasswordService {

  private static final SecureRandom RANDOM = new SecureRandom();
  private final Database db;
  private final PasswordEncoder encoder;
  private final JavaMailSender mail;
  private final boolean mailEnabled;
  private final String mailFrom;

  PasswordService(
    Database db,
    PasswordEncoder encoder,
    JavaMailSender mail,
    @Value("${app.mail.enabled:false}") boolean mailEnabled,
    @Value("${app.mail.from:}") String mailFrom
  ) {
    this.db = db;
    this.encoder = encoder;
    this.mail = mail;
    this.mailEnabled = mailEnabled;
    this.mailFrom = mailFrom;
  }

  @Transactional
  public void requestReset(String email) {
    if (!mailEnabled || mailFrom.isBlank()) throw new ApiException(
      HttpStatus.SERVICE_UNAVAILABLE,
      "Chức năng đặt lại mật khẩu chưa được cấu hình gửi email."
    );
    var users = db.rows(
      "SELECT id,email,name FROM users WHERE email=?",
      email.toLowerCase(Locale.ROOT).trim()
    );
    if (users.isEmpty()) return;
    Map<String, Object> user = users.getFirst();
    long userId = Database.number(user, "id");
    Integer recentRequests = db.jdbc.queryForObject(
      "SELECT COUNT(*) FROM password_reset_tokens WHERE user_id=? AND created_at > CURRENT_TIMESTAMP - INTERVAL 1 HOUR",
      Integer.class,
      userId
    );
    if (recentRequests != null && recentRequests >= 3) return;

    String code;
    String codeHash;
    do {
      code = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
      codeHash = hash(userId + ":" + code);
    } while (db.jdbc.queryForObject(
      "SELECT COUNT(*) FROM password_reset_tokens WHERE token_hash=?",
      Integer.class,
      codeHash
    ) > 0);
    db.jdbc.update(
      "INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES(?,?,?)",
      userId,
      codeHash,
      java.sql.Timestamp.from(Instant.now().plusSeconds(10 * 60))
    );

    var message = new SimpleMailMessage();
    message.setFrom(mailFrom);
    message.setTo(Objects.toString(user.get("email")));
    message.setSubject("Mã xác nhận đặt lại mật khẩu Trọ Vui");
    message.setText(
      "Xin chào " + Objects.toString(user.get("name"), "" ) + ",\n\n" +
      "Mã xác nhận đặt lại mật khẩu Trọ Vui của bạn là:\n\n" +
      code + "\n\n" +
      "Mã có hiệu lực trong 10 phút và chỉ sử dụng được một lần. " +
      "Nếu bạn không yêu cầu thao tác này, hãy bỏ qua email."
    );
    mail.send(message);
  }

  @Transactional
  public void verifyResetCode(String email, String code) {
    String normalizedEmail = email.toLowerCase(Locale.ROOT).trim();
    var users = db.rows("SELECT id FROM users WHERE email=?", normalizedEmail);
    if (users.isEmpty()) throw ApiException.bad("Mã xác nhận không đúng hoặc đã hết hạn.");
    long expectedUserId = Database.number(users.getFirst(), "id");
    String codeHash = hash(expectedUserId + ":" + code);
    var tokens = db.rows(
      "SELECT id FROM password_reset_tokens WHERE user_id=? AND token_hash=? AND used_at IS NULL AND expires_at>CURRENT_TIMESTAMP FOR UPDATE",
      expectedUserId,
      codeHash
    );
    if (tokens.isEmpty()) throw ApiException.bad("Mã xác nhận không đúng hoặc đã hết hạn.");
    long tokenId = Database.number(tokens.getFirst(), "id");
    db.jdbc.update("UPDATE password_reset_tokens SET verified_at=CURRENT_TIMESTAMP WHERE id=?", tokenId);
  }

  @Transactional
  public void reset(String email, String code, String newPassword) {
    validatePasswordBytes(newPassword);
    String normalizedEmail = email.toLowerCase(Locale.ROOT).trim();
    var users = db.rows("SELECT id FROM users WHERE email=?", normalizedEmail);
    if (users.isEmpty()) throw ApiException.bad("Mã xác nhận chưa được xác thực hoặc đã hết hạn.");
    long expectedUserId = Database.number(users.getFirst(), "id");
    String codeHash = hash(expectedUserId + ":" + code);
    var tokens = db.rows(
      "SELECT id FROM password_reset_tokens WHERE user_id=? AND token_hash=? AND used_at IS NULL AND verified_at IS NOT NULL AND expires_at>CURRENT_TIMESTAMP FOR UPDATE",
      expectedUserId,
      codeHash
    );
    if (tokens.isEmpty()) throw ApiException.bad("Mã xác nhận chưa được xác thực hoặc đã hết hạn.");
    long userId = expectedUserId;
    db.jdbc.update("UPDATE users SET password_hash=? WHERE id=?", encoder.encode(newPassword), userId);
    db.jdbc.update(
      "UPDATE mobile_access_tokens SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL",
      userId
    );
    db.jdbc.update(
      "UPDATE password_reset_tokens SET used_at=CURRENT_TIMESTAMP WHERE user_id=? AND used_at IS NULL",
      userId
    );
  }

  @Transactional
  public void change(Actor actor, String currentPassword, String newPassword) {
    validatePasswordBytes(newPassword);
    if (encoder.matches(newPassword, passwordHash(actor.id()))) throw ApiException.bad(
      "Mật khẩu mới phải khác mật khẩu hiện tại."
    );
    if (!encoder.matches(currentPassword, passwordHash(actor.id()))) throw ApiException.bad(
      "Mật khẩu hiện tại không chính xác."
    );
    db.jdbc.update("UPDATE users SET password_hash=? WHERE id=?", encoder.encode(newPassword), actor.id());
    db.jdbc.update(
      "UPDATE mobile_access_tokens SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL",
      actor.id()
    );
    db.jdbc.update(
      "UPDATE password_reset_tokens SET used_at=CURRENT_TIMESTAMP WHERE user_id=? AND used_at IS NULL",
      actor.id()
    );
  }

  private String passwordHash(long userId) {
    return db.jdbc.queryForObject("SELECT password_hash FROM users WHERE id=?", String.class, userId);
  }

  private void validatePasswordBytes(String password) {
    if (password.getBytes(StandardCharsets.UTF_8).length > 72) throw ApiException.bad(
      "Mật khẩu không được vượt quá 72 byte UTF-8."
    );
  }

  private String hash(String token) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
    } catch (java.security.NoSuchAlgorithmException e) {
      throw new IllegalStateException("SHA-256 is unavailable", e);
    }
  }
}
