package vn.trovui.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;
import vn.trovui.common.ApiException;

@RestController
@RequestMapping("/api/push-tokens")
public class PushTokenController {

  private final Database db;

  PushTokenController(Database db) {
    this.db = db;
  }

  @PutMapping
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void register(@Valid @RequestBody Requests.PushTokenInput input, Authentication auth) {
    long userId = db.actor(auth).id();
    Integer tokenCount = db.jdbc.queryForObject("SELECT COUNT(*) FROM push_tokens WHERE user_id=?", Integer.class, userId);
    Integer existingToken = db.jdbc.queryForObject("SELECT COUNT(*) FROM push_tokens WHERE expo_push_token=?", Integer.class, input.token());
    if ((existingToken == null || existingToken == 0) && tokenCount != null && tokenCount >= 10) {
      throw ApiException.bad("Mỗi tài khoản có thể đăng ký tối đa 10 thiết bị nhận thông báo.");
    }
    db.jdbc.update(
      "INSERT INTO push_tokens(user_id,expo_push_token,platform) VALUES(?,?,?) " +
        "ON DUPLICATE KEY UPDATE user_id=VALUES(user_id),platform=VALUES(platform),updated_at=CURRENT_TIMESTAMP",
      userId,
      input.token(),
      input.platform()
    );
  }

  @DeleteMapping
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void unregister(@Valid @RequestBody Requests.PushTokenInput input, Authentication auth) {
    db.jdbc.update(
      "DELETE FROM push_tokens WHERE user_id=? AND expo_push_token=?",
      db.actor(auth).id(),
      input.token()
    );
  }
}
