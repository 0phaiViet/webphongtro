package vn.trovui.bootstrap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import vn.trovui.common.Database;
import vn.trovui.service.ModerationService;

@Component
@Order(30)
public class AutomaticModerationRunner implements CommandLineRunner {

  private static final Logger log = LoggerFactory.getLogger(AutomaticModerationRunner.class);
  private final Database db;
  private final ModerationService moderation;

  AutomaticModerationRunner(Database db, ModerationService moderation) {
    this.db = db;
    this.moderation = moderation;
  }

  @Override
  public void run(String... args) {
    int approved = 0;
    var pending = db.jdbc.queryForList(
      "SELECT id FROM rooms WHERE review_status='pending' ORDER BY id",
      Long.class
    );
    for (long id : pending) {
      if (moderation.autoReviewPending(id)) approved++;
    }
    log.info(
      "Automatic moderation: {} approved from {} pending listings",
      approved,
      pending.size()
    );
  }
}
