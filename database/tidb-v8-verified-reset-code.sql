-- Run once after tidb-v7-password-reset.sql on TiDB Cloud.
USE trovui;

ALTER TABLE password_reset_tokens
  ADD COLUMN verified_at DATETIME NULL AFTER expires_at;
