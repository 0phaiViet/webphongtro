package vn.trovui.common;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

@Component
public class Database {

  public final JdbcTemplate jdbc;

  public Database(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  public List<Map<String, Object>> rows(String sql, Object... args) {
    return jdbc.queryForList(sql, args);
  }

  public Map<String, Object> one(String sql, Object... args) {
    return rows(sql, args).stream().findFirst().orElseThrow(ApiException::missing);
  }

  public long insert(String sql, Object... args) {
    var keys = new GeneratedKeyHolder();
    jdbc.update(connection -> {
      PreparedStatement stmt = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
      for (int i = 0; i < args.length; i++) stmt.setObject(i + 1, args[i]);
      return stmt;
    }, keys);
    return Objects.requireNonNull(keys.getKey()).longValue();
  }

  public Actor actor(Authentication auth) {
    if (
      auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())
    ) throw new ApiException(
      org.springframework.http.HttpStatus.UNAUTHORIZED,
      "Vui lòng đăng nhập."
    );
    var user = one("SELECT id,role,name,email,account_status AS accountStatus FROM users WHERE email=?", auth.getName());
    if (!"active".equals(string(user, "accountStatus"))) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, "Tài khoản đã bị tạm khóa.");
    }
    return new Actor(
      number(user, "id"),
      string(user, "role"),
      string(user, "name"),
      string(user, "email")
    );
  }

  public static long number(Map<String, Object> row, String key) {
    return ((Number) row.get(key)).longValue();
  }

  public static String string(Map<String, Object> row, String key) {
    return Objects.toString(row.get(key), "");
  }

  public record Actor(long id, String role, String name, String email) {
    public void admin() {
      if (!role.equals("admin")) throw ApiException.forbidden();
    }

    public void landlord() {
      if (!role.equals("landlord")) throw ApiException.forbidden();
    }

    public void tenant() {
      if (!role.equals("tenant")) throw ApiException.forbidden();
    }
  }
}
