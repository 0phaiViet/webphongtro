package vn.trovui;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import vn.trovui.common.Database;
import vn.trovui.service.ModerationService;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ModerationIntegrationTest {

  @Autowired
  MockMvc mvc;

  @Autowired
  Database db;

  @Autowired
  ObjectMapper mapper;

  @Autowired
  ModerationService moderation;

  Map<String, Object> input() {
    var value = new LinkedHashMap<String, Object>();
    value.put("title", "Studio kiểm thử quy trình duyệt tin");
    value.put("address", "12 Đường kiểm thử");
    value.put("district", "Thủ Đức");
    value.put("price", 3000000);
    value.put("area", 25);
    value.put("type", "Studio");
    value.put("amenities", List.of("Máy lạnh", "Ban công"));
    value.put("image", "https://example.com/moderation-test.jpg");
    value.put("status", "available");
    value.put(
      "description",
      "Phòng kiểm thử có cửa sổ lớn, bếp riêng, nhà vệ sinh riêng và chỗ để xe, với thông tin được chủ trọ cung cấp để kiểm duyệt."
    );
    return value;
  }

  long create(Map<String, Object> body) throws Exception {
    return create(body, "pending");
  }

  Map<String, Object> pendingInput() {
    var body = input();
    body.put("description", "Cần bổ sung mô tả.");
    return body;
  }

  long create(Map<String, Object> body, String expectedStatus) throws Exception {
    var result = mvc
      .perform(
        post("/api/rooms")
          .with(user("owner@trovui.local").roles("LANDLORD"))
          .with(csrf())
          .contentType("application/json")
          .content(mapper.writeValueAsString(body))
      )
      .andExpect(status().isCreated())
      .andExpect(jsonPath("$.reviewStatus").value(expectedStatus))
      .andReturn();
    return mapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
  }

  org.springframework.test.web.servlet.ResultActions review(
    long id,
    String action,
    String reason,
    int version
  ) throws Exception {
    return mvc.perform(
      post("/api/admin/rooms/" + id + "/review")
        .with(user("admin@trovui.local").roles("ADMIN"))
        .with(csrf())
        .contentType("application/json")
        .content(
          mapper.writeValueAsString(Map.of("action", action, "reason", reason, "version", version))
        )
    );
  }

  @Test
  void publicRegistrationCannotCreateAdmin() throws Exception {
    mvc
      .perform(
        post("/api/auth/register")
          .with(csrf())
          .contentType("application/json")
          .content(
            mapper.writeValueAsString(
              Map.of(
                "name",
                "Fake admin",
                "email",
                "untrusted-admin@trovui.local",
                "password",
                "FakePassword2026!",
                "role",
                "admin"
              )
            )
          )
      )
      .andExpect(status().isBadRequest());
    assertThat(
      db.jdbc.queryForObject(
        "SELECT COUNT(*) FROM users WHERE email='untrusted-admin@trovui.local'",
        Integer.class
      )
    ).isZero();
  }

  @Test
  void tenantAndLandlordCannotAccessAdminRoutes() throws Exception {
    for (String email : List.of("owner@trovui.local", "minh.anh@trovui.local")) {
      mvc
        .perform(
          get("/api/admin/rooms").with(
            user(email).roles(email.startsWith("owner") ? "LANDLORD" : "TENANT")
          )
        )
        .andExpect(status().isForbidden());
      mvc
        .perform(get("/api/admin/stats").with(user(email).roles("TENANT")))
        .andExpect(status().isForbidden());
    }
    mvc.perform(get("/api/admin/stats")).andExpect(status().isUnauthorized());
    // A forged authority still fails the service's database role check.
    mvc
      .perform(get("/api/admin/stats").with(user("owner@trovui.local").roles("ADMIN")))
      .andExpect(status().isForbidden());
  }

  @Test
  void approvalControlsPublicVisibilityAndIsAudited() throws Exception {
    var body = pendingInput();
    body.put("reviewStatus", "approved");
    long id = create(body);
    mvc.perform(get("/api/rooms/" + id)).andExpect(status().isNotFound());
    mvc
      .perform(get("/api/rooms/" + id).with(user("owner@trovui.local").roles("LANDLORD")))
      .andExpect(status().isOk());
    review(id, "approved", "Đã kiểm tra thông tin", 1)
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("approved"))
      .andExpect(jsonPath("$.history[0].actorRole").value("admin"));
    mvc
      .perform(get("/api/rooms/" + id))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewNote").doesNotExist());
    mvc
      .perform(get("/api/rooms").param("query", body.get("title").toString()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$[0].id").value(id));
    review(id, "approved", "Lặp lại", 1).andExpect(status().isConflict());
    assertThat(
      db.jdbc.queryForObject(
        "SELECT COUNT(*) FROM room_reviews WHERE room_id=? AND action='approved'",
        Integer.class,
        id
      )
    ).isEqualTo(1);
  }

  @Test
  void importantEditResetsReviewAndStaleApprovalFails() throws Exception {
    var body = pendingInput();
    long id = create(body);
    review(id, "approved", "", 1).andExpect(status().isOk());
    body.put("price", 3200000);
    mvc
      .perform(
        put("/api/rooms/" + id)
          .with(user("owner@trovui.local").roles("LANDLORD"))
          .with(csrf())
          .contentType("application/json")
          .content(mapper.writeValueAsString(body))
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("pending"))
      .andExpect(jsonPath("$.submissionVersion").value(2));
    mvc.perform(get("/api/rooms/" + id)).andExpect(status().isNotFound());
    review(id, "approved", "Nội dung cũ", 1).andExpect(status().isConflict());
    review(id, "approved", "Đã xem phiên bản mới", 2).andExpect(status().isOk());
    assertThat(
      db.jdbc.queryForObject("SELECT COUNT(*) FROM room_reviews WHERE room_id=?", Integer.class, id)
    ).isEqualTo(4);
  }

  @Test
  void availabilityOnlyUpdateKeepsApproval() throws Exception {
    var body = pendingInput();
    long id = create(body);
    review(id, "approved", "", 1).andExpect(status().isOk());
    body.put("status", "maintenance");
    mvc
      .perform(
        put("/api/rooms/" + id)
          .with(user("owner@trovui.local").roles("LANDLORD"))
          .with(csrf())
          .contentType("application/json")
          .content(mapper.writeValueAsString(body))
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("approved"))
      .andExpect(jsonPath("$.submissionVersion").value(1));
    mvc.perform(get("/api/rooms/" + id)).andExpect(status().isNotFound());
  }

  @Test
  void rejectionRequiresReasonAndOwnerCanResubmit() throws Exception {
    long id = create(pendingInput());
    review(id, "rejected", "   ", 1).andExpect(status().isBadRequest());
    review(id, "rejected", "Cần bổ sung thông tin địa chỉ.", 1).andExpect(status().isOk());
    mvc
      .perform(
        get("/api/rooms/" + id + "/review").with(user("owner@trovui.local").roles("LANDLORD"))
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewNote").value("Cần bổ sung thông tin địa chỉ."));
    mvc
      .perform(
        get("/api/rooms/" + id + "/review").with(user("other.owner@trovui.local").roles("LANDLORD"))
      )
      .andExpect(status().isForbidden());
    mvc
      .perform(
        post("/api/rooms/" + id + "/resubmit")
          .with(user("other.owner@trovui.local").roles("LANDLORD"))
          .with(csrf())
      )
      .andExpect(status().isForbidden());
    mvc
      .perform(
        post("/api/rooms/" + id + "/resubmit")
          .with(user("owner@trovui.local").roles("LANDLORD"))
          .with(csrf())
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("pending"))
      .andExpect(jsonPath("$.submissionVersion").value(2));
    mvc.perform(get("/api/rooms/" + id)).andExpect(status().isNotFound());
  }

  @Test
  void hideRemovesPublicationWithoutChangingLeaseData() throws Exception {
    long id = create(pendingInput());
    long leases = db.jdbc.queryForObject("SELECT COUNT(*) FROM rentals", Long.class);
    long bills = db.jdbc.queryForObject("SELECT COUNT(*) FROM invoices", Long.class);
    review(id, "approved", "", 1).andExpect(status().isOk());
    review(id, "hidden", "", 1).andExpect(status().isBadRequest());
    review(id, "hidden", "Thông tin cần xác minh lại.", 1)
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("hidden"));
    mvc.perform(get("/api/rooms/" + id)).andExpect(status().isNotFound());
    assertThat(db.jdbc.queryForObject("SELECT COUNT(*) FROM rentals", Long.class)).isEqualTo(
      leases
    );
    assertThat(db.jdbc.queryForObject("SELECT COUNT(*) FROM invoices", Long.class)).isEqualTo(
      bills
    );
  }

  @Test
  void automaticChecksFlagDuplicatesWithoutAutoPublishing() throws Exception {
    var body = input();
    body.put("title", "X");
    body.put("description", "Ngắn");
    body.put("price", 100000);
    body.put("area", 500);
    create(body);
    long id = create(body);
    mvc
      .perform(get("/api/admin/rooms/" + id).with(user("admin@trovui.local").roles("ADMIN")))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.checks[?(@.code=='duplicate_listing')]").isNotEmpty())
      .andExpect(jsonPath("$.checks[?(@.code=='unusual_price')]").isNotEmpty())
      .andExpect(jsonPath("$.reviewStatus").value("pending"));
  }

  @Test
  void pendingRoomsCannotAcceptAppointments() throws Exception {
    long id = create(pendingInput());
    String date = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(1).toString();
    String body = mapper.writeValueAsString(
      Map.of(
        "roomId",
        id,
        "name",
        "Người xem",
        "phone",
        "0900000000",
        "date",
        date,
        "time",
        "09:00"
      )
    );
    mvc
      .perform(
        post("/api/appointments")
          .with(user("minh.anh@trovui.local").roles("TENANT"))
          .with(csrf())
          .contentType("application/json")
          .content(body)
      )
      .andExpect(status().isBadRequest());
    review(id, "approved", "", 1).andExpect(status().isOk());
    mvc
      .perform(
        post("/api/appointments")
          .with(user("minh.anh@trovui.local").roles("TENANT"))
          .with(csrf())
          .contentType("application/json")
          .content(body)
      )
      .andExpect(status().isCreated());
  }

  @Test
  void previousTenantStillSeesLeaseRoomWhileListingAwaitsApproval() throws Exception {
    db.jdbc.update("UPDATE rooms SET review_status='pending' WHERE id=7");
    mvc
      .perform(get("/api/rooms/7").with(user("minh.anh@trovui.local").roles("TENANT")))
      .andExpect(status().isOk());
    mvc.perform(get("/api/rooms/7")).andExpect(status().isNotFound());
  }

  @Test
  void cleanListingIsAutomaticallyPublishedAndAuditedAsSystem() throws Exception {
    var body = input();
    body.put("reviewStatus", "rejected");
    body.put("reviewedBy", 1);
    long id = create(body, "approved");
    mvc
      .perform(get("/api/rooms/" + id))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewNote").doesNotExist());
    mvc
      .perform(get("/api/admin/rooms/" + id).with(user("admin@trovui.local").roles("ADMIN")))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.checks").isEmpty())
      .andExpect(jsonPath("$.reviewedBy").isEmpty())
      .andExpect(jsonPath("$.reviewedAt").isNotEmpty())
      .andExpect(jsonPath("$.history[0].action").value("approved"))
      .andExpect(jsonPath("$.history[0].actorRole").value("system"))
      .andExpect(jsonPath("$.history[0].snapshot.title").value(body.get("title")))
      .andExpect(jsonPath("$.history[1].action").value("submitted"))
      .andExpect(jsonPath("$.history[1].actorRole").value("landlord"));
    review(id, "approved", "Lặp lại", 1).andExpect(status().isConflict());
  }

  @Test
  void eachContentWarningKeepsListingPendingDespiteClientApproval() throws Exception {
    for (String code : List.of("short_title", "short_description", "unusual_price")) {
      var body = input();
      body.put("title", "Phòng kiểm thử cảnh báo " + code);
      body.put("address", "12 Đường kiểm thử " + code);
      body.put("image", "https://example.com/" + code + ".jpg");
      body.put("reviewStatus", "approved");
      if (code.equals("short_title")) body.put("title", "Ngắn");
      if (code.equals("short_description")) body.put("description", "Ngắn");
      if (code.equals("unusual_price")) body.put("price", 100000);
      long id = create(body);
      mvc
        .perform(get("/api/admin/rooms/" + id).with(user("admin@trovui.local").roles("ADMIN")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.checks.length()").value(1))
        .andExpect(jsonPath("$.checks[0].code").value(code));
      mvc.perform(get("/api/rooms/" + id)).andExpect(status().isNotFound());
    }
  }

  @Test
  void duplicateOrReusedImageNeedsAdminEvenWithOtherwiseCleanContent() throws Exception {
    var body = input();
    create(body, "approved");
    body.put("image", "https://example.com/other-photo.jpg");
    long duplicate = create(body);
    mvc
      .perform(get("/api/admin/rooms/" + duplicate).with(user("admin@trovui.local").roles("ADMIN")))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.checks.length()").value(1))
      .andExpect(jsonPath("$.checks[0].code").value("duplicate_listing"));
    body.put("title", "Phòng khác dùng chung ảnh gốc");
    body.put("address", "25 Đường kiểm thử khác");
    body.put("image", input().get("image"));
    long sharedImage = create(body);
    mvc
      .perform(
        get("/api/admin/rooms/" + sharedImage).with(user("admin@trovui.local").roles("ADMIN"))
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.checks.length()").value(1))
      .andExpect(jsonPath("$.checks[0].code").value("shared_image"));
  }

  org.springframework.test.web.servlet.ResultActions update(long id, Map<String, Object> body)
    throws Exception {
    return mvc.perform(
      put("/api/rooms/" + id)
        .with(user("owner@trovui.local").roles("LANDLORD"))
        .with(csrf())
        .contentType("application/json")
        .content(mapper.writeValueAsString(body))
    );
  }

  @Test
  void cleanEditIsAutomaticallyApprovedAndNoOpDoesNotCreateAnotherDecision() throws Exception {
    var body = input();
    long id = create(body, "approved");
    body.put("price", 3200000);
    update(id, body)
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("approved"))
      .andExpect(jsonPath("$.submissionVersion").value(2));
    mvc.perform(get("/api/rooms/" + id)).andExpect(status().isOk());
    assertThat(moderation.autoReviewPending(id)).isFalse();
    update(id, body).andExpect(status().isOk()).andExpect(jsonPath("$.submissionVersion").value(2));
    assertThat(
      db.jdbc.queryForObject("SELECT COUNT(*) FROM room_reviews WHERE room_id=?", Integer.class, id)
    ).isEqualTo(4);
    body.put("description", "Quá ngắn");
    update(id, body)
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("pending"))
      .andExpect(jsonPath("$.submissionVersion").value(3));
    mvc.perform(get("/api/rooms/" + id)).andExpect(status().isNotFound());
  }

  @Test
  void correctingWarningsAutomaticallyApprovesListing() throws Exception {
    long id = create(pendingInput());
    update(id, input())
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("approved"))
      .andExpect(jsonPath("$.submissionVersion").value(2));
    mvc.perform(get("/api/rooms/" + id)).andExpect(status().isOk());
  }

  @Test
  void pendingBackfillIsIdempotentAndDoesNotUndoManualDecisions() throws Exception {
    long id = create(pendingInput());
    assertThat(moderation.autoReviewPending(id)).isFalse();
    db.jdbc.update("UPDATE rooms SET description=? WHERE id=?", input().get("description"), id);
    assertThat(moderation.autoReviewPending(id)).isTrue();
    assertThat(moderation.autoReviewPending(id)).isFalse();
    assertThat(
      db.jdbc.queryForObject(
        "SELECT COUNT(*) FROM room_reviews WHERE room_id=? AND action='approved' AND actor_id IS NULL",
        Integer.class,
        id
      )
    ).isEqualTo(1);
    review(id, "hidden", "Địa chỉ cần xác minh thực tế.", 1).andExpect(status().isOk());
    assertThat(moderation.autoReviewPending(id)).isFalse();
    mvc
      .perform(
        post("/api/rooms/" + id + "/resubmit")
          .with(user("owner@trovui.local").roles("LANDLORD"))
          .with(csrf())
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("pending"))
      .andExpect(jsonPath("$.checks[0].code").value("manual_review_required"));
    var body = input();
    body.put("price", 3100000);
    update(id, body)
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("pending"));
    assertThat(moderation.autoReviewPending(id)).isFalse();
    review(id, "rejected", "Chưa xác minh địa chỉ.", 3).andExpect(status().isOk());
    assertThat(moderation.autoReviewPending(id)).isFalse();
    body.put("address", "24 Đường kiểm thử đã xác minh");
    update(id, body)
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("pending"));
    review(id, "approved", "Đã xác minh thực tế.", 4).andExpect(status().isOk());
    body.put("price", 3200000);
    update(id, body)
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.reviewStatus").value("approved"));
  }
}
