package vn.trovui.common;

import org.springframework.http.HttpStatus;

public class ApiException extends RuntimeException {

  final HttpStatus status;

  public ApiException(HttpStatus status, String message) {
    super(message);
    this.status = status;
  }

  public static ApiException bad(String message) {
    return new ApiException(HttpStatus.BAD_REQUEST, message);
  }

  public static ApiException forbidden() {
    return new ApiException(HttpStatus.FORBIDDEN, "Bạn không có quyền thực hiện thao tác này.");
  }

  public static ApiException missing() {
    return new ApiException(HttpStatus.NOT_FOUND, "Không tìm thấy dữ liệu.");
  }
}
