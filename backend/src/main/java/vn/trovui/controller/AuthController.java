package vn.trovui.controller;

import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import vn.trovui.common.ApiException;
import vn.trovui.common.Database;
import vn.trovui.dto.Requests;

@RestController
@RequestMapping("/api")
public class AuthController {

  private final Database db;
  private final PasswordEncoder encoder;
  private final AuthenticationManager manager;
  private final SecurityContextRepository contexts;
  private final Map<String, Attempt> attempts = new ConcurrentHashMap<>();

  private record Attempt(Instant start, int count) {}

  AuthController(
    Database db,
    PasswordEncoder encoder,
    AuthenticationManager manager,
    SecurityContextRepository contexts
  ) {
    this.db = db;
    this.encoder = encoder;
    this.manager = manager;
    this.contexts = contexts;
  }

  @GetMapping("/health")
  Map<String, Object> health() {
    db.jdbc.queryForObject("SELECT 1", Integer.class);
    return Map.of("status", "ok", "database", "mysql-compatible");
  }

  @GetMapping("/auth/csrf")
  Map<String, String> csrf(CsrfToken token) {
    return Map.of("token", token.getToken(), "headerName", token.getHeaderName());
  }

  @GetMapping("/auth/me")
  Object me(Authentication auth) {
    return db.actor(auth);
  }

  @GetMapping("/profile")
  Object profile(Authentication auth) {
    var actor = db.actor(auth);
    return db.one(
      "SELECT id,name,email,role,phone,birth_date AS birthDate,gender,hometown FROM users WHERE id=?",
      actor.id()
    );
  }

  @PutMapping("/profile")
  Object updateProfile(@Valid @RequestBody Requests.ProfileInput input, Authentication auth) {
    var actor = db.actor(auth);
    db.jdbc.update(
      "UPDATE users SET name=?,phone=?,birth_date=?,gender=?,hometown=? WHERE id=?",
      input.name().trim(),
      Objects.toString(input.phone(), "").trim(),
      input.birthDate(),
      input.gender() == null || input.gender().isBlank() ? null : input.gender(),
      Objects.toString(input.hometown(), "").trim(),
      actor.id()
    );
    return profile(auth);
  }

  @PostMapping("/auth/register")
  @ResponseStatus(HttpStatus.CREATED)
  Object register(@Valid @RequestBody Requests.Register input, HttpServletRequest req) {
    limit(req.getRemoteAddr());
    if (
      input.password().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72
    ) throw ApiException.bad("M?t kh?u kh?ng ???c v??t qu? 72 byte UTF-8.");
    long id = db.insert(
      "INSERT INTO users(name,email,password_hash,role,phone) VALUES(?,?,?,?,?)",
      input.name().trim(),
      input.email().toLowerCase(Locale.ROOT).trim(),
      encoder.encode(input.password()),
      input.role(),
      Objects.toString(input.phone(), "")
    );
    return Map.of("id", id, "message", "Đăng ký thành công. Vui lòng đăng nhập.");
  }

  @PostMapping("/auth/login")
  Object login(
    @Valid @RequestBody Requests.Login input,
    HttpServletRequest req,
    HttpServletResponse res
  ) {
    limit(req.getRemoteAddr());
    Authentication auth = manager.authenticate(
      UsernamePasswordAuthenticationToken.unauthenticated(
        input.email().toLowerCase(Locale.ROOT).trim(),
        input.password()
      )
    );
    req.getSession(true);
    req.changeSessionId();
    var context = SecurityContextHolder.createEmptyContext();
    context.setAuthentication(auth);
    SecurityContextHolder.setContext(context);
    contexts.saveContext(context, req, res);
    return db.actor(auth);
  }

  private void limit(String ip) {
    Instant now = Instant.now();
    if (attempts.size() > 10000) attempts
      .entrySet()
      .removeIf(x -> x.getValue().start().isBefore(now.minusSeconds(60)));
    Attempt attempt = attempts.compute(ip, (key, old) ->
      old == null || old.start().isBefore(now.minusSeconds(60))
        ? new Attempt(now, 1)
        : new Attempt(old.start(), old.count() + 1)
    );
    if (attempt.count() > 30) throw new ApiException(
      HttpStatus.TOO_MANY_REQUESTS,
      "Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút."
    );
  }
}
