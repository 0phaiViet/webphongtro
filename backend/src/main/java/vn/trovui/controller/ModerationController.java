package vn.trovui.controller;

import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;
import vn.trovui.service.ModerationService;

@RestController
@RequestMapping("/api")
public class ModerationController {

  private final Database db;
  private final ModerationService moderation;

  ModerationController(Database db, ModerationService moderation) {
    this.db = db;
    this.moderation = moderation;
  }

  @GetMapping("/admin/stats")
  Object stats(Authentication auth) {
    return moderation.stats(db.actor(auth));
  }

  @GetMapping("/admin/rooms")
  Object list(
    Authentication auth,
    @RequestParam(defaultValue = "pending") String status,
    @RequestParam(defaultValue = "") String query,
    @RequestParam(defaultValue = "1") int page,
    @RequestParam(defaultValue = "20") int size
  ) {
    return moderation.list(db.actor(auth), status, query, page, size);
  }

  @GetMapping("/admin/rooms/{id}")
  Object detail(@PathVariable long id, Authentication auth) {
    return moderation.detail(id, db.actor(auth));
  }

  @PostMapping("/admin/rooms/{id}/review")
  Object review(
    @PathVariable long id,
    @Valid @RequestBody Requests.ReviewInput input,
    Authentication auth
  ) {
    return moderation.review(id, input, db.actor(auth));
  }

  @GetMapping("/rooms/{id}/review")
  Object ownerReview(@PathVariable long id, Authentication auth) {
    return moderation.ownerReview(id, db.actor(auth));
  }

  @PostMapping("/rooms/{id}/resubmit")
  Object resubmit(@PathVariable long id, Authentication auth) {
    return moderation.resubmit(id, db.actor(auth));
  }
}
