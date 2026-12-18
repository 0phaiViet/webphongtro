USE trovui;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS payment_status VARCHAR(16) NOT NULL DEFAULT 'none';
