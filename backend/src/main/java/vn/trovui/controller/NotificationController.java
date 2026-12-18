package vn.trovui.controller;

import static vn.trovui.common.Database.number;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.trovui.common.Database;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

  private final Database db;

  NotificationController(Database db) {
    this.db = db;
  }

  @GetMapping
  Object list(Authentication auth) {
    long userId = db.actor(auth).id();
    var items = db.rows(
      "SELECT id,category,title,message,target_page AS targetPage,created_at AS createdAt,read_at AS readAt FROM notifications WHERE recipient_id=? ORDER BY id DESC LIMIT 30",
      userId
    );
    long unread = db.jdbc.queryForObject(
      "SELECT COUNT(*) FROM notifications WHERE recipient_id=? AND read_at IS NULL",
      Long.class,
      userId
    );
    return Map.of("items", items, "unreadCount", unread);
  }

  @PatchMapping("/{id}/read")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void read(@PathVariable long id, Authentication auth) {
    db.jdbc.update(
      "UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND recipient_id=? AND read_at IS NULL",
      id,
      db.actor(auth).id()
    );
  }

  @PatchMapping("/read-all")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void readAll(Authentication auth) {
    db.jdbc.update(
      "UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE recipient_id=? AND read_at IS NULL",
      db.actor(auth).id()
    );
  }
}
