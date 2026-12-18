package vn.trovui.service;

import static vn.trovui.common.Database.*;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.trovui.common.ApiException;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;

@Service
public class ModerationService {

  private final Database db;
  private final ObjectMapper mapper;
  private final NotificationService notifications;
  private static final Set<String> STATUSES = Set.of("pending", "approved", "rejected", "hidden");
  private static final String SELECT =
    "SELECT r.id,r.owner_id AS ownerId,r.title,r.address,r.district,r.map_url AS mapUrl,r.price,r.area,r.type,r.image,r.description,r.tag,r.status,r.review_status AS reviewStatus,r.review_note AS reviewNote,r.reviewed_by AS reviewedBy,r.reviewed_at AS reviewedAt,r.submission_version AS submissionVersion,r.updated_at AS updatedAt,u.name AS owner,u.email AS ownerEmail FROM rooms r JOIN users u ON u.id=r.owner_id ";

  ModerationService(Database db, ObjectMapper mapper, NotificationService notifications) {
    this.db = db;
    this.mapper = mapper;
    this.notifications = notifications;
  }

  public Map<String, Object> stats(Actor actor) {
    actor.admin();
    var counts = new LinkedHashMap<String, Object>();
    for (String status : List.of("pending", "approved", "rejected", "hidden"))
      counts.put(status, 0L);
    for (var row : db.rows(
      "SELECT review_status,COUNT(*) AS total FROM rooms GROUP BY review_status"
    ))
      counts.put(string(row, "review_status"), number(row, "total"));
    counts.put(
      "total",
      counts
        .values()
        .stream()
        .mapToLong(v -> ((Number) v).longValue())
        .sum()
    );
    counts.put("totalUsers", count("SELECT COUNT(*) FROM users"));
    counts.put("disabledUsers", count("SELECT COUNT(*) FROM users WHERE account_status='disabled'"));
    counts.put("activeRentals", count("SELECT COUNT(*) FROM rentals WHERE status='active'"));
    counts.put("pendingPayments", count("SELECT COUNT(*) FROM invoices WHERE payment_status='pending'"));
    counts.put("openSupportTickets", count("SELECT COUNT(*) FROM support_tickets WHERE status<>'resolved'"));
    counts.put("pendingAppointments", count("SELECT COUNT(*) FROM appointments WHERE status='pending'"));
    return counts;
  }

  private long count(String sql) {
    return Objects.requireNonNull(db.jdbc.queryForObject(sql, Long.class));
  }

  public Map<String, Object> list(Actor actor, String status, String query, int page, int size) {
    actor.admin();
    if (!status.equals("all") && !STATUSES.contains(status)) throw ApiException.bad(
      "Trạng thái kiểm duyệt không hợp lệ."
    );
    page = Math.max(1, Math.min(page, 100000));
    size = Math.max(1, Math.min(size, 50));
    String where = "WHERE 1=1 ";
    List<Object> args = new ArrayList<>();
    if (!status.equals("all")) {
      where += "AND r.review_status=? ";
      args.add(status);
    }
    if (query != null && !query.isBlank()) {
      where += "AND (r.title LIKE ? OR r.address LIKE ? OR u.name LIKE ? OR u.email LIKE ?) ";
      String term = "%" + query.trim() + "%";
      args.addAll(List.of(term, term, term, term));
    }
    long total = Objects.requireNonNull(
      db.jdbc.queryForObject(
        "SELECT COUNT(*) FROM rooms r JOIN users u ON u.id=r.owner_id " + where,
        Long.class,
        args.toArray()
      )
    );
    args.add(size);
    args.add((page - 1) * size);
    var rows = db.rows(
      SELECT + where + "ORDER BY r.updated_at DESC,r.id DESC LIMIT ? OFFSET ?",
      args.toArray()
    );
    for (var row : rows) row.put("checks", checks(number(row, "id")));
    return Map.of("items", rows, "total", total, "page", page, "size", size);
  }

  public Map<String, Object> detail(long id, Actor actor) {
    actor.admin();
    var room = db.one(SELECT + "WHERE r.id=?", id);
    room.put(
      "amenities",
      db.jdbc.queryForList(
        "SELECT amenity FROM room_amenities WHERE room_id=? ORDER BY amenity",
        String.class,
        id
      )
    );
    room.put("checks", checks(id));
    room.put("history", history(id));
    return room;
  }

  public Map<String, Object> ownerReview(long id, Actor actor) {
    var room = db.one(SELECT + "WHERE r.id=?", id);
    if (
      !actor.role().equals("admin") && number(room, "ownerId") != actor.id()
    ) throw ApiException.forbidden();
    var result = new LinkedHashMap<String, Object>();
    for (String key : List.of(
      "id",
      "reviewStatus",
      "reviewNote",
      "submissionVersion",
      "reviewedAt"
    ))
      result.put(key, room.get(key));
    result.put("checks", checks(id));
    result.put("history", history(id));
    return result;
  }

  public List<Map<String, Object>> checks(long id) {
    return checks(id, false);
  }

  private List<Map<String, Object>> checks(long id, boolean deciding) {
    var room = db.one(
      "SELECT title,address,district,price,area,description,image,map_url AS mapUrl FROM rooms WHERE id=?",
      id
    );
    var checks = new ArrayList<Map<String, Object>>();
    if (string(room, "title").trim().length() < 12) checks.add(
      flag("short_title", "warning", "Tiêu đề ngắn; cần kiểm tra khả năng mô tả phòng.")
    );
    if (string(room, "description").trim().length() < 60) checks.add(
      flag(
        "short_description",
        "warning",
        "Mô tả dưới 60 ký tự, có thể chưa đủ thông tin cho người thuê."
      )
    );
    long unitPrice = number(room, "price") / Math.max(1, number(room, "area"));
    if (unitPrice < 20000 || unitPrice > 500000) checks.add(
      flag(
        "unusual_price",
        "warning",
        "Tỷ lệ giá thuê trên diện tích nằm ngoài khoảng tham khảo 20.000–500.000 đ/m². Cần xem lại thông tin."
      )
    );
    long duplicates = Objects.requireNonNull(
      db.jdbc.queryForObject(
        "SELECT COUNT(*) FROM rooms WHERE id<>? AND LOWER(TRIM(title))=LOWER(TRIM(?)) AND LOWER(TRIM(address))=LOWER(TRIM(?)) AND district=?",
        Long.class,
        id,
        room.get("title"),
        room.get("address"),
        room.get("district")
      )
    );
    if (duplicates > 0) checks.add(
      flag(
        "duplicate_listing",
        "warning",
        "Có " + duplicates + " tin khác trùng tiêu đề, địa chỉ và khu vực."
      )
    );
    long sharedImage = Objects.requireNonNull(
      db.jdbc.queryForObject(
        "SELECT COUNT(*) FROM rooms WHERE id<>? AND image=?",
        Long.class,
        id,
        room.get("image")
      )
    );
    if (sharedImage > 0) checks.add(
      flag(
        "shared_image",
        "info",
        "Ảnh đang được dùng ở " + sharedImage + " tin khác. Đây chỉ là dấu hiệu tham khảo."
      )
    );
    var decisions = db.rows(
      // A submission may have opened a repeatable-read snapshot before obtaining the room lock.
      // Read the latest committed decision when deciding, so a concurrent admin hold is preserved.
      "SELECT action,reason FROM room_reviews WHERE room_id=? AND action IN ('approved','rejected','hidden') ORDER BY id DESC LIMIT 1" +
        (deciding ? " FOR UPDATE" : ""),
      id
    );
    if (
      !decisions.isEmpty() &&
      Set.of("rejected", "hidden").contains(string(decisions.getFirst(), "action"))
    ) checks.add(
      flag(
        "manual_review_required",
        "warning",
        "Tin từng bị quản trị viên từ chối hoặc ẩn; cần được xét lại. Lý do: " +
          string(decisions.getFirst(), "reason")
      )
    );
    return checks;
  }

  private Map<String, Object> flag(String code, String level, String message) {
    return Map.of("code", code, "level", level, "message", message);
  }

  private List<Map<String, Object>> history(long id) {
    var events = db.rows(
      "SELECT h.id,h.action,h.reason,h.submission_version AS submissionVersion,h.snapshot,h.created_at AS createdAt,COALESCE(u.name,'Hệ thống') AS actor,COALESCE(u.role,'system') AS actorRole FROM room_reviews h LEFT JOIN users u ON u.id=h.actor_id WHERE h.room_id=? ORDER BY h.id DESC",
      id
    );
    for (var event : events)
      try {
        event.put("snapshot", mapper.readTree(string(event, "snapshot")));
      } catch (JsonProcessingException error) {
        throw new IllegalStateException("Invalid review snapshot", error);
      }
    return events;
  }

  @Transactional
  public void recordSubmission(long id, Actor actor, String reason) {
    record(id, actor, "submitted", reason);
    autoReviewPending(id);
  }

  @Transactional
  public boolean autoReviewPending(long id) {
    var room = db.one("SELECT review_status,owner_id AS ownerId,title FROM rooms WHERE id=? FOR UPDATE", id);
    if (
      !string(room, "review_status").equals("pending") || !checks(id, true).isEmpty()
    ) return false;
    String reason =
      "Hệ thống tự động duyệt: tin vượt qua tất cả quy tắc kiểm tra, không có dấu hiệu cần quản trị viên xem lại.";
    db.jdbc.update(
      "UPDATE rooms SET review_status='approved',review_note=?,reviewed_by=NULL,reviewed_at=CURRENT_TIMESTAMP WHERE id=?",
      reason,
      id
    );
    record(id, null, "approved", reason);
    notifications.user(
      number(room, "ownerId"),
      "moderation",
      "Tin phòng đã được duyệt tự động",
      "Tin “" + string(room, "title") + "” đã được duyệt và có thể hiển thị cho người thuê.",
      "rooms"
    );
    return true;
  }

  private void record(long id, Actor actor, String action, String reason) {
    var row = db.one(
      "SELECT id,title,address,district,map_url AS mapUrl,price,area,type,image,description,tag,status,submission_version FROM rooms WHERE id=? FOR UPDATE",
      id
    );
    var snapshot = new LinkedHashMap<String, Object>(row);
    snapshot.put(
      "amenities",
      db.jdbc.queryForList(
        "SELECT amenity FROM room_amenities WHERE room_id=? ORDER BY amenity FOR UPDATE",
        String.class,
        id
      )
    );
    try {
      db.jdbc.update(
        "INSERT INTO room_reviews(room_id,actor_id,action,reason,submission_version,snapshot) VALUES(?,?,?,?,?,?)",
        id,
        actor == null ? null : actor.id(),
        action,
        reason,
        number(row, "submission_version"),
        mapper.writeValueAsString(snapshot)
      );
    } catch (JsonProcessingException error) {
      throw new IllegalStateException("Cannot serialize review snapshot", error);
    }
  }

  @Transactional
  public Map<String, Object> review(long id, Requests.ReviewInput input, Actor actor) {
    actor.admin();
    var room = db.one(
      "SELECT review_status,submission_version,owner_id AS ownerId,title FROM rooms WHERE id=? FOR UPDATE",
      id
    );
    if (number(room, "submission_version") != input.version()) throw conflict(
      "Tin đã được chủ trọ cập nhật. Tải lại nội dung trước khi duyệt."
    );
    String status = string(room, "review_status"),
      action = input.action(),
      reason = input.reason().trim();
    if (
      action.equals("hidden") ? !status.equals("approved") : !status.equals("pending")
    ) throw conflict("Trạng thái tin đã thay đổi. Vui lòng tải lại danh sách.");
    if (!action.equals("approved") && reason.isBlank()) throw ApiException.bad(
      "Cần nhập lý do khi từ chối hoặc ẩn tin."
    );
    db.jdbc.update(
      "UPDATE rooms SET review_status=?,review_note=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=?",
      action,
      reason,
      actor.id(),
      id
    );
    record(id, actor, action, reason);
    String decision = action.equals("approved") ? "đã được duyệt" : action.equals("rejected") ? "đã bị từ chối" : "đã bị ẩn";
    notifications.user(
      number(room, "ownerId"),
      "moderation",
      action.equals("approved") ? "Tin phòng đã được duyệt" : "Tin phòng đã được cập nhật trạng thái",
      "Tin “" + string(room, "title") + "” " + decision + (reason.isBlank() ? "." : ". Lý do: " + reason),
      "rooms"
    );
    return detail(id, actor);
  }

  @Transactional
  public Map<String, Object> resubmit(long id, Actor actor) {
    actor.landlord();
    var room = db.one("SELECT owner_id,review_status FROM rooms WHERE id=? FOR UPDATE", id);
    if (number(room, "owner_id") != actor.id()) throw ApiException.forbidden();
    if (!Set.of("rejected", "hidden").contains(string(room, "review_status"))) throw conflict(
      "Chỉ gửi duyệt lại tin bị từ chối hoặc đã ẩn."
    );
    db.jdbc.update(
      "UPDATE rooms SET review_status='pending',review_note=NULL,reviewed_by=NULL,reviewed_at=NULL,submission_version=submission_version+1 WHERE id=?",
      id
    );
    recordSubmission(id, actor, "Chủ trọ gửi duyệt lại.");
    notifications.role(
      "admin",
      "moderation",
      "Tin phòng được gửi duyệt lại",
      "Chủ trọ gửi tin phòng " + id + " để quản trị viên xem lại.",
      "rooms"
    );
    return ownerReview(id, actor);
  }

  private ApiException conflict(String message) {
    return new ApiException(HttpStatus.CONFLICT, message);
  }
}
