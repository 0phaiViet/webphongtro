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
import vn.trovui.service.PasswordService;
import vn.trovui.service.MobileTokenService;

@RestController
@RequestMapping("/api")
public class AuthController {

  private final Database db;
  private final PasswordEncoder encoder;
  private final AuthenticationManager manager;
  private final SecurityContextRepository contexts;
  private final PasswordService passwords;
  private final MobileTokenService mobileTokens;
  private final Map<String, Attempt> attempts = new ConcurrentHashMap<>();

  private record Attempt(Instant start, int count) {}

  AuthController(
    Database db,
    PasswordEncoder encoder,
    AuthenticationManager manager,
    SecurityContextRepository contexts,
    PasswordService passwords,
    MobileTokenService mobileTokens
  ) {
    this.db = db;
    this.encoder = encoder;
    this.manager = manager;
    this.contexts = contexts;
    this.passwords = passwords;
    this.mobileTokens = mobileTokens;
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

  @PutMapping("/profile/password")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void changePassword(@Valid @RequestBody Requests.ChangePassword input, Authentication auth) {
    passwords.change(db.actor(auth), input.currentPassword(), input.newPassword());
  }

  @PostMapping("/auth/password/forgot")
  Map<String, String> forgotPassword(
    @Valid @RequestBody Requests.ForgotPassword input,
    HttpServletRequest req
  ) {
    limit("password-forgot:" + req.getRemoteAddr(), 5);
    passwords.requestReset(input.email());
    return Map.of("message", "Nếu email có tài khoản, hướng dẫn đặt lại mật khẩu sẽ được gửi đến email đó.");
  }

  @PostMapping("/auth/password/reset")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void resetPassword(@Valid @RequestBody Requests.ResetPassword input, HttpServletRequest req) {
    limit("password-reset:" + req.getRemoteAddr(), 5);
    passwords.reset(input.email(), input.code(), input.password());
  }

  @PostMapping("/auth/password/verify")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void verifyPasswordCode(@Valid @RequestBody Requests.VerifyPasswordCode input, HttpServletRequest req) {
    limit("password-reset:" + req.getRemoteAddr(), 5);
    passwords.verifyResetCode(input.email(), input.code());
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

  @PostMapping("/auth/mobile/login")
  Object mobileLogin(@Valid @RequestBody Requests.Login input, HttpServletRequest req) {
    limit("mobile-login:" + req.getRemoteAddr(), 10);
    Authentication auth = manager.authenticate(
      UsernamePasswordAuthenticationToken.unauthenticated(
        input.email().toLowerCase(Locale.ROOT).trim(),
        input.password()
      )
    );
    var token = mobileTokens.issue(auth);
    return Map.of("accessToken", token.accessToken(), "expiresAt", token.expiresAt(), "user", db.actor(auth));
  }

  @PostMapping("/auth/mobile/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void mobileLogout(HttpServletRequest req) {
    String header = req.getHeader("Authorization");
    if (header != null && header.regionMatches(true, 0, "Bearer ", 0, 7)) {
      mobileTokens.revoke(header.substring(7).trim());
    }
  }

  private void limit(String ip) {
    limit(ip, 30);
  }

  private void limit(String ip, int maxPerMinute) {
    Instant now = Instant.now();
    if (attempts.size() > 10000) attempts
      .entrySet()
      .removeIf(x -> x.getValue().start().isBefore(now.minusSeconds(60)));
    Attempt attempt = attempts.compute(ip, (key, old) ->
      old == null || old.start().isBefore(now.minusSeconds(60))
        ? new Attempt(now, 1)
        : new Attempt(old.start(), old.count() + 1)
    );
    if (attempt.count() > maxPerMinute) throw new ApiException(
      HttpStatus.TOO_MANY_REQUESTS,
      "Bạn thao tác quá nhanh. Vui lòng thử lại sau một phút."
    );
  }
}
