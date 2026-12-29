package vn.trovui.service;

import static vn.trovui.common.Database.*;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.trovui.common.ApiException;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;

@Service
public class InvoiceService {

  final Database db;
  final RentalService rentals;
  final NotificationService notifications;
  private static final String SELECT =
    "SELECT i.id,i.rental_id AS rentalId,r.title AS room,r.code AS roomCode,u.name AS tenant,l.tenant_id AS tenantId,r.owner_id AS ownerId,i.month,i.rent,i.electricity_previous AS electricityPrevious,i.electricity_current AS electricityCurrent,i.electricity_rate AS electricityRate,i.water_previous AS waterPrevious,i.water_current AS waterCurrent,i.water_rate AS waterRate,i.service,i.total,CASE WHEN i.status='paid' THEN 'paid' WHEN i.payment_status='pending' THEN 'pending_review' WHEN i.payment_status='rejected' THEN 'payment_rejected' ELSE 'unpaid' END AS status,i.payment_status AS paymentStatus,i.paid_at AS paidAt FROM invoices i JOIN rentals l ON l.id=i.rental_id JOIN rooms r ON r.id=l.room_id JOIN users u ON u.id=l.tenant_id ";

  InvoiceService(Database db, RentalService rentals, NotificationService notifications) {
    this.db = db;
    this.rentals = rentals;
    this.notifications = notifications;
  }

  public List<Map<String, Object>> list(Actor actor) {
    return db.rows(
      SELECT +
        "WHERE " +
        (actor.role().equals("landlord") ? "r.owner_id=?" : "l.tenant_id=?") +
        " ORDER BY i.month DESC,i.id",
      actor.id()
    );
  }

  public Map<String, Object> get(String id, Actor actor) {
    var row = db.one(SELECT + "WHERE i.id=?", id);
    if (
      number(row, "ownerId") != actor.id() && number(row, "tenantId") != actor.id()
    ) throw ApiException.forbidden();
    return row;
  }

  @Transactional
  public Map<String, Object> create(Requests.InvoiceInput input, Actor actor) {
    actor.landlord();
    var rental = rentals.get(input.rentalId(), actor);
    if (number(rental, "ownerId") != actor.id()) throw ApiException.forbidden();
    if (!"active".equals(rental.get("status"))) throw ApiException.bad(
      "Ch\u1ec9 l\u1eadp h\u00f3a \u0111\u01a1n sau khi h\u1ee3p \u0111\u1ed3ng thu\u00ea \u0111\u00e3 c\u00f3 hi\u1ec7u l\u1ef1c."
    );
    db.one("SELECT id FROM rentals WHERE id=? FOR UPDATE", input.rentalId());
    var month = YearMonth.parse(input.month());
    if (month.getYear() < 2000 || month.getYear() > 2100) throw ApiException.bad(
      "Kỳ thu phải nằm trong năm 2000–2100."
    );
    if (
      month.isBefore(YearMonth.from(LocalDate.parse(rental.get("startDate").toString()))) ||
      month.isAfter(YearMonth.from(LocalDate.parse(rental.get("endDate").toString())))
    ) throw ApiException.bad("Kỳ thu phải nằm trong thời hạn hợp đồng.");
    var previous = db.rows(
      "SELECT electricity_current,water_current FROM invoices WHERE rental_id=? AND month<? ORDER BY month DESC LIMIT 1",
      input.rentalId(),
      month.toString()
    );
    int electricityPrevious = previous.isEmpty()
      ? Objects.requireNonNullElse(input.electricityPrevious(), -1)
      : (int) number(previous.getFirst(), "electricity_current");
    int waterPrevious = previous.isEmpty()
      ? Objects.requireNonNullElse(input.waterPrevious(), -1)
      : (int) number(previous.getFirst(), "water_current");
    if (electricityPrevious < 0 || waterPrevious < 0) throw ApiException.bad(
      "H\u00f3a đ\u01a1n đ\u1ea7u ti\u00ean c\u1ea7n nh\u1eadp ch\u1ec9 s\u1ed1 đi\u1ec7n v\u00e0 n\u01b0\u1edbc c\u0169."
    );
    if (
      input.electricityCurrent() < electricityPrevious ||
      input.waterCurrent() < waterPrevious
    ) throw ApiException.bad("Ch\u1ec9 s\u1ed1 m\u1edbi ph\u1ea3i l\u1edbn h\u01a1n ho\u1eb7c b\u1eb1ng ch\u1ec9 s\u1ed1 c\u0169.");
    var next = db.rows(
      "SELECT electricity_previous,water_previous FROM invoices WHERE rental_id=? AND month=?",
      input.rentalId(),
      month.plusMonths(1).toString()
    );
    if (
      !next.isEmpty() &&
      (number(next.getFirst(), "electricity_previous") != input.electricityCurrent() ||
        number(next.getFirst(), "water_previous") != input.waterCurrent())
    ) throw ApiException.bad("Chỉ số mới phải khớp chỉ số cũ của tháng sau.");
    long rent = number(rental, "rent"),
      service = number(rental, "service"),
      electricRate = number(rental, "electricityRate"),
      waterRate = number(rental, "waterRate");
    long total = calculate(
      rent,
      service,
      electricityPrevious,
      input.electricityCurrent(),
      electricRate,
      waterPrevious,
      input.waterCurrent(),
      waterRate
    );
    String id = "HD-" + input.month().replace("-", "") + "-" + input.rentalId();
    db.jdbc.update(
      "INSERT INTO invoices(id,rental_id,month,rent,service,electricity_previous,electricity_current,electricity_rate,water_previous,water_current,water_rate,total) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
      id,
      input.rentalId(),
      input.month(),
      rent,
      service,
      electricityPrevious,
      input.electricityCurrent(),
      electricRate,
      waterPrevious,
      input.waterCurrent(),
      waterRate,
      total
    );
    notifications.user(
      number(rental, "tenantId"),
      "invoice",
      "Nhắc thanh toán tiền phòng",
      "Hóa đơn " + month + " của phòng " + string(rental, "room") + " đã được tạo. Vui lòng kiểm tra và thanh toán " + String.format(Locale.forLanguageTag("vi-VN"), "%,d", total) + " đ.",
      "invoices"
    );
    return get(id, actor);
  }

  public static long calculate(
    long rent,
    long service,
    int previous,
    int current,
    long electricRate,
    int waterPrevious,
    int waterCurrent,
    long waterRate
  ) {
    if (current < previous || waterCurrent < waterPrevious) throw ApiException.bad(
      "Chỉ số không hợp lệ."
    );
    return Math.addExact(
      Math.addExact(rent, service),
      Math.addExact(
        Math.multiplyExact((long) current - previous, electricRate),
        Math.multiplyExact((long) waterCurrent - waterPrevious, waterRate)
      )
    );
  }

  @Transactional
  public Map<String, Object> paid(String id, String note, Actor actor) {
    actor.landlord();
    var invoice = get(id, actor);
    if (number(invoice, "ownerId") != actor.id()) throw ApiException.forbidden();
    var locked = db.one("SELECT status FROM invoices WHERE id=? FOR UPDATE", id);
    if (!"paid".equals(locked.get("status"))) {
      db.jdbc.update(
        "UPDATE invoices SET status='paid',payment_status='approved',paid_at=CURRENT_TIMESTAMP WHERE id=?",
        id
      );
      db.jdbc.update(
        "INSERT INTO payment_events(invoice_id,recorded_by,method,note,amount) VALUES(?,?,'manual',?,?)",
        id,
        actor.id(),
        note.trim(),
        number(invoice, "total")
      );
      notifications.user(
        number(invoice, "tenantId"),
        "payment",
        "Thanh toán đã được ghi nhận",
        "Chủ trọ đã xác nhận thanh toán hóa đơn " + string(invoice, "id") + " của phòng " + string(invoice, "room") + ".",
        "invoices"
      );
    }
    return get(id, actor);
  }

  @Transactional
  public Map<String, Object> submitPaymentConfirmation(String id, Actor actor) {
    actor.tenant();
    var invoice = get(id, actor);
    if (number(invoice, "tenantId") != actor.id()) throw ApiException.forbidden();
    var locked = db.one("SELECT status,payment_status FROM invoices WHERE id=? FOR UPDATE", id);
    if ("paid".equals(locked.get("status"))) throw ApiException.bad(
      "Hóa đơn này đã được xác nhận thanh toán."
    );
    if ("pending".equals(locked.get("payment_status"))) return get(id, actor);
    db.jdbc.update("UPDATE invoices SET payment_status='pending' WHERE id=?", id);
    notifications.user(
      number(invoice, "ownerId"),
      "payment",
      "Người thuê báo đã thanh toán",
      "" + string(invoice, "tenant") + " báo đã thanh toán hóa đơn " + id + " của phòng " + string(invoice, "room") + ". Vui lòng đối chiếu giao dịch.",
      "invoices"
    );
    return get(id, actor);
  }

  @Transactional
  public Map<String, Object> rejectPaymentConfirmation(String id, String note, Actor actor) {
    actor.landlord();
    var invoice = get(id, actor);
    if (number(invoice, "ownerId") != actor.id()) throw ApiException.forbidden();
    var locked = db.one("SELECT payment_status FROM invoices WHERE id=? FOR UPDATE", id);
    if (!"pending".equals(locked.get("payment_status"))) throw ApiException.bad(
      "Hóa đơn này không có yêu cầu xác nhận thanh toán đang chờ duyệt."
    );
    db.jdbc.update("UPDATE invoices SET payment_status='rejected' WHERE id=?", id);
    notifications.user(
      number(invoice, "tenantId"),
      "payment",
      "Chủ trọ chưa xác nhận thanh toán",
      "Yêu cầu thanh toán hóa đơn " + id + " của phòng " + string(invoice, "room") + " chưa được xác nhận. " + note.trim(),
      "invoices"
    );
    return get(id, actor);
  }

  public Map<String, Object> payment(String id, Actor actor) {
    var invoice = get(id, actor);
    var owner = db.one(
      "SELECT bank_bin,bank_account,bank_name FROM users WHERE id=?",
      number(invoice, "ownerId")
    );
    if (owner.get("bank_bin") == null) return Map.of(
      "configured",
      false,
      "message",
      "Chủ trọ chưa cấu hình tài khoản ngân hàng."
    );
    YearMonth month = YearMonth.parse(invoice.get("month").toString());
    String content = qrTransferContent(string(invoice, "roomCode"), month);
    String url =
      "https://img.vietqr.io/image/" +
      owner.get("bank_bin") +
      "-" +
      owner.get("bank_account") +
      "-compact2.png?amount=" +
      number(invoice, "total") +
      "&addInfo=" +
      encode(content) +
      "&accountName=" +
      encode(string(owner, "bank_name"));
    return Map.of(
      "configured",
      true,
      "qrImageUrl",
      url,
      "bankBin",
      owner.get("bank_bin"),
      "bankAccount",
      owner.get("bank_account"),
      "accountName",
      owner.get("bank_name"),
      "amount",
      invoice.get("total"),
      "content",
      content,
      "verification",
      "manual"
    );
  }

  private String encode(String value) {
    return URLEncoder.encode(value, StandardCharsets.UTF_8);
  }

  private String qrTransferContent(String roomCode, YearMonth month) {
    return roomCode + String.format(Locale.ROOT, " T%02dN%d", month.getMonthValue(), month.getYear());
  }
}
