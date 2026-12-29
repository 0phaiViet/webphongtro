package vn.trovui.dto;

import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.List;

public final class Requests {

  public record Register(
    @NotBlank @Size(max = 100) String name,
    @NotBlank @Email @Size(max = 190) String email,
    @NotBlank @Size(min = 10, max = 72) String password,
    @NotNull @Pattern(regexp = "tenant|landlord") String role,
    @Size(max = 20) String phone
  ) {
    @Override
    public String toString() {
      return "Register[redacted]";
    }
  }

  public record Login(@NotBlank @Email String email, @NotBlank @Size(max = 72) String password) {
    @Override
    public String toString() {
      return "Login[redacted]";
    }
  }

  public record ForgotPassword(@NotBlank @Email @Size(max = 190) String email) {}

  public record VerifyPasswordCode(
    @NotBlank @Email @Size(max = 190) String email,
    @NotBlank @Pattern(regexp = "[0-9]{6}") String code
  ) {}

  public record ResetPassword(
    @NotBlank @Email @Size(max = 190) String email,
    @NotBlank @Pattern(regexp = "[0-9]{6}") String code,
    @NotBlank @Size(min = 10, max = 72) String password
  ) {}

  public record ChangePassword(
    @NotBlank @Size(max = 72) String currentPassword,
    @NotBlank @Size(min = 10, max = 72) String newPassword
  ) {}

  public record ProfileInput(
    @NotBlank @Size(max = 100) String name,
    @Size(max = 20) String phone,
    LocalDate birthDate,
    @Pattern(regexp = "|Nam|Nữ|Khác") String gender,
    @Size(max = 120) String hometown
  ) {}

  public record RoomInput(
    @NotBlank @Size(max = 100) String title,
    @NotBlank @Size(max = 200) String address,
    @NotBlank @Size(max = 150) String district,
    @NotNull @Min(100000) @Max(100000000) Long price,
    @NotNull @Min(5) @Max(500) Integer area,
    @NotNull @Pattern(regexp = "Phòng trọ|Studio|Căn hộ mini") String type,
    @NotNull @Size(max = 10) List<@NotBlank @Size(max = 40) String> amenities,
    @Size(max = 2048) String mapUrl,
    @Size(max = 30) String tag,
    @NotNull @Pattern(regexp = "available|occupied|maintenance") String status,
    @NotBlank @Size(max = 2000) String description
  ) {}

  public record RoomImageRef(Long existingId, Integer uploadIndex) {}

  public record ReviewInput(
    @NotNull @Pattern(regexp = "approved|rejected|hidden") String action,
    @NotNull @Size(max = 1000) String reason,
    @NotNull @Positive Integer version
  ) {}

  public record PushTokenInput(
    @NotBlank @Pattern(regexp = "Expo(nent)?PushToken\\[[A-Za-z0-9_+-]+\\]") String token,
    @NotBlank @Pattern(regexp = "android|ios") String platform
  ) {}

  public record AdminUserStatusInput(
    @NotBlank @Pattern(regexp = "active|disabled") String status,
    @NotBlank @Size(max = 500) String reason
  ) {}

  public record RentalInput(
    @Positive long roomId,
    @Positive long tenantId,
    @NotNull LocalDate startDate,
    @NotNull LocalDate endDate,
    @Min(0) @Max(100000000) long deposit,
    @Min(100000) @Max(100000000) long rent,
    @Min(0) @Max(1000000) long electricityRate,
    @Min(0) @Max(1000000) long waterRate,
    @Min(0) @Max(100000000) long service,
    @Size(max = 4000) String additionalTerms
  ) {}

  public record ContractSignatureInput(
    @NotBlank @Size(max = 72) String password,
    @NotNull Boolean consent
  ) {}

  public record ContractRejectInput(
    @NotBlank @Size(max = 72) String password,
    @NotBlank @Size(max = 500) String reason
  ) {}

  public record InvoiceInput(
    @Positive long rentalId,
    @NotBlank @Pattern(regexp = "[0-9]{4}-(0[1-9]|1[0-2])") String month,
    @Min(0) @Max(100000000) Integer electricityPrevious,
    @Min(0) @Max(100000000) int electricityCurrent,
    @Min(0) @Max(100000000) Integer waterPrevious,
    @Min(0) @Max(100000000) int waterCurrent
  ) {}

  public record AppointmentInput(
    @Positive long roomId,
    @NotBlank @Size(max = 100) String name,
    @NotNull @Pattern(regexp = "0[0-9]{9}") String phone,
    @NotNull @FutureOrPresent LocalDate date,
    @NotNull @Pattern(regexp = "(09|10|14|15|16|17):00") String time
  ) {}

  public record TicketInput(
    @Positive long rentalId,
    @NotBlank @Size(max = 100) String title,
    @NotBlank @Size(max = 2000) String content
  ) {}

  public record PaymentInput(@NotBlank @Size(max = 200) String note) {}

  public record BankInput(
    @NotNull @Pattern(regexp = "[0-9]{6}") String bankBin,
    @NotNull @Pattern(regexp = "[0-9]{6,32}") String bankAccount,
    @NotBlank @Size(max = 100) String bankName
  ) {}

  public record ChatInput(@NotBlank @Size(max = 2000) String message) {}

  public record StateInput(
    @NotNull @Pattern(regexp = "confirmed|cancelled|completed|resolved") String status
  ) {}
}
