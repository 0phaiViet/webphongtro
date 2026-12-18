USE trovui;

ALTER TABLE rentals
  ADD COLUMN IF NOT EXISTS contract_status VARCHAR(24) NOT NULL DEFAULT 'legacy';

CREATE TABLE IF NOT EXISTS rental_contracts (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  rental_id BIGINT NOT NULL UNIQUE,
  snapshot JSON NOT NULL,
  contract_hash CHAR(64) NOT NULL,
  status VARCHAR(24) NOT NULL,
  activate_on_sign BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_rental_contract_status CHECK (status IN ('pending_landlord','pending_tenant','signed','rejected')),
  CONSTRAINT fk_contract_rental FOREIGN KEY (rental_id) REFERENCES rentals(id),
  INDEX idx_contract_status (status,updated_at)
);

CREATE TABLE IF NOT EXISTS rental_contract_signatures (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  rental_id BIGINT NOT NULL,
  signer_id BIGINT NOT NULL,
  signer_role VARCHAR(16) NOT NULL,
  signer_name VARCHAR(100) NOT NULL,
  contract_hash CHAR(64) NOT NULL,
  source_ip VARCHAR(45) NOT NULL DEFAULT '',
  user_agent VARCHAR(255) NOT NULL DEFAULT '',
  signed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_contract_signer_role CHECK (signer_role IN ('landlord','tenant')),
  CONSTRAINT uq_contract_signature_role UNIQUE (rental_id,signer_role),
  CONSTRAINT fk_contract_signature_rental FOREIGN KEY (rental_id) REFERENCES rentals(id),
  CONSTRAINT fk_contract_signature_user FOREIGN KEY (signer_id) REFERENCES users(id),
  INDEX idx_contract_signature_history (rental_id,signed_at)
);
