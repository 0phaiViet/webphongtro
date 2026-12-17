ALTER TABLE password_reset_tokens
  ADD COLUMN verified_at DATETIME NULL AFTER expires_at;
