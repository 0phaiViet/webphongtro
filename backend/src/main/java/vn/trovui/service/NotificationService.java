package vn.trovui.service;

import java.util.List;
import org.springframework.stereotype.Service;
import vn.trovui.common.Database;

@Service
public class NotificationService {

  private final Database db;
  private final ExpoPushService push;

  NotificationService(Database db, ExpoPushService push) {
    this.db = db;
    this.push = push;
  }

  public void user(long recipientId, String category, String title, String message, String targetPage) {
    db.jdbc.update(
      "INSERT INTO notifications(recipient_id,category,title,message,target_page) VALUES(?,?,?,?,?)",
      recipientId,
      category,
      title,
      message,
      targetPage
    );
    push.send(recipientId, category, title, message, targetPage);
  }

  public void role(String role, String category, String title, String message, String targetPage) {
    List<Long> recipients = db.jdbc.queryForList(
      "SELECT id FROM users WHERE role=?",
      Long.class,
      role
    );
    for (long recipientId : recipients) user(recipientId, category, title, message, targetPage);
  }
}
