package vn.trovui.service;

import static vn.trovui.common.Database.*;

import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.trovui.common.ApiException;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;

@Service
public class RentalService {

  final Database db;
  final RoomService rooms;
  final NotificationService notifications;
  static final String SELECT =
    "SELECT l.id,l.room_id AS roomId,l.tenant_id AS tenantId,l.start_date AS startDate,l.end_date AS endDate,l.deposit,l.rent,l.electricity_rate AS electricityRate,l.water_rate AS waterRate,l.service,l.status,r.title AS room,r.address,r.district,r.map_url AS mapUrl,r.area,r.image,r.owner_id AS ownerId,u.name AS tenant,u.email AS tenantEmail,u.phone AS tenantPhone,o.name AS owner,o.phone AS ownerPhone FROM rentals l JOIN rooms r ON r.id=l.room_id JOIN users u ON u.id=l.tenant_id JOIN users o ON o.id=r.owner_id ";

  RentalService(Database db, RoomService rooms, NotificationService notifications) {
    this.db = db;
    this.rooms = rooms;
    this.notifications = notifications;
  }

  public List<Map<String, Object>> list(Actor actor) {
    return db.rows(
      SELECT +
        "WHERE " +
        (actor.role().equals("landlord") ? "r.owner_id=?" : "l.tenant_id=?") +
        " ORDER BY l.id DESC",
      actor.id()
    );
  }

  public Map<String, Object> get(long id, Actor actor) {
    var row = db.one(SELECT + "WHERE l.id=?", id);
    if (
      number(row, "ownerId") != actor.id() && number(row, "tenantId") != actor.id()
    ) throw ApiException.forbidden();
    return row;
  }

  @Transactional
  public Map<String, Object> create(Requests.RentalInput input, Actor actor) {
    rooms.owns(input.roomId(), actor);
    var room = db.one("SELECT status FROM rooms WHERE id=? FOR UPDATE", input.roomId());
    if (!"available".equals(room.get("status"))) throw ApiException.bad(
      "Chỉ tạo hợp đồng cho phòng còn trống."
    );
    var tenant = db.one("SELECT role FROM users WHERE id=?", input.tenantId());
    if (!"tenant".equals(tenant.get("role"))) throw ApiException.bad(
      "Tài khoản phải có vai trò người thuê."
    );
    if (input.endDate().isBefore(input.startDate())) throw ApiException.bad(
      "Ngày kết thúc phải sau ngày bắt đầu."
    );
    long id = db.insert(
      "INSERT INTO rentals(room_id,tenant_id,start_date,end_date,deposit,rent,electricity_rate,water_rate,service) VALUES(?,?,?,?,?,?,?,?,?)",
      input.roomId(),
      input.tenantId(),
      input.startDate(),
      input.endDate(),
      input.deposit(),
      input.rent(),
      input.electricityRate(),
      input.waterRate(),
      input.service()
    );
    db.jdbc.update("UPDATE rooms SET status='occupied' WHERE id=?", input.roomId());
    notifications.user(
      input.tenantId(),
      "contract",
      "Hợp đồng thuê mới",
      "Chủ trọ đã tạo hợp đồng thuê phòng " + string(get(id, actor), "room") + ".",
      "rental"
    );
    return get(id, actor);
  }

  @Transactional
  public Map<String, Object> end(long id, Actor actor) {
    actor.landlord();
    var rental = get(id, actor);
    rooms.owns(number(rental, "roomId"), actor);
    db.one("SELECT id FROM rooms WHERE id=? FOR UPDATE", number(rental, "roomId"));
    var locked = db.one("SELECT status FROM rentals WHERE id=? FOR UPDATE", id);
    if (!"active".equals(locked.get("status"))) throw ApiException.bad("Hợp đồng đã kết thúc.");
    db.jdbc.update("UPDATE rentals SET status='ended' WHERE id=?", id);
    db.jdbc.update("UPDATE rooms SET status='available' WHERE id=?", number(rental, "roomId"));
    notifications.user(
      number(rental, "tenantId"),
      "contract",
      "Hợp đồng đã kết thúc",
      "Hợp đồng thuê phòng " + string(rental, "room") + " đã được chủ trọ kết thúc.",
      "rental"
    );
    return get(id, actor);
  }

  public List<Map<String, Object>> tenants(Actor actor) {
    actor.landlord();
    return db.rows(
      "SELECT DISTINCT u.id,u.name,u.email,u.phone FROM users u JOIN rentals l ON l.tenant_id=u.id JOIN rooms r ON r.id=l.room_id WHERE r.owner_id=? ORDER BY u.id",
      actor.id()
    );
  }

  public List<Map<String, Object>> lookup(Actor actor, String email) {
    actor.landlord();
    if (email == null || email.length() < 5) throw ApiException.bad(
      "Nhập chính xác email người thuê để tra cứu."
    );
    return db.rows(
      "SELECT id,name,email FROM users WHERE email=? AND role='tenant'",
      email.toLowerCase(Locale.ROOT).trim()
    );
  }

  @Transactional
  public Map<String, Object> appointment(Requests.AppointmentInput input, Actor actor) {
    actor.tenant();
    var room = db.one(
      "SELECT status,review_status,owner_id AS ownerId,title FROM rooms WHERE id=? FOR UPDATE",
      input.roomId()
    );
    if (
      !"available".equals(room.get("status")) || !"approved".equals(room.get("review_status"))
    ) throw ApiException.bad("Phòng chưa được duyệt hoặc hiện không nhận lịch xem.");
    LocalDateTime visit = LocalDateTime.of(input.date(), LocalTime.parse(input.time()));
    if (visit.isBefore(LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")))) throw ApiException.bad(
      "Vui lòng chọn thời gian trong tương lai."
    );
    long id = db.insert(
      "INSERT INTO appointments(room_id,tenant_id,name,phone,visit_date,visit_time) VALUES(?,?,?,?,?,?)",
      input.roomId(),
      actor.id(),
      input.name().trim(),
      input.phone(),
      input.date(),
      input.time()
    );
    notifications.user(
      number(room, "ownerId"),
      "appointment",
      "Có lịch hẹn xem phòng mới",
      input.name().trim() + " muốn xem phòng " + string(room, "title") + " vào " + input.date() + " lúc " + input.time() + ".",
      "requests"
    );
    return Map.of("id", id, "status", "pending");
  }

  public List<Map<String, Object>> appointments(Actor actor) {
    return db.rows(
      "SELECT a.id,a.room_id AS roomId,r.title AS room,a.name,a.phone,a.visit_date AS date,a.visit_time AS time,a.status FROM appointments a JOIN rooms r ON r.id=a.room_id WHERE " +
        (actor.role().equals("landlord") ? "r.owner_id=?" : "a.tenant_id=?") +
        " ORDER BY a.visit_date,a.visit_time",
      actor.id()
    );
  }

  @Transactional
  public void appointmentState(long id, String status, Actor actor) {
    var row = db.one(
      "SELECT a.tenant_id AS tenantId,a.status,r.owner_id AS ownerId,r.title FROM appointments a JOIN rooms r ON r.id=a.room_id WHERE a.id=?",
      id
    );
    boolean owner = number(row, "ownerId") == actor.id();
    boolean tenant = number(row, "tenantId") == actor.id();
    if (!owner && !(tenant && status.equals("cancelled"))) throw ApiException.forbidden();
    if (!Set.of("confirmed", "cancelled").contains(status)) throw ApiException.bad(
      "Trạng thái không hợp lệ."
    );
    if (status.equals(string(row, "status"))) return;
    db.jdbc.update("UPDATE appointments SET status=? WHERE id=?", status, id);
    long recipient = owner ? number(row, "tenantId") : number(row, "ownerId");
    String outcome = status.equals("confirmed") ? "đã xác nhận" : "đã hủy";
    notifications.user(
      recipient,
      "appointment",
      status.equals("confirmed") ? "Lịch xem phòng đã được xác nhận" : "Lịch xem phòng đã bị hủy",
      "Lịch xem phòng " + string(row, "title") + " " + outcome + ".",
      "requests"
    );
  }

  @Transactional
  public Map<String, Object> ticket(Requests.TicketInput input, Actor actor) {
    actor.tenant();
    var rental = get(input.rentalId(), actor);
    if (!"active".equals(rental.get("status"))) throw ApiException.bad(
      "Hợp đồng không còn hiệu lực."
    );
    long id = db.insert(
      "INSERT INTO support_tickets(rental_id,title,content) VALUES(?,?,?)",
      input.rentalId(),
      input.title().trim(),
      input.content().trim()
    );
    notifications.user(
      number(rental, "ownerId"),
      "support",
      "Yêu cầu hỗ trợ mới",
      "Người thuê gửi yêu cầu “" + input.title().trim() + "” cho phòng " + string(rental, "room") + ".",
      "requests"
    );
    return Map.of("id", id, "status", "open");
  }

  public List<Map<String, Object>> tickets(Actor actor) {
    return db.rows(
      "SELECT t.id,t.rental_id AS rentalId,t.title,t.content,t.status,t.created_at AS createdAt,r.title AS room FROM support_tickets t JOIN rentals l ON l.id=t.rental_id JOIN rooms r ON r.id=l.room_id WHERE " +
        (actor.role().equals("landlord") ? "r.owner_id=?" : "l.tenant_id=?") +
        " ORDER BY t.id DESC",
      actor.id()
    );
  }

  @Transactional
  public void resolve(long id, Actor actor) {
    actor.landlord();
    var row = db.one(
      "SELECT r.owner_id AS ownerId,l.tenant_id AS tenantId,r.title,t.title AS ticketTitle,t.status FROM support_tickets t JOIN rentals l ON l.id=t.rental_id JOIN rooms r ON r.id=l.room_id WHERE t.id=?",
      id
    );
    if (number(row, "ownerId") != actor.id()) throw ApiException.forbidden();
    if ("resolved".equals(row.get("status"))) return;
    db.jdbc.update("UPDATE support_tickets SET status='resolved' WHERE id=?", id);
    notifications.user(
      number(row, "tenantId"),
      "support",
      "Yêu cầu hỗ trợ đã được xử lý",
      "Chủ trọ đã xử lý yêu cầu “" + string(row, "ticketTitle") + "” cho phòng " + string(row, "title") + ".",
      "requests"
    );
  }
}
