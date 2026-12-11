package vn.trovui;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import vn.trovui.common.Database;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ApiIntegrationTest {

  @BeforeEach
  void approvedSearchFixture() {
    // Approval belongs to this transaction, never to the user's persistent listings.
    db.jdbc.update("UPDATE rooms SET review_status='approved' WHERE id=2");
  }

  @Autowired
  MockMvc mvc;

  @Autowired
  Database db;

  @Autowired
  ObjectMapper mapper;

  String body(Object value) throws Exception {
    return mapper.writeValueAsString(value);
  }

  Map<String, Object> roomInput() {
    return new LinkedHashMap<>(
      Map.of(
        "title",
        "Phòng kiểm thử",
        "address",
        "12 đường thử",
        "district",
        "Thủ Đức",
        "price",
        3000000,
        "area",
        25,
        "type",
        "Studio",
        "amenities",
        List.of("Máy lạnh"),
        "image",
        "https://example.com/room.jpg",
        "status",
        "available",
        "description",
        "Mô tả phòng kiểm thử"
      )
    );
  }

  @Test
  void anonymousMaySearchButCannotReadInvoices() throws Exception {
    mvc
      .perform(get("/api/rooms").param("maxPrice", "3000000"))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$[0].status").value("available"));
    mvc.perform(get("/api/invoices")).andExpect(status().isUnauthorized());
  }

  @Test
  @WithMockUser(username = "minh.anh@trovui.local", roles = "TENANT")
  void tenantCannotCreateOrPay() throws Exception {
    mvc
      .perform(
        post("/api/rooms").with(csrf()).contentType("application/json").content(body(roomInput()))
      )
      .andExpect(status().isForbidden());
    mvc
      .perform(
        post("/api/invoices/HD-202610-1/paid")
          .with(csrf())
          .contentType("application/json")
          .content("{\"note\":\"test\"}")
      )
      .andExpect(status().isForbidden());
    mvc
      .perform(get("/api/invoices"))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.length()").value(2));
    mvc.perform(get("/api/invoices/HD-202610-2")).andExpect(status().isForbidden());
  }

  @Test
  @WithMockUser(username = "other.owner@trovui.local", roles = "LANDLORD")
  void ownerCannotChangeAnotherOwnersRoom() throws Exception {
    mvc
      .perform(
        put("/api/rooms/2").with(csrf()).contentType("application/json").content(body(roomInput()))
      )
      .andExpect(status().isForbidden());
    mvc.perform(get("/api/invoices/HD-202610-1/payment")).andExpect(status().isForbidden());
  }

  @Test
  @WithMockUser(username = "owner@trovui.local", roles = "LANDLORD")
  void csrfIsRequired() throws Exception {
    mvc
      .perform(post("/api/rooms").contentType("application/json").content(body(roomInput())))
      .andExpect(status().isForbidden());
  }

  @Test
  @WithMockUser(username = "owner@trovui.local", roles = "LANDLORD")
  void invoiceRecalculatesTotalsAndRejectsDuplicateAndBackwardsMeter() throws Exception {
    String request =
      "{\"rentalId\":1,\"month\":\"2026-11\",\"electricityPrevious\":1312,\"electricityCurrent\":1412,\"waterPrevious\":90,\"waterCurrent\":100,\"total\":1}";
    mvc
      .perform(post("/api/invoices").with(csrf()).contentType("application/json").content(request))
      .andExpect(status().isCreated())
      .andExpect(jsonPath("$.total").value(3650000));
    mvc
      .perform(post("/api/invoices").with(csrf()).contentType("application/json").content(request))
      .andExpect(status().isConflict());
    mvc
      .perform(
        post("/api/invoices")
          .with(csrf())
          .contentType("application/json")
          .content(request.replace("2026-11", "2026-12").replace("1412", "1"))
      )
      .andExpect(status().isBadRequest());
  }

  @Test
  @WithMockUser(username = "owner@trovui.local", roles = "LANDLORD")
  void manualPaymentIsIdempotentAndAudited() throws Exception {
    for (int i = 0; i < 2; i++) mvc
      .perform(
        post("/api/invoices/HD-202610-1/paid")
          .with(csrf())
          .contentType("application/json")
          .content("{\"note\":\"Đã đối chiếu ngân hàng\"}")
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("paid"));
    assertThat(
      db.jdbc.queryForObject(
        "SELECT COUNT(*) FROM payment_events WHERE invoice_id='HD-202610-1'",
        Integer.class
      )
    ).isEqualTo(1);
  }

  @Test
  @WithMockUser(username = "owner@trovui.local", roles = "LANDLORD")
  void activeLeaseProtectsRoomStatus() throws Exception {
    mvc
      .perform(
        put("/api/rooms/7").with(csrf()).contentType("application/json").content(body(roomInput()))
      )
      .andExpect(status().isBadRequest());
  }

  @Test
  void loginPersistsHttpSessionAndLogoutEndsIt() throws Exception {
    String password = System.getenv("DEMO_PASSWORD");
    var result = mvc
      .perform(
        post("/api/auth/login")
          .with(csrf())
          .contentType("application/json")
          .content(body(Map.of("email", "minh.anh@trovui.local", "password", password)))
      )
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.role").value("tenant"))
      .andReturn();
    var session = (org.springframework.mock.web.MockHttpSession) result
      .getRequest()
      .getSession(false);
    mvc
      .perform(get("/api/auth/me").session(session))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.email").value("minh.anh@trovui.local"));
    mvc
      .perform(post("/api/auth/logout").session(session).with(csrf()))
      .andExpect(status().isNoContent());
    assertThat(session.isInvalid()).isTrue();
  }

  @Test
  void registrationHashesPasswordAndRejectsDuplicate() throws Exception {
    String request = body(
      Map.of(
        "name",
        "Người dùng kiểm thử",
        "email",
        "integration.test@trovui.local",
        "password",
        "TestPassword!2026",
        "role",
        "tenant"
      )
    );
    mvc
      .perform(
        post("/api/auth/register").with(csrf()).contentType("application/json").content(request)
      )
      .andExpect(status().isCreated());
    String hash = db.jdbc.queryForObject(
      "SELECT password_hash FROM users WHERE email='integration.test@trovui.local'",
      String.class
    );
    assertThat(hash).startsWith("$2").isNotEqualTo("TestPassword!2026");
    mvc
      .perform(
        post("/api/auth/register").with(csrf()).contentType("application/json").content(request)
      )
      .andExpect(status().isConflict());
  }

  @Test
  @WithMockUser(username = "owner@trovui.local", roles = "LANDLORD")
  void leaseLifecycleLocksRoomAndPreservesHistory() throws Exception {
    String input = body(
      Map.of(
        "roomId",
        2,
        "tenantId",
        2,
        "startDate",
        "2026-10-01",
        "endDate",
        "2027-09-30",
        "deposit",
        2800000,
        "rent",
        2800000,
        "electricityRate",
        3500,
        "waterRate",
        15000,
        "service",
        150000
      )
    );
    var result = mvc
      .perform(post("/api/rentals").with(csrf()).contentType("application/json").content(input))
      .andExpect(status().isCreated())
      .andReturn();
    long id = mapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    assertThat(
      db.jdbc.queryForObject("SELECT status FROM rooms WHERE id=2", String.class)
    ).isEqualTo("occupied");
    mvc
      .perform(post("/api/rentals").with(csrf()).contentType("application/json").content(input))
      .andExpect(status().isBadRequest());
    mvc.perform(post("/api/rentals/" + id + "/end").with(csrf())).andExpect(status().isOk());
    assertThat(
      db.jdbc.queryForObject("SELECT status FROM rooms WHERE id=2", String.class)
    ).isEqualTo("available");
    assertThat(
      db.jdbc.queryForObject("SELECT status FROM rentals WHERE id=?", String.class, id)
    ).isEqualTo("ended");
    mvc
      .perform(post("/api/rentals/" + id + "/end").with(csrf()))
      .andExpect(status().isBadRequest());
  }

  @Test
  @WithMockUser(username = "owner@trovui.local", roles = "LANDLORD")
  void invoiceMustUseContinuousMeterReadings() throws Exception {
    mvc
      .perform(
        post("/api/invoices")
          .with(csrf())
          .contentType("application/json")
          .content(
            "{\"rentalId\":1,\"month\":\"2026-11\",\"electricityPrevious\":1000,\"electricityCurrent\":1400,\"waterPrevious\":90,\"waterCurrent\":100}"
          )
      )
      .andExpect(status().isBadRequest());
  }

  @Test
  @WithMockUser(username = "minh.anh@trovui.local", roles = "TENANT")
  void supportTicketCannotTargetSomeoneElsesLease() throws Exception {
    mvc
      .perform(
        post("/api/support-tickets")
          .with(csrf())
          .contentType("application/json")
          .content("{\"rentalId\":2,\"title\":\"test\",\"content\":\"test\"}")
      )
      .andExpect(status().isForbidden());
  }
}
