package vn.trovui.controller;

import static vn.trovui.common.Database.*;

import jakarta.validation.Valid;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;
import vn.trovui.service.InvoiceService;
import vn.trovui.service.RentalService;
import vn.trovui.service.RoomService;

@RestController
@RequestMapping("/api")
public class ApiController {

  final Database db;
  final RoomService rooms;
  final RentalService rentals;
  final InvoiceService invoices;

  ApiController(Database db, RoomService rooms, RentalService rentals, InvoiceService invoices) {
    this.db = db;
    this.rooms = rooms;
    this.rentals = rentals;
    this.invoices = invoices;
  }

  Actor optional(Authentication auth) {
    return auth == null || "anonymousUser".equals(auth.getPrincipal()) ? null : db.actor(auth);
  }

  @GetMapping("/rooms")
  Object rooms(
    Authentication auth,
    @RequestParam(required = false) String query,
    @RequestParam(required = false) String district,
    @RequestParam(required = false) Long minPrice,
    @RequestParam(required = false) Long maxPrice,
    @RequestParam(required = false) Integer minArea,
    @RequestParam(required = false) String type,
    @RequestParam(defaultValue = "") List<String> amenities,
    @RequestParam(defaultValue = "100") int size,
    @RequestParam(defaultValue = "0") int offset
  ) {
    return rooms.search(
      optional(auth),
      query,
      district,
      minPrice,
      maxPrice,
      minArea,
      type,
      amenities
        .stream()
        .filter(s -> !s.isBlank())
        .toList(),
      size,
      offset,
      false
    );
  }

  @GetMapping("/rooms/mine")
  Object mine(Authentication auth) {
    return rooms.search(
      db.actor(auth),
      null,
      null,
      null,
      null,
      null,
      null,
      List.of(),
      100,
      0,
      true
    );
  }

  @GetMapping("/rooms/{id}")
  Object room(@PathVariable long id, Authentication auth) {
    return rooms.get(id, optional(auth));
  }

  @PostMapping("/rooms")
  @ResponseStatus(HttpStatus.CREATED)
  Object createRoom(@Valid @RequestBody Requests.RoomInput input, Authentication auth) {
    return rooms.create(input, db.actor(auth));
  }

  @RequestMapping(value = "/rooms/{id}", method = { RequestMethod.PUT, RequestMethod.PATCH })
  Object updateRoom(
    @PathVariable long id,
    @Valid @RequestBody Requests.RoomInput input,
    Authentication auth
  ) {
    return rooms.update(id, input, db.actor(auth));
  }

  @GetMapping("/favorites")
  Object favorites(Authentication auth) {
    return rooms.favorites(db.actor(auth));
  }

  @PutMapping("/favorites/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void favorite(@PathVariable long id, Authentication auth) {
    rooms.favorite(id, db.actor(auth), true);
  }

  @DeleteMapping("/favorites/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void unfavorite(@PathVariable long id, Authentication auth) {
    rooms.favorite(id, db.actor(auth), false);
  }

  @GetMapping("/rentals")
  Object rentals(Authentication auth) {
    return rentals.list(db.actor(auth));
  }

  @PostMapping("/rentals")
  @ResponseStatus(HttpStatus.CREATED)
  Object createRental(@Valid @RequestBody Requests.RentalInput input, Authentication auth) {
    return rentals.create(input, db.actor(auth));
  }

  @PostMapping("/rentals/{id}/end")
  Object endRental(@PathVariable long id, Authentication auth) {
    return rentals.end(id, db.actor(auth));
  }

  @GetMapping("/tenants")
  Object tenants(Authentication auth) {
    return rentals.tenants(db.actor(auth));
  }

  @GetMapping("/tenants/lookup")
  Object lookup(@RequestParam String email, Authentication auth) {
    return rentals.lookup(db.actor(auth), email);
  }

  @GetMapping("/invoices")
  Object invoices(Authentication auth) {
    return invoices.list(db.actor(auth));
  }

  @GetMapping("/invoices/{id}")
  Object invoice(@PathVariable String id, Authentication auth) {
    return invoices.get(id, db.actor(auth));
  }

  @PostMapping("/invoices")
  @ResponseStatus(HttpStatus.CREATED)
  Object createInvoice(@Valid @RequestBody Requests.InvoiceInput input, Authentication auth) {
    return invoices.create(input, db.actor(auth));
  }

  @PostMapping("/invoices/{id}/paid")
  Object paid(
    @PathVariable String id,
    @Valid @RequestBody Requests.PaymentInput input,
    Authentication auth
  ) {
    return invoices.paid(id, input.note(), db.actor(auth));
  }

  @GetMapping("/invoices/{id}/payment")
  Object payment(@PathVariable String id, Authentication auth) {
    return invoices.payment(id, db.actor(auth));
  }

  @GetMapping("/profile/bank")
  Object bank(Authentication auth) {
    var actor = db.actor(auth);
    actor.landlord();
    return db.one(
      "SELECT bank_bin AS bankBin,bank_account AS bankAccount,bank_name AS bankName FROM users WHERE id=?",
      actor.id()
    );
  }

  @PutMapping("/profile/bank")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void bank(@Valid @RequestBody Requests.BankInput input, Authentication auth) {
    var actor = db.actor(auth);
    actor.landlord();
    db.jdbc.update(
      "UPDATE users SET bank_bin=?,bank_account=?,bank_name=? WHERE id=?",
      input.bankBin(),
      input.bankAccount(),
      input.bankName().trim(),
      actor.id()
    );
  }

  @GetMapping("/appointments")
  Object appointments(Authentication auth) {
    return rentals.appointments(db.actor(auth));
  }

  @PostMapping("/appointments")
  @ResponseStatus(HttpStatus.CREATED)
  Object appointment(@Valid @RequestBody Requests.AppointmentInput input, Authentication auth) {
    return rentals.appointment(input, db.actor(auth));
  }

  @PatchMapping("/appointments/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void appointmentState(
    @PathVariable long id,
    @Valid @RequestBody Requests.StateInput input,
    Authentication auth
  ) {
    rentals.appointmentState(id, input.status(), db.actor(auth));
  }

  @GetMapping("/support-tickets")
  Object tickets(Authentication auth) {
    return rentals.tickets(db.actor(auth));
  }

  @PostMapping("/support-tickets")
  @ResponseStatus(HttpStatus.CREATED)
  Object ticket(@Valid @RequestBody Requests.TicketInput input, Authentication auth) {
    return rentals.ticket(input, db.actor(auth));
  }

  @PatchMapping("/support-tickets/{id}/resolve")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void resolve(@PathVariable long id, Authentication auth) {
    rentals.resolve(id, db.actor(auth));
  }

  @GetMapping("/dashboard")
  Object dashboard(Authentication auth) {
    Actor actor = db.actor(auth);
    actor.landlord();
    var managed = (List<?>) mine(auth);
    var bills = invoices.list(actor);
    String month = java.time.YearMonth.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toString();
    long paid = bills
      .stream()
      .filter(x -> month.equals(x.get("month")) && "paid".equals(x.get("status")))
      .mapToLong(x -> number(x, "total"))
      .sum();
    long unpaid = bills
      .stream()
      .filter(x -> month.equals(x.get("month")) && "unpaid".equals(x.get("status")))
      .mapToLong(x -> number(x, "total"))
      .sum();
    return Map.of("roomCount", managed.size(), "month", month, "paid", paid, "unpaid", unpaid);
  }
}
