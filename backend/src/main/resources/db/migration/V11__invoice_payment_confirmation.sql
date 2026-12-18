ALTER TABLE invoices
  ADD COLUMN payment_status VARCHAR(16) NOT NULL DEFAULT 'none';
