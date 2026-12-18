USE trovui;

ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP NULL;
