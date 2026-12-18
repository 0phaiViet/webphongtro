package vn.trovui.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.User;
import org.springframework.stereotype.Service;

@Service
public class MobileTokenService {

  private static final long TOKEN_LIFETIME_SECONDS = 30L * 24 * 60 * 60;
  private final JdbcTemplate jdbc;
  private final SecureRandom random = new SecureRandom();

  public MobileTokenService(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public IssuedToken issue(Authentication auth) {
    String token = newToken();
    Instant expiresAt = Instant.now().plusSeconds(TOKEN_LIFETIME_SECONDS);
    long userId = jdbc.queryForObject("SELECT id FROM users WHERE email=?", Long.class, auth.getName());
    jdbc.update(
      "INSERT INTO mobile_access_tokens(user_id,token_hash,expires_at) VALUES(?,?,?)",
      userId,
      hash(token),
      Timestamp.from(expiresAt)
    );
    return new IssuedToken(token, expiresAt);
  }

  public Authentication authenticate(String token) {
    if (token == null || token.isBlank() || token.length() > 128) return null;
    var matches = jdbc.query(
      "SELECT u.email,u.role FROM mobile_access_tokens t JOIN users u ON u.id=t.user_id " +
        "WHERE t.token_hash=? AND t.revoked_at IS NULL AND t.expires_at>CURRENT_TIMESTAMP AND u.account_status='active'",
      (rs, row) -> Map.of("email", rs.getString("email"), "role", rs.getString("role")),
      hash(token)
    );
    if (matches.isEmpty()) return null;
    var user = matches.get(0);
    String email = (String) user.get("email");
    String role = ((String) user.get("role")).toUpperCase(java.util.Locale.ROOT);
    var principal = User.withUsername(email).password("").authorities("ROLE_" + role).build();
    return UsernamePasswordAuthenticationToken.authenticated(
      principal,
      null,
      principal.getAuthorities()
    );
  }

  public void revoke(String token) {
    if (token == null || token.isBlank() || token.length() > 128) return;
    jdbc.update(
      "UPDATE mobile_access_tokens SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash=? AND revoked_at IS NULL",
      hash(token)
    );
  }

  private String newToken() {
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  private String hash(String token) {
    try {
      return HexFormat.of().formatHex(
        MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8))
      );
    } catch (Exception ex) {
      throw new IllegalStateException("Unable to hash access token", ex);
    }
  }

  public record IssuedToken(String accessToken, Instant expiresAt) {}
}
