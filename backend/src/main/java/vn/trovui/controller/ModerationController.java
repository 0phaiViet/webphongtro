package vn.trovui.controller;

import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;
import vn.trovui.service.ModerationService;
import vn.trovui.service.AdminUserService;

@RestController
@RequestMapping("/api")
public class ModerationController {

  private final Database db;
  private final ModerationService moderation;
  private final AdminUserService users;

  ModerationController(Database db, ModerationService moderation, AdminUserService users) {
    this.db = db;
    this.moderation = moderation;
    this.users = users;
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

  @GetMapping("/admin/users")
  Object users(
    Authentication auth,
    @RequestParam(defaultValue = "") String query,
    @RequestParam(defaultValue = "all") String role,
    @RequestParam(defaultValue = "all") String status,
    @RequestParam(defaultValue = "1") int page,
    @RequestParam(defaultValue = "20") int size
  ) {
    return users.list(db.actor(auth), query, role, status, page, size);
  }

  @GetMapping("/admin/users/{id}")
  Object userDetail(@PathVariable long id, Authentication auth) {
    return users.userDetail(id, db.actor(auth));
  }

  @PatchMapping("/admin/users/{id}/status")
  Object userStatus(@PathVariable long id, @Valid @RequestBody Requests.AdminUserStatusInput input, Authentication auth) {
    return users.changeStatus(id, input, db.actor(auth));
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
