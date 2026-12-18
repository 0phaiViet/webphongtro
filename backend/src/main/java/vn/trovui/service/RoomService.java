package vn.trovui.service;

import static vn.trovui.common.Database.*;

import java.util.*;
import java.net.URI;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.trovui.common.ApiException;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;

@Service
public class RoomService {

  private final Database db;
  private final ModerationService moderation;
  private final NotificationService notifications;
  private static final String SELECT =
    "SELECT id,owner_id AS ownerId,code,title,address,district,map_url AS mapUrl,price,area,type,image,tag,status,description,review_status AS reviewStatus,review_note AS reviewNote,submission_version AS submissionVersion,reviewed_at AS reviewedAt FROM rooms ";
  private static final String DETAIL_SELECT =
    "SELECT r.id,r.owner_id AS ownerId,r.code,r.title,r.address,r.district,r.map_url AS mapUrl,r.price,r.area,r.type,r.image,r.tag,r.status,r.description,r.review_status AS reviewStatus,r.review_note AS reviewNote,r.submission_version AS submissionVersion,r.reviewed_at AS reviewedAt,u.name AS ownerName,u.phone AS ownerPhone FROM rooms r JOIN users u ON u.id=r.owner_id ";

  RoomService(Database db, ModerationService moderation, NotificationService notifications) {
    this.db = db;
    this.moderation = moderation;
    this.notifications = notifications;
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
      sql.append("AND district LIKE ? ");
      args.add("%" + district.trim() + "%");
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
    List<Map<String, Object>> images = db.rows(
      "SELECT id,is_thumbnail AS thumbnail FROM room_images WHERE room_id=? ORDER BY sort_order,id",
      id
    );
    for (Map<String, Object> image : images) {
      long imageId = number(image, "id");
      image.put("url", "/api/rooms/" + id + "/images/" + imageId);
    }
    row.put("images", images);
    images.stream().filter(i -> Boolean.TRUE.equals(i.get("thumbnail"))).findFirst().ifPresent(i ->
      row.put("image", i.get("url"))
    );
    if (actor == null || (!actor.role().equals("admin") && number(row, "ownerId") != actor.id())) {
      row.remove("reviewNote");
      row.remove("reviewedAt");
    }
    return row;
  }

  @Transactional(readOnly = true)
  public Map<String, Object> get(long id, Actor actor) {
    var room = db.one(DETAIL_SELECT + "WHERE r.id=?", id);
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
  public Map<String, Object> create(Requests.RoomInput input, Actor actor, List<MultipartFile> uploads, List<Requests.RoomImageRef> manifest, int thumbnailIndex) {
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
      "INSERT INTO rooms(owner_id,code,title,address,district,price,area,type,image,tag,status,description,map_url) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
      actor.id(),
      String.format(Locale.ROOT, "P%03d", nextCode),
      input.title().trim(),
      input.address().trim(),
      input.district().trim(),
      input.price(),
      input.area(),
      input.type(),
      "",
      input.tag(),
      input.status(),
      input.description().trim(),
      validatedMapUrl(input.mapUrl())
    );
    saveImages(id, manifest, uploads, thumbnailIndex);
    amenities(id, input.amenities());
    moderation.recordSubmission(id, actor, "Chủ trọ đăng tin mới.");
    var created = get(id, actor);
    if ("pending".equals(created.get("reviewStatus"))) notifications.role(
      "admin",
      "moderation",
      "Tin phòng cần quản trị viên xem lại",
      "Tin “" + input.title().trim() + "” có dấu hiệu cần kiểm tra.",
      "rooms"
    );
    return created;
  }

  @Transactional
  public Map<String, Object> update(long id, Requests.RoomInput input, Actor actor, List<MultipartFile> uploads, List<Requests.RoomImageRef> manifest, int thumbnailIndex) {
    owns(id, actor);
    var original = db.one(SELECT + "WHERE id=? FOR UPDATE", id);
    boolean changed = materialChanged(id, original, input);
    changed |= saveImages(id, manifest, uploads, thumbnailIndex);
    boolean active = !db
      .rows("SELECT id FROM rentals WHERE room_id=? AND status='active' FOR UPDATE", id)
      .isEmpty();
    if (active != "occupied".equals(input.status())) throw ApiException.bad(
      active
        ? "Phòng có hợp đồng đang thuê. Kết thúc hợp đồng trước khi đổi trạng thái."
        : "Tạo hợp đồng trước khi đánh dấu đang thuê."
    );
    db.jdbc.update(
      "UPDATE rooms SET title=?,address=?,district=?,price=?,area=?,type=?,tag=?,status=?,description=?,map_url=? WHERE id=?",
      input.title().trim(),
      input.address().trim(),
      input.district().trim(),
      input.price(),
      input.area(),
      input.type(),
      input.tag(),
      input.status(),
      input.description().trim(),
      validatedMapUrl(input.mapUrl()),
      id
    );
    amenities(id, input.amenities());
    if (changed) {
      db.jdbc.update(
        "UPDATE rooms SET review_status='pending',review_note=NULL,reviewed_by=NULL,reviewed_at=NULL,submission_version=submission_version+1 WHERE id=?",
        id
      );
      moderation.recordSubmission(id, actor, "Chủ trọ cập nhật nội dung tin; cần kiểm duyệt lại.");
      notifications.role(
        "admin",
        "moderation",
        "Tin phòng đã cập nhật, cần xem lại",
        "Tin “" + input.title().trim() + "” đã thay đổi và đang chờ kiểm duyệt.",
        "rooms"
      );
    }
    return get(id, actor);
  }

  private boolean materialChanged(long id, Map<String, Object> room, Requests.RoomInput input) {
    return (
      !Objects.equals(room.get("title"), input.title().trim()) ||
      !Objects.equals(room.get("address"), input.address().trim()) ||
      !Objects.equals(room.get("district"), input.district().trim()) ||
      !Objects.equals(room.get("mapUrl"), validatedMapUrl(input.mapUrl())) ||
      number(room, "price") != input.price() ||
      number(room, "area") != input.area() ||
      !Objects.equals(room.get("type"), input.type()) ||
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

  private String validatedMapUrl(String value) {
    if (value == null || value.isBlank()) return null;
    try {
      URI uri = URI.create(value.trim());
      String host = Objects.toString(uri.getHost(), "").toLowerCase(Locale.ROOT);
      String path = Objects.toString(uri.getPath(), "");
      boolean googleMaps = host.equals("maps.app.goo.gl") ||
        (host.equals("goo.gl") && path.startsWith("/maps")) ||
        host.equals("maps.google.com") ||
        ((host.equals("google.com") || host.equals("www.google.com")) && (path.equals("/maps") || path.startsWith("/maps/") || path.equals("/url")));
      if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getUserInfo() != null || (uri.getPort() != -1 && uri.getPort() != 443) || !googleMaps) throw ApiException.bad("Hãy nhập liên kết chia sẻ HTTPS từ Google Maps.");
      return uri.toASCIIString();
    } catch (IllegalArgumentException e) {
      throw ApiException.bad("Liên kết Google Maps không hợp lệ.");
    }
  }

  private boolean saveImages(long roomId, List<Requests.RoomImageRef> manifest, List<MultipartFile> uploads, int thumbnailIndex) {
    if (manifest == null || manifest.size() < 4 || manifest.size() > 10) throw ApiException.bad("Mỗi phòng cần từ 4 đến 10 ảnh.");
    uploads = uploads == null ? List.of() : uploads;
    if (uploads.size() > 10 || thumbnailIndex < 0 || thumbnailIndex >= manifest.size()) throw ApiException.bad("Danh sách ảnh hoặc ảnh đại diện không hợp lệ.");
    List<Long> previous = db.jdbc.queryForList("SELECT id FROM room_images WHERE room_id=? ORDER BY sort_order,id", Long.class, roomId);
    Long previousThumbnail = db.jdbc.query("SELECT id FROM room_images WHERE room_id=? AND is_thumbnail=1", rs -> rs.next() ? rs.getLong(1) : null, roomId);
    Set<Long> retained = new HashSet<>();
    Set<Integer> usedUploads = new HashSet<>();
    List<Long> orderedIds = new ArrayList<>();
    boolean changed = false;
    long totalBytes = 0;
    for (int i = 0; i < manifest.size(); i++) {
      var ref = manifest.get(i);
      if (ref == null || (ref.existingId() == null) == (ref.uploadIndex() == null)) throw ApiException.bad("Thứ tự ảnh không hợp lệ.");
      long imageId;
      if (ref.existingId() != null) {
        imageId = ref.existingId();
        if (!retained.add(imageId) || db.rows("SELECT id FROM room_images WHERE id=? AND room_id=?", imageId, roomId).isEmpty()) throw ApiException.bad("Ảnh đã chọn không thuộc phòng này.");
      } else {
        int uploadIndex = ref.uploadIndex();
        if (uploadIndex < 0 || uploadIndex >= uploads.size() || !usedUploads.add(uploadIndex)) throw ApiException.bad("Tệp ảnh tải lên không hợp lệ.");
        MultipartFile file = uploads.get(uploadIndex);
        byte[] bytes;
        try { bytes = file.getBytes(); } catch (IOException e) { throw ApiException.bad("Không đọc được tệp ảnh."); }
        if (bytes.length == 0 || bytes.length > 350_000) throw ApiException.bad("Mỗi ảnh sau khi tối ưu phải nhỏ hơn 350 KB.");
        totalBytes += bytes.length;
        if (totalBytes > 3_500_000) throw ApiException.bad("Tổng dung lượng ảnh tối đa là 3,5 MB.");
        if (!validJpeg(bytes)) throw ApiException.bad("Tệp tải lên phải là ảnh JPEG hợp lệ, tối đa 4000 × 4000 điểm ảnh.");
        imageId = db.insert("INSERT INTO room_images(room_id,sort_order,is_thumbnail,content_type,image_data) VALUES(?,?,?, 'image/jpeg',?)", roomId, i, i == thumbnailIndex, bytes);
        changed = true;
      }
      orderedIds.add(imageId);
      if (ref.existingId() != null) db.jdbc.update("UPDATE room_images SET sort_order=?,is_thumbnail=? WHERE id=? AND room_id=?", i, i == thumbnailIndex, imageId, roomId);
    }
    if (usedUploads.size() != uploads.size()) throw ApiException.bad("Có tệp ảnh chưa được đưa vào danh sách.");
    Long nextThumbnail = orderedIds.get(thumbnailIndex);
    if (!previous.equals(orderedIds) || !Objects.equals(previousThumbnail, nextThumbnail)) changed = true;
    if (previous.size() != retained.size()) changed = true;
    for (Long oldId : previous) if (!retained.contains(oldId)) db.jdbc.update("DELETE FROM room_images WHERE id=? AND room_id=?", oldId, roomId);
    long thumbnailId = nextThumbnail;
    db.jdbc.update("UPDATE room_images SET is_thumbnail=CASE WHEN id=? THEN 1 ELSE 0 END WHERE room_id=?", thumbnailId, roomId);
    db.jdbc.update("UPDATE rooms SET image=? WHERE id=?", "/api/rooms/" + roomId + "/images/" + thumbnailId, roomId);
    return changed;
  }

  private boolean validJpeg(byte[] bytes) {
    if (bytes.length < 3 || (bytes[0] & 0xff) != 0xff || (bytes[1] & 0xff) != 0xd8 || (bytes[2] & 0xff) != 0xff) return false;
    try (ImageInputStream stream = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
      if (stream == null) return false;
      Iterator<ImageReader> readers = ImageIO.getImageReaders(stream);
      if (!readers.hasNext()) return false;
      ImageReader reader = readers.next();
      try {
        reader.setInput(stream, true, true);
        int width = reader.getWidth(0), height = reader.getHeight(0);
        return width > 0 && height > 0 && width <= 4000 && height <= 4000 && (long) width * height <= 12_000_000L;
      } finally { reader.dispose(); }
    } catch (IOException e) { return false; }
  }

  @Transactional(readOnly = true)
  public Map<String, Object> image(long roomId, long imageId, Actor actor) {
    get(roomId, actor);
    return db.one("SELECT content_type AS contentType,image_data AS imageData FROM room_images WHERE id=? AND room_id=?", imageId, roomId);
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
