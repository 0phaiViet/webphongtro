package vn.trovui.controller;

import static vn.trovui.common.Database.*;

import jakarta.validation.Valid;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import vn.trovui.common.ApiException;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;
import vn.trovui.service.InvoiceService;
import vn.trovui.service.RoomService;

@RestController
@RequestMapping("/api/chat")
public class ChatController {

  final Database db;
  final RoomService rooms;
  final InvoiceService invoices;
  final RestClient client;
  final String token;
  private final Map<Long, java.time.Instant> lastRequest =
    new java.util.concurrent.ConcurrentHashMap<>();

  ChatController(
    Database db,
    RoomService rooms,
    InvoiceService invoices,
    @Value("${app.ai-url}") String url,
    @Value("${app.ai-token:}") String token
  ) {
    this.db = db;
    this.rooms = rooms;
    this.invoices = invoices;
    this.token = token;
    var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    var factory = new JdkClientHttpRequestFactory(http);
    factory.setReadTimeout(Duration.ofSeconds(40));
    client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
  }

  @GetMapping
  Object history(Authentication auth) {
    return db.rows(
      "SELECT id,role,content FROM (SELECT id,role,content FROM chat_messages WHERE user_id=? ORDER BY id DESC LIMIT 100) recent ORDER BY id",
      db.actor(auth).id()
    );
  }

  @DeleteMapping
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void clear(Authentication auth) {
    db.jdbc.update("DELETE FROM chat_messages WHERE user_id=?", db.actor(auth).id());
  }

  @PostMapping
  Object chat(@Valid @RequestBody Requests.ChatInput input, Authentication auth) {
    Actor actor = db.actor(auth);
    if (actor.role().equals("admin")) throw ApiException.forbidden();
    var now = java.time.Instant.now();
    if (lastRequest.size() > 10000) lastRequest
      .entrySet()
      .removeIf(e -> e.getValue().isBefore(now.minusSeconds(60)));
    var previous = lastRequest.put(actor.id(), now);
    if (previous != null && previous.isAfter(now.minusMillis(800))) throw new ApiException(
      HttpStatus.TOO_MANY_REQUESTS,
      "Vui lòng đợi một chút trước khi gửi câu hỏi tiếp theo."
    );
    if (token.isBlank()) throw new ApiException(
      HttpStatus.SERVICE_UNAVAILABLE,
      "Chưa cấu hình kết nối dịch vụ AI."
    );
    var candidates = rooms.search(
      actor,
      null,
      null,
      null,
      null,
      null,
      null,
      List.of(),
      100,
      0,
      actor.role().equals("landlord")
    );
    var summaries = invoices
      .list(actor)
      .stream()
      .map(i ->
        Map.of(
          "month",
          i.get("month"),
          "room",
          i.get("room"),
          "total",
          i.get("total"),
          "status",
          i.get("status")
        )
      )
      .toList();
    var history = db.rows(
      "SELECT role,content FROM (SELECT id,role,content FROM chat_messages WHERE user_id=? ORDER BY id DESC LIMIT 8) recent ORDER BY id",
      actor.id()
    );
    Map<String, Object> reply;
    try {
      @SuppressWarnings("unchecked")
      Map<String, Object> result = client
        .post()
        .uri("/chat")
        .header("X-Internal-Token", token)
        .body(
          Map.of(
            "message",
            input.message(),
            "role",
            actor.role(),
            "rooms",
            candidates,
            "invoices",
            summaries,
            "history",
            history
          )
        )
        .retrieve()
        .body(Map.class);
      if (
        result == null || !(result.get("reply") instanceof String)
      ) throw new IllegalStateException("Invalid AI response");
      reply = result;
    } catch (Exception e) {
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        "Dịch vụ trợ lý chưa sẵn sàng. Vui lòng khởi động Python AI service và thử lại."
      );
    }
    // Chỉ chấp nhận ID thuộc dữ liệu mà tài khoản hiện tại được xem.
    var allowed = candidates
      .stream()
      .filter(r -> "approved".equals(r.get("reviewStatus")))
      .map(r -> number(r, "id"))
      .collect(java.util.stream.Collectors.toSet());
    Object ids = reply.getOrDefault("roomIds", List.of());
    reply.put(
      "roomIds",
      ids instanceof List<?> list
        ? list
            .stream()
            .filter(Number.class::isInstance)
            .map(x -> ((Number) x).longValue())
            .filter(allowed::contains)
            .toList()
        : List.of()
    );
    db.jdbc.update(
      "INSERT INTO chat_messages(user_id,role,content) VALUES(?,'user',?),(?,'assistant',?)",
      actor.id(),
      input.message(),
      actor.id(),
      reply.get("reply")
    );
    return reply;
  }
}
