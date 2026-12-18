package vn.trovui.service;

import static vn.trovui.common.Database.*;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;
import org.springframework.security.crypto.password.PasswordEncoder;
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
  final ObjectMapper mapper;
  final PasswordEncoder passwordEncoder;
  static final String SELECT =
    "SELECT l.id,l.room_id AS roomId,l.tenant_id AS tenantId,l.start_date AS startDate,l.end_date AS endDate,l.deposit,l.rent,l.electricity_rate AS electricityRate,l.water_rate AS waterRate,l.service,l.status,l.contract_status AS contractStatus,r.title AS room,r.code AS roomCode,r.address,r.district,r.map_url AS mapUrl,r.area,r.image,r.owner_id AS ownerId,u.name AS tenant,u.email AS tenantEmail,u.phone AS tenantPhone,o.name AS owner,o.email AS ownerEmail,o.phone AS ownerPhone FROM rentals l JOIN rooms r ON r.id=l.room_id JOIN users u ON u.id=l.tenant_id JOIN users o ON o.id=r.owner_id ";

  RentalService(
    Database db,
    RoomService rooms,
    NotificationService notifications,
    ObjectMapper mapper,
    PasswordEncoder passwordEncoder
  ) {
    this.db = db;
    this.rooms = rooms;
    this.notifications = notifications;
    this.mapper = mapper;
    this.passwordEncoder = passwordEncoder;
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
  public Map<String, Object> startContract(long id, Actor actor) {
    actor.landlord();
    var rental = get(id, actor);
    if (!"active".equals(rental.get("status"))) throw ApiException.bad(
      "Chỉ có thể tạo hợp đồng điện tử cho hợp đồng thuê đang hiệu lực."
    );
    if (!"legacy".equals(string(rental, "contractStatus"))) return contract(id, actor);
    createContractSnapshot(rental, "", false);
    notifications.user(
      number(rental, "tenantId"),
      "contract",
      "Chủ trọ gửi hợp đồng điện tử",
      "Hợp đồng thuê phòng " + string(rental, "room") + " đã sẵn sàng để bạn xem và ký xác nhận.",
      "rental"
    );
    return contract(id, actor);
  }

  @Transactional(readOnly = true)
  public Map<String, Object> contract(long id, Actor actor) {
    var rental = get(id, actor);
    var row = db.one(
      "SELECT snapshot,contract_hash AS contractHash,status,activate_on_sign AS activateOnSign,created_at AS createdAt FROM rental_contracts WHERE rental_id=?",
      id
    );
    Map<String, Object> snapshot;
    try {
      snapshot = mapper.readValue(string(row, "snapshot"), new TypeReference<>() {});
    } catch (Exception error) {
      throw new IllegalStateException("Invalid rental contract snapshot", error);
    }
    var result = new LinkedHashMap<String, Object>();
    result.put("rentalId", id);
    result.put("status", string(row, "status"));
    result.put("contractHash", string(row, "contractHash"));
    result.put("activateOnSign", Boolean.TRUE.equals(row.get("activateOnSign")));
    result.put("createdAt", row.get("createdAt"));
    result.put("snapshot", snapshot);
    result.put(
      "signatures",
      db.rows(
        "SELECT signer_role AS role,signer_name AS name,contract_hash AS contractHash,signed_at AS signedAt FROM rental_contract_signatures WHERE rental_id=? ORDER BY signed_at,id",
        id
      )
    );
    result.put("landlord", rental.get("owner"));
    result.put("tenant", rental.get("tenant"));
    return result;
  }

  @Transactional
  public Map<String, Object> signContract(
    long id,
    Requests.ContractSignatureInput input,
    Actor actor,
    String sourceIp,
    String userAgent
  ) {
    if (!Boolean.TRUE.equals(input.consent())) throw ApiException.bad(
      "Bạn cần xác nhận đã đọc và đồng ý với nội dung hợp đồng."
    );
    var rental = get(id, actor);
    var row = db.one(
      "SELECT status,contract_hash AS contractHash,activate_on_sign AS activateOnSign FROM rental_contracts WHERE rental_id=? FOR UPDATE",
      id
    );
    String expectedRole = expectedSigner(string(row, "status"));
    if (expectedRole.isBlank()) throw ApiException.bad("Hợp đồng không còn chờ chữ ký.");
    if (!expectedRole.equals(actor.role())) throw ApiException.forbidden();
    String passwordHash = db.jdbc.queryForObject(
      "SELECT password_hash FROM users WHERE id=?",
      String.class,
      actor.id()
    );
    if (!passwordEncoder.matches(input.password(), passwordHash)) throw ApiException.bad(
      "Mật khẩu xác nhận không đúng."
    );
    db.jdbc.update(
      "INSERT INTO rental_contract_signatures(rental_id,signer_id,signer_role,signer_name,contract_hash,source_ip,user_agent) VALUES(?,?,?,?,?,?,?)",
      id,
      actor.id(),
      actor.role(),
      actor.name(),
      string(row, "contractHash"),
      clip(sourceIp, 45),
      clip(userAgent, 255)
    );
    if (expectedRole.equals("tenant")) {
      db.jdbc.update("UPDATE rental_contracts SET status='signed' WHERE rental_id=?", id);
      db.jdbc.update(
        "UPDATE rentals SET contract_status='signed',status=CASE WHEN ? THEN 'active' ELSE status END WHERE id=?",
        row.get("activateOnSign"),
        id
      );
      notifications.user(
        number(rental, "ownerId"),
        "contract",
        "Hợp đồng đã được hai bên ký",
        "Hợp đồng thuê phòng " + string(rental, "room") + " đã hoàn tất chữ ký điện tử.",
        "tenants"
      );
    } else {
      db.jdbc.update("UPDATE rental_contracts SET status='pending_tenant' WHERE rental_id=?", id);
      db.jdbc.update("UPDATE rentals SET contract_status='pending_tenant' WHERE id=?", id);
      notifications.user(
        number(rental, "tenantId"),
        "contract",
        "Hợp đồng chờ bạn ký",
        "Chủ trọ đã ký hợp đồng phòng " +
          string(rental, "room") +
          ". Vui lòng đăng nhập để xem và ký.",
        "rental"
      );
    }
    return contract(id, actor);
  }

  @Transactional
  public Map<String, Object> rejectContract(
    long id,
    Requests.ContractRejectInput input,
    Actor actor
  ) {
    var rental = get(id, actor);
    var row = db.one(
      "SELECT status,activate_on_sign AS activateOnSign FROM rental_contracts WHERE rental_id=? FOR UPDATE",
      id
    );
    String expectedRole = expectedSigner(string(row, "status"));
    if (expectedRole.isBlank()) throw ApiException.bad("Hợp đồng không còn chờ xác nhận.");
    if (!expectedRole.equals(actor.role())) throw ApiException.forbidden();
    String passwordHash = db.jdbc.queryForObject(
      "SELECT password_hash FROM users WHERE id=?",
      String.class,
      actor.id()
    );
    if (!passwordEncoder.matches(input.password(), passwordHash)) throw ApiException.bad(
      "Mật khẩu xác nhận không đúng."
    );
    db.jdbc.update("UPDATE rental_contracts SET status='rejected' WHERE rental_id=?", id);
    db.jdbc.update("UPDATE rentals SET contract_status='rejected' WHERE id=?", id);
    if (Boolean.TRUE.equals(row.get("activateOnSign"))) db.jdbc.update(
      "UPDATE rooms SET status='available' WHERE id=?",
      number(rental, "roomId")
    );
    long recipient = actor.role().equals("landlord")
      ? number(rental, "tenantId")
      : number(rental, "ownerId");
    String target = actor.role().equals("landlord") ? "rental" : "tenants";
    notifications.user(
      recipient,
      "contract",
      "Hợp đồng điện tử bị từ chối",
      actor.name() +
        " chưa đồng ý với hợp đồng phòng " +
        string(rental, "room") +
        ". Lý do: " +
        input.reason().trim(),
      target
    );
    return contract(id, actor);
  }

  private String expectedSigner(String status) {
    return switch (status) {
      case "pending_landlord" -> "landlord";
      case "pending_tenant" -> "tenant";
      default -> "";
    };
  }

  private void createContractSnapshot(
    Map<String, Object> rental,
    String additionalTerms,
    boolean activateOnSign
  ) {
    long id = number(rental, "id");
    Map<String, Object> snapshot = new LinkedHashMap<>();
    snapshot.put("contractNumber", "TROVUI-HD-" + id);
    snapshot.put("templateVersion", 1);
    snapshot.put("createdAt", LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).toString());
    snapshot.put(
      "room",
      Map.of(
        "code",
        string(rental, "roomCode"),
        "title",
        string(rental, "room"),
        "address",
        string(rental, "address"),
        "district",
        string(rental, "district")
      )
    );
    snapshot.put(
      "landlord",
      Map.of(
        "name",
        string(rental, "owner"),
        "email",
        string(rental, "ownerEmail"),
        "phone",
        Objects.toString(rental.get("ownerPhone"), "")
      )
    );
    snapshot.put(
      "tenant",
      Map.of(
        "name",
        string(rental, "tenant"),
        "email",
        string(rental, "tenantEmail"),
        "phone",
        Objects.toString(rental.get("tenantPhone"), "")
      )
    );
    snapshot.put(
      "terms",
      Map.of(
        "startDate",
        rental.get("startDate"),
        "endDate",
        rental.get("endDate"),
        "rent",
        rental.get("rent"),
        "deposit",
        rental.get("deposit"),
        "electricityRate",
        rental.get("electricityRate"),
        "waterRate",
        rental.get("waterRate"),
        "service",
        rental.get("service")
      )
    );
    snapshot.put(
      "clauses",
      List.of(
        "Thông tin các bên, phòng thuê, thời hạn thuê và các khoản tiền được xác định theo các mục trong hợp đồng này.",
        "Hai bên thực hiện việc giao nhận, sử dụng và hoàn trả phòng theo thỏa thuận bổ sung và quy định pháp luật hiện hành.",
        "Mọi sửa đổi hoặc bổ sung hợp đồng cần được cả hai bên xác nhận."
      )
    );
    snapshot.put("additionalTerms", additionalTerms);
    String json;
    String hash;
    try {
      json = mapper.writeValueAsString(snapshot);
      hash = HexFormat.of().formatHex(
        MessageDigest.getInstance("SHA-256").digest(json.getBytes(StandardCharsets.UTF_8))
      );
    } catch (Exception error) {
      throw new IllegalStateException("Cannot prepare rental contract", error);
    }
    db.jdbc.update(
      "INSERT INTO rental_contracts(rental_id,snapshot,contract_hash,status,activate_on_sign) VALUES(?,?,?,'pending_landlord',?)",
      id,
      json,
      hash,
      activateOnSign
    );
    db.jdbc.update("UPDATE rentals SET contract_status='pending_landlord' WHERE id=?", id);
  }

  private String clip(String value, int max) {
    if (value == null) return "";
    String clean = value.replaceAll("[\\r\\n\\t]", " ").trim();
    return clean.length() > max ? clean.substring(0, max) : clean;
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
      "INSERT INTO rentals(room_id,tenant_id,start_date,end_date,deposit,rent,electricity_rate,water_rate,service,status,contract_status) VALUES(?,?,?,?,?,?,?,?,?,'ended','pending_landlord')",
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
    var rental = get(id, actor);
    createContractSnapshot(rental, Objects.toString(input.additionalTerms(), "").trim(), true);
    notifications.user(
      input.tenantId(),
      "contract",
      "Hợp đồng điện tử cần chữ ký",
      "Chủ trọ đã tạo hợp đồng thuê phòng " +
        string(rental, "room") +
        ". Vui lòng xem nội dung và ký xác nhận.",
      "rental"
    );
    return rental;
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
      input.name().trim() +
        " muốn xem phòng " +
        string(room, "title") +
        " vào " +
        input.date() +
        " lúc " +
        input.time() +
        ".",
      "requests"
    );
    return Map.of("id", id, "status", "pending");
  }

  public List<Map<String, Object>> appointments(Actor actor) {
    return db.rows(
      "SELECT a.id,a.room_id AS roomId,r.title AS room,a.name,a.phone,a.visit_date AS date,a.visit_time AS time,CASE WHEN a.completed_at IS NOT NULL THEN 'completed' ELSE a.status END AS status FROM appointments a JOIN rooms r ON r.id=a.room_id WHERE " +
        (actor.role().equals("landlord") ? "r.owner_id=?" : "a.tenant_id=?") +
        " ORDER BY a.visit_date,a.visit_time",
      actor.id()
    );
  }

  @Transactional
  public void appointmentState(long id, String status, Actor actor) {
    var row = db.one(
      "SELECT a.tenant_id AS tenantId,CASE WHEN a.completed_at IS NOT NULL THEN 'completed' ELSE a.status END AS status,r.owner_id AS ownerId,r.title FROM appointments a JOIN rooms r ON r.id=a.room_id WHERE a.id=?",
      id
    );
    boolean owner = number(row, "ownerId") == actor.id();
    boolean tenant = number(row, "tenantId") == actor.id();
    if (status.equals("completed")) {
      if (!owner) throw ApiException.forbidden();
    } else if (!owner && !(tenant && status.equals("cancelled"))) throw ApiException.forbidden();
    if (status.equals(string(row, "status"))) return;
    if (string(row, "status").equals("completed")) throw ApiException.bad(
      "Lịch xem phòng đã hoàn thành và không thể thay đổi."
    );
    if (status.equals("completed")) {
      if (!string(row, "status").equals("confirmed")) throw ApiException.bad(
        "Chỉ có thể hoàn thành lịch xem đã được xác nhận."
      );
      db.jdbc.update("UPDATE appointments SET completed_at=CURRENT_TIMESTAMP WHERE id=?", id);
    } else {
      if (!Set.of("confirmed", "cancelled").contains(status)) throw ApiException.bad(
        "Trạng thái không hợp lệ."
      );
      db.jdbc.update("UPDATE appointments SET status=? WHERE id=?", status, id);
    }
    long recipient = owner ? number(row, "tenantId") : number(row, "ownerId");
    String outcome = switch (status) {
      case "confirmed" -> "đã xác nhận";
      case "completed" -> "đã hoàn thành";
      default -> "đã hủy";
    };
    String notificationTitle = switch (status) {
      case "confirmed" -> "Lịch xem phòng đã được xác nhận";
      case "completed" -> "Lịch xem phòng đã hoàn thành";
      default -> "Lịch xem phòng đã bị hủy";
    };
    notifications.user(
      recipient,
      "appointment",
      notificationTitle,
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
      "Người thuê gửi yêu cầu “" +
        input.title().trim() +
        "” cho phòng " +
        string(rental, "room") +
        ".",
      "requests"
    );
    return Map.of("id", id, "status", "open");
  }

  public List<Map<String, Object>> tickets(Actor actor) {
    return db.rows(
      "SELECT t.id,t.rental_id AS rentalId,t.title,t.content,CASE WHEN t.status='resolved' THEN 'resolved' WHEN t.confirmed_at IS NOT NULL THEN 'confirmed' ELSE 'open' END AS status,t.created_at AS createdAt,r.title AS room FROM support_tickets t JOIN rentals l ON l.id=t.rental_id JOIN rooms r ON r.id=l.room_id WHERE " +
        (actor.role().equals("landlord") ? "r.owner_id=?" : "l.tenant_id=?") +
        " ORDER BY t.id DESC",
      actor.id()
    );
  }

  @Transactional
  public void confirmTicket(long id, Actor actor) {
    actor.landlord();
    var row = db.one(
      "SELECT r.owner_id AS ownerId,l.tenant_id AS tenantId,r.title,t.title AS ticketTitle,t.status,t.confirmed_at AS confirmedAt FROM support_tickets t JOIN rentals l ON l.id=t.rental_id JOIN rooms r ON r.id=l.room_id WHERE t.id=? FOR UPDATE",
      id
    );
    if (number(row, "ownerId") != actor.id()) throw ApiException.forbidden();
    if ("resolved".equals(row.get("status")) || row.get("confirmedAt") != null) return;
    db.jdbc.update("UPDATE support_tickets SET confirmed_at=CURRENT_TIMESTAMP WHERE id=?", id);
    notifications.user(
      number(row, "tenantId"),
      "support",
      "Yêu cầu hỗ trợ đã được xác nhận",
      "Chủ trọ đã xác nhận tiếp nhận yêu cầu \"" +
        string(row, "ticketTitle") +
        "\" cho phòng " +
        string(row, "title") +
        ".",
      "requests"
    );
  }

  @Transactional
  public void resolve(long id, Actor actor) {
    actor.landlord();
    var row = db.one(
      "SELECT r.owner_id AS ownerId,l.tenant_id AS tenantId,r.title,t.title AS ticketTitle,t.status,t.confirmed_at AS confirmedAt FROM support_tickets t JOIN rentals l ON l.id=t.rental_id JOIN rooms r ON r.id=l.room_id WHERE t.id=? FOR UPDATE",
      id
    );
    if (number(row, "ownerId") != actor.id()) throw ApiException.forbidden();
    if ("resolved".equals(row.get("status"))) return;
    if (row.get("confirmedAt") == null) throw ApiException.bad(
      "Xác nhận yêu cầu hỗ trợ trước khi đánh dấu đã xử lý."
    );
    db.jdbc.update("UPDATE support_tickets SET status='resolved' WHERE id=?", id);
    notifications.user(
      number(row, "tenantId"),
      "support",
      "Yêu cầu hỗ trợ đã được xử lý",
      "Chủ trọ đã xử lý yêu cầu “" +
        string(row, "ticketTitle") +
        "” cho phòng " +
        string(row, "title") +
        ".",
      "requests"
    );
  }
}
