package vn.trovui.service;

import static vn.trovui.common.Database.*;

import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.trovui.common.ApiException;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;

@Service
public class RoomService {

  private final Database db;
  private final ModerationService moderation;
  private static final String SELECT =
    "SELECT id,owner_id AS ownerId,code,title,address,district,price,area,type,image,tag,status,description,review_status AS reviewStatus,review_note AS reviewNote,submission_version AS submissionVersion,reviewed_at AS reviewedAt FROM rooms ";

  RoomService(Database db, ModerationService moderation) {
    this.db = db;
    this.moderation = moderation;
  }

  @Transactional(readOnly = true)
  public List<Map<String, Object>> search(
    Actor actor,
    String query,
    String district,
    Long minPrice,
    Long maxPrice,
    Integer minArea,
    String type,
    List<String> amenities,
    int size,
    int offset,
    boolean mine
  ) {
    if (mine) actor.landlord();
    StringBuilder sql = new StringBuilder(SELECT).append(
      mine ? "WHERE owner_id=? " : "WHERE status='available' AND review_status='approved' "
    );
    List<Object> args = new ArrayList<>();
    if (mine) args.add(actor.id());
    if (query != null && !query.isBlank()) {
      sql.append("AND (title LIKE ? OR address LIKE ? OR district LIKE ?) ");
      String term = "%" + query.trim() + "%";
      args.addAll(List.of(term, term, term));
    }
    if (district != null && !district.isBlank()) {
      sql.append("AND district=? ");
      args.add(district);
    }
    if (minPrice != null) {
      sql.append("AND price>=? ");
      args.add(minPrice);
    }
    if (maxPrice != null) {
      sql.append("AND price<=? ");
      args.add(maxPrice);
    }
    if (minArea != null) {
      sql.append("AND area>=? ");
      args.add(minArea);
    }
    if (type != null && !type.isBlank()) {
      sql.append("AND type=? ");
      args.add(type);
    }
    for (String amenity : amenities.stream().limit(10).toList()) {
      sql.append(
        "AND EXISTS(SELECT 1 FROM room_amenities ra WHERE ra.room_id=rooms.id AND ra.amenity=?) "
      );
      args.add(amenity);
    }
    sql.append("ORDER BY id DESC LIMIT ? OFFSET ?");
    args.add(Math.max(1, Math.min(size, 100)));
    args.add(Math.max(0, offset));
    return db
      .rows(sql.toString(), args.toArray())
      .stream()
      .map(row -> decorate(row, actor))
      .toList();
  }

  Map<String, Object> decorate(Map<String, Object> row, Actor actor) {
    long id = number(row, "id");
    row.put("ownerManaged", actor != null && number(row, "ownerId") == actor.id());
    row.put(
      "amenities",
      db.jdbc.queryForList(
        "SELECT amenity FROM room_amenities WHERE room_id=? ORDER BY amenity",
        String.class,
        id
      )
    );
    if (actor == null || (!actor.role().equals("admin") && number(row, "ownerId") != actor.id())) {
      row.remove("reviewNote");
      row.remove("reviewedAt");
    }
    return row;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> get(long id, Actor actor) {
    var room = db.one(SELECT + "WHERE id=?", id);
    if (
      !("available".equals(room.get("status")) && "approved".equals(room.get("reviewStatus"))) &&
      (actor == null || !actor.role().equals("admin")) &&
      (actor == null || number(room, "ownerId") != actor.id()) &&
      (actor == null ||
        db.jdbc.queryForObject(
          "SELECT COUNT(*) FROM rentals WHERE room_id=? AND tenant_id=?",
          Integer.class,
          id,
          actor.id()
        ) == 0)
    ) throw ApiException.missing();
    return decorate(room, actor);
  }

  public void owns(long id, Actor actor) {
    actor.landlord();
    if (
      number(db.one("SELECT owner_id FROM rooms WHERE id=?", id), "owner_id") != actor.id()
    ) throw ApiException.forbidden();
  }

  @Transactional
  public Map<String, Object> create(Requests.RoomInput input, Actor actor) {
    actor.landlord();
    if ("occupied".equals(input.status())) throw ApiException.bad(
      "Hãy tạo hợp đồng để chuyển phòng sang trạng thái đang thuê."
    );
    db.one("SELECT id FROM users WHERE id=? FOR UPDATE", actor.id());
    long nextCode = db.jdbc.queryForObject(
      "SELECT COALESCE(MAX(CAST(SUBSTRING(code,2) AS UNSIGNED)),0)+1 FROM rooms WHERE owner_id=?",
      Long.class,
      actor.id()
    );
    long id = db.insert(
      "INSERT INTO rooms(owner_id,code,title,address,district,price,area,type,image,tag,status,description) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
      actor.id(),
      String.format(Locale.ROOT, "P%03d", nextCode),
      input.title().trim(),
      input.address().trim(),
      input.district().trim(),
      input.price(),
      input.area(),
      input.type(),
      input.image(),
      input.tag(),
      input.status(),
      input.description().trim()
    );
    amenities(id, input.amenities());
    moderation.recordSubmission(id, actor, "Chủ trọ đăng tin mới.");
    return get(id, actor);
  }

  @Transactional
  public Map<String, Object> update(long id, Requests.RoomInput input, Actor actor) {
    owns(id, actor);
    var original = db.one(SELECT + "WHERE id=? FOR UPDATE", id);
    boolean changed = materialChanged(id, original, input);
    boolean active = !db
      .rows("SELECT id FROM rentals WHERE room_id=? AND status='active' FOR UPDATE", id)
      .isEmpty();
    if (active != "occupied".equals(input.status())) throw ApiException.bad(
      active
        ? "Phòng có hợp đồng đang thuê. Kết thúc hợp đồng trước khi đổi trạng thái."
        : "Tạo hợp đồng trước khi đánh dấu đang thuê."
    );
    db.jdbc.update(
      "UPDATE rooms SET title=?,address=?,district=?,price=?,area=?,type=?,image=?,tag=?,status=?,description=? WHERE id=?",
      input.title().trim(),
      input.address().trim(),
      input.district().trim(),
      input.price(),
      input.area(),
      input.type(),
      input.image(),
      input.tag(),
      input.status(),
      input.description().trim(),
      id
    );
    amenities(id, input.amenities());
    if (changed) {
      db.jdbc.update(
        "UPDATE rooms SET review_status='pending',review_note=NULL,reviewed_by=NULL,reviewed_at=NULL,submission_version=submission_version+1 WHERE id=?",
        id
      );
      moderation.recordSubmission(id, actor, "Chủ trọ cập nhật nội dung tin; cần kiểm duyệt lại.");
    }
    return get(id, actor);
  }

  private boolean materialChanged(long id, Map<String, Object> room, Requests.RoomInput input) {
    return (
      !Objects.equals(room.get("title"), input.title().trim()) ||
      !Objects.equals(room.get("address"), input.address().trim()) ||
      !Objects.equals(room.get("district"), input.district().trim()) ||
      number(room, "price") != input.price() ||
      number(room, "area") != input.area() ||
      !Objects.equals(room.get("type"), input.type()) ||
      !Objects.equals(room.get("image"), input.image()) ||
      !Objects.equals(room.get("tag"), input.tag()) ||
      !Objects.equals(room.get("description"), input.description().trim()) ||
      !new HashSet<>(
        db.jdbc.queryForList(
          "SELECT amenity FROM room_amenities WHERE room_id=? FOR UPDATE",
          String.class,
          id
        )
      ).equals(new HashSet<>(input.amenities()))
    );
  }

  void amenities(long id, List<String> values) {
    db.jdbc.update("DELETE FROM room_amenities WHERE room_id=?", id);
    for (String value : new LinkedHashSet<>(values))
      db.jdbc.update("INSERT INTO room_amenities(room_id,amenity) VALUES(?,?)", id, value);
  }

  public List<Long> favorites(Actor actor) {
    actor.tenant();
    return db.jdbc.queryForList(
      "SELECT room_id FROM favorites WHERE user_id=? ORDER BY room_id",
      Long.class,
      actor.id()
    );
  }

  @Transactional
  public void favorite(long id, Actor actor, boolean save) {
    actor.tenant();
    if (save) {
      get(id, actor);
      db.jdbc.update(
        "INSERT INTO favorites(user_id,room_id) VALUES(?,?) ON DUPLICATE KEY UPDATE room_id=room_id",
        actor.id(),
        id
      );
    } else db.jdbc.update("DELETE FROM favorites WHERE user_id=? AND room_id=?", actor.id(), id);
  }
}
