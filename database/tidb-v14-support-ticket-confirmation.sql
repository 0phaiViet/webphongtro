USE trovui;

ALTER TABLE support_tickets
  ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP NULL;
