package vn.trovui.common;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;

@RestControllerAdvice
public class ErrorHandler {

  private static final Logger log = LoggerFactory.getLogger(ErrorHandler.class);

  @ExceptionHandler(ApiException.class)
  ResponseEntity<?> api(ApiException e) {
    return error(e.status, e.getMessage());
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  ResponseEntity<?> validation(MethodArgumentNotValidException e) {
    return error(
      HttpStatus.BAD_REQUEST,
      e
        .getBindingResult()
        .getFieldErrors()
        .stream()
        .map(x -> x.getField() + ": " + x.getDefaultMessage())
        .findFirst()
        .orElse("Dữ liệu không hợp lệ.")
    );
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  ResponseEntity<?> conflict(DataIntegrityViolationException e) {
    return error(
      HttpStatus.CONFLICT,
      "Dữ liệu bị trùng hoặc vi phạm ràng buộc. Vui lòng kiểm tra lại."
    );
  }

  @ExceptionHandler(AuthenticationException.class)
  ResponseEntity<?> auth(AuthenticationException e) {
    return error(HttpStatus.UNAUTHORIZED, "Email hoặc mật khẩu không đúng.");
  }

  @ExceptionHandler(AccessDeniedException.class)
  ResponseEntity<?> denied(AccessDeniedException e) {
    return error(HttpStatus.FORBIDDEN, "Bạn không có quyền truy cập.");
  }

  @ExceptionHandler({
    org.springframework.http.converter.HttpMessageNotReadableException.class,
    org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class,
  })
  ResponseEntity<?> malformed(Exception e) {
    return error(HttpStatus.BAD_REQUEST, "Dữ liệu gửi lên không hợp lệ.");
  }

  @ExceptionHandler(Exception.class)
  ResponseEntity<?> unexpected(Exception e) {
    log.error("Unhandled API error", e);
    return error(HttpStatus.INTERNAL_SERVER_ERROR, "Không thể xử lý yêu cầu. Vui lòng thử lại.");
  }

  static ResponseEntity<?> error(HttpStatus status, String message) {
    return ResponseEntity.status(status).body(Map.of("message", message, "status", status.value()));
  }
}
