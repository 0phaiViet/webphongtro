package vn.trovui.service;

import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.trovui.common.ApiException;
import vn.trovui.common.Database;
import vn.trovui.common.Database.Actor;
import vn.trovui.dto.Requests;

@Service
public class AdminUserService {

  private final Database db;
  private static final Set<String> ROLES = Set.of("tenant", "landlord", "admin");
  private static final Set<String> STATUSES = Set.of("all", "active", "disabled");

  AdminUserService(Database db) {
    this.db = db;
  }

  public Map<String, Object> list(
    Actor actor,
    String query,
    String role,
    String status,
    int page,
    int size
  ) {
    actor.admin();
    if (!role.equals("all") && !ROLES.contains(role)) throw ApiException.bad("Vai trò không hợp lệ.");
    if (!STATUSES.contains(status)) throw ApiException.bad("Trạng thái tài khoản không hợp lệ.");
    page = Math.max(1, Math.min(page, 100000));
    size = Math.max(1, Math.min(size, 50));
    String where = "WHERE 1=1 ";
    List<Object> args = new ArrayList<>();
    if (!role.equals("all")) { where += "AND u.role=? "; args.add(role); }
    if (!status.equals("all")) { where += "AND u.account_status=? "; args.add(status); }
    if (query != null && !query.isBlank()) {
      where += "AND (u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?) ";
      String term = "%" + query.trim() + "%";
      args.addAll(List.of(term, term, term));
    }
    long total = Objects.requireNonNull(db.jdbc.queryForObject(
      "SELECT COUNT(*) FROM users u " + where,
      Long.class,
      args.toArray()
    ));
    args.add(size);
    args.add((page - 1) * size);
    List<Map<String, Object>> users = db.rows(
      "SELECT u.id,u.name,u.email,u.phone,u.role,u.account_status AS accountStatus,u.created_at AS createdAt," +
        "(SELECT COUNT(*) FROM rooms r WHERE r.owner_id=u.id) AS roomCount," +
        "(SELECT COUNT(*) FROM rentals l WHERE l.tenant_id=u.id AND l.status='active') AS activeRentals " +
        "FROM users u " + where + "ORDER BY u.created_at DESC,u.id DESC LIMIT ? OFFSET ?",
      args.toArray()
    );
    return Map.of("items", users, "total", total, "page", page, "size", size);
  }

  @Transactional
  public Map<String, Object> changeStatus(long userId, Requests.AdminUserStatusInput input, Actor actor) {
    actor.admin();
    if (userId == actor.id()) throw ApiException.bad("Không thể thay đổi trạng thái tài khoản đang đăng nhập.");
    String targetRole = db.jdbc.query(
      "SELECT role FROM users WHERE id=?",
      (rs, row) -> rs.getString("role"),
      userId
    ).stream().findFirst().orElseThrow(ApiException::missing);
    if ("admin".equals(targetRole)) throw ApiException.forbidden();
    db.jdbc.update("UPDATE users SET account_status=? WHERE id=?", input.status(), userId);
    if (input.status().equals("disabled")) {
      db.jdbc.update("UPDATE mobile_access_tokens SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL", userId);
    }
    db.jdbc.update(
      "INSERT INTO admin_action_logs(actor_id,target_user_id,action,reason) VALUES(?,?,?,?)",
      actor.id(), userId, "account_" + input.status(), input.reason().trim()
    );
    return Map.of("id", userId, "status", input.status());
  }

  public List<Map<String, Object>> actions(long userId, Actor actor) {
    actor.admin();
    return db.rows(
      "SELECT a.id,a.action,a.reason,a.created_at AS createdAt,admin.name AS adminName,admin.email AS adminEmail " +
        "FROM admin_action_logs a JOIN users admin ON admin.id=a.actor_id WHERE a.target_user_id=? ORDER BY a.id DESC LIMIT 100",
      userId
    );
  }

  public Map<String, Object> userDetail(long userId, Actor actor) {
    actor.admin();
    var user = db.one(
      "SELECT id,name,email,phone,role,account_status AS accountStatus,created_at AS createdAt FROM users WHERE id=?",
      userId
    );
    user.put("actions", actions(userId, actor));
    return user;
  }
}
