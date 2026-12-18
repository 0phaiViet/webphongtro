package vn.trovui.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

@Service
public class ExpoPushService {

  private static final Logger log = LoggerFactory.getLogger(ExpoPushService.class);
  private static final URI EXPO_PUSH_URL = URI.create("https://exp.host/--/api/v2/push/send");
  private static final HttpClient HTTP = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(3))
    .build();

  private final JdbcTemplate db;
  private final ObjectMapper json;

  ExpoPushService(JdbcTemplate db, ObjectMapper json) {
    this.db = db;
    this.json = json;
  }

  public void send(long userId, String category, String title, String message, String targetPage) {
    List<String> tokens = db.queryForList(
      "SELECT expo_push_token FROM push_tokens WHERE user_id=?",
      String.class,
      userId
    );
    if (tokens.isEmpty()) return;

    for (int start = 0; start < tokens.size(); start += 100) {
      List<Map<String, Object>> payload = tokens.subList(start, Math.min(start + 100, tokens.size()))
        .stream()
        .map(token -> Map.<String, Object>of(
          "to", token,
          "title", title,
          "body", message,
          "sound", "default",
          "channelId", "default",
          "data", Map.of("category", category, "targetPage", targetPage)
        ))
        .toList();
      try {
        HttpRequest request = HttpRequest.newBuilder(EXPO_PUSH_URL)
          .timeout(Duration.ofSeconds(8))
          .header("Accept", "application/json")
          .header("Content-Type", "application/json")
          .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload)))
          .build();
        HTTP.sendAsync(request, HttpResponse.BodyHandlers.ofString())
          .thenAccept(response -> {
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
              log.warn("Expo push delivery returned HTTP {}", response.statusCode());
            }
          })
          .exceptionally(error -> {
            log.warn("Expo push delivery failed: {}", error.getClass().getSimpleName());
            return null;
          });
      } catch (Exception error) {
        log.warn("Could not prepare Expo push delivery: {}", error.getClass().getSimpleName());
      }
    }
  }
}
